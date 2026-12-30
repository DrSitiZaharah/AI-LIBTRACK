'use strict';
/* AI-LIBTRACK — Penjanaan Laporan Pintar (10 jenis) + eksport PDF & Excel.
   Setiap laporan memaparkan tarikh penjanaan, sumber data dan status pengesahan. */

const JENIS_LAPORAN = [
  ['mingguan', 'Laporan Pemantauan Mingguan', 'calendar-check'],
  ['bulanan', 'Laporan Tugasan GPM Bulanan', 'list-checks'],
  ['aktiviti', 'Laporan Aktiviti PSS', 'library'],
  ['eviden', 'Laporan Eviden', 'folder-open'],
  ['kpi', 'Laporan KPI', 'gauge'],
  ['tertangguh', 'Laporan Tugasan Tertangguh', 'alarm-clock'],
  ['peringatan', 'Laporan Peringatan WhatsApp dan E-mel', 'message-circle'],
  ['intervensi', 'Laporan Bimbingan dan Intervensi', 'handshake'],
  ['tahunan', 'Laporan Prestasi Tahunan', 'trophy'],
  ['eksekutif', 'Laporan Eksekutif Pengetua', 'briefcase'],
  ['bahan-buku', 'Laporan Bahan: Buku', 'book'],
  ['bahan-bukan-buku', 'Laporan Bahan: Bukan Buku', 'newspaper'],
  ['bahan-av', 'Laporan Bahan: Audio Visual', 'disc-3'],
];

const Laporan = {
  jana(jenis) {
    const tajuk = JENIS_LAPORAN.find(j => j[0] === jenis)[1];
    const sek = DB.raw('sekolah').find(s => s.id === Auth.sekolahId());
    const L = { jenis, tajuk, sekolah: sek ? sek.nama : '', tarikh_jana: new Date().toISOString(), oleh: Auth.user.nama, ringkasan: [], kolum: [], baris: [], sumber: '' };
    const T = DB.q('tugasan');
    const tr = t => [t.id, t.nama, t.kategori, fmtT(t.tarikh_akhir), t.status, `${t.kemajuan}%`, Tugas.lewat(t) ? `${Tugas.lewat(t)} hari` : '-'];
    const kolT = ['ID', 'Tugasan', 'Kategori', 'Tarikh Akhir', 'Status', 'Kemajuan', 'Kelewatan'];

    if (jenis === 'mingguan') {
      const r = PANTAU.ringkasanMingguan();
      L.sumber = 'peringatan, respons_whatsapp, tugasan';
      L.ringkasan = [`Tempoh: ${r.tempoh}.`, `${r.peringatan} peringatan direkodkan (${r.whatsapp} WhatsApp, ${r.emel} e-mel).`, `${r.respons} respons GPM diterima.`, `${r.tertangguh.length} tugasan tertangguh pada tarikh laporan.`];
      L.kolum = kolT; L.baris = Tugas.tertangguh().map(tr);
    } else if (jenis === 'bulanan') {
      const m = bulanIni(), awal = m + '-01', akhir = tambahHari(-1, tambahBulan(1, m) + '-01');
      const rows = T.filter(t => t.tarikh_mula <= akhir && (t.tarikh_akhir >= awal || Tugas.aktif(t)));
      L.sumber = 'tugasan, kemajuan_tugasan';
      L.ringkasan = [`Bulan: ${fmtBulan(m)}.`, `${rows.length} tugasan aktif atau bertarikh akhir dalam bulan ini.`, `${rows.filter(t => t.status === 'Selesai dan Disahkan').length} selesai dan disahkan; ${rows.filter(t => Tugas.lewat(t)).length} tertangguh.`];
      L.kolum = kolT; L.baris = rows.map(tr);
    } else if (jenis === 'aktiviti') {
      const a = DB.q('aktiviti_pss').sort((x, y) => (x.tarikh || '').localeCompare(y.tarikh || ''));
      L.sumber = 'aktiviti_pss, eviden';
      L.ringkasan = [`${a.length} aktiviti PSS direkodkan; ${a.filter(x => x.status === 'Selesai').length} selesai, ${a.filter(x => x.status === 'Dirancang').length} dirancang.`, `${a.filter(x => x.status === 'Selesai' && !x.laporan_lengkap).length} aktiviti selesai belum mempunyai laporan lengkap.`];
      L.kolum = ['ID', 'Aktiviti', 'Tarikh', 'Tempat', 'Peserta', 'Status', 'Laporan'];
      L.baris = a.map(x => [x.id, x.nama, fmtT(x.tarikh), x.tempat || TIADA, x.bil_peserta ?? TIADA, x.status, x.laporan_lengkap ? 'Lengkap' : 'Belum lengkap']);
    } else if (jenis === 'eviden') {
      const e = DB.q('eviden');
      L.sumber = 'eviden, semakan_eviden';
      L.ringkasan = [`${e.length} eviden direkodkan.`, ...['Disahkan', 'Belum Disemak', 'Perlu Pembetulan'].map(s => `${s}: ${e.filter(x => x.status_semakan === s).length}.`)];
      L.kolum = ['ID', 'Nama Fail', 'Kategori', 'Pemilik', 'Tarikh', 'Status', 'Komen PGB'];
      L.baris = e.map(x => [x.id, x.nama_fail, x.kategori, namaPengguna(x.pemilik_id), fmtT((x.tarikh_muat_naik || '').slice(0, 10)), x.status_semakan, x.komen_pgb || '-']);
    } else if (jenis === 'kpi') {
      const k = KPI.kira();
      L.sumber = 'domain_kpi, indikator_kpi, tugasan, program_nilam, pinjaman';
      L.ringkasan = [`Skor keseluruhan: ${k.skor}% (${k.tahap}).`, `Formula: Skor Keseluruhan = Σ (Skor Domain × Pemberat / 100). Jumlah pemberat: ${k.jumlahPemberat}%.`, 'Nota: Instrumen KPI ini ialah cadangan inovasi yang boleh dikonfigurasi, bukan standard rasmi KPM.', ...STRATEGI.cadanganKPI()];
      L.kolum = ['Domain', 'Pemberat', 'Skor Domain', 'Sumbangan Berwajaran'];
      L.baris = k.domains.map(d => [d.nama, `${d.pemberat}%`, d.skor, d.wajaran]);
    } else if (jenis === 'tertangguh') {
      const t = Tugas.tertangguh().sort((a, b) => Tugas.lewat(b) - Tugas.lewat(a));
      L.sumber = 'tugasan, peringatan, respons_whatsapp';
      L.ringkasan = [`${t.length} tugasan tertangguh.`, ...t.map(x => `${x.id}: sebab direkodkan — ${x.catatan_gpm || 'tiada sebab direkodkan'}.`)];
      L.kolum = [...kolT, 'Peringatan'];
      L.baris = t.map(x => [...tr(x), DB.q('peringatan', p => p.tugasan_id === x.id).length]);
    } else if (jenis === 'peringatan') {
      const p = DB.q('peringatan').sort((a, b) => b.masa.localeCompare(a.masa));
      L.sumber = 'peringatan, respons_whatsapp, persetujuan_notifikasi';
      L.ringkasan = [`${p.length} rekod peringatan.`, `WhatsApp: ${p.filter(x => x.saluran === 'whatsapp').length}; E-mel: ${p.filter(x => x.saluran === 'emel').length}; Laporan sistem: ${p.filter(x => x.saluran === 'sistem').length}.`,
        `Status: ${[...new Set(p.map(x => x.status))].map(s => `${s} (${p.filter(x => x.status === s).length})`).join(', ')}.`, `${DB.q('respons_whatsapp').length} respons GPM direkodkan.`];
      L.kolum = ['Masa', 'Tugasan', 'Peringkat', 'Saluran', 'Penerima', 'Status'];
      L.baris = p.map(x => [fmtMasa(x.masa), x.tugasan_id, NAMA_PERINGKAT[x.peringkat] || x.peringkat, x.saluran, x.penerima, x.status]);
    } else if (jenis === 'intervensi') {
      const iv = DB.q('intervensi'), sb = DB.q('sesi_bimbingan');
      L.sumber = 'intervensi, sesi_bimbingan';
      L.ringkasan = [`${iv.length} intervensi; ${sb.length} sesi bimbingan/permohonan.`, ...iv.filter(i => i.penilaian || i.penilaian_ai).map(i => `${i.id}: ${i.penilaian || i.penilaian_ai}`)];
      L.kolum = ['ID', 'Tugasan', 'Isu', 'Tindakan Diluluskan', 'Tarikh Susulan', 'Status'];
      L.baris = iv.map(i => [i.id, i.tugasan_id || '-', i.isu, i.tindakan || '(belum diluluskan)', fmtT(i.tarikh_susulan), i.status]);
    } else if (jenis === 'tahunan') {
      const y = String(today0().getFullYear());
      const ty = T.filter(t => t.tarikh_akhir.startsWith(y) || t.tarikh_mula.startsWith(y));
      const k = KPI.kira();
      const nilam = DB.q('program_nilam', n => n.bulan.startsWith(y)).reduce((s, n) => s + n.jumlah_bacaan, 0);
      L.sumber = 'tugasan, aktiviti_pss, skor_kpi, program_nilam, pinjaman, intervensi';
      L.ringkasan = [`Tahun ${y}.`, `${ty.length} tugasan; ${ty.filter(t => t.status === 'Selesai dan Disahkan').length} selesai dan disahkan.`, `${DB.q('aktiviti_pss', a => (a.tarikh || '').startsWith(y)).length} aktiviti PSS.`, `Jumlah bacaan NILAM direkodkan: ${nilam}.`, `Skor KPI semasa: ${k.skor}% (${k.tahap}).`];
      L.kolum = ['Bulan', 'Skor KPI Disahkan', 'Pinjaman', 'Pengunjung'];
      const sk = DB.q('skor_kpi'), pj = DB.q('pinjaman');
      L.baris = [...new Set([...sk.map(s => s.bulan), ...pj.map(p => p.bulan)])].filter(b => b.startsWith(y)).sort().map(b => {
        const s = sk.find(x => x.bulan === b), p = pj.find(x => x.bulan === b);
        return [fmtBulan(b), s ? `${s.skor}%` : '-', p ? p.bil_pinjaman : '-', p ? p.bil_pengunjung : '-'];
      });
    } else if (jenis === 'eksekutif') {
      const r = STRATEGI.ringkasanEksekutif();
      L.sumber = 'tugasan, KPI, eviden, intervensi (analisis STRATEGI AI)';
      L.ringkasan = ['FAKTA:', ...r.fakta.map(x => '• ' + x), 'ANDAIAN (perlu disahkan):', ...(r.andaian.length ? r.andaian : ['tiada']).map(x => '• ' + x), 'CADANGAN (keputusan akhir oleh PGB):', ...r.cadangan.map(x => '• ' + x)];
      L.kolum = kolT; L.baris = Tugas.tertangguh().map(tr);
    } else if (jenis.startsWith('bahan-')) {
      Bahan.laporan(L, { 'bahan-buku': 'Buku', 'bahan-bukan-buku': 'Bukan Buku', 'bahan-av': 'Audio Visual' }[jenis]);
    }
    const sah = DB.q('laporan', l => l.jenis === jenis).sort((a, b) => b.tarikh_sah.localeCompare(a.tarikh_sah))[0];
    L.status = 'Draf — belum disahkan PGB';
    L.sah_terakhir = sah ? `Versi terakhir disahkan oleh ${namaPengguna(sah.disahkan_oleh)} pada ${fmtMasa(sah.tarikh_sah)}` : 'Belum pernah disahkan';
    L.demo = Config.demo();
    Audit.log('Laporan dijana', tajuk);
    return L;
  },

  lulus(L) {
    Auth.perlu('laporan.lulus');
    const r = DB.insert('laporan', { jenis: L.jenis, tajuk: L.tajuk, tarikh_jana: L.tarikh_jana, disahkan_oleh: Auth.user.id, tarikh_sah: new Date().toISOString(), ringkasan: L.ringkasan, bil_baris: L.baris.length });
    L.status = `Disahkan oleh ${Auth.user.nama} pada ${fmtMasa(r.tarikh_sah)}`;
    Audit.log('Laporan diluluskan', L.tajuk);
    return L;
  },

  meta(L) {
    return [['Sekolah', L.sekolah], ['Tarikh penjanaan', fmtMasa(L.tarikh_jana)], ['Dijana oleh', L.oleh], ['Sumber data', L.sumber], ['Status pengesahan', L.status], ...(L.demo ? [['Nota', 'Data Demonstrasi']] : [])];
  },

  async pdf(L) {
    await Pustaka.pdf();
    if (!window.jspdf) throw new Error('Pustaka PDF tidak dapat dimuatkan (semak sambungan internet).');
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth();
    doc.setFillColor(15, 42, 74); doc.rect(0, 0, W, 64, 'F');
    doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('AI-LIBTRACK', 40, 30);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text('Pemantauan Pintar, Pengurusan Cekap, Kepimpinan Berimpak', 40, 46);
    doc.setTextColor(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(13);
    let y = 92;
    doc.splitTextToSize(L.tajuk.toUpperCase(), W - 80).forEach(l => { doc.text(l, 40, y); y += 16; });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    this.meta(L).forEach(([k, v]) => { doc.text(`${k}: ${v}`, 40, y); y += 13; });
    y += 6; doc.setFontSize(10);
    L.ringkasan.forEach(r => doc.splitTextToSize(String(r), W - 80).forEach(l => { if (y > 780) { doc.addPage(); y = 50; } doc.text(l, 40, y); y += 13; }));
    if (L.kolum.length) {
      doc.autoTable({ startY: y + 8, head: [L.kolum], body: L.baris.map(r => r.map(String)), styles: { fontSize: 8, cellPadding: 4 }, headStyles: { fillColor: [13, 148, 136] }, margin: { left: 40, right: 40 } });
    }
    const n = doc.internal.getNumberOfPages();
    for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120); doc.text(`AI-LIBTRACK • ${L.tajuk} • Halaman ${i}/${n}`, 40, 820); }
    doc.save(`${L.tajuk.replace(/[^\w]+/g, '_')}_${hariIni()}.pdf`);
    Audit.log('Eksport PDF', L.tajuk);
  },

  async excel(L) {
    await Pustaka.excel();
    if (!window.XLSX) throw new Error('Pustaka Excel tidak dapat dimuatkan (semak sambungan internet).');
    const aoa = [['AI-LIBTRACK'], [L.tajuk], ...this.meta(L), [], ...L.ringkasan.map(r => [r]), [], L.kolum, ...L.baris];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = L.kolum.map((_, i) => ({ wch: i === 1 ? 45 : 18 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Laporan');
    XLSX.writeFile(wb, `${L.tajuk.replace(/[^\w]+/g, '_')}_${hariIni()}.xlsx`);
    Audit.log('Eksport Excel', L.tajuk);
  },

  /** Draf laporan aktiviti (URUS AI) ditukar kepada format laporan biasa untuk eksport. */
  dariDraf(d) {
    return {
      jenis: 'draf_aktiviti', tajuk: d.tajuk, sekolah: (DB.raw('sekolah').find(s => s.id === Auth.sekolahId()) || {}).nama, tarikh_jana: new Date().toISOString(),
      oleh: `${Auth.user.nama} (draf oleh URUS AI)`, sumber: 'aktiviti_pss, eviden', status: 'Draf — perlu semakan dan pengesahan', demo: Config.demo(),
      ringkasan: [`Bahagian bertanda "${TIADA}": ${d.kosong}. Draf ini tidak mengandungi fakta di luar data yang direkodkan.`], kolum: ['Bahagian', 'Kandungan'], baris: d.bahagian.map(([k, v]) => [k, v.teks]),
    };
  },
};
