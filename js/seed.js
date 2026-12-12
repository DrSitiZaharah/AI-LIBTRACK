'use strict';
/* AI-LIBTRACK — Data Demonstrasi. Semua rekod ditanda demo:true dan dipaparkan dengan label "Data Demonstrasi".
   Tarikh dijana relatif kepada tarikh semasa supaya senario tugasan tertangguh sentiasa realistik. */

const Seed = {
  build() {
    const S1 = 'SEK-001', S2 = 'SEK-002';
    const now = new Date().toISOString();
    const D = n => tambahHari(n);
    const M = n => tambahBulan(n);
    const t0 = (n, h = 9) => { const d = new Date(D(n) + 'T00:00:00'); d.setHours(h, 0, 0, 0); return d.toISOString(); };
    let seq = 0;
    const id = p => `${p}-D${String(++seq).padStart(3, '0')}`;
    const base = (s = S1) => ({ sekolah_id: s, demo: true, dicipta: now });

    const db = { versi: 3, global: { sesi_minit: 30, maks_cubaan: 5 } };
    TABLES.forEach(t => db[t] = []);

    db.sekolah = [
      { id: S1, kod: 'BEA1234', nama: 'SMK Seri Permata', daerah: 'Petaling Perdana', negeri: 'Selangor', jenis: 'Sekolah Menengah', bil_murid: 1150, demo: true, dicipta: now },
      { id: S2, kod: 'JEA5678', nama: 'SMK Bukit Indah', daerah: 'Johor Bahru', negeri: 'Johor', jenis: 'Sekolah Menengah', bil_murid: 980, demo: true, dicipta: now },
    ];
    db.peranan_pengguna = [
      { id: 'PGB', nama: 'Pengetua / Guru Besar', keterangan: 'Memantau prestasi PSS, menetapkan tugasan, mengesahkan eviden dan meluluskan intervensi.' },
      { id: 'GPM', nama: 'Guru Perpustakaan dan Media', keterangan: 'Melaksanakan tugasan, memuat naik eviden, mengurus aktiviti PSS dan program NILAM.' },
      { id: 'ADMIN', nama: 'Pentadbir Sistem', keterangan: 'Mengurus akaun, sekolah, integrasi, keselamatan dan log audit.' },
    ];
    // Kata laluan awal di-hash (SHA-256 + garam) semasa aplikasi dimuatkan — lihat Auth.migrate().
    const PW = 'Demo@123';
    db.pengguna = [
      { id: 'U-PGB', ...base(), nama: 'Puan Hajah Rosnah binti Ahmad', emel: 'pgb@demo.ailibtrack.my', peranan: 'PGB', jawatan: 'Pengetua', telefon: '+60100000001', aktif: true, kata_laluan_awal: PW },
      { id: 'U-GPM', ...base(), nama: 'Encik Mohd Faizal bin Ismail', emel: 'gpm@demo.ailibtrack.my', peranan: 'GPM', jawatan: 'Guru Perpustakaan dan Media', telefon: '+60100000002', aktif: true, kata_laluan_awal: PW },
      { id: 'U-ADM', ...base(), nama: 'Cik Nurul Aina binti Zakaria', emel: 'admin@demo.ailibtrack.my', peranan: 'ADMIN', jawatan: 'Pentadbir Sistem', telefon: '+60100000003', aktif: true, kata_laluan_awal: PW },
      { id: 'U-PGB2', ...base(S2), nama: 'Tuan Haji Kamal bin Yusof', emel: 'pgb2@demo.ailibtrack.my', peranan: 'PGB', jawatan: 'Pengetua', telefon: '+60100000004', aktif: true, kata_laluan_awal: PW },
      { id: 'U-GPM2', ...base(S2), nama: 'Puan Siti Mariam binti Osman', emel: 'gpm2@demo.ailibtrack.my', peranan: 'GPM', jawatan: 'Guru Perpustakaan dan Media', telefon: '+60100000005', aktif: true, kata_laluan_awal: PW },
    ];

    // ---------- 20 tugasan (5 tertangguh) ----------
    const T = (no, nama, kategori, mula, akhir, keutamaan, status, kemajuan, catatan = '', extra = {}) => ({
      id: `T-${String(no).padStart(3, '0')}`, ...base(), nama, keterangan: extra.keterangan || `${nama} bagi Pusat Sumber Sekolah.`, kategori,
      pegawai_id: 'U-GPM', tarikh_mula: D(mula), tarikh_akhir: D(akhir), keutamaan, status, kemajuan, catatan_gpm: catatan,
      maklum_balas_pgb: extra.mb || '', tarikh_pengesahan: status === 'Selesai dan Disahkan' ? D(akhir + (extra.lewatSiap || -1) + 1) : null,
      tarikh_selesai: status === 'Selesai dan Disahkan' ? D(akhir + (extra.lewatSiap || -1)) : null,
      tarikh_dihantar: status === 'Menunggu Pengesahan' ? D(Math.min(akhir, -1)) : null, aktiviti_id: extra.aktiviti_id || null,
    });
    db.tugasan = [
      T(1, 'Sediakan Pelan Strategik PSS 2027', 'Perancangan', -60, -16, 'Tinggi', 'Sedang Dilaksanakan', 60, 'Menunggu input jawatankuasa PSS untuk analisis SWOT.'),
      T(2, 'Kemas kini pangkalan data katalog koleksi', 'Pengurusan Koleksi', -40, -10, 'Tinggi', 'Sedang Dilaksanakan', 45, 'Kekangan masa kerana tugas guru ganti dan kelas tambahan.'),
      T(3, 'Laporan Aktiviti Sambutan Bulan Membaca', 'Laporan', -30, -7, 'Sederhana', 'Belum Mula', 0, '', { aktiviti_id: 'AK-001' }),
      T(4, 'Stok opname buku fiksyen', 'Pengurusan Koleksi', -25, -3, 'Sederhana', 'Perlu Penambahbaikan', 70, 'Senarai rak F belum lengkap.', { mb: 'Sila lengkapkan semakan rak F dan sertakan senarai buku hilang.' }),
      T(5, 'Kemas kini rekod NILAM Tingkatan 2', 'Program NILAM', -20, -1, 'Tinggi', 'Sedang Dilaksanakan', 80, 'Tinggal 2 kelas belum menghantar rekod.'),
      T(6, 'Mesyuarat Jawatankuasa PSS Kali Ke-3', 'Perancangan', -10, 0, 'Tinggi', 'Sedang Dilaksanakan', 90, 'Minit sedang dimuktamadkan.'),
      T(7, 'Pameran Buku Sempena Minggu Literasi', 'Literasi', -5, 3, 'Sederhana', 'Sedang Dilaksanakan', 40, '', { aktiviti_id: 'AK-003' }),
      T(8, 'Latihan Pengawas PSS Sesi 2', 'Pembangunan Kapasiti', -3, 10, 'Rendah', 'Belum Mula', 0, '', { aktiviti_id: 'AK-006' }),
      T(9, 'Pendigitalan katalog bahan bacaan digital', 'Teknologi Digital', -15, 20, 'Sederhana', 'Sedang Dilaksanakan', 30),
      T(10, 'Bengkel Literasi Maklumat Tingkatan 1', 'Literasi', -60, -30, 'Sederhana', 'Selesai dan Disahkan', 100, '', { aktiviti_id: 'AK-002' }),
      T(11, 'Laporan Penggunaan PSS Suku Ketiga', 'Laporan', -50, -20, 'Tinggi', 'Selesai dan Disahkan', 100),
      T(12, 'Pelupusan buku rosak tahun semasa', 'Pengurusan Koleksi', -70, -35, 'Rendah', 'Selesai dan Disahkan', 100, '', { lewatSiap: 2 }),
      T(13, 'Program Duta NILAM', 'Program NILAM', -80, -40, 'Sederhana', 'Selesai dan Disahkan', 100),
      T(14, 'Penyusunan semula ruang bacaan', 'Fizikal PSS', -45, -25, 'Sederhana', 'Selesai dan Disahkan', 100),
      T(15, 'Kempen 1 Murid 1 Buku', 'Literasi', -40, -12, 'Sederhana', 'Selesai dan Disahkan', 100, '', { aktiviti_id: 'AK-005' }),
      T(16, 'Pengurusan akaun pinjaman e-Buku', 'Teknologi Digital', -35, -14, 'Rendah', 'Selesai dan Disahkan', 100),
      T(17, 'Kemas kini Fail Meja dan Buku Panduan Kerja GPM', 'Dokumentasi', -30, -5, 'Sederhana', 'Menunggu Pengesahan', 100, 'Fail meja telah dikemas kini dan dimuat naik.'),
      T(18, 'Kertas cadangan inovasi PSS', 'Inovasi', -20, 5, 'Sederhana', 'Menunggu Pengesahan', 100, 'Draf kertas cadangan dilampirkan.'),
      T(19, 'Kemas kini portal PSS sekolah', 'Teknologi Digital', -10, 15, 'Rendah', 'Menunggu Pengesahan', 100),
      T(20, 'Program Bicara Buku Bulanan', 'Program NILAM', -30, -8, 'Sederhana', 'Selesai dan Disahkan', 100, '', { aktiviti_id: 'AK-004' }),
    ];
    db.tugasan.push(
      { id: 'T-101', ...base(S2), nama: 'Laporan tahunan PSS SMK Bukit Indah', keterangan: 'Data sekolah kedua (ujian pengasingan data).', kategori: 'Laporan', pegawai_id: 'U-GPM2', tarikh_mula: D(-20), tarikh_akhir: D(-4), keutamaan: 'Tinggi', status: 'Sedang Dilaksanakan', kemajuan: 50, catatan_gpm: '' },
      { id: 'T-102', ...base(S2), nama: 'Program NILAM sekolah kedua', keterangan: 'Data sekolah kedua.', kategori: 'Program NILAM', pegawai_id: 'U-GPM2', tarikh_mula: D(-10), tarikh_akhir: D(12), keutamaan: 'Sederhana', status: 'Belum Mula', kemajuan: 0, catatan_gpm: '' },
    );

    db.kemajuan_tugasan = [
      { id: id('KT'), ...base(), tugasan_id: 'T-001', kemajuan: 40, status: 'Sedang Dilaksanakan', catatan: 'Analisis keperluan selesai.', oleh: 'U-GPM', masa: t0(-30) },
      { id: id('KT'), ...base(), tugasan_id: 'T-001', kemajuan: 60, status: 'Sedang Dilaksanakan', catatan: 'Draf objektif strategik disediakan.', oleh: 'U-GPM', masa: t0(-18) },
      { id: id('KT'), ...base(), tugasan_id: 'T-002', kemajuan: 45, status: 'Sedang Dilaksanakan', catatan: '1,450 rekod dikemas kini.', oleh: 'U-GPM', masa: t0(-12) },
      { id: id('KT'), ...base(), tugasan_id: 'T-004', kemajuan: 70, status: 'Menunggu Pengesahan', catatan: 'Stok opname rak A–E selesai.', oleh: 'U-GPM', masa: t0(-6) },
      { id: id('KT'), ...base(), tugasan_id: 'T-004', kemajuan: 70, status: 'Perlu Penambahbaikan', catatan: 'PGB: lengkapkan rak F.', oleh: 'U-PGB', masa: t0(-5) },
    ];

    // ---------- 10 aktiviti PSS ----------
    const A = (no, o) => ({ id: `AK-${String(no).padStart(3, '0')}`, ...base(), laporan_lengkap: false, tugasan_id: null, bidang: [2, 6, 8, 9].includes(no) ? 'Literasi Maklumat' : 'Galakan Membaca', ...o });
    db.aktiviti_pss = [
      A(1, { nama: 'Sambutan Bulan Membaca', tarikh: D(-35), tempat: 'Dewan Utama dan PSS', objektif: 'Memupuk minat membaca dalam kalangan murid.', sasaran: 'Murid Tingkatan 1–5', bil_peserta: 420, aktiviti: 'Pertandingan bercerita, kuiz buku, jualan buku.', pencapaian: null, cabaran: null, cadangan: null, status: 'Selesai', tugasan_id: 'T-003' }),
      A(2, { nama: 'Bengkel Literasi Maklumat Tingkatan 1', tarikh: D(-32), tempat: 'Makmal Komputer 2', objektif: 'Melatih murid mencari dan menilai maklumat secara digital.', sasaran: 'Murid Tingkatan 1', bil_peserta: 180, aktiviti: 'Bengkel carian maklumat, penilaian sumber, sitasi ringkas.', pencapaian: '92% peserta lulus kuiz akhir bengkel.', cabaran: 'Capaian internet terhad semasa sesi petang.', cadangan: 'Tambah sesi berkumpulan kecil.', status: 'Selesai', laporan_lengkap: true, tugasan_id: 'T-010' }),
      A(3, { nama: 'Pameran Buku Minggu Literasi', tarikh: D(3), tempat: 'Ruang Legar Blok A', objektif: 'Mendedahkan murid kepada bahan bacaan baharu.', sasaran: 'Semua murid', bil_peserta: null, aktiviti: 'Pameran dan jualan buku oleh penerbit.', pencapaian: null, cabaran: null, cadangan: null, status: 'Dirancang', tugasan_id: 'T-007' }),
      A(4, { nama: 'Program Bicara Buku Oktober', tarikh: D(-40), tempat: 'PSS', objektif: 'Meningkatkan kemahiran komunikasi melalui ulasan buku.', sasaran: 'Murid Tingkatan 2 dan 4', bil_peserta: 60, aktiviti: 'Pembentangan ulasan buku oleh murid.', pencapaian: '12 murid membentangkan ulasan.', cabaran: 'Pertembungan jadual dengan peperiksaan.', cadangan: 'Jadualkan awal bulan.', status: 'Selesai', laporan_lengkap: true, tugasan_id: 'T-020' }),
      A(5, { nama: 'Kempen 1 Murid 1 Buku', tarikh: D(-20), tempat: 'Seluruh sekolah', objektif: 'Menambah koleksi melalui sumbangan buku.', sasaran: 'Semua murid', bil_peserta: 640, aktiviti: 'Kutipan sumbangan buku melalui guru kelas.', pencapaian: '702 naskhah buku diterima.', cabaran: 'Sebahagian buku tidak sesuai untuk koleksi.', cadangan: 'Sediakan garis panduan sumbangan.', status: 'Selesai', laporan_lengkap: true, tugasan_id: 'T-015' }),
      A(6, { nama: 'Latihan Pengawas PSS Sesi 2', tarikh: D(10), tempat: 'PSS', objektif: 'Melatih pengawas PSS dalam pengurusan pinjaman.', sasaran: 'Pengawas PSS', bil_peserta: null, aktiviti: 'Latihan sistem pinjaman dan penyusunan rak.', pencapaian: null, cabaran: null, cadangan: null, status: 'Dirancang', tugasan_id: 'T-008' }),
      A(7, { nama: 'Lawatan Penanda Aras ke PSS Daerah', tarikh: D(-25), tempat: null, objektif: 'Mempelajari amalan terbaik pengurusan PSS.', sasaran: 'Guru dan pengawas PSS', bil_peserta: 15, aktiviti: null, pencapaian: null, cabaran: null, cadangan: null, status: 'Selesai' }),
      A(8, { nama: 'Pertandingan Video Ulasan Buku', tarikh: D(-50), tempat: 'Dalam talian', objektif: 'Menggalakkan penggunaan media digital dalam literasi.', sasaran: 'Murid Tingkatan 3–5', bil_peserta: 38, aktiviti: 'Penghantaran video ulasan buku 2 minit.', pencapaian: '38 penyertaan; 3 pemenang dipilih.', cabaran: 'Kualiti audio rakaman berbeza-beza.', cadangan: 'Bengkel asas rakaman video.', status: 'Selesai', laporan_lengkap: true }),
      A(9, { nama: 'Sesi Orientasi PSS Murid Baharu', tarikh: D(-90), tempat: 'PSS', objektif: 'Memperkenalkan perkhidmatan PSS.', sasaran: 'Murid Tingkatan 1', bil_peserta: 230, aktiviti: 'Taklimat dan lawatan PSS.', pencapaian: 'Semua kelas Tingkatan 1 menghadiri sesi.', cabaran: null, cadangan: null, status: 'Selesai', laporan_lengkap: true }),
      A(10, { nama: 'Kelab Membaca Waktu Rehat', tarikh: D(14), tempat: 'Sudut Bacaan', objektif: 'Menyediakan ruang membaca santai.', sasaran: 'Semua murid', bil_peserta: null, aktiviti: 'Sesi membaca bebas waktu rehat.', pencapaian: null, cabaran: null, cadangan: null, status: 'Dirancang' }),
    ];

    db.perancangan = [
      ['Mesyuarat Jawatankuasa PSS Kali 1', -150, 'Mesyuarat'], ['Pelancaran Program NILAM', -140, 'Program'], ['Sesi Orientasi PSS Murid Baharu', -90, 'Program'],
      ['Sambutan Bulan Membaca', -35, 'Program'], ['Mesyuarat Jawatankuasa PSS Kali Ke-3', 0, 'Mesyuarat'], ['Pameran Buku Minggu Literasi', 3, 'Program'],
      ['Latihan Pengawas PSS Sesi 2', 10, 'Latihan'], ['Kelab Membaca Waktu Rehat', 14, 'Program'], ['Stok opname akhir tahun', 25, 'Pengurusan'], ['Anugerah NILAM peringkat sekolah', 30, 'Program'],
    ].map(([tajuk, n, jenis]) => ({ id: id('PR'), ...base(), tajuk, tarikh: D(n), jenis, catatan: '', sumber: 'Manual' }));

    db.koleksi = [
      ['Fiksyen Bahasa Melayu', 4200, 310, 45, 'Rak A–C'], ['Fiksyen Bahasa Inggeris', 2100, 120, 22, 'Rak D–E'], ['Bukan Fiksyen', 5300, 260, 70, 'Rak F–J'],
      ['Rujukan', 1200, 0, 15, 'Rak Rujukan'], ['Majalah dan Akhbar', 380, 18, 40, 'Rak Majalah'], ['e-Buku (lesen digital)', 650, 95, 0, 'Platform digital'],
      ['Bahan Bantu Mengajar', 420, 35, 30, 'Bilik BBM'], ['Bahan Audio Visual', 160, 12, 18, 'Kabinet AV'],
    ].map(([kategori, jumlah, dipinjam, rosak, lokasi]) => ({ id: id('KO'), ...base(), kategori, jumlah, dipinjam, rosak, lokasi }));

    // Statistik penggunaan diagregat (tiada data peribadi murid)
    db.pinjaman = [[-5, 610, 980, 40], [-4, 655, 1010, 52], [-3, 720, 1100, 61], [-2, 690, 1085, 70], [-1, 760, 1180, 82], [0, 540, 860, 66]]
      .map(([m, bil_pinjaman, bil_pengunjung, pinjaman_digital]) => ({ id: id('PJ'), ...base(), bulan: M(m), bil_pinjaman, bil_pengunjung, pinjaman_digital }));

    const kelas = [['1 Amanah', 34], ['1 Bestari', 33], ['2 Amanah', 35], ['2 Bestari', 32], ['3 Amanah', 34], ['4 Amanah', 30], ['5 Amanah', 31]];
    const bacaan = [[128, 140], [96, 102], [150, 118], [88, 70], [110, 121], [76, 84], [64, 59]];
    db.program_nilam = [];
    kelas.forEach(([k, bil], i) => {
      db.program_nilam.push({ id: id('NL'), ...base(), kelas: k, bil_murid: bil, bulan: M(-1), jumlah_bacaan: bacaan[i][0], sasaran_per_murid: 4 });
      db.program_nilam.push({ id: id('NL'), ...base(), kelas: k, bil_murid: bil, bulan: M(0), jumlah_bacaan: bacaan[i][1], sasaran_per_murid: 4 });
    });

    // ---------- 5 eviden ----------
    const E = (o) => ({ id: id('EV'), ...base(), pemilik_id: 'U-GPM', ada_fail: false, komen_pgb: '', ...o, sejarah: [{ masa: o.tarikh_muat_naik, oleh: 'U-GPM', tindakan: 'Dimuat naik' }, ...(o.sejarah || [])] });
    db.eviden = [
      E({ nama_fail: 'Laporan_Bengkel_Literasi_T1.pdf', jenis: 'application/pdf', saiz: 482133, kategori: 'Laporan Aktiviti', tugasan_id: 'T-010', aktiviti_id: 'AK-002', tarikh_muat_naik: t0(-29), status_semakan: 'Disahkan', komen_pgb: 'Laporan lengkap dan tersusun.', sejarah: [{ masa: t0(-27), oleh: 'U-PGB', tindakan: 'Disahkan' }] }),
      E({ nama_fail: 'Minit_Mesyuarat_JK_PSS_3.docx', jenis: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', saiz: 88210, kategori: 'Minit Mesyuarat', tugasan_id: 'T-006', tarikh_muat_naik: t0(-1), status_semakan: 'Belum Disemak' }),
      E({ nama_fail: 'Rekod_NILAM_Tingkatan2.xlsx', jenis: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', saiz: 35400, kategori: 'Rekod NILAM', tugasan_id: 'T-005', tarikh_muat_naik: t0(-2), status_semakan: 'Belum Disemak' }),
      E({ nama_fail: 'Gambar_Kempen_1Murid1Buku.jpg', jenis: 'image/jpeg', saiz: 1250000, kategori: 'Gambar Aktiviti', tugasan_id: 'T-015', aktiviti_id: 'AK-005', tarikh_muat_naik: t0(-18), status_semakan: 'Belum Disemak' }),
      E({ nama_fail: 'Senarai_Stok_Opname_RakA-E.xlsx', jenis: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', saiz: 64200, kategori: 'Rekod Koleksi & Inventori', tugasan_id: 'T-004', tarikh_muat_naik: t0(-6), status_semakan: 'Perlu Pembetulan', komen_pgb: 'Rak F belum disenaraikan.', sejarah: [{ masa: t0(-5), oleh: 'U-PGB', tindakan: 'Perlu Pembetulan' }] }),
    ];
    db.semakan_eviden = [
      { id: id('SE'), ...base(), eviden_id: db.eviden[0].id, keputusan: 'Disahkan', komen: 'Laporan lengkap dan tersusun.', oleh: 'U-PGB', masa: t0(-27) },
      { id: id('SE'), ...base(), eviden_id: db.eviden[4].id, keputusan: 'Perlu Pembetulan', komen: 'Rak F belum disenaraikan.', oleh: 'U-PGB', masa: t0(-5) },
    ];

    // ---------- KPI (instrumen cadangan, boleh dikonfigurasi — bukan standard rasmi KPM) ----------
    db.domain_kpi = [
      ['D1', 'Kepimpinan dan Perancangan Strategik', 20], ['D2', 'Pelaksanaan Tugas GPM', 20], ['D3', 'Pengurusan Sumber dan Koleksi', 15],
      ['D4', 'Program Literasi dan NILAM', 15], ['D5', 'Penggunaan dan Impak PSS', 20], ['D6', 'Inovasi dan Penambahbaikan', 10],
    ].map(([did, nama, pemberat], i) => ({ id: did, ...base(), nama, pemberat, susunan: i + 1 }));
    db.indikator_kpi = [
      ['D1', 'Pelan strategik PSS disediakan dan dikemas kini', 100, 60, '%', 'manual'], ['D1', 'Mesyuarat Jawatankuasa PSS dilaksanakan', 4, 3, 'kali', 'manual'],
      ['D2', 'Kadar penyelesaian tugasan', 90, null, '%', 'auto:kadar_siap'], ['D2', 'Tugasan disiapkan dalam tempoh', 85, null, '%', 'auto:dalam_tempoh'],
      ['D3', 'Koleksi dikatalog secara digital', 100, 72, '%', 'manual'], ['D3', 'Stok opname dilaksanakan', 2, 1, 'kali', 'manual'],
      ['D4', 'Purata bacaan NILAM sebulan bagi setiap murid', 4, null, 'buah', 'auto:nilam'], ['D4', 'Program literasi dilaksanakan', 6, 5, 'program', 'manual'],
      ['D5', 'Purata pengunjung PSS sebulan', 1200, null, 'orang', 'auto:pengunjung'], ['D5', 'Pinjaman bahan sebulan', 800, null, 'naskhah', 'auto:pinjaman'],
      ['D6', 'Inovasi PSS dihasilkan', 2, 1, 'inovasi', 'manual'], ['D6', 'Penyertaan pertandingan berkaitan PSS', 2, 1, 'kali', 'manual'],
    ].map(([domain_id, nama, sasaran, pencapaian, unit, sumber]) => ({ id: id('IN'), ...base(), domain_id, nama, sasaran, pencapaian, unit, sumber }));
    db.skor_kpi = [[-6, 58.2], [-5, 60.5], [-4, 61.8], [-3, 64.9], [-2, 63.7], [-1, 66.4]]
      .map(([m, skor]) => ({ id: id('SK'), ...base(), bulan: M(m), skor, disahkan: true, disahkan_oleh: 'U-PGB', tarikh_sah: tambahHari(-1, M(m + 1) + '-01') }));

    // ---------- Sejarah peringatan ----------
    const P = (tid, peringkat, saluran, n, status = 'SIMULASI') => ({
      id: id('PG'), ...base(), tugasan_id: tid, peringkat, saluran, penerima_id: saluran === 'sistem' ? 'U-PGB' : 'U-GPM',
      penerima: saluran === 'whatsapp' ? sembunyiTel('+60100000002') : saluran === 'emel' ? sembunyiEmel('gpm@demo.ailibtrack.my') : 'PGB',
      status, masa: t0(n, 8), mesej: '(Mesej sejarah Data Demonstrasi)', kunci_unik: `${tid}:${peringkat}:${saluran}`,
    });
    const at = (id_) => db.tugasan.find(x => x.id === id_).tarikh_akhir;
    const off = (tid, k) => bezaHari(hariIni(), at(tid)) + k;
    db.peringatan = [
      P('T-001', 'AWAL', 'emel', off('T-001', -3)), P('T-001', 'HARI_AKHIR', 'whatsapp', off('T-001', 0)), P('T-001', 'HARI_AKHIR', 'emel', off('T-001', 0)),
      P('T-001', 'LEWAT3', 'whatsapp', off('T-001', 3)), P('T-001', 'LEWAT7', 'whatsapp', off('T-001', 7)), P('T-001', 'LEWAT7', 'emel', off('T-001', 7)),
      P('T-002', 'AWAL', 'emel', off('T-002', -3)), P('T-002', 'HARI_AKHIR', 'whatsapp', off('T-002', 0)), P('T-002', 'HARI_AKHIR', 'emel', off('T-002', 0)), P('T-002', 'LEWAT3', 'whatsapp', off('T-002', 3)),
      P('T-003', 'AWAL', 'emel', off('T-003', -3)), P('T-003', 'HARI_AKHIR', 'whatsapp', off('T-003', 0)), P('T-003', 'HARI_AKHIR', 'emel', off('T-003', 0)),
      P('T-004', 'AWAL', 'emel', off('T-004', -3)),
      P('T-005', 'AWAL', 'emel', off('T-005', -3)),
    ];
    db.respons_whatsapp = [
      { id: id('RW'), ...base(), tugasan_id: 'T-002', peringatan_id: db.peringatan[9].id, respons: 'DALAM PROSES', catatan: 'Kemasukan data berterusan bersama pengawas.', anggaran_siap: D(7), pengguna_id: 'U-GPM', saluran: 'whatsapp', masa: t0(off('T-002', 3), 13) },
      { id: id('RW'), ...base(), tugasan_id: 'T-004', peringatan_id: null, respons: 'PERLU BANTUAN', catatan: 'Perlu tambahan pengawas untuk menyemak rak F.', pengguna_id: 'U-GPM', saluran: 'whatsapp', masa: t0(-2, 15) },
    ];
    db.persetujuan_notifikasi = [
      ['U-GPM', 'whatsapp'], ['U-GPM', 'emel'], ['U-PGB', 'whatsapp'], ['U-PGB', 'emel'], ['U-GPM2', 'whatsapp'], ['U-GPM2', 'emel'],
    ].map(([pengguna_id, saluran]) => ({ id: id('PN'), ...base(pengguna_id.endsWith('2') ? S2 : S1), pengguna_id, saluran, setuju: true, tarikh: t0(-120), kaedah: 'Borang persetujuan dalam sistem' }));

    // ---------- 3 cadangan intervensi ----------
    db.intervensi = [
      {
        id: 'IV-D01', ...base(), tugasan_id: 'T-001', isu: 'Pelan Strategik PSS 2027 lewat melebihi 14 hari.', bukti: 'Lewat 16 hari; 6 peringatan telah dihantar; catatan GPM: menunggu input jawatankuasa.',
        cadangan_ai: 'Adakan sesi bimbingan bersemuka bersama GPM dan wakil jawatankuasa; tetapkan tarikh akhir baharu yang realistik; agihkan analisis SWOT kepada ahli jawatankuasa.',
        objektif: 'Pelan strategik dimuktamadkan dalam tempoh 14 hari.', tindakan: '', pegawai_id: 'U-GPM', tarikh_pelaksanaan: null, tarikh_susulan: null, sasaran: 'Kemajuan 100% dan disahkan PGB',
        status: 'Menunggu Kelulusan PGB', sumber: 'STRATEGI AI', penilaian: '',
      },
      {
        id: 'IV-D02', ...base(), tugasan_id: 'T-002', isu: 'Kemas kini katalog koleksi tertangguh akibat kekangan masa GPM.', bukti: 'Lewat 10 hari; respons GPM: DALAM PROSES; catatan: tugas guru ganti.',
        cadangan_ai: 'Libatkan pengawas PSS dalam kemasukan data; kurangkan beban guru ganti GPM selama 2 minggu.', objektif: 'Kemajuan katalog mencapai 80% dalam 2 minggu.',
        tindakan: 'Dua pengawas PSS ditugaskan membantu kemasukan data setiap waktu rehat; jadual guru ganti GPM dikurangkan.', pegawai_id: 'U-GPM',
        tarikh_pelaksanaan: D(-4), tarikh_susulan: D(3), sasaran: 'Kemajuan 80%', status: 'Sedang Dilaksanakan', sumber: 'STRATEGI AI', diluluskan_oleh: 'U-PGB', tarikh_lulus: D(-4),
        snapshot_sebelum: { kadar: 35, tertangguh: 6, kemajuan_tugasan: 30, masa: t0(-4) }, penilaian: '',
      },
      {
        id: 'IV-D03', ...base(), tugasan_id: 'T-011', isu: 'Laporan Penggunaan PSS Suku Kedua lewat diserahkan.', bukti: 'Lewat 9 hari pada suku sebelumnya.',
        cadangan_ai: 'Sediakan templat laporan berstruktur dan jadual penyerahan berperingkat.', objektif: 'Laporan suku ketiga diserahkan mengikut tarikh.',
        tindakan: 'Templat laporan suku tahunan disediakan oleh URUS AI; semakan draf 5 hari sebelum tarikh akhir.', pegawai_id: 'U-GPM', tarikh_pelaksanaan: D(-55), tarikh_susulan: D(-20),
        sasaran: 'Laporan suku ketiga tepat masa', status: 'Selesai', sumber: 'STRATEGI AI', diluluskan_oleh: 'U-PGB', tarikh_lulus: D(-55),
        snapshot_sebelum: { kadar: 28, tertangguh: 4, kemajuan_tugasan: 0, masa: t0(-55) }, penilaian: 'Laporan suku ketiga diserahkan 1 hari lebih awal. Intervensi berkesan.',
      },
    ];
    db.sesi_bimbingan = [
      { id: id('SB'), ...base(), intervensi_id: 'IV-D02', tugasan_id: 'T-002', perkara: 'Strategi kemasukan data katalog bersama pengawas PSS', objektif: 'Mempercepat kemajuan katalog', tarikh: D(-3), status: 'Selesai', hasil: 'Jadual kerja pengawas dipersetujui.', dimohon_oleh: 'U-PGB' },
      { id: id('SB'), ...base(), intervensi_id: null, tugasan_id: 'T-004', perkara: 'Perlu tambahan pengawas untuk menyemak rak F', objektif: '', tarikh: null, status: 'Permohonan Baharu', hasil: '', dimohon_oleh: 'U-GPM' },
    ];

    db.aktiviti_agen = [
      { id: id('AG'), ...base(), agen: 'PANTAU AI', alat: 'imbas_tugasan', masa: t0(-1, 7), sebab: 'Imbasan harian berjadual', data_digunakan: 'Jadual tugasan (20 rekod)', keputusan: '4 tugasan tertangguh dikesan; 2 peringatan dijana.', status_kelulusan: 'Tidak Perlu', ralat: null },
      { id: id('AG'), ...base(), agen: 'URUS AI', alat: 'semak_kelengkapan_eviden', masa: t0(-1, 7), sebab: 'Semakan harian dokumentasi', data_digunakan: 'aktiviti_pss, eviden', keputusan: 'Tiada isu baharu.', status_kelulusan: 'Tidak Perlu', ralat: null },
      { id: id('AG'), ...base(), agen: 'STRATEGI AI', alat: 'cadang_intervensi', masa: t0(-2, 10), sebab: 'Tugasan T-001 lewat melebihi 14 hari', data_digunakan: 'tugasan T-001, peringatan, catatan GPM', keputusan: 'Cadangan intervensi IV-D01 dihantar kepada PGB.', status_kelulusan: 'Menunggu Kelulusan PGB', ralat: null },
    ];
    db.notifikasi = [
      { id: id('NF'), ...base(), peranan: 'PGB', pengguna_id: null, tajuk: 'Cadangan intervensi baharu', mesej: 'STRATEGI AI mencadangkan intervensi bagi "Sediakan Pelan Strategik PSS 2027".', sumber: 'STRATEGI AI', pautan: '#/bimbingan', dibaca: false },
      { id: id('NF'), ...base(), peranan: 'PGB', pengguna_id: null, tajuk: 'Permohonan bantuan GPM', mesej: 'GPM memohon bantuan bagi "Stok opname buku fiksyen".', sumber: 'PANTAU AI', pautan: '#/bimbingan', dibaca: false },
    ];
    db.log_audit = [
      { id: id('LA'), sekolah_id: S1, pengguna_id: 'U-ADM', nama: 'Cik Nurul Aina binti Zakaria', peranan: 'ADMIN', tindakan: 'Data demonstrasi dijana', butiran: 'Pangkalan data tempatan dimulakan dengan Data Demonstrasi.', masa: now },
    ];
    db.tetapan = [{ id: 'TP-S1', sekolah_id: S1, ...JSON.parse(JSON.stringify(Config.DEFAULT)) }, { id: 'TP-S2', sekolah_id: S2, ...JSON.parse(JSON.stringify(Config.DEFAULT)) }];
    // ---------- Modul 4 bahagian (contoh yang boleh disunting — bukan dokumen rasmi KPM) ----------
    const Y = String(new Date().getFullYear());
    db.deskripsi_tugas = [
      ['Pengurusan dan Pentadbiran', 'Merancang Takwim dan Pelan Strategik PSS', 'Menyediakan perancangan tahunan, takwim aktiviti dan anggaran perbelanjaan PSS untuk kelulusan Pengetua.', 'Tahunan'],
      ['Pengurusan dan Pentadbiran', 'Setiausaha Jawatankuasa PSS', 'Mengurus mesyuarat jawatankuasa, menyediakan minit dan memantau tindakan susulan.', 'Setiap penggal'],
      ['Pengurusan dan Pentadbiran', 'Mengurus Fail dan Dokumentasi PSS', 'Mengemas kini fail pengurusan, surat lantikan, laporan aktiviti dan eviden.', 'Berterusan'],
      ['Pengurusan dan Pentadbiran', 'Melatih dan Menyelia Pengawas PSS', 'Merancang jadual bertugas dan latihan pengawas PSS.', 'Setiap penggal'],
      ['Organisasi Bahan', 'Perolehan Bahan', 'Merancang dan melaksanakan perolehan buku dan bahan bukan buku mengikut peruntukan SUWA, PCG dan Yuran Khas.', 'Tahunan'],
      ['Organisasi Bahan', 'Proses Teknik Bahan', 'Mengkatalog, mengelas (DDC), melabel dan menyampul bahan sebelum diedarkan ke rak.', 'Berterusan'],
      ['Organisasi Bahan', 'Inventori dan Stok Opname', 'Melaksanakan stok opname, merekod bahan rosak/hilang dan memproses pelupusan serta hapus kira.', 'Tahunan'],
      ['Program Galakan Membaca', 'Penyelaras Program NILAM', 'Memantau rekod bacaan murid, menganalisis statistik dan menguruskan penganugerahan NILAM.', 'Bulanan'],
      ['Program Galakan Membaca', 'Kempen dan Aktiviti Galakan Membaca', 'Merancang kempen membaca dan memperkenalkan teknik bacaan kepada murid.', 'Setiap penggal'],
      ['Literasi Maklumat', 'Aktiviti Literasi Maklumat', 'Menganjurkan bengkel dan aktiviti untuk membina kemahiran mencari, menilai dan menggunakan maklumat.', 'Setiap penggal'],
      ['Literasi Maklumat', 'Kelas Kemahiran Maklumat', 'Mengajar kelas kemahiran maklumat (penggunaan katalog, DDC, sumber digital, etika maklumat).', 'Mingguan'],
    ].map(([bidang, tugas, butiran, kekerapan]) => ({ id: id('DT'), ...base(), bidang, tugas, butiran, kekerapan }));

    db.fail_kuasa = [
      ['Surat Lantikan', 'Lantikan Guru Perpustakaan dan Media', `SMKSP/PSS/100-1/1 (${Y})`, D(-300), 'Pengetua', 'Encik Mohd Faizal bin Ismail', D(65), 'Lantikan bagi tahun semasa.'],
      ['Surat Perwakilan Kuasa', 'Perwakilan kuasa pengurusan perolehan bahan PSS', `SMKSP/PSS/100-1/2 (${Y})`, D(-280), 'Pengetua', 'Guru Perpustakaan dan Media', D(85), ''],
      ['Surat Perwakilan Kuasa', 'Perwakilan kuasa menandatangani borang pinjaman antara perpustakaan', `SMKSP/PSS/100-1/3 (${Y})`, D(-280), 'Pengetua', 'Guru Perpustakaan dan Media', D(20), 'Hampir tamat — perlu diperbaharui.'],
      ['Surat Lantikan', 'Lantikan Jawatankuasa Pusat Sumber Sekolah', `SMKSP/PSS/100-1/4 (${Y})`, D(-290), 'Pengetua', 'Ahli Jawatankuasa PSS', D(75), ''],
      ['Pekeliling / Surat Siaran', 'Garis panduan pengurusan Pusat Sumber Sekolah', 'Rujukan pekeliling semasa', D(-700), 'Bahagian Sumber dan Teknologi Pendidikan', 'Semua sekolah', null, 'Simpan salinan terkini.'],
      ['Surat Lantikan', 'Lantikan Pengawas PSS', `SMKSP/PSS/100-1/6 (${Y - 1})`, D(-400), 'Pengetua', 'Pengawas PSS', D(-35), 'Tamat tempoh — sediakan lantikan baharu.'],
    ].map(([jenis, tajuk, no_rujukan, tarikh, dikeluarkan_oleh, kepada, tarikh_tamat, catatan]) => ({ id: id('FK'), ...base(), jenis, tajuk, no_rujukan, tarikh, dikeluarkan_oleh, kepada, tarikh_tamat, catatan }));

    db.rubrik_pss = [
      ['Pengurusan dan Pentadbiran', 'Perancangan strategik dan takwim PSS disediakan dan diluluskan', 4, 'Pelan strategik & takwim'],
      ['Pengurusan dan Pentadbiran', 'Jawatankuasa PSS bermesyuarat sekurang-kurangnya 3 kali setahun', 4, 'Minit mesyuarat'],
      ['Pengurusan dan Pentadbiran', 'Fail pengurusan dan dokumentasi lengkap serta dikemas kini', 3, 'Fail kuasa, laporan aktiviti'],
      ['Organisasi Bahan', 'Koleksi mencukupi dan seimbang mengikut kelas DDC', 3, 'Statistik koleksi DDC'],
      ['Organisasi Bahan', 'Bahan diproses teknik sepenuhnya sebelum diedarkan', 4, 'Rekod proses teknik'],
      ['Organisasi Bahan', 'Stok opname, pelupusan dan hapus kira dilaksanakan', 2, 'Rekod inventori'],
      ['Program Galakan Membaca', 'Program NILAM dipantau dan direkod setiap bulan', 4, 'Rekod NILAM'],
      ['Program Galakan Membaca', 'Kempen dan aktiviti galakan membaca dilaksanakan secara berkala', 4, 'Laporan aktiviti'],
      ['Literasi Maklumat', 'Kelas kemahiran maklumat dilaksanakan mengikut jadual', 3, 'Rekod kelas'],
      ['Literasi Maklumat', 'Aktiviti literasi maklumat dan digital dianjurkan', 3, 'Laporan bengkel'],
      ['Kemudahan Fizikal dan ICT', 'Ruang PSS kondusif, selamat dan mesra pengguna', 4, 'Gambar ruang'],
      ['Kemudahan Fizikal dan ICT', 'Sistem automasi / katalog dalam talian digunakan', 3, 'Paparan sistem'],
    ].map(([domain, kriteria, skor, eviden]) => ({ id: id('RB'), ...base(), domain, kriteria, skor, eviden, catatan: '' }));

    db.pelupusan = [
      ['Pelupusan', D(-60), 'Bukan Fiksyen', 120, 'Usang / maklumat lapuk', 'Sumbangan', 'Selesai', 480],
      ['Pelupusan', D(-8), 'Majalah dan Akhbar', 85, 'Rosak', 'Jualan sisa', 'Menunggu Kelulusan PGB', 60],
      ['Hapus Kira', D(-45), 'Fiksyen Bahasa Melayu', 18, 'Hilang (stok opname)', '—', 'Diluluskan', 270],
      ['Hapus Kira', D(-5), 'Bahan Audio Visual', 6, 'Tidak boleh dimainkan', '—', 'Menunggu Kelulusan PGB', 150],
    ].map(([jenis, tarikh, kategori, bil_item, sebab, kaedah, status, nilai_rm], i) => ({ id: id('PL'), ...base(), jenis, no_rujukan: `${jenis === 'Pelupusan' ? 'PLP' : 'HK'}/${Y}/${String(i + 1).padStart(3, '0')}`, tarikh, kategori, bil_item, sebab, kaedah, status, nilai_rm }));

    db.koleksi_ddc = [['000', 'Karya Am', 380], ['100', 'Falsafah dan Psikologi', 290], ['200', 'Agama', 520], ['300', 'Sains Sosial', 1480], ['400', 'Bahasa', 760],
      ['500', 'Sains Tulen dan Matematik', 1290], ['600', 'Teknologi (Sains Gunaan)', 1050], ['700', 'Kesenian dan Rekreasi', 560], ['800', 'Kesusasteraan (termasuk fiksyen)', 5420], ['900', 'Sejarah dan Geografi', 1050]]
      .map(([kelas, nama, bil]) => ({ id: id('DDC'), ...base(), kelas, nama, bil }));

    db.perolehan = [
      ['SUWA', 'Buku', D(-70), 'Buku fiksyen dan bukan fiksyen Bahasa Melayu', 'Pembekal Buku Ilmu Sdn. Bhd.', 180, 4320, 'Diterima'],
      ['PCG', 'Buku', D(-40), 'Buku rujukan sains dan matematik', 'Kedai Buku Cendekia', 95, 3150, 'Diterima'],
      ['PCG', 'Bukan Buku', D(-30), 'Peta, carta dan kit bahan bantu mengajar', 'Syarikat BBM Pintar', 24, 1680, 'Diterima'],
      ['Yuran Khas', 'Bukan Buku', D(-20), 'Langganan majalah dan akhbar', 'Agensi Majalah Bestari', 12, 960, 'Diterima'],
      ['Yuran Khas', 'Audio Visual', D(-12), 'Video dokumentari pendidikan (lesen digital)', 'Media Edu Sdn. Bhd.', 15, 750, 'Dipesan'],
      ['SUWA', 'Buku', D(15), 'Buku bahasa Inggeris untuk program bacaan', '—', 120, 2900, 'Dirancang'],
    ].map(([sumber, jenis, tarikh, perihal, pembekal, bil_item, jumlah_rm, status]) => ({ id: id('PO'), ...base(), sumber, jenis, tarikh, perihal, pembekal, bil_item, jumlah_rm, status }));

    db.proses_teknik = [
      ['Buku', 'Buku fiksyen BM (perolehan SUWA)', D(-68), 180, 5],
      ['Buku', 'Buku rujukan sains & matematik (PCG)', D(-38), 95, 3],
      ['Buku', 'Sumbangan Kempen 1 Murid 1 Buku', D(-18), 260, 1],
      ['Bukan Buku', 'Peta, carta dan kit BBM (PCG)', D(-28), 24, 4],
      ['Bukan Buku', 'Majalah dan akhbar (Yuran Khas)', D(-18), 12, 2],
      ['Audio Visual', 'CD / DVD pendidikan sumbangan PPD', D(-50), 20, 5],
    ].map(([jenis, perihal, tarikh_terima, bil_item, peringkat]) => ({ id: id('PT'), ...base(), jenis, perihal, tarikh_terima, bil_item, peringkat, catatan: '' }));

    db.anugerah_nilam = [
      ['Gangsa', '1 Amanah', 9], ['Gangsa', '2 Bestari', 7], ['Perak', '1 Bestari', 6], ['Perak', '3 Amanah', 5],
      ['Emas', '2 Amanah', 4], ['Emas', '4 Amanah', 2], ['Nilam', '5 Amanah', 1],
    ].map(([tahap, kelas, bil_murid]) => ({ id: id('AN'), ...base(), tahun: Y, tahap, kelas, bil_murid, tarikh_majlis: D(30), catatan: 'Penganugerahan peringkat sekolah' }));

    db.teknik_bacaan = [
      ['Bacaan Senyap Berjadual (SSR)', '1 Amanah, 1 Bestari', D(-40), 12, 67, 'Tinggi'],
      ['Bacaan Berpasangan', '2 Bestari', D(-25), 6, 32, 'Sederhana'],
      ['Bacaan Berpandu', '4 Amanah, 5 Amanah', D(-15), 4, 61, 'Tinggi'],
      ['Bicara Buku (Book Talk)', 'Tingkatan 2 dan 4', D(-40), 3, 60, 'Tinggi'],
      ['Peta Minda Bacaan', '3 Amanah', D(5), 0, 0, null],
    ].map(([teknik, sasaran, tarikh, bil_sesi, bil_murid, keberkesanan]) => ({ id: id('TB'), ...base(), teknik, sasaran, tarikh, bil_sesi, bil_murid, keberkesanan, catatan: '' }));

    // Sejarah NILAM 4 bulan lebih awal (id tetap supaya boleh ditambah ke awan tanpa pertindihan)
    [[-5, .62], [-4, .7], [-3, .81], [-2, .9]].forEach(([m, f]) => kelas.forEach(([k, bil], i) => db.program_nilam.push({ id: `NL-H${-m}${i}`, ...base(), kelas: k, bil_murid: bil, bulan: M(m), jumlah_bacaan: Math.round(bacaan[i][0] * f + (i % 3) * 4), sasaran_per_murid: 4 })));

    db.kelas_maklumat = [
      [D(-30), '1 Amanah', 'Mengenali PSS dan perkhidmatannya', 34, 'Selesai'],
      [D(-23), '1 Bestari', 'Sistem Pengelasan Dewey (DDC)', 33, 'Selesai'],
      [D(-16), '2 Amanah', 'Mencari bahan melalui katalog dalam talian (OPAC)', 35, 'Selesai'],
      [D(-9), '3 Amanah', 'Menilai kesahihan sumber maklumat digital', 34, 'Selesai'],
      [D(-2), '4 Amanah', 'Etika maklumat: plagiarisme dan hak cipta', 30, 'Selesai'],
      [D(5), '2 Bestari', 'Sistem Pengelasan Dewey (DDC)', null, 'Dijadualkan'],
      [D(12), '5 Amanah', 'Menulis rujukan dan petikan (sitasi)', null, 'Dijadualkan'],
    ].map(([tarikh, kelas, topik, bil_murid, status]) => ({ id: id('KM'), ...base(), tarikh, kelas, topik, bil_murid, status, guru: 'Encik Mohd Faizal bin Ismail', catatan: '' }));

    return db;
  },
};
