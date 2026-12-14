// 4공장 사출조건 항목 정의
// 항목 이름·순서는 MES '작업조건등록'(Z96, 사출 공정) 용어에 맞춤.
// emc = MES 사출조건 코드(EMC_CODE). MES에 등록된 값이 있으면 '변경 전' 칸에 불러오는 데 사용.
// per = 다색 호기(스크류가 2개 이상인 호기, 1~4호기)에서 따로 적는 단위 (2026-11-21 사용자 요청: 다색은 스크류 3개로 쏘고 금형도 2벌이 올라감)
//   'screw' 스크류마다 / 'mold' 금형(1차·2차)마다 / 없음 = 호기 공통. 다색이 아닌 호기는 지금처럼 한 벌만 적는다.
// rtl = 단계를 오른쪽에서 왼쪽으로 놓는 항목 (2026-11-23 사용자 요청: 실린더가 조작측에서 보면 오른쪽에 있어 사출기 화면처럼 … 3차 · 2차 · 1차 순서, 단계를 추가하면 왼쪽에 붙음)
//   적용: 사출압력·사출속도·사출위치·보압압력·보압시간. 계량(위치·속도·배압)은 같은 날 사용자가 "원래대로 1,2,3,4 순"이라고 해서 뺌
// 실린더온도는 노즐 쪽부터: 연장노즐 → 노즐 → 1 → 2 → 3 … (2026-11-23 사용자 요청으로 연장노즐·노즐 추가. MES 작업조건에는 실린더온도(1)~(6) 코드만 있어 두 칸은 MES 값을 불러오지 못함)
// max1 = 다색이 아닌 호기에서 쓸 수 있는 마지막 단계 수. 사출속도·사출위치는 다색 호기(스크류 2개 이상, 1~4호기)에서만 7차까지
//   (2026-11-25 사용자 요청 "다색사출 1,2,3,4호기는 사출속도에 해당하는 조건을 7차까지". 사출위치를 같이 늘린 것은 속도 절환 위치 칸이 필요하다고 본 판단, 사출압력은 6차 그대로)
// maxM = 다색 호기의 마지막 단계 수 (없으면 stages 끝까지). maxBy = 호기 번호별로 따로 정한 마지막 단계 수 (max1·maxM 보다 먼저 봄)
//   2026-12-09 사용자 요청 "10호기, 11호기는 사출속도·거리 입력란 8개 필요 (지금은 추가해도 6단계)" → 사출속도·사출위치를 10·11호기(WINTEC T-WIN 6500)만 8차까지.
//   다색 1~4호기는 7차, 그 밖의 호기는 6차 그대로. MES 작업조건 코드는 6차까지만 있어 7·8차는 MES 값을 불러오지 못한다
//   2026-12-14 사용자 요청 "다색 1,2,3,4호기 사출속도·거리 입력란 7개 → 9개" → 사출속도·사출위치를 다색 1~4호기만 9차까지 (10·11호기 8차, 그 밖의 호기 6차 그대로). 7~9차는 MES 값을 불러오지 못한다
//   같은 날 사용자가 "보니까 12번까지 늘려야겠다" 고 해서 다색 1~4호기를 12차까지로 다시 늘림 (7~12차는 MES 값을 불러오지 못한다). 10칸 이상이면 묶음을 화면 폭 전체로 넓혀 한 줄에 놓는다 (app.js paramBlock, app.css .pm.wide)
// showM = 다색 호기에서 처음부터 펼쳐 보이는 칸 수 (없으면 show 와 같음). multiOnly = 다색 호기에서만 쓰는 단계. row = 넓은 화면에서 이 수까지는 한 줄에 놓음
// singleOnly = 다색이 아닌 호기(일반 기계)에서만 쓰는 단계. alias1 = 일반 기계의 예전 단계 이름 → 지금 이름 (기록을 읽을 때 화면에서만 바꿔 읽고, 저장된 파일은 그대로 둔다)
//   2026-12-11 사용자 요청 "일반기계에서 계량위치 칸수를 1,2,3,4(석백) → 1,2,3,4,5(석백)" → 일반 기계는 1차·2차·3차·4차·5차(석백), 다색 1~4호기는 1차·2차·3차·4차(석백) 그대로.
//   일반 기계의 예전 기록에 '4차(석백)' 로 적힌 값은 석백 값이므로 '5차(석백)' 칸으로 읽는다. MES 작업조건 94(계량위치 4차-석백)도 일반 기계에서는 '5차(석백)' 칸으로 불러온다 (MES 에는 4차 계량위치 코드가 없다)
// 2026-11-30 사용자 요청:
//   시퀀스 타임(seqT) 추가 — 사출 칸. 다색(1~4호기)은 최대 15개·기본 10개, 그 밖의 호기는 최대 10개·기본 6개. MES 작업조건에 해당 코드가 없어 '변경 전'은 이전 기록에서만 불러온다
//   온수기온도 — 다색 호기는 고정측 · 회전측 · 이동측 (그 밖의 호기는 고정측 · 이동측 그대로). 회전측은 MES 코드가 없다
//     (처음에는 금형온도에 '회전판'을 넣었는데, 2026-12-01 사용자가 "금형온도가 아니라 온수기 온도를 고정측·회전측·이동측으로" 라고 바로잡음. 금형온도는 고정측 · 이동측 그대로)
//   핫런너온도 — 다색 호기는 최대 80개·기본 70개 (그 밖의 호기는 최대 49개·기본 5개 그대로). MES 코드는 49번까지만 있다
'use strict';
(function () {
  var seq = function (n, from) { var a = []; for (var i = 0; i < n; i++) a.push((i + (from || 1)) + '차'); return a; };
  var hrEmc = {};
  ['01', '02', '03', '04', '05', '62', '63', '64', '65', '66', '81', '68'].forEach(function (c, i) { hrEmc[(i + 1) + '번'] = c; });
  for (var i = 13; i <= 25; i++) hrEmc[i + '번'] = String(701 + (i - 13));
  for (var j = 26; j <= 49; j++) hrEmc[j + '번'] = String(715 + (j - 26));
  var hrStages = []; for (var k = 1; k <= 80; k++) hrStages.push(k + '번');
  var seqStages = []; for (var q = 1; q <= 15; q++) seqStages.push(q + '번');

  var P_UNITS = ['bar', 'MPa', 'kgf/cm²', '%', '미확인'];

  window.PARAM_GROUPS = [
    { key: 'inj', ko: '사출', vi: 'Phun' },
    { key: 'hold', ko: '보압', vi: 'Giữ áp' },
    { key: 'meter', ko: '계량', vi: 'Định lượng' },
    { key: 'temp', ko: '온도', vi: 'Nhiệt độ' },
    { key: 'time', ko: '시간', vi: 'Thời gian' }
  ];

  window.PARAMS = [
    // 사출은 현장에서 입력하는 순서대로: 사출압력 → 사출속도 → 사출위치 → 사출시간 (2026-11-18 사용자 요청)
    { key: 'injPress', rtl: true, per: 'screw', group: 'inj', ko: '사출압력', vi: 'Áp suất phun', units: P_UNITS, stages: seq(6), show: 4, emc: { '1차': '20', '2차': '21', '3차': '22', '4차': '23', '5차': '106', '6차': '107' } },
    { key: 'injSpeed', rtl: true, per: 'screw', group: 'inj', ko: '사출속도', vi: 'Tốc độ phun', units: ['미확인', '%', 'mm/s'], stages: seq(12), max1: 6, maxM: 12, maxBy: { '10': 8, '11': 8 }, row: 12, show: 4, emc: { '1차': '11', '2차': '12', '3차': '13', '4차': '14', '5차': '104', '6차': '105' } },
    { key: 'injPos', rtl: true, per: 'screw', group: 'inj', ko: '사출위치', vi: 'Vị trí phun', units: ['mm', '미확인'], stages: seq(12), max1: 6, maxM: 12, maxBy: { '10': 8, '11': 8 }, row: 12, show: 4, emc: { '1차': '83', '2차': '84', '3차': '85', '4차': '87', '5차': '88', '6차': '89' } },
    { key: 'injTime', per: 'screw', group: 'inj', ko: '사출시간', vi: 'Thời gian phun', units: ['s'], stages: ['전체'], show: 1, emc: { '전체': '16' } },
    { key: 'seqT', per: 'screw', group: 'inj', ko: '시퀀스 타임', vi: 'Thời gian tuần tự', units: ['s'], stages: seqStages, max1: 10, show: 6, showM: 10, emc: {} },

    { key: 'holdP', rtl: true, per: 'screw', group: 'hold', ko: '보압압력', vi: 'Áp suất giữ', units: P_UNITS, stages: seq(4), show: 2, emc: { '1차': '24', '2차': '25' } },
    { key: 'holdT', rtl: true, per: 'screw', group: 'hold', ko: '보압시간', vi: 'Thời gian giữ áp', units: ['s'], stages: seq(4), show: 2, emc: { '1차': '17' } },
    { key: 'holdV', per: 'screw', group: 'hold', ko: '보압속도', vi: 'Tốc độ giữ áp', units: ['미확인', '%', 'mm/s'], stages: ['전체'], show: 1, emc: { '전체': '15' } },
    { key: 'vpPos', per: 'screw', group: 'hold', ko: '보압절환위치', vi: 'Vị trí chuyển giữ áp', units: ['mm', '미확인'], stages: ['전체'], show: 1, emc: { '전체': '90' } },

    { key: 'meterPos', per: 'screw', group: 'meter', ko: '계량위치', vi: 'Vị trí định lượng', units: ['mm', '미확인'], stages: ['1차', '2차', '3차', '4차', '4차(석백)', '5차(석백)'], multiOnly: ['4차(석백)'], singleOnly: ['4차', '5차(석백)'], alias1: { '4차(석백)': '5차(석백)' }, show: 5, showM: 4, emc: { '1차': '91', '2차': '92', '3차': '93', '4차(석백)': '94' } },
    { key: 'meterSpeed', per: 'screw', group: 'meter', ko: '계량속도', vi: 'Tốc độ định lượng', units: ['미확인', 'rpm', '%'], stages: seq(4), show: 4, emc: { '1차': '98', '2차': '99', '3차': '100', '4차': '102' } },
    { key: 'backP', per: 'screw', group: 'meter', ko: '계량배압', vi: 'Áp suất ngược', units: ['미확인', 'bar', 'MPa', 'kgf/cm²', '%'], stages: seq(4), show: 4, emc: { '1차': '95', '2차': '96', '3차': '97', '4차': '103' } },
    { key: 'cushion', per: 'screw', group: 'meter', ko: '쿠션량', vi: 'Lượng đệm', units: ['mm'], stages: ['전체'], show: 1, emc: { '전체': '30' } },

    { key: 'cylT', per: 'screw', group: 'temp', ko: '실린더온도', vi: 'Nhiệt độ xi lanh', units: ['℃'], stages: ['연장노즐', '노즐', '1', '2', '3', '4', '5', '6'], show: 5, emc: { '1': '06', '2': '07', '3': '08', '4': '09', '5': '10', '6': '101' } },
    { key: 'hrT', per: 'mold', group: 'temp', ko: '핫런너온도', vi: 'Nhiệt độ hot runner', units: ['℃'], stages: hrStages, max1: 49, show: 5, showM: 70, emc: hrEmc },
    { key: 'moldT', per: 'mold', group: 'temp', ko: '금형온도', vi: 'Nhiệt độ khuôn', units: ['℃'], stages: ['고정측', '이동측'], show: 2, emc: { '고정측': '26', '이동측': '27' } },
    { key: 'waterT', per: 'mold', group: 'temp', ko: '온수기온도', vi: 'Nhiệt độ máy nước nóng', units: ['℃'], stages: ['고정측', '회전측', '이동측'], multiOnly: ['회전측'], show: 2, showM: 3, emc: { '고정측': '29', '이동측': '28' } },
    { key: 'dryT', per: 'screw', group: 'temp', ko: '호퍼건조온도', vi: 'Nhiệt độ sấy phễu', units: ['℃'], stages: ['전체'], show: 1, emc: { '전체': '82' } },
    { key: 'oilT', group: 'temp', ko: '작동유온도', vi: 'Nhiệt độ dầu thủy lực', units: ['℃'], stages: ['전체'], show: 1, emc: {} },

    { key: 'coolT', group: 'time', ko: '냉각시간', vi: 'Thời gian làm mát', units: ['s'], stages: ['전체'], show: 1, emc: { '전체': '18' } },
    { key: 'cycle', group: 'time', ko: '싸이클타임', vi: 'Chu kỳ', units: ['s'], stages: ['전체'], show: 1, emc: { '전체': '19' } }
  ];

  // 조건 선택 이유. 등록 양식에서는 old 가 아닌 5가지만 고를 수 있다 (2026-11-18 사용자 요청).
  // old = 예전에 쓰던 사유: 이미 등록된 기록을 보여 줄 때만 쓰고, 새로 고를 수는 없다 (그 사유로 등록된 기록을 수정할 때는 그대로 남음)
  window.REASONS = [
    { key: 'new', ko: '신규등록', vi: 'Đăng ký mới' },
    { key: 'mold', ko: '금형교체·초기 가동', vi: 'Thay khuôn · Chạy máy ban đầu' },
    { key: 'defect', ko: '불량개선', vi: 'Cải thiện lỗi' },
    { key: 'material', ko: '원재료 LOT 변경', vi: 'Đổi LOT nguyên liệu' },
    { key: 'trial', ko: '시사출', vi: 'Ép thử' },
    { key: 'keep', ko: '이전 조건 그대로 사용', vi: 'Dùng nguyên thông số trước', old: true },
    { key: 'silver', ko: '은선 개선을 위해 변경', vi: 'Thay đổi để giảm vệt bạc', old: true },
    { key: 'site', ko: '현장 상태에 맞춰 변경', vi: 'Điều chỉnh theo tình trạng thực tế', old: true },
    { key: 'check', ko: '조건 점검·기록', vi: 'Kiểm tra và ghi thông số', old: true },
    { key: 'etc', ko: '기타', vi: 'Khác', old: true }
  ];
})();
