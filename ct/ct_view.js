(function () {
  if (!D) { document.getElementById('sub').textContent = '자료가 없습니다. analysis\\ct_loss.ps1 을 실행해 만드십시오.'; return; }
  var E = D.E, I = D.I, M = D.M, R = [];
  (function () {   // 압축해 담은 자료를 풀기: [시작일(보관 첫날부터 며칠째), 호기, 품목, 금형, 타수, 가동초, 상태]
    var f = D.from.split('-'), base = new Date(+f[0], +f[1] - 1, +f[2]), cache = {};
    for (var i = 0; i < D.R.length; i++) {
      var r = D.R[i], d = cache[r[0]];
      if (!d) { var x = new Date(base); x.setDate(x.getDate() + r[0]); d = cache[r[0]] = x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate(); }
      R.push([d, r[1], r[2], r[3], r[4], r[5], I[r[2]][2], I[r[2]][3], r[6]]);
    }
  })();
  function $(id) { return document.getElementById(id); }
  function f0(x) { return Math.round(x).toLocaleString('ko-KR'); }
  function f1(x) { return (Math.round(x * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function f2(x) { return (Math.round(x * 100) / 100).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function ymd(d) { return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function dstr(n) { var s = String(n); return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8); }
  function tonNum(t) { var m = String(t).replace(/,/g, '').match(/\d+/); return m ? +m[0] : 0; }

  // 기준일 = 자료를 만든 날의 전날 (어제)
  var g = D.gen.slice(0, 10).split('-'), gen = new Date(+g[0], +g[1] - 1, +g[2]);
  var yest = new Date(gen); yest.setDate(yest.getDate() - 1);
  function back(n) { var d = new Date(yest); d.setDate(d.getDate() - (n - 1)); return d; }
  $('sub').textContent = '자료 만든 시각 ' + D.gen + ' · MES 받은 시각 ' + (D.data || '-') + ' · 보관 기간 ' + D.from + ' ~ ' + D.last;

  // 월 목록
  var months = {}, i, r;
  for (i = 0; i < R.length; i++) months[Math.floor(R[i][0] / 100)] = 1;
  var mkeys = Object.keys(months).map(Number).sort();
  var sel = $('msel'), h = '<option value="">월 선택</option>';
  for (i = mkeys.length - 1; i >= 0; i--) h += '<option value="' + mkeys[i] + '">' + Math.floor(mkeys[i] / 100) + '년 ' + (mkeys[i] % 100) + '월</option>';
  sel.innerHTML = h;

  function stat(lo, hi) {   // 기간 집계
    var s = { n: 0, over: 0, run: 0, loss: 0, ex: [0, 0, 0, 0, 0], combo: {}, eq: {}, fast: {} };
    for (var i = 0; i < R.length; i++) {
      var r = R[i]; if (r[0] < lo || r[0] > hi) continue;
      if (r[8] !== 0) { s.ex[r[8]]++; continue; }
      var c = r[4], run = r[5], a = r[6], act = run / c, isOver = act > a * 1.10, loss = isOver ? run - a * c : 0;
      s.n++; s.run += run; if (isOver) { s.over++; s.loss += loss; }
      var q = s.eq[r[1]] || (s.eq[r[1]] = { n: 0, over: 0, run: 0, loss: 0 });
      q.n++; q.run += run; if (isOver) { q.over++; q.loss += loss; }
      var k = r[1] + '|' + r[3] + '|' + r[2], x = s.combo[k] || (s.combo[k] = { e: r[1], m: r[3], it: r[2], a: a, s: r[7], n: 0, over: 0, run: 0, cnt: 0, loss: 0 });
      x.n++; x.run += run; x.cnt += c; if (isOver) { x.over++; x.loss += loss; }
      var fk = r[3] + '|' + r[2], y = s.fast[fk] || (s.fast[fk] = { m: r[3], it: r[2], a: a, s: r[7], n: 0, under: 0, run: 0, cnt: 0, eq: {} });
      y.n++; y.run += run; y.cnt += c; y.eq[E[r[1]][0]] = 1; if (act < a) y.under++;
    }
    return s;
  }

  var cur = null, lim = { rank: 20, equip: 15, fast: 15 };
  function setPeriod(p, m) {
    var lo, hi, days, label;
    if (p === 'm') {
      var y = Math.floor(m / 100), mo = m % 100;
      lo = m * 100 + 1; var end = new Date(y, mo, 0);
      if (end > yest) end = new Date(yest);
      hi = ymd(end); days = Math.max(1, end.getDate()); label = y + '년 ' + mo + '월';
    } else {
      var n = p === 'd1' ? 1 : p === 'd7' ? 7 : 30;
      lo = ymd(back(n)); hi = ymd(yest); days = n; label = p === 'd1' ? '어제' : '최근 ' + n + '일';
    }
    cur = { lo: lo, hi: hi, days: days, label: label, s: stat(lo, hi) };
    var bs = document.querySelectorAll('.bar button');
    for (var i = 0; i < bs.length; i++) bs[i].className = bs[i].getAttribute('data-p') === p ? 'on' : '';
    if (p !== 'm') sel.value = '';
    $('rng').textContent = label + ' : ' + dstr(lo) + ' ~ ' + dstr(hi) + ' (' + days + '일)';
    lim = { rank: 20, equip: 15, fast: 15 };
    draw();
  }

  function draw() {
    var s = cur.s, lh = s.loss / 3600, rh = s.run / 3600, mach = lh / (cur.days * 24);
    var ex = s.ex[1] + s.ex[2] + s.ex[3] + s.ex[4];
    $('tiles').innerHTML =
      '<div class="tile red"><div class="k">C/T 손실 시간</div><div class="v">' + f0(lh) + ' <small>시간</small></div><div class="d">가동 ' + f0(rh) + '시간의 ' + (rh ? f1(lh / rh * 100) : '0.0') + '%</div></div>' +
      '<div class="tile red"><div class="k">사출기 환산</div><div class="v">' + f1(mach) + ' <small>대</small></div><div class="d">기간 내내 24시간 도는 대수</div></div>' +
      '<div class="tile"><div class="k">기준 10% 초과 작업</div><div class="v">' + f0(s.over) + ' <small>/ ' + f0(s.n) + '건</small></div><div class="d">' + (s.n ? f1(s.over / s.n * 100) : '0.0') + '%</div></div>' +
      '<div class="tile"><div class="k">가동 시간 (비가동 제외)</div><div class="v">' + f0(rh) + ' <small>시간</small></div><div class="d">판정 대상 작업만</div></div>' +
      '<div class="tile"><div class="k">판정에서 뺀 작업</div><div class="v">' + f0(ex) + ' <small>건</small></div><div class="d">기록 이상 ' + f0(s.ex[1] + s.ex[4]) + ' · 타수 50 미만 ' + f0(s.ex[2]) + ' · 기준 없음 ' + f0(s.ex[3]) + '</div></div>';

    // 순위
    var a = [], k; for (k in s.combo) if (s.combo[k].loss > 0) a.push(s.combo[k]);
    a.sort(function (x, y) { return y.loss - x.loss; });
    var h = '<tr><th>순위</th><th>호기</th><th>톤수</th><th>금형</th><th>품목코드</th><th>품명</th><th>기준 C/T<br>(적용)</th><th>표준 C/T</th><th>실제 C/T</th><th>차이</th><th>작업<br>(초과/전체)</th><th>타수</th><th>손실 시간</th><th>누적</th></tr>';
    var acc = 0;
    for (var i = 0; i < a.length && i < lim.rank; i++) {
      var x = a[i], act = x.run / x.cnt; acc += x.loss;
      h += '<tr><td class="c">' + (i + 1) + '</td><td class="c">' + esc(E[x.e][0]) + '호기</td><td class="c">' + esc(E[x.e][1]) + '</td><td class="c">' + esc(M[x.m]) + '</td><td class="c">' + esc(I[x.it][0]) + '</td><td class="nm" title="' + esc(I[x.it][1]) + '">' + esc(I[x.it][1]) + '</td>' +
        '<td class="n">' + f1(x.a) + '</td><td class="n">' + (x.s ? f1(x.s) : '-') + '</td><td class="n">' + f1(act) + '</td><td class="n red">+' + f0((act / x.a - 1) * 100) + '%</td>' +
        '<td class="c">' + x.over + ' / ' + x.n + '</td><td class="n">' + f0(x.cnt) + '</td><td class="n red">' + f1(x.loss / 3600) + '</td><td class="n">' + (s.loss ? f0(acc / s.loss * 100) : 0) + '%</td></tr>';
    }
    if (!a.length) h += '<tr><td colspan="14" class="c">기준을 10% 넘게 초과한 작업이 없습니다.</td></tr>';
    $('tRank').innerHTML = h;
    $('moreRank').style.display = a.length > lim.rank ? '' : 'none';
    $('moreRank').textContent = '더 보기 (' + lim.rank + ' / ' + a.length + ')';

    // 호기별
    var e = []; for (k in s.eq) e.push({ e: +k, v: s.eq[k] });
    e.sort(function (x, y) { return y.v.loss - x.v.loss; });
    var mx = e.length ? e[0].v.loss : 1;
    h = '<tr><th>호기</th><th>톤수</th><th>손실 시간</th><th></th><th>손실률</th><th>초과/전체</th><th>환산 대수</th></tr>';
    for (i = 0; i < e.length && i < lim.equip; i++) {
      var v = e[i].v;
      h += '<tr><td class="c">' + esc(E[e[i].e][0]) + '호기</td><td class="c">' + esc(E[e[i].e][1]) + '</td><td class="n red">' + f1(v.loss / 3600) + '</td><td style="width:26%"><div class="mb"><i style="width:' + (mx ? v.loss / mx * 100 : 0) + '%"></i></div></td>' +
        '<td class="n">' + (v.run ? f1(v.loss / v.run * 100) : '0.0') + '%</td><td class="c">' + v.over + ' / ' + v.n + '</td><td class="n">' + f2(v.loss / 3600 / (cur.days * 24)) + '</td></tr>';
    }
    $('tEquip').innerHTML = h;
    $('moreEquip').style.display = e.length > lim.equip ? '' : 'none';

    // 톤수별
    var t = {}; for (i = 0; i < e.length; i++) { var tn = E[e[i].e][1] || '미등록', o = t[tn] || (t[tn] = { t: tn, m: 0, n: 0, over: 0, run: 0, loss: 0 }); o.m++; o.n += e[i].v.n; o.over += e[i].v.over; o.run += e[i].v.run; o.loss += e[i].v.loss; }
    var ta = []; for (k in t) ta.push(t[k]); ta.sort(function (x, y) { return tonNum(y.t) - tonNum(x.t); });
    h = '<tr><th>톤수</th><th>가동 호기</th><th>가동 시간</th><th>손실 시간</th><th>손실률</th><th>환산 대수</th></tr>';
    for (i = 0; i < ta.length; i++) h += '<tr><td class="c">' + esc(ta[i].t) + '</td><td class="n">' + ta[i].m + '</td><td class="n">' + f0(ta[i].run / 3600) + '</td><td class="n red">' + f1(ta[i].loss / 3600) + '</td><td class="n">' + (ta[i].run ? f1(ta[i].loss / ta[i].run * 100) : '0.0') + '%</td><td class="n">' + f2(ta[i].loss / 3600 / (cur.days * 24)) + '</td></tr>';
    h += '<tr class="tot"><td class="c">합계</td><td class="n">' + e.length + '</td><td class="n">' + f0(rh) + '</td><td class="n">' + f1(lh) + '</td><td class="n">' + (rh ? f1(lh / rh * 100) : '0.0') + '%</td><td class="n">' + f2(mach) + '</td></tr>';
    $('tTon').innerHTML = h;

    // 빠른 품목
    var fa = []; for (k in s.fast) { var y = s.fast[k]; if (y.n >= 3 && y.run / y.cnt <= y.a * 0.9 && y.under / y.n >= 0.8) fa.push(y); }
    fa.sort(function (x, y) { return (y.a * y.cnt - y.run) - (x.a * x.cnt - x.run); });
    h = '<tr><th>금형</th><th>품목코드</th><th>품명</th><th>호기</th><th>기준 C/T<br>(적용)</th><th>표준 C/T</th><th>실제 C/T</th><th>차이</th><th>작업<br>(빠름/전체)</th><th>타수</th><th>기준이 더 잡은<br>시간</th></tr>';
    for (i = 0; i < fa.length && i < lim.fast; i++) {
      var z = fa[i], ac = z.run / z.cnt, eqs = Object.keys(z.eq).sort(function (p, q) { return p - q; }).join(', ');
      h += '<tr><td class="c">' + esc(M[z.m]) + '</td><td class="c">' + esc(I[z.it][0]) + '</td><td class="nm" title="' + esc(I[z.it][1]) + '">' + esc(I[z.it][1]) + '</td><td class="c">' + esc(eqs) + '</td><td class="n">' + f1(z.a) + '</td><td class="n">' + (z.s ? f1(z.s) : '-') + '</td><td class="n">' + f1(ac) + '</td><td class="n blue">' + f0((ac / z.a - 1) * 100) + '%</td><td class="c">' + z.under + ' / ' + z.n + '</td><td class="n">' + f0(z.cnt) + '</td><td class="n blue">' + f1((z.a * z.cnt - z.run) / 3600) + '</td></tr>';
    }
    if (!fa.length) h += '<tr><td colspan="11" class="c">해당 품목이 없습니다. (어제·7일은 작업 횟수가 적어 잘 안 나옵니다. 30일이나 월로 보십시오.)</td></tr>';
    $('tFast').innerHTML = h;
    $('moreFast').style.display = fa.length > lim.fast ? '' : 'none';
    $('moreFast').textContent = '더 보기 (' + lim.fast + ' / ' + fa.length + ')';
  }

  // 월별 추이 (기간 선택과 무관)
  (function () {
    var h = '<tr><th>월</th><th>일수</th><th>판정 작업(건)</th><th>10% 초과(건)</th><th>초과 비율(%)</th><th>가동 시간(h)</th><th>손실 시간(h)</th><th>손실률(%)</th><th>환산 대수(대)</th><th>제외(건)</th></tr>';
    for (var i = 0; i < mkeys.length; i++) {
      var m = mkeys[i], y = Math.floor(m / 100), mo = m % 100, end = new Date(y, mo, 0);
      if (end > yest) end = new Date(yest);
      if (ymd(end) < m * 100 + 1) continue;
      var s = stat(m * 100 + 1, ymd(end)), days = end.getDate(), lh = s.loss / 3600, rh = s.run / 3600;
      h += '<tr><td class="c">' + y + '-' + (mo < 10 ? '0' : '') + mo + '</td><td class="n">' + days + '</td><td class="n">' + s.n + '</td><td class="n">' + s.over + '</td><td class="n">' + (s.n ? (s.over / s.n * 100).toFixed(1) : '0.0') + '</td><td class="n">' + Math.round(rh) + '</td><td class="n">' + Math.round(lh) + '</td><td class="n">' + (rh ? (lh / rh * 100).toFixed(1) : '0.0') + '</td><td class="n">' + (lh / (days * 24)).toFixed(2) + '</td><td class="n">' + (s.ex[1] + s.ex[2] + s.ex[3] + s.ex[4]) + '</td></tr>';
    }
    $('tMon').innerHTML = h;
  })();

  $('copyMon').onclick = function () {
    var rows = $('tMon').rows, t = [];
    for (var i = 0; i < rows.length; i++) { var c = []; for (var j = 0; j < rows[i].cells.length; j++) c.push(rows[i].cells[j].textContent); t.push(c.join('\t')); }
    var ta = document.createElement('textarea'); ta.value = t.join('\n'); document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    $('copied').textContent = ok ? '복사했습니다. 엑셀에 붙여넣으십시오.' : '복사가 안 되면 표를 끌어서 선택해 복사하십시오.';
  };
  $('moreRank').onclick = function () { lim.rank += 30; draw(); };
  $('moreEquip').onclick = function () { lim.equip = 99; draw(); };
  $('moreFast').onclick = function () { lim.fast += 30; draw(); };
  var bs = document.querySelectorAll('.bar button');
  for (i = 0; i < bs.length; i++) bs[i].onclick = function () { setPeriod(this.getAttribute('data-p')); };
  sel.onchange = function () { if (sel.value) setPeriod('m', +sel.value); };
  setPeriod('d30');
})();
