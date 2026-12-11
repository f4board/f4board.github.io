// 보조 언어 문구 사전 (한국어 문구 → 번역). 화면 오른쪽 위에서 "한국어 + 베트남어 / 한국어 + 인도네시아어"를 고르면 한국어 아래에 작게 함께 표시된다.
// - 베트남어는 대부분 화면 코드 안에 직접 적혀 있고, 여기 LANG_VI 에는 나중에 추가된 문구만 있다.
// - 인도네시아어는 전부 여기 LANG_ID 에 있다. 문구를 고치려면 오른쪽 값만 바꾸고 브라우저를 새로고침하면 된다.
// - 현장에서 쓰는 말과 다르면 고쳐 쓰세요 (현지인 검수를 받지 않은 번역입니다).
'use strict';
window.LANG_NAMES = { '': '한국어', vi: '한 + Tiếng Việt', id: '한 + Indonesia' };

window.LANG_VI = {
  '전체 기록': 'Tất cả bản ghi', '오늘 등록': 'Ghi hôm nay', '가동 중': 'Đang chạy', '현재 금형 기록 없음': 'Khuôn hiện tại chưa ghi',
  '불량 알림': 'Cảnh báo lỗi', 'LR · 주야간 차이': 'Chênh lệch LH/RH · ca', '기사별 기록': 'Theo kỹ thuật viên', '동일 금형': 'Cùng khuôn', '정상': 'Bình thường', '이상': 'Bất thường',
  '지시수량': 'SL chỉ thị', '총양품수': 'Tổng SP đạt', '양품수량': 'SP đạt', '불량수량': 'SP lỗi', '불량률': 'Tỷ lệ lỗi', '생산효율': 'Hiệu suất', '작업 종료': 'Kết thúc', '작업 없음': 'Không có việc', '사진 없음': 'Chưa có ảnh', '금형': 'Khuôn', '원재료': 'Nguyên liệu', '작업자': 'Công nhân'
};

window.LANG_ID = {
  // 메뉴
  '조건변경 기록': 'Riwayat perubahan kondisi', '사출기별 현황': 'Status per mesin', '사출기사별 기록': 'Catatan per teknisi', '기사별 기록': 'Catatan per teknisi',
  '동일 금형 기록': 'Catatan cetakan yang sama', '동일 금형': 'Cetakan sama', '기준조건 후보': 'Kandidat kondisi standar', '어제 요약': 'Ringkasan kemarin', '새 창으로 열기': 'Buka di jendela baru', '아직 만들어진 요약이 없습니다.': 'Belum ada ringkasan.', '불러오는 중…': 'Memuat…', '요약을 받지 못했습니다. 날짜를 다시 눌러 주세요.': 'Ringkasan gagal dimuat. Tekan tanggalnya lagi.', 'C/T 손실 자료를 받지 못했습니다. 잠시 뒤 다시 시도합니다.': 'Data kerugian C/T gagal dimuat. Akan dicoba lagi.', '작성': 'Dibuat', 'C/T 손실 현황': 'Kerugian C/T', 'C/T 손실': 'Kerugian C/T', '관리자': 'Admin',
  '불량 알림': 'Peringatan cacat', '서버 설정': 'Pengaturan server','LR · 주야간 차이': 'Selisih LH/RH · shift', '전체 기록': 'Semua catatan', '오늘 등록': 'Dicatat hari ini', '가동 중': 'Sedang jalan', '현재 금형 기록 없음': 'Cetakan saat ini belum dicatat',
  // 공통 버튼·상태
  '기록 등록': 'Tambah catatan', '새로고침': 'Muat ulang', '취소': 'Batal', '새 기록 저장': 'Simpan catatan baru', '수정 내용 저장': 'Simpan perubahan', '기록 수정': 'Ubah catatan',
  '정상': 'Normal', '이상': 'Abnormal', '미확인': 'Belum dicek', '이상 보고': 'Laporan abnormal', '주간': 'Shift siang', '야간': 'Shift malam', '주/야': 'Shift',
  // 목록
  '변경 이력과 사유, MES 실적을 한 곳에서 확인합니다.': 'Lihat riwayat perubahan, alasan, dan hasil MES di sini.',
  '전체 등록 기록': 'Total catatan', '조회 사출기': 'Mesin ditampilkan', '조회 변경 항목': 'Parameter yang diubah', '조회 이상 보고': 'Laporan abnormal',
  '검색 · 금형, 품명, 기사, 작업자': 'Cari cetakan, produk, teknisi, operator', '7일': '7 hari', '전체 기간': 'Semua periode', '오늘': 'Hari ini', '전체': 'Semua',
  '전체 사출기': 'Semua mesin', '전체 기사': 'Semua teknisi', '전체 상태': 'Semua status', '전체 조건항목': 'Semua parameter',
  '최신 일시순': 'Terbaru dulu', '오래된 일시순': 'Terlama dulu', '사출기 번호순': 'Urut nomor mesin',
  '일시': 'Waktu', '사출기': 'Mesin injeksi', '금형 · 품명': 'Cetakan · Produk', '기사': 'Teknisi', '작업자': 'Operator', '실불량률 (전 → 후)': 'Tingkat cacat (sebelum → sesudah)', '기준 C/T': 'C/T standar', '차이': 'Selisih', '평균 C/T': 'C/T rata-rata', '공정 C/T': 'C/T proses', '와이파이가 없으면 여기를 누르세요': 'Tanpa Wi-Fi, tekan di sini', '실불량': 'Cacat', '상태': 'Status',
  '기록은 기사·작업자가 직접 입력한 값이며 사출기의 실시간 운전값이 아닙니다. 불량률은 MES 생산실적(자동 추출) 기준입니다.': 'Nilai diisi oleh teknisi/operator, bukan data langsung dari mesin. Tingkat cacat diambil dari MES.',
  // 상세·비교
  '조건변경 상세': 'Detail perubahan', '기사 · SETUP 담당자': 'Teknisi · PIC SETUP', '변경 일시': 'Waktu perubahan', '조건 선택 이유': 'Alasan pemilihan kondisi',
  '금형별 생산실적 · MES 참고': 'Hasil produksi per cetakan · MES', '금형별 생산실적 · 참고': 'Hasil produksi per cetakan', '비가동 참고': 'Referensi downtime',
  '기록된 조건': 'Kondisi tercatat', '변경 후 결과 · 불량 내용': 'Hasil setelah perubahan · Cacat', '비고': 'Keterangan',
  '같은 금형 기록': 'Catatan cetakan yang sama', '조건 복사 (카톡 공유용)': 'Salin kondisi', '기록 비교': 'Bandingkan catatan', '바로 비교': 'Bandingkan',
  // 등록 양식
  '조건변경 기록 등록': 'Tambah catatan perubahan kondisi', '조건변경 기록 수정': 'Ubah catatan perubahan kondisi',
  '① 호기를 고르면 MES의 현재 금형·품명이 자동으로 들어갑니다. ② 이전 조건이 있으면 <b>변경 전</b> 칸에 불러옵니다. ③ 바꾼 값만 <b>변경 후</b> 칸에 적고 사유를 고르면 끝입니다.':
    '① Pilih mesin → cetakan dan nama produk terisi otomatis dari MES. ② Kondisi sebelumnya dimuat ke kolom <b>Sebelum</b>. ③ Isi hanya nilai yang diubah di kolom <b>Sesudah</b>, lalu pilih alasan.',
  '기본정보': 'Informasi dasar', '생산일 · 기록시간': 'Tanggal produksi · Jam catat', '금형번호': 'No. cetakan', '품명': 'Nama produk', '원재료': 'Bahan baku',
  '사출조건': 'Kondisi injeksi', '숫자 또는 범위 입력 가능 (예: 26.5, 270~280). 사용하지 않는 조건·단계는 비워 두세요. 단위는 사출기 화면 표시를 확인하세요.': 'Boleh angka atau rentang (mis. 26.5, 270~280). Kosongkan yang tidak dipakai. Cek satuan di layar mesin.',
  '변경 전': 'Sebelum', '변경 후': 'Sesudah', '사유와 결과': 'Alasan dan hasil', '상세 사유': 'Detail alasan', '생산 상태': 'Status produksi',
  // 조건 묶음·항목
  '사출': 'Injeksi', '보압': 'Holding', '계량': 'Metering', '온도': 'Suhu', '시간': 'Waktu',
  // 다색 호기 묶음 (2026-11-21)
  '스크류': 'Screw', '#차 금형': 'Cetakan #', '공통': 'Umum', '다색 호기입니다. 위의 <b>스크류 · 금형 · 공통</b> 단추를 눌러 각각 따로 적어 주세요. 쓰지 않는 스크류는 비워 두면 됩니다.': 'Mesin multi-warna: isi terpisah untuk tiap screw · cetakan · umum. Kosongkan screw yang tidak dipakai.',
  '사출속도': 'Kecepatan injeksi', '사출압력': 'Tekanan injeksi', '사출위치': 'Posisi injeksi', '사출시간': 'Waktu injeksi', '시퀀스 타임': 'Waktu sekuens',
  '보압압력': 'Tekanan holding', '보압시간': 'Waktu holding', '보압속도': 'Kecepatan holding', '보압절환위치': 'Posisi pindah holding (V-P)',
  '계량위치': 'Posisi metering', '계량속도': 'Kecepatan metering', '계량배압': 'Back pressure', '쿠션량': 'Cushion',
  '실린더온도': 'Suhu silinder', '핫런너온도': 'Suhu hot runner', '금형온도': 'Suhu cetakan', '온수기온도': 'Suhu mesin air panas', '호퍼건조온도': 'Suhu pengering hopper', '작동유온도': 'Suhu oli hidrolik',
  '냉각시간': 'Waktu pendinginan', '싸이클타임': 'Cycle time',
  // 변경 사유
  '이전 조건 그대로 사용': 'Pakai kondisi sebelumnya', '금형교체·초기 가동': 'Ganti cetakan · Start awal', '은선 개선을 위해 변경': 'Ubah untuk mengurangi silver streak',
  '다른 불량 개선을 위해 변경': 'Ubah untuk mengurangi cacat lain', '원재료·LOT 변경': 'Ganti bahan baku · LOT', '현장 상태에 맞춰 변경': 'Sesuaikan dengan kondisi lapangan', '조건 점검·기록': 'Cek dan catat kondisi', '기타': 'Lainnya',
  // 다른 화면
  'MES의 현재 금형과 불량률, 그리고 마지막 조건 기록을 호기별로 봅니다.': 'Cetakan saat ini (MES), tingkat cacat, dan catatan terakhir per mesin.',
  '이름을 누르면 해당 기사의 기록을 볼 수 있습니다.': 'Tekan nama untuk melihat catatan teknisi tersebut.', '전체 등록': 'Total', '조건 기록': 'Ada kondisi', '최근 작성': 'Terakhir dicatat',
  '같은 금형으로 2건 이상 등록된 기록만 보여줍니다. 금형을 누르면 가장 최근 두 기록의 차이를 바로 볼 수 있습니다.': 'Hanya cetakan dengan 2 catatan atau lebih. Tekan cetakan untuk membandingkan 2 catatan terbaru.',
  '같은 금형에서 실불량률이 기준 이하로 확인된 기록이 #건 이상 모이면 자동으로 후보가 됩니다.': 'Otomatis menjadi kandidat jika cetakan yang sama punya minimal # catatan dengan tingkat cacat di bawah standar.',
  '여러 기사 기록만': 'Hanya cetakan dengan beberapa teknisi', '관리자 조회': 'Lihat statistik admin', '관리판 주소 공유': 'Bagikan alamat',
  '지시수량': 'Jumlah order', '총양품수': 'Total OK', '양품수량': 'Jumlah OK', '불량수량': 'Jumlah NG', '불량률': 'Tingkat cacat', '생산효율': 'Efisiensi', '작업 종료': 'Selesai', '작업 없음': 'Tidak ada kerja', '사진 없음': 'Belum ada foto', '금형': 'Cetakan', '원재료': 'Bahan baku',
  'MES의 지금 작업(지시 · 양품 · 불량 · 효율)과 제품 사진, 마지막 조건 기록을 호기별로 봅니다.': 'Pekerjaan saat ini (MES), foto produk, dan catatan terakhir per mesin.',
  '신규등록': 'Registrasi baru', '불량개선': 'Perbaikan cacat', '원재료 LOT 변경': 'Ganti LOT bahan baku', '시사출': 'Injeksi percobaan'
};
