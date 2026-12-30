// 4공장 사출 조건변경 관리판 - 화면 (사출기별·기사별·동일 금형·기준조건·관리자) + 동작 연결
'use strict';

// ───────── 사출기별 현황 ─────────
function machineInfo(m) {
  const cur = M.current[m.no] || null; const recs = S.records.filter(r => r.machine === m.no).sort(byNewest);
  const slots = M.byNo.get(m.no) || []; const last = slots.length ? slots[slots.length - 1] : null;
  const running = !!(cur && cur.start && dayDiff(today(), cur.start.slice(0, 10)) <= 1);
  let slot = null; if (last) slot = sumSlots(slots.filter(s => s.ord === last.ord && (!cur || s.mold === cur.mold)));
  const hasRec = cur && cur.mold ? recs.some(r => r.mold === cur.mold) : null;
  const bal = cur && cur.mold ? M.bal.get(m.no + '|' + cur.mold) || null : null;   // 지금 금형의 LH↔RH, 주간↔야간 비교 (최근 N일)
  // 현황판 상태: run 가동 중 / stop 비가동(사유) / end 작업 종료 / idle 오늘·어제 시작한 작업 없음
  const b = M.board[m.no] || null;
  const state = !running || !b || !(b.sides || []).length ? 'idle' : b.st === 'RUN' ? 'run' : b.st === 'NWRK' ? 'stop' : 'end';
  return { m, cur, recs, running, slot, last, hasRec, bal, gap: bal && (bal.lr || bal.ab) ? bal : null, ct: ctOf(slot), b, state };
}
// 두 쪽 불량률을 나란히: 차이가 잡힌 쪽은 빨갛게 + 꼬리표
function pairHtml(x, y, hi, k1, k2, tag) {
  const f = (v, on) => on ? '<i class="hi">' + fmtPct(v) + '</i>' : fmtPct(v);
  return f(pr2(x), hi === k1) + ' · ' + f(pr2(y), hi === k2) + (hi ? '<em class="tg">' + tag + '</em>' : '');
}
// 현황판 표: 현장 현황판과 같은 항목 (지시수량·총양품수·양품수량·불량수량·불량률·생산효율), 품목(LH·RH)별로 한 칸씩
function boardTable(b) {
  const sd = b.sides || [], lim = +stg().badRateLimit || 5;
  const row = (t, f) => '<tr><th>' + t + '</th>' + sd.map(s => '<td>' + f(s) + '</td>').join('') + '</tr>';
  return '<table class="bt-t"><thead><tr><th></th>' + sd.map((s, k) => '<th>' + esc(s[0] || (sd.length > 1 ? '품목 ' + (k + 1) : '수량')) + '</th>').join('') + '</tr></thead><tbody>' +
    row(L('지시수량'), s => fmtN(s[2])) + row(L('총양품수'), s => fmtN(s[3])) + row(L('양품수량'), s => fmtN(s[4])) +
    row(L('불량수량'), s => s[5] > 0 ? '<i class="warn">' + fmtN(s[5]) + '</i>' : '0') +
    row(L('불량률'), s => { const v = rate(s[5], s[4] + s[5]); return v == null ? '—' : v >= lim ? '<i class="hi">' + v.toFixed(1) + '%</i>' : v.toFixed(1) + '%'; }) +   // 현장 현황판처럼 소수 한 자리
    row(L('생산효율'), s => s[6] == null ? '—' : s[6] < 80 ? '<i class="warn">' + s[6] + '%</i>' : s[6] + '%') + '</tbody></table>';
}
// 실 C/T 가 기준보다 몇 % 느린지/빠른지 꼬리표: 기준(설정 ctDiff) 이상이면 색(느림 주황 · 빠름 파랑), 그 안쪽이면 회색으로 "-2% 빠름"
function ctTag(ct) {
  if (!ct || ct.pct == null) return '';
  const p = Math.round(ct.pct);
  return '<em class="tg near">' + (p > 0 ? '+' : '') + p + '%' + (p > 0 ? ' 느림' : p < 0 ? ' 빠름' : '') + '</em>';   // 색 없이 통일 (2026-11-18 사용자 요청). 많이 느린 호기는 위의 [C/T 느림] 단추로 모아 봄
}
// 호기 칸의 불량 알림 한 줄. 지금 조는 "불량 높음 …", 앞 조는 "야간조 실불량 …" 처럼 조 이름으로 시작 (두 줄이 같은 말로 시작하면 구분이 안 돼서)
function alarmLine(a, curMold) {
  const body = (a.mold !== curMold ? esc(a.mold) + ' ' : '') + '실불량 ' + fmtPct(a.rate) + (a.spike && a.base != null ? ' (평소 ' + fmtPct(a.base) + ')' : '') + (a.top ? ' · ' + esc(a.top) + ' ' + fmtN(a.topQty) : '');
  return a.cur ? '<div class="mc-alarm"><b>불량 ' + alarmKind(a) + '</b> ' + body + '</div>' : '<div class="mc-alarm prev"><b>' + shiftKo(a.shift) + '조</b> ' + body + '</div>';
}
// 최근 조 실불량률: LH · RH 따로 (LH/RH 구분이 없는 품목은 한 값)
function realPair(s) {
  if (!s || !(s.prod > 0)) return '—';
  const l = s.lp > 0 ? 'LH ' + fmtPct(rate(s.lr, s.lp)) : '', r = s.rp > 0 ? 'RH ' + fmtPct(rate(s.rr, s.rp)) : '';
  return l || r ? [l, r].filter(Boolean).join(' · ') : fmtPct(rate(s.real, s.prod));
}
// 톤수 앞에 붙이는 메이커 이름 (설비정보의 메이커 값). 영문으로 적힌 것은 현장에서 부르는 한글 이름으로, 그 밖의 값은 적힌 그대로
const MAKER_KO = { WOOJIN: '우진', ENGEL: '엥겔', WINTEC: '윈텍' };
const makerKo = m => { m = String(m || '').trim(); return MAKER_KO[m.toUpperCase()] || m; };
const isPq = i => i.state !== 'idle' && !!(i.b && i.b.pq && M.pq && M.pq.cut > 0);
function pqNote() { const p = M.pq || {}; return 'PQ 대상 품목 = ' + (p.from && p.to ? p.from.slice(2, 4) + '년 ' + +p.from.slice(5, 7) + '월 ~ ' + (p.to.slice(0, 4) === p.from.slice(0, 4) ? '' : p.to.slice(2, 4) + '년 ') + +p.to.slice(5, 7) + '월 ' : '') + '4공장 사출 생산수량이 많은 순으로 누적 ' + (+p.cut) + '%까지의 품목 (' + fmtN(p.n) + '개 / 전체 ' + fmtN(p.all) + '개)'; }
function boardTile(i) {
  const r = i.recs[0], c = i.cur, b = i.b, no = i.m.no, al = M.alertsByNo.get(no) || [], cd = (S.mes && S.mes.cmpDays) || 7, e = EQ(no);
  const live = i.state !== 'idle', pq = live && b.pq && M.pq && M.pq.cut > 0;
  const stTxt = i.state === 'run' ? L('가동 중') : i.state === 'stop' ? esc(b.stop || '비가동') + (b.stopAt ? ' <small>' + esc(b.stopAt.slice(11, 16)) + '~</small>' : '') : i.state === 'end' ? L('작업 종료') : L('작업 없음');
  let name = live ? b.sides[0][1] : (c && (moldName(c.mold) || c.item)) || '';
  if (live && b.sides.some(s => s[0] === 'LH') && b.sides.some(s => s[0] === 'RH')) name = name.replace(/(^|[^A-Za-z0-9])LH(?![A-Za-z0-9])/, '$1LH/RH');
  const photo = live && b.img
    ? '<button class="bt-ph" data-act="photo" data-c="' + esc(b.img) + '" data-v="' + esc(b.iv) + '" data-t="' + esc(name) + '" title="크게 보기"><img loading="lazy" alt="제품 사진" ' + photoAttr(b.img, b.iv) + '></button>'
    : '<div class="bt-ph none">' + ic('image') + '<span>' + L('사진 없음') + '</span></div>';
  const ton = [[makerKo(e && e.maker), mcTon(no)].filter(Boolean).join(' '), e && e.note].filter(Boolean).join(' · '), men = live && b.men && b.men.length ? b.men.join(', ') : '';
  return '<div class="bt ' + i.state + (i.running && i.hasRec === false ? ' miss' : '') + (al.length ? ' alarm' : '') + '">' +
    '<div class="bt-h"><b>' + pad(no) + '<i>호기</i></b><span class="bt-ton"><span title="' + esc(eqLine(no)) + '">' + (esc(ton) || '&nbsp;') + '</span>' +
    // 금형번호 · 작업자는 톤수 옆(제목 띠)에 (2026-11-18 사용자 요청)
    '<span class="bt-mw" title="금형 ' + esc((c && c.mold) || '—') + (live && men ? ' · 작업자 ' + esc(men) : '') + '">' + (c && c.mold ? '<strong>' + esc(c.mold) + '</strong>' + (live ? (men ? ' · ' + esc(men) : '') : c.start ? ' <small>(최근 ' + esc(String(c.start).slice(5, 10)) + ')</small>' : '') : '&nbsp;') + '</span></span><em class="bt-st"' + (i.state === 'idle' ? ' title="MES에 오늘·어제 시작한 작업이 없습니다"' : '') + '>' + stTxt + '</em>' + (r ? pill(r.status) : '') +
    (S.isAdmin ? '<button class="xbtn" data-act="eq-edit" data-no="' + no + '" title="설비정보 수정 (관리자)" aria-label="설비정보 수정">' + ic('edit') + '</button>' : '') + '</div>' +
    '<div class="bt-in">' +
    (c && c.mold ? '<p class="bt-nm" title="' + esc(name) + '">' + (pq ? '<em class="pqt" title="' + esc(pqNote()) + '">PQ대상</em>' : '') + esc(name || '—') + '</p>' + (live ? '<p class="bt-mat" title="' + esc(c.material) + '">' + L('원재료') + ' · ' + esc(c.material || '—') + '</p>' : '') : '<p class="bt-nm mut">MES 실적 없음</p>') +
    al.slice().sort((p, q) => (q.cur ? 1 : 0) - (p.cur ? 1 : 0)).slice(0, 2).map(a => alarmLine(a, c && c.mold)).join('') +
    (live ? '<div class="bt-body">' + boardTable(b) + photo + '</div>' : '') +
    '<div class="bt-x">' +
    '<div class="mc-row" title="가장 최근에 생산한 조의 실불량률 (관리성 불량 제외, 지금 금형 기준)"><span>실불량률' + (i.slot && i.slot.prod > 0 ? ' <small>(' + esc(i.last.date.slice(5)) + ' ' + shiftKo(i.last.shift) + ')</small>' : '') + '</span><b>' + realPair(i.slot) + '</b></div>' +
    (i.ct ? '<div class="mc-row" title="기준 C/T = MES 기준정보(공정절차_BOM등록)의 사출 공정 값 · 실 C/T = 최근 조의 (작업 시간 − 비가동 시간) ÷ 타수' + (i.slot.sh ? ' · 타수 ' + fmtN(i.slot.sh) : '') + '"><span>C/T 기준 · 실 <small>(초)</small></span><b>' + fmtSec(i.ct.std) + ' · ' +
      fmtSec(i.ct.act) + ctTag(i.ct) + '</b></div>' : '') +
    // LH↔RH, 주간↔야간은 차이가 잡힌 경우에만 (전체 목록은 위의 [LR · 주야간 차이] 단추)
    (i.bal && i.bal.lr ? '<div class="mc-row" title="최근 ' + cd + '일 이 호기·금형의 LH, RH 실불량률"><span>' + cd + '일 LH · RH</span><b>' + pairHtml(i.bal.l, i.bal.r, i.bal.lr, 'L', 'R', (i.bal.lr === 'L' ? 'LH' : 'RH') + ' 쏠림') + '</b></div>' : '') +
    (i.bal && i.bal.ab ? '<div class="mc-row" title="최근 ' + cd + '일 이 호기·금형의 주간, 야간 실불량률"><span>' + cd + '일 주간 · 야간</span><b>' + pairHtml(i.bal.a, i.bal.b, i.bal.ab, 'A', 'B', (i.bal.ab === 'A' ? '주간' : '야간') + ' 높음') + '</b></div>' : '') +
    '<div class="mc-row"><span>마지막 조건 기록</span><b>' + (r ? esc(r.date.slice(5) + ' ' + r.time) + ' · ' + esc(r.engineer) : '<span class="mut">없음</span>') +
    (i.running && i.hasRec === false ? '<em class="tg" title="지금 돌고 있는 금형의 조건변경 기록이 아직 없습니다">현재 금형 기록 없음</em>' : '') + '</b></div></div>' +
    '<div class="mc-f"><button class="btn sm" data-act="go-machine" data-no="' + no + '">기록 ' + i.recs.length + '건 보기</button><button class="btn sm pri" data-act="new" data-no="' + no + '">' + ic('plus') + '등록</button></div></div></div>';
}
function viewMachines() {
  const infos = M.machines.map(machineInfo);
  const nRun = infos.filter(i => i.state === 'run').length, nStop = infos.filter(i => i.state === 'stop').length, nMiss = infos.filter(i => i.running && i.hasRec === false).length;
  const nAlarm = infos.filter(i => M.alertsByNo.has(i.m.no)).length, nGap = infos.filter(i => i.gap).length;
  const ctSlow = i => i.running && i.ct && i.ct.flag === 'slow', nCt = infos.filter(ctSlow).length, ctLim = +stg().ctDiff || 10;
  const pqOn = !!(M.pq && M.pq.cut > 0 && M.pq.all > 0), nPq = infos.filter(isPq).length;
  if (S.mcFilter === 'pq' && !pqOn) S.mcFilter = 'all';
  const show = infos.filter(i => S.mcFilter === 'run' ? i.state === 'run' : S.mcFilter === 'stop' ? i.state === 'stop' : S.mcFilter === 'miss' ? (i.running && i.hasRec === false) : S.mcFilter === 'alarm' ? M.alertsByNo.has(i.m.no) : S.mcFilter === 'gap' ? !!i.gap : S.mcFilter === 'ct' ? ctSlow(i) : S.mcFilter === 'pq' ? isPq(i) : true);
  if (S.mcFilter === 'ct') show.sort((a, b) => b.ct.pct - a.ct.pct);   // 많이 느린 순
  const chip = (k, t, cls) => '<button class="gchip ' + (cls || '') + ' ' + (S.mcFilter === k ? 'on' : '') + '" data-act="mc-filter" data-k="' + k + '">' + t + '</button>';
  return pageHead(L('사출기별 현황', 'Xem theo máy ép'), L('MES의 지금 작업(지시 · 양품 · 불량 · 효율)과 제품 사진, 마지막 조건 기록을 호기별로 봅니다.', 'Công việc hiện tại (MES), ảnh sản phẩm và bản ghi mới nhất theo máy.')) +
    '<div class="bar">' + chip('all', '전체 ' + infos.length + '대') + chip('run', '가동 중 ' + nRun + '대') + chip('stop', '비가동 중 ' + nStop + '대', nStop ? 'red' : '') + chip('alarm', '불량 알림 ' + nAlarm + '대', nAlarm ? 'red' : '') + chip('gap', 'LR · 주야간 차이 ' + nGap + '대', nGap ? 'amber' : '') + chip('ct', 'C/T 느림 ' + nCt + '대', nCt ? 'amber' : '') + (pqOn ? chip('pq', 'PQ대상 ' + nPq + '대', 'pq') : '') + chip('miss', '현재 금형 조건 기록 없음 ' + nMiss + '대') +
    // MES 자료를 읽어 온 시각(초까지): 현장 현황판과 숫자를 맞춰 볼 때 기준이 되는 시각
    (S.mes && S.mes.quickFinished ? '<span class="bar-r" title="이 시각에 MES에서 읽어 온 숫자입니다. 그 뒤에 등록된 생산·불량은 다음 추출(1분 또는 15분 뒤)에 반영됩니다.">MES 자료 시각 <b>' + esc(String(S.mes.quickFinished).slice(11, 19)) + '</b></span>' : '') + '</div>' +
    (S.mcFilter === 'gap' ? gapPanel() : S.mcFilter === 'ct' ? '<p class="mes-note">가동 중인 호기 가운데 최근 조의 실 C/T 가 기준 C/T 보다 ' + ctLim + '% 이상 느린 호기입니다 (타수 30 이상, 많이 느린 순). 실 C/T = (작업 시간 − 비가동 시간) ÷ 타수. 비가동이 MES에 등록되지 않은 정지 시간은 실 C/T 에 포함되어 느리게 보일 수 있습니다.</p>' : S.mcFilter === 'alarm' ? alarmPanel() : S.mcFilter === 'pq' ? '<p class="mes-note">' + esc(pqNote()) + ' 을 지금 생산하고 있는 호기입니다. 호기 칸의 품명 앞에 <b>PQ대상</b> 표시가 붙습니다.</p>' : '') +
    (S.mes && S.mes.loaded && !S.mes.photos ? '<p class="mes-note">제품 사진은 아직 받지 않았습니다. 서버 PC 바탕화면의 <b>MES 조회</b>를 한 번 실행하면 몇 분 안에 사진이 나옵니다.</p>' : '') +
    '<div class="mgrid board ' + (stg().boardTheme === 'light' ? 'light' : 'dark') + '">' + show.map(boardTile).join('') + '</div>' + (show.length || S.mcFilter === 'alarm' ? '' : '<div class="empty"><b>해당하는 사출기가 없습니다.</b></div>') +
    // 불량 알림 목록: 현황판이 먼저 보이도록 평소에는 현황판 아래에, [불량 알림] 단추를 누르면 위에
    (S.mcFilter === 'all' || S.mcFilter === 'run' || S.mcFilter === 'stop' || S.mcFilter === 'miss' || S.mcFilter === 'pq' ? '<div class="below">' + alarmPanel() + '</div>' : '') +
    '<p class="foot-note">표의 숫자는 현장 현황판과 같은 기준입니다 — 지시수량 · 총양품수(같은 작업지시의 양품 누계) · 양품/불량수량(지금 작업) · 불량률(불량 ÷ 생산, 허수 등 포함) · 생산효율(양품 ÷ 기준 C/T 로 만들 수 있는 수량). 위의 "MES 자료 시각"에 읽어 온 값이라, 그 뒤에 등록된 생산·불량은 다음 추출 때 반영됩니다 (현장 화면보다 1~2분 늦을 수 있음).</p>';
}

// 불량 알림 목록 (사출기별 현황 위쪽)
function alarmPanel() {
  const st = S.boot.settings || {}, al = M.alerts;
  if (st.alertOn === false) return '';
  const basis = [+st.alertRate > 0 ? '실불량률 ' + st.alertRate + '% 이상' : '', +st.alertMult > 0 ? '평소(직전 6개 조 평균)의 ' + st.alertMult + '배 이상이면서 +' + st.alertDiff + '%p 이상' : ''].filter(Boolean).join(' 또는 ');
  if (!al.length) return S.mcFilter === 'alarm' ? '<div class="empty"><b>지금 불량 알림이 없습니다.</b><p>기준 · ' + esc(basis) + ' (생산 ' + esc(st.alertMinProd) + '개 이상인 조)</p></div>' : '';
  return '<div class="card alarm-card"><div class="card-t">불량 알림 ' + al.length + '건 <small>' + esc(basis) + ' · 생산 ' + esc(st.alertMinProd) + '개 이상 · 지금 조와 직전 조 · 관리성 불량(초기·허수 등) 제외</small></div>' +
    '<div class="tbl-w"><table class="tbl"><thead><tr><th>사출기</th><th>금형 · 품명</th><th class="n">실불량률</th><th class="n">평소</th><th>주요 불량</th><th>구분</th><th>조</th><th class="n">생산</th><th class="n">실불량</th><th>처음 잡힌 시각</th></tr></thead><tbody>' +
    al.map(a => '<tr class="click" data-act="go-machine" data-no="' + a.no + '" title="이 호기의 조건변경 기록 보기"><td><b>' + a.no + '호기</b></td><td><b>' + esc(a.mold) + '</b> <small class="nm">' + esc(a.name || '') + '</small></td><td class="n b red">' + fmtPct(a.rate) + '</td><td class="n">' + (a.base != null ? fmtPct(a.base) : '—') + '</td><td>' + (a.top ? esc(a.top) + ' ' + fmtN(a.topQty) : '—') + '</td><td><span class="pill bad">' + alarmKind(a) + '</span></td><td>' + esc(a.date.slice(5)) + ' ' + shiftKo(a.shift) + (a.cur ? '' : ' <small>(직전)</small>') + '</td><td class="n">' + fmtN(a.prod) + '</td><td class="n">' + fmtN(a.real) + '</td><td>' + esc(String(a.first || '').slice(5, 16)) + '</td></tr>').join('') +
    '</tbody></table></div></div>';
}

// LH↔RH 쏠림, 주간↔야간 차이 목록 (사출기별 현황에서 [LR · 주야간 차이] 를 골랐을 때)
function gapPanel() {
  const st = S.boot.settings || {}, cd = (S.mes && S.mes.cmpDays) || 7, df = (S.mes && S.mes.cmpDiff) || 2;
  const run = b => { const c = M.current[b.no]; return c && c.mold === b.mold ? 1 : 0; };
  const sortGap = (x, y) => Math.abs((pr2(x) || 0) - (pr2(y) || 0));
  // 지금 돌고 있는 금형을 위로, 그 안에서는 차이가 큰 순
  const lr = M.balList.filter(b => b.lr).sort((p, q) => run(q) - run(p) || sortGap(q.l, q.r) - sortGap(p.l, p.r)), ab = M.balList.filter(b => b.ab).sort((p, q) => run(q) - run(p) || sortGap(q.a, q.b) - sortGap(p.a, p.b));
  const basis = '최근 ' + cd + '일 · 한쪽이 ' + df + '%p 이상이면서 1.5배 이상 높고, 생산량으로 볼 때 우연으로 보기 어려운 차이만 (쪽당 ' + fmtN(Math.max(300, (+st.alertMinProd || 100) * 3)) + '개 이상 생산)';
  const row = (b, x, y, hi, k1, top, extra) => '<tr class="click" data-act="go-machine" data-no="' + b.no + '" title="이 호기의 조건변경 기록 보기"><td><b>' + b.no + '호기</b>' + (run(b) ? '' : ' <small>(지금 금형 아님)</small>') + '</td><td><b>' + esc(b.mold) + '</b> <small class="nm">' + esc(b.name || '') + '</small></td>' +
    '<td class="n' + (hi === k1 ? ' b red' : '') + '">' + fmtPct(pr2(x)) + '</td><td class="n' + (hi !== k1 ? ' b red' : '') + '">' + fmtPct(pr2(y)) + '</td><td class="n b">' + Math.abs(pr2(x) - pr2(y)).toFixed(2) + '%p</td>' +
    '<td>' + (top ? esc(top[0]) + ' <small>' + fmtPct(top[1]) + ' / ' + fmtPct(top[2]) + '</small>' : '—') + '</td><td class="n">' + extra + '</td></tr>';
  const tbl = (h1, h2, rows) => '<div class="tbl-w"><table class="tbl"><thead><tr><th>사출기</th><th>금형 · 품명</th><th class="n">' + h1 + '</th><th class="n">' + h2 + '</th><th class="n">차이</th><th>차이가 가장 큰 불량 <small>(' + h1 + ' / ' + h2 + ')</small></th><th class="n">생산 <small>(' + h1 + ' / ' + h2 + ')</small></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  return '<div class="card gap-card"><div class="card-t">LH ↔ RH 쏠림 ' + lr.length + '건 <small>' + esc(basis) + '</small></div>' +
    (lr.length ? tbl('LH', 'RH', lr.map(b => row(b, b.l, b.r, b.lr, 'L', b.lrTop, fmtN(b.l[0]) + ' / ' + fmtN(b.r[0]))).join('')) : '<p class="mut">지금 기준으로 한쪽에 쏠린 금형이 없습니다.</p>') +
    '<p class="mes-note">한쪽만 불량이 많으면 그쪽 캐비티·게이트·취출·검사 위치를 먼저 확인해 볼 만합니다. 품명에 LH·RH 가 따로 적힌 품목만 비교합니다.</p></div>' +
    '<div class="card gap-card"><div class="card-t">주간 ↔ 야간 차이 ' + ab.length + '건 <small>같은 호기·금형을 주간·야간 각각 2개 조 이상 생산한 경우</small></div>' +
    (ab.length ? tbl('주간', '야간', ab.map(b => row(b, b.a, b.b, b.ab, 'A', b.abTop, fmtN(b.a[0]) + ' / ' + fmtN(b.b[0]) + ' <small>(' + b.a[2] + '조 / ' + b.b[2] + '조)</small>')).join('')) : '<p class="mut">지금 기준으로 주간·야간 차이가 큰 금형이 없습니다.</p>') +
    '<p class="mes-note">같은 호기·금형인데 한 조만 불량률이 높으면 (1) 검사 눈높이(판정 기준)가 조마다 다르거나 (2) 그 조의 작업 조건·환경이 다른 경우입니다. [차이가 가장 큰 불량]이 흑점·이물·기스처럼 눈으로 판정하는 유형이면 눈높이 차이를, 미성형·변형·은선처럼 성형 상태에서 나오는 유형이면 조건 차이를 먼저 의심해 볼 수 있습니다. 실불량률은 관리성 불량(초기·허수 등)을 뺀 값입니다.</p></div>';
}

// ───────── 사출기사별 기록 ─────────
function viewEngineers() {
  const td = today(), wk = addDays(td, -6);
  const names = Array.from(new Set((S.boot.engineers || []).map(e => e.name).concat(S.records.map(r => r.engineer))));
  const rows = names.map(n => { const rs = S.records.filter(r => r.engineer === n); const last = rs.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
    return { n, total: rs.length, today: rs.filter(r => r.date === td).length, week: rs.filter(r => r.date >= wk).length, vals: rs.filter(r => valueCount(r) > 0).length, bad: rs.filter(r => r.status === '이상').length, last: last ? last.updatedAt : '' }; })
    .sort((a, b) => b.total - a.total || a.n.localeCompare(b.n));
  return pageHead(L('사출기사별 기록', 'Bản ghi theo kỹ thuật viên'), L('이름을 누르면 해당 기사의 기록을 볼 수 있습니다.', 'Nhấn tên để xem bản ghi của kỹ thuật viên đó.')) +
    '<div class="card"><div class="tbl-w"><table class="tbl big"><thead><tr><th></th><th>' + L('기사', 'Kỹ thuật viên') + '</th><th class="n">' + L('전체 등록', 'Tổng') + '</th><th class="n">' + L('오늘', 'Hôm nay') + '</th><th class="n">최근 7일</th><th class="n">' + L('조건 기록', 'Có thông số') + '</th><th class="n">이상 보고</th><th>' + L('최근 작성', 'Lần ghi gần nhất') + '</th></tr></thead><tbody>' +
    (rows.length ? rows.map((r, i) => '<tr class="click" data-act="go-engineer" data-n="' + esc(r.n) + '"><td class="mut">' + pad(i + 1) + '</td><td><b>' + esc(r.n) + '</b></td><td class="n b">' + r.total + '</td><td class="n">' + r.today + '</td><td class="n">' + r.week + '</td><td class="n">' + r.vals + '</td><td class="n ' + (r.bad ? 'red' : '') + '">' + r.bad + '</td><td>' + esc(String(r.last).slice(5, 16)) + '</td></tr>').join('')
      : '<tr><td colspan="8" class="mut">등록된 기사가 없습니다. 기록을 등록할 때 이름을 직접 입력하면 명단에 추가됩니다. (서버 설정 → 기사 명단에서도 관리할 수 있습니다)</td></tr>') +
    '</tbody></table></div></div><p class="foot-note">등록 건수 기준 · 기록의 [기사 · SETUP 담당자] 이름으로 집계합니다.</p>';
}

// ───────── 동일 금형 기록 ─────────
function moldGroups() {
  const g = new Map(); S.records.forEach(r => { let l = g.get(r.mold); if (!l) g.set(r.mold, l = []); l.push(r); });
  return Array.from(g.entries()).map(e => ({ mold: e[0], recs: e[1].sort(byNewest), engs: Array.from(new Set(e[1].map(r => r.engineer))) }));
}
function viewMolds() {
  const gs = moldGroups().filter(g => g.recs.length >= 2 && (!S.multiOnly || g.engs.length >= 2)).sort((a, b) => byNewest(a.recs[0], b.recs[0]));
  return pageHead(L('동일 금형 기록', 'Bản ghi cùng khuôn'), L('같은 금형으로 2건 이상 등록된 기록만 보여줍니다. 금형을 누르면 가장 최근 두 기록의 차이를 바로 볼 수 있습니다.', 'Chỉ hiển thị khuôn có từ 2 bản ghi trở lên.')) +
    '<div class="bar"><button class="gchip ' + (S.multiOnly ? 'on' : '') + '" data-act="multi-only">' + L('여러 기사 기록만', 'Chỉ khuôn có nhiều kỹ thuật viên') + '</button><span class="mut">' + gs.length + '개 금형</span></div>' +
    '<div class="mlist">' + (gs.length ? gs.map(g => { const r = g.recs[0];
      return '<div class="mrow"><button class="mrow-m" data-act="compare-latest" data-mold="' + esc(g.mold) + '"><b>' + esc(g.mold) + '</b><span class="tag">' + g.recs.length + '건 · ' + g.engs.length + '기사</span><p>' + esc(r.product || moldName(g.mold) || '—') + '</p>' +
        '<div class="who">' + g.engs.map(n => '<i>' + esc(n) + '</i>').join('') + '</div></button><div class="mrow-r"><small>' + esc(r.date + ' ' + r.time) + '</small><button class="btn sm" data-act="same-mold" data-mold="' + esc(g.mold) + '">기록 보기</button><button class="btn sm pri" data-act="compare-latest" data-mold="' + esc(g.mold) + '">' + L('바로 비교', 'So sánh ngay') + '</button></div></div>'; }).join('')
      : '<div class="empty"><b>같은 금형으로 2건 이상 등록된 기록이 아직 없습니다.</b><p>기록이 쌓이면 금형별로 조건 차이를 바로 비교할 수 있습니다.</p></div>') + '</div>';
}

// ───────── 기준조건 후보 ─────────
function computeStandards() {
  const limit = +S.boot.settings.badRateLimit || 5, minN = +S.boot.settings.minNormal || 3; const out = [];
  moldGroups().forEach(g => {
    const seen = new Set(), ev = [];
    g.recs.forEach(r => {
      if (r.status === '이상' || valueCount(r) === 0) return;
      const e = effect(r); const s = e && (e.after && e.after.prod >= 30 ? e.after : e.at); if (!s || s.prod < 30) return;
      const rt = rate(s.real, s.prod); if (rt > limit) return;
      const k = r.machine + '|' + (r.prodDate || r.date); if (seen.has(k)) return; seen.add(k);
      ev.push({ r, rate: rt, sig: signature(r) });
    });
    if (ev.length < minN) return;
    const bySig = new Map(); ev.forEach(x => { let l = bySig.get(x.sig); if (!l) bySig.set(x.sig, l = []); l.push(x); });
    const best = Array.from(bySig.values()).sort((a, b) => b.length - a.length || (a.reduce((t, x) => t + x.rate, 0) / a.length) - (b.reduce((t, x) => t + x.rate, 0) / b.length))[0];
    out.push({ mold: g.mold, ev, rep: best[0].r, repCount: best.length, avg: ev.reduce((t, x) => t + x.rate, 0) / ev.length });
  });
  return out.sort((a, b) => byNewest(a.ev[0].r, b.ev[0].r));
}
function viewStandard() {
  const limit = +S.boot.settings.badRateLimit || 5, minN = +S.boot.settings.minNormal || 3; const st = computeStandards();
  return pageHead(L('기준조건 후보', 'Thông số tham khảo'), L('같은 금형에서 실불량률이 기준 이하로 확인된 기록이 ' + minN + '건 이상 모이면 자동으로 후보가 됩니다.', 'Tự tổng hợp khi cùng khuôn có ít nhất ' + minN + ' kết quả đạt chuẩn.')) +
    '<details class="card crit"><summary>집계 기준 보기</summary><ul>' +
    '<li>기록한 조(없으면 이후 2개 조)의 MES <b>실불량률이 ' + limit + '% 이하</b>이고 생산 30개 이상이면 정상 실적으로 셉니다. (관리성 불량 제외)</li>' +
    '<li>같은 호기·생산일의 중복 기록은 1건으로 계산하고, [이상]으로 표시된 기록은 제외합니다.</li>' +
    '<li>정상 실적 중 같은 조건이 가장 많이 반복된 기록을 대표로 보여줍니다. 횟수가 같으면 불량률이 낮은 쪽을 우선합니다.</li>' +
    '<li>참고용 후보이며 관리자 승인 조건(작업표준)을 뜻하지 않습니다. 기준값은 서버 설정 → 근무 · 기준에서 바꿀 수 있습니다.</li></ul></details>' +
    '<div class="bar"><b>' + st.length + '</b><span class="mut">개 금형의 기준 후보</span></div>' +
    (st.length ? st.map(x => { const r = x.rep; const open = S.openStd === x.mold;
      return '<div class="card std"><button class="std-h" data-act="std-open" data-mold="' + esc(x.mold) + '"><div><b>' + esc(x.mold) + '</b><p>' + esc(r.product || moldName(x.mold) || '') + '</p></div>' +
        '<div class="std-m"><span class="pill ok">정상 × ' + x.ev.length + '</span><small>평균 실불량 ' + fmtPct(x.avg) + '</small><small>' + Array.from(new Set(x.ev.map(e => e.r.machine + '호기'))).join(' · ') + '</small><small>' + Array.from(new Set(x.ev.map(e => e.r.engineer))).map(esc).join(' · ') + '</small></div>' + ic('chev', 'go' + (open ? ' dn' : '')) + '</button>' +
        (open ? '<div class="std-b"><p class="mes-note">대표 조건: ' + esc(r.date + ' ' + r.time) + ' · ' + r.machine + '호기 · ' + esc(r.engineer) + ' — 같은 조건의 정상 실적 ' + x.repCount + '/' + x.ev.length + '건</p>' + condTable(r) +
          '<div class="sec-t">근거 기록</div><div class="tbl-w"><table class="tbl"><thead><tr><th>일시</th><th>사출기</th><th>기사</th><th>상태</th><th class="n">실불량률</th><th></th></tr></thead><tbody>' +
          x.ev.map(e => '<tr><td>' + esc(e.r.date + ' ' + e.r.time) + '</td><td>' + e.r.machine + '호기</td><td>' + esc(e.r.engineer) + '</td><td>' + pill(e.r.status) + '</td><td class="n b">' + fmtPct(e.rate) + '</td><td><button class="link" data-act="detail" data-id="' + e.r.id + '">상세</button></td></tr>').join('') + '</tbody></table></div></div>' : '') + '</div>'; }).join('')
      : '<div class="empty"><b>아직 기준 후보가 없습니다.</b><p>조건 값이 적힌 기록이 같은 금형으로 ' + minN + '건 이상 쌓이고, MES 실불량률이 ' + limit + '% 이하로 확인되면 여기에 자동으로 모입니다.</p></div>');
}

// ───────── 관리자 ─────────
function moldChangeEvents(days) {
  const cut = addDays(today(), -(days - 1)); const ev = [];
  M.byNo.forEach((arr, no) => {
    let prev = null, cur = null;
    arr.forEach(s => { if (!cur || cur.ord !== s.ord) { if (cur) prev = cur; cur = { ord: s.ord, date: s.date, shift: s.shift, molds: new Set() }; }
      if (s.mold && !cur.molds.has(s.mold)) { cur.molds.add(s.mold); if (prev && !prev.molds.has(s.mold) && s.date >= cut) ev.push({ no, date: s.date, shift: s.shift, mold: s.mold, prod: s.prod, real: s.real }); } });
  });
  ev.forEach(e => { e.rec = S.records.filter(r => r.machine === e.no && r.mold === e.mold && Math.abs(dayDiff(r.prodDate || r.date, e.date)) <= 1).sort(byNewest)[0] || null; });
  return ev.sort((a, b) => (b.date + b.shift).localeCompare(a.date + a.shift) || a.no - b.no);
}
function bars(items, max, cls) {
  max = max || Math.max(1, ...items.map(i => i.v));
  return '<div class="bars ' + (cls || '') + '">' + items.map(i => '<div class="br"><span>' + esc(i.k) + '</span><div><i style="width:' + Math.max(i.v ? 2 : 0, i.v / max * 100) + '%"></i></div><b>' + esc(i.t != null ? i.t : i.v) + '</b></div>').join('') + '</div>';
}
function adminStats() {
  const td = today(); const from = S.statDays === 0 ? '' : addDays(td, -(S.statDays - 1)); const rs = S.records.filter(r => !from || r.date >= from);
  const chg = rs.filter(r => changedCount(r) > 0);
  const kp = (t, v, s) => '<div class="kpi"><span>' + t + '</span><b>' + v + '</b><small>' + s + '</small></div>';
  const names = Array.from(new Set(rs.map(r => r.engineer)));
  const eng = names.map(n => { const l = rs.filter(r => r.engineer === n); let cmp = 0, imp = 0, wor = 0, ps = 0, bs = 0;
    l.forEach(r => { const e = effect(r); if (!e) return; if (e.at && e.at.prod > 0) { ps += e.at.prod; bs += e.at.real; }
      if (e.v === 'good' || e.v === 'worse' || e.v === 'same') { cmp++; if (e.v === 'good') imp++; if (e.v === 'worse') wor++; } });
    return { n, total: l.length, chg: l.filter(r => changedCount(r) > 0).length, ok: l.filter(r => r.status === '정상').length, bad: l.filter(r => r.status === '이상').length, unk: l.filter(r => r.status === '미확인').length, cmp, imp, wor, rt: rate(bs, ps) }; }).sort((a, b) => b.total - a.total);
  const vc = k => rs.filter(r => effV(r) === k).length, judged = vc('good') + vc('worse') + vc('same');
  const days = []; for (let i = 29; i >= 0; i--) { const d = addDays(td, -i); days.push({ k: d.slice(5), v: S.records.filter(r => r.date === d).length }); }
  const mx = Math.max(1, ...days.map(d => d.v));
  const reasons = REASONS.map(q => ({ k: q.ko, v: rs.filter(r => r.reason === q.key).length })).filter(x => x.v);
  const molds = moldGroups().map(g => ({ g, n: g.recs.filter(r => !from || r.date >= from).length })).filter(x => x.n).sort((a, b) => b.n - a.n).slice(0, 10);
  // 최근 14일 실불량률 높은 금형 (생산 500개 이상) + 조건 기록 수
  const c14 = addDays(td, -13); const worst = [];
  M.byMold.forEach((arr, mold) => { if (!mold) return; const s = sumSlots(arr.filter(x => x.date >= c14)); if (s.prod >= 500) worst.push({ mold, s, rt: rate(s.real, s.prod), n: S.records.filter(r => r.mold === mold).length }); });
  worst.sort((a, b) => b.rt - a.rt);
  return '<div class="bar">' + [[7, '최근 7일'], [30, '최근 30일'], [90, '최근 90일'], [0, '전체']].map(x => '<button class="gchip ' + (S.statDays === x[0] ? 'on' : '') + '" data-act="stat-days" data-d="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
    '<div class="kpis">' + kp('등록 기록', rs.length + '<i>건</i>', '조건을 바꾼 기록 ' + chg.length + '건') + kp('참여 기사', names.length + '<i>명</i>', '명단 ' + (S.boot.engineers || []).length + '명') + kp('기록된 금형', new Set(rs.map(r => r.mold)).size + '<i>개</i>', '사출기 ' + new Set(rs.map(r => r.machine)).size + '대') +
    '<div class="kpi warn"><span>이상 보고</span><b>' + rs.filter(r => r.status === '이상').length + '<i>건</i></b><small>미확인 ' + rs.filter(r => r.status === '미확인').length + '건 (확정 필요)</small></div></div>' +
    '<div class="card"><div class="card-t">일별 등록 추이 <small>최근 30일</small></div><div class="spark">' + days.map(d => '<div title="' + d.k + ' · ' + d.v + '건"><i style="height:' + (d.v / mx * 100) + '%"></i><span>' + (d.k.slice(3) === '01' || d.k === days[0].k || d.k === days[29].k ? d.k : '') + '</span></div>').join('') + '</div></div>' +
    '<div class="card"><div class="card-t">기사별 종합 <small>실불량률은 기록한 조의 MES 실적 기준</small></div><div class="tbl-w"><table class="tbl big"><thead><tr><th>기사</th><th class="n">등록</th><th class="n">조건 변경</th><th class="n">정상</th><th class="n">이상</th><th class="n">미확인</th><th class="n">변경 효과</th><th class="n">실불량률</th></tr></thead><tbody>' +
    (eng.length ? eng.map(e => '<tr class="click" data-act="go-engineer" data-n="' + esc(e.n) + '"><td><b>' + esc(e.n) + '</b></td><td class="n b">' + e.total + '</td><td class="n">' + e.chg + '</td><td class="n">' + e.ok + '</td><td class="n ' + (e.bad ? 'red' : '') + '">' + e.bad + '</td><td class="n">' + e.unk + '</td><td class="n">' + (e.cmp ? '개선 ' + e.imp + ' · <span class="' + (e.wor ? 'red' : '') + '">악화 ' + e.wor + '</span> <small>/ 판정 ' + e.cmp + '건</small>' : '—') + '</td><td class="n">' + fmtPct(e.rt) + '</td></tr>').join('') : '<tr><td colspan="8" class="mut">이 기간에 등록된 기록이 없습니다.</td></tr>') +
    '</tbody></table></div><p class="mes-note">변경 효과 = 같은 호기·금형의 변경 전 2개 조와 변경 후 2개 조 실불량률을 비교해 자동 판정한 결과입니다 (전·후 각각 ' + esc((S.boot.settings || {}).alertMinProd) + '개 이상 생산, ' + esc((S.boot.settings || {}).effDiff) + '%p 이상 차이, 생산량으로 볼 때 우연으로 보기 어려운 경우만 개선·악화). 이 기간 전체: 개선 ' + vc('good') + ' · 변화 없음 ' + vc('same') + ' · 악화 ' + vc('worse') + ' (판정 ' + judged + '건), 확인 중 ' + vc('wait') + '건.</p></div>' +
    '<div class="two"><div class="card"><div class="card-t">변경 사유</div>' + (reasons.length ? bars(reasons) : '<p class="mut">자료 없음</p>') + '</div>' +
    '<div class="card"><div class="card-t">기록이 많은 금형 TOP 10</div>' + (molds.length ? bars(molds.map(x => ({ k: x.g.mold, v: x.n }))) : '<p class="mut">자료 없음</p>') + '</div></div>' +
    '<div class="card"><div class="card-t">조건 관리가 필요한 금형 <small>최근 14일 MES 실불량률 상위 (생산 500개 이상)</small></div><div class="tbl-w"><table class="tbl"><thead><tr><th>금형</th><th>품명</th><th class="n">생산</th><th class="n">실불량률</th><th class="n">은선율</th><th class="n">조건 기록</th></tr></thead><tbody>' +
    (worst.length ? worst.slice(0, 12).map(w => '<tr class="click" data-act="same-mold" data-mold="' + esc(w.mold) + '"><td><b>' + esc(w.mold) + '</b></td><td>' + esc(moldName(w.mold)) + '</td><td class="n">' + fmtN(w.s.prod) + '</td><td class="n b red">' + fmtPct(w.rt) + '</td><td class="n">' + fmtPct(rate(w.s.silver, w.s.prod)) + '</td><td class="n">' + (w.n ? w.n + '건' : '<span class="pill bad">없음</span>') + '</td></tr>').join('') : '<tr><td colspan="6" class="mut">MES 실적이 없습니다.</td></tr>') + '</tbody></table></div></div>';
}
function adminCoverage() {
  const ev = moldChangeEvents(S.covDays); const done = ev.filter(e => e.rec).length;
  return '<div class="bar">' + [[3, '최근 3일'], [7, '최근 7일'], [14, '최근 14일'], [30, '최근 30일']].map(x => '<button class="gchip ' + (S.covDays === x[0] ? 'on' : '') + '" data-act="cov-days" data-d="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
    '<div class="kpis"><div class="kpi"><span>금형교체 (MES 기준)</span><b>' + ev.length + '<i>건</i></b><small>호기의 생산 금형이 바뀐 조</small></div><div class="kpi"><span>조건 기록 있음</span><b>' + done + '<i>건</i></b><small>교체일 ±1일 안에 등록</small></div>' +
    '<div class="kpi ' + (ev.length && done / ev.length < 0.5 ? 'warn' : '') + '"><span>기록률</span><b>' + (ev.length ? Math.round(done / ev.length * 100) : 0) + '<i>%</i></b><small>미기록 ' + (ev.length - done) + '건</small></div></div>' +
    '<div class="card"><div class="card-t">금형교체 후 조건 기록 여부 <small>MES 생산실적에서 호기별 금형이 바뀐 시점을 자동으로 찾습니다</small></div><div class="tbl-w"><table class="tbl"><thead><tr><th>생산일</th><th>주/야</th><th>사출기</th><th>금형</th><th>품명</th><th class="n">실불량률</th><th>조건 기록</th></tr></thead><tbody>' +
    (ev.length ? ev.map(e => '<tr><td>' + esc(e.date.slice(5)) + '</td><td>' + shiftKo(e.shift) + '</td><td>' + e.no + '호기</td><td><b>' + esc(e.mold) + '</b></td><td>' + esc(moldName(e.mold)) + '</td><td class="n">' + fmtPct(rate(e.real, e.prod)) + '</td><td>' +
      (e.rec ? '<button class="link" data-act="detail" data-id="' + e.rec.id + '">' + esc(e.rec.engineer) + ' · ' + esc(e.rec.date.slice(5) + ' ' + e.rec.time) + '</button>' : '<span class="pill bad">미기록</span>') + '</td></tr>').join('') : '<tr><td colspan="7" class="mut">이 기간에 금형교체가 없거나 MES 실적을 읽지 못했습니다.</td></tr>') + '</tbody></table></div></div>';
}
// 설비정보 (사출기별 현황 카드·호기 선택에 나오는 사양) 수정
function adminEquip() {
  return '<div class="card"><div class="card-t">설비정보 <small>사출기별 현황 카드와 등록 양식의 호기 선택에 나오는 내용입니다. 줄을 누르면 고칠 수 있습니다.</small></div>' +
    '<div class="tbl-w"><table class="tbl"><thead><tr><th>호기</th><th>톤수</th><th>메이커 · 모델</th><th>구동</th><th>형체</th><th>스크류 Φ</th><th>계량거리(mm)</th><th>로봇</th><th>표시(다색 등)</th><th></th></tr></thead><tbody>' +
    M.machines.map(m => { const e = EQ(m.no) || {}, sc = (e.screws || []);
      return '<tr class="click" data-act="eq-edit" data-no="' + m.no + '"><td><b>' + m.no + '호기</b></td><td>' + esc(e.ton || '') + '</td><td>' + esc([e.maker, e.model].filter(Boolean).join(' ')) + '</td><td>' + esc(e.drive || '') + '</td><td>' + esc(e.clamp || '') + '</td><td>' + esc(sc.map(s => s.dia).join('/')) + '</td><td>' + esc(sc.map(s => s.stroke).join('/')) + '</td><td>' + esc(e.robot || '') + '</td><td>' + esc(e.note || '') + '</td><td><span class="link">수정</span></td></tr>'; }).join('') +
    '</tbody></table></div><p class="mes-note">금형·품명·원재료·불량률은 MES에서 자동으로 가져오는 값이라 여기서 고칠 수 없습니다 (MES에서 고치면 다음 추출 때 반영). 고친 내용은 서버 PC의 <b>설비정보.json</b> 에 저장되고, 하루 한 번 <b>store\\backup</b> 에 이전 내용이 남습니다.</p></div>';
}
function equipModal(no) {
  const e = EQ(no) || {}, sc = (e.screws || []);
  const f = (id, label, v, ph, cls) => '<label class="fl ' + (cls || '') + '"><span>' + label + '</span><input id="' + id + '" value="' + esc(v || '') + '" maxlength="40" placeholder="' + esc(ph || '') + '"></label>';
  openModal(mHead(no + '호기 설비정보 수정', '저장하면 모든 PC·휴대폰 화면에 바로 반영됩니다') +
    '<div class="m-b"><div class="fg">' +
    f('eq-ton', '톤수', e.ton, '예: 350T') + f('eq-note', '톤수 옆 표시', e.note, '예: 다색 (없으면 비움)') +
    f('eq-maker', '메이커', e.maker, '예: WOOJIN') + f('eq-model', '모델', e.model, '예: TH350S') +
    f('eq-drive', '구동 방식', e.drive, '예: 유압 / 전동') + f('eq-clamp', '형체 방식', e.clamp, '예: 터글식 / 직압식') +
    f('eq-dia', '스크류 직경 Φ', sc.map(s => s.dia).join('/'), '여러 개면 / 로 구분 (예: 60/45/80)') + f('eq-stroke', '계량거리 (mm)', sc.map(s => s.stroke).join('/'), '스크류 순서대로 / 로 구분') +
    f('eq-robot', '취출 로봇', e.robot, '예: UNIK-300S') + f('eq-bought', '도입일', e.bought, '예: 2020.02.29') +
    '</div><p class="mes-note">빈 칸으로 두면 그 항목은 화면에 나오지 않습니다.</p></div>' +
    '<div class="m-f"><span class="sp"></span><button class="btn" data-act="close">취소</button><button class="btn pri" data-act="eq-save" data-no="' + no + '">저장</button></div>');
}
// 불량 알림 기준 + 폰 알림(ntfy 앱) 설정
async function loadAlertCfg() {
  if (S.alertCfgBusy) return; S.alertCfgBusy = true;
  try { S.alertCfg = await api('GET', '/api/admin/alert'); } catch (e) { S.alertCfg = { on: false, server: 'https://ntfy.sh', topic: '', lastError: e.message }; }
  S.alertCfgBusy = false; if (S.view === 'settings' && S.setTab === 'alarm') render();
}
function adminAlarm() {
  const st = S.boot.settings || {}, c = S.alertCfg;
  if (!c) { loadAlertCfg(); return '<div class="loading">불러오는 중…</div>'; }
  const num = (id, label, v, step, max) => '<label class="fl"><span>' + label + '</span><input id="' + id + '" type="number" step="' + step + '" min="0" max="' + max + '" value="' + esc(v) + '"></label>';
  return '<div class="two"><div class="card"><div class="card-t">알림 기준 <small>지금 기준으로 ' + M.alerts.length + '건</small></div>' +
    '<label class="tog big"><input type="checkbox" id="al-on"' + (st.alertOn !== false ? ' checked' : '') + '>불량 알림 사용</label><div class="fg one">' +
    num('al-rate', '① 높음 — 실불량률이 이 값(%) 이상이면 알림 <small>(0 = 사용 안 함)</small>', st.alertRate, '0.1', 100) +
    num('al-mult', '② 급등 — 평소의 몇 배 이상이면 알림 <small>(평소 = 같은 호기·금형의 직전 6개 조 평균, 0 = 사용 안 함)</small>', st.alertMult, '0.1', 20) +
    num('al-diff', '　 급등으로 보려면 평소보다 최소 몇 %p 높아야 하는지', st.alertDiff, '0.1', 50) +
    num('al-min', '이 수량 이상 생산된 조만 판정 (개)', st.alertMinProd, '1', 100000) +
    '</div><div class="sub-t">LR · 주야간 비교, 조건변경 효과</div><div class="fg one">' +
    num('cmp-days', 'LH↔RH, 주간↔야간을 비교하는 기간 (일) <small>(3~30)</small>', st.cmpDays, '1', 30) +
    num('cmp-diff', '한쪽이 이 값(%p) 이상 높으면 차이로 표시 <small>(그리고 1.5배 이상일 때)</small>', st.cmpDiff, '0.1', 50) +
    num('eff-diff', '조건변경 효과 — 변경 전·후 실불량률이 이 값(%p) 이상 달라지면 개선 / 악화', st.effDiff, '0.1', 50) +
    '</div><button class="btn pri" data-act="al-save">기준 저장</button>' +
    '<p class="mes-note">지금 조와 직전 조의 MES 실적을 호기+금형별로 봅니다. 실불량률은 관리성 불량(초기·허수·기타·수량부족·셋팅·샘플)을 뺀 값입니다. 같은 조·호기·금형은 한 번만 알립니다. 알림은 MES에 불량이 등록된 뒤에야 잡히므로, 현장 등록이 늦으면 그만큼 늦습니다.</p></div>' +
    '<div class="card"><div class="card-t">폰 알림 <small>안드로이드 · ntfy 앱</small></div>' +
    '<ol class="steps"><li>폰의 Play 스토어에서 <b>ntfy</b> 앱을 설치합니다 (무료).</li><li>아래 [주소 자동 만들기] → [저장] 을 누릅니다.</li><li>ntfy 앱에서 <b>＋</b> 를 누르고 아래 알림 주소를 그대로 입력해 구독합니다.</li><li>[시험 알림 보내기] 를 눌러 폰에 오는지 확인합니다.</li></ol>' +
    '<label class="tog big"><input type="checkbox" id="nt-on"' + (c.on ? ' checked' : '') + '>폰 알림 보내기</label><div class="fg one">' +
    '<label class="fl"><span>알림 주소 (토픽) <small>영문·숫자 8자 이상 · 이 주소를 아는 사람은 누구나 알림을 볼 수 있으니 남이 맞히기 어렵게</small></span><div class="er"><input id="nt-topic" value="' + esc(c.topic || '') + '" maxlength="64" autocomplete="off" spellcheck="false"><button class="btn sm" data-act="nt-gen">주소 자동 만들기</button></div></label>' +
    '<label class="fl"><span>알림 서버 <small>바꿀 필요 없음</small></span><input id="nt-server" value="' + esc(c.server || 'https://ntfy.sh') + '" maxlength="200"></label></div>' +
    '<div class="sub-t">불량 알림과 함께 폰으로 받을 것</div>' +
    '<div class="sum-row"><label class="tog"><input type="checkbox" id="nt-sum"' + (c.sumOn ? ' checked' : '') + '><b>조 마감 요약 (허수불량)</b></label><span>주간 마감 뒤</span><input type="time" id="nt-sum-day" value="' + esc(c.sumDay || '20:00') + '" aria-label="주간 마감 요약 시각"><span>야간 마감 뒤</span><input type="time" id="nt-sum-night" value="' + esc(c.sumNight || '09:00') + '" aria-label="야간 마감 요약 시각"></div>' +
    '<div class="sum-row"><label class="tog"><input type="checkbox" id="nt-eff"' + (c.effOn ? ' checked' : '') + '><b>조건변경 후 악화 알림</b></label><span class="mut">조건을 바꾼 뒤 실불량률이 뚜렷하게 올라간 기록</span></div>' +
    '<div class="btns"><button class="btn pri" data-act="nt-save">저장</button><button class="btn" data-act="nt-test">시험 알림 보내기</button><button class="btn" data-act="sum-view" data-w="last">조 마감 요약 미리 보기</button></div>' +
    '<p class="mes-note">' + (c.lastSend ? '마지막으로 보낸 시각 ' + esc(c.lastSend) + '. ' : '') + (c.lastError ? '<b class="red">마지막 오류: ' + esc(c.lastError) + '</b> ' : '') +
    '조 마감 요약은 그 조의 <b>허수불량 합계와, 허수불량 수량이 많은 호기·금형(많은 순, 최대 10곳)</b>만 보냅니다. 현장 불량 등록이 끝난 뒤의 숫자를 받으려면 마감 시각보다 넉넉히 늦게 잡아 주세요. 그 시각에 서버 PC가 꺼져 있었으면 4시간 안에 켜졌을 때 보냅니다.</p>' +
    '<p class="mes-note">폰 알림을 켜면 위 내용과 불량 알림(<b>호기·금형·실불량률·주요 불량·생산수량</b>)이 인터넷의 ntfy 알림 서버(회사 밖 무료 서비스)를 거쳐 폰으로 갑니다. 기사·작업자 이름은 보내지 않습니다. 서버 PC가 인터넷에 연결돼 있어야 하고, 폰은 공장 와이파이 밖에서도 받습니다. 끄면 아무것도 밖으로 나가지 않습니다.</p></div></div>';
}
// 조 마감 요약 미리 보기 (which: last = 방금 끝난 조, cur = 진행 중인 조)
async function summaryModal(which) {
  let d; try { d = await api('GET', '/api/admin/summary?which=' + which); } catch (e) { toast(e.message, 'err'); return; }
  const tab = (w, t) => '<button class="gchip ' + (d.which === w ? 'on' : '') + '" data-act="sum-view" data-w="' + w + '">' + t + '</button>';
  openModal(mHead('조 마감 요약', '폰으로 가는 내용 그대로입니다') + '<div class="m-b"><div class="bar">' + tab('last', '방금 끝난 조') + tab('cur', '지금 조 (진행 중)') + '</div>' +
    (d.text ? '<div class="sum-pre"><b>' + esc(d.title) + '</b>\n' + esc(d.text) + '</div>' : '<div class="empty"><b>' + esc(d.date.slice(5)) + ' ' + shiftKo(d.shift) + ' 조의 생산 실적이 없습니다.</b></div>') + '</div>' +
    '<div class="m-f"><span class="sp"></span><button class="btn" data-act="close">닫기</button>' + (d.text ? '<button class="btn pri" data-act="sum-send" data-w="' + d.which + '">지금 폰으로 보내기</button>' : '') + '</div>');
}
// ───────── 서버 설정 (관리자 비밀번호로 들어가며, 저장하면 모든 PC·휴대폰에 바로 적용) ─────────
const SET_TABS = [['screen', '화면'], ['rules', '근무 · 기준'], ['alarm', '불량 알림'], ['equip', '설비정보'], ['eng', '기사 명단'], ['ocr', '사진 인식'], ['server', '서버 상태']];
const PAGE_KEYS = ['machines', 'list', 'engineers', 'molds', 'standard'];   // 숨기거나 첫 화면으로 정할 수 있는 메뉴
const viewName = k => (VIEWS.find(v => v.key === k) || {}).ko || k;
function scrDraft() {
  if (!S.scrDraft) { const st = S.boot.settings || {}; S.scrDraft = { plant: S.boot.plantName || '', lang: st.defaultLang || '', home: homeView(), order: menuOrder(), hide: (st.menuHide || []).slice(), board: st.boardTheme === 'light' ? 'light' : 'dark' }; }
  return S.scrDraft;
}
function scrRead() {   // 화면에 입력해 둔 값을 초안에 옮겨 둔다 (순서 단추를 눌러 다시 그릴 때 사라지지 않게)
  const d = S.scrDraft; if (!d || !$('#scr-plant')) return;
  d.plant = $('#scr-plant').value.trim(); d.lang = $('#scr-lang').value; d.home = $('#scr-home').value; d.board = $('#scr-board').value;
  d.hide = $$('#menu-list input[data-menu]').filter(c => !c.checked).map(c => c.dataset.menu);
}
function setScreen() {
  const d = scrDraft(); const opt = (v, t, cur) => '<option value="' + esc(v) + '"' + (cur === v ? ' selected' : '') + '>' + esc(t) + '</option>';
  return '<div class="two"><div class="card"><div class="card-t">기본 화면</div><div class="fg one">' +
    '<label class="fl"><span>공장 이름 <small>화면 제목에 나오는 이름</small></span><input id="scr-plant" value="' + esc(d.plant) + '" maxlength="20"></label>' +
    '<label class="fl"><span>기본 표시 언어 <small>언어를 직접 고른 적이 없는 PC·휴대폰에 적용</small></span><select id="scr-lang">' + Object.keys(LANG_NAMES).map(k => opt(k, LANG_NAMES[k], d.lang)).join('') + '</select></label>' +
    '<label class="fl"><span>처음 열리는 화면</span><select id="scr-home">' + PAGE_KEYS.map(k => opt(k, viewName(k), d.home)).join('') + '</select></label>' +
    '<label class="fl"><span>사출기별 현황판 바탕색 <small>현장 현황판처럼 어둡게 / 다른 화면처럼 밝게</small></span><select id="scr-board">' + opt('dark', '어두운 바탕 (현장 현황판 모양)', d.board) + opt('light', '밝은 바탕', d.board) + '</select></label></div>' +
    '<p class="mes-note">오른쪽 위 언어 칸에서 직접 고른 기기는 그 선택을 계속 씁니다. 이 기기도 기본값을 따르게 하려면 아래 단추를 누르세요.</p>' +
    '<button class="btn" data-act="lang-reset">이 기기의 언어 선택 지우기 (기본값 따르기)</button></div>' +
    '<div class="card"><div class="card-t">메뉴 순서 · 표시 <small>위쪽 메뉴 줄과 왼쪽 메뉴에 같이 적용</small></div><div id="menu-list">' +
    d.order.map((k, i) => { const fixed = PAGE_KEYS.indexOf(k) < 0;
      return '<div class="menu-row"><i>' + (i + 1) + '</i><b>' + esc(viewName(k)) + '</b><label class="tog"><input type="checkbox" data-menu="' + k + '"' + (d.hide.indexOf(k) < 0 ? ' checked' : '') + (fixed ? ' disabled' : '') + '>표시</label>' +
        '<button class="btn sm" data-act="menu-mv" data-k="' + k + '" data-d="-1"' + (i === 0 ? ' disabled' : '') + ' aria-label="위로">▲</button><button class="btn sm" data-act="menu-mv" data-k="' + k + '" data-d="1"' + (i === d.order.length - 1 ? ' disabled' : '') + ' aria-label="아래로">▼</button></div>'; }).join('') +
    '</div><p class="mes-note">[표시]를 끄면 메뉴에서만 사라집니다 (기록은 그대로). 관리자와 서버 설정은 숨길 수 없고, 처음 열리는 화면으로 정한 메뉴도 숨길 수 없습니다.</p></div></div>' +
    '<div class="savebar"><button class="btn pri big" data-act="scr-save">화면 설정 저장</button></div>';
}
const MGMT_DEFAULT = ['12', '999', '99', '98', '28', '17'];
function setRules() {
  const st = S.boot.settings || {}, dn = (S.mes && S.mes.defectNames) || {}, on = new Set((st.mgmtCodes || []).map(String));
  const codes = Array.from(new Set(Object.keys(dn).concat(Array.from(on)))).sort((a, b) => (+a - +b) || a.localeCompare(b));
  return '<div class="two"><div><div class="card"><div class="card-t">근무 시간</div><div class="sum-row"><span>주간 시작</span><input type="time" id="sh-day" value="' + esc(st.dayStart || '08:30') + '"><span>야간 시작 (= 주간 끝)</span><input type="time" id="sh-night" value="' + esc(st.nightStart || '19:00') + '"></div>' +
    '<p class="mes-note">"지금이 어느 조인지"를 정하는 시각입니다 (불량 알림의 지금 조·직전 조, 기록 등록 양식의 주/야 자동 선택, 조건변경 효과 판정). 실적·불량이 어느 조인지는 MES에 등록된 주/야 구분을 그대로 쓰므로 이 값과 무관합니다.</p></div>' +
    '<div class="card"><div class="card-t">판정 기준</div><div class="fg one">' +
    '<label class="fl"><span>정상으로 보는 실불량률 (% 이하) <small>기준조건 후보를 고를 때</small></span><input id="set-limit" type="number" step="0.1" min="0.1" max="50" value="' + esc(st.badRateLimit) + '"></label>' +
    '<label class="fl"><span>기준조건 후보가 되는 최소 정상 횟수</span><input id="set-min" type="number" min="2" max="20" value="' + esc(st.minNormal) + '"></label>' +
    '<label class="fl"><span>MES 실적을 읽어 오는 기간 (일) <small>14~400</small></span><input id="set-days" type="number" min="14" max="400" value="' + esc(st.mesDays) + '"></label>' +
    '<label class="fl"><span>기준 C/T 로 쓸 값 <small>MES 공정절차_BOM등록의 사출 공정 값, 비어 있으면 다른 쪽 값을 씀</small></span><select id="ct-basis"><option value="std"' + (st.ctBasis !== 'apply' ? ' selected' : '') + '>표준 C/T (STD_CT)</option><option value="apply"' + (st.ctBasis === 'apply' ? ' selected' : '') + '>적용 C/T (APPLY_CT)</option></select></label>' +
    '<label class="fl"><span>실 C/T 가 기준보다 이 값(%) 이상 느리면 "느림" 표시</span><input id="ct-diff" type="number" step="1" min="1" max="100" value="' + esc(st.ctDiff) + '"></label>' +
    '<label class="fl"><span>PQ 대상으로 표시할 생산수량 누적 비율 (%) <small>생산수량이 많은 순으로 이 비율까지의 품목을 사출기별 현황에 "PQ대상"으로 표시 · 0 = 표시 안 함' + (M.pq && M.pq.all ? ' · 지금 ' + fmtN(M.pq.n) + '품목' : ' · 품목 목록 파일이 아직 없음') + '</small></span><input id="pq-pct" type="number" step="1" min="0" max="100" value="' + esc(st.pqPct == null ? 70 : st.pqPct) + '"></label></div>' +
    '<p class="mes-note">불량 알림, LR·주야간 비교, 조건변경 효과 기준은 [불량 알림] 탭에 있습니다.</p></div></div>' +
    '<div class="card"><div class="card-t">관리성 불량 <small>실불량률에서 빼는 불량 유형</small></div><div class="cks" id="mg-list">' +
    codes.map(c => '<label class="tog"><input type="checkbox" data-mg="' + esc(c) + '"' + (on.has(c) ? ' checked' : '') + '><i>' + esc(c) + '</i>' + esc(dn[c] || '(이름 없음)') + '</label>').join('') +
    '</div><p class="mes-note">체크한 유형은 실불량률, 불량 알림, 조건변경 효과 판정, LR·주야간 비교에서 모두 빠집니다. 바꾸면 지난 실적도 새 기준으로 다시 계산되며 15초쯤 걸립니다. 조 마감 요약의 허수불량(999)은 이 설정과 상관없이 집계합니다.</p>' +
    '<button class="btn" data-act="mg-default">처음 값으로 되돌리기</button><p class="mes-note">처음 값 = 초기불량, 허수불량, 기타, 수량부족, 셋팅불량, 샘플</p></div></div>' +
    '<div class="savebar"><button class="btn pri big" data-act="rules-save">근무 · 기준 저장</button></div>';
}
function setEngineers() {
  const es = S.boot.engineers || [];
  return '<div class="card narrow"><div class="card-t">기사 명단 <small>등록 양식의 담당자 선택 목록</small></div><div id="eng-list">' +
    es.map((e, i) => '<div class="er"><input data-eng="' + i + '" value="' + esc(e.name) + '" maxlength="40" aria-label="기사 이름"><label class="tog"><input type="checkbox" data-eng-on="' + i + '"' + (e.active !== false ? ' checked' : '') + '>사용</label><button class="xbtn" data-act="eng-del" data-i="' + i + '" aria-label="삭제">' + ic('x') + '</button></div>').join('') +
    '</div><div class="er"><input id="eng-new" placeholder="새 기사 이름" maxlength="40"><button class="btn sm" data-act="eng-add">' + ic('plus') + '추가</button></div>' +
    '<p class="mes-note">이름을 바꿔도 이미 등록된 기록의 이름은 그대로 남습니다. [사용]을 끄면 선택 목록에서만 빠집니다.</p><button class="btn pri" data-act="eng-save">명단 저장</button></div>';
}
// 사진 인식 (설비 화면 사진 → 조건 값). API 키는 여기서 넣기만 하고, 저장된 키는 화면에 다시 보여 주지 않는다
async function loadOcrCfg() {
  if (S.ocrBusy) return; S.ocrBusy = true;
  try { S.ocrCfg = await api('GET', '/api/admin/ocr'); } catch (e) { S.ocrCfg = { error: e.message }; }
  S.ocrBusy = false; if (S.view === 'settings' && S.setTab === 'ocr') render();
}
function setOcr() {
  const c = S.ocrCfg; if (!c) { loadOcrCfg(); return '<div class="loading">불러오는 중…</div>'; }
  if (c.error) return '<div class="empty"><b>사진 인식 설정을 불러오지 못했습니다.</b><p>' + esc(c.error) + '</p></div>';
  const kv = (k, v) => '<div class="kv"><span>' + k + '</span><b>' + v + '</b></div>';
  return '<div class="two"><div class="card"><div class="card-t">사진 인식 <small>설비 화면 사진 → 조건 값</small></div>' +
    '<ol class="steps"><li><b>platform.claude.com</b> (Claude Console) 에 가입하고 Billing 에서 크레딧을 충전합니다. <small>Claude 앱 구독과는 별개 · 쓴 만큼 냅니다</small></li><li>API Keys 에서 키를 만들어 아래 칸에 붙여 넣고 [저장] 을 누릅니다.</li><li>[키 확인] 을 눌러 연결되는지 봅니다.</li></ol>' +
    '<label class="tog big"><input type="checkbox" id="oc-on"' + (c.on ? ' checked' : '') + '>사진 인식 사용</label><div class="fg one">' +
    '<label class="fl"><span>API 키 <small>' + (c.hasKey ? '저장돼 있음 · 바꿀 때만 새 키를 넣으세요' : '아직 없음') + '</small></span><input id="oc-key" type="password" autocomplete="off" spellcheck="false" maxlength="400" placeholder="' + (c.hasKey ? '●●●●●●●● (저장됨)' : 'sk-ant-…') + '"></label>' +
    '<label class="fl"><span>하루 최대 인식 횟수 <small>요금이 예상보다 많이 나가지 않게 막는 한도</small></span><input id="oc-max" type="number" min="1" max="5000" step="1" value="' + esc(c.dayMax) + '"></label>' +
    '<label class="fl"><span>모델 <small>비워 두면 기본값</small></span><input id="oc-model" maxlength="60" autocomplete="off" spellcheck="false" value="' + esc(c.model === 'claude-opus-5-6' ? '' : c.model) + '" placeholder="claude-opus-5-6"></label></div>' +
    '<div class="btns"><button class="btn pri" data-act="oc-save">저장</button><button class="btn" data-act="oc-test">키 확인</button>' + (c.hasKey ? '<button class="btn" data-act="oc-clear">저장된 키 지우기</button>' : '') + '</div>' +
    '<p class="mes-note">켜면 등록 창의 카메라 단추로 올린 <b>설비 화면 사진과 호기·메이커·모델</b>이 인터넷의 Claude 서버(Anthropic, 회사 밖 유료 서비스)로 가서 값을 읽어 옵니다. 금형번호·품명·기사·작업자 이름은 보내지 않습니다. 끄거나 키를 지우면 사진은 기록에 붙기만 하고 밖으로 나가지 않습니다.</p></div>' +
    '<div class="card"><div class="card-t">상태</div>' + kv('지금', c.on && c.hasKey ? '켜짐' : (c.hasKey ? '꺼짐' : '꺼짐 · API 키 없음')) + kv('오늘 읽은 사진', fmtN(c.today) + '장 / 한도 ' + fmtN(c.dayMax) + '장') + kv('마지막 요청', esc(c.lastAt || '—')) + kv('마지막 오류', c.lastError ? '<span class="red">' + esc(c.lastError) + '</span>' : '없음') +
    '<p class="mes-note">읽은 값은 숫자 칸에 채워질 뿐이고, 기사가 확인·수정한 뒤 [저장] 을 눌러야 기록됩니다. 사진은 서버 PC의 <b>store\\shots</b> 폴더에 보관됩니다. API 키는 이 서버 PC에서만 풀 수 있게 암호화해 저장하며 화면에 다시 보여 주지 않습니다.</p></div></div>';
}async function loadSrv() {
  if (S.srvBusy) return; S.srvBusy = true;
  try { S.srv = await api('GET', '/api/admin/status'); } catch (e) { S.srv = { error: e.message }; }
  S.srvBusy = false; if (S.view === 'settings' && S.setTab === 'server') render();
}
function setServer() {
  const s = S.srv; if (!s) { loadSrv(); return '<div class="loading">불러오는 중…</div>'; }
  if (s.error) return '<div class="empty"><b>서버 상태를 불러오지 못했습니다.</b><p>' + esc(s.error) + '</p></div>';
  const kv = (k, v) => '<div class="kv"><span>' + k + '</span><b>' + v + '</b></div>';
  return '<div class="two"><div class="card"><div class="card-t">서버 상태 <small>' + esc(s.now) + ' 기준</small></div>' +
    kv('접속 주소', (s.addresses || []).map(a => esc(a)).join('<br>')) + kv('서버가 켜진 시각', esc(s.started)) + kv('프로그램을 만든 시각', esc(s.built)) + kv('등록된 기록', fmtN(s.records) + '건') +
    kv('MES 데이터', s.mesLoaded ? '정상' : '<span class="red">읽지 못함' + (s.mesError ? ' · ' + esc(s.mesError) : '') + '</span>') +
    kv('최근 추출 (15분·1분)', esc(s.quickFinished || '—')) + kv('전체 추출 (매일 00:30)', esc(s.fullFinished || '—')) +
    kv('읽은 범위', '최근 ' + esc(s.mesDays) + '일 · 사출기 ' + esc(s.machines) + '대 · 실적 묶음 ' + fmtN(s.aggs) + '건 · ' + (s.loadMs / 1000).toFixed(1) + '초') +
    kv('폰 알림', (s.pushOn ? '켜짐' : '꺼짐') + (s.lastSend ? ' · 마지막 전송 ' + esc(s.lastSend) : '') + (s.lastError ? ' · <span class="red">' + esc(s.lastError) + '</span>' : '')) +
    kv('제품 사진', fmtN(s.photos) + '장' + (s.photoLast ? ' · 마지막 가져오기 ' + esc(s.photoLast) : s.photoSource ? ' · 가져오는 중' : ' · 아직 받지 않음 (바탕화면 MES 조회 실행)') + (s.photoError ? ' · <span class="red">' + esc(s.photoError) + '</span>' : '')) +
    '<div class="btns" style="margin-top:12px"><button class="btn" data-act="srv-refresh">' + ic('refresh') + '다시 확인</button></div>' +
    '<p class="mes-note">주소가 여러 개면 팀원들과 같은 네트워크의 주소를 알려 주세요. 서버 PC의 주소가 바뀌면 이 목록도 바뀝니다. 서버를 켜고 끄는 것은 서버 PC의 <b>사출조건관리판\\관리도구</b> 폴더에서 합니다.</p></div>' +
    '<div class="card"><div class="card-t">관리자 비밀번호 변경 <small>관리자·서버 설정 메뉴에 들어갈 때 쓰는 비밀번호</small></div><div class="fg one"><label class="fl"><span>새 비밀번호 (4자 이상)</span><input id="pw-new" type="password" autocomplete="new-password"></label><label class="fl"><span>한 번 더 입력</span><input id="pw-new2" type="password" autocomplete="new-password"></label></div><button class="btn" data-act="pw-save">비밀번호 변경</button></div></div>' +
    '<div class="card"><div class="card-t">최근 서버 기록 <small>마지막 ' + (s.log || []).length + '줄</small></div><pre class="log">' + esc((s.log || []).join('\n')) + '</pre></div>';
}
function viewSettings() {
  const head = pageHead(L('서버 설정', 'Cài đặt máy chủ'), '저장하면 모든 PC·휴대폰에 바로 적용됩니다.', S.isAdmin ? '<button class="btn" data-act="logout">설정 종료 (로그아웃)</button>' : '');
  const gate = adminGate(head, '서버 설정', '화면 기본값, 근무 시간과 기준, 알림, 설비정보, 기사 명단을 바꿀 수 있습니다.'); if (gate) return gate;
  const tabs = SET_TABS.filter(x => x[0] !== 'ocr' || (S.boot && S.boot.ocr !== undefined));   // 사진 인식 탭은 서버 프로그램이 그 기능을 가진 판일 때만
  if (!tabs.some(t => t[0] === S.setTab)) S.setTab = 'screen';
  const t = S.setTab;
  return head + '<div class="tabs">' + tabs.map(x => '<button class="' + (t === x[0] ? 'on' : '') + '" data-act="set-tab" data-t="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
    (t === 'rules' ? setRules() : t === 'alarm' ? adminAlarm() : t === 'equip' ? adminEquip() : t === 'eng' ? setEngineers() : t === 'ocr' ? setOcr() : t === 'server' ? setServer() : setScreen());
}
// 관리자·서버 설정 공통: 로그인 전이면 로그인 화면을 돌려준다 (로그인돼 있으면 '')
function adminGate(head, title, desc) {
  if (S.isAdmin) return '';
  if (!S.boot.hasAdminPassword) {
    return head + '<div class="card login">' + ic('lock', 'big') + (S.boot.isLocal
      ? '<h3>관리자 비밀번호를 처음 정해 주세요</h3><p>이 화면은 서버 PC에서만 열립니다. 정한 비밀번호로 다른 PC·휴대폰에서도 관리자·서버 설정 화면에 들어갈 수 있습니다.</p><form id="setup-form"><input id="pw1" type="password" placeholder="새 비밀번호 (4자 이상)" autocomplete="new-password" required><input id="pw2" type="password" placeholder="한 번 더 입력" autocomplete="new-password" required><button class="btn pri big">비밀번호 정하고 들어가기</button></form>'
      : '<h3>관리자 비밀번호가 아직 없습니다</h3><p>처음 비밀번호는 <b>서버 PC</b>(프로그램을 띄운 PC)에서 이 주소를 열어 정할 수 있습니다.</p>') + '</div>';
  }
  return head + '<div class="card login">' + ic('lock', 'big') + '<h3>' + esc(title) + '</h3><p>' + esc(desc) + ' 관리자 비밀번호로 들어가며, 이 기기에서 7일간 접속이 유지되니 공용 PC에서는 사용 후 로그아웃해 주세요.</p>' +
    '<form id="login-form"><input id="pw" type="password" placeholder="관리자 비밀번호" autocomplete="current-password" required autofocus><button class="btn pri big">들어가기</button></form><p class="mes-note">비밀번호를 맞게 입력하면 [들어가기]를 누르지 않아도 바로 들어갑니다.</p></div>';
}
function adminData() {
  return '<div class="card narrow"><div class="card-t">자료 내보내기 · 보관</div><div class="btns"><button class="btn" data-act="export-csv">' + ic('down') + '엑셀용 CSV 내려받기</button><button class="btn" data-act="export-json">' + ic('down') + '전체 백업(JSON)</button></div>' +
    '<p class="mes-note">기록은 서버 PC의 <b>사출조건관리판\\store\\records.json</b> 에 저장되고, 하루 한 번 <b>store\\backup</b> 에 자동 백업됩니다 (60일분).</p></div>';
}
function viewAdmin() {
  const head = pageHead(L('관리자', 'Quản trị'), '기사별 통계와 금형교체 후 기록률을 조회하고, 기록을 내려받습니다.', S.isAdmin ? '<button class="btn" data-act="logout">조회 종료 (로그아웃)</button>' : '');
  const gate = adminGate(head, '관리자 조회', '기사별 통계와 금형교체 기록률을 조회하고, 기록 상태를 확정하거나 삭제할 수 있습니다.'); if (gate) return gate;
  if (['stats', 'cover', 'data'].indexOf(S.adminTab) < 0) S.adminTab = 'stats';
  const tabs = [['stats', '통계'], ['cover', '금형교체 기록률'], ['data', '자료 내보내기']];
  return head + '<div class="tabs">' + tabs.map(t => '<button class="' + (S.adminTab === t[0] ? 'on' : '') + '" data-act="admin-tab" data-t="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' +
    (S.adminTab === 'cover' ? adminCoverage() : S.adminTab === 'data' ? adminData() : adminStats()) +
    '<p class="foot-note">알림 기준, 설비정보, 기사 명단, 기준 설정은 <a href="#/settings">서버 설정</a> 메뉴에 있습니다.</p>';
}
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function exportCsv() {
  // 다색 호기 기록은 스크류·금형 묶음마다 칸이 따로 나온다 (이름 앞에 "스크류 2", "2차 금형")
  const cols = []; PARAMS.forEach(p => { for (let u = 1; u <= pMax(p); u++) { const key = vkey(p, u); p.stages.forEach(k => { if (S.records.some(r => r.values && r.values[key] && r.values[key].stages.some(s => s.k === k))) cols.push([p, k, key, u]); }); } });
  const anyMulti = cols.some(c => c[3] > 1);
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const head = ['생산일', '시간', '주야', '호기', '금형', '품명', '원재료', '기사', '작업자', '사유', '상세사유', '상태', '상태확정', '결과', '비고', 'MES실불량률_전', 'MES실불량률_해당조', 'MES실불량률_후', '변경효과', '등록일시', '수정일시'];
  cols.forEach(c => { const n = (anyMulti && c[0].per ? unitName(c[0].per, c[3], 0) + ' ' : '') + c[0].ko + (c[1] === '전체' ? '' : ' ' + c[1]); head.push(n + ' 단위', n + ' 전', n + ' 후'); });
  const lines = [head.map(q).join(',')];
  S.records.slice().sort(byNewest).forEach(r => {
    const e = effect(r) || {}; const rt = s => s && s.prod > 0 ? rate(s.real, s.prod).toFixed(2) : '';
    const row = [r.date, r.time, shiftKo(r.shift), r.machine, r.mold, r.product, r.material, r.engineer, r.worker, reasonKo(r), r.reasonText, r.status, r.statusBy, r.result, r.note, rt(e.before), rt(e.at), rt(e.after), e.v && EFF[e.v] ? EFF[e.v][0] : '', r.createdAt, r.updatedAt];
    cols.forEach(c => { const pv = r.values && r.values[c[2]]; const s = pv && pv.stages.find(x => x.k === c[1]); row.push(s ? pv.unit : '', s ? s.b : '', s ? s.a : ''); });
    lines.push(row.map(q).join(','));
  });
  download('4공장_사출조건변경기록_' + today().replace(/-/g, '') + '.csv', '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
}
async function saveEngineers(list) { const d = await api('PUT', '/api/admin/config', { engineers: list }); S.boot.engineers = d.engineers; render(); toast('명단을 저장했습니다.', 'ok'); }
function readEngList() { return $$('#eng-list .er').map(row => ({ name: $('input[data-eng]', row).value.trim(), active: $('input[data-eng-on]', row).checked })).filter(e => e.name); }

// ───────── 동작 연결 ─────────
function go(view) { location.hash = '#/' + view; }
function goList(patch) { S.f = Object.assign({ q: '', from: '', to: '', machine: '', engineer: '', status: '', param: '', eff: '', sort: 'newest' }, patch); S.page = 1; closeModal(true); if (S.view === 'list') render(); else go('list'); window.scrollTo(0, 0); }
async function refreshAll(msg) { try { await Promise.all([loadBoot(), loadRecords(), loadMes(), loadEffects()]); render(); if (msg) toast(msg, 'ok'); } catch (e) { toast(e.message, 'err'); } }

const ACT = {
  new: el => { if (webNew && webReload(webNew, { machine: el.dataset.no || '' })) return; formModal(null, el.dataset.no ? { machine: el.dataset.no } : null); },   // 새 화면이 나와 있으면 그것부터 받고 양식을 연다
  close: () => closeModal(),
  backdrop: (el, ev) => { if (ev.target === el) closeModal(); },
  detail: el => detailModal(el.dataset.id),
  edit: el => { const r = S.records.find(x => x.id === el.dataset.id); if (!r) return; if (webNew && webReload(webNew, { edit: r.id })) return; formModal(r); },
  save: () => saveForm(),
  refresh: () => refreshAll('새로 불러왔습니다.'),
  range: el => { const d = el.dataset.d; if (d === 'all') { S.f.from = ''; S.f.to = ''; } else { S.f.to = today(); S.f.from = addDays(today(), -(+d ? +d - 1 : 0)); } S.page = 1; $('#f-from').value = S.f.from; $('#f-to').value = S.f.to; renderListBody(); renderShell(); },
  page: el => { S.page += +el.dataset.d; renderListBody(); const l = $('.list-h'); if (l) l.scrollIntoView({ block: 'start' }); },
  compare: () => { if (S.cmp.length === 2) compareModal(S.cmp[0], S.cmp[1]); },
  'cmp-clear': () => { S.cmp = []; renderListBody(); },
  'compare-latest': el => { const rs = S.records.filter(r => r.mold === el.dataset.mold).sort(byNewest); if (rs.length >= 2) compareModal(rs[1].id, rs[0].id); },
  'same-mold': el => goList({ q: el.dataset.mold }),
  'go-machine': el => goList({ machine: el.dataset.no }),
  'go-engineer': el => goList({ engineer: el.dataset.n }),
  copy: async el => { const r = S.records.find(x => x.id === el.dataset.id); if (!r) return; toast(await copyText(shareText(r)) ? '조건을 복사했습니다. 카카오톡 대화창에 붙여넣기 하세요.' : '복사하지 못했습니다.', 'ok'); },
  history: el => historyModal(el.dataset.id),
  'mes-more': el => { $('#mes-tbl').classList.add('all'); el.remove(); },
  jump: el => { const t = $('#pg-' + el.dataset.g); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  'add-stage': el => { const k = el.dataset.p, p = baseP(k); F.shown[k] = Math.min(p.stages.length, shownOf(p, k) + (p.key === 'hrT' ? 5 : 1)); const old = document.getElementById('pm-' + k); old.outerHTML = paramBlock(p, vsplit(k)[1]); },
  // 다색 호기: 스크류 1·2·3 / 1차·2차 금형 / 공통 묶음 바꾸기 (입력한 값은 F.v 에 남아 있다)
  'unit-tab': el => { F.tab = el.dataset.t; renderParams(); const g = $('#gnav'); if (g && g.scrollIntoView) g.scrollIntoView({ block: 'nearest' }); },
  'prefill-clear': () => { clearPrefill(); renderParams(); },
  // 설비 화면 사진: PC 는 바로 파일 고르기, 휴대폰은 [사진 촬영]·[사진 첨부] 고르기
  shot: () => { if (!F || F.shotBusy) return; if (isPhone()) { const m = $('#shot-menu'); m.hidden = !m.hidden; } else $('#shot-in-file').click(); },
  'shot-cam': () => { $('#shot-menu').hidden = true; $('#shot-in-cam').click(); },
  'shot-file': () => { $('#shot-menu').hidden = true; $('#shot-in-file').click(); },
  'shot-del': el => { if (!F) return; F.shots = F.shots.filter(x => x !== el.dataset.id); F.dirty = true; renderShots(); },
  'shot-view': el => { viewShot(el.dataset.id); },
  'ocr-undo': () => { if (!F || !F.ocr) return; ocrUndo(); F.ocr = null; renderParams(); },
  'ocr-move': () => { if (!F || !F.ocr) return; const to = F.ocr.f === 'a' ? 'b' : 'a'; ocrUndo(); ocrApply(to); renderParams(); },
  'oc-save': async () => {
    const key = $('#oc-key').value.trim(), body = { on: $('#oc-on').checked, dayMax: $('#oc-max').value, model: $('#oc-model').value.trim() }; if (key) body.key = key;
    try { S.ocrCfg = await api('PUT', '/api/admin/ocr', body); S.boot.ocr = !!(S.ocrCfg.on && S.ocrCfg.hasKey); render(); toast(S.boot.ocr ? '사진 인식을 켰습니다.' : (S.ocrCfg.hasKey ? '저장했습니다 (꺼짐).' : '저장했습니다. API 키를 넣으면 켜집니다.'), 'ok'); } catch (e) { toast(e.message, 'err'); }
  },
  'oc-test': async el => {
    if ($('#oc-key').value.trim()) { toast('새 키를 넣었으면 먼저 [저장]을 눌러 주세요.', 'err'); return; }
    el.disabled = true; try { S.ocrCfg = await api('POST', '/api/admin/ocr/test', {}, 60000); toast('키가 정상입니다. Claude 서버에 연결됩니다.', 'ok'); } catch (e) { toast(e.message, 'err'); } el.disabled = false;
  },
  'oc-clear': async () => { if (!confirm('저장된 API 키를 지울까요? 사진 인식이 꺼집니다.')) return; try { S.ocrCfg = await api('PUT', '/api/admin/ocr', { clearKey: true }); S.boot.ocr = false; render(); toast('API 키를 지웠습니다.', 'ok'); } catch (e) { toast(e.message, 'err'); } },
  'mat-bom': () => { if (!normMold($('#f-mold').value)) { toast('금형번호를 먼저 입력해 주세요.', 'err'); return; } F.dirty = true; fillMaterial(true); },
  share: () => {
    const url = location.href.split('#')[0]; const local = /^(localhost|127\.)/.test(location.hostname);
    openModal(mHead(L('관리판 주소 공유', 'Chia sẻ'), '같은 사내 네트워크(공장 와이파이·유선)에 연결된 PC·휴대폰에서 열 수 있습니다') + '<div class="m-b"><div class="share-url"><b>' + esc(url) + '</b><button class="btn pri" data-act="copy-url" data-u="' + esc(url) + '">' + ic('copy') + '주소 복사</button></div>' +
      (local ? '<p class="mes-note warn">지금은 서버 PC 자체 주소(localhost)로 보고 있습니다. 다른 PC·휴대폰에서는 서버 프로그램 창에 표시된 <b>http://192.168.x.x:포트/</b> 형태의 주소를 사용해 주세요.</p>' : '<p class="mes-note">현장 공용 PC는 이 주소를 즐겨찾기(또는 바탕화면 바로가기)로 등록해 두면 편합니다.</p>') + '</div><div class="m-f"><span class="sp"></span><button class="btn" data-act="close">닫기</button></div>');
  },
  'copy-url': async el => toast(await copyText(el.dataset.u) ? '주소를 복사했습니다.' : '복사하지 못했습니다.', 'ok'),
  'mc-filter': el => { S.mcFilter = el.dataset.k; render(); },
  tab: el => { setListTab(el.dataset.k); render(); },
  'nav-sub': el => {
    const k = el.dataset.k;
    if (k === 'run' || k === 'stop' || k === 'miss' || k === 'alarm' || k === 'gap' || k === 'ct') { S.mcFilter = k; closeModal(true); if (S.view === 'machines') render(); else go('machines'); window.scrollTo(0, 0); return; }
    S.f = { q: '', from: '', to: '', machine: '', engineer: '', status: '', param: '', eff: '', sort: S.f.sort }; setListTab(k); closeModal(true);
    if (S.view === 'list') render(); else go('list'); window.scrollTo(0, 0);
  },
  'multi-only': () => { S.multiOnly = !S.multiOnly; render(); },
  'std-open': el => { S.openStd = S.openStd === el.dataset.mold ? null : el.dataset.mold; render(); },
  'admin-tab': el => { S.adminTab = el.dataset.t; render(); },
  'set-tab': el => { S.setTab = el.dataset.t; S.scrDraft = null; if (S.setTab === 'alarm') S.alertCfg = null; if (S.setTab === 'server') S.srv = null; if (S.setTab === 'ocr') S.ocrCfg = null; render(); },
  'menu-mv': el => {
    scrRead(); const d = S.scrDraft, i = d.order.indexOf(el.dataset.k), j = i + (+el.dataset.d); if (i < 0 || j < 0 || j >= d.order.length) return;
    const x = d.order[i]; d.order[i] = d.order[j]; d.order[j] = x; render();
  },
  'scr-save': async () => {
    scrRead(); const d = S.scrDraft;
    if (!d.plant) { toast('공장 이름을 입력해 주세요.', 'err'); return; }
    if (d.hide.indexOf(d.home) >= 0) { toast('처음 열리는 화면으로 정한 메뉴는 숨길 수 없습니다.', 'err'); return; }
    try {
      const r = await api('PUT', '/api/admin/config', { plantName: d.plant, settings: { defaultLang: d.lang, homeView: d.home, menuOrder: d.order, menuHide: d.hide, boardTheme: d.board } });
      S.boot.settings = r.settings; S.boot.plantName = r.plantName; S.scrDraft = null; applyLang(); render(); toast('화면 설정을 저장했습니다. 다른 PC·휴대폰에는 5초 안에 적용됩니다.', 'ok');
    } catch (e) { toast(e.message, 'err'); }
  },
  'lang-reset': () => { ls.set('lang2', null); scrRead(); applyLang(); render(); toast('이 기기는 이제 기본 표시 언어를 따릅니다.', 'ok'); },
  'mg-default': () => { $$('#mg-list input[data-mg]').forEach(c => { c.checked = MGMT_DEFAULT.indexOf(c.dataset.mg) >= 0; }); },
  'rules-save': async () => {
    try {
      const d = await api('PUT', '/api/admin/config', { settings: { dayStart: $('#sh-day').value, nightStart: $('#sh-night').value, badRateLimit: $('#set-limit').value, minNormal: $('#set-min').value, mesDays: $('#set-days').value, ctBasis: $('#ct-basis').value, ctDiff: $('#ct-diff').value, pqPct: $('#pq-pct').value,
        mgmtCodes: $$('#mg-list input[data-mg]').filter(c => c.checked).map(c => c.dataset.mg) } });
      S.boot.settings = d.settings; render(); toast('근무 시간과 기준을 저장했습니다. 숫자는 30초 안에 새 기준으로 바뀝니다.', 'ok');
    } catch (e) { toast(e.message, 'err'); }
  },
  'srv-refresh': () => { S.srv = null; render(); },
  'photo': el => openModal(mHead(esc(el.dataset.t || '제품 사진'), 'MES 품목관리에 등록된 사진') + '<div class="m-b ph-big"><img alt="제품 사진" ' + photoAttr(el.dataset.c, el.dataset.v) + '></div>'),
  'eq-edit': el => { if (S.isAdmin) equipModal(el.dataset.no); },
  'eq-save': async el => {
    const v = id => $('#' + id).value.trim(), dia = v('eq-dia').split('/').map(s => s.trim()), stroke = v('eq-stroke').split('/').map(s => s.trim());
    const screws = []; for (let i = 0; i < Math.max(dia.length, stroke.length); i++) if (dia[i] || stroke[i]) screws.push({ dia: dia[i] || '', stroke: stroke[i] || '' });
    try {
      S.boot.equip = await api('PUT', '/api/admin/equip/' + el.dataset.no, { ton: v('eq-ton'), note: v('eq-note'), maker: v('eq-maker'), model: v('eq-model'), drive: v('eq-drive'), clamp: v('eq-clamp'), robot: v('eq-robot'), bought: v('eq-bought'), screws });
      closeModal(true); render(); toast(el.dataset.no + '호기 설비정보를 저장했습니다.', 'ok');
    } catch (e) { toast(e.message, 'err'); }
  },
  'al-save': async () => {
    try {
      const d = await api('PUT', '/api/admin/config', { settings: { alertOn: $('#al-on').checked, alertRate: $('#al-rate').value, alertMult: $('#al-mult').value, alertDiff: $('#al-diff').value, alertMinProd: $('#al-min').value, cmpDays: $('#cmp-days').value, cmpDiff: $('#cmp-diff').value, effDiff: $('#eff-diff').value } });
      S.boot.settings = d.settings; render(); toast('기준을 저장했습니다. 몇 초 안에 새 기준으로 다시 판정합니다.', 'ok');
    } catch (e) { toast(e.message, 'err'); }
  },
  'nt-gen': () => { const a = new Uint8Array(20); crypto.getRandomValues(a); const cs = 'abcdefghijkmnpqrstuvwxyz23456789'; $('#nt-topic').value = 'sw4-' + Array.from(a).map(x => cs[x % cs.length]).join(''); },
  'nt-save': async () => {
    try { S.alertCfg = await api('PUT', '/api/admin/alert', { on: $('#nt-on').checked, topic: $('#nt-topic').value.trim(), server: $('#nt-server').value.trim(), sumOn: $('#nt-sum').checked, sumDay: $('#nt-sum-day').value, sumNight: $('#nt-sum-night').value, effOn: $('#nt-eff').checked }); render(); toast(S.alertCfg.on ? '폰 알림 설정을 저장했습니다 (켜짐).' : '폰 알림 설정을 저장했습니다 (꺼짐).', 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  },
  'sum-view': el => summaryModal(el.dataset.w === 'cur' ? 'cur' : 'last'),
  'sum-send': async el => {
    if (!confirm('이 요약을 지금 폰으로 보낼까요?')) return;
    try { await api('POST', '/api/admin/summary/send', { which: el.dataset.w }); toast('요약을 보냈습니다. 폰을 확인해 주세요.', 'ok'); } catch (e) { toast(e.message, 'err'); }
  },
  'nt-test': async () => {
    if ($('#nt-topic').value.trim() !== (S.alertCfg.topic || '')) { toast('알림 주소를 바꿨으면 먼저 [저장]을 눌러 주세요.', 'err'); return; }
    try { S.alertCfg = await api('POST', '/api/admin/alert/test', {}); toast('시험 알림을 보냈습니다. 폰을 확인해 주세요.', 'ok'); } catch (e) { toast(e.message, 'err'); }
  },
  'stat-days': el => { S.statDays = +el.dataset.d; render(); },
  'cov-days': el => { S.covDays = +el.dataset.d; render(); },
  logout: async () => { try { await api('POST', '/api/admin/logout', {}); } catch (e) { } S.token = ''; S.isAdmin = false; ls.set('adminToken', null); render(); toast('관리자 조회를 종료했습니다.'); },
  'set-status': async el => { try { await api('POST', '/api/records/' + el.dataset.id + '/status', { status: el.dataset.s, note: $('#st-note').value }); await loadRecords(); render(); detailModal(el.dataset.id); toast('상태를 [' + el.dataset.s + '](으)로 확정했습니다.', 'ok'); } catch (e) { toast(e.message, 'err'); } },
  delete: async el => { if (!confirm('이 기록을 삭제할까요? 삭제한 기록은 목록에서 사라집니다.')) return; try { await api('DELETE', '/api/records/' + el.dataset.id); closeModal(true); await loadRecords(); render(); toast('삭제했습니다.'); } catch (e) { toast(e.message, 'err'); } },
  'eng-add': () => { const v = $('#eng-new').value.trim(); if (!v) return; const l = readEngList(); if (l.some(e => e.name === v)) { toast('이미 있는 이름입니다.', 'err'); return; } l.push({ name: v, active: true }); saveEngineers(l).catch(e => toast(e.message, 'err')); },
  'eng-del': el => { const l = readEngList(); const nm = l[+el.dataset.i] && l[+el.dataset.i].name; if (!confirm('[' + nm + '] 을(를) 명단에서 뺄까요? 등록된 기록은 그대로 남습니다.')) return; l.splice(+el.dataset.i, 1); saveEngineers(l).catch(e => toast(e.message, 'err')); },
  'eng-save': () => saveEngineers(readEngList()).catch(e => toast(e.message, 'err')),
  'set-save': async () => { try { const d = await api('PUT', '/api/admin/config', { settings: { badRateLimit: $('#set-limit').value, minNormal: $('#set-min').value, mesDays: $('#set-days').value } }); S.boot.settings = d.settings; render(); toast('기준을 저장했습니다. (MES 조회 기간은 30초 안에 반영됩니다)', 'ok'); } catch (e) { toast(e.message, 'err'); } },
  'pw-save': async () => { const a = $('#pw-new').value, b = $('#pw-new2').value; if (a !== b) { toast('두 칸의 비밀번호가 다릅니다.', 'err'); return; } try { const d = await api('POST', '/api/admin/password', { password: a }); S.boot.adminPwLen = a.length; S.token = d.token; ls.set('adminToken', d.token); $('#pw-new').value = ''; $('#pw-new2').value = ''; toast('비밀번호를 바꿨습니다.', 'ok'); } catch (e) { toast(e.message, 'err'); } },
  'export-csv': () => exportCsv(),
  'export-json': async () => { try { const d = await api('GET', '/api/admin/backup'); download('records_' + today().replace(/-/g, '') + '.json', JSON.stringify(d), 'application/json'); } catch (e) { toast(e.message, 'err'); } }
};

document.addEventListener('click', ev => {
  const sm = document.getElementById('shot-menu'); if (sm && !sm.hidden && !(ev.target.closest && ev.target.closest('.shot-w'))) sm.hidden = true;
  const el = ev.target.closest('[data-act]'); if (!el) return;
  if (el.dataset.act === 'backdrop' && ev.target !== el) return;
  if (el.tagName === 'BUTTON' && el.type !== 'submit') ev.preventDefault();
  const fn = ACT[el.dataset.act]; if (fn) fn(el, ev);
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && $('#modal-root').firstChild) closeModal(); });
// 사출조건 칸 이동 (2026-11-18 사용자 요청): Enter·→ = 오른쪽 칸(줄 끝이면 다음 항목의 첫 칸), ← = 왼쪽 칸, ↑·↓ = 변경 전 ↔ 변경 후 (더 가면 위·아래 항목).
// ←·→ 는 글자 안에서 커서를 옮기는 중이면 그대로 두고, 커서가 맨 끝(맨 앞)에 있거나 전체가 선택돼 있을 때만 칸을 옮긴다.
document.addEventListener('keydown', ev => {
  const t = ev.target; if (!F || !t || !t.classList || !t.classList.contains('pv') || ev.altKey || ev.ctrlKey || ev.metaKey || ev.isComposing) return;
  const k = ev.key; if (k !== 'Enter' && k !== 'ArrowRight' && k !== 'ArrowLeft' && k !== 'ArrowUp' && k !== 'ArrowDown') return;
  const all = $$('#params input.pv'), row = all.filter(x => x.dataset.f === t.dataset.f), i = row.indexOf(t);
  const len = t.value.length, s0 = t.selectionStart, s1 = t.selectionEnd, whole = s0 === 0 && s1 === len;
  let to = null;
  if (k === 'Enter') {
    ev.preventDefault();
    if (ev.shiftKey) to = row[i - 1] || null;
    else if (row[i + 1]) to = row[i + 1];
    else { const nt = nextUnitTab(); if (nt) { F.tab = nt; renderParams(); to = $$('#params input.pv').find(x => x.dataset.f === t.dataset.f) || null; } else to = $('#f-reason'); }   // 다색: 묶음의 마지막 칸이면 다음 묶음(스크류 2 …)의 첫 칸으로
  }
  else if (k === 'ArrowRight') { if (!(whole || (s0 === len && s1 === len))) return; to = row[i + 1]; }
  else if (k === 'ArrowLeft') { if (!(whole || (s0 === 0 && s1 === 0))) return; to = row[i - 1]; }
  else {
    const same = f => all.find(x => x.dataset.p === t.dataset.p && x.dataset.s === t.dataset.s && x.dataset.f === f);
    const keys = []; all.forEach(x => { if (keys.indexOf(x.dataset.p) < 0) keys.push(x.dataset.p); });
    // 화면에 나온 칸을 단계 순서(1차 → …)로 세운 줄. 호기에 따라 안 쓰는 단계가 빠지므로(계량위치 4차(석백) 등) 단계 이름이 아니라 몇 번째 칸인지로 맞춘다
    const cells = (pk, f) => { const st = baseP(pk).stages; return all.filter(x => x.dataset.p === pk && x.dataset.f === f).sort((a, b) => st.indexOf(a.dataset.s) - st.indexOf(b.dataset.s)); };
    const pi = keys.indexOf(t.dataset.p), si = cells(t.dataset.p, t.dataset.f).indexOf(t);
    // 위·아래 항목에서 같은 순번(없으면 마지막) 칸
    const other = (d, f) => { for (let j = pi + d; j >= 0 && j < keys.length; j += d) { const c = cells(keys[j], f); if (c.length) return c[Math.min(Math.max(si, 0), c.length - 1)]; } return null; };
    if (k === 'ArrowDown') to = t.dataset.f === 'b' ? same('a') : other(1, 'b');
    else to = t.dataset.f === 'a' ? same('b') : other(-1, 'a');
  }
  if (!to) return;
  ev.preventDefault(); to.focus(); if (to.select) to.select();
});
let qTimer = null;
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'f-q') { clearTimeout(qTimer); qTimer = setTimeout(() => { S.f.q = t.value; S.page = 1; renderListBody(); }, 180); return; }
  if (t.dataset && t.dataset.p && F) { const pv = F.v[t.dataset.p]; const c = pv.st[t.dataset.s] || (pv.st[t.dataset.s] = { b: '', a: '' }); c[t.dataset.f] = t.value; if (t.dataset.f === 'b') { c.pre = false; t.classList.remove('pre'); } if (c.ocr === t.dataset.f) { c.ocr = ''; c.unsure = false; t.classList.remove('ocr', 'unsure'); if (F.ocr) (F.ocr.skip || (F.ocr.skip = {}))[t.dataset.p + '|' + t.dataset.s] = 1; } /* 사진 값을 사람이 고친 칸은 그 뒤로 사진 값으로 다시 덮지 않는다 */ F.touched = true; F.dirty = true; updateValCnt(); return; }
  if (F && t.closest && t.closest('#rec-form')) { F.dirty = true; if (t.id !== 'f-mc') F.typed = true; if (t.id === 'f-product' || t.id === 'f-material' || t.id === 'f-worker') { t.dataset.auto = ''; if (t.id === 'f-worker' && $('#wk-hint')) $('#wk-hint').textContent = ''; } if (t.id === 'f-mold') { F.autoMold = false; updateMoldHint(); } }
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'shot-in-cam' || t.id === 'shot-in-file') { const file = t.files && t.files[0]; t.value = ''; if (file) onShotFile(file); return; }
  if (t.id === 'lang-sel') { S.lang2 = t.value; ls.set('lang2', S.lang2 || 'ko'); scrRead(); render(); return; }   // 'ko' = 이 기기에서 한국어를 직접 고름 (서버의 기본 표시 언어보다 우선)
  const map = { 'f-from': 'from', 'f-to': 'to', 'f-machine': 'machine', 'f-engineer': 'engineer', 'f-status': 'status', 'f-param': 'param', 'f-eff': 'eff', 'f-sort': 'sort' };
  if (map[t.id] && !t.closest('#rec-form')) { S.f[map[t.id]] = t.value; S.page = 1; renderListBody(); renderShell(); return; }
  if (t.dataset && t.dataset.cmp) { if (t.checked) { S.cmp.push(t.dataset.cmp); if (S.cmp.length > 2) S.cmp.shift(); } else S.cmp = S.cmp.filter(x => x !== t.dataset.cmp); renderListBody(); return; }
  if (!F) return;
  if (t.dataset && t.dataset.unit) { const b = vsplit(t.dataset.unit)[0]; Object.keys(F.v).forEach(k => { if (vsplit(k)[0] === b) F.v[k].unit = t.value; }); F.dirty = true; return; }   // 단위는 같은 호기의 스크류·금형 묶음이 함께 쓴다
  if (t.id === 'f-mc') { F.dirty = true; onMachineChange(); }
  else if (t.id === 'f-mold') { onMoldChange(); }
  else if (t.id === 'f-dt') { if (F.autoShift) $('#f-shift').value = autoShift(t.value); fillWorker(); }   // 기록시간이 바뀌면 그 시각의 작업자로
  else if (t.id === 'f-shift') { F.autoShift = false; }
  else if (t.id === 'f-eng') { const n = $('#f-eng-new'); n.hidden = t.value !== '__new'; if (!n.hidden) n.focus(); }
});
// 관리자 비밀번호: 맞는 글자 수만큼 입력되면 [들어가기]를 누르지 않아도 바로 확인한다 (2026-11-18 사용자 요청).
// 서버는 비밀번호의 "글자 수"만 알려 준다. 글자 수가 아직 기록되지 않은 예전 비밀번호는 입력을 멈춘 뒤 한 번만 자동 확인 (틀린 횟수가 쌓여 잠기지 않게).
let pwTried = '', pwBusy = false, pwTimer = null, pwBlind = false;
function autoLogin(inp) {
  const v = inp.value, len = +S.boot.adminPwLen || 0;
  clearTimeout(pwTimer);
  if (pwBusy || v === pwTried) return;
  const go = () => { if (!document.body.contains(inp) || inp.value !== v || pwBusy) return; const f = inp.form; if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); };
  if (len) { if (v.length === len) go(); }
  else if (v.length >= 4 && !pwBlind) pwTimer = setTimeout(() => { pwBlind = true; go(); }, 700);
}
document.addEventListener('input', ev => { const t = ev.target; if (t && t.id === 'pw' && t.form && t.form.id === 'login-form') autoLogin(t); });
document.addEventListener('submit', async ev => {
  ev.preventDefault(); const id = ev.target.id;
  try {
    if (id === 'login-form') {
      if (pwBusy) return; const inp = $('#pw'), btn = $('#login-form button'), pv = inp.value; pwTried = pv; pwBusy = true;
      inp.readOnly = true; btn.disabled = true; btn.textContent = '확인 중…';   // 확인에 1~2초 걸린다 → 그동안 더 입력되지 않게
      try { const d = await api('POST', '/api/admin/login', { password: pv }); S.boot.adminPwLen = pv.length; S.token = d.token; S.isAdmin = true; ls.set('adminToken', d.token); render(); }
      catch (e) { inp.readOnly = false; btn.disabled = false; btn.textContent = '들어가기'; if (document.body.contains(inp)) { inp.focus(); inp.select(); } throw e; }   // 틀리면 바로 다시 칠 수 있게 전체 선택
      finally { pwBusy = false; }
    }
    else if (id === 'setup-form') { if ($('#pw1').value !== $('#pw2').value) { toast('두 칸의 비밀번호가 다릅니다.', 'err'); return; } const d = await api('POST', '/api/admin/setup', { password: $('#pw1').value }); S.token = d.token; S.isAdmin = true; S.boot.hasAdminPassword = true; ls.set('adminToken', d.token); render(); toast('관리자 비밀번호를 정했습니다.', 'ok'); }
    else if (id === 'rec-form') saveForm();
  } catch (e) { toast(e.message, 'err'); }
});
window.addEventListener('hashchange', () => { const v = location.hash.replace(/^#\/?/, ''); S.view = VIEWS.some(x => x.key === v) ? v : homeView(); S.scrDraft = null; closeModal(true); render(); window.scrollTo(0, 0); });

// 5초마다 변경 여부만 확인 → 바뀐 것만 다시 받는다 (다른 PC·휴대폰에서 등록하면 자동 반영)
let polling = false;
async function poll() {
  if (polling) return; polling = true;
  try {
    if (!booted || S.cached) { await netLoad(); polling = false; return; }   // 서버에 못 붙은 채로 열렸으면(빈 화면이거나 보관 자료), 연결되는 대로 전부 새로 받는다
    const d = await api('GET', '/api/rev', undefined, 8000); let changed = false; S.now = d.now;
    S.offAt = d.now; ls.set('off.at', d.now); checkWeb(d.web);
    if (d.rev !== S.rev) {
      const old = new Set(S.records.map(r => r.id)), oldUpd = new Map(S.records.map(r => [r.id, r.updatedAt]));
      await Promise.all([loadBoot(), loadRecords()]); changed = true;
      // 다른 사람이 방금 등록·수정한 기록을 알림 + 목록에서 잠깐 강조
      const added = S.records.filter(r => !old.has(r.id)), edited = S.records.filter(r => old.has(r.id) && oldUpd.get(r.id) !== r.updatedAt);
      if (added.length || edited.length) {
        S.fresh = new Set(added.concat(edited).map(r => r.id)); clearTimeout(S.freshT); S.freshT = setTimeout(() => { S.fresh = null; $$('.rec.fresh').forEach(e => e.classList.remove('fresh')); }, 12000);
        added.slice(0, 2).forEach(r => toast('새 기록 · ' + r.machine + '호기 ' + r.mold + ' · ' + r.engineer, 'ok'));
        if (added.length > 2) toast('새 기록 ' + (added.length - 2) + '건 더 등록됨', 'ok');
        if (!added.length && edited.length) toast('기록 수정됨 · ' + edited[0].machine + '호기 ' + edited[0].mold, 'ok');
      }
    }
    if (d.mes !== S.mesStamp) {
      const oldAl = new Set(M.alerts.map(a => a.key)); await loadMes(); changed = true; setTimeout(warmPhotos, 3000);
      // 새로 잡힌 불량 알림은 어느 화면을 보고 있든 잠깐 띄워 준다
      const na = M.alerts.filter(a => !oldAl.has(a.key));
      na.slice(0, 2).forEach(a => toast('불량 알림 · ' + a.no + '호기 ' + a.mold + ' 실불량 ' + fmtPct(a.rate) + (a.spike && a.base != null ? ' (평소 ' + fmtPct(a.base) + ')' : ''), 'err'));
      if (na.length > 2) toast('불량 알림 ' + (na.length - 2) + '건 더', 'err'); const c = $('.chip.mes'); if (c) { c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); } }
    if (d.eff !== S.effStamp) {
      // 조건변경 효과 판정이 바뀜 (기록 또는 MES 실적 변경) → 새로 "악화"가 된 기록은 띄워 준다
      const first = !S.effStamp, oldW = new Set(Object.keys(S.effects).filter(id => S.effects[id].v === 'worse')); await loadEffects(); changed = true;
      if (!first) Object.keys(S.effects).filter(id => S.effects[id].v === 'worse' && !oldW.has(id)).slice(0, 2).forEach(id => { const r = S.records.find(x => x.id === id); if (r) toast('조건변경 후 악화 · ' + r.machine + '호기 ' + r.mold, 'err'); });
    }
    if (changed) softRender();
    const a = $('#mes-age'); if (a) a.textContent = mesAge();
  } catch (e) { }
  polling = false;
}
let booted = false;   // 화면을 한 번이라도 그렸는지 (서버 자료든 보관 자료든)
const hashView = () => location.hash.replace(/^#\/?/, '');
// 서버에서 전부 새로 받아 화면을 그린다. 보관 자료로 먼저 그려 둔 상태(S.cached)에서는 가벼운 확인부터 해서, 서버에 닿지 않는 망에서 큰 요청을 계속 보내지 않는다
async function netLoad() {
  const ms = S.cached ? 10000 : undefined;
  if (S.cached) await api('GET', '/api/rev', undefined, 8000);
  await Promise.all([loadBoot(ms), loadRecords(ms), loadMes(ms), loadEffects(ms)]);
  S.cached = false; S.now = S.boot.now; S.offAt = S.boot.now; ls.set('off.at', S.offAt); offBanner();
  if (!booted) { if (!VIEWS.some(x => x.key === hashView())) S.view = homeView(); booted = true; render(); }   // 주소에 화면 이름이 없으면 [서버 설정]에서 정한 첫 화면
  else softRender();
  renewShell(); checkWeb(S.boot.web); setTimeout(warmPhotos, 3000);
}
// 제품 사진 주소. 휴대폰 데이터로 여는 화면(window.REMOTE)은 사내 서버에 닿지 않으므로 remote.js 가 인터넷 DB에서 받아 채운다 (2026-11-30)
function photoAttr(c, v) { return window.REMOTE && window.REMOTE.photoAttr ? window.REMOTE.photoAttr(c, v) : 'src="/api/img?c=' + encodeURIComponent(c) + '&v=' + encodeURIComponent(v) + '"'; }
// 현황판의 제품 사진을 미리 받아 둔다 (브라우저가 30일 보관) → 서버에 닿지 않을 때도 사진이 보인다. 3장씩 차례로, 이미 받은 주소는 건너뛴다
const warmed = new Set(); let warming = false;
function warmPhotos() {
  if (warming || S.cached || !S.online || window.REMOTE) return;   // 휴대폰 데이터 화면은 remote.js 가 보이는 사진만 받아 보관한다
  const q = Object.keys(M.board || {}).map(k => M.board[k]).filter(b => b && b.img)
    .map(b => '/api/img?c=' + encodeURIComponent(b.img) + '&v=' + encodeURIComponent(b.iv)).filter(u => !warmed.has(u));
  if (!q.length) return; warming = true;
  let i = 0;
  const next = () => { if (i >= q.length) { warming = false; return; } const u = q[i++]; warmed.add(u); const im = new Image(); im.onload = im.onerror = next; im.src = u; };
  next(); next(); next();
}
// 화면 파일(HTML·JS·CSS)은 서버에 닿지 않아도 열리도록 브라우저에 오래 보관된다 → 서버에 닿을 때마다 보관분을 새로 받아 둔다 (한 번 열 때 한 번)
let shellDone = false;
function renewShell() { if (shellDone) return; shellDone = true; try { fetch('/', { cache: 'reload' }).catch(() => { }); } catch (e) { } }
// 보관된 화면 파일이 서버의 것과 다르면(화면이 고쳐짐) 한 번 새로 받는다. 입력 중일 때는 건드리지 않고 다음 확인 때 한다
const WEBVER = (document.querySelector('meta[name="webver"]') || {}).content || '';
let webNew = '', webGoing = false;   // webNew = 서버가 알려 준 새 화면 판 (지금 화면과 다를 때만)
function checkWeb(v) {
  if (!v || !WEBVER || v === WEBVER) { webNew = ''; return; }
  webNew = v;
  const ae = document.activeElement, open = $('#modal-root').children.length;
  // 새 기록 양식을 열어만 놓고 아직 아무것도 적지 않았으면 → 새 화면을 받은 뒤 양식을 다시 열어 준다
  // (2026-11-25: 휴대폰에서 예전 화면이 열리자마자 [등록]을 누르면, 저장할 때까지 예전 화면으로 입력하게 되던 문제)
  const fresh = open && F && F.mode === 'new' && !F.touched && !F.typed && $('#rec-form');
  // (F 는 등록 양식을 취소로 닫아도 남아 있으므로 열려 있는지는 modal-root 로 안다) 입력 중일 때는 건드리지 않고 다음 확인 때 한다
  if (!fresh && (open || (ae && /INPUT|SELECT|TEXTAREA/.test(ae.tagName)))) return;
  webReload(v, fresh ? { machine: $('#f-mc') ? $('#f-mc').value : '' } : null);
}
// 새 화면 받기. reopen = 받은 뒤 다시 열 양식 ({ machine } 새 기록 / { edit: 기록 id }). 다시 받기 시작했으면 true
function webReload(v, reopen) {
  if (webGoing) return true;
  let done = ''; try { done = sessionStorage.getItem('webReload') || ''; } catch (e) { return false; }
  // 같은 판으로는 3번까지만 (받았는데도 계속 다르면 되풀이하지 않는다)
  const m = /^(.*)\|(\d+)$/.exec(done), n = m ? (m[1] === v ? +m[2] : 0) : (done === v ? 1 : 0); if (n >= 3) return false;
  try { sessionStorage.setItem('webReload', v + '|' + (n + 1)); if (reopen) sessionStorage.setItem('reopen', JSON.stringify(reopen)); } catch (e) { return false; }
  webGoing = true;
  // 브라우저에 보관된 첫 화면(index)을 먼저 새것으로 바꿔 놓고 다시 연다 → 다시 열 때 보관분을 그대로 쓰는 브라우저에서도 새 화면이 나온다
  const go = () => location.reload();
  try { fetch(location.pathname + location.search, { cache: 'reload' }).then(go, go); } catch (e) { go(); }
  return true;
}
// 새 화면을 받느라 닫힌 양식을 다시 연다
function reopenForm() {
  if (webGoing) return; let o = null;
  try { const s = sessionStorage.getItem('reopen'); if (!s) return; sessionStorage.removeItem('reopen'); o = JSON.parse(s); } catch (e) { return; }
  if (!o || $('#modal-root').children.length) return;
  if (o.edit) { const r = S.records.find(x => x.id === o.edit); if (r) formModal(r); }
  else formModal(null, o.machine ? { machine: o.machine } : null);
}
(async function init() {
  const v = hashView(); if (VIEWS.some(x => x.key === v)) S.view = v;
  // 이 기기에 보관해 둔 마지막 자료가 있으면 그것부터 그리고, 서버에 닿으면 최신 자료로 바꾼다 (닿지 않으면 보관 자료 + 위쪽 안내 띠)
  try { if (loadCached()) { if (!VIEWS.some(x => x.key === v)) S.view = homeView(); booted = true; render(); } } catch (e) { booted = false; S.cached = false; }
  try { await netLoad(); reopenForm(); }
  catch (e) { if (!booted) $('#main').innerHTML = '<div class="empty"><b>서버에 연결할 수 없습니다.</b><p>연결되면 자동으로 다시 엽니다.</p></div>'; }
  setInterval(poll, 5000);
  setInterval(() => { if ((!S.online || !booted) && !document.hidden) poll(); }, 2000);   // 연결이 끊긴 동안에는 더 자주 다시 시도
  setInterval(() => { if (!S.online) offBanner(); }, 30000);   // 끊긴 동안 "몇 분 전 자료" 표시를 갱신
  // 화면이 다시 보이거나(PC 잠금 해제·탭 전환) 네트워크가 돌아오면 5초를 기다리지 않고 바로 확인
  const wake = () => { if (!document.hidden) poll(); };
  document.addEventListener('visibilitychange', wake);
  ['online', 'focus', 'pageshow'].forEach(ev => window.addEventListener(ev, wake));
})();

// ───────── 어제 요약 (일일 브리핑: analysis\daily_brief.ps1 이 web\brief\ 에 만들어 둔 장을 보여 준다) ─────────
function briefLoad() {
  S.brief.at = Date.now();
  fetch('/brief/index.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : { days: [] }).catch(() => ({ days: [] })).then(j => {
    S.brief.days = (j && j.days) || [];
    if (!S.brief.days.some(d => d.date === S.brief.date)) {
      const y = new Date(); y.setDate(y.getDate() - 1); const yd = ymd(y);
      S.brief.date = S.brief.days.some(d => d.date === yd) ? yd : (S.brief.days[0] ? S.brief.days[0].date : '');
    }
    if (S.view === 'brief') render();
  });
}
function viewBrief() {
  if (!S.brief) S.brief = { days: null, date: '', at: 0 };
  const b = S.brief;
  if (Date.now() - b.at > 60000) briefLoad();
  const head = pageHead(L('어제 요약', 'Tóm tắt hôm qua'), L('전일 생산 · 불량 · C/T · 비가동 요약 (매일 08:10 · 18:40 자동 작성)'));
  if (!b.days) return head + '<div class="brief-empty">' + L('불러오는 중…') + '</div>';
  const cur = b.days.find(d => d.date === b.date);
  if (!cur) return head + '<div class="brief-empty">' + L('아직 만들어진 요약이 없습니다.') + '</div>';
  const wd = ['일', '월', '화', '수', '목', '금', '토'];
  let src = '/brief/' + cur.date + '.html?t=' + encodeURIComponent(cur.made);
  // 휴대폰 데이터로 여는 화면 (2026-12-11 사용자 요청): 요약 장을 인터넷 DB 사본에서 받아 온다 (remote.js 의 briefUrl → 받은 장의 주소, 받는 중이면 '', 못 받았으면 null)
  if (window.REMOTE) src = window.REMOTE.briefUrl ? window.REMOTE.briefUrl(cur.date, cur.made, () => { if (S.view === 'brief') render(); }) : null;
  const bar = '<div class="brief-bar">' + b.days.slice(0, 10).map(d =>
    '<button class="brief-day' + (d.date === b.date ? ' on' : '') + '" data-brief="' + d.date + '">' + d.date.slice(5) + ' (' + wd[new Date(d.date + 'T00:00:00').getDay()] + ')</button>').join('') +
    '<span class="brief-made">' + L('작성') + ' ' + esc(cur.made) + '</span>' + (src ? '<a class="btn" href="' + src + '" target="_blank" rel="noopener">' + L('새 창으로 열기') + '</a>' : '') + '</div>';
  if (!src) return head + bar + '<div class="brief-empty">' + (src === null ? L('요약을 받지 못했습니다. 날짜를 다시 눌러 주세요.', 'Chưa tải được bản tóm tắt. Hãy bấm lại ngày.') : L('불러오는 중…')) + '</div>';
  return head + bar + '<iframe class="brief-frame" src="' + src + '" title="일일 브리핑"></iframe>';
}
document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-brief]'); if (!t || !S.brief) return; S.brief.date = t.getAttribute('data-brief'); render(); });
