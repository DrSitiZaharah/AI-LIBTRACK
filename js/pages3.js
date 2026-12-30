'use strict';
/* AI-LIBTRACK — Halaman (bahagian 3): modul mengikut 4 bahagian PSS
   1. Pengurusan dan Pentadbiran  2. Organisasi Bahan  3. Program Galakan Membaca  4. Literasi Maklumat
   Kandungan contoh (deskripsi tugas, rubrik) boleh disunting — bukan dokumen rasmi KPM. */

const BIDANG = ['Pengurusan dan Pentadbiran', 'Organisasi Bahan', 'Program Galakan Membaca', 'Literasi Maklumat'];
const IKON_BIDANG = ['briefcase', 'library', 'book-open', 'search'];
const JENIS_BAHAN = ['Buku', 'Bukan Buku', 'Audio Visual'];
const SUMBER_PEROLEHAN = ['SUWA', 'PCG', 'Yuran Khas', 'Sumbangan', 'Lain-lain'];
const PERINGKAT_PROSES = ['Diterima', 'Pengkatalogan', 'Pengelasan (DDC)', 'Pelabelan & Penyampulan', 'Kemasukan Sistem', 'Sedia di Rak'];
const KELAS_DDC = [['000', 'Karya Am'], ['100', 'Falsafah dan Psikologi'], ['200', 'Agama'], ['300', 'Sains Sosial'], ['400', 'Bahasa'], ['500', 'Sains Tulen dan Matematik'], ['600', 'Teknologi (Sains Gunaan)'], ['700', 'Kesenian dan Rekreasi'], ['800', 'Kesusasteraan'], ['900', 'Sejarah dan Geografi']];
const TAHAP_NILAM = ['Gangsa', 'Perak', 'Emas', 'Nilam'];
const TEKNIK_BACAAN = ['Bacaan Senyap Berjadual (SSR)', 'Bacaan Berpasangan', 'Bacaan Berpandu', 'Bacaan Lantang (Read Aloud)', 'Bicara Buku (Book Talk)', 'Peta Minda Bacaan', 'Bacaan Intensif', 'Lain-lain'];
const TOPIK_MAKLUMAT = ['Mengenali PSS dan perkhidmatannya', 'Sistem Pengelasan Dewey (DDC)', 'Mencari bahan melalui katalog dalam talian (OPAC)', 'Menilai kesahihan sumber maklumat digital', 'Etika maklumat: plagiarisme dan hak cipta', 'Menulis rujukan dan petikan (sitasi)', 'Kemahiran mencari maklumat di Internet'];
const TOPIK_PENDEK = ['Mengenali PSS', 'Sistem DDC', 'Katalog (OPAC)', 'Menilai sumber digital', 'Etika maklumat', 'Rujukan & sitasi', 'Carian Internet'];
const JENIS_KUASA = ['Surat Lantikan', 'Surat Perwakilan Kuasa', 'Pekeliling / Surat Siaran', 'Minit Mesyuarat', 'Garis Panduan', 'Lain-lain'];

const PS3 = { inventori: 'stok', statBahan: 'ddc', proses: 'Buku', perolehan: '', nilam: 'rekod', galakan: 'kempen' };
function tab3(k, v) { PS3[k] = v; App.route(); }
function tabs3(k, senarai) { return tabs(senarai, PS3[k], `tab3.bind(null,'${k}')`); }
function sunting(fn) { return btn(ic('pencil'), fn, 'icon-btn sm'); }
function rm(n) { return 'RM ' + (+n || 0).toLocaleString('ms-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function rmN(n) { return `<span class="nowrap">${rm(n)}</span>`; }
function rmB(n) { return `<span class="nowrap">RM ${Math.round(+n || 0).toLocaleString('ms-MY')}</span>`; }
function jumlah(arr, k) { return arr.reduce((s, x) => s + (+x[k] || 0), 0); }
function nf(n) { return (+n || 0).toLocaleString('ms-MY'); }
function jenisBahan(c) {
  if (c.jenis) return c.jenis;
  const k = String(c.kategori || '');
  return /audio|visual|video|\bcd\b|dvd/i.test(k) ? 'Audio Visual' : /majalah|akhbar|e-buku|digital|bahan bantu|bbm|peta|carta|kit/i.test(k) ? 'Bukan Buku' : 'Buku';
}
function bidangAktiviti(a) { return a.bidang || (/literasi|maklumat|orientasi|digital|video|pengawas/i.test(a.nama || '') ? 'Literasi Maklumat' : 'Galakan Membaca'); }
function muridSekolah() { return (DB.raw('sekolah').find(s => s.id === Auth.sekolahId()) || {}).bil_murid || 0; }

/* ---------- Borang generik: tambah / sunting / padam ---------- */
function medanBorang(r, [k, l, jenis = 'text', pil]) {
  const v = r[k] ?? '';
  if (jenis === 'area') return `<label>${l}<textarea name="${k}" maxlength="1000">${esc(v)}</textarea></label>`;
  if (jenis === 'select') return `<label>${l}<select name="${k}">${UI.pilihan(pil, String(v))}</select></label>`;
  return `<label>${l}<input type="${jenis}" name="${k}" ${jenis === 'number' ? 'min="0" step="any"' : 'maxlength="200"'} value="${esc(v)}"></label>`;
}
const BORANG = {
  deskripsi_tugas: { tajuk: 'Deskripsi Tugas', perm: 'deskripsi.urus', wajib: [['tugas', 'Tugas']],
    medan: () => [['tugas', 'Tugas'], ['bidang', 'Bidang', 'select', BIDANG], ['kekerapan', 'Kekerapan', 'select', ['Harian', 'Mingguan', 'Bulanan', 'Setiap penggal', 'Tahunan', 'Berterusan']], ['butiran', 'Butiran tugas', 'area']] },
  fail_kuasa: { tajuk: 'Dokumen Fail Kuasa', perm: 'failkuasa.urus', wajib: [['tajuk', 'Tajuk dokumen'], ['tarikh', 'Tarikh']],
    medan: () => [['tajuk', 'Tajuk dokumen'], ['jenis', 'Jenis dokumen', 'select', JENIS_KUASA], ['no_rujukan', 'No. rujukan'], ['tarikh', 'Tarikh dikeluarkan', 'date'], ['dikeluarkan_oleh', 'Dikeluarkan oleh'], ['kepada', 'Kepada'], ['tarikh_tamat', 'Tarikh tamat (jika ada)', 'date'], ['catatan', 'Catatan', 'area']],
    nota: 'Muat naik salinan imbasan dokumen di Pengurusan Eviden (kategori "Surat & Pekeliling").' },
  rubrik_pss: { tajuk: 'Kriteria Rubrik', perm: 'rubrik.isi', wajib: [['kriteria', 'Kriteria']], nombor: ['skor'],
    medan: () => [['kriteria', 'Kriteria'], ['domain', 'Domain', 'select', [...BIDANG, 'Kemudahan Fizikal dan ICT']], ['skor', 'Skor', 'select', [['0', '0 — Tiada bukti'], ['1', '1 — Sangat lemah'], ['2', '2 — Lemah'], ['3', '3 — Sederhana'], ['4', '4 — Baik'], ['5', '5 — Cemerlang']]], ['eviden', 'Eviden sokongan'], ['catatan', 'Catatan', 'area']] },
  pelupusan: { tajuk: 'Permohonan Pelupusan', perm: 'koleksi.urus', wajib: [['kategori', 'Kategori bahan'], ['bil_item', 'Bilangan item']],
    medan: () => [['kategori', 'Kategori bahan', 'select', DB.q('koleksi').map(c => c.kategori)], ['bil_item', 'Bilangan item', 'number'], ['tarikh', 'Tarikh', 'date'], ['no_rujukan', 'No. rujukan'], ['sebab', 'Sebab', 'select', ['Rosak', 'Usang / maklumat lapuk', 'Tidak relevan', 'Berlebihan (pendua)', 'Lain-lain']], ['kaedah', 'Kaedah pelupusan', 'select', ['Sumbangan', 'Jualan sisa', 'Musnah', 'Pindahan ke sekolah lain']], ['nilai_rm', 'Nilai anggaran (RM)', 'number'], ['catatan', 'Catatan', 'area']],
    lepas: (x, baru) => baru && Notif.add({ peranan: 'PGB', tajuk: `Permohonan ${x.jenis.toLowerCase()} baharu`, mesej: `${x.bil_item} item (${x.kategori}) menunggu kelulusan.`, sumber: 'Sistem', pautan: '#/inventori' }) },
  hapus_kira: { jadual: 'pelupusan', tajuk: 'Permohonan Hapus Kira', perm: 'koleksi.urus', wajib: [['kategori', 'Kategori bahan'], ['bil_item', 'Bilangan item']],
    medan: () => [['kategori', 'Kategori bahan', 'select', DB.q('koleksi').map(c => c.kategori)], ['bil_item', 'Bilangan item', 'number'], ['tarikh', 'Tarikh', 'date'], ['no_rujukan', 'No. rujukan'], ['sebab', 'Sebab', 'select', ['Hilang (stok opname)', 'Hilang semasa pinjaman', 'Tidak boleh dimainkan', 'Musnah (bencana)', 'Lain-lain']], ['nilai_rm', 'Nilai anggaran (RM)', 'number'], ['catatan', 'Catatan', 'area']],
    lepas: (x, baru) => baru && Notif.add({ peranan: 'PGB', tajuk: 'Permohonan hapus kira baharu', mesej: `${x.bil_item} item (${x.kategori}) menunggu kelulusan.`, sumber: 'Sistem', pautan: '#/inventori' }) },
  koleksi_ddc: { tajuk: 'Statistik Kelas DDC', perm: 'koleksi.urus', wajib: [['kelas', 'Kelas DDC'], ['bil', 'Bilangan']], nombor: ['bil'],
    medan: () => [['kelas', 'Kelas DDC', 'select', KELAS_DDC.map(([k, n]) => [k, `${k} — ${n}`])], ['bil', 'Bilangan naskhah', 'number'], ['nama', 'Nama bidang']],
    semak: d => { if (!d.nama) d.nama = (KELAS_DDC.find(k => k[0] === d.kelas) || [])[1]; } },
  proses_teknik: { tajuk: 'Kumpulan Bahan (Proses Teknik)', perm: 'koleksi.urus', wajib: [['perihal', 'Perihal bahan'], ['bil_item', 'Bilangan item']], nombor: ['peringkat'],
    medan: () => [['perihal', 'Perihal / kumpulan bahan'], ['jenis', 'Jenis bahan', 'select', JENIS_BAHAN], ['tarikh_terima', 'Tarikh diterima', 'date'], ['bil_item', 'Bilangan item', 'number'], ['peringkat', 'Peringkat semasa', 'select', PERINGKAT_PROSES.map((p, i) => [String(i), `${i + 1}. ${p}`])], ['catatan', 'Catatan', 'area']] },
  perolehan: { tajuk: 'Rekod Perolehan', perm: 'koleksi.urus', wajib: [['perihal', 'Perihal'], ['jumlah_rm', 'Jumlah (RM)']],
    medan: () => [['perihal', 'Perihal bahan'], ['sumber', 'Sumber peruntukan', 'select', SUMBER_PEROLEHAN], ['jenis', 'Jenis bahan', 'select', JENIS_BAHAN], ['tarikh', 'Tarikh', 'date'], ['pembekal', 'Pembekal'], ['bil_item', 'Bilangan item', 'number'], ['jumlah_rm', 'Jumlah (RM)', 'number'], ['status', 'Status', 'select', ['Dirancang', 'Dipesan', 'Diterima']], ['catatan', 'Catatan', 'area']] },
  anugerah_nilam: { tajuk: 'Penganugerahan NILAM', perm: 'nilam.urus', wajib: [['kelas', 'Kelas'], ['bil_murid', 'Bilangan murid']],
    medan: () => [['tahap', 'Tahap anugerah', 'select', TAHAP_NILAM], ['kelas', 'Kelas'], ['bil_murid', 'Bilangan murid', 'number'], ['tahun', 'Tahun'], ['tarikh_majlis', 'Tarikh majlis', 'date'], ['catatan', 'Catatan', 'area']],
    nota: 'Rekod agregat mengikut kelas — nama murid tidak disimpan.' },
  teknik_bacaan: { tajuk: 'Teknik Bacaan', perm: 'nilam.urus', wajib: [['teknik', 'Teknik']],
    medan: () => [['teknik', 'Teknik bacaan', 'select', TEKNIK_BACAAN], ['sasaran', 'Kelas / kumpulan sasaran'], ['tarikh', 'Tarikh mula', 'date'], ['bil_sesi', 'Bilangan sesi', 'number'], ['bil_murid', 'Bilangan murid', 'number'], ['keberkesanan', 'Keberkesanan', 'select', [['', '— Belum dinilai —'], 'Tinggi', 'Sederhana', 'Rendah']], ['catatan', 'Catatan / pemerhatian', 'area']] },
  kelas_maklumat: { tajuk: 'Kelas Kemahiran Maklumat', perm: 'aktiviti.urus', wajib: [['tarikh', 'Tarikh'], ['kelas', 'Kelas']],
    medan: () => [['kelas', 'Kelas'], ['tarikh', 'Tarikh', 'date'], ['topik', 'Topik', 'select', TOPIK_MAKLUMAT], ['bil_murid', 'Bilangan murid hadir', 'number'], ['status', 'Status', 'select', ['Dijadualkan', 'Selesai', 'Dibatalkan']], ['guru', 'Guru'], ['catatan', 'Catatan', 'area']] },
};
function urus(jenis, id = '', lalai = {}) {
  const o = BORANG[jenis], t = o.jadual || jenis;
  const r = id ? DB.get(t, id) : { ...lalai };
  if (id && !r) return UI.toast('Rekod tidak ditemui.', 'err');
  const m = o.medan();
  UI.modal({ tajuk: `${id ? 'Sunting' : 'Tambah'} ${o.tajuk}`, lebar: 'wide',
    isi: `<div class="form"><div class="f2">${m.filter(x => x[2] !== 'area').map(x => medanBorang(r, x)).join('')}</div>${m.filter(x => x[2] === 'area').map(x => medanBorang(r, x)).join('')}${o.nota ? `<p class="note">${ic('info')} ${esc(o.nota)}</p>` : ''}</div>`,
    butang: [
      ...(id ? [{ label: 'Padam', kelas: 'danger', onClick: async c => {
        Auth.perlu(o.perm); c();
        if (!(await UI.sahkan(`Padam rekod "${r[m[0][0]] ?? id}"? Tindakan ini tidak boleh dibatalkan.`, 'Padam'))) return;
        DB.remove(t, id); Audit.log(`${o.tajuk} dipadam`, id); UI.toast('Rekod dipadam.'); App.route();
      } }] : []),
      { label: 'Simpan', kelas: 'primary', onClick: (c, el) => {
        Auth.perlu(o.perm);
        const d = UI.data(el);
        wajib(d, o.wajib || []);
        (o.nombor || []).forEach(k => { if (k in d) d[k] = d[k] === '' || d[k] == null ? null : Number(d[k]); });
        Object.keys(d).forEach(k => { if (d[k] === '') d[k] = null; });
        if (o.semak) o.semak(d, r);
        const x = id ? DB.update(t, id, d) : DB.insert(t, { ...lalai, ...d });
        if (o.lepas) o.lepas(x, !id);
        Audit.log(`${o.tajuk} disimpan`, String(d[m[0][0]] ?? x.id));
        c(); UI.toast('Rekod disimpan.'); App.route(); App.refreshBadge();
      } }] });
}

/* ---------- Panel 4 bahagian (Papan Pemuka PGB & GPM) ---------- */
function panelBahagian() {
  const K = DB.q('koleksi'), buku = jumlah(K.filter(c => jenisBahan(c) === 'Buku'), 'jumlah'), murid = muridSekolah();
  const R = DB.q('rubrik_pss'), rub = R.length ? pct(jumlah(R, 'skor'), R.length * 5) : 0;
  const N = DB.q('program_nilam'), bl = [...new Set(N.map(n => n.bulan))].sort().pop(), Nb = N.filter(n => n.bulan === bl);
  const avg = jumlah(Nb, 'bil_murid') ? (jumlah(Nb, 'jumlah_bacaan') / jumlah(Nb, 'bil_murid')).toFixed(2) : '0';
  const tunggu = DB.q('pelupusan', x => x.status === 'Menunggu Kelulusan PGB').length;
  const lit = DB.q('aktiviti_pss', a => bidangAktiviti(a) === 'Literasi Maklumat').length, kls = DB.q('kelas_maklumat', k => k.status === 'Selesai').length;
  const m = [
    `${Tugas.tertangguh().length} tugasan tertangguh • Rubrik PSS ${rub}%`,
    `${nf(jumlah(K, 'jumlah'))} bahan • nisbah buku ${murid ? (buku / murid).toFixed(1) : '—'} : 1 murid${tunggu ? ` • <b>${tunggu} menunggu kelulusan</b>` : ''}`,
    `Purata NILAM ${avg} buah/murid${bl ? ` (${fmtBulan(bl)})` : ''}`,
    `${lit} aktiviti literasi • ${kls} kelas kemahiran selesai`,
  ];
  return `<div class="bhg-grid">${NAV_KUMP.slice(1).map((g, i) => `<section class="bhg bhg-${i + 1}"><div class="bhg-h"><span class="bhg-ic">${ic(g.ikon)}</span><div><h2>${i + 1}. ${esc(g.tajuk)}</h2><small>${m[i]}</small></div></div>
    <div class="bhg-l">${g.item.map(([k, l, ik]) => `<a href="#/${k}">${ic(ik)}<span>${esc(l)}</span></a>`).join('')}</div></section>`).join('')}</div>`;
}

/* =================== 1. PENGURUSAN DAN PENTADBIRAN =================== */
Pages['deskripsi-tugas'] = {
  render() {
    const D = DB.q('deskripsi_tugas'), b = Auth.can('deskripsi.urus');
    return kepala('Deskripsi Tugas GPM', 'Tugas dan tanggungjawab Guru Perpustakaan dan Media mengikut 4 bidang PSS',
      btn('Eksport PDF', 'Bahan.pdfDeskripsi()', 'ghost', 'file-down') + (b ? btn('Tambah Tugas', "urus('deskripsi_tugas')", 'primary', 'plus') : '')) + `
      <section class="card"><dl class="dl"><dt>Guru Perpustakaan dan Media</dt><dd>${esc(Tugas.gpm().map(u => u.nama).join(', ') || '—')}</dd><dt>Jumlah tugas</dt><dd>${D.length} tugas dalam ${BIDANG.length} bidang</dd></dl>
      <p class="note">${ic('info')} Kandungan ialah contoh yang boleh disunting oleh Pengetua supaya selaras dengan deskripsi tugas rasmi sekolah.</p></section>
      ${BIDANG.map((bd, i) => kad(`${i + 1}. ${bd}`, '<div class="tbl-dt">' + jadual(['Tugas', 'Butiran', 'Kekerapan', ''], D.filter(x => x.bidang === bd).map(x => [`<b>${esc(x.tugas)}</b> ${demoTag(x)}`, esc(x.butiran || '—'), badge(x.kekerapan || '—', 'info'), b ? sunting(`urus('deskripsi_tugas','${x.id}')`) : '']), 'Tiada tugas dalam bidang ini.') + '</div>',
        b ? btn(ic('plus'), `urus('deskripsi_tugas','',{bidang:'${bd}'})`, 'icon-btn sm') : '', IKON_BIDANG[i])).join('')}`;
  },
};

function statusKuasa(f) {
  if (!f.tarikh_tamat) return ['Berkuat kuasa', 'ok'];
  const d = bezaHari(hariIni(), f.tarikh_tamat);
  return d < 0 ? ['Tamat tempoh', 'err'] : d <= 30 ? [`Tamat dalam ${d} hari`, 'warn'] : ['Berkuat kuasa', 'ok'];
}
Pages['fail-kuasa'] = {
  render() {
    const F = DB.q('fail_kuasa').sort((a, b) => (b.tarikh || '').localeCompare(a.tarikh || '')), b = Auth.can('failkuasa.urus');
    const st = F.map(statusKuasa);
    return kepala('Fail Kuasa', 'Surat lantikan, surat perwakilan kuasa, pekeliling dan dokumen rasmi pengurusan PSS',
      btn('Ke Pengurusan Eviden', "location.hash='#/eviden'", 'ghost', 'folder-open') + (b ? btn('Tambah Dokumen', "urus('fail_kuasa')", 'primary', 'plus') : '')) + `
      <div class="stats">${stat('Jumlah Dokumen', F.length, 'folder-lock', 'navy')}${stat('Berkuat Kuasa', st.filter(s => s[1] === 'ok').length, 'shield-check', 'ok')}${stat('Hampir Tamat (≤30 hari)', st.filter(s => s[1] === 'warn').length, 'hourglass', 'warn')}${stat('Tamat Tempoh', st.filter(s => s[1] === 'err').length, 'alert-octagon', 'err', 'Perlu diperbaharui')}</div>
      ${kad('Daftar Dokumen Kuasa', jadual(['Dokumen', 'No. Rujukan', 'Tarikh', 'Daripada → Kepada', 'Tamat', 'Status', ''], F.map((f, i) => [`<b>${esc(f.tajuk)}</b> ${demoTag(f)}<div class="sub-baris"><small class="muted">${esc(f.jenis || '—')}</small></div>`, esc(f.no_rujukan || '—'), fmtPendekN(f.tarikh), `${esc(f.dikeluarkan_oleh || '—')} → ${esc(f.kepada || '—')}`, f.tarikh_tamat ? fmtPendekN(f.tarikh_tamat) : '—', badge(st[i][0], st[i][1]), b ? sunting(`urus('fail_kuasa','${f.id}')`) : ''])), '', 'folder-lock')}`;
  },
};

function tahapSkor(k) { const a = Config.get().ambang || { cemerlang: 85, baik: 70, sederhana: 50 }; return k >= a.cemerlang ? ['Cemerlang', 'ok'] : k >= a.baik ? ['Baik', 'info'] : k >= a.sederhana ? ['Sederhana', 'gold'] : ['Perlu Penambahbaikan', 'warn']; }
Pages['rubrik'] = {
  render() {
    const R = DB.q('rubrik_pss'), b = Auth.can('rubrik.isi');
    const dom = [...new Set([...BIDANG, 'Kemudahan Fizikal dan ICT'])].filter(d => R.some(x => x.domain === d));
    const k = R.length ? pct(jumlah(R, 'skor'), R.length * 5) : 0, [tahap, tt] = tahapSkor(k);
    const lemah = R.filter(x => (+x.skor || 0) <= 2);
    return kepala('Rubrik Pemantauan PSS Cemerlang', 'Penilaian kendiri PSS mengikut domain (skala 0–5)', b ? btn('Tambah Kriteria', "urus('rubrik_pss')", 'primary', 'plus') : '') + `
      <div class="stats">${stat('Skor Keseluruhan', k + '%', 'award', 'teal', tahap)}${stat('Jumlah Kriteria', R.length, 'list', 'navy', `${dom.length} domain`)}${stat('Skor Baik (4–5)', R.filter(x => x.skor >= 4).length, 'thumbs-up', 'ok')}${stat('Perlu Penambahbaikan (0–2)', lemah.length, 'trending-down', lemah.length ? 'warn' : 'ok')}</div>
      <div class="grid g2">${kad('Skor Mengikut Domain', '<div class="chart"><canvas id="c-rubrik"></canvas></div>', '', 'bar-chart-3')}
        ${kad('Fokus Penambahbaikan', `<p>Tahap semasa: ${badge(tahap, tt)}</p><ul class="bul">${lemah.length ? lemah.map(x => `<li><b>${esc(x.kriteria)}</b> (${esc(x.domain)}) — skor ${x.skor}/5</li>`).join('') : '<li>Tiada kriteria berskor rendah.</li>'}</ul><p class="note">${ic('info')} Rubrik contoh yang boleh disunting mengikut instrumen penarafan rasmi. Ambang tahap mengikut Tetapan KPI.</p>`, '', 'target')}</div>
      ${dom.map(d => { const r = R.filter(x => x.domain === d); return kad(`${d} — ${r.length ? pct(jumlah(r, 'skor'), r.length * 5) : 0}%`, '<div class="tbl-rb">' + jadual(['Kriteria', 'Skor', 'Eviden', 'Catatan', ''], r.map(x => [`${esc(x.kriteria)} ${demoTag(x)}`, badge(`${x.skor ?? 0}/5`, x.skor >= 4 ? 'ok' : x.skor >= 3 ? 'info' : 'warn'), esc(x.eviden || '—'), esc(x.catatan || '—'), b ? sunting(`urus('rubrik_pss','${x.id}')`) : ''])) + '</div>'); }).join('')}`;
  },
  after() {
    const R = DB.q('rubrik_pss'), dom = [...new Set(R.map(x => x.domain))];
    App.chart('c-rubrik', { type: 'bar', data: { labels: dom, datasets: [{ label: 'Skor (%)', data: dom.map(d => { const r = R.filter(x => x.domain === d); return pct(jumlah(r, 'skor'), r.length * 5); }), backgroundColor: css('--teal') }] }, options: { indexAxis: 'y', scales: { x: { min: 0, max: 100 } }, plugins: { legend: { display: false } } } });
  },
};

/* =================== 2. ORGANISASI BAHAN =================== */
Pages['koleksi'] = {
  render() {
    const K = DB.q('koleksi'), b = Auth.can('koleksi.urus');
    const by = j => jumlah(K.filter(c => jenisBahan(c) === j), 'jumlah');
    const buku = by('Buku'), murid = muridSekolah(), nisbah = murid ? buku / murid : 0, sas = Config.get().sasaran_nisbah || 10;
    const kurang = Math.max(0, Math.ceil(sas * murid - buku));
    return kepala('Koleksi Bahan', 'Jumlah koleksi buku, bukan buku dan audio visual serta nisbah buku dengan murid',
      btn('URUS AI: Semak Koleksi', 'PSS.semakKoleksi()', 'ghost', 'sparkles') + (b ? btn('Tambah Kategori', 'PSS.koleksi()', 'primary', 'plus') : '')) + `
      <div class="stats">${stat('Jumlah Koleksi', nf(jumlah(K, 'jumlah')), 'library', 'navy', `${K.length} kategori`)}${stat('Buku', nf(buku), 'book', 'teal')}${stat('Bukan Buku', nf(by('Bukan Buku')), 'newspaper', 'gold')}${stat('Audio Visual', nf(by('Audio Visual')), 'disc-3', 'info')}</div>
      <div class="grid g2">
        ${kad('Nisbah Buku dengan Murid', `<div class="nisbah"><div class="nisbah-v">${nisbah.toFixed(1)} : 1</div><p>${nf(buku)} naskhah buku bagi ${nf(murid)} murid</p>${progress(Math.round(Math.min(100, nisbah / sas * 100)))}
          <p class="muted">Sasaran sekolah: ${sas} naskhah bagi setiap murid${Auth.can('kpi.konfig') ? ` ${btn('Ubah', 'Bahan.sasaran()', 'sm ghost', 'pencil')}` : ''}</p>
          <p>${kurang ? badge(`Perlu tambahan ${nf(kurang)} naskhah untuk capai sasaran`, 'warn') : badge('Sasaran nisbah dicapai', 'ok')}</p></div>`, '', 'scale')}
        ${kad('Komposisi Koleksi', '<div class="chart"><canvas id="c-koleksi"></canvas></div>', '', 'pie-chart')}
      </div>
      ${kad('Koleksi Mengikut Kategori', jadual(['Kategori', 'Jenis', 'Jumlah', 'Lokasi', ''], K.map(c => [`${esc(c.kategori)} ${demoTag(c)}`, badge(jenisBahan(c), 'info'), nf(c.jumlah), esc(c.lokasi || '—'), b ? sunting(`PSS.koleksi('${c.id}')`) : ''])), '', 'library')}`;
  },
  after() {
    const K = DB.q('koleksi');
    App.chart('c-koleksi', { type: 'doughnut', data: { labels: JENIS_BAHAN, datasets: [{ data: JENIS_BAHAN.map(j => jumlah(K.filter(c => jenisBahan(c) === j), 'jumlah')), backgroundColor: [css('--teal'), css('--gold'), css('--info')], borderWidth: 2, borderColor: css('--surface') }] }, options: { cutout: '60%', plugins: { legend: { position: 'right' } } } });
  },
};

Pages['inventori'] = {
  render() {
    const t = PS3.inventori, b = Auth.can('koleksi.urus'), lulus = Auth.can('pelupusan.lulus');
    let isi;
    if (t === 'stok') {
      const K = DB.q('koleksi'), j = jumlah(K, 'jumlah'), p = jumlah(K, 'dipinjam'), r = jumlah(K, 'rosak');
      isi = `<div class="stats">${stat('Jumlah Inventori', nf(j), 'boxes', 'navy')}${stat('Sedang Dipinjam', nf(p), 'book-up', 'info')}${stat('Rosak', nf(r), 'book-x', 'warn', 'Calon pelupusan')}${stat('Tersedia', nf(j - p - r), 'book-check', 'ok')}</div>
        ${kad('Status Inventori Mengikut Kategori', jadual(['Kategori', 'Jenis', 'Jumlah', 'Dipinjam', 'Rosak', 'Tersedia', 'Lokasi', ''], K.map(c => [`${esc(c.kategori)} ${demoTag(c)}`, esc(jenisBahan(c)), nf(c.jumlah), nf(c.dipinjam), c.rosak ? `<b class="t-warn">${nf(c.rosak)}</b>` : 0, nf(c.jumlah - c.dipinjam - c.rosak), esc(c.lokasi || '—'), b ? sunting(`PSS.koleksi('${c.id}')`) : ''])),
          btn('URUS AI: Semak Koleksi', 'PSS.semakKoleksi()', 'sm ghost', 'sparkles'), 'clipboard-check')}`;
    } else {
      const J = t === 'pelupusan' ? 'Pelupusan' : 'Hapus Kira', L = DB.q('pelupusan', x => x.jenis === J).sort((a, c) => (c.tarikh || '').localeCompare(a.tarikh || ''));
      const form = t === 'pelupusan' ? 'pelupusan' : 'hapus_kira';
      isi = `<div class="stats">${stat('Jumlah Permohonan', L.length, 'file-stack', 'navy')}${stat('Item Terlibat', nf(jumlah(L, 'bil_item')), 'package-minus', 'info')}${stat('Menunggu Kelulusan PGB', L.filter(x => x.status === 'Menunggu Kelulusan PGB').length, 'hourglass', 'gold')}${stat('Nilai Anggaran', rmB(jumlah(L, 'nilai_rm')), 'wallet', 'teal')}</div>
        ${kad(`Rekod ${J}`, jadual(['No. Rujukan', 'Tarikh', 'Kategori', 'Bil. Item', 'Sebab', ...(J === 'Pelupusan' ? ['Kaedah'] : []), 'Nilai', 'Status', ''], L.map(x => [`${esc(x.no_rujukan || x.id)} ${demoTag(x)}`, fmtPendekN(x.tarikh), esc(x.kategori), nf(x.bil_item), esc(x.sebab || '—'), ...(J === 'Pelupusan' ? [esc(x.kaedah || '—')] : []), rmN(x.nilai_rm), badge(x.status),
          `<div class="row">${lulus && x.status === 'Menunggu Kelulusan PGB' ? btn('Lulus', `Bahan.lulus('${x.id}',true)`, 'sm primary', 'check') + btn('Tolak', `Bahan.lulus('${x.id}',false)`, 'sm ghost', 'x') : ''}${b && x.status === 'Diluluskan' ? btn('Tanda Selesai', `Bahan.selesai('${x.id}')`, 'sm', 'check-check') : ''}${b ? sunting(`urus('${form}','${x.id}')`) : ''}</div>`]), `Tiada rekod ${J.toLowerCase()}.`),
          b ? btn(`Permohonan ${J}`, `urus('${form}','',{jenis:'${J}',status:'Menunggu Kelulusan PGB',tarikh:'${hariIni()}'})`, 'sm primary', 'plus') : '', t === 'pelupusan' ? 'package-minus' : 'eraser')}
        <p class="note">${ic('info')} Permohonan dihantar kepada Pengetua untuk kelulusan. Selepas diluluskan, kemas kini jumlah koleksi di tab Stok & Inventori.</p>`;
    }
    return kepala('Inventori', 'Status stok, pelupusan dan hapus kira bahan PSS') + tabs3('inventori', [['stok', 'Stok & Inventori'], ['pelupusan', 'Pelupusan'], ['hapuskira', 'Hapus Kira']]) + isi;
  },
};

Pages['statistik-bahan'] = {
  render() {
    const t = PS3.statBahan, b = Auth.can('koleksi.urus');
    let isi;
    if (t === 'ddc') {
      const D = DB.q('koleksi_ddc').sort((x, y) => x.kelas.localeCompare(y.kelas)), j = jumlah(D, 'bil');
      const buku = jumlah(DB.q('koleksi').filter(c => jenisBahan(c) === 'Buku'), 'jumlah');
      const srt = [...D].sort((x, y) => y.bil - x.bil), kecil = D.filter(x => j && x.bil / j < 0.03);
      isi = `<div class="stats">${stat('Jumlah Dikelaskan (DDC)', nf(j), 'layers', 'navy', `Koleksi buku: ${nf(buku)}`)}${stat('Kelas Terbesar', srt[0] ? srt[0].kelas : '—', 'arrow-up-wide-narrow', 'teal', srt[0] ? `${esc(srt[0].nama)} (${pct(srt[0].bil, j)}%)` : '')}${stat('Kelas Terkecil', srt.length ? srt[srt.length - 1].kelas : '—', 'arrow-down-narrow-wide', 'warn', srt.length ? `${esc(srt[srt.length - 1].nama)} (${pct(srt[srt.length - 1].bil, j)}%)` : '')}${stat('Kelas Bawah 3%', kecil.length, 'alert-triangle', kecil.length ? 'warn' : 'ok')}</div>
        <div class="grid g2 kiri-lebar">${kad('Graf Koleksi Mengikut DDC', '<div class="chart"><canvas id="c-ddc"></canvas></div>', '', 'bar-chart-3')}
          ${kad('Analisis URUS AI', `<ul class="bul">${kecil.map(x => `<li>Kelas <b>${x.kelas} ${esc(x.nama)}</b> hanya ${pct(x.bil, j)}% daripada koleksi. <i>Cadangan: utamakan dalam perolehan akan datang.</i></li>`).join('') || '<li>Taburan koleksi seimbang (tiada kelas bawah 3%).</li>'}
            ${j !== buku ? `<li>Jumlah DDC (${nf(j)}) ${j > buku ? 'melebihi' : 'kurang daripada'} jumlah koleksi buku (${nf(buku)}) sebanyak ${nf(Math.abs(j - buku))} — semak rekod.</li>` : '<li>Jumlah DDC sepadan dengan jumlah koleksi buku.</li>'}</ul><p class="note">${ic('info')} Fakta dikira daripada rekod; cadangan perlu dinilai oleh GPM.</p>`, '', 'sparkles')}</div>
        ${kad('Statistik Mengikut Kelas DDC', jadual(['Kelas', 'Bidang', 'Bilangan', 'Peratus', ''], D.map(x => [`<b>${esc(x.kelas)}</b> ${demoTag(x)}`, esc(x.nama), nf(x.bil), `${pct(x.bil, j)}%`, b ? sunting(`urus('koleksi_ddc','${x.id}')`) : ''])), b ? btn('Tambah Kelas', "urus('koleksi_ddc')", 'sm primary', 'plus') : '', 'layers')}`;
    } else {
      const p = DB.q('pinjaman').sort((a, c) => a.bulan.localeCompare(c.bulan)), boleh = Auth.can('koleksi.urus');
      isi = `<div class="grid g2">${kad('Trend Penggunaan PSS', '<div class="chart"><canvas id="c-pinjam"></canvas></div>', btn('URUS AI: Analisis Penggunaan', 'PSS.analisis()', 'sm ghost', 'sparkles'), 'line-chart')}
        ${kad('Rekod Bulanan (agregat — tiada data peribadi murid)', jadual(['Bulan', 'Pinjaman', 'Pengunjung', 'Pinjaman Digital'], p.map(x => [fmtBulan(x.bulan) + ' ' + demoTag(x), x.bil_pinjaman, x.bil_pengunjung, x.pinjaman_digital])), boleh ? btn('Rekod Bulan', 'PSS.pinjaman()', 'sm primary', 'plus') : '')}</div>`;
    }
    return kepala('Statistik Bahan', 'Graf koleksi mengikut Pengelasan Perpuluhan Dewey (DDC) dan statistik penggunaan PSS') + tabs3('statBahan', [['ddc', 'Koleksi Mengikut DDC'], ['penggunaan', 'Statistik Penggunaan']]) + isi;
  },
  after() {
    if (PS3.statBahan === 'ddc') {
      const D = DB.q('koleksi_ddc').sort((x, y) => x.kelas.localeCompare(y.kelas));
      App.chart('c-ddc', { type: 'bar', data: { labels: D.map(x => `${x.kelas} ${x.nama.split(' ')[0]}`), datasets: [{ label: 'Bilangan naskhah', data: D.map(x => x.bil), backgroundColor: css('--teal') }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } } });
    } else {
      const p = DB.q('pinjaman').sort((a, b) => a.bulan.localeCompare(b.bulan));
      App.chart('c-pinjam', { type: 'bar', data: { labels: p.map(x => fmtBulan(x.bulan).slice(0, 3)), datasets: [{ label: 'Pinjaman', data: p.map(x => x.bil_pinjaman), backgroundColor: css('--teal') }, { label: 'Pengunjung', data: p.map(x => x.bil_pengunjung), backgroundColor: css('--navy-2') }, { type: 'line', label: 'Pinjaman digital (paksi kanan)', data: p.map(x => x.pinjaman_digital), borderColor: css('--gold'), backgroundColor: css('--gold'), yAxisID: 'y1', tension: .3 }] }, options: { scales: { y: { beginAtZero: true }, y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false } } } } });
    }
  },
};

Pages['proses-teknik'] = {
  render() {
    const J = PS3.proses, b = Auth.can('koleksi.urus');
    const P = DB.q('proses_teknik', x => J === 'Buku' ? jenisBahan(x) === 'Buku' : jenisBahan(x) !== 'Buku').sort((a, c) => (a.peringkat - c.peringkat) || (a.tarikh_terima || '').localeCompare(c.tarikh_terima || ''));
    const dalam = P.filter(x => x.peringkat < 5);
    return kepala('Proses Teknik Bahan', 'Aliran kerja pengkatalogan, pengelasan DDC, pelabelan dan penyampulan sebelum bahan diedarkan',
      b ? btn('Tambah Kumpulan Bahan', `urus('proses_teknik','',{jenis:'${J}',peringkat:0,tarikh_terima:'${hariIni()}'})`, 'primary', 'plus') : '') + tabs3('proses', [['Buku', 'Buku'], ['Bukan Buku', 'Bukan Buku & Audio Visual']]) + `
      <div class="paip">${PERINGKAT_PROSES.map((p, i) => { const r = P.filter(x => x.peringkat === i); return `<div class="${r.length ? 'ada' : ''}"><small>${i + 1}. ${esc(p)}</small><b>${nf(jumlah(r, 'bil_item'))}</b><small>${r.length} kumpulan</small></div>`; }).join('')}</div>
      <div class="stats s3">${stat('Kumpulan Dalam Proses', dalam.length, 'loader', 'info')}${stat('Item Dalam Proses', nf(jumlah(dalam, 'bil_item')), 'package', 'gold')}${stat('Item Sedia di Rak', nf(jumlah(P.filter(x => x.peringkat >= 5), 'bil_item')), 'check-circle-2', 'ok')}</div>
      ${kad(`Senarai Proses Teknik — ${J === 'Buku' ? 'Buku' : 'Bukan Buku & Audio Visual'}`, jadual(['Kumpulan Bahan', 'Diterima', 'Bil. Item', 'Peringkat', ''], P.map(x => [`<b>${esc(x.perihal)}</b> ${demoTag(x)}<div class="sub-baris"><small class="muted">${esc(jenisBahan(x))}${x.catatan ? ' • ' + esc(x.catatan) : ''}</small></div>`, fmtPendekN(x.tarikh_terima), nf(x.bil_item),
        `${badge(`${Math.min(x.peringkat, 5) + 1}. ${PERINGKAT_PROSES[Math.min(x.peringkat, 5)]}`, x.peringkat >= 5 ? 'ok' : 'info')}${progress(Math.round(Math.min(x.peringkat, 5) / 5 * 100))}`,
        `<div class="row">${b && x.peringkat < 5 ? btn('Seterusnya', `Bahan.maju('${x.id}')`, 'sm', 'arrow-right') : ''}${b ? sunting(`urus('proses_teknik','${x.id}')`) : ''}</div>`]), 'Tiada bahan dalam proses.'), '', 'stamp')}`;
  },
};

Pages['perolehan'] = {
  render() {
    const J = PS3.perolehan, b = Auth.can('koleksi.urus');
    const P = DB.q('perolehan', x => !J || (J === 'Buku' ? jenisBahan(x) === 'Buku' : jenisBahan(x) !== 'Buku')).sort((a, c) => (c.tarikh || '').localeCompare(a.tarikh || ''));
    const belanja = P.filter(x => x.status !== 'Dirancang'), pr = Config.get().peruntukan || {};
    const s = k => { const r = belanja.filter(x => x.sumber === k), j = jumlah(r, 'jumlah_rm'); return stat(k, rmB(j), 'wallet', k === 'SUWA' ? 'teal' : k === 'PCG' ? 'navy' : 'gold', `${nf(jumlah(r, 'bil_item'))} item${pr[k] ? ` • ${pct(j, pr[k])}% daripada ${rm(pr[k])}` : ''}`); };
    return kepala('Perolehan Bahan', 'Perolehan buku dan bahan bukan buku melalui SUWA, PCG dan Yuran Khas',
      (Auth.can('kpi.konfig') ? btn('Tetapkan Peruntukan', 'Bahan.peruntukan()', 'ghost', 'settings-2') : '') + (b ? btn('Rekod Perolehan', `urus('perolehan','',{jenis:'${J || 'Buku'}',status:'Dipesan',tarikh:'${hariIni()}'})`, 'primary', 'plus') : '')) +
      tabs3('perolehan', [['', 'Semua'], ['Buku', 'Buku'], ['Bukan Buku', 'Bukan Buku & Audio Visual']]) + `
      <div class="stats">${stat('Jumlah Perbelanjaan', rmB(jumlah(belanja, 'jumlah_rm')), 'receipt', 'info', `${nf(jumlah(belanja, 'bil_item'))} item • ${P.filter(x => x.status === 'Dirancang').length} dirancang`)}${s('SUWA')}${s('PCG')}${s('Yuran Khas')}</div>
      <div class="grid g2 kiri-lebar">${kad('Perbelanjaan Mengikut Sumber', '<div class="chart"><canvas id="c-perolehan"></canvas></div>', '', 'bar-chart-3')}
        ${kad('Panduan', `<ul class="bul"><li>Rekod setiap perolehan mengikut sumber peruntukan: <b>SUWA</b>, <b>PCG</b> atau <b>Yuran Khas</b>.</li><li>Status <b>Dirancang</b> tidak dikira dalam perbelanjaan.</li><li>Rekod berstatus <b>Diterima</b> boleh dihantar terus ke Proses Teknik.</li>${Auth.can('kpi.konfig') ? '<li>Tetapkan peruntukan supaya peratus penggunaan dipaparkan.</li>' : ''}</ul>`, '', 'info')}</div>
      ${kad('Rekod Perolehan', jadual(['Tarikh', 'Perihal', 'Sumber', 'Jenis', 'Bil. Item', 'Jumlah', 'Status', ''], P.map(x => [fmtPendekN(x.tarikh), `<b>${esc(x.perihal)}</b> ${demoTag(x)}<div class="sub-baris"><small class="muted">${esc(x.pembekal || '—')}</small></div>`, badge(x.sumber, 'info'), esc(jenisBahan(x)), nf(x.bil_item), rmN(x.jumlah_rm), badge(x.status, x.status === 'Diterima' ? 'ok' : x.status === 'Dipesan' ? 'gold' : 'neutral'),
        `<div class="row">${b && x.status === 'Diterima' && !x.proses_id ? btn('Ke Proses Teknik', `Bahan.keProses('${x.id}')`, 'sm', 'stamp') : ''}${x.proses_id ? badge('Dalam proses teknik', 'info') : ''}${b ? sunting(`urus('perolehan','${x.id}')`) : ''}</div>`]), 'Tiada rekod perolehan.'), '', 'shopping-cart')}`;
  },
  after() {
    const J = PS3.perolehan, P = DB.q('perolehan', x => x.status !== 'Dirancang' && (!J || (J === 'Buku' ? jenisBahan(x) === 'Buku' : jenisBahan(x) !== 'Buku')));
    const S = SUMBER_PEROLEHAN.filter(k => P.some(x => x.sumber === k)), warna = [css('--teal'), css('--gold'), css('--info')];
    App.chart('c-perolehan', { type: 'bar', data: { labels: S, datasets: JENIS_BAHAN.map((j, i) => ({ label: j, data: S.map(k => jumlah(P.filter(x => x.sumber === k && jenisBahan(x) === j), 'jumlah_rm')), backgroundColor: warna[i] })) }, options: { scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, title: { display: true, text: 'RM' } } } } });
  },
};

/* =================== 3. PROGRAM GALAKAN MEMBACA =================== */
Pages['nilam'] = {
  render() {
    const t = PS3.nilam, b = Auth.can('nilam.urus');
    const semua = DB.q('program_nilam'), bulanSenarai = [...new Set(semua.map(n => n.bulan))].sort().reverse();
    let isi;
    if (t === 'rekod') {
      const m = PS.nilamBulan || bulanSenarai[0] || bulanIni();
      const r = semua.filter(n => n.bulan === m).sort((a, c) => a.kelas.localeCompare(c.kelas));
      const murid = jumlah(r, 'bil_murid'), bac = jumlah(r, 'jumlah_bacaan');
      const bawah = r.filter(n => n.jumlah_bacaan / n.bil_murid < n.sasaran_per_murid);
      isi = `<div class="filters card"><label>Bulan <select onchange="PS.nilamBulan=this.value;App.route()">${UI.pilihan(bulanSenarai.map(x => [x, fmtBulan(x)]), m)}</select></label></div>
        <div class="stats s3">${stat('Jumlah Bacaan', nf(bac), 'book-open', 'teal', fmtBulan(m))}${stat('Purata Bacaan / Murid', murid ? (bac / murid).toFixed(2) : 0, 'user-round', 'navy', 'Sasaran 4 buah')}${stat('Kelas Bawah Sasaran', bawah.length, 'trending-down', bawah.length ? 'warn' : 'ok')}</div>
        <div class="grid g2">${kad('Bacaan Mengikut Kelas', '<div class="chart"><canvas id="c-nilam"></canvas></div>', '', 'bar-chart-3')}
          ${kad('Analisis URUS AI', `<ul class="bul">${bawah.length ? bawah.map(n => `<li>${esc(n.kelas)}: purata ${(n.jumlah_bacaan / n.bil_murid).toFixed(2)} buah/murid — di bawah sasaran ${n.sasaran_per_murid}. <i>Cadangan: sesi bacaan berpandu bersama guru kelas.</i></li>`).join('') : '<li>Semua kelas mencapai sasaran.</li>'}</ul><p class="note">${ic('info')} Fakta dikira daripada rekod kelas; cadangan perlu dinilai oleh GPM.</p>`, '', 'sparkles')}</div>
        ${kad(`Rekod Bacaan Murid — ${fmtBulan(m)}`, jadual(['Kelas', 'Bil. Murid', 'Jumlah Bacaan', 'Purata / Murid', 'Sasaran', 'Status', ''], r.map(n => { const p = n.jumlah_bacaan / n.bil_murid; return [esc(n.kelas) + ' ' + demoTag(n), n.bil_murid, n.jumlah_bacaan, p.toFixed(2), n.sasaran_per_murid, p >= n.sasaran_per_murid ? badge('Capai', 'ok') : badge('Bawah sasaran', 'warn'), b ? sunting(`Nilam.borang('${n.id}')`) : '']; })), '', 'book-open')}`;
    } else if (t === 'statistik') {
      const bl = [...bulanSenarai].reverse();
      const row = bl.map(m => { const r = semua.filter(n => n.bulan === m), mu = jumlah(r, 'bil_murid'), bc = jumlah(r, 'jumlah_bacaan'); return { m, mu, bc, avg: mu ? bc / mu : 0, capai: r.filter(n => n.jumlah_bacaan / n.bil_murid >= n.sasaran_per_murid).length, n: r.length }; });
      const akhir = row[row.length - 1], sblm = row[row.length - 2];
      const ubah = akhir && sblm && sblm.bc ? pct(akhir.bc - sblm.bc, sblm.bc) : 0;
      isi = `<div class="stats">${stat('Jumlah Bacaan Keseluruhan', nf(jumlah(row, 'bc')), 'library', 'navy', `${row.length} bulan direkod`)}${stat('Purata Terkini / Murid', akhir ? akhir.avg.toFixed(2) : 0, 'user-round', 'teal', akhir ? fmtBulan(akhir.m) : '')}${stat('Perubahan Bulanan', (ubah > 0 ? '+' : '') + ubah + '%', ubah >= 0 ? 'trending-up' : 'trending-down', ubah >= 0 ? 'ok' : 'warn', 'Berbanding bulan sebelumnya')}${stat('Kelas Capai Sasaran', akhir ? `${akhir.capai}/${akhir.n}` : '—', 'target', 'gold')}</div>
        <div class="grid g2">${kad('Trend Bacaan Bulanan', '<div class="chart"><canvas id="c-nilam-trend"></canvas></div>', '', 'line-chart')}${kad('Jumlah Bacaan Mengikut Kelas (semua bulan)', '<div class="chart"><canvas id="c-nilam-kelas"></canvas></div>', '', 'bar-chart-3')}</div>
        ${kad('Statistik Bacaan Bulanan', jadual(['Bulan', 'Jumlah Bacaan', 'Bil. Murid', 'Purata / Murid', 'Kelas Capai Sasaran'], [...row].reverse().map(x => [fmtBulan(x.m), nf(x.bc), nf(x.mu), x.avg.toFixed(2), `${x.capai}/${x.n}`])), '', 'table')}`;
    } else {
      const A = DB.q('anugerah_nilam'), thn = [...new Set(A.map(a => a.tahun))].sort().reverse(), y = PS3.nilamTahun || thn[0] || String(new Date().getFullYear());
      const r = A.filter(a => a.tahun === y).sort((a, c) => TAHAP_NILAM.indexOf(c.tahap) - TAHAP_NILAM.indexOf(a.tahap) || a.kelas.localeCompare(c.kelas));
      isi = `${thn.length > 1 ? `<div class="filters card"><label>Tahun <select onchange="PS3.nilamTahun=this.value;App.route()">${UI.pilihan(thn, y)}</select></label></div>` : ''}
        <div class="stats">${TAHAP_NILAM.map((tp, i) => stat(`Anugerah ${tp}`, jumlah(r.filter(a => a.tahap === tp), 'bil_murid'), 'medal', ['warn', 'neutral', 'gold', 'teal'][i], 'murid')).join('')}</div>
        ${kad(`Penganugerahan Bacaan Murid ${y}`, jadual(['Tahap', 'Kelas', 'Bil. Murid', 'Tarikh Majlis', 'Catatan', ''], r.map(a => [badge(a.tahap, a.tahap === 'Nilam' ? 'ok' : a.tahap === 'Emas' ? 'gold' : 'info') + ' ' + demoTag(a), esc(a.kelas), a.bil_murid, fmtPendekN(a.tarikh_majlis), esc(a.catatan || '—'), b ? sunting(`urus('anugerah_nilam','${a.id}')`) : '']), 'Tiada rekod penganugerahan.'),
          b ? btn('Tambah Anugerah', `urus('anugerah_nilam','',{tahun:'${y}',tahap:'Gangsa'})`, 'sm primary', 'plus') : '', 'medal')}
        <p class="note">${ic('shield')} Rekod agregat mengikut kelas — tiada nama murid disimpan atau dihantar ke AI.</p>`;
    }
    return kepala('Program Bacaan NILAM', 'Rekod bacaan, statistik bacaan dan penganugerahan bacaan murid (data agregat mengikut kelas)', b && t === 'rekod' ? btn('Rekod NILAM', 'Nilam.borang()', 'primary', 'plus') : '') +
      tabs3('nilam', [['rekod', 'Rekod Bacaan Murid'], ['statistik', 'Statistik Bacaan Murid'], ['anugerah', 'Penganugerahan Bacaan Murid']]) + isi;
  },
  after() {
    const semua = DB.q('program_nilam');
    if (PS3.nilam === 'rekod') {
      const m = PS.nilamBulan || [...new Set(semua.map(n => n.bulan))].sort().reverse()[0];
      const r = semua.filter(n => n.bulan === m).sort((a, b) => a.kelas.localeCompare(b.kelas));
      App.chart('c-nilam', { type: 'bar', data: { labels: r.map(n => n.kelas), datasets: [{ label: 'Purata bacaan / murid', data: r.map(n => +(n.jumlah_bacaan / n.bil_murid).toFixed(2)), backgroundColor: r.map(n => n.jumlah_bacaan / n.bil_murid >= n.sasaran_per_murid ? css('--teal') : css('--warn')) }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } } });
    } else if (PS3.nilam === 'statistik') {
      const bl = [...new Set(semua.map(n => n.bulan))].sort();
      const tot = bl.map(m => jumlah(semua.filter(n => n.bulan === m), 'jumlah_bacaan')), av = bl.map(m => { const r = semua.filter(n => n.bulan === m); return +(jumlah(r, 'jumlah_bacaan') / (jumlah(r, 'bil_murid') || 1)).toFixed(2); });
      App.chart('c-nilam-trend', { type: 'bar', data: { labels: bl.map(m => fmtBulan(m).slice(0, 3) + ' ' + m.slice(2, 4)), datasets: [{ label: 'Jumlah bacaan', data: tot, backgroundColor: css('--teal') }, { type: 'line', label: 'Purata / murid (paksi kanan)', data: av, borderColor: css('--gold'), backgroundColor: css('--gold'), yAxisID: 'y1', tension: .3 }] }, options: { scales: { y: { beginAtZero: true }, y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false } } } } });
      const kl = [...new Set(semua.map(n => n.kelas))].sort();
      App.chart('c-nilam-kelas', { type: 'bar', data: { labels: kl, datasets: [{ label: 'Jumlah bacaan', data: kl.map(k => jumlah(semua.filter(n => n.kelas === k), 'jumlah_bacaan')), backgroundColor: css('--navy-2') }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } } });
    }
  },
};

function senaraiAktiviti(bidang) {
  const a = DB.q('aktiviti_pss', x => bidangAktiviti(x) === bidang).sort((x, y) => (y.tarikh || '').localeCompare(x.tarikh || ''));
  const b2 = Auth.can('aktiviti.urus'), sel = a.filter(x => x.status === 'Selesai');
  return `<div class="stats">${stat('Jumlah Aktiviti', a.length, 'calendar-range', 'navy')}${stat('Selesai', sel.length, 'check-circle-2', 'ok')}${stat('Jumlah Peserta', nf(jumlah(sel, 'bil_peserta')), 'users', 'teal')}${stat('Laporan Belum Lengkap', sel.filter(x => !x.laporan_lengkap).length, 'file-warning', 'warn')}</div>
    ${kad(bidang === 'Literasi Maklumat' ? 'Aktiviti Literasi Maklumat' : 'Kempen dan Aktiviti Galakan Membaca', jadual(['Aktiviti', 'Tarikh', 'Tempat', 'Peserta', 'Status', 'Laporan', ''], a.map(x => [`<b>${esc(x.nama)}</b> ${demoTag(x)}`, fmtPendekN(x.tarikh), esc(x.tempat || '—'), x.bil_peserta ?? '—', badge(x.status), x.status !== 'Selesai' ? '—' : x.laporan_lengkap ? badge('Lengkap', 'ok') : badge('Belum lengkap', 'warn'),
      `<div class="row">${btn('Jana Laporan', `PSS.janaLaporan('${x.id}')`, 'sm', 'file-text')}${b2 ? sunting(`PSS.aktiviti('${x.id}')`) : ''}</div>`]), 'Tiada aktiviti.'),
      btn('URUS AI: Semak Kelengkapan', 'Agen.urusSemak()', 'sm ghost', 'sparkles') + (b2 ? btn('Aktiviti Baharu', `PSS.aktiviti('','${bidang}')`, 'sm primary', 'plus') : ''), 'calendar-range')}`;
}

Pages['galakan'] = {
  render() {
    const t = PS3.galakan;
    let isi;
    if (t === 'kempen') isi = senaraiAktiviti('Galakan Membaca');
    else {
      const T = DB.q('teknik_bacaan').sort((a, c) => (c.tarikh || '').localeCompare(a.tarikh || '')), b = Auth.can('nilam.urus');
      isi = `<div class="stats s3">${stat('Teknik Digunakan', new Set(T.map(x => x.teknik)).size, 'sparkles', 'navy')}${stat('Jumlah Sesi', nf(jumlah(T, 'bil_sesi')), 'repeat', 'teal')}${stat('Murid Terlibat', nf(jumlah(T, 'bil_murid')), 'users', 'gold')}</div>
        ${kad('Teknik Bacaan', jadual(['Teknik', 'Sasaran', 'Tarikh Mula', 'Sesi', 'Murid', 'Keberkesanan', ''], T.map(x => [`<b>${esc(x.teknik)}</b> ${demoTag(x)}${x.catatan ? `<div class="sub-baris"><small class="muted">${esc(x.catatan)}</small></div>` : ''}`, esc(x.sasaran || '—'), fmtPendekN(x.tarikh), x.bil_sesi ?? 0, x.bil_murid ?? 0, x.keberkesanan ? badge(x.keberkesanan, x.keberkesanan === 'Tinggi' ? 'ok' : x.keberkesanan === 'Sederhana' ? 'gold' : 'warn') : badge('Belum dinilai', 'neutral'), b ? sunting(`urus('teknik_bacaan','${x.id}')`) : '']), 'Tiada rekod teknik bacaan.'),
          b ? btn('Tambah Teknik', `urus('teknik_bacaan','',{tarikh:'${hariIni()}'})`, 'sm primary', 'plus') : '', 'sparkles')}`;
    }
    return kepala('Aktiviti Galakan Membaca', 'Kempen membaca dan pelaksanaan teknik bacaan') + tabs3('galakan', [['kempen', 'Kempen Membaca'], ['teknik', 'Teknik Bacaan']]) + isi;
  },
};

/* =================== 4. LITERASI MAKLUMAT =================== */
Pages['literasi'] = {
  render() { return kepala('Aktiviti Literasi Maklumat', 'Bengkel, orientasi dan aktiviti membina kemahiran mencari, menilai dan menggunakan maklumat') + senaraiAktiviti('Literasi Maklumat'); },
};

Pages['kelas-maklumat'] = {
  render() {
    const K = DB.q('kelas_maklumat').sort((a, c) => (c.tarikh || '').localeCompare(a.tarikh || '')), b = Auth.can('aktiviti.urus');
    const sel = K.filter(x => x.status === 'Selesai'), liput = TOPIK_MAKLUMAT.filter(tp => sel.some(x => x.topik === tp));
    return kepala('Kelas Kemahiran Maklumat', 'Jadual dan rekod kelas kemahiran maklumat mengikut kelas dan topik',
      b ? btn('Jadual Kelas', `urus('kelas_maklumat','',{status:'Dijadualkan',tarikh:'${hariIni()}',guru:'${esc(String(Auth.user.nama).replace(/['"\\]/g, ''))}'})`, 'primary', 'plus') : '') + `
      <div class="stats">${stat('Kelas Selesai', sel.length, 'check-circle-2', 'ok')}${stat('Murid Dilatih', nf(jumlah(sel, 'bil_murid')), 'users', 'teal')}${stat('Kelas Akan Datang', K.filter(x => x.status === 'Dijadualkan').length, 'calendar-clock', 'info')}${stat('Liputan Topik', `${liput.length}/${TOPIK_MAKLUMAT.length}`, 'list-checks', 'gold')}</div>
      <div class="grid g2">${kad('Murid Dilatih Mengikut Topik', '<div class="chart"><canvas id="c-topik"></canvas></div>', '', 'bar-chart-3')}
        ${kad('Liputan Topik', `<ul class="bul">${TOPIK_MAKLUMAT.map(tp => `<li>${liput.includes(tp) ? ic('check', 't-ok') : ic('circle-dashed', 'muted')} ${esc(tp)}</li>`).join('')}</ul>`, '', 'list-checks')}</div>
      ${kad('Rekod Kelas', jadual(['Tarikh', 'Kelas', 'Topik', 'Murid', 'Guru', 'Status', ''], K.map(x => [fmtPendekN(x.tarikh), `<b>${esc(x.kelas)}</b> ${demoTag(x)}`, esc(x.topik || '—'), x.bil_murid ?? '—', esc(namaPendek(x.guru || '—')), badge(x.status, x.status === 'Selesai' ? 'ok' : x.status === 'Dibatalkan' ? 'err' : 'info'), b ? sunting(`urus('kelas_maklumat','${x.id}')`) : '']), 'Tiada kelas direkod.'), '', 'graduation-cap')}`;
  },
  after() {
    const sel = DB.q('kelas_maklumat', x => x.status === 'Selesai');
    App.chart('c-topik', { type: 'bar', data: { labels: TOPIK_PENDEK, datasets: [{ label: 'Murid dilatih', data: TOPIK_MAKLUMAT.map(t => jumlah(sel.filter(x => x.topik === t), 'bil_murid')), backgroundColor: css('--teal') }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true } } } });
  },
};

/* ---------- Tindakan modul ---------- */
const Bahan = {
  lulus(id, ok) {
    Auth.perlu('pelupusan.lulus');
    const x = DB.get('pelupusan', id);
    DB.update('pelupusan', id, { status: ok ? 'Diluluskan' : 'Ditolak', diluluskan_oleh: Auth.user.id, tarikh_keputusan: new Date().toISOString() });
    Notif.add({ peranan: 'GPM', tajuk: `${x.jenis} ${ok ? 'diluluskan' : 'ditolak'}`, mesej: `${x.no_rujukan || id}: ${x.bil_item} item (${x.kategori}).`, sumber: 'Sistem', pautan: '#/inventori' });
    Audit.log(`${x.jenis} ${ok ? 'diluluskan' : 'ditolak'}`, x.no_rujukan || id);
    UI.toast(`Permohonan ${ok ? 'diluluskan' : 'ditolak'}.`); App.route(); App.refreshBadge();
  },
  selesai(id) { Auth.perlu('koleksi.urus'); DB.update('pelupusan', id, { status: 'Selesai' }); Audit.log('Pelupusan selesai', id); UI.toast('Ditanda selesai. Kemas kini jumlah koleksi jika perlu.'); App.route(); },
  maju(id) {
    Auth.perlu('koleksi.urus');
    const x = DB.get('proses_teknik', id), p = Math.min(5, (+x.peringkat || 0) + 1);
    DB.update('proses_teknik', id, { peringkat: p });
    Audit.log('Proses teknik', `${x.perihal}: ${PERINGKAT_PROSES[p]}`);
    UI.toast(p === 5 ? `${x.bil_item} item sedia di rak.` : `Peringkat: ${PERINGKAT_PROSES[p]}`); App.route();
  },
  keProses(id) {
    Auth.perlu('koleksi.urus');
    const x = DB.get('perolehan', id);
    const p = DB.insert('proses_teknik', { jenis: jenisBahan(x), perihal: `${x.perihal} (${x.sumber})`, tarikh_terima: hariIni(), bil_item: x.bil_item || 0, peringkat: 0, perolehan_id: id, catatan: '' });
    DB.update('perolehan', id, { proses_id: p.id });
    Audit.log('Perolehan ke proses teknik', x.perihal);
    UI.toast('Dihantar ke Proses Teknik.'); App.route();
  },
  sasaran() {
    UI.modal({ tajuk: 'Sasaran Nisbah Buku dengan Murid', isi: `<div class="form"><label>Naskhah buku bagi setiap murid<input type="number" min="1" step="0.5" name="n" value="${Config.get().sasaran_nisbah || 10}"></label><p class="note">${ic('info')} Tetapkan mengikut piawaian yang digunakan oleh sekolah anda.</p></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => { Auth.perlu('kpi.konfig'); const n = UI.data(el).n; if (!(n > 0)) throw new Error('Masukkan nilai lebih daripada 0.'); Config.set({ sasaran_nisbah: n }); Audit.log('Sasaran nisbah buku', String(n)); c(); App.route(); } }] });
  },
  peruntukan() {
    const p = Config.get().peruntukan || {};
    UI.modal({ tajuk: 'Peruntukan Perolehan Tahun Semasa', isi: `<div class="form">${['SUWA', 'PCG', 'Yuran Khas'].map(k => `<label>${k} (RM)<input type="number" min="0" step="0.01" name="${k}" value="${p[k] ?? ''}"></label>`).join('')}</div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => { Auth.perlu('kpi.konfig'); const d = UI.data(el); Object.keys(d).forEach(k => { if (d[k] == null) delete d[k]; }); Config.set({ peruntukan: d }); Audit.log('Peruntukan perolehan', JSON.stringify(d)); c(); App.route(); } }] });
  },
  eksport(tajuk, sumber, ringkasan, kolum, baris) {
    Laporan.pdf({ jenis: 'modul', tajuk, sekolah: (DB.raw('sekolah').find(s => s.id === Auth.sekolahId()) || {}).nama, tarikh_jana: new Date().toISOString(), oleh: Auth.user.nama, sumber, status: 'Dokumen dalaman', demo: Config.demo(), ringkasan, kolum, baris }).catch(e => UI.toast(e.message, 'err'));
  },
  pdfDeskripsi() {
    const D = DB.q('deskripsi_tugas');
    this.eksport('Deskripsi Tugas Guru Perpustakaan dan Media', 'deskripsi_tugas', [`Guru Perpustakaan dan Media: ${Tugas.gpm().map(u => u.nama).join(', ') || '-'}.`, `${D.length} tugas dalam ${BIDANG.length} bidang.`], ['Bidang', 'Tugas', 'Butiran', 'Kekerapan'],
      BIDANG.flatMap(b => D.filter(x => x.bidang === b).map(x => [b, x.tugas, x.butiran || '-', x.kekerapan || '-'])));
  },
  /** Laporan Bahan: Buku / Bukan Buku / Audio Visual (dipanggil oleh Laporan.jana). */
  laporan(L, J) {
    const sama = x => jenisBahan(x) === J;
    const K = DB.q('koleksi').filter(sama), P = DB.q('perolehan').filter(sama), T = DB.q('proses_teknik').filter(sama);
    const kat = new Set(K.map(c => c.kategori)), X = DB.q('pelupusan', p => kat.has(p.kategori));
    const beli = P.filter(p => p.status !== 'Dirancang'), murid = muridSekolah(), jk = jumlah(K, 'jumlah');
    L.sumber = 'koleksi, perolehan, proses_teknik, pelupusan' + (J === 'Buku' ? ', koleksi_ddc' : '');
    L.ringkasan = [
      `Jenis bahan: ${J}.`,
      `Jumlah koleksi: ${nf(jk)} item dalam ${K.length} kategori (${nf(jumlah(K, 'dipinjam'))} dipinjam, ${nf(jumlah(K, 'rosak'))} rosak).`,
      J === 'Buku' && murid ? `Nisbah buku dengan murid: ${(jk / murid).toFixed(1)} : 1 (${nf(murid)} murid; sasaran ${Config.get().sasaran_nisbah || 10} : 1).` : null,
      `Perolehan: ${beli.length} rekod, ${nf(jumlah(beli, 'bil_item'))} item, ${rm(jumlah(beli, 'jumlah_rm'))} (${['SUWA', 'PCG', 'Yuran Khas'].map(k => `${k} ${rm(jumlah(beli.filter(p => p.sumber === k), 'jumlah_rm'))}`).join(', ')}).`,
      `Proses teknik: ${nf(jumlah(T.filter(x => x.peringkat < 5), 'bil_item'))} item masih dalam proses; ${nf(jumlah(T.filter(x => x.peringkat >= 5), 'bil_item'))} item sedia di rak.`,
      `Pelupusan dan hapus kira: ${X.length} rekod melibatkan ${nf(jumlah(X, 'bil_item'))} item.`,
    ].filter(Boolean);
    L.kolum = ['Bahagian', 'Perkara', 'Bilangan', 'Butiran'];
    L.baris = [
      ...K.map(c => ['Koleksi', c.kategori, c.jumlah, `Dipinjam ${c.dipinjam}, rosak ${c.rosak}, lokasi ${c.lokasi || '-'}`]),
      ...(J === 'Buku' ? DB.q('koleksi_ddc').sort((a, b) => a.kelas.localeCompare(b.kelas)).map(d => ['DDC', `${d.kelas} ${d.nama}`, d.bil, '']) : []),
      ...P.map(p => ['Perolehan', p.perihal, p.bil_item, `${p.sumber} • ${rm(p.jumlah_rm)} • ${p.status} • ${fmtT(p.tarikh)}`]),
      ...T.map(x => ['Proses Teknik', x.perihal, x.bil_item, PERINGKAT_PROSES[Math.min(x.peringkat, 5)]]),
      ...X.map(x => [x.jenis, x.kategori, x.bil_item, `${x.sebab || '-'} • ${x.status}`]),
    ];
  },
};
