// ============================================================
//  회사 밖 접속용 연결 코드 (사내 관리판 화면 파일은 그대로 쓰고, 이 파일만 앞에 끼운다)
//  - 화면이 사내 서버(/api/...)에 보내는 요청을 가로채서 인터넷 DB(Supabase)로 돌린다
//      조회(현황·기록·효과 판정)  → 사내 PC의 중계 프로그램이 올려 둔 사본(snap)을 읽는다
//      등록·수정, 금형 상세 등     → 접수함(relay)에 넣고, 사내 PC가 처리한 결과를 기다린다
//  - 로그인한 사람만 쓸 수 있다 (Supabase 로그인). 관리자 기능·삭제·상태 확정은 사내에서만
// ============================================================
(function () {
  'use strict';
  var C = window.REMOTE || {};
  var SB = String(C.url || '').replace(/\/+$/, ''), KEY = C.key || '';
  var realFetch = window.fetch.bind(window);
  var MSG = {
    inhouse: '이 기능은 사내(공장 네트워크)에서만 쓸 수 있습니다.',
    noPc: '사내 PC가 응답하지 않아 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    slow: '처리 결과를 확인하지 못했습니다. 기록 목록에서 등록되었는지 확인한 뒤 다시 시도해 주세요.',
    old: '이 브라우저에서는 열 수 없습니다. 크롬·삼성 인터넷·사파리를 최신으로 올려 주세요.'
  };
  var byId = function (id) { return document.getElementById(id); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var json = function (obj, code) { return new Response(JSON.stringify(obj), { status: code || 200, headers: { 'Content-Type': 'application/json' } }); };
  var jsonText = function (text, code) { return new Response(text, { status: code || 200, headers: { 'Content-Type': 'application/json' } }); };

  // ───────── 로그인 (이 기기에 보관, 만료 전에 스스로 연장) ─────────
  var auth = null; try { auth = JSON.parse(localStorage.getItem('rmAuth') || 'null'); } catch (e) { }
  function saveAuth(a) { auth = a; try { if (a) localStorage.setItem('rmAuth', JSON.stringify(a)); else localStorage.removeItem('rmAuth'); } catch (e) { } }
  async function tokenCall(grant, body) {
    var r = await realFetch(SB + '/auth/v1/token?grant_type=' + grant, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    var d = null; try { d = await r.json(); } catch (e) { }
    if (!r.ok || !d || !d.access_token) { var er = new Error('auth'); er.status = r.status; throw er; }
    return d;
  }
  function keep(d, id) { saveAuth({ at: d.access_token, rt: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000, id: id || (auth && auth.id) || '' }); }
  var refreshing = null;
  async function token() {
    if (!auth) { showLogin(); throw new Error('login'); }
    if (Date.now() < auth.exp - 60000) return auth.at;
    if (!refreshing) refreshing = tokenCall('refresh_token', { refresh_token: auth.rt }).then(function (d) { keep(d); }, function (e) {
      if (e.status >= 400 && e.status < 500) { saveAuth(null); showLogin('다시 로그인해 주세요.'); }   // 로그인 기간이 끝났거나 계정이 바뀜
      throw e;
    }).finally(function () { refreshing = null; });
    await refreshing; return auth.at;
  }
  function showLogin(msg) {
    if (byId('remote-login')) { if (msg) byId('remote-login-msg').textContent = msg; return; }
    var o = document.createElement('div'); o.id = 'remote-login';
    o.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;background:#eef2f8;display:flex;align-items:center;justify-content:center;padding:16px;';
    var fs = 'display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:12px;border:1px solid #c5cedd;border-radius:8px;font-size:1.05rem;';
    o.innerHTML = '<form id="remote-login-f" style="background:#fff;border-radius:14px;padding:26px 22px;width:100%;max-width:360px;box-shadow:0 6px 24px rgba(20,40,80,.14);">' +
      '<div style="font-size:1.2rem;font-weight:700;color:#1f3864;">4공장 사출 조건변경 관리판</div>' +
      '<p style="margin:6px 0 18px;color:#5b6577;font-size:.92rem;">받은 아이디와 비밀번호로 로그인해 주세요.</p>' +
      '<label style="display:block;margin-bottom:12px;font-weight:600;">아이디<input id="remote-id" autocomplete="username" autocapitalize="none" spellcheck="false" required style="' + fs + '"></label>' +
      '<label style="display:block;margin-bottom:8px;font-weight:600;">비밀번호<input id="remote-pw" type="password" autocomplete="current-password" required style="' + fs + '"></label>' +
      '<p id="remote-login-msg" style="min-height:1.3em;margin:6px 0;color:#c62828;font-size:.92rem;"></p>' +
      '<button type="submit" id="remote-login-b" style="width:100%;padding:13px;border:0;border-radius:8px;background:#1f3864;color:#fff;font-size:1.05rem;font-weight:700;">로그인</button></form>';
    document.body.appendChild(o);
    if (msg) byId('remote-login-msg').textContent = msg;
    if (!SB || !KEY) { byId('remote-login-msg').textContent = '사이트 설정(인터넷 DB 주소·키)이 비어 있습니다.'; }
    byId('remote-login-f').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var id = byId('remote-id').value.trim(), b = byId('remote-login-b'), m = byId('remote-login-msg');
      if (!id) return; b.disabled = true; m.textContent = '';
      try {
        var d = await tokenCall('password', { email: id.indexOf('@') >= 0 ? id : id + '@' + (C.idDomain || 'sungwoo-f4.local'), password: byId('remote-pw').value });
        keep(d, id); location.reload();
      } catch (e) { b.disabled = false; m.textContent = e.status >= 400 && e.status < 500 ? '아이디 또는 비밀번호가 맞지 않습니다.' : '인터넷에 연결할 수 없습니다. 잠시 뒤 다시 시도해 주세요.'; }
    });
    try { byId('remote-id').focus(); } catch (e) { }
  }
  function logout() {
    // 이 기기에 보관해 둔 자료도 같이 지운다 (같이 쓰는 휴대폰·PC)
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('off.') === 0) localStorage.removeItem(k); }); } catch (e) { }
    var done = function () { saveAuth(null); location.reload(); };
    try { if (window.caches) { Promise.all([caches.delete(PH_CACHE), caches.delete(DOC_CACHE)]).then(done, done); return; } } catch (e) { }   // 받아 둔 제품 사진, 어제 요약·C/T 손실 자료도 지운다
    done();
  }

  // ───────── 인터넷 DB 호출 ─────────
  async function sb(path, opt, retried) {
    opt = opt || {}; var t = await token();
    var ac = window.AbortController ? new AbortController() : null, tm = ac ? setTimeout(function () { ac.abort(); }, opt.ms || 20000) : 0, r;
    try {
      r = await realFetch(SB + '/rest/v1/' + path, { method: opt.method || 'GET', cache: 'no-store', signal: ac ? ac.signal : undefined, body: opt.body,
        headers: Object.assign({ apikey: KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, opt.headers || {}) });
    } finally { clearTimeout(tm); }
    if (r.status === 401 && !retried && auth) { auth.exp = 0; return sb(path, opt, true); }   // 만료된 로그인 → 연장 후 한 번 더
    if (!r.ok) { var er = new Error('db ' + r.status); er.status = r.status; throw er; }
    if (r.status === 204) return null;
    var tx = await r.text(); return tx ? JSON.parse(tx) : null;
  }
  // 큰 자료는 'gz:' + base64(gzip) 로 올라와 있다
  async function unpack(s) {
    if (typeof s !== 'string' || s.slice(0, 3) !== 'gz:') return s;
    if (!window.DecompressionStream) { showFatal(MSG.old); throw new Error('old'); }
    var bin = atob(s.slice(3)), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  function showFatal(t) { var el = bar(); if (el) { el.hidden = false; el.textContent = t; fatal = true; } }
  var fatal = false;

  // ───────── 사본(snap) 읽기 ─────────
  // rev = 사내 서버의 /api/rev 그대로 (기록 판·MES 판·효과 판 번호 + 사내 서버 시각). 화면이 5초마다 묻지만 인터넷 DB에는 15초에 한 번만 묻는다
  var REV_MS = 15000, revDoc = null, revAt = 0, revUpd = 0, revP = null;
  function getRev(force) {
    if (revDoc && !force && (document.hidden || Date.now() - revAt < REV_MS)) return Promise.resolve(revDoc);
    if (!revP) revP = sb('snap?select=body,updated_at&key=eq.rev', { ms: 10000 }).then(function (rows) {
      if (!rows || !rows[0]) { var e = new Error('empty'); throw e; }
      revDoc = JSON.parse(rows[0].body); revUpd = Date.parse(rows[0].updated_at) || 0; revAt = Date.now(); paintBar(); return revDoc;
    }).finally(function () { revP = null; });
    return revP;
  }
  var docs = {};   // key → { stamp, text }
  async function getDoc(key, want) {
    var c = docs[key]; if (c && c.stamp === want) return c.text;
    var rows = await sb('snap?select=body&key=eq.' + key, { ms: 60000 });
    if (!rows || !rows[0]) throw new Error('empty');
    var text = await unpack(rows[0].body); docs[key] = { stamp: want, text: text }; return text;
  }
  // 현황(MES) 자료는 사내에서 1분마다 바뀌지만 한 번에 약 270KB 라서, 밖에서는 정해 둔 간격(site.config.json 의 mesMinutes)에 한 번만 새로 받는다
  // (2026-11-27 사용자 지시: 현장은 조금 늦은 현황이어도 됨 → 8분). 기록 등록·수정·목록은 이 간격과 상관없이 바로 반영된다. 화면을 새로 열면 그때는 바로 최신을 받는다
  var MES_MS = Math.max(0, Number(C.mesMin) || 0) * 60000, mesObj = null, mesHeld = null, mesAt = 0;
  function mesHolding() { return MES_MS > 0 && mesObj !== null && Date.now() - mesAt < MES_MS; }
  function mesOut(rv) { return mesHolding() ? mesHeld : rv.mes; }   // 화면에는 "지금 갖고 있는 현황의 판 번호"를 알려 줘서, 간격이 지나기 전에는 다시 받지 않게 한다
  async function getMes() {
    if (mesHolding()) return mesObj;
    var rv = await getRev(false), m = JSON.parse(await getDoc('mes', String(rv.mes)));
    mesObj = m; mesHeld = (m && m.stamp) || String(rv.mes); mesAt = Date.now(); return m;
  }
  // ───────── 제품 사진 (2026-11-30 사용자 요청) ─────────
  // 사내 PC의 중계 프로그램이 현황판에 떠 있는 품목의 사진을 사본(snap)의 'img:품목코드' 줄에 올려 둔다 (stamp = 사진 판 번호).
  // 화면에 보이는 칸의 사진만 받고, 받은 사진은 이 기기에 보관해(Cache API) 다음부터는 다시 받지 않는다. 사진 판이 바뀐 품목만 새로 받는다.
  var BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', PH_CACHE = 'rm-img-1';
  var phUrl = {}, phWait = {}, phTry = {}, phQ = [], phBusy = 0, phIo = null, phScan = 0;
  function escA(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  // views.js 가 사진 <img> 를 그릴 때 부른다: 이미 받은 사진이면 바로 그 주소, 아니면 빈 그림을 넣어 두고 뒤에서 채운다
  C.photoAttr = function (c, v) {
    var k = c + '|' + v; if (phUrl[k]) return 'src="' + phUrl[k] + '"';
    if (!phScan) phScan = setTimeout(scanPhotos, 0);
    return 'src="' + BLANK + '" data-rimg="' + escA(c) + '" data-riv="' + escA(v) + '"';
  };
  if (window.IntersectionObserver) phIo = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { phIo.unobserve(e.target); wantPhoto(e.target); } }); }, { rootMargin: '300px' });
  function scanPhotos() {
    phScan = 0; var list = document.querySelectorAll('img[data-rimg]');
    if (phIo) phIo.disconnect();   // 화면을 다시 그리면 예전 <img> 는 사라지므로 매번 새로 건다
    for (var i = 0; i < list.length; i++) { if (phIo) phIo.observe(list[i]); else wantPhoto(list[i]); }
  }
  function wantPhoto(im) {
    var c = im.getAttribute('data-rimg'), v = im.getAttribute('data-riv'), k = c + '|' + v; if (!c) return;
    if (phUrl[k]) { im.src = phUrl[k]; im.removeAttribute('data-rimg'); return; }
    if (phWait[k] || (phTry[k] && Date.now() - phTry[k] < 60000)) return;   // 받는 중이거나, 방금 못 받은 사진(아직 안 올라옴)은 1분 뒤 화면을 다시 그릴 때
    phWait[k] = 1; phQ.push({ c: c, v: v, k: k }); pumpPhotos();
  }
  function pumpPhotos() {
    while (phBusy < 3 && phQ.length) (function (j) {
      phBusy++;
      loadPhoto(j.c, j.v).then(function (u) { phUrl[j.k] = u; paintPhotos(j); }, function () { phTry[j.k] = Date.now(); })
        .then(function () { delete phWait[j.k]; phBusy--; pumpPhotos(); });
    })(phQ.shift());
  }
  function paintPhotos(j) {
    var list = document.querySelectorAll('img[data-rimg]');
    for (var i = 0; i < list.length; i++) if (list[i].getAttribute('data-rimg') === j.c && list[i].getAttribute('data-riv') === String(j.v)) { list[i].src = phUrl[j.k]; list[i].removeAttribute('data-rimg'); }
  }
  async function loadPhoto(c, v) {
    var ck = 'img/' + encodeURIComponent(c), cache = null, blob = null;
    try { if (window.caches) { cache = await caches.open(PH_CACHE); var hit = await cache.match(ck); if (hit && hit.headers.get('x-iv') === String(v)) blob = await hit.blob(); } } catch (e) { }
    if (!blob) {
      var rows = await sb('snap?select=body,stamp&key=eq.' + encodeURIComponent('img:' + c), { ms: 30000 });
      if (!rows || !rows[0] || !rows[0].body) throw new Error('none');
      var bin = atob(rows[0].body), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      blob = new Blob([u], { type: 'image/jpeg' });
      // 보관할 때는 실제로 받은 사진의 판 번호를 적는다 (8분 묵은 현황이 가리키는 판과 다를 수 있음)
      try { if (cache) await cache.put(ck, new Response(blob, { headers: { 'Content-Type': 'image/jpeg', 'x-iv': String(rows[0].stamp) } })); } catch (e) { }
    }
    return URL.createObjectURL(blob);
  }

  // ───────── 어제 요약 · C/T 손실 현황 (2026-12-11 사용자 요청) ─────────
  // 사내 PC가 매일 만들어 두는 두 화면의 자료를 중계 프로그램이 사본(snap)에 올려 둔다:
  //   'brief:index' 날짜 목록, 'brief:날짜' 그날 요약 장(html), 'ct:data' C/T 손실 자료(JSON). stamp = 만든 시각
  // 큰 자료라 메뉴를 열 때만 받고, 받은 것은 이 기기에 보관해(Cache API) 만든 시각이 바뀌기 전에는 다시 받지 않는다 (로그아웃하면 지운다)
  var DOC_CACHE = 'rm-doc-1';
  async function bigDoc(key, want) {   // want = 알고 있는 만든 시각 (모르면 null → 먼저 시각만 물어본다)
    var cache = null, ck = 'doc/' + encodeURIComponent(key), q = encodeURIComponent(key);
    if (want == null) { var s = await sb('snap?select=stamp&key=eq.' + q, { ms: 15000 }); if (!s || !s[0]) throw new Error('none'); want = String(s[0].stamp); }
    try {
      if (window.caches) { cache = await caches.open(DOC_CACHE); var hit = await cache.match(ck); if (hit && hit.headers.get('x-stamp') === encodeURIComponent(want)) return { stamp: want, text: await unpack(await hit.text()) }; }
    } catch (e) { }
    var rows = await sb('snap?select=body,stamp&key=eq.' + q, { ms: 90000 });
    if (!rows || !rows[0] || !rows[0].body) throw new Error('none');
    try { if (cache) await cache.put(ck, new Response(rows[0].body, { headers: { 'Content-Type': 'text/plain', 'x-stamp': encodeURIComponent(String(rows[0].stamp)) } })); } catch (e) { }
    return { stamp: String(rows[0].stamp), text: await unpack(rows[0].body) };
  }
  // 어제 요약: 날짜 목록 (화면이 /brief/index.json 을 읽을 때 대신 답한다)
  async function briefIndex() {
    if (!auth) { showLogin(); throw new Error('login'); }
    try { var rows = await sb('snap?select=body&key=eq.' + encodeURIComponent('brief:index'), { ms: 15000 }); return jsonText(rows && rows[0] && rows[0].body ? await unpack(rows[0].body) : '{"days":[]}'); }
    catch (e) { return json({ days: [] }); }
  }
  // 어제 요약: 그날 장. views.js 가 부른다 → 받은 장이면 그 주소(blob), 받는 중이면 '', 못 받았으면 null. 다 받으면(또는 실패하면) cb 로 알려 준다
  var brUrl = {}, brWait = {}, brFail = {};
  C.briefUrl = function (date, made, cb) {
    var k = date + '|' + made; if (brUrl[k]) return brUrl[k];
    if (brFail[k] && Date.now() - brFail[k] < 30000) return null;
    if (!brWait[k]) {
      brWait[k] = 1;
      bigDoc('brief:' + date, made).then(function (d) { brUrl[k] = URL.createObjectURL(new Blob([d.text], { type: 'text/html;charset=utf-8' })); delete brFail[k]; }, function () { brFail[k] = Date.now(); })
        .then(function () { delete brWait[k]; if (cb) cb(); });
    }
    return '';
  };
  // C/T 손실 현황: app.js 가 부른다 → 'ok'(C.ctData 에 자료 있음) / 'load'(받는 중) / 'fail'(못 받음, 30초 뒤 다시 시도).
  // 화면 틀(ct/index.html)은 사이트에 있고 자료만 여기서 건넨다 (그 틀의 ct_data.js 가 부모 창의 REMOTE.ctData 를 읽는다). 받은 지 30분이 지났으면 만든 시각이 바뀌었는지 다시 본다
  var ct = { st: 'none', stamp: '', at: 0, busy: false };
  C.ctData = null;
  C.ctStamp = function () { return ct.stamp; };
  C.ctState = function (cb) {
    var due = ct.st === 'ok' ? Date.now() - ct.at > 1800000 : (ct.st !== 'fail' || Date.now() - ct.at > 30000);
    if (due && !ct.busy) {
      ct.busy = true; if (!C.ctData) ct.st = 'load';
      var before = ct.st + '|' + ct.stamp;
      bigDoc('ct:data', null).then(function (d) { if (d.stamp !== ct.stamp || !C.ctData) { C.ctData = JSON.parse(d.text); ct.stamp = d.stamp; } ct.st = 'ok'; }, function () { if (!C.ctData) ct.st = 'fail'; })
        .then(function () { ct.at = Date.now(); ct.busy = false; if (cb && before !== ct.st + '|' + ct.stamp) cb(); });
    }
    return ct.st;
  };

  // 사이트 파일이 새로 올라왔는지 (5분에 한 번). 화면이 이 값과 자기 판 번호를 비교해 스스로 새로 받는다
  var verNow = C.ver || '', verAt = 0;
  async function siteVer() {
    if (Date.now() - verAt > 300000) { verAt = Date.now(); try { var r = await realFetch('ver.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) { var d = await r.json(); if (d && d.ver) verNow = d.ver; } } catch (e) { } }
    return verNow;
  }

  // ───────── 접수함(relay): 사내 PC가 대신 처리 ─────────
  var ERR = { forbidden: MSG.inhouse, expired: MSG.noPc, local: '사내 관리판 서버가 꺼져 있어 처리하지 못했습니다.', parts: '사진이 다 올라오지 않았습니다. 다시 시도해 주세요.', noshot: '사진을 찾지 못했습니다.' };
  async function relay(method, path, bodyText, maxMs, slowMsg) {
    var rows = await sb('relay', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ method: method, path: path, body: bodyText || null }) });
    var id = rows && rows[0] && rows[0].id; if (!id) throw new Error('relay');
    var t0 = Date.now(), cancelled = false;
    for (;;) {
      await sleep(Date.now() - t0 < 8000 ? 700 : 1500);
      var x = null; try { var r = await sb('relay?select=status,code,resp&id=eq.' + id, { ms: 10000 }); x = r && r[0]; } catch (e) { }
      if (x && x.status === 'done') {
        if (method !== 'GET') revAt = 0;   // 방금 쓴 내용이 바로 보이도록 다음 확인은 새로 받는다
        var text = await unpack(x.resp || '{}'), code = x.code || 502;
        if (code >= 400) { try { var d = JSON.parse(text); if (d && ERR[d.error]) text = JSON.stringify({ error: ERR[d.error] }); } catch (e) { } }
        return jsonText(text, code);
      }
      var waited = Date.now() - t0;
      if (!cancelled && waited > 40000) {
        // 사내 PC가 아직 가져가지 않았으면 취소한다 (나중에 뒤늦게 등록되어 두 번 들어가는 일 방지)
        var c = null; try { c = await sb('relay?id=eq.' + id + '&status=eq.new', { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'cancel' }) }); } catch (e) { }
        if (c && c.length) return json({ error: MSG.noPc }, 504);
        cancelled = true;
      }
      if (waited > (maxMs || 75000)) return json({ error: slowMsg || MSG.slow }, 504);
    }
  }

  // ───────── 설비 화면 사진 (2026-12-30 사용자 요청: 밖 주소에서도 사진 촬영·첨부·인식) ─────────
  // 접수함 한 줄에 30만 자까지만 들어가므로 사진(base64)을 28만 자씩 잘라 여러 줄로 올리고(PUT /api/ocr/part/올림번호/순번),
  // 마지막에 본 요청(POST /api/ocr?u=올림번호&n=조각수)을 넣는다. 사내 PC가 조각을 붙여 관리판 서버에 넘기고 결과(사진 번호 + 읽은 값)를 돌려준다.
  function b64Blob(b64) { var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: 'image/jpeg' }); }
  async function relayOcr(bodyText) {
    var d = null; try { d = JSON.parse(bodyText); } catch (e) { }
    var img = d && typeof d.image === 'string' ? d.image : '';
    if (!img || !/^[A-Za-z0-9+\/=]+$/.test(img)) return json({ error: '사진을 읽지 못했습니다. 다시 시도해 주세요.' }, 400);
    if (img.length > 1960000) return json({ error: '사진이 너무 큽니다. 다시 찍어 주세요.' }, 400);
    delete d.image;
    var a = new Uint8Array(8), uid = ''; crypto.getRandomValues(a); for (var i = 0; i < 8; i++) uid += ('0' + a[i].toString(16)).slice(-2);
    var rows = [], N = 280000; for (var k = 0; k * N < img.length; k++) rows.push({ method: 'PUT', path: '/api/ocr/part/' + uid + '/' + k, body: img.substr(k * N, N) });
    try { await sb('relay', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(rows), ms: 120000 }); }
    catch (e) { return json({ error: '사진을 올리지 못했습니다. 통신 상태를 확인하고 다시 시도해 주세요.' }, 502); }
    return relay('POST', '/api/ocr?u=' + uid + '&n=' + rows.length, JSON.stringify(d), 210000, '사진을 읽는 데 너무 오래 걸립니다. 값은 직접 입력해 주세요.');
  }
  // 기록에 붙은 사진 보기: 누를 때만 받는다 (휴대폰 데이터 절약). 방금 올린 사진은 받지 않고 그대로 쓴다. app.js 가 부른다
  var shUrl = {}, shP = {};
  C.shotUrl = function (id) { return shUrl[id] || ''; };
  C.shotPut = function (id, b64) { try { if (id && !shUrl[id]) shUrl[id] = URL.createObjectURL(b64Blob(b64)); } catch (e) { } };
  C.shotLoad = function (id) {
    if (shUrl[id]) return Promise.resolve(shUrl[id]);
    if (!shP[id]) shP[id] = relay('GET', '/api/shot?id=' + encodeURIComponent(id), null).then(async function (r) {
      var d = null; try { d = await r.json(); } catch (e) { }
      if (!r.ok || !d || !d.jpg) throw new Error((d && d.error) || '사진을 불러오지 못했습니다.');
      shUrl[id] = URL.createObjectURL(b64Blob(d.jpg)); return shUrl[id];
    }).finally(function () { delete shP[id]; });
    return shP[id];
  };

  // ───────── 화면 요청 가로채기 ─────────
  async function handle(url, init) {
    var method = String(init.method || 'GET').toUpperCase(), path = url.split('?')[0];
    if (!auth) { showLogin(); throw new Error('login'); }
    if (method === 'GET') {
      if (path === '/api/rev') { var r = await getRev(false); return json(Object.assign({}, r, { mes: mesOut(r), web: await siteVer() })); }
      if (path === '/api/bootstrap') {
        var rv = await getRev(false), b = JSON.parse(await getDoc('boot', String(rv.rev)));
        b.isLocal = false; b.isAdmin = false; b.adminPwLen = 0; b.web = await siteVer(); b.now = rv.now; b.rev = rv.rev; b.mes = mesOut(rv);
        b.settings = b.settings || {}; b.settings.menuHide = (b.settings.menuHide || []).filter(function (k) { return k !== 'admin' && k !== 'settings'; }).concat(['admin', 'settings']);   // 관리자·서버 설정은 사내에서만
        return json(b);
      }
      if (path === '/api/records') { var r1 = await getRev(false); return jsonText(await getDoc('records', String(r1.rev))); }
      if (path === '/api/effects') { var r2 = await getRev(false); return jsonText(await getDoc('effects', String(r2.eff))); }
      if (path === '/api/mes/overview') return json(await getMes());
      if (/^\/api\/mes\/(mold|worker|material)$/.test(path)) return relay('GET', url, null);
      return json({ error: MSG.inhouse }, 403);
    }
    if (method === 'POST' && path === '/api/records') return relay('POST', path, typeof init.body === 'string' ? init.body : '');
    if (method === 'PUT' && /^\/api\/records\/[0-9a-f]{6,40}$/.test(path)) return relay('PUT', path, typeof init.body === 'string' ? init.body : '');
    if (method === 'POST' && path === '/api/ocr') return relayOcr(typeof init.body === 'string' ? init.body : '');
    return json({ error: MSG.inhouse }, 403);
  }
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url === '/') return realFetch('./', init);
    if (url.indexOf('/brief/index.json') === 0) return briefIndex();   // 어제 요약의 날짜 목록은 사본에서
    if (url.indexOf('/api/') !== 0) return realFetch(input, init);
    return handle(url, init || {});
  };

  // ───────── 위쪽 안내 띠: 사내 PC에서 자료가 안 올라올 때 ─────────
  function bar() {
    var el = byId('remote-bar'); if (el) return el;
    var host = byId('body'); if (!host) return null;
    el = document.createElement('div'); el.id = 'remote-bar'; el.hidden = true;
    el.style.cssText = 'background:#fff3cd;color:#7a5200;border-bottom:1px solid #f0d58a;padding:8px 14px;font-size:.9rem;font-weight:600;';
    host.insertBefore(el, host.firstChild); return el;
  }
  function paintBar() {
    if (fatal) return; var el = bar(); if (!el) return;
    var age = revUpd ? Math.floor((Date.now() - revUpd) / 60000) : 0;
    if (age < 3) { el.hidden = true; return; }
    var d = new Date(revUpd), p = function (n) { return String(n).padStart(2, '0'); };
    el.hidden = false;
    el.textContent = '사내 PC에서 자료가 ' + (age >= 120 ? Math.floor(age / 60) + '시간' : age + '분') + '째 올라오지 않고 있습니다 (' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ' 자료). 지금은 등록·수정이 되지 않을 수 있습니다.';
  }
  setInterval(paintBar, 30000);

  // ───────── 아래쪽: 밖에서 접속 중 표시 + 로그아웃 ─────────
  function foot() {
    if (byId('remote-foot') || !auth) return;
    var f = document.createElement('div'); f.id = 'remote-foot';
    f.style.cssText = 'text-align:center;padding:10px 12px 18px;color:#7b8494;font-size:.82rem;';
    f.appendChild(document.createTextNode('인터넷 접속' + (auth.id ? ' · ' + auth.id : '') + ' · '));
    var b = document.createElement('button'); b.type = 'button'; b.textContent = '로그아웃';
    b.style.cssText = 'border:0;background:none;color:#2f5496;text-decoration:underline;font-size:inherit;padding:4px;cursor:pointer;';
    b.addEventListener('click', function () { if (confirm('로그아웃할까요? 이 기기에 보관된 자료도 지워집니다.')) logout(); });
    f.appendChild(b); document.body.appendChild(f);
  }
  if (!auth) showLogin(); else foot();
})();
