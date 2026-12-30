// 4공장 사출 조건변경 관리판 - 화면 (공통·기록 목록·상세·등록)
'use strict';

const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { } } };
// 서버에 닿지 않을 때(서버 꺼짐, 사내망 밖 와이파이, 모바일 데이터) 보여 줄 마지막 자료 — 이 기기의 브라우저에만 보관한다 (2026-11-20 사용자 요청)
const OFF = {
  put(k, d) { try { localStorage.setItem('off.' + k, JSON.stringify(d)); } catch (e) { } },
  get(k) { try { const s = localStorage.getItem('off.' + k); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
};
const S = {
  boot: null, records: [], rev: 0, mes: null, mesStamp: '', view: 'machines', online: true, cached: false, offAt: '',   // 첫 화면 = 사출기별 현황 (2026-11-17 사용자 요청)
  token: ls.get('adminToken') || '', isAdmin: false, lang2: (v => v === '1' ? 'vi' : (v === 'vi' || v === 'id') ? v : '')(ls.get('lang2')),   // 보조 언어: '' 없음 / 'vi' 베트남어 / 'id' 인도네시아어
  f: { q: '', from: '', to: '', machine: '', engineer: '', status: '', param: '', eff: '', sort: 'newest' },
  page: 1, cmp: [], multiOnly: false, mcFilter: 'all', adminTab: 'stats', setTab: 'screen', statDays: 30, covDays: 7, openStd: null,
  effects: {}, effStamp: ''   // 조건변경 효과 판정 (서버 계산): 기록 id → { v, d, b, at, a, early }
};
const M = { byNoMold: new Map(), byMold: new Map(), byNo: new Map(), molds: {}, current: {}, machines: [], effCache: new Map(), alerts: [], alertsByNo: new Map(), bal: new Map(), balList: [], board: {} };
const P = {}; PARAMS.forEach(p => { P[p.key] = p; });
const PAGE = 20;
// ── 다색 호기 (설비정보의 스크류가 2개 이상, 1~4호기): 스크류별·금형(1차·2차)별로 조건을 따로 적는다 (2026-11-21 사용자 요청)
// 값 이름: 1번째는 항목 이름 그대로('injPress'), 2번째부터 '@번호'('injPress@2') → 예전 기록·MES 조건은 그대로 1번 스크류·1차 금형으로 읽힌다
const UMAX = { screw: 4, mold: 2 };
const vkey = (p, u) => u > 1 ? p.key + '@' + u : p.key;
const vsplit = k => { const i = String(k).indexOf('@'); return i < 0 ? [k, 1] : [k.slice(0, i), +k.slice(i + 1) || 1]; };
const baseP = k => P[vsplit(k)[0]];
const pMax = p => p.per ? UMAX[p.per] : 1;

// ───────── 도구 ─────────
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 보조 언어 문구: 베트남어는 호출할 때 넘긴 값(없으면 lang.js 의 LANG_VI), 인도네시아어는 lang.js 의 LANG_ID 에서 한국어 문구로 찾는다
// 문구 안에 숫자가 들어가는 경우(예: "… 3건 이상 …")는 사전에 숫자 자리를 # 으로 적어 둔다
const dict = (d, ko) => { if (d[ko]) return d[ko]; const nums = []; const t = d[String(ko).replace(/\d+/g, n => { nums.push(n); return '#'; })]; return t ? t.replace(/#/g, () => nums.shift()) : ''; };
const second = (ko, vi) => S.lang2 === 'vi' ? (vi || dict(LANG_VI, ko)) : S.lang2 === 'id' ? dict(LANG_ID, ko) : '';
const L = (ko, vi) => { const s = second(ko, vi); return s ? ko + '<span class="vi">' + s + '</span>' : ko; };
const Lo = (ko, vi) => { const s = second(ko, vi); return s ? ko + ' · ' + s.replace(/<[^>]+>/g, '') : ko; };
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const dayDiff = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 86400000);
const shiftKo = s => s === 'B' ? '야간' : '주간';
const shiftL = s => s === 'B' ? L('야간', 'Ca đêm') : L('주간', 'Ca ngày');
const rate = (n, d) => d > 0 ? n / d * 100 : null;
const fmtPct = v => v == null ? '—' : (v >= 10 ? v.toFixed(1) : v.toFixed(2)) + '%';
const fmtN = v => v == null ? '—' : Math.round(v).toLocaleString('ko-KR');
const num = s => { s = String(s || ''); if (/^-?\d+\.\d+$/.test(s)) s = s.replace(/0+$/, '').replace(/\.$/, ''); return s; };
const ST_VI = { '정상': 'Bình thường', '이상': 'Bất thường', '미확인': 'Chưa xác nhận' };
const stCls = s => s === '정상' ? 'ok' : s === '이상' ? 'bad' : 'unk';
const pill = s => '<span class="pill ' + stCls(s) + '">' + L(esc(s), ST_VI[s]) + '</span>';
const IC = {
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v14"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  down: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/>',
  gear: '<path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2.5"/><circle cx="9" cy="12" r="2.5"/><circle cx="17" cy="18" r="2.5"/>'
};
const ic = (n, c) => '<svg class="ic ' + (c || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[n] + '</svg>';

function toast(msg, kind) {
  const el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.textContent = msg;
  $('#toast-root').appendChild(el); setTimeout(() => el.classList.add('out'), 3200); setTimeout(() => el.remove(), 3700);
}

// ms = 응답을 기다리는 시간. PC가 절전에서 깨어나거나 네트워크가 바뀌면 요청이 답 없이 멈춰 있을 수 있어서, 시간이 지나면 끊고 다시 시도하게 한다
async function api(method, url, body, ms) {
  const h = {}; if (body !== undefined) h['Content-Type'] = 'application/json'; if (S.token) h['X-Admin-Token'] = S.token;
  const ac = window.AbortController ? new AbortController() : null, tm = ac ? setTimeout(() => ac.abort(), ms || 30000) : 0;
  let r, d = null;
  try {
    r = await fetch(url, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined, cache: 'no-store', signal: ac ? ac.signal : undefined });
    try { d = await r.json(); } catch (e) { if (ac && ac.signal.aborted) throw e; }
  }
  catch (e) { clearTimeout(tm); setOnline(false); throw new Error('서버에 연결할 수 없습니다.'); }
  clearTimeout(tm); setOnline(true);
  if (!r.ok) {
    if (r.status === 401 && S.token && url.indexOf('/login') < 0) { S.token = ''; S.isAdmin = false; ls.set('adminToken', null); }
    throw new Error((d && d.error) || ('오류 ' + r.status));
  }
  return d;
}
const OUTSIDE_URL = 'https://f4board.github.io/';   // 회사 밖에서 여는 화면 주소 (GitHub Pages, 외부접속 폴더 안내서 참고). 주소가 바뀌면 여기만 고친다
function setOnline(v) { S.online = v; offBanner(); }
function offBanner() {
  const o = $('#offline'); if (!o) return; o.hidden = S.online; if (S.online) return;
  // 서버에 닿지 않는 동안(서버 꺼짐, 사내망 밖 와이파이, 모바일 데이터)에는 마지막으로 받은 자료를 그대로 보여 준다
  const t = S.boot ? '서버에 연결되지 않아 <b>' + esc(String(S.offAt || '').slice(5, 16)) + '</b> 에 받은 마지막 자료를 보여 주고 있습니다. 연결되면 자동으로 최신 자료로 바뀝니다.' : '서버에 연결할 수 없습니다. 연결되면 자동으로 다시 엽니다.';
  // 회사 밖(LTE·집)에서는 이 사내 주소가 서버에 닿지 않는다 → 밖에서 여는 화면(외부접속)으로 넘어가는 버튼 (2026-11-27 사용자 요청). 밖에서 여는 화면 자신(window.REMOTE)에는 붙이지 않는다
  const out = window.REMOTE ? '' : ' <a class="off-out" href="' + OUTSIDE_URL + '" target="_blank" rel="noopener">' + L('와이파이가 없으면 여기를 누르세요', 'Không có Wi-Fi thì bấm vào đây') + ' ›</a>';
  if (o.innerHTML !== t + out) o.innerHTML = t + out;
  const a = $('#mes-age'); if (a) a.textContent = mesAge();
}

// ───────── 데이터 ─────────
function applyBoot(d, cached) {
  S.boot = d;
  if (cached) S.isAdmin = false;
  else { S.isAdmin = !!d.isAdmin; if (!S.isAdmin && S.token) { S.token = ''; ls.set('adminToken', null); } }
  applyLang(); normRecords();
}
async function loadBoot(ms) { const d = await api('GET', '/api/bootstrap', undefined, ms); applyBoot(d); OFF.put('boot', d); }
// 표시 언어: 이 기기에서 직접 고른 값(localStorage lang2: 'ko' | 'vi' | 'id')이 있으면 그것, 없으면 [서버 설정]의 기본 표시 언어
function applyLang() {
  const v = ls.get('lang2'), def = (S.boot && S.boot.settings && S.boot.settings.defaultLang) || '';
  S.lang2 = v === '1' ? 'vi' : (v === 'vi' || v === 'id') ? v : v === 'ko' ? '' : (def === 'vi' || def === 'id' ? def : '');
}
// [서버 설정]에서 정한 메뉴 순서·숨김·첫 화면
const stg = () => (S.boot && S.boot.settings) || {};
const menuOrder = () => { const o = (stg().menuOrder || []).filter(k => VIEWS.some(v => v.key === k)); VIEWS.forEach((v, i) => { if (o.indexOf(v.key) < 0) o.splice(i ? o.indexOf(VIEWS[i - 1].key) + 1 : 0, 0, v.key); }); return o; };
const menuViews = () => { const hide = stg().menuHide || []; return menuOrder().filter(k => hide.indexOf(k) < 0).map(k => VIEWS.find(v => v.key === k)); };
const homeView = () => { const h = stg().homeView; return VIEWS.some(v => v.key === h) ? h : 'machines'; };
const hmMin = (s, d) => { const m = /^(\d\d):(\d\d)$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : d; };
function applyRecords(d) { S.records = d.records || []; S.rev = d.rev; normRecords(); M.effCache.clear(); }
async function loadRecords(ms) { const d = await api('GET', '/api/records', undefined, ms); applyRecords(d); OFF.put('records', d); }
function applyEffects(d) { S.effects = d.effects || {}; S.effStamp = d.stamp || ''; M.effCache.clear(); }
async function loadEffects(ms) { const d = await api('GET', '/api/effects', undefined, ms); applyEffects(d); OFF.put('effects', d); }
async function loadMes(ms) { const d = await api('GET', '/api/mes/overview', undefined, ms); applyMes(d); OFF.put('mes', d); }
// 이 기기에 보관해 둔 마지막 자료로 화면을 채운다 (보관된 것이 없으면 false). 관리자 접속은 서버에 닿아야 확인되므로 꺼 둔다
function loadCached() {
  const b = OFF.get('boot'), r = OFF.get('records'), m = OFF.get('mes'); if (!b || !r || !m) return false;
  applyBoot(b, true); applyRecords(r); applyMes(m); applyEffects(OFF.get('effects') || {});
  S.cached = true; S.offAt = ls.get('off.at') || b.now || ''; return true;
}
function applyMes(d) {
  S.mes = d; S.mesStamp = d.stamp || '';
  M.byNoMold.clear(); M.byMold.clear(); M.byNo.clear(); M.effCache.clear();
  M.molds = d.molds || {}; M.machines = (d.machines || []).map(a => ({ no: a[0], code: a[1], capa: a[2], group: a[3] }));
  M.current = {}; Object.keys(d.current || {}).forEach(k => { const a = d.current[k]; M.current[k] = { mold: a[0], item: a[1], shift: a[2], start: a[3], state: a[4], material: a[5] || '' }; });
  (d.aggs || []).forEach(a => {
    // lp·lr = LH 생산·실불량, rp·rr = RH 생산·실불량 (LH/RH 구분이 없는 품목은 0), fake = 허수불량
    const o = { date: a[0], shift: a[1], no: a[2], mold: a[3], prod: a[4], bad: a[5], real: a[6], silver: a[7], lp: a[8] || 0, lr: a[9] || 0, rp: a[10] || 0, rr: a[11] || 0, fake: a[12] || 0,
      cs: a[13] || 0, sh: a[14] || 0, std: a[15] || 0,   // C/T: 가동 시간(초, 비가동 제외), 타수, 기준 C/T(초) → 실 C/T = cs / sh
      ord: a[0] + (a[1] === 'A' ? '0' : '1') };
    const push = (map, k) => { let l = map.get(k); if (!l) map.set(k, l = []); l.push(o); };
    push(M.byNoMold, o.no + '|' + o.mold); push(M.byMold, o.mold); push(M.byNo, o.no);
  });
  // 불량 알림 (서버가 판정: 실불량률이 기준 이상이거나 평소보다 크게 튄 호기·금형, 지금 조와 직전 조)
  M.alerts = d.alerts || []; M.alertsByNo = new Map();
  M.alerts.forEach(a => { let l = M.alertsByNo.get(a.no); if (!l) M.alertsByNo.set(a.no, l = []); l.push(a); });
  // LH↔RH, 주간↔야간 비교 (서버가 최근 cmpDays 일을 호기+금형별로 계산; lr·ab 에 값이 있으면 차이가 큰 것)
  M.balList = d.bal || []; M.bal = new Map(); M.balList.forEach(b => M.bal.set(b.no + '|' + b.mold, b));
  M.pq = d.pq || null;   // PQ target items: { cut, n, all, from, to, made }; each board entry carries pq true/false
  M.board = d.board || {};   // 현황판: 호기 → { st 상태, stop 비가동 사유, men 작업자, img 사진 품목, sides [[구분, 품명, 지시, 총양품, 양품, 불량, 효율]] }
}
const alarmKind = a => a.high && a.spike ? '높음 · 급등' : a.high ? '높음' : '급등';
const gapOf = no => { const c = M.current[no]; const b = c && c.mold ? M.bal.get(no + '|' + c.mold) : null; return b && (b.lr || b.ab) ? b : null; };   // 지금 금형에 LR·주야간 차이가 잡힌 호기
const pr2 = x => x && x[0] > 0 ? x[1] / x[0] * 100 : null;
// 설비정보(설비정보.json: 톤수·메이커·모델·스크류 등, 관리자 화면에서 수정) — 없으면 MES 설비 마스터 값으로 대신
const EQ = no => (S.boot && S.boot.equip && S.boot.equip[String(no)]) || null;
const mcTon = no => {
  const e = EQ(no); let t = e && e.ton ? String(e.ton).replace(/[^0-9]/g, '') : '';
  if (!t) { const m = M.machines.find(x => String(x.no) === String(no)); t = m && m.capa ? ((m.capa.match(/[\d,]+/) || [''])[0]).replace(/,/g, '') : ''; }
  return t ? t + '톤' : '';
};
const mcLabel = no => { const c = M.current[no]; return '[' + no + '호기][' + (mcTon(no) || '-') + '][' + (c && c.mold ? c.mold : '-') + ']'; };
const eqLine = no => {
  const e = EQ(no); if (!e) return ''; const sc = (e.screws || []).filter(s => s.dia || s.stroke);
  return [[e.maker, e.model].filter(Boolean).join(' '), e.drive, e.clamp, sc.length ? '스크류 Φ' + sc.map(s => s.dia).join('/') : '', sc.length ? '계량거리 ' + sc.map(s => s.stroke).join('/') + 'mm' : '', e.robot ? '로봇 ' + e.robot : ''].filter(Boolean).join(' · ');
};
const nScrew = no => { const e = EQ(no); const n = e ? (e.screws || []).filter(s => s.dia || s.stroke).length : 0; return Math.max(1, Math.min(UMAX.screw, n)); };
const isMulti = no => nScrew(no) > 1;
// 단계 수 한도: 호기별로 따로 정한 값(maxBy — 사출속도·사출위치 10·11호기 8차)이 먼저, 없으면 다색 호기는 maxM(없으면 끝까지), 그 밖의 호기는 max1(없으면 끝까지)
const stMax = (p, no) => { const by = p.maxBy && p.maxBy[String(no)]; return Math.min(by || (isMulti(no) ? p.maxM : p.max1) || p.stages.length, p.stages.length); };
// 처음부터 펼쳐 보이는 칸 수: 다색 호기는 showM (시퀀스 타임 10, 핫런너 70, 금형온도 3), 그 밖에는 show. 단계 추가를 눌렀거나 값이 있는 칸은 F.shown 으로 더 펼친다
const defShow = (p, no) => (p.showM && isMulti(no)) ? p.showM : p.show;
// 이 호기에서 쓰지 않는 단계: 다색 전용(multiOnly — 온수기 회전측, 계량위치 4차(석백))은 일반 기계에서, 일반 기계 전용(singleOnly — 계량위치 4차·5차(석백))은 다색 호기에서 뺀다
const stOff = (p, k, no) => { const m = isMulti(no); return !!((!m && p.multiOnly && p.multiOnly.indexOf(k) >= 0) || (m && p.singleOnly && p.singleOnly.indexOf(k) >= 0)); };
// 일반 기계의 예전 단계 이름을 지금 이름으로 (alias1 — 계량위치 '4차(석백)' → '5차(석백)', 2026-12-11)
const stAlias = (p, k, no) => (p && p.alias1 && p.alias1[k] && !isMulti(no)) ? p.alias1[k] : k;
// 받은 기록 중 일반 기계 기록의 예전 단계 이름을 지금 이름으로 바꿔 읽는다 (화면에서만. 서버에 저장된 기록은 그대로이고, 그 기록을 수정해 저장하면 새 이름으로 저장된다)
// 다색 여부를 설비정보로 가리므로 설비정보(bootstrap)를 받은 뒤에만 한다 → applyBoot · applyRecords 양쪽에서 부른다 (여러 번 불러도 결과는 같다)
function normRecords() {
  if (!S.boot || !S.boot.equip || !S.records) return;
  S.records.forEach(r => {
    const v = r.values || {}; if (isMulti(r.machine) || Object.keys(v).some(k => k.indexOf('@') > 0)) return;
    Object.keys(v).forEach(key => { const p = P[key]; if (!p || !p.alias1) return; const st = (v[key] && v[key].stages) || []; st.forEach(s => { const to = p.alias1[s.k]; if (to && !st.some(x => x.k === to)) s.k = to; }); });
  });
}
const shownOf = (p, vk) => Math.max(F.shown[vk] || 0, defShow(p, $('#f-mc') ? $('#f-mc').value : ''));
const nUnit = (p, no) => p.per === 'screw' ? nScrew(no) : p.per === 'mold' ? (isMulti(no) ? UMAX.mold : 1) : 1;
// 기록 한 건을 묶음(스크류 1·2·3, 1차·2차 금형, 공통)으로 나눈다. 다색 기록이 아니면 묶음 하나(이름 없음)
const recMulti = rec => isMulti(rec.machine) || Object.keys(rec.values || {}).some(k => k.indexOf('@') > 0);
function unitName(per, u, no, html) {
  if (per === 'screw') { const e = EQ(no), s = e && (e.screws || [])[u - 1]; return (html ? L('스크류', 'Trục vít') : '스크류') + ' ' + u + (s && s.dia ? ' (Φ' + s.dia + ')' : ''); }
  if (per === 'mold') return html ? L(u + '차 금형', 'Khuôn ' + u) : u + '차 금형';
  return html ? L('공통', 'Chung') : '공통';
}
function unitSecs(no, values) {
  let ns = nScrew(no), nm = isMulti(no) ? UMAX.mold : 1;
  Object.keys(values || {}).forEach(k => { const x = vsplit(k), p = P[x[0]]; if (!p || !p.per) return; if (p.per === 'screw') ns = Math.max(ns, Math.min(UMAX.screw, x[1])); else nm = Math.max(nm, Math.min(UMAX.mold, x[1])); });
  const out = []; for (let u = 1; u <= ns; u++) out.push({ per: 'screw', u }); for (let u = 1; u <= nm; u++) out.push({ per: 'mold', u }); out.push({ per: '', u: 1 });
  return out;
}
const secParams = sec => PARAMS.filter(p => (p.per || '') === sec.per);
const moldName = c => { const m = M.molds[String(c || '').toUpperCase()]; return m ? m[0] : ''; };
function normMold(v) {
  v = String(v || '').trim().toUpperCase().replace(/\s+/g, ''); if (!v) return '';
  if (M.molds[v]) return v;
  if (/^\d/.test(v) && M.molds['SW' + v]) return 'SW' + v;
  return /^\d+(-\d+)?$/.test(v) ? 'SW' + v : v;
}
const recOrd = r => (r.prodDate || r.date) + (r.shift === 'A' ? '0' : '1');
const sumSlots = l => l.reduce((t, s) => ({ prod: t.prod + s.prod, bad: t.bad + s.bad, real: t.real + s.real, silver: t.silver + s.silver, lp: t.lp + (s.lp || 0), lr: t.lr + (s.lr || 0), rp: t.rp + (s.rp || 0), rr: t.rr + (s.rr || 0),
  cs: t.cs + (s.cs || 0), sh: t.sh + (s.sh || 0), stdW: t.stdW + (s.std > 0 ? s.std * s.sh : 0), stdSh: t.stdSh + (s.std > 0 ? s.sh : 0) }), { prod: 0, bad: 0, real: 0, silver: 0, lp: 0, lr: 0, rp: 0, rr: 0, cs: 0, sh: 0, stdW: 0, stdSh: 0 });
// C/T 비교: 실 C/T(가동 시간 ÷ 타수)와 기준 C/T, 차이(%)와 판정 (느림 slow / 빠름 fast / '')
function ctOf(s) {
  if (!s) return null; const act = s.sh > 0 ? s.cs / s.sh : null, std = s.stdSh > 0 ? s.stdW / s.stdSh : (s.std > 0 ? s.std : null);
  if (act == null && std == null) return null;
  const pct = act != null && std ? (act - std) / std * 100 : null, lim = +stg().ctDiff || 10;
  return { act, std, pct, flag: pct == null || s.sh < 30 ? '' : pct >= lim ? 'slow' : pct <= -lim ? 'fast' : '' };
}
const fmtSec = v => v == null ? '—' : (v >= 100 ? v.toFixed(0) : v.toFixed(1));
// 조건변경 효과 (서버 판정). 변경 전 = 직전 2개 조, 변경 후 = 이후 2개 조(그 조 시작 3시간 안에 바꿨으면 그 조부터 2개 조), 같은 호기·금형·3일 이내
// v: good 개선 / worse 악화 / same 변화 없음 / wait 확인 중 / none 판정 불가 / nobase 이전 실적 없음 / sup 같은 조에 다시 변경
const EFF = { good: ['개선', 'good'], worse: ['악화', 'worse'], same: ['변화 없음', 'same'], wait: ['확인 중', 'wait'], none: ['판정 불가', 'na'], nobase: ['이전 실적 없음', 'na'], sup: ['다시 변경됨', 'na'] };
const EFF_HINT = {
  good: '변경 전보다 실불량률이 뚜렷하게 낮아졌습니다.', worse: '변경 전보다 실불량률이 뚜렷하게 높아졌습니다. 조건을 다시 확인해 주세요.', same: '변경 전과 뚜렷한 차이가 없습니다.',
  wait: '변경 후 실적이 더 쌓이면 판정합니다.', none: '변경 후 실적이 부족해 판정하지 못했습니다.', nobase: '변경 전 실적이 없어(금형 교체 직후 등) 비교하지 못했습니다.', sup: '같은 조에 이 금형의 조건을 다시 바꾼 기록이 있어, 판정은 나중 기록에서 합니다.'
};
function effect(rec) {
  if (M.effCache.has(rec.id)) return M.effCache.get(rec.id);
  const x = S.effects[rec.id]; let out = null;
  if (x) {
    const o = a => a ? { prod: a[0], bad: a[1], real: a[2], silver: a[3] } : null;
    out = { before: o(x.b), at: o(x.at), after: o(x.a), v: x.v, d: x.d, early: !!x.early };
    if (!out.before && !out.at && !out.after) out = null;
  }
  M.effCache.set(rec.id, out); return out;
}
const effV = rec => { const e = effect(rec); return e ? e.v : ''; };
function finalVals(rec) {
  const m = new Map(); const v = rec.values || {};
  PARAMS.forEach(p => { for (let u = 1; u <= pMax(p); u++) { const key = vkey(p, u), pv = v[key]; if (!pv) continue; (pv.stages || []).forEach(s => { const x = s.a || s.b; if (x) m.set(key + '|' + s.k, { v: x, unit: pv.unit || '', fromBefore: !s.a }); }); } });
  return m;
}
const signature = rec => Array.from(finalVals(rec).entries()).map(e => e[0] + '=' + e[1].v).sort().join(';');
function changedCount(rec) { let n = 0; const v = rec.values || {}; Object.keys(v).forEach(k => (v[k].stages || []).forEach(s => { if (s.a && s.a !== s.b) n++; })); return n; }
const valueCount = rec => finalVals(rec).size;
const recTime = r => r.date + ' ' + r.time;
const byNewest = (a, b) => recTime(b).localeCompare(recTime(a)) || String(b.createdAt).localeCompare(String(a.createdAt));
const engineers = () => (S.boot.engineers || []).filter(e => e.active !== false).map(e => e.name);
const reasonKo = r => { const x = REASONS.find(q => q.key === r.reason); return x ? x.ko : (r.reason || ''); };
const reasonL = r => { const x = REASONS.find(q => q.key === r.reason); return x ? L(x.ko, x.vi) : esc(r.reason || '—'); };

// ───────── 틀(메뉴·상단) ─────────
// 메뉴 순서 (위쪽 메뉴 줄과 왼쪽 메뉴 공통). 맨 앞이 첫 화면
const VIEWS = [
  { key: 'machines', ic: 'grid', ko: '사출기별 현황', short: '사출기별 현황', vi: 'Xem theo máy ép' },
  { key: 'brief', ic: 'check', ko: '어제 요약', short: '어제 요약', vi: 'Tóm tắt hôm qua' },
  { key: 'list', ic: 'list', ko: '조건변경 기록', short: '조건변경 기록', vi: 'Lịch sử thay đổi thông số' },
  { key: 'engineers', ic: 'user', ko: '사출기사별 기록', short: '기사별 기록', vi: 'Bản ghi theo kỹ thuật viên' },
  { key: 'molds', ic: 'swap', ko: '동일 금형 기록', short: '동일 금형', vi: 'Bản ghi cùng khuôn' },
  { key: 'standard', ic: 'check', ko: '기준조건 후보', short: '기준조건 후보', vi: 'Thông số tham khảo' },
  { key: 'ctloss', ic: 'refresh', ko: 'C/T 손실 현황', short: 'C/T 손실', vi: 'Tổn thất C/T' },
  { key: 'admin', ic: 'lock', ko: '관리자', short: '관리자', vi: 'Quản trị' },
  { key: 'settings', ic: 'gear', ko: '서버 설정', short: '서버 설정', vi: 'Cài đặt máy chủ' }
];
// 목록 위 탭(전체·오늘·미확인·이상)과 왼쪽 메뉴가 같이 쓰는 "지금 어떤 보기인지"
function listTab() { const f = S.f, td = today(); return f.status === '미확인' ? 'unk' : f.status === '이상' ? 'bad' : (f.from === td && f.to === td) ? 'today' : 'all'; }
function setListTab(k) {
  const td = today();
  S.f.status = k === 'unk' ? '미확인' : k === 'bad' ? '이상' : ''; S.f.from = k === 'today' ? td : ''; S.f.to = k === 'today' ? td : ''; S.page = 1;
}
// MES 추출 완료 후 지난 시간 (서버 시계 기준이라 PC·휴대폰 시계가 달라도 맞음)
function mesAge() {
  const f = S.mes && S.mes.quickFinished, now = S.now || (S.boot && S.boot.now); if (!f || !now) return '';
  const off = !S.online || S.cached;   // 서버에 닿지 않는 동안에는 이 기기 시계로 "얼마나 지난 자료인지"를 계산한다
  const sec = Math.round(((off ? new Date() : new Date(now.replace(' ', 'T'))) - new Date(f.replace(' ', 'T'))) / 1000); if (!(sec >= 0)) return '';
  return sec < 60 ? '· 방금' : sec < 3600 ? '· ' + Math.floor(sec / 60) + '분 전' : sec < 172800 ? '· ' + Math.floor(sec / 3600) + '시간 전' : '· ' + Math.floor(sec / 86400) + '일 전';
}
function renderShell() {
  const td = today(), R = S.records;
  const n = { all: R.length, today: R.filter(r => r.date === td).length, unk: R.filter(r => r.status === '미확인').length, bad: R.filter(r => r.status === '이상').length };
  let run = 0, miss = 0;
  if (typeof machineInfo === 'function') M.machines.forEach(mc => { const i = machineInfo(mc); if (i.state === 'run') run++; if (i.running && i.hasRec === false) miss++; });
  const tab = S.view === 'list' ? listTab() : '';
  const nAlarm = M.alertsByNo.size, nGap = M.machines.filter(mc => gapOf(mc.no)).length;
  const sub =(k, label, v, on, red) => '<button class="sub' + (on ? ' on' : '') + '" data-act="nav-sub" data-k="' + k + '"><span>' + label + '</span><i class="cnt' + (red && v ? ' red' : '') + '">(' + v.toLocaleString() + ')</i></button>';
  const sec = (key, body) => { const x = VIEWS.find(q => q.key === key); return '<div class="nsec"><a class="nsec-t' + (S.view === key ? ' on' : '') + '" href="#/' + key + '">' + ic(x.ic) + '<span>' + L(x.ko, x.vi) + '</span></a>' + (body || '') + '</div>'; };
  $('#plant').innerHTML = '<b>' + esc(S.boot.plantName) + ' 사출 조건관리</b>';
  $('#side-act').innerHTML = '<button class="btn pri wide" data-act="new">' + ic('edit') + '<span>' + L('기록 등록', 'Thêm bản ghi') + '</span></button>';
  const subs = {
    machines: sub('alarm', L('불량 알림'), nAlarm, S.view === 'machines' && S.mcFilter === 'alarm', true) + sub('gap', L('LR · 주야간 차이'), nGap, S.view === 'machines' && S.mcFilter === 'gap', true) + sub('run', L('가동 중'), run, S.view === 'machines' && S.mcFilter === 'run') + sub('miss', L('현재 금형 기록 없음'), miss, S.view === 'machines' && S.mcFilter === 'miss', true),
    list: sub('all', L('전체 기록'), n.all, tab === 'all') + sub('today', L('오늘 등록'), n.today, tab === 'today', true) + sub('unk', L('미확인', 'Chưa xác nhận'), n.unk, tab === 'unk', true) + sub('bad', L('이상 보고', 'Bất thường'), n.bad, tab === 'bad', true)
  };
  const mv = menuViews();   // 메뉴 순서·숨김은 [서버 설정] → [화면]에서 정한다
  $('#nav').innerHTML = mv.map(v => sec(v.key, subs[v.key])).join('');
  $('#side-foot').innerHTML = '기록 반영 5초 · MES 숫자는 추출 주기마다 갱신';
  const m = S.mes || {};
  const mesChip = m.loaded
    ? '<span class="chip mes" title="MES 자동 추출 데이터 기준 시각. 새 추출이 끝나면 몇 초 안에 화면에 반영됩니다."><i></i>MES ' + esc(String(m.quickFinished || '').slice(11, 16)) + ' 기준 <em id="mes-age">' + mesAge() + '</em></span>'
    : '<span class="chip mes off" title="MES 추출 데이터를 읽지 못했습니다"><i></i>MES 미연결</span>';
  $('#top').innerHTML =
    '<a class="brand" href="#/' + homeView() + '"><img class="logo-img" src="logo.png" alt="성우플라텍 로고"><span class="brand-t"><b>SUNG WOO PLATECH</b><small>성우플라텍 ' + esc(S.boot.plantName) + ' 사출</small></span></a>' +
    '<nav class="topnav">' + mv.map(x => {
      const s2 = second(x.short, x.short === x.ko ? x.vi : '');   // 사출기별 현황 메뉴에는 불량 알림이 걸린 호기 수를 빨간 숫자로
      return '<a href="#/' + x.key + '" class="' + (S.view === x.key ? 'on' : '') + '"><span>' + esc(x.short) + (x.key === 'machines' && nAlarm ? '<i class="nbadge" title="불량 알림 ' + nAlarm + '대">' + nAlarm + '</i>' : '') + '</span>' + (s2 ? '<span class="vi">' + s2 + '</span>' : '') + '</a>';
    }).join('') + '</nav>' +
    '<div class="top-r">' + mesChip +
    '<select class="tbtn" id="lang-sel" aria-label="표시 언어" title="한국어 아래에 베트남어 또는 인도네시아어를 함께 표시">' + Object.keys(LANG_NAMES).map(k => '<option value="' + k + '"' + (S.lang2 === k ? ' selected' : '') + '>' + LANG_NAMES[k] + '</option>').join('') + '</select>' +
    '<button class="tbtn" data-act="share">' + ic('share') + '공유</button>' +
    (S.isAdmin ? '<a class="tbtn on" href="#/admin">' + ic('lock') + '<span>관리자 접속 중</span></a>' : '') + '</div>';
}
function pageHead(title, sub, extra) {
  const v = VIEWS.find(x => x.key === S.view) || VIEWS[0];
  return '<div class="ph"><div class="ph-t">' + ic(v.ic) + '<h1>' + title + '</h1><p>' + sub + '</p></div><div class="ph-r">' + (extra || '') +
    '<button class="btn pri" data-act="new">' + ic('plus') + '<span>' + L('기록 등록', 'Thêm bản ghi') + '</span></button></div></div>';
}

// C/T 손실 현황 (2026-12-11 사용자 요청): 매일 아침 analysis\ct_loss.ps1 이 만든 화면(web\ct\)을 그대로 넣어 보여 준다. 숫자 계산은 그 스크립트가 한다
function viewCtLoss() {
  if (window.REMOTE) {
    // 휴대폰 데이터로 여는 화면 (2026-12-11 사용자 요청): 화면 틀(ct/index.html)은 사이트에 있고, 자료는 로그인한 뒤 인터넷 DB 사본에서 받아 건넨다 (remote.js 의 ctState)
    const st = window.REMOTE.ctState ? window.REMOTE.ctState(() => { if (S.view === 'ctloss') render(); }) : 'fail';
    if (st !== 'ok') return '<div class="empty">' + (st === 'fail' ? L('C/T 손실 자료를 받지 못했습니다. 잠시 뒤 다시 시도합니다.', 'Chưa tải được dữ liệu tổn thất C/T. Sẽ thử lại sau.') : L('불러오는 중…')) + '</div>';
    return '<iframe id="ct-frame" class="ct-frame" title="C/T 손실 현황" src="ct/index.html?v=' + encodeURIComponent(window.REMOTE.ver || '') + '&d=' + encodeURIComponent(window.REMOTE.ctStamp().replace(/\D/g, '')) + '"></iframe>';
  }
  return '<iframe id="ct-frame" class="ct-frame" title="C/T 손실 현황" src="/ct/index.html?d=' + today().replace(/-/g, '') + '"></iframe>';
}

function render() {
  renderShell();
  const fn = { brief: viewBrief, list: viewList, machines: viewMachines, engineers: viewEngineers, molds: viewMolds, standard: viewStandard, ctloss: viewCtLoss, admin: viewAdmin, settings: viewSettings }[S.view] || viewMachines;
  $('#main').innerHTML = fn();
  if (S.view === 'list') renderListBody();
}
function softRender() {
  // 자동 갱신 때: 입력 중인 칸이 있으면 화면을 통째로 바꾸지 않는다
  renderShell();
  const ae = document.activeElement; const typing = ae && $('#main').contains(ae) && /INPUT|SELECT|TEXTAREA/.test(ae.tagName);
  if (S.view === 'list') { renderListBody(); return; }
  if (S.view === 'settings' && S.isAdmin) return;
  if (S.view === 'brief') return;   // 어제 요약(넣어 둔 화면)이 5초마다 다시 열리지 않게
  if (S.view === 'ctloss' && $('#ct-frame')) return;   // 넣어 둔 C/T 손실 화면이 5초마다 다시 열리지 않게   // 설정을 고치는 중에 화면이 다시 그려져 입력한 값이 사라지지 않게
  if (!typing) render();
}

// ───────── 조건변경 기록 (목록) ─────────
function filtered() {
  const f = S.f, q = f.q.trim().toLowerCase();
  const r = S.records.filter(x =>
    (!f.machine || String(x.machine) === f.machine) && (!f.engineer || x.engineer === f.engineer) && (!f.status || x.status === f.status) &&
    (!f.param || (x.values && Object.keys(x.values).some(k => vsplit(k)[0] === f.param))) && (!f.from || x.date >= f.from) && (!f.to || x.date <= f.to) && (!f.eff || effV(x) === f.eff) &&
    (!q || [x.mold, x.product, x.engineer, x.worker, x.result, x.note, x.reasonText, x.material, x.machine + '호기'].join(' ').toLowerCase().indexOf(q) >= 0));
  if (f.sort === 'oldest') r.sort((a, b) => byNewest(b, a)); else if (f.sort === 'machine') r.sort((a, b) => a.machine - b.machine || byNewest(a, b)); else r.sort(byNewest);
  return r;
}
function viewList() {
  const f = S.f;
  const opt = (v, t, cur) => '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>';
  return pageHead(L('조건변경 기록', 'Lịch sử thay đổi thông số'), L('변경 이력과 사유, MES 실적을 한 곳에서 확인합니다.', 'Xem lịch sử thay đổi, lý do và kết quả MES tại đây.'),
      '<button class="btn" data-act="refresh">' + ic('refresh') + '<span>' + L('새로고침', 'Làm mới') + '</span></button>') +
    '<div class="kpis" id="kpis"></div>' +
    '<div class="filters">' +
    '<div class="f-row"><label class="search">' + ic('search') + '<input id="f-q" type="search" placeholder="' + esc(Lo('검색 · 금형, 품명, 기사, 작업자', 'Tìm khuôn, sản phẩm, nhân viên')) + '" value="' + esc(f.q) + '" aria-label="기록 검색"></label>' +
    '<input id="f-from" type="date" value="' + esc(f.from) + '" aria-label="시작일"><span class="dash">–</span><input id="f-to" type="date" value="' + esc(f.to) + '" aria-label="종료일">' +
    '<button class="btn sm" data-act="range" data-d="7">' + L('7일', '7 ngày') + '</button><button class="btn sm" data-act="range" data-d="all">' + L('전체 기간', 'Tất cả') + '</button></div>' +
    '<div class="f-row sel">' +
    '<select id="f-machine" aria-label="사출기 필터">' + opt('', Lo('전체 사출기', 'Tất cả máy ép'), f.machine) + M.machines.map(m => opt(m.no, mcLabel(m.no), f.machine)).join('') + '</select>' +
    '<select id="f-engineer" aria-label="기사 필터">' + opt('', Lo('전체 기사', 'Tất cả kỹ thuật viên'), f.engineer) + (S.boot.engineers || []).map(e => opt(e.name, e.name, f.engineer)).join('') + '</select>' +
    '<select id="f-status" aria-label="상태 필터">' + opt('', Lo('전체 상태', 'Tất cả trạng thái'), f.status) + ['정상', '이상', '미확인'].map(s => opt(s, Lo(s, ST_VI[s]), f.status)).join('') + '</select>' +
    '<select id="f-param" aria-label="조건항목 필터">' + opt('', Lo('전체 조건항목', 'Tất cả thông số'), f.param) + PARAMS.map(p => opt(p.key, Lo(p.ko, p.vi), f.param)).join('') + '</select>' +
    '<select id="f-eff" aria-label="변경 효과 필터" title="변경 전·후 MES 실불량률로 자동 판정한 결과">' + opt('', '전체 효과', f.eff) + ['worse', 'good', 'same', 'wait'].map(k => opt(k, '효과 · ' + EFF[k][0], f.eff)).join('') + '</select>' +
    '</div></div>' +
    '<div class="list-h"><div class="tabs" id="tabs"></div><div class="list-hr"><span id="cmp-bar"></span><span id="list-n" class="mut"></span>' +
    '<select id="f-sort" aria-label="정렬">' + opt('newest', Lo('최신 일시순', 'Mới nhất trước'), f.sort) + opt('oldest', Lo('오래된 일시순', 'Cũ nhất trước'), f.sort) + opt('machine', Lo('사출기 번호순', 'Theo số máy'), f.sort) + '</select></div></div>' +
    '<div class="tlist"><div class="rec-head"><span class="chk"></span><div class="rec-cols"><span>' + L('일시', 'Thời gian') + '</span><span>' + L('사출기', 'Máy ép') + '</span><span>' + L('금형 · 품명', 'Khuôn · Sản phẩm') + '</span><span>' + L('기사', 'Kỹ thuật viên') + '</span>' +
    '<span class="c-nums"><span class="c-nh">C/T · 사출 · 냉각 (초)</span><span class="c-n" title="기준 C/T (초) · MES 기준정보의 사출 공정 값">' + L('기준 C/T', 'C/T chuẩn') + '</span><span class="c-n" title="공정 C/T (초) · 기록에 적힌 싸이클타임">' + L('공정 C/T', 'C/T công đoạn') + '</span><span class="c-n" title="평균 C/T (초) · 기록한 조의 MES 실적으로 계산한 평균 = (작업 시간 − 비가동 시간) ÷ 타수">' + L('평균 C/T', 'C/T trung bình') + '</span>' +
    '<span class="c-n" title="기록에 적힌 사출시간 (초)">' + L('사출시간', 'T.gian phun') + '</span><span class="c-n" title="기록에 적힌 냉각시간 (초)">' + L('냉각시간', 'T.gian làm mát') + '</span></span>' +
    '<span>' + L('실불량률 (전 → 후)', 'Tỷ lệ lỗi') + '</span><span>' + L('상태', 'Trạng thái') + '</span></div></div>' +
    '<div id="list"></div></div><div id="pager"></div>' +
    '<p class="foot-note">' + L('기록은 기사·작업자가 직접 입력한 값이며 사출기의 실시간 운전값이 아닙니다. 불량률은 MES 생산실적(자동 추출) 기준입니다.', 'Thông số do người dùng ghi, không phải dữ liệu máy trực tiếp. Tỷ lệ lỗi lấy từ MES.') + '</p>';
}
function effChip(rec) {
  const e = effect(rec); if (!e) return '<span class="eff none">' + (S.mes && S.mes.loaded ? 'MES 실적 없음' : '') + '</span>';
  // 변경 전 생산이 너무 적어 "이전 실적 없음"으로 판정된 기록은 변경 전 숫자를 보이지 않는다 (2개 만든 조의 0.00% 같은 값이 "0.00% → …" 로 보이던 것)
  const b = e.v !== 'nobase' && e.before && e.before.prod > 0 ? rate(e.before.real, e.before.prod) : null;
  const src = e.after && e.after.prod > 0 ? e.after : e.at; const a = src && src.prod > 0 ? rate(src.real, src.prod) : null;
  if (a == null && b == null) return '<span class="eff none"></span>';
  const k = EFF[e.v] || EFF.none;
  return '<span class="eff ' + k[1] + '" title="실불량률(관리성 불량 제외) · 변경 전 2개 조 → 변경 후 · ' + esc(EFF_HINT[e.v] || '') + '"><small>' + L('실불량', 'Lỗi') + '</small>' + (b != null ? fmtPct(b) + ' → ' : '') + '<b>' + fmtPct(a) + '</b><i class="ev">' + k[0] + '</i></span>';
}
// 목록에서 바로 보는 기준 C/T · 공정 C/T · 평균 C/T · 사출시간 · 냉각시간 (2026-11-25 사용자 요청: 기록을 누르지 않고도 보이게. "차이" 칸은 11-25 에 넣었다가 11-26 사용자 지시로 삭제)
//  기준 C/T · 평균 C/T = 그 호기·금형이 기록한 조(주/야)에 낸 MES 실적 (평균 C/T = 가동 시간 ÷ 타수). 그 조 실적이 아직 없으면 기준 C/T 만 가장 최근 조의 값으로 채운다
//   평균 C/T 는 2026-11-26 사용자 요청으로 이름만 바꾼 것 (전에는 "실제 C/T"). 다른 화면(사출기별 현황 · MES 표)은 그대로 "실 C/T"
//  공정 C/T · 사출시간 · 냉각시간 = 기록에 적힌 값 (변경 후, 없으면 변경 전). 공정 C/T = 조건항목 '싸이클타임'(cycle). 다색 호기의 사출시간은 스크류 순서대로 1 / 2 / 3
function recCt(r) {
  const all = M.byNoMold.get(r.machine + '|' + r.mold) || [], ord = recOrd(r), l = all.filter(s => s.ord === ord);
  const c = l.length ? ctOf(sumSlots(l)) : null; let std = c ? c.std : null;
  if (std == null) { const o = all.concat(M.byMold.get(r.mold) || []).filter(s => s.std > 0).sort((a, b) => a.ord < b.ord ? 1 : a.ord > b.ord ? -1 : 0)[0]; if (o) std = o.std; }
  return { std, act: c ? c.act : null, pct: c ? c.pct : null, flag: c ? c.flag : '' };
}
function recVals(r, key) {
  const p = P[key], out = [];
  for (let u = 1; u <= pMax(p); u++) { const pv = (r.values || {})[vkey(p, u)], s = pv && (pv.stages || [])[0]; if (s && (s.a || s.b)) out.push({ u, v: s.a || s.b, b: s.b, chg: !!(s.a && s.b && s.a !== s.b) }); }
  return out;
}
function recNums(r) {
  const c = recCt(r);
  const cell = (lab, vi, tip, body) => '<span class="c-n' + (body ? '' : ' none') + '" title="' + esc(tip) + '"><small>' + L(lab, vi) + '</small>' + (body || '<em>—</em>') + '</span>';
  const val = (key, lab, vi) => {
    const p = P[key], l = recVals(r, key), named = pMax(p) > 1 && recMulti(r);
    const tip = p.ko + ' (초)' + (l.length ? ' · ' + l.map(x => (named ? unitName(p.per, x.u, r.machine) + ' ' : '') + (x.chg ? x.b + ' → ' + x.v : x.v)).join(' · ') : ' · 기록에 적지 않음');
    return cell(lab, vi, tip, l.map(x => '<b' + (x.chg ? ' class="chg"' : '') + '>' + esc(x.v) + '</b>').join('<i>/</i>'));
  };
  return '<span class="c-nums">' +
    cell('기준 C/T', 'C/T chuẩn', '기준 C/T (초) · MES 기준정보의 사출 공정 값', c.std != null ? '<b>' + fmtSec(c.std) + '</b>' : '') +
    val('cycle', '공정 C/T', 'C/T công đoạn') +
    cell('평균 C/T', 'C/T trung bình', '평균 C/T (초) · 기록한 조의 MES 실적으로 계산한 평균 = (작업 시간 − 비가동 시간) ÷ 타수' + (c.pct != null ? ' · 기준 대비 ' + (c.pct > 0 ? '+' : '') + c.pct.toFixed(0) + '%' : c.act == null ? ' · 그 조의 MES 실적이 아직 없음' : ''),
      c.act != null ? '<b' + (c.flag === 'slow' ? ' class="red"' : '') + '>' + fmtSec(c.act) + '</b>' : '') +
    val('injTime', '사출시간', 'T.gian phun') + val('coolT', '냉각시간', 'T.gian làm mát') + '</span>';
}
function recRow(r) {
  const on = S.cmp.indexOf(r.id) >= 0;
  return '<div class="rec ' + stCls(r.status) + (S.fresh && S.fresh.has(r.id) ? ' fresh' : '') + '"><label class="chk" title="비교할 기록 선택"><input type="checkbox" data-cmp="' + r.id + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(r.mold + ' ' + recTime(r)) + ' 비교 선택"></label>' +
    '<button class="rec-main rec-cols" data-act="detail" data-id="' + r.id + '">' +
    '<span class="c-dt"><b>' + esc(r.date) + '</b><small>' + esc(r.time) + ' · ' + shiftKo(r.shift) + '</small></span>' +
    '<span class="c-mc">' + r.machine + '호기</span>' +
    '<span class="c-mold"><b>' + esc(r.mold) + '</b><small>' + esc(r.product || moldName(r.mold) || '—') + '</small></span>' +
    '<span class="c-who"><small>' + L('기사', 'Kỹ thuật viên') + '</small><b>' + esc(r.engineer) + '</b></span>' +
    recNums(r) +
    '<span class="c-eff">' + effChip(r) + '</span>' +
    '<span class="c-st">' + pill(r.status) + '</span></button></div>';
}
function renderListBody() {
  if (!$('#list')) return;
  const rows = filtered(); const pages = Math.max(1, Math.ceil(rows.length / PAGE)); if (S.page > pages) S.page = pages;
  const mcs = new Set(rows.map(r => r.machine)); let chg = 0; rows.forEach(r => { chg += changedCount(r); });
  const bad = rows.filter(r => r.status === '이상').length; const td = today();
  $('#kpis').innerHTML =
    '<div class="kpi"><span>' + L('전체 등록 기록', 'Tổng số bản ghi') + '</span><b>' + S.records.length.toLocaleString() + '<i>건</i></b><small>오늘 ' + S.records.filter(r => r.date === td).length + '건</small></div>' +
    '<div class="kpi"><span>' + L('조회 사출기', 'Máy đang hiển thị') + '</span><b>' + mcs.size + '<i>/ ' + M.machines.length + '대</i></b><small>조회 ' + rows.length.toLocaleString() + '건</small></div>' +
    '<div class="kpi"><span>' + L('조회 변경 항목', 'Thông số đã thay đổi') + '</span><b>' + chg.toLocaleString() + '<i>개</i></b><small>변경 전·후 값이 다른 칸</small></div>' +
    '<div class="kpi warn"><span>' + L('조회 이상 보고', 'Báo cáo bất thường') + '</span><b>' + bad + '<i>건</i></b><small>미확인 ' + rows.filter(r => r.status === '미확인').length + '건</small></div>';
  $('#list-n').textContent = '조회 ' + rows.length.toLocaleString() + '건';
  const R = S.records, tab = listTab();
  const tb = (k, label, v, red) => '<button class="' + (tab === k ? 'on' : '') + '" data-act="tab" data-k="' + k + '">' + label + ' <i class="cnt' + (red && v ? ' red' : '') + '">' + v.toLocaleString() + '</i></button>';
  $('#tabs').innerHTML = tb('all', L('전체', 'Tất cả'), R.length) + tb('today', L('오늘', 'Hôm nay'), R.filter(r => r.date === td).length) + tb('unk', L('미확인', 'Chưa xác nhận'), R.filter(r => r.status === '미확인').length, true) + tb('bad', L('이상 보고', 'Bất thường'), R.filter(r => r.status === '이상').length, true);
  const page = rows.slice((S.page - 1) * PAGE, S.page * PAGE);
  $('#list').innerHTML = page.length ? page.map(recRow).join('') :
    '<div class="empty"><b>' + (S.records.length ? '조건에 맞는 기록이 없습니다.' : '아직 등록된 기록이 없습니다.') + '</b><p>' + (S.records.length ? '검색어나 기간을 바꿔 보세요.' : '오른쪽 위 [기록 등록]을 눌러 첫 조건 기록을 남겨 보세요. 호기만 고르면 현재 금형과 품명이 자동으로 들어갑니다.') + '</p></div>';
  $('#pager').innerHTML = rows.length > PAGE ? '<span>' + ((S.page - 1) * PAGE + 1) + '–' + Math.min(S.page * PAGE, rows.length) + ' / ' + rows.length.toLocaleString() + '건</span><div><button class="btn sm" data-act="page" data-d="-1"' + (S.page <= 1 ? ' disabled' : '') + '>이전</button><b>' + S.page + ' / ' + pages + '</b><button class="btn sm" data-act="page" data-d="1"' + (S.page >= pages ? ' disabled' : '') + '>다음</button></div>' : '';
  renderCmpBar();
}
function renderCmpBar() {
  const el = $('#cmp-bar'); if (!el) return;
  S.cmp = S.cmp.filter(id => S.records.some(r => r.id === id));
  el.innerHTML = S.cmp.length ? '<button class="btn sm pri" data-act="compare"' + (S.cmp.length === 2 ? '' : ' disabled') + '>' + ic('swap') + '선택 비교 (' + S.cmp.length + '/2)</button><button class="btn sm" data-act="cmp-clear">해제</button>' : '';
}

// ───────── 모달 ─────────
let modalGuard = null;
function openModal(html, cls, guard) {
  modalGuard = guard || null;
  $('#modal-root').innerHTML = '<div class="backdrop" data-act="backdrop"><div class="modal ' + (cls || '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
  document.body.classList.add('noscroll');
  const f = $('#modal-root [autofocus]'); if (f) f.focus();
}
function closeModal(force) {
  if (!force && modalGuard && !modalGuard()) return;
  modalGuard = null; $('#modal-root').innerHTML = ''; document.body.classList.remove('noscroll');
}
const mHead = (t, s) => '<div class="m-h"><div><h2>' + t + '</h2>' + (s ? '<small>' + s + '</small>' : '') + '</div><button class="xbtn" data-act="close" aria-label="닫기">' + ic('x') + '</button></div>';

// ───────── 상세 ─────────
function stOrd(p, a) { return p.rtl ? a.slice().reverse() : a; }
function condTable(rec) {
  const v = rec.values || {}, multi = recMulti(rec);
  // 다색 기록은 스크류 1·2·3 → 1차·2차 금형 → 공통 순서로 묶어서 보여 준다
  const block = sec => {
    let h = '';
    PARAM_GROUPS.forEach(g => {
      const ps = PARAMS.filter(p => p.group === g.key && (!multi || (p.per || '') === sec.per)).map(p => [p, v[vkey(p, sec.u)]]).filter(x => x[1] && (x[1].stages || []).length); if (!ps.length) return;
      h += '<div class="cg"><div class="cg-t">' + L(g.ko, g.vi) + '</div>';
      ps.forEach(x => {
        const p = x[0], pv = x[1]; const unit = pv.unit && pv.unit !== '미확인' ? pv.unit : '';
        h += '<div class="cp"><div class="cp-n">' + L(p.ko, p.vi) + (unit ? '<i>' + esc(unit) + '</i>' : '<i class="q">단위 미확인</i>') + '</div><div class="cp-v">' +
          stOrd(p, pv.stages).map(s => {
            const chg = s.a && s.b && s.a !== s.b, onlyB = !s.a;
            return '<span class="cv ' + (chg ? 'chg' : onlyB ? 'old' : 'new') + '"><small>' + esc(s.k === '전체' ? '' : s.k) + '</small>' +
              (chg ? '<s>' + esc(s.b) + '</s><b>' + esc(s.a) + '</b>' : '<b>' + esc(s.a || s.b) + '</b>') + '</span>';
          }).join('') + '</div></div>';
      });
      h += '</div>';
    });
    return h;
  };
  const h = multi ? unitSecs(rec.machine, v).map(sec => { const b = block(sec); return b ? '<div class="cu"><div class="cu-t ' + (sec.per || 'com') + '">' + unitName(sec.per, sec.u, rec.machine, true) + '</div>' + b + '</div>' : ''; }).join('') : block({ per: '', u: 1 });
  return h || '<p class="mut">기록된 조건 값이 없습니다.</p>';
}
function detailModal(id) {
  const r = S.records.find(x => x.id === id); if (!r) { toast('기록을 찾을 수 없습니다.', 'err'); return; }
  const same = S.records.filter(x => x.mold === r.mold).length;
  const hist = (r.history || []).length;
  let h = mHead(L('조건변경 상세', 'Chi tiết thay đổi')) + '<div class="m-b">' +
    '<div class="d-top"><div><span class="mc-badge">' + r.machine + '호기</span><h3>' + esc(r.mold) + '</h3><p>' + esc(r.product || moldName(r.mold) || '') + '</p>' +
    (r.material ? '<p class="mut">원재료 · ' + esc(r.material) + '</p>' : '') + '</div><div class="d-st">' + pill(r.status) + (r.statusBy === '관리자' ? '<small>관리자 확정</small>' : '<small>작성자 보고</small>') + '</div></div>' +
    '<div class="d-meta"><div><small>' + L('기사 · SETUP 담당자', 'Kỹ thuật viên · Người SETUP') + '</small><b>' + esc(r.engineer) + '</b></div><div><small>' + L('변경 일시', 'Thời gian thay đổi') + '</small><b>' + esc(r.date + ' ' + r.time) + ' · ' + shiftKo(r.shift) + '</b></div><div><small>' + L('작업자', 'Công nhân') + '</small><b>' + esc(r.worker || '—') + '</b></div></div>' +
    '<div class="d-reason"><small>' + L('조건 선택 이유', 'Lý do chọn thông số') + '</small><b>' + reasonL(r) + '</b>' + (r.reasonText ? '<p>' + esc(r.reasonText) + '</p>' : '') + '</div>' +
    '<div id="mes-box" class="mes-box"><div class="mut">MES 실적 확인 중…</div></div>' +
    '<div class="sec-t">' + L('기록된 조건', 'Thông số đã ghi') + '<span class="legend"><i class="chg"></i>변경 <i class="new"></i>현재 값 <i class="old"></i>이전 값만</span></div>' + condTable(r) +
    '<div class="d-txt"><small>' + L('변경 후 결과 · 불량 내용', 'Kết quả sau thay đổi · Lỗi sản phẩm') + '</small><p>' + (esc(r.result) || '<span class="mut">—</span>') + '</p></div>' +
    (r.note ? '<div class="d-txt"><small>' + L('비고', 'Ghi chú') + '</small><p>' + esc(r.note) + '</p></div>' : '') +
    ((r.shots || []).length ? '<div class="d-txt"><small>' + L('설비 화면 사진', 'Ảnh màn hình máy') + '</small>' + '<div class="shots">' + r.shots.map(shotThumb).join('') + '</div>' + '</div>' : '') +
    (r.statusNote ? '<div class="d-txt"><small>관리자 확인 메모</small><p>' + esc(r.statusNote) + '</p></div>' : '') +
    '<div class="d-foot mut">등록 ' + esc(r.createdAt) + ' · 최종 수정 ' + esc(r.updatedAt) + '</div>';
  if (S.isAdmin) h += '<div class="adm-box"><b>관리자 상태 확정</b><div class="adm-row"><input id="st-note" placeholder="확인 메모 (선택)" maxlength="300" value="' + esc(r.statusNote || '') + '">' +
    ['정상', '이상', '미확인'].map(s => '<button class="btn sm ' + stCls(s) + '" data-act="set-status" data-id="' + r.id + '" data-s="' + s + '">' + s + '</button>').join('') + '<button class="btn sm danger" data-act="delete" data-id="' + r.id + '">' + ic('trash') + '삭제</button></div></div>';
  h += '</div><div class="m-f"><button class="btn" data-act="same-mold" data-mold="' + esc(r.mold) + '">' + ic('swap') + '<span>' + L('같은 금형 기록', 'Bản ghi cùng khuôn') + ' (' + same + ')</span></button>' +
    '<button class="btn kakao" data-act="copy" data-id="' + r.id + '">' + ic('copy') + '<span>' + L('조건 복사 (카톡 공유용)', 'Sao chép thông số') + '</span></button>' +
    (hist ? '<button class="btn" data-act="history" data-id="' + r.id + '">수정이력 (' + hist + ')</button>' : '') +
    '<span class="sp"></span><button class="btn pri" data-act="edit" data-id="' + r.id + '">' + ic('edit') + '<span>' + L('기록 수정', 'Sửa bản ghi') + '</span></button></div>';
  openModal(h, 'wide');
  loadMesBox(r);
}
async function loadMesBox(r) {
  let d; try { d = await api('GET', '/api/mes/mold?code=' + encodeURIComponent(r.mold)); } catch (e) { const b = $('#mes-box'); if (b) b.innerHTML = '<div class="mut">MES 실적을 불러오지 못했습니다.</div>'; return; }
  const box = $('#mes-box'); if (!box) return;
  const rows = d.rows || [];
  if (!rows.length) { box.innerHTML = '<div class="mes-t">' + L('금형별 생산실적 · 참고', 'Kết quả sản xuất theo khuôn') + ' · ' + esc(r.mold) + '</div><div class="mut">최근 ' + (S.mes ? S.mes.days : '') + '일 MES 생산실적에 이 금형이 없습니다. (금형번호가 MES와 같은지 확인해 주세요)</div>'; return; }
  const t = sumSlots(rows); const e = effect(r);
  const cell = (lab, s, hint) => '<div class="ef"><small>' + lab + '</small><b>' + (s && s.prod > 0 ? fmtPct(rate(s.real, s.prod)) : '—') + '</b><span>' + (s && s.prod > 0 ? '은선 ' + fmtPct(rate(s.silver, s.prod)) + ' · ' + fmtN(s.prod) + '개' : hint) + '</span></div>';
  const dn = (S.mes && S.mes.defectNames) || {}; const defSum = {};
  rows.forEach(x => Object.keys(x.def || {}).forEach(c => { defSum[c] = (defSum[c] || 0) + x.def[c]; }));
  const top = Object.keys(defSum).sort((a, b) => defSum[b] - defSum[a]).slice(0, 6);
  const ord = recOrd(r), hasLr = rows.some(x => x.l || x.r), ctLim = +stg().ctDiff || 10;
  const trs = rows.map((x, i) => {
    const o = x.date + (x.shift === 'A' ? '0' : '1'); const mine = x.no === r.machine && o === ord;
    const lv = pr2(x.l), rv = pr2(x.r), hi = lv != null && rv != null && Math.abs(lv - rv) >= 2 && Math.max(lv, rv) >= Math.min(lv, rv) * 1.5 ? (lv > rv ? 'l' : 'r') : '';
    return '<tr class="' + (mine ? 'mine' : '') + (i >= 8 ? ' more' : '') + '"><td>' + esc(x.date.slice(5)) + '</td><td>' + x.no + '호기</td><td>' + shiftKo(x.shift) + '</td><td class="n">' + fmtN(x.prod) + '</td><td class="n">' + fmtPct(rate(x.bad, x.prod)) + '</td><td class="n b">' + fmtPct(rate(x.real, x.prod)) + '</td>' +
      (hasLr ? '<td class="n' + (hi === 'l' ? ' red b' : '') + '">' + fmtPct(lv) + '</td><td class="n' + (hi === 'r' ? ' red b' : '') + '">' + fmtPct(rv) + '</td>' : '') + '<td class="n">' + fmtPct(rate(x.silver, x.prod)) + '</td>' +
      '<td class="n">' + fmtSec(x.std) + '</td><td class="n' + (x.ct != null && x.std && (x.ct - x.std) / x.std * 100 >= ctLim ? ' red b' : '') + '">' + fmtSec(x.ct) + '</td></tr>';
  }).join('');
  const k = e ? (EFF[e.v] || EFF.none) : null;
  const verdict = e ? '<div class="eff-v ' + k[1] + '"><b>변경 효과 · ' + k[0] + '</b>' + (e.d != null ? '<em>실불량률 ' + (e.d > 0 ? '+' : '') + (+e.d).toFixed(2) + '%p</em>' : '') + '<span>' + esc(EFF_HINT[e.v] || '') + '</span></div>' : '';
  const nw = d.notwork || [];
  box.innerHTML = '<div class="mes-t">' + L('금형별 생산실적 · MES 참고', 'Kết quả sản xuất theo khuôn · MES') + ' · ' + esc(r.mold) + '<small>' + esc(rows[rows.length - 1].date) + ' ~ ' + esc(rows[0].date) + '</small></div>' +
    verdict +
    '<div class="efs">' + cell('변경 전 (직전 2개 조)', e && e.before, '실적 없음') + cell('해당 조 (' + esc((r.prodDate || r.date).slice(5)) + ' ' + shiftKo(r.shift) + ')', e && e.at, '실적 없음') + cell(e && e.early ? '변경 후 (해당 조부터 2개 조)' : '변경 후 (이후 2개 조)', e && e.after, '아직 실적 없음') +
    '<div class="ef tot"><small>기간 전체 (금형 기준)</small><b>' + fmtPct(rate(t.real, t.prod)) + '</b><span>전체 불량 ' + fmtPct(rate(t.bad, t.prod)) + ' · 은선 ' + fmtPct(rate(t.silver, t.prod)) + '</span></div></div>' +
    '<p class="mes-note">굵은 숫자는 <b>실불량률</b>(초기·허수·기타·수량부족·셋팅·샘플 등 관리성 불량 제외). 같은 호기·금형의 실적을 조 단위로 묶은 참고 값이며, 조건 하나의 결과를 뜻하지는 않습니다.</p>' +
    (top.length ? '<div class="defs">' + top.map(c => '<span>' + esc(dn[c] || c) + ' <b>' + fmtN(defSum[c]) + '</b></span>').join('') + '</div>' : '') +
    '<div class="tbl-w"><table class="tbl" id="mes-tbl"><thead><tr><th>생산일</th><th>사출기</th><th>주/야</th><th class="n">생산</th><th class="n">불량률</th><th class="n">실불량률</th>' + (hasLr ? '<th class="n">LH</th><th class="n">RH</th>' : '') + '<th class="n">은선율</th><th class="n">기준 C/T</th><th class="n">실 C/T</th></tr></thead><tbody>' + trs + '</tbody></table></div>' +
    '<p class="mes-note">C/T 는 초 단위. 실 C/T = (작업 시간 − 비가동 시간) ÷ 타수, 최근 45일만 계산합니다. 기준보다 ' + ctLim + '% 이상 느리면 빨갛게 표시합니다.</p>' +
    (hasLr ? '<p class="mes-note">LH·RH 칸은 각 쪽의 실불량률입니다. 한쪽이 다른 쪽보다 2%p 이상, 1.5배 이상 높으면 빨갛게 표시합니다.</p>' : '') +
    (rows.length > 8 ? '<button class="link" data-act="mes-more">전체 보기 (' + rows.length + ')</button>' : '') +
    (nw.length ? '<details class="nw"><summary>' + L('비가동 참고', 'Tham khảo thời gian dừng') + ' (' + nw.length + ')</summary><div class="tbl-w"><table class="tbl"><thead><tr><th>시작</th><th>사출기</th><th>사유</th><th class="n">시간</th></tr></thead><tbody>' +
      nw.map(x => '<tr><td>' + esc(String(x.start).slice(5, 16)) + '</td><td>' + x.no + '호기</td><td>' + esc(x.name || ('코드 ' + x.code)) + (x.remark ? ' · ' + esc(x.remark) : '') + '</td><td class="n">' + Math.round(x.sec / 60) + '분</td></tr>').join('') + '</tbody></table></div></details>' : '');
}
function shareText(r) {
  const lines = ['[' + S.boot.plantName + ' 사출 조건] ' + r.machine + '호기 ' + r.mold + (r.product ? ' ' + r.product : ''), r.date + ' ' + r.time + ' ' + shiftKo(r.shift) + ' · 기사 ' + r.engineer + (r.worker ? ' · 작업자 ' + r.worker : ''), '사유: ' + reasonKo(r) + (r.reasonText ? ' (' + r.reasonText + ')' : ''), '상태: ' + r.status];
  const v = r.values || {};
  const multi = recMulti(r);
  (multi ? unitSecs(r.machine, v) : [{ per: '', u: 1 }]).forEach(sec => {
    const ls2 = [];
    PARAMS.filter(p => !multi || (p.per || '') === sec.per).forEach(p => { const pv = v[vkey(p, sec.u)]; if (!pv) return; const u = pv.unit && pv.unit !== '미확인' ? '(' + pv.unit + ')' : ''; ls2.push('· ' + p.ko + u + ' ' + stOrd(p, pv.stages).map(s => (s.k === '전체' ? '' : s.k + ' ') + (s.a && s.b && s.a !== s.b ? s.b + '→' + s.a : (s.a || s.b))).join(', ')); });
    if (!ls2.length) return;
    if (multi) lines.push('[' + unitName(sec.per, sec.u, r.machine) + ']');
    ls2.forEach(x => lines.push(x));
  });
  if (r.material) lines.splice(2, 0, '원재료: ' + r.material);
  if (r.result) lines.push('결과: ' + r.result); if (r.note) lines.push('비고: ' + r.note);
  return lines.join('\n');
}
async function copyText(t) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(t); return true; } } catch (e) { }
  const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } ta.remove(); return ok;
}
function historyModal(id) {
  const r = S.records.find(x => x.id === id); if (!r) return;
  const hs = (r.history || []).slice().reverse();
  const diff = (prev, cur) => {
    const out = [];
    [['date', '생산일'], ['time', '시간'], ['shift', '주/야'], ['machine', '호기'], ['mold', '금형'], ['product', '품명'], ['worker', '작업자'], ['engineer', '기사'], ['reason', '사유'], ['status', '상태'], ['result', '결과'], ['note', '비고']].forEach(k => { if (String(prev[k[0]] == null ? '' : prev[k[0]]) !== String(cur[k[0]] == null ? '' : cur[k[0]])) out.push(k[1] + ': ' + (prev[k[0]] || '—') + ' → ' + (cur[k[0]] || '—')); });
    const a = finalVals({ values: prev.values }), b = finalVals({ values: cur.values }); let n = 0;
    new Set([...a.keys(), ...b.keys()]).forEach(k => { const x = a.get(k), y = b.get(k); if ((x && x.v) !== (y && y.v)) { n++; if (n <= 8) { const pk = k.split('|'), bu = vsplit(pk[0]), bp = P[bu[0]]; out.push((cur.values && Object.keys(cur.values).some(z => z.indexOf('@') > 0) || bu[1] > 1 ? '[' + unitName(bp.per || '', bu[1], cur.machine) + '] ' : '') + bp.ko + ' ' + pk[1] + ': ' + (x ? x.v : '—') + ' → ' + (y ? y.v : '—')); } } });
    if (n > 8) out.push('… 조건 값 ' + (n - 8) + '개 더 변경');
    return out;
  };
  // history[i].prev = i번째 수정 "직전" 상태 → 수정 후 상태는 다음 항목의 prev (마지막은 현재 기록)
  const all = r.history || [];
  const rows = hs.map(h => { const i = all.indexOf(h); const after = i + 1 < all.length ? all[i + 1].prev : r; const d = diff(h.prev || {}, after); return '<div class="hi"><b>' + esc(h.at) + '</b> · ' + esc(h.by || '') + ' · ' + esc(h.what || '수정') + '<ul>' + (d.length ? d.map(x => '<li>' + esc(x) + '</li>').join('') : '<li class="mut">값 변화 없음</li>') + '</ul></div>'; }).join('');
  openModal(mHead('수정이력', esc(r.machine + '호기 ' + r.mold)) + '<div class="m-b">' + (rows || '<p class="mut">수정이력이 없습니다.</p>') + '</div><div class="m-f"><span class="sp"></span><button class="btn" data-act="detail" data-id="' + r.id + '">상세로 돌아가기</button></div>');
}

// ───────── 비교 ─────────
function compareModal(ida, idb) {
  const a = S.records.find(x => x.id === ida), b = S.records.find(x => x.id === idb); if (!a || !b) return;
  const fa = finalVals(a), fb = finalVals(b);
  const head = r => { const e = effect(r); const s = e && (e.at || e.after); return '<th><span class="mc-badge">' + r.machine + '호기</span> ' + esc(r.mold) + '<small>' + esc(r.date + ' ' + r.time) + ' · ' + esc(r.engineer) + '</small><small>' + pill(r.status) + ' 실불량 ' + (s && s.prod > 0 ? fmtPct(rate(s.real, s.prod)) : '—') + '</small></th>'; };
  let body = '', diffs = 0, total = 0;
  // 다색 기록이 끼어 있으면 스크류 1·2·3 → 1차·2차 금형 → 공통 순서로 묶어서 비교한다
  const multi = recMulti(a) || recMulti(b);
  const secs = multi ? unitSecs(a.machine, Object.assign({}, a.values, b.values)) : [{ per: '', u: 1 }];
  secs.forEach(sec => {
    let part = '';
    PARAMS.filter(p => !multi || (p.per || '') === sec.per).forEach(p => {
      const key = vkey(p, sec.u);
      p.stages.forEach(k => {
        const x = fa.get(key + '|' + k), y = fb.get(key + '|' + k); if (!x && !y) return; total++;
        const df = (x && x.v) !== (y && y.v); if (df) diffs++;
        part += '<tr class="' + (df ? 'df' : '') + '"><td>' + L(p.ko, p.vi) + (k === '전체' ? '' : ' <i>' + esc(k) + '</i>') + '</td><td class="n">' + (x ? esc(x.v) + ' <small>' + esc(x.unit === '미확인' ? '' : x.unit) + '</small>' : '—') + '</td><td class="n">' + (y ? esc(y.v) + ' <small>' + esc(y.unit === '미확인' ? '' : y.unit) + '</small>' : '—') + '</td></tr>';
      });
    });
    if (part) body += (multi ? '<tr class="cmp-u"><td colspan="3">' + unitName(sec.per, sec.u, a.machine, true) + '</td></tr>' : '') + part;
  });
  openModal(mHead(L('기록 비교', 'So sánh bản ghi'), '값이 다른 항목 ' + diffs + ' / ' + total + '개') + '<div class="m-b"><div class="tbl-w"><table class="tbl cmp"><thead><tr><th>조건 항목</th>' + head(a) + head(b) + '</tr></thead><tbody>' +
    (body || '<tr><td colspan="3" class="mut">두 기록 모두 조건 값이 없습니다.</td></tr>') + '</tbody></table></div><p class="mes-note">각 기록의 최종 조건(변경 후 값, 없으면 변경 전 값)끼리 비교합니다. 노란 줄이 서로 다른 항목입니다.</p></div>' +
    '<div class="m-f"><button class="btn" data-act="detail" data-id="' + a.id + '">왼쪽 기록 상세</button><button class="btn" data-act="detail" data-id="' + b.id + '">오른쪽 기록 상세</button><span class="sp"></span><button class="btn" data-act="close">닫기</button></div>', 'wide');
}

// ───────── 등록·수정 양식 ─────────
let F = null;
function nowLocal() { const d = new Date(); return ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
// 근무 시간 ([서버 설정] → [근무 · 기준], 기본 주간 08:30 ~ 19:00, 야간 19:00 ~ 다음 날 08:30)
const autoShift = t => { const m = hmMin(String(t).slice(11, 16), 0); return (m >= hmMin(stg().dayStart, 510) && m < hmMin(stg().nightStart, 1140)) ? 'A' : 'B'; };
function formModal(rec, preset) {
  F = { mode: rec ? 'edit' : 'new', id: rec ? rec.id : null, base: rec ? rec.updatedAt : '', v: {}, shown: {}, prefill: null, touched: false, dirty: false, autoMold: !rec, autoShift: !rec, cols: window.innerWidth < 640 ? 4 : 6, tab: 'screw:1', shots: rec ? (rec.shots || []).slice() : [], ocr: null, shotBusy: false };
  // 다색 호기용으로 스크류·금형 묶음마다 칸을 따로 둔다 (F.v 의 이름 = 'injPress', 'injPress@2' …)
  PARAMS.forEach(p => { for (let u = 1; u <= pMax(p); u++) { const k = vkey(p, u); F.v[k] = { unit: p.units[0], st: {} }; F.shown[k] = 0; } });   // 기본 칸 수는 호기에 따라 다르므로 그릴 때 정한다 (shownOf)
  if (rec) Object.keys(rec.values || {}).forEach(k => { const p = baseP(k); if (!p || !F.v[k]) return; const pv = rec.values[k]; F.v[k].unit = pv.unit || p.units[0]; (pv.stages || []).forEach(s => { F.v[k].st[s.k] = { b: s.b || '', a: s.a || '' }; const i = p.stages.indexOf(s.k); if (i + 1 > F.shown[k]) F.shown[k] = i + 1; }); });
  const r = rec || { date: '', time: '', shift: '', machine: (preset && preset.machine) || '', mold: '', product: '', material: '', worker: '', engineer: ls.get('lastEngineer') || '', reason: '', reasonText: '', status: '미확인', result: '', note: '' };
  const dt = rec ? rec.date + 'T' + rec.time : nowLocal(); const sh = rec ? rec.shift : autoShift(dt);
  const engs = engineers(); if (r.engineer && engs.indexOf(r.engineer) < 0 && rec) engs.push(r.engineer);
  const opt = (v, t, cur) => '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>';
  const workers = Array.from(new Set(S.records.map(x => x.worker).filter(Boolean))).slice(0, 200);
  const req = '<i class="req">*</i>';
  const html = mHead(rec ? L('조건변경 기록 수정', 'Sửa bản ghi thông số') : L('조건변경 기록 등록', 'Thêm bản ghi thông số'), '* 필수 항목 · 아는 값만 입력해도 저장됩니다') +
    '<form id="rec-form" class="m-b" novalidate>' +
    '<div class="guide">' + L('① 호기를 고르면 MES의 현재 금형·품명이 자동으로 들어갑니다. ② 이전 조건이 있으면 <b>변경 전</b> 칸에 불러옵니다. ③ 바꾼 값만 <b>변경 후</b> 칸에 적고 사유를 고르면 끝입니다.', 'Chọn máy → khuôn tự điền. Thông số cũ tự nạp vào ô Trước. Chỉ nhập giá trị đã đổi vào ô Sau.') + '</div>' +
    '<div class="sec"><div class="sec-h"><i>01</i>' + L('기본정보', 'Thông tin cơ bản') + '</div><div class="fg">' +
    '<label class="fl"><span>' + L('생산일 · 기록시간', 'Ngày sản xuất · Giờ ghi') + req + '</span><input id="f-dt" type="datetime-local" value="' + esc(dt) + '" required></label>' +
    '<label class="fl s"><span>' + L('주/야', 'Ca') + req + '</span><select id="f-shift">' + opt('A', Lo('주간', 'Ca ngày'), sh) + opt('B', Lo('야간', 'Ca đêm'), sh) + '</select></label>' +
    '<label class="fl"><span>' + L('사출기', 'Máy ép') + req + '</span><select id="f-mc" required>' + opt('', '호기 선택', r.machine) + M.machines.map(m => opt(m.no, mcLabel(m.no), r.machine)).join('') + '</select><em id="mc-hint" class="info"></em></label>' +
    '<label class="fl"><span>' + L('금형번호', 'Số khuôn') + req + '</span><input id="f-mold" value="' + esc(r.mold) + '" placeholder="예: 2961 (SW 없이 숫자만 가능)" autocomplete="off" required><em id="mold-hint"></em></label>' +
    '<label class="fl w"><span>' + L('품명', 'Tên sản phẩm') + '</span><input id="f-product" value="' + esc(r.product) + '" maxlength="120" placeholder="금형번호를 넣으면 자동으로 채워집니다"></label>' +
    '<label class="fl"><span>' + L('기사 · SETUP 담당자', 'Kỹ thuật viên · Người SETUP') + req + '</span><select id="f-eng" required>' + engOptionsHtml(r.machine, r.engineer) + '</select><input id="f-eng-new" placeholder="기사 이름 입력" maxlength="40" hidden></label>' +
    '<label class="fl"><span>' + L('작업자', 'Công nhân') + '</span><input id="f-worker" value="' + esc(r.worker) + '" maxlength="40" list="dl-worker" placeholder="작업자 이름"><datalist id="dl-worker">' + workers.map(w => '<option value="' + esc(w) + '">').join('') + '</datalist><em id="wk-hint" class="info"></em></label>' +
    '<label class="fl w"><span>' + L('원재료', 'Nguyên liệu') + ' <button type="button" class="link mini" data-act="mat-bom">BOM에서 다시 불러오기</button></span><input id="f-material" value="' + esc(r.material) + '" maxlength="300" placeholder="금형을 고르면 BOM 기준 원재료가 자동으로 들어갑니다"><em id="mat-hint" class="info"></em></label>' +
    '</div></div>' +
    '<div class="sec"><div class="sec-h"><i>02</i>' + L('사출조건', 'Thông số ép') + (!S.boot || S.boot.ocr === undefined ? '' : '<span class="shot-w"><button type="button" class="btn sm cam" data-act="shot" id="btn-shot" title="설비 화면 사진을 찍거나 골라서 조건 값을 채웁니다" aria-label="설비 화면 사진으로 조건 채우기">' + ic('camera') + '<span>' + L('사진', 'Ảnh') + '</span></button><span id="shot-menu" class="shot-menu" hidden><button type="button" data-act="shot-cam">' + ic('camera') + L('사진 촬영', 'Chụp ảnh') + '</button><button type="button" data-act="shot-file">' + ic('down') + L('사진 첨부', 'Chọn ảnh') + '</button></span></span>' +
      '<input type="file" id="shot-in-cam" accept="image/*" capture="environment" hidden><input type="file" id="shot-in-file" accept="image/*" hidden>') + '<span class="cnt" id="val-cnt"></span></div>' +
    '<div id="shot-box"></div>' +
    '<div id="prefill"></div>' +
    '<p class="hint">' + L('숫자 또는 범위 입력 가능 (예: 26.5, 270~280). 사용하지 않는 조건·단계는 비워 두세요. 단위는 사출기 화면 표시를 확인하세요.', 'Có thể nhập số hoặc khoảng. Để trống mục không dùng.') + '</p>' +
    '<div class="gnav" id="gnav"></div>' +
    '<div id="params"></div></div>' +
    '<div class="sec"><div class="sec-h"><i>03</i>' + L('사유와 결과', 'Lý do và kết quả') + '</div><div class="fg">' +
    '<label class="fl"><span>' + L('조건 선택 이유', 'Lý do chọn thông số') + req + '</span><select id="f-reason" required>' + opt('', '선택해 주세요', r.reason) + REASONS.filter(x => !x.old || x.key === r.reason).map(x => opt(x.key, Lo(x.ko, x.vi), r.reason)).join('') + '</select></label>' +
    '<label class="fl"><span>' + L('상세 사유', 'Chi tiết lý do') + '</span><input id="f-reasonText" value="' + esc(r.reasonText) + '" maxlength="300" placeholder="예: 게이트 주변 은선, LH만 발생"></label>' +
    '<label class="fl"><span>' + L('생산 상태', 'Trạng thái') + '</span><select id="f-st"' + (rec && rec.statusBy === '관리자' && !S.isAdmin ? ' disabled title="관리자가 확정한 상태입니다"' : '') + '>' + ['미확인', '정상', '이상'].map(s => opt(s, Lo(s, ST_VI[s]), r.status)).join('') + '</select></label>' +
    (rec ? '<label class="fl"><span>수정자' + req + '</span><select id="f-editor">' + engs.map(n => opt(n, n, r.engineer)).join('') + (S.isAdmin ? opt('관리자', '관리자', '') : '') + '</select></label>' : '') +
    '<label class="fl w"><span>' + L('변경 후 결과 · 불량 내용', 'Kết quả sau thay đổi · Lỗi') + '</span><textarea id="f-result" rows="2" maxlength="1500" placeholder="예: 배광 OK, 조건 다시 저장 / BURR 발생">' + esc(r.result) + '</textarea></label>' +
    '<label class="fl w"><span>' + L('비고', 'Ghi chú') + '</span><textarea id="f-note" rows="2" maxlength="1500" placeholder="추가 내용">' + esc(r.note) + '</textarea></label>' +
    '</div></div><div id="form-err" class="form-err" hidden></div></form>' +
    '<div class="m-f"><button class="btn" data-act="close">' + L('취소', 'Hủy') + '</button><span class="sp"></span><button class="btn pri big" data-act="save" id="btn-save">' + ic('check') + '<span>' + (rec ? L('수정 내용 저장', 'Lưu thay đổi') : L('새 기록 저장', 'Lưu bản ghi mới')) + '</span></button></div>';
  openModal(html, 'wide form', () => !F || !F.dirty || confirm('입력하던 내용이 저장되지 않았습니다. 닫을까요?'));
  renderParams();
  if (!rec && r.machine) onMachineChange(); else updateMcHint();
  updateMoldHint();
}
// 기사 선택 목록 (관리자 화면의 기사 명단)
function engOptionsHtml(no, cur) {
  const all = engineers().slice();
  if (cur && cur !== '__new' && all.indexOf(cur) < 0) all.push(cur);
  const o = (v, t) => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(t) + '</option>';
  return o('', '기사 선택') + all.map(n => o(n, n)).join('') + o('__new', '＋ 새 이름 직접 입력');
}
function updateMcHint() { const el = $('#mc-hint'); if (el) el.textContent = eqLine($('#f-mc').value); }
async function fillMaterial(force) {
  const code = normMold($('#f-mold').value), el = $('#f-material'), hint = $('#mat-hint'); if (!code || !el) return;
  if (!force && el.value && el.dataset.auto !== '1') return;
  try {
    const d = await api('GET', '/api/mes/material?mold=' + encodeURIComponent(code) + '&machine=' + encodeURIComponent($('#f-mc').value) + '&date=' + encodeURIComponent($('#f-dt').value.slice(0, 10)));
    if (!F || !$('#f-material') || normMold($('#f-mold').value) !== code) return;
    if (d.text) { el.value = d.text.slice(0, 300); el.dataset.auto = '1'; hint.textContent = 'BOM 기준 자동 입력 · ' + d.basis; hint.className = 'info'; }
    else { if (el.dataset.auto === '1') el.value = ''; hint.textContent = 'BOM에서 이 금형의 원재료를 찾지 못했습니다. 직접 입력해 주세요.'; hint.className = 'warn'; }
  } catch (e) { }
}
// 작업자 자동 입력: 고른 호기에서 기록시간에 일하던 사람 (MES 작업자 등록 기준). 새 기록에서만, 직접 고친 이름은 건드리지 않는다
async function fillWorker() {
  const el = $('#f-worker'), hint = $('#wk-hint'); if (!F || F.mode !== 'new' || !el) return;
  if (el.value && el.dataset.auto !== '1') return;
  const no = $('#f-mc').value, at = $('#f-dt').value;
  if (!no || !at) { if (el.dataset.auto === '1') { el.value = ''; hint.textContent = ''; } return; }
  try {
    const d = await api('GET', '/api/mes/worker?machine=' + encodeURIComponent(no) + '&at=' + encodeURIComponent(at));
    if (!F || !$('#f-worker') || $('#f-mc').value !== no || $('#f-dt').value !== at || (el.value && el.dataset.auto !== '1')) return;
    if (d.text) { el.value = d.text.slice(0, 40); el.dataset.auto = '1'; hint.textContent = d.basis === 'near' ? 'MES 작업자 등록 기준 (그 시각 직전에 등록된 작업자)' : 'MES 작업자 등록 기준 자동 입력'; hint.className = 'info'; }
    else { if (el.dataset.auto === '1') el.value = ''; hint.textContent = '그 시각의 MES 작업자 등록을 찾지 못했습니다. 직접 입력해 주세요.'; hint.className = 'warn'; }
  } catch (e) { }
}
function paramBlock(p, u) {
  const vk = vkey(p, u || 1);
  const pv = F.v[vk], no = $('#f-mc') ? $('#f-mc').value : '';
  const has = k => { const c = pv.st[k]; return !!(c && (c.b || c.a)); };
  // 이 호기에서 쓰는 단계: 다색 전용 단계(multiOnly)는 다색 호기에서만, 일반 기계 전용 단계(singleOnly)는 일반 기계에서만 (stOff). 이미 값이 적힌 단계는 그대로 보여 준다
  const all = (p.multiOnly || p.singleOnly) ? p.stages.filter(k => !stOff(p, k, no) || has(k)) : p.stages;
  // 단계 수 한도 (stMax). 이미 값이 적힌 단계는 한도를 넘어도 보여 준다 (다색 호기에서 적다가 호기를 바꾼 경우)
  let lim = Math.min(stMax(p, no), all.length); all.forEach((k, i) => { if (has(k) && i + 1 > lim) lim = i + 1; });
  const n = Math.min(shownOf(p, vk), lim); const stages = all.slice(0, n);
  const cols = p.row && F.cols >= 6 && n > F.cols && n <= p.row ? n : F.cols;   // 넓은 화면에서는 row 칸(12차)까지 한 줄에 놓는다 (사출속도·사출위치)
  const tight = cols > 8, wide = cols > 9;   // 한 줄에 9칸 이상이면 칸이 좁아지므로 좁은 화면에서는 글자를 조금 줄이고 (app.css .pm.cq), 10칸 이상이면 묶음을 폭 전체로 넓힌다 (.pm.wide)
  const single = p.stages.length === 1; let h = '<div class="pm' + (tight ? ' cq' : '') + (wide ? ' wide' : '') + '" id="pm-' + vk + '" data-g="' + p.group + '"><div class="pm-h"><b>' + L(p.ko, p.vi) + '</b>' +
    (p.units.length > 1 ? '<select data-unit="' + vk + '" aria-label="' + p.ko + ' 단위">' + p.units.map(u => '<option' + (u === pv.unit ? ' selected' : '') + '>' + esc(u) + '</option>').join('') + '</select>' : '<span class="unit">' + esc(p.units[0]) + '</span>') + '</div>';
  for (let i = 0; i < stages.length; i += cols) {
    const ch = stOrd(p, stages.slice(i, i + cols));
    const fill = (!single && cols - ch.length) ? '<span style="grid-column:span ' + (cols - ch.length) + '"></span>' : '';
    h += '<div class="pm-g' + (tight ? ' tight t' + cols : '') + '" style="--n:' + (single ? 1 : cols) + '">' + (single ? '' : '<span></span>' + (p.rtl ? fill : '') + ch.map(k => '<span class="pm-k">' + esc(k) + '</span>').join('') + (p.rtl ? '' : fill));
    ['b', 'a'].forEach(f => {
      h += '<span class="pm-l ' + f + '">' + (f === 'b' ? L('변경 전', 'Trước') : L('변경 후', 'Sau')) + '</span>' + (p.rtl ? fill : '') + ch.map(k => { const c = pv.st[k] || {}; return '<input class="pv ' + f + (c.pre && f === 'b' ? ' pre' : '') + (c.ocr === f ? (c.unsure ? ' ocr unsure' : ' ocr') : '') + '" inputmode="decimal" maxlength="30" data-p="' + vk + '" data-s="' + esc(k) + '" data-f="' + f + '" value="' + esc(c[f] || '') + '" aria-label="' + esc(p.ko + ' ' + k + (f === 'b' ? ' 변경 전' : ' 변경 후')) + '">'; }).join('') + (p.rtl ? '' : fill);
    });
    h += '</div>';
  }
  if (n < lim) h += '<button type="button" class="link" data-act="add-stage" data-p="' + vk + '">＋ ' + p.ko + ' 단계 추가</button>';
  return h + '</div>';
}
// 등록 양식의 묶음: 다색 호기는 [스크류 1][스크류 2][스크류 3][1차 금형][2차 금형][공통], 그 밖의 호기는 묶음 구분 없이 한 화면
function formSecs() {
  const el = $('#f-mc'), used = {};
  Object.keys(F.v).forEach(k => { const st = F.v[k].st; if (Object.keys(st).some(s => st[s].b || st[s].a)) used[k] = 1; });
  return unitSecs(el ? el.value : '', used);
}
const secId = s => s.per + ':' + s.u;
const secCount = s => { let n = 0; secParams(s).forEach(p => { const st = F.v[vkey(p, s.u)].st; Object.keys(st).forEach(k => { if (st[k].b || st[k].a) n++; }); }); return n; };
function nextUnitTab() { const secs = formSecs(); if (secs.length <= 3) return ''; const i = secs.findIndex(s => secId(s) === F.tab); return i >= 0 && i + 1 < secs.length ? secId(secs[i + 1]) : ''; }
function renderParams() {
  const secs = formSecs(), multi = secs.length > 3, no = $('#f-mc') ? $('#f-mc').value : '';
  let sec = { per: '', u: 1 };
  if (multi) { sec = secs.find(s => secId(s) === F.tab) || secs[0]; F.tab = secId(sec); }
  const ps = multi ? secParams(sec) : PARAMS, groups = PARAM_GROUPS.filter(g => ps.some(p => p.group === g.key));
  $('#gnav').classList.toggle('multi', multi);
  $('#gnav').innerHTML = (multi ? '<div class="utabs">' + secs.map(s => { const n = secCount(s); return '<button type="button" class="utab ' + (s.per || 'com') + (secId(s) === F.tab ? ' on' : '') + '" data-act="unit-tab" data-t="' + secId(s) + '">' + unitName(s.per, s.u, no, true) + '<i>' + (n || '') + '</i></button>'; }).join('') + '</div>' : '') +
    '<div class="gchips">' + groups.map(g => '<button type="button" class="gchip" data-act="jump" data-g="' + g.key + '">' + L(g.ko, g.vi) + '</button>').join('') + '</div>';
  $('#params').innerHTML = (multi ? '<p class="hint multi">' + L('다색 호기입니다. 위의 <b>스크류 · 금형 · 공통</b> 단추를 눌러 각각 따로 적어 주세요. 쓰지 않는 스크류는 비워 두면 됩니다.', 'Máy nhiều màu: nhập riêng cho từng trục vít · khuôn.') + '</p>' : '') +
    groups.map(g => '<div class="pg" id="pg-' + g.key + '"><div class="pg-t">' + (multi ? '<em>' + unitName(sec.per, sec.u, no, true) + '</em>' : '') + L(g.ko, g.vi) + '</div><div class="pg-b">' + ps.filter(p => p.group === g.key).map(p => paramBlock(p, sec.u)).join('') + '</div></div>').join('');
  renderPrefill(); renderShots(); updateValCnt();
}
function updateValCnt() {
  const secs = formSecs(); let n = 0; secs.forEach(s => { const c = secCount(s); n += c; if (secs.length > 3) { const b = $('.utab[data-t="' + secId(s) + '"] i'); if (b) b.textContent = c || ''; } });
  const el = $('#val-cnt'); if (el) el.textContent = '입력된 조건 ' + n + '칸';
}
function renderPrefill() {
  const el = $('#prefill'); if (!el) return;
  // 안내 상자는 없앴다 (2026-11-18 사용자 요청). 잘못 불러온 값을 한 번에 비울 수 있게 작은 단추만 남기고, 어디서 온 값인지는 단추에 마우스를 올리면 보인다
  el.innerHTML = F.prefill ? '<p class="pre-note"><button type="button" class="link mini" data-act="prefill-clear" title="[변경 전] 칸에 불러온 값: ' + esc(F.prefill.text) + '">변경 전 칸에 불러온 값 지우기</button></p>' : '';
}
function clearPrefill() { if (!F.prefill) return; Object.keys(F.v).forEach(vk => { const st = F.v[vk].st; Object.keys(st).forEach(k => { if (st[k].pre) { st[k].b = ''; st[k].pre = false; } }); }); F.prefill = null; }
function updateMoldHint() {
  const el = $('#mold-hint'); if (!el) return; const code = normMold($('#f-mold').value);
  const n = code ? S.records.filter(r => r.mold === code && r.id !== F.id).length : 0; const nm = moldName(code);
  el.textContent = !code ? '' : (nm ? 'MES 금형 확인 · ' : (S.mes && S.mes.loaded ? 'MES 금형 마스터에 없는 번호 · ' : '')) + '이전 기록 ' + n + '건';
  el.className = code && !nm && S.mes && S.mes.loaded ? 'warn' : '';
}
function onMachineChange() {
  const no = $('#f-mc').value; const cur = M.current[no];
  updateMcHint();
  const es = $('#f-eng'); if (es && es.value !== '__new') es.innerHTML = engOptionsHtml(no, es.value);
  if (F.mode === 'new' && cur && cur.mold && F.autoMold) { $('#f-mold').value = cur.mold; $('#f-product').value = moldName(cur.mold) || cur.item || ''; }
  // 지금 MES에서 돌고 있는 작업(12시간 이내 시작)이면 그 작업의 주/야 구분을 따른다
  if (F.mode === 'new' && F.autoShift && cur && cur.start && Math.abs(Date.now() - new Date(cur.start.replace(' ', 'T')).getTime()) < 12 * 3600e3 && $('#f-dt').value.slice(0, 13) === nowLocal().slice(0, 13)) $('#f-shift').value = cur.shift === 'B' ? 'B' : 'A';
  renderParams();   // 다색 호기 ↔ 일반 호기로 바뀌면 묶음 단추(스크류·금형·공통)가 달라진다
  onMoldChange();
  fillWorker();
}
async function onMoldChange() {
  const inp = $('#f-mold'); const code = normMold(inp.value); if (code && inp.value !== code) inp.value = code;
  const pr = $('#f-product'); const nm = moldName(code); if (nm && (!pr.value || pr.dataset.auto === '1' || F.mode === 'new')) { pr.value = nm; pr.dataset.auto = '1'; }
  updateMoldHint();
  if (F.mode === 'new') fillMaterial(false);
  if (F.mode !== 'new' || F.touched) return;
  clearPrefill();
  if (!code) { renderParams(); return; }
  // [변경 전] 칸에 불러오는 값 (2026-12-18 사용자 지시 "우리 서버에 등록되지 않은 금형은 변경 전을 가져오지 않게, 한 번이라도 등록된 경우에는 등록된 제일 마지막 조건을"):
  //  (1) 이 호기 + 이 금형으로 관리판에 등록된 기록이 한 번이라도 있으면 → 가장 최근 기록의 조건
  //  (2) 없으면 → 빈칸. MES 사출조건등록 값은 더 이상 불러오지 않는다 (2026-11-18 ~ 12-18 에는 불러왔음). 다른 호기의 조건도 가져오지 않는다 (2026-11-18 사용자 지시 그대로)
  const no = +$('#f-mc').value;
  const src = no ? S.records.filter(r => r.mold === code && +r.machine === no && valueCount(r) > 0).sort(byNewest)[0] : null;
  if (src) {
    finalVals(src).forEach((x, k) => { const pk = k.split('|'); const pv = F.v[pk[0]]; if (!pv) return; pv.st[pk[1]] = { b: x.v, a: '', pre: true }; if (x.unit) pv.unit = x.unit; const i = baseP(pk[0]).stages.indexOf(pk[1]); if (i + 1 > F.shown[pk[0]]) F.shown[pk[0]] = i + 1; });
    F.prefill = { type: 'rec', text: '이전 기록 (' + src.date + ' ' + src.time + ' · ' + src.machine + '호기 · ' + src.engineer + ') 의 조건' };
  }
  renderParams();
}
// ───────── 설비 화면 사진으로 조건 채우기 (2026-12-30 사용자 요청) ─────────
// 카메라 단추: PC 는 바로 파일 고르기, 휴대폰은 [사진 촬영](카메라) · [사진 첨부](앨범) 두 가지. 사진은 기록에 같이 붙고(F.shots),
// 서버에 사진 인식이 켜져 있으면 읽은 값을 숫자 칸에 채운다. 숫자 칸은 그대로라서 직접 입력·수정할 수 있고, 저장은 사람이 [저장]을 눌러야 된다.
const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
// 밖 주소(window.REMOTE)에서는 사진을 누를 때만 받는다 (이미 받았거나 방금 올린 사진만 바로 보임)
const shotSrc = id => window.REMOTE ? (REMOTE.shotUrl ? REMOTE.shotUrl(id) : '') : '/api/shot?id=' + encodeURIComponent(id);
const shotThumb = id => { const s = shotSrc(id); return '<button type="button" class="shot-t" data-act="shot-view" data-id="' + esc(id) + '" title="크게 보기">' + (s ? '<img src="' + s + '" alt="설비 화면 사진" loading="lazy">' : '<span class="shot-ph">' + ic('camera') + '<small>눌러서 보기</small></span>') + '</button>'; };
function viewShot(id) {
  let o = $('#shot-view'); if (o) o.remove();
  o = document.createElement('div'); o.id = 'shot-view'; o.className = 'shot-view'; o.innerHTML = '<p class="shot-busy"><i class="spin"></i>사진을 불러오는 중입니다…</p>';
  o.addEventListener('click', () => o.remove()); document.body.appendChild(o);
  const show = src => { if (o.isConnected) o.innerHTML = '<img src="' + src + '" alt="설비 화면 사진"><small>화면을 누르면 닫힙니다</small>'; };
  const s = shotSrc(id);
  if (s) show(s);
  else if (window.REMOTE && REMOTE.shotLoad) REMOTE.shotLoad(id).then(u => { show(u); document.querySelectorAll('.shot-t[data-id="' + id + '"]').forEach(b => { b.innerHTML = '<img src="' + u + '" alt="설비 화면 사진">'; }); }, e => { if (o.isConnected) o.innerHTML = '<p class="shot-busy">' + esc(e.message || '사진을 불러오지 못했습니다.') + '</p>'; });
  else o.remove();
}
const sameNum = (a, b) => { const x = String(a).trim(), y = String(b).trim(); return x === y || (x !== '' && y !== '' && isFinite(+x) && isFinite(+y) && +x === +y); };
// 사진을 긴 변 2000px 이하의 JPG 로 줄인다 (폰 사진은 3~10MB 라 그대로 올리면 느리고, 화면 글자는 이 크기면 충분히 읽힌다)
async function shrinkImage(file) {
  let src = null, url = '';
  if (window.createImageBitmap) { try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { src = null; } }
  if (!src) {
    url = URL.createObjectURL(file);
    src = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('사진을 열지 못했습니다. 다른 사진을 골라 주세요.')); im.src = url; });
  }
  const w = src.width, h = src.height; if (!w || !h) throw new Error('사진을 열지 못했습니다.');
  // 밖 주소에서는 휴대폰 데이터로 인터넷 DB를 거쳐 가므로 더 작게 (긴 변 1600px, 약 60만 자 이하)
  const R = !!window.REMOTE, cap = R ? 800000 : 2600000, cv = document.createElement('canvas');
  const draw = px => { const k = Math.min(1, px / Math.max(w, h)); cv.width = Math.round(w * k); cv.height = Math.round(h * k); cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height); };
  draw(R ? 1600 : 2000);
  let q = R ? 0.8 : 0.86, data = cv.toDataURL('image/jpeg', q);
  while (data.length > cap && q > 0.5) { q -= 0.1; data = cv.toDataURL('image/jpeg', q); }
  if (data.length > cap) { draw(R ? 1200 : 1500); data = cv.toDataURL('image/jpeg', 0.7); }
  if (url) URL.revokeObjectURL(url); if (src.close) src.close();
  return data.slice(data.indexOf(',') + 1);
}
// 지금 보고 있는 묶음(다색이면 고른 스크류·금형 묶음, 아니면 전체)의 항목과 이 호기에서 쓰는 단계
function ocrScope() {
  const no = $('#f-mc').value, secs = formSecs(), multi = secs.length > 3;
  const sec = multi ? (secs.find(s => secId(s) === F.tab) || secs[0]) : { per: '', u: 1 };
  const ps = multi ? secParams(sec) : PARAMS;
  return { no, multi, sec, u: multi ? sec.u : 1, fields: ps.map(p => ({ key: p.key, name: p.ko, units: p.units.filter(u => u !== '미확인'), stages: p.stages.filter(k => !stOff(p, k, no)).slice(0, stMax(p, no)) })) };
}
async function onShotFile(file) {
  if (!F || !file || F.shotBusy) return;
  if (!/^image\//.test(file.type || 'image/')) { toast('사진 파일만 올릴 수 있습니다.', 'err'); return; }
  if (F.shots.length >= 8) { toast('사진은 기록 하나에 8장까지 붙일 수 있습니다.', 'err'); return; }
  const sc = ocrScope(), tab = F.tab, ready = !!(S.boot && S.boot.ocr);
  if (ready && !sc.no) { toast('사출기(호기)를 먼저 골라 주세요.', 'err'); return; }
  F.shotBusy = true; renderShots();
  try {
    const image = await shrinkImage(file);
    const d = await api('POST', '/api/ocr', { image, fields: sc.fields, machine: sc.no ? (sc.no + '호기 ' + eqLine(sc.no) + (sc.multi ? ' · ' + unitName(sc.sec.per, sc.sec.u, sc.no, false) : '')).slice(0, 80) : '', attachOnly: !ready }, 200000);
    if (!F) return;
    F.shotBusy = false; F.shots.push(d.shot); F.dirty = true; if (window.REMOTE && REMOTE.shotPut) REMOTE.shotPut(d.shot, image);
    if (d.off) { renderShots(); toast('사진을 붙였습니다. 값은 직접 입력해 주세요.', 'ok'); return; }
    if (d.error) { renderShots(); toast(d.error, 'err'); return; }
    if (sc.multi && F.tab !== tab) F.tab = tab;   // 읽는 동안 다른 묶음으로 옮겼으면 사진을 찍은 묶음으로 돌아가 채운다
    F.ocr = { shot: d.shot, vals: d.values || [], u: sc.u, per: sc.sec.per, multi: sc.multi, screen: d.screen || '', note: d.note || '', cells: [], same: 0, f: 'a' };
    ocrApply('a'); renderParams();
    toast(F.ocr.cells.length ? '사진에서 ' + F.ocr.cells.length + '칸을 읽었습니다. 파란 칸을 설비 화면과 맞는지 확인해 주세요.' : (F.ocr.same ? '읽은 값이 모두 변경 전과 같습니다.' : '사진에서 읽은 값이 없습니다. 직접 입력해 주세요.'), F.ocr.cells.length ? 'ok' : '');
  } catch (e) { if (F) { F.shotBusy = false; renderShots(); } toast(e.message, 'err'); }
}
// 읽은 값을 칸에 넣는다. f = 'a' 변경 후 (변경 전과 같은 값은 바뀐 것이 아니므로 비워 둔다) / 'b' 변경 전
function ocrApply(f) {
  const o = F.ocr; if (!o) return; o.cells = []; o.same = 0; o.f = f;
  o.vals.forEach(x => {
    const p = P[x.key]; if (!p || p.stages.indexOf(x.stage) < 0) return;
    const vk = vkey(p, p.per ? o.u : 1), pv = F.v[vk]; if (!pv || (o.skip && o.skip[vk + '|' + x.stage])) return;
    const c = pv.st[x.stage] || (pv.st[x.stage] = { b: '', a: '' });
    if (f === 'a' && c.b && sameNum(c.b, x.value)) { o.same++; return; }
    o.cells.push({ vk, k: x.stage, f, prev: c[f] || '', pre: !!c.pre, unit: pv.unit });
    c[f] = x.value; c.ocr = f; c.unsure = x.sure === false; if (f === 'b') c.pre = false;
    if (x.unit && p.units.indexOf(x.unit) >= 0) Object.keys(F.v).forEach(k => { if (vsplit(k)[0] === p.key) F.v[k].unit = x.unit; });
    const i = p.stages.indexOf(x.stage); if (i + 1 > F.shown[vk]) F.shown[vk] = i + 1;
  });
  F.touched = true; F.dirty = true;
}
// 사진에서 넣은 값을 되돌린다 (그 뒤에 사람이 고친 칸은 건드리지 않는다)
function ocrUndo() {
  const o = F.ocr; if (!o) return;
  o.cells.slice().reverse().forEach(x => { const pv = F.v[x.vk], c = pv && pv.st[x.k]; if (!c || c.ocr !== x.f) return; c[x.f] = x.prev; c.ocr = ''; c.unsure = false; if (x.f === 'b') c.pre = x.pre; });
  o.cells = [];
}
function renderShots() {
  const el = $('#shot-box'); if (!el || !F) return;
  const o = F.ocr; let h = '';
  if (F.shotBusy) h += '<p class="shot-busy"><i class="spin"></i>' + (S.boot && S.boot.ocr ? L(window.REMOTE ? '사진을 올리고 값을 읽는 중입니다… (20초 ~ 1분 30초)' : '사진에서 값을 읽는 중입니다… (10초 ~ 1분)', 'Đang đọc ảnh…') : L('사진을 올리는 중입니다…', 'Đang tải ảnh…')) + '</p>';
  if (o && (o.cells.length || o.same || o.note)) {
    h += '<div class="ocr-bar">' + (!o.cells.length && o.same ? '<p>' + ic('camera') + '<b>사진에서 읽은 ' + o.same + '칸이 모두 변경 전과 같아</b> 넣은 값이 없습니다. 변경 전 값을 찍은 사진이 아니라면 설비 화면을 다시 확인해 주세요.</p>' : '') + '<p' + (!o.cells.length && o.same ? ' hidden' : '') + '>' + ic('camera') + '<b>사진에서 읽은 값 ' + o.cells.length + '칸</b>을 <b>' + (o.f === 'a' ? '변경 후' : '변경 전') + '</b> 칸에 넣었습니다' + (o.same ? ' <small>(변경 전과 같은 ' + o.same + '칸은 비워 둠)</small>' : '') + '. <span class="ocr-k">파란 칸</span>을 설비 화면과 맞는지 확인하고, 틀린 값은 칸에서 바로 고쳐 주세요.' + (o.cells.some(x => { const c = F.v[x.vk].st[x.k]; return c && c.unsure && c.ocr; }) ? ' <span class="ocr-k unsure">주황 칸</span>은 숫자가 흐려 확실하지 않은 값입니다.' : '') + '</p>' +
      (o.note ? '<p class="ocr-note">' + esc(o.note) + '</p>' : '') +
      '<div class="btns"><button type="button" class="btn sm" data-act="ocr-move">' + (o.f === 'a' ? '변경 전 칸으로 옮기기' : '변경 후 칸으로 옮기기') + '</button><button type="button" class="btn sm" data-act="ocr-undo">읽은 값 지우기</button></div></div>';
  }
  if (F.shots.length) h += '<div class="shots form">' + F.shots.map(id => '<span class="shot-i">' + shotThumb(id) + '<button type="button" class="shot-x" data-act="shot-del" data-id="' + esc(id) + '" title="이 사진 빼기" aria-label="이 사진 빼기">' + ic('x') + '</button></span>').join('') + '</div>';
  el.innerHTML = h;
}
function collectForm() {
  const dt = $('#f-dt').value; let eng = $('#f-eng').value; if (eng === '__new') eng = $('#f-eng-new').value.trim();
  const values = {};
  formSecs().forEach(sec => secParams(sec).forEach(p => { const vk = vkey(p, sec.u), pv = F.v[vk]; const stages = p.stages.map(k => ({ k, b: ((pv.st[k] || {}).b || '').trim(), a: ((pv.st[k] || {}).a || '').trim() })).filter(s => s.b || s.a); if (stages.length) values[vk] = { unit: pv.unit, stages }; }));
  return {
    date: dt.slice(0, 10), time: dt.slice(11, 16), shift: $('#f-shift').value, machine: $('#f-mc').value, mold: normMold($('#f-mold').value), product: $('#f-product').value.trim(), material: $('#f-material').value.trim(),
    worker: $('#f-worker').value.trim(), engineer: eng, reason: $('#f-reason').value, reasonText: $('#f-reasonText').value.trim(), status: $('#f-st').value, result: $('#f-result').value.trim(), note: $('#f-note').value.trim(), values, shots: (F.shots || []).slice(0, 8),
    editor: $('#f-editor') ? $('#f-editor').value : '', baseUpdatedAt: F.base
  };
}
async function saveForm() {
  const d = collectForm(); const err = [];
  if (!d.date || !d.time) err.push(['#f-dt', '생산일·기록시간을 입력해 주세요.']);
  if (!d.machine) err.push(['#f-mc', '사출기(호기)를 선택해 주세요.']);
  if (!d.mold) err.push(['#f-mold', '금형번호를 입력해 주세요.']);
  if (!d.engineer) err.push(['#f-eng', '기사(SETUP 담당자)를 선택해 주세요.']);
  if (!d.reason) err.push(['#f-reason', '조건 선택 이유를 골라 주세요.']);
  $$('#rec-form .invalid').forEach(e => e.classList.remove('invalid'));
  const box = $('#form-err');
  if (err.length) { err.forEach(e => $(e[0]).classList.add('invalid')); box.hidden = false; box.textContent = err.map(e => e[1]).join(' '); $(err[0][0]).focus(); return; }
  const btn = $('#btn-save'); btn.disabled = true;
  try {
    if (F.mode === 'edit') await api('PUT', '/api/records/' + F.id, d); else await api('POST', '/api/records', d);
    ls.set('lastEngineer', d.engineer); const id = F.id; F = null; closeModal(true);
    await Promise.all([loadBoot(), loadRecords(), loadEffects()]); render(); toast(id ? '수정했습니다.' : '기록을 등록했습니다.', 'ok');
  } catch (e) { box.hidden = false; box.textContent = e.message; btn.disabled = false; }
}
