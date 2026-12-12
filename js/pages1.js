'use strict';
/* AI-LIBTRACK — Halaman (bahagian 1): Papan Pemuka, Perancangan, Tugasan, Pusat Sumber, NILAM, Eviden */

const Pages = {};
const PS = { tugasan: { status: '', kategori: '', cari: '', lewat: false }, pss: 'koleksi', nilamBulan: null, eviden: '', tetapan: 'profil', takwim: null, agenLog: '' };

/* ---------- Komponen kongsi ---------- */
function kepala(tajuk, sub, aksi = '') {
  return `<div class="page-h"><div><h1>${esc(tajuk)}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div><div class="page-act">${aksi}</div></div>${Config.demo() ? '<div class="demo-banner">' + ic('flask-conical') + ' <b>Mod Demonstrasi</b> — data bertanda "Data Demonstrasi"; tiada WhatsApp atau e-mel sebenar dihantar.</div>' : ''}`;
}
function stat(label, nilai, ikon, t = 'navy', sub = '', href = '') {
  return `<${href ? `a href="${href}"` : 'div'} class="stat s-${t}"><div class="stat-ic">${ic(ikon)}</div><div><div class="stat-v">${nilai}</div><div class="stat-l">${esc(label)}</div>${sub ? `<div class="stat-s">${sub}</div>` : ''}</div></${href ? 'a' : 'div'}>`;
}
function jadual(kolum, baris, kosong = 'Tiada rekod.') {
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${kolum.map(k => `<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>${baris.length ? baris.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${kolum.length}" class="empty">${esc(kosong)}</td></tr>`}</tbody></table></div>`;
}
function kad(tajuk, isi, aksi = '', ikon = '') { return `<section class="card"><div class="card-h"><h2>${ikon ? ic(ikon) : ''}${esc(tajuk)}</h2><div>${aksi}</div></div>${isi}</section>`; }
function tabs(senarai, aktif, fn) { return `<div class="tabs" role="tablist">${senarai.map(([k, l]) => `<button role="tab" class="tab ${k === aktif ? 'on' : ''}" aria-selected="${k === aktif}" onclick="${fn}('${k}')">${esc(l)}</button>`).join('')}</div>`; }
function btn(label, onclick, kelas = '', ikon = '') { return `<button class="btn ${kelas}" onclick="${onclick}">${ikon ? ic(ikon) : ''}${label}</button>`; }
function lewatBadge(t) { const d = Tugas.lewat(t); return d ? badge(`Lewat ${d} hari`, 'err') : (Tugas.aktif(t) && Tugas.baki(t) <= 3 && Tugas.baki(t) >= 0 ? badge(Tugas.baki(t) === 0 ? 'Hari ini' : `${Tugas.baki(t)} hari lagi`, 'warn') : '—'); }
function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
function senaraiLog(rows) {
  return rows.length ? `<ul class="feed">${rows.map(r => `<li><span class="feed-ag ag-${r.agen.split(' ')[0].toLowerCase()}">${esc(r.agen)}</span><div><div>${esc(r.keputusan)}</div><small class="muted">${fmtMasa(r.masa)} • ${esc(r.sebab)}</small></div></li>`).join('')}</ul>` : '<p class="empty">Tiada tindakan agen.</p>';
}

/* =================== 1. PAPAN PEMUKA =================== */
Pages['papan-pemuka'] = {
  render() {
    const r = Auth.user.peranan;
    return r === 'PGB' ? this.pgb() : r === 'GPM' ? this.gpm() : this.admin();
  },
  pgb() {
    const a = STRATEGI.analisis({ log: false });
    const k = KPI.kira();
    const T = DB.q('tugasan');
    const dalamProses = T.filter(t => ['Sedang Dilaksanakan', 'Perlu Penambahbaikan', 'Menunggu Pengesahan'].includes(t.status) && !Tugas.lewat(t)).length;
    const p = DB.q('peringatan', x => x.saluran !== 'sistem');
    const kritikal = T.filter(t => Tugas.lewat(t) || (Tugas.aktif(t) && t.keutamaan === 'Tinggi' && Tugas.baki(t) <= 3)).sort((x, y) => Tugas.baki(x) - Tugas.baki(y)).slice(0, 7);
    const notif = DB.q('notifikasi', n => n.sumber === 'PANTAU AI').sort((x, y) => y.dicipta.localeCompare(x.dicipta)).slice(0, 5);
    const urus = DB.q('aktiviti_agen', g => g.agen === 'URUS AI').sort((x, y) => y.masa.localeCompare(x.masa)).slice(0, 4);
    return kepala('Papan Pemuka Pengetua', `Gambaran menyeluruh pengurusan Pusat Sumber Sekolah • ${tarikhPenuh()}`,
      btn('Lihat Laporan', "location.hash='#/laporan'", 'ghost', 'file-bar-chart') + btn('Sahkan Eviden', "location.hash='#/eviden'", 'ghost', 'badge-check') + btn('Luluskan Intervensi', "location.hash='#/bimbingan'", 'primary', 'handshake')) + `
      <div class="stats">
        ${stat('Jumlah Tugasan GPM', a.jumlah, 'list-checks', 'navy', '', '#/tugasan')}
        ${stat('Tugasan Selesai', a.selesai, 'check-circle-2', 'ok', `Kadar ${a.kadar}%`)}
        ${stat('Tugasan Dalam Proses', dalamProses, 'loader', 'info', `${a.menunggu} menunggu pengesahan`)}
        ${stat('Tugasan Tertangguh', a.tertangguh, 'alarm-clock', 'err', 'Melepasi tarikh akhir', '#/tugasan?lewat=1')}
        ${stat('Eviden Belum Disahkan', DB.q('eviden', e => e.status_semakan !== 'Disahkan').length, 'folder-clock', 'gold', '', '#/eviden')}
        ${stat('Prestasi Keseluruhan PSS', k.skor + '%', 'gauge', 'teal', k.tahap, '#/kpi')}
        ${stat('Peringatan Telah Dihantar', p.length, 'send', 'navy', Config.demo() ? 'Termasuk simulasi' : '', '#/peringatan')}
        ${stat('Intervensi Sedang Dilaksanakan', DB.q('intervensi', i => i.status === 'Sedang Dilaksanakan').length, 'handshake', 'teal', `${DB.q('intervensi', i => i.status === 'Menunggu Kelulusan PGB').length} menunggu kelulusan`, '#/bimbingan')}
      </div>
      <div class="grid g2">
        ${kad('Graf Prestasi Bulanan (Skor KPI)', '<div class="chart"><canvas id="c-bulanan"></canvas></div>', '', 'trending-up')}
        ${kad('Carta Status Tugasan', '<div class="chart"><canvas id="c-status"></canvas></div>', '', 'pie-chart')}
      </div>
      <div class="grid g2 kiri-lebar">
        ${kad('Senarai Tugasan Kritikal', jadual(['Tugasan', 'Tarikh Akhir', 'Kelewatan'], kritikal.map(t => [`<a href="#/tugasan?id=${t.id}">${esc(t.nama)}</a><div class="sub-baris">${badge(t.status)} <small class="muted">${t.id} • ${esc(t.keutamaan)}</small></div>`, `<span class="nowrap">${fmtPendek(t.tarikh_akhir)}</span>`, `<span class="nowrap">${lewatBadge(t)}</span>`]), 'Tiada tugasan kritikal.'), '', 'siren')}
        ${kad('Rumusan STRATEGI AI', `<p>${esc(a.ringkasan)}</p><h4>Cadangan utama</h4><ul class="bul">${a.cadangan.slice(0, 4).map(c => `<li>${esc(c)}</li>`).join('')}</ul><p class="note">${ic('info')} Cadangan AI — keputusan akhir dibuat oleh PGB.</p>`, btn('Analisis penuh', "location.hash='#/agen'", 'sm ghost'), 'brain')}
      </div>
      <div class="grid g2">
        ${kad('Notifikasi daripada PANTAU AI', notif.length ? `<ul class="feed">${notif.map(n => `<li><span class="feed-ag ag-pantau">PANTAU</span><div><a href="${esc(n.pautan || '#/peringatan')}"><b>${esc(n.tajuk)}</b></a><div>${esc(n.mesej)}</div><small class="muted">${fmtMasa(n.dicipta)}</small></div></li>`).join('')}</ul>` : '<p class="empty">Tiada notifikasi.</p>', '', 'bell-ring')}
        ${kad('Status Aktiviti URUS AI', `<p><b>${DB.q('isu', i => i.status === 'Terbuka').length}</b> isu dokumentasi terbuka • <b>${DB.q('aktiviti_pss', x => x.status === 'Selesai' && !x.laporan_lengkap).length}</b> laporan aktiviti belum lengkap</p>${senaraiLog(urus)}`, '', 'folder-kanban')}
      </div>`;
  },
  gpm() {
    const me = Auth.user.id;
    const T = DB.q('tugasan', t => t.pegawai_id === me);
    const aktif = T.filter(t => Tugas.aktif(t)).sort((a, b) => a.tarikh_akhir.localeCompare(b.tarikh_akhir));
    const p = DB.q('peringatan', x => x.penerima_id === me).sort((a, b) => b.masa.localeCompare(a.masa)).slice(0, 5);
    const k = KPI.kira();
    return kepala(`Selamat datang, ${Auth.user.nama}`, `Papan Pemuka Guru Perpustakaan dan Media • ${tarikhPenuh()}`,
      btn('Muat Naik Eviden', "location.hash='#/eviden'", 'ghost', 'upload') + btn('Mohon Bantuan PGB', 'Bimbingan.mohon()', 'ghost', 'life-buoy') + btn('URUS AI', "location.hash='#/agen'", 'primary', 'bot')) + `
      <div class="stats">
        ${stat('Tugasan Saya', T.length, 'list-checks', 'navy')}
        ${stat('Sedang Dilaksanakan', aktif.length, 'loader', 'info')}
        ${stat('Tertangguh', T.filter(t => Tugas.lewat(t)).length, 'alarm-clock', 'err')}
        ${stat('Menunggu Pengesahan', T.filter(t => t.status === 'Menunggu Pengesahan').length, 'hourglass', 'gold')}
        ${stat('Selesai dan Disahkan', T.filter(t => t.status === 'Selesai dan Disahkan').length, 'check-circle-2', 'ok')}
        ${stat('Skor KPI PSS', k.skor + '%', 'gauge', 'teal', k.tahap, '#/kpi')}
      </div>
      <div class="grid g2 kiri-lebar">
        ${kad('Tugasan Aktif Saya', jadual(['Tugasan', 'Tarikh Akhir', 'Kemajuan', 'Kelewatan'], aktif.map(t => [`<a href="#/tugasan?id=${t.id}">${esc(t.nama)}</a><div class="sub-baris">${badge(t.status)}${btn('Kemas kini', `Tugasan.kemaskini('${t.id}')`, 'sm ghost', 'pencil')}</div>`, fmtPendekN(t.tarikh_akhir), `<span class="nowrap">${progress(t.kemajuan)}</span>`, `<span class="nowrap">${lewatBadge(t)}</span>`]), 'Tiada tugasan aktif.'), '', 'clipboard-list')}
        ${kad('Peringatan Diterima', jadual(['Masa', 'Tugasan', 'Saluran', ''], p.map(x => [fmtMasaPendek(x.masa), esc(x.tugasan_id), badge(x.saluran, 'info'), x.saluran !== 'sistem' && x.tugasan_id ? btn('Balas', `Peringatan.balas('${x.tugasan_id}','${x.id}')`, 'sm') : '']), 'Tiada peringatan.'), '', 'bell')}
      </div>`;
  },
  admin() {
    const u = DB.raw('pengguna'), c = Config.get();
    const audit = DB.q('log_audit').sort((a, b) => b.masa.localeCompare(a.masa)).slice(0, 8);
    const ralat = DB.q('aktiviti_agen', g => g.ralat).length;
    return kepala('Papan Pemuka Pentadbir Sistem', tarikhPenuh(), btn('Urus Pengguna', "PS.tetapan='pengguna';location.hash='#/tetapan'", 'primary', 'users')) + `
      <div class="stats">
        ${stat('Pengguna Berdaftar', u.length, 'users', 'navy')}
        ${stat('Sekolah Berdaftar', DB.raw('sekolah').length, 'school', 'teal')}
        ${stat('Mod Sistem', c.mod === 'produksi' ? 'Produksi' : 'Demo', 'server', c.mod === 'produksi' ? 'ok' : 'gold')}
        ${stat('WhatsApp API', c.wa_aktif && c.mod === 'produksi' ? 'Aktif' : 'Tidak aktif', 'message-circle', c.wa_aktif ? 'ok' : 'neutral')}
        ${stat('E-mel', c.emel_aktif && c.mod === 'produksi' ? 'Aktif' : 'Tidak aktif', 'mail', c.emel_aktif ? 'ok' : 'neutral')}
        ${stat('Ralat Agen', ralat, 'alert-triangle', ralat ? 'err' : 'ok')}
      </div>
      ${kad('Log Audit Terkini', jadual(['Masa', 'Pengguna', 'Tindakan', 'Butiran'], audit.map(l => [fmtMasaPendek(l.masa), esc(l.nama), esc(l.tindakan), esc(l.butiran)])), btn('Semua log', "PS.tetapan='audit';location.hash='#/tetapan'", 'sm ghost'), 'scroll-text')}`;
  },
  after() {
    if (Auth.user.peranan !== 'PGB' || !window.Chart) return;
    const sk = DB.q('skor_kpi').sort((a, b) => a.bulan.localeCompare(b.bulan));
    const k = KPI.kira();
    const lab = [...sk.map(s => fmtBulan(s.bulan).slice(0, 3) + ' ' + s.bulan.slice(2, 4)), 'Semasa'];
    App.chart('c-bulanan', { type: 'line', data: { labels: lab, datasets: [{ label: 'Skor KPI (%)', data: [...sk.map(s => s.skor), k.skor], borderColor: css('--teal'), backgroundColor: css('--teal') + '22', fill: true, tension: .35, pointRadius: 4 }] }, options: { scales: { y: { min: 0, max: 100 } }, plugins: { legend: { display: false } } } });
    const T = DB.q('tugasan');
    const st = STATUS_TUGASAN.map(s => T.filter(t => t.status === s).length);
    App.chart('c-status', { type: 'doughnut', data: { labels: STATUS_TUGASAN, datasets: [{ data: st, backgroundColor: [css('--c-neutral'), css('--info'), css('--gold'), css('--warn'), css('--ok')], borderWidth: 2, borderColor: css('--surface') }] }, options: { cutout: '62%', plugins: { legend: { position: 'right' } } } });
  },
};

/* =================== 2. PERANCANGAN DAN TAKWIM =================== */
Pages['perancangan'] = {
  render() {
    const m = PS.takwim || bulanIni();
    const ev = DB.q('perancangan', p => p.tarikh.startsWith(m)).map(p => ({ ...p, _j: 'takwim' }));
    const tt = DB.q('tugasan', t => t.tarikh_akhir.startsWith(m)).map(t => ({ id: t.id, tajuk: `Tarikh akhir: ${t.nama}`, tarikh: t.tarikh_akhir, jenis: 'Tarikh Akhir Tugasan', _j: 'tugasan', status: t.status }));
    const semua = [...ev, ...tt].sort((a, b) => a.tarikh.localeCompare(b.tarikh));
    const [y, mm] = m.split('-').map(Number);
    const first = new Date(y, mm - 1, 1).getDay(), days = new Date(y, mm, 0).getDate();
    let sel = '';
    for (let i = 0; i < first; i++) sel += '<div class="cal-c off"></div>';
    for (let d = 1; d <= days; d++) {
      const key = `${m}-${String(d).padStart(2, '0')}`;
      const e = semua.filter(x => x.tarikh === key);
      sel += `<div class="cal-c ${key === hariIni() ? 'hari-ini' : ''}"><span class="cal-d">${d}</span>${e.slice(0, 3).map(x => `<span class="cal-e ${x._j === 'tugasan' ? 'due' : ''}" title="${esc(x.tajuk)}">${esc(x.tajuk)}</span>`).join('')}${e.length > 3 ? `<small>+${e.length - 3}</small>` : ''}</div>`;
    }
    const boleh = Auth.can('takwim.urus');
    return kepala('Perancangan dan Takwim', 'Takwim tahunan PSS, tarikh akhir tugasan dan susulan intervensi',
      (boleh ? btn('Entri Baharu', 'Takwim.borang()', 'ghost', 'plus') + btn('URUS AI: Cadang Takwim Tahunan', 'Takwim.cadang()', 'primary', 'sparkles') : '')) + `
      <section class="card"><div class="card-h"><div class="row">${btn(ic('chevron-left'), `PS.takwim='${tambahBulan(-1, m)}';App.route()`, 'icon-btn')}<h2>${fmtBulan(m)}</h2>${btn(ic('chevron-right'), `PS.takwim='${tambahBulan(1, m)}';App.route()`, 'icon-btn')}</div>${btn('Bulan ini', "PS.takwim=null;App.route()", 'sm ghost')}</div>
      <div class="cal">${HARI.map(h => `<div class="cal-h">${h.slice(0, 3)}</div>`).join('')}${sel}</div></section>
      ${kad(`Senarai Entri — ${fmtBulan(m)}`, jadual(['Tarikh', 'Perkara', 'Jenis', 'Sumber', ''], semua.map(x => [fmtPendekN(x.tarikh), x._j === 'tugasan' ? `<a href="#/tugasan?id=${x.id}">${esc(x.tajuk)}</a>` : esc(x.tajuk) + ' ' + demoTag(x), badge(x.jenis, x._j === 'tugasan' ? 'warn' : 'info'), esc(x.sumber || 'Tugasan'), x._j === 'takwim' && boleh ? btn(ic('trash-2'), `Takwim.padam('${x.id}')`, 'icon-btn sm', '') : ''])))}`;
  },
};
const Takwim = {
  borang() {
    UI.modal({ tajuk: 'Entri Takwim Baharu', isi: `<div class="form"><label>Perkara<input name="tajuk" maxlength="150" required></label><label>Tarikh<input type="date" name="tarikh" value="${hariIni()}"></label><label>Jenis<select name="jenis">${UI.pilihan(['Program', 'Mesyuarat', 'Latihan', 'Pengurusan', 'Laporan', 'Susulan'])}</select></label><label>Catatan<textarea name="catatan" maxlength="500"></textarea></label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => { Auth.perlu('takwim.urus'); const d = UI.data(el); wajib(d, [['tajuk', 'Perkara'], ['tarikh', 'Tarikh']]); DB.insert('perancangan', { ...d, sumber: 'Manual' }); Audit.log('Entri takwim', d.tajuk); c(); UI.toast('Entri takwim disimpan.'); App.route(); } }] });
  },
  cadang() {
    const r = URUS.cadangTakwim();
    UI.modal({ tajuk: `Cadangan Takwim ${r.tahun} — URUS AI`, lebar: 'wide', isi: `<p class="note">${ic('info')} Cadangan berdasarkan templat aktiviti PSS lazim. Pilih entri yang ingin ditambah; tarikh boleh diubah selepas itu.</p>${r.senarai.length ? `<div class="checklist">${r.senarai.map((s, i) => `<label class="chk"><input type="checkbox" name="c${i}" checked> <span><b>${esc(s.tajuk)}</b><br><small class="muted">${fmtBulan(s.tarikh.slice(0, 7))} • ${esc(s.jenis)}</small></span></label>`).join('')}</div>` : '<p class="empty">Semua cadangan telah wujud dalam takwim.</p>'}`,
      butang: r.senarai.length ? [{ label: 'Tambah Pilihan ke Takwim', kelas: 'primary', onClick: (c, el) => { const d = UI.data(el); let n = 0; r.senarai.forEach((s, i) => { if (d['c' + i]) { DB.insert('perancangan', { ...s, catatan: '', sumber: 'Cadangan URUS AI (disahkan pengguna)' }); n++; } }); Audit.log('Takwim cadangan URUS AI diterima', `${n} entri`); c(); UI.toast(`${n} entri ditambah ke takwim.`); App.route(); } }] : [] });
  },
  async padam(id) { if (await UI.sahkan('Padam entri takwim ini?', 'Padam')) { DB.remove('perancangan', id); Audit.log('Entri takwim dipadam', id); App.route(); } },
};

/* =================== 3. PENGURUSAN TUGASAN GPM =================== */
Pages['tugasan'] = {
  render(q) {
    if (q.lewat) PS.tugasan.lewat = true;
    const f = PS.tugasan;
    let T = DB.q('tugasan');
    if (Auth.user.peranan === 'GPM') T = T.filter(t => t.pegawai_id === Auth.user.id);
    if (f.status) T = T.filter(t => t.status === f.status);
    if (f.kategori) T = T.filter(t => t.kategori === f.kategori);
    if (f.lewat) T = T.filter(t => Tugas.lewat(t));
    if (f.cari) { const c = f.cari.toLowerCase(); T = T.filter(t => (t.nama + t.id + t.keterangan).toLowerCase().includes(c)); }
    T.sort((a, b) => Tugas.lewat(b) - Tugas.lewat(a) || a.tarikh_akhir.localeCompare(b.tarikh_akhir));
    return kepala('Pengurusan Tugasan GPM', 'Kelewatan dikira automatik daripada tarikh akhir dan status tugasan',
      btn('Simulasi Peringatan WhatsApp', 'Peringatan.simulasi()', 'ghost', 'message-circle') + (Auth.can('tugasan.cipta') ? btn('Tugasan Baharu', 'Tugasan.borang()', 'primary', 'plus') : '')) + `
      <section class="card"><div class="filters">
        <input type="search" placeholder="Cari tugasan…" value="${esc(f.cari)}" oninput="PS.tugasan.cari=this.value;clearTimeout(window._cr);window._cr=setTimeout(()=>App.route(true),300)" aria-label="Cari tugasan">
        <select onchange="PS.tugasan.status=this.value;App.route()" aria-label="Status"><option value="">Semua status</option>${UI.pilihan(STATUS_TUGASAN, f.status)}</select>
        <select onchange="PS.tugasan.kategori=this.value;App.route()" aria-label="Kategori"><option value="">Semua kategori</option>${UI.pilihan(KATEGORI_TUGASAN, f.kategori)}</select>
        <label class="chk"><input type="checkbox" ${f.lewat ? 'checked' : ''} onchange="PS.tugasan.lewat=this.checked;App.route()"> Tertangguh sahaja</label>
      </div>
      ${jadual(['ID', 'Tugasan', 'Kategori', 'Pegawai', 'Tarikh Akhir', 'Keutamaan', 'Status', 'Kemajuan', 'Kelewatan'], T.map(t => [
        `<a class="nowrap" href="#/tugasan?id=${t.id}">${t.id}</a>`, `<a href="#/tugasan?id=${t.id}"><b>${esc(t.nama)}</b></a> ${demoTag(t)}`, esc(t.kategori), esc(namaPendek(namaPengguna(t.pegawai_id))), `<span class="nowrap">${fmtPendek(t.tarikh_akhir)}</span>`,
        badge(t.keutamaan, t.keutamaan === 'Tinggi' ? 'err' : t.keutamaan === 'Sederhana' ? 'gold' : 'neutral'), badge(t.status), progress(t.kemajuan), lewatBadge(t)]), 'Tiada tugasan sepadan.')}
      <p class="muted small">${T.length} tugasan dipaparkan.</p></section>`;
  },
  after(q) { if (q.id) Tugasan.buka(q.id); },
};

const Tugasan = {
  buka(id) {
    const t = DB.get('tugasan', id);
    if (!t) return UI.toast('Tugasan tidak ditemui atau di luar skop sekolah anda.', 'err');
    const kem = DB.q('kemajuan_tugasan', k => k.tugasan_id === id).sort((a, b) => b.masa.localeCompare(a.masa));
    const per = DB.q('peringatan', p => p.tugasan_id === id).sort((a, b) => b.masa.localeCompare(a.masa));
    const ev = DB.q('eviden', e => e.tugasan_id === id);
    const res = DB.q('respons_whatsapp', r => r.tugasan_id === id);
    const u = Auth.user;
    const butang = [];
    if (u.id === t.pegawai_id && Auth.can('tugasan.kemaskini') && t.status !== 'Selesai dan Disahkan') butang.push({ label: 'Kemas Kini Kemajuan', kelas: 'primary', onClick: c => { c(); Tugasan.kemaskini(id); } });
    if (u.id === t.pegawai_id && Tugas.aktif(t)) butang.push({ label: 'Balas Peringatan', onClick: c => { c(); Peringatan.balas(id); } });
    if (Auth.can('tugasan.sahkan') && t.status === 'Menunggu Pengesahan') butang.push({ label: 'Sahkan / Semak', kelas: 'primary', onClick: c => { c(); Tugasan.sahkan(id); } });
    if (Auth.can('tugasan.cipta')) butang.push({ label: 'Sunting', onClick: c => { c(); Tugasan.borang(id); } });
    butang.push({ label: 'Simulasi Peringatan WhatsApp', onClick: () => Peringatan.pratonton(id) });
    UI.modal({ tajuk: `${t.id} — ${t.nama}`, lebar: 'wide', butang, isi: `
      ${demoTag(t)}
      <dl class="dl">
        <dt>Keterangan</dt><dd>${esc(t.keterangan)}</dd><dt>Kategori</dt><dd>${esc(t.kategori)}</dd><dt>Pegawai bertanggungjawab</dt><dd>${esc(namaPengguna(t.pegawai_id))}</dd>
        <dt>Tarikh mula</dt><dd>${fmtT(t.tarikh_mula)}</dd><dt>Tarikh akhir</dt><dd>${fmtT(t.tarikh_akhir)} ${lewatBadge(t)}</dd><dt>Keutamaan</dt><dd>${esc(t.keutamaan)}</dd>
        <dt>Status</dt><dd>${badge(t.status)}</dd><dt>Kemajuan</dt><dd>${progress(t.kemajuan)}</dd><dt>Catatan GPM</dt><dd>${esc(t.catatan_gpm) || '—'}</dd>
        <dt>Maklum balas PGB</dt><dd>${esc(t.maklum_balas_pgb) || '—'}</dd><dt>Tarikh pengesahan</dt><dd>${fmtT(t.tarikh_pengesahan)}</dd>
        ${t.anggaran_siap ? `<dt>Anggaran siap (GPM)</dt><dd>${fmtT(t.anggaran_siap)}</dd>` : ''}
      </dl>
      <h4>${ic('folder-open')} Eviden (${ev.length})</h4>${ev.length ? `<ul class="bul">${ev.map(e => `<li>${esc(e.nama_fail)} — ${badge(e.status_semakan)}</li>`).join('')}</ul>` : '<p class="muted">Tiada eviden.</p>'}
      <h4>${ic('history')} Sejarah Kemajuan</h4>${jadual(['Masa', 'Oleh', 'Status', 'Kemajuan', 'Catatan'], kem.map(k => [fmtMasaPendek(k.masa), esc(namaPendek(namaPengguna(k.oleh))), badge(k.status), `${k.kemajuan}%`, esc(k.catatan)]))}
      <h4>${ic('bell-ring')} Sejarah Peringatan</h4>${jadual(['Masa', 'Peringkat', 'Saluran', 'Status'], per.map(p => [fmtMasaPendek(p.masa), esc(NAMA_PERINGKAT[p.peringkat] || p.peringkat), badge(p.saluran, 'info'), badge(p.status)]))}
      ${res.length ? `<h4>${ic('message-square-reply')} Respons GPM</h4>${jadual(['Masa', 'Respons', 'Catatan'], res.map(r => [fmtMasaPendek(r.masa), badge(r.respons, r.respons === 'PERLU BANTUAN' ? 'err' : r.respons === 'SELESAI' ? 'ok' : 'info'), esc(r.catatan)]))}` : ''}` });
  },
  borang(id) {
    Auth.perlu('tugasan.cipta');
    const t = id ? DB.get('tugasan', id) : {};
    const gpm = Tugas.gpm();
    UI.modal({ tajuk: id ? `Sunting ${id}` : 'Tugasan Baharu', isi: `<div class="form">
      <label>Nama tugasan<input name="nama" maxlength="150" value="${esc(t.nama || '')}"></label>
      <label>Keterangan<textarea name="keterangan" maxlength="1000">${esc(t.keterangan || '')}</textarea></label>
      <div class="f2"><label>Kategori<select name="kategori">${UI.pilihan(KATEGORI_TUGASAN, t.kategori)}</select></label><label>Keutamaan<select name="keutamaan">${UI.pilihan(KEUTAMAAN, t.keutamaan || 'Sederhana')}</select></label></div>
      <label>Pegawai bertanggungjawab<select name="pegawai_id">${UI.pilihan(gpm.map(g => [g.id, g.nama]), t.pegawai_id)}</select></label>
      <div class="f2"><label>Tarikh mula<input type="date" name="tarikh_mula" value="${t.tarikh_mula || hariIni()}"></label><label>Tarikh akhir<input type="date" name="tarikh_akhir" value="${t.tarikh_akhir || tambahHari(14)}"></label></div></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => {
        const d = UI.data(el);
        wajib(d, [['nama', 'Nama tugasan'], ['pegawai_id', 'Pegawai bertanggungjawab'], ['tarikh_mula', 'Tarikh mula'], ['tarikh_akhir', 'Tarikh akhir']]);
        if (d.tarikh_akhir < d.tarikh_mula) throw new Error('Tarikh akhir tidak boleh lebih awal daripada tarikh mula.');
        if (id) { DB.update('tugasan', id, d); Audit.log('Tugasan dikemas kini', `${id}: ${d.nama}`); }
        else {
          const r = DB.insert('tugasan', { ...d, status: 'Belum Mula', kemajuan: 0, catatan_gpm: '', maklum_balas_pgb: '', tarikh_pengesahan: null });
          Notif.add({ pengguna_id: d.pegawai_id, tajuk: 'Tugasan baharu', mesej: `PGB menetapkan tugasan "${d.nama}" (tarikh akhir ${fmtT(d.tarikh_akhir)}).`, sumber: 'PGB', pautan: `#/tugasan?id=${r.id}` });
          Audit.log('Tugasan dicipta', `${r.id}: ${d.nama}`);
        }
        c(); UI.toast('Tugasan disimpan.'); App.route();
      } }] });
  },
  kemaskini(id) {
    const t = DB.get('tugasan', id);
    if (!t || t.pegawai_id !== Auth.user.id) return UI.toast('Hanya pegawai bertanggungjawab boleh mengemas kini tugasan ini.', 'err');
    UI.modal({ tajuk: `Kemas Kini: ${t.nama}`, isi: `<div class="form">
      <label>Kemajuan: <b id="kv">${t.kemajuan}%</b><input type="range" name="kemajuan" min="0" max="100" step="5" value="${t.kemajuan}" oninput="document.getElementById('kv').textContent=this.value+'%'"></label>
      <label>Status<select name="status">${UI.pilihan(['Sedang Dilaksanakan', 'Menunggu Pengesahan'], t.status === 'Menunggu Pengesahan' ? t.status : 'Sedang Dilaksanakan')}</select></label>
      <small class="muted">Pilih "Menunggu Pengesahan" apabila tugasan siap — PGB akan mengesahkan. Peringatan dihentikan selepas pengesahan.</small>
      <label>Catatan / sebab kelewatan (jika ada)<textarea name="catatan" maxlength="500">${esc(t.catatan_gpm || '')}</textarea></label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => {
        Auth.perlu('tugasan.kemaskini');
        const d = UI.data(el);
        if (d.status === 'Menunggu Pengesahan') d.kemajuan = 100;
        DB.update('tugasan', id, { kemajuan: d.kemajuan, status: d.status, catatan_gpm: d.catatan, ...(d.status === 'Menunggu Pengesahan' ? { tarikh_dihantar: hariIni() } : {}) });
        DB.insert('kemajuan_tugasan', { tugasan_id: id, kemajuan: d.kemajuan, status: d.status, catatan: d.catatan, oleh: Auth.user.id, masa: new Date().toISOString() });
        if (d.status === 'Menunggu Pengesahan') {
          Notif.add({ peranan: 'PGB', tajuk: 'Tugasan menunggu pengesahan', mesej: `"${t.nama}" dihantar untuk pengesahan.`, sumber: 'GPM', pautan: `#/tugasan?id=${id}` });
          if (!DB.q('eviden', e => e.tugasan_id === id).length) UI.toast('Peringatan: sila muat naik eviden untuk memudahkan pengesahan PGB.', 'warn');
        }
        Audit.log('Kemajuan tugasan', `${id}: ${d.kemajuan}% (${d.status})`);
        c(); UI.toast('Kemajuan dikemas kini.'); App.route(); App.refreshBadge();
      } }] });
  },
  sahkan(id) {
    const t = DB.get('tugasan', id);
    const ev = DB.q('eviden', e => e.tugasan_id === id).length;
    UI.modal({ tajuk: `Pengesahan PGB: ${t.nama}`, isi: `<div class="form">
      ${ev ? `<p>${ic('paperclip')} ${ev} eviden dilampirkan.</p>` : `<p class="note warn">${ic('alert-triangle')} Tiada eviden dilampirkan bagi tugasan ini.</p>`}
      <label>Keputusan<select name="keputusan">${UI.pilihan(['Selesai dan Disahkan', 'Perlu Penambahbaikan'])}</select></label>
      <label>Maklum balas PGB<textarea name="mb" maxlength="500"></textarea></label></div>`,
      butang: [{ label: 'Sahkan Keputusan', kelas: 'primary', onClick: (c, el) => {
        Auth.perlu('tugasan.sahkan');
        const d = UI.data(el);
        const p = { status: d.keputusan, maklum_balas_pgb: d.mb };
        if (d.keputusan === 'Selesai dan Disahkan') Object.assign(p, { tarikh_pengesahan: hariIni(), tarikh_selesai: t.tarikh_dihantar || hariIni(), kemajuan: 100 });
        else p.kemajuan = Math.min(t.kemajuan, 90);
        DB.update('tugasan', id, p);
        DB.insert('kemajuan_tugasan', { tugasan_id: id, kemajuan: p.kemajuan, status: d.keputusan, catatan: 'PGB: ' + (d.mb || d.keputusan), oleh: Auth.user.id, masa: new Date().toISOString() });
        if (d.keputusan === 'Selesai dan Disahkan') logAgen('PANTAU AI', 'imbas_tugasan', { sebab: `Tugasan ${id} disahkan selesai oleh PGB`, data: `tugasan ${id}`, keputusan: 'Semua peringatan bagi tugasan ini dihentikan.' });
        Notif.add({ pengguna_id: t.pegawai_id, tajuk: `Tugasan ${d.keputusan === 'Selesai dan Disahkan' ? 'disahkan' : 'perlu penambahbaikan'}`, mesej: `"${t.nama}": ${d.mb || d.keputusan}`, sumber: 'PGB', pautan: `#/tugasan?id=${id}` });
        Audit.log('Pengesahan tugasan', `${id}: ${d.keputusan}`);
        c(); UI.toast('Keputusan pengesahan direkod.'); App.route(); App.refreshBadge();
      } }] });
  },
};

/* =================== 4. PENGURUSAN PUSAT SUMBER =================== */
Pages['pusat-sumber'] = {
  render() {
    const t = PS.pss, boleh = Auth.can('koleksi.urus');
    let isi = '';
    if (t === 'koleksi') {
      const k = DB.q('koleksi');
      const j = k.reduce((s, c) => s + c.jumlah, 0);
      isi = `<div class="stats s3">${stat('Jumlah Koleksi', j.toLocaleString('ms-MY'), 'library', 'navy')}${stat('Sedang Dipinjam', k.reduce((s, c) => s + c.dipinjam, 0), 'book-up', 'info')}${stat('Item Rosak', k.reduce((s, c) => s + c.rosak, 0), 'book-x', 'warn')}</div>
        ${kad('Koleksi dan Inventori', jadual(['Kategori', 'Jumlah', 'Dipinjam', 'Rosak', 'Tersedia', 'Lokasi', ''], k.map(c => [esc(c.kategori) + ' ' + demoTag(c), c.jumlah, c.dipinjam, c.rosak, c.jumlah - c.dipinjam - c.rosak, esc(c.lokasi), boleh ? btn(ic('pencil'), `PSS.koleksi('${c.id}')`, 'icon-btn sm') : ''])),
          btn('URUS AI: Semak Koleksi', 'PSS.semakKoleksi()', 'sm ghost', 'sparkles') + (boleh ? btn('Tambah', 'PSS.koleksi()', 'sm primary', 'plus') : ''))}`;
    } else if (t === 'statistik') {
      const p = DB.q('pinjaman').sort((a, b) => a.bulan.localeCompare(b.bulan));
      isi = `<div class="grid g2">${kad('Trend Penggunaan PSS', '<div class="chart"><canvas id="c-pinjam"></canvas></div>', btn('URUS AI: Analisis Penggunaan', 'PSS.analisis()', 'sm ghost', 'sparkles'), 'line-chart')}
        ${kad('Rekod Bulanan (agregat — tiada data peribadi murid)', jadual(['Bulan', 'Pinjaman', 'Pengunjung', 'Pinjaman Digital'], p.map(x => [fmtBulan(x.bulan) + ' ' + demoTag(x), x.bil_pinjaman, x.bil_pengunjung, x.pinjaman_digital])), boleh ? btn('Rekod Bulan', 'PSS.pinjaman()', 'sm primary', 'plus') : '')}</div>`;
    } else {
      const a = DB.q('aktiviti_pss').sort((x, y) => (y.tarikh || '').localeCompare(x.tarikh || ''));
      const b2 = Auth.can('aktiviti.urus');
      isi = kad('Aktiviti PSS', jadual(['Aktiviti', 'Tarikh', 'Tempat', 'Peserta', 'Status', 'Laporan', ''], a.map(x => [`<b>${esc(x.nama)}</b> ${demoTag(x)}`, fmtPendekN(x.tarikh), esc(x.tempat || '—'), x.bil_peserta ?? '—', badge(x.status), x.laporan_lengkap ? badge('Lengkap', 'ok') : badge('Belum lengkap', 'warn'),
        `<div class="row">${btn('Jana Laporan', `PSS.janaLaporan('${x.id}')`, 'sm', 'file-text')}${b2 ? btn(ic('pencil'), `PSS.aktiviti('${x.id}')`, 'icon-btn sm') : ''}</div>`])),
        btn('URUS AI: Semak Kelengkapan', 'Agen.urusSemak()', 'sm ghost', 'sparkles') + (b2 ? btn('Aktiviti Baharu', 'PSS.aktiviti()', 'sm primary', 'plus') : ''));
    }
    return kepala('Pengurusan Pusat Sumber', 'Koleksi, inventori, statistik penggunaan dan aktiviti PSS') + tabs([['koleksi', 'Koleksi & Inventori'], ['statistik', 'Statistik Penggunaan'], ['aktiviti', 'Aktiviti PSS']], t, 'pssTab') + isi;
  },
  after() {
    if (PS.pss !== 'statistik' || !window.Chart) return;
    const p = DB.q('pinjaman').sort((a, b) => a.bulan.localeCompare(b.bulan));
    App.chart('c-pinjam', { type: 'bar', data: { labels: p.map(x => fmtBulan(x.bulan).slice(0, 3)), datasets: [{ label: 'Pinjaman', data: p.map(x => x.bil_pinjaman), backgroundColor: css('--teal') }, { label: 'Pengunjung', data: p.map(x => x.bil_pengunjung), backgroundColor: css('--navy-2') }, { type: 'line', label: 'Pinjaman digital (paksi kanan)', data: p.map(x => x.pinjaman_digital), borderColor: css('--gold'), backgroundColor: css('--gold'), yAxisID: 'y1', tension: .3 }] }, options: { scales: { y: { beginAtZero: true }, y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false } } } } });
  },
};
function pssTab(k) { PS.pss = k; App.route(); }

const PSS = {
  koleksi(id) {
    const k = id ? DB.get('koleksi', id) : {};
    UI.modal({ tajuk: id ? 'Sunting Koleksi' : 'Tambah Kategori Koleksi', isi: `<div class="form"><label>Kategori<input name="kategori" maxlength="100" value="${esc(k.kategori || '')}"></label><div class="f2"><label>Jumlah<input type="number" min="0" name="jumlah" value="${k.jumlah ?? 0}"></label><label>Dipinjam<input type="number" min="0" name="dipinjam" value="${k.dipinjam ?? 0}"></label></div><div class="f2"><label>Rosak<input type="number" min="0" name="rosak" value="${k.rosak ?? 0}"></label><label>Lokasi<input name="lokasi" maxlength="80" value="${esc(k.lokasi || '')}"></label></div></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => { Auth.perlu('koleksi.urus'); const d = UI.data(el); wajib(d, [['kategori', 'Kategori'], ['jumlah', 'Jumlah']]); if (d.dipinjam + d.rosak > d.jumlah) throw new Error('Dipinjam + rosak melebihi jumlah koleksi.'); id ? DB.update('koleksi', id, d) : DB.insert('koleksi', d); Audit.log('Koleksi dikemas kini', d.kategori); c(); App.route(); } }] });
  },
  pinjaman() {
    UI.modal({ tajuk: 'Rekod Statistik Bulanan', isi: `<div class="form"><label>Bulan<input type="month" name="bulan" value="${bulanIni()}"></label><div class="f2"><label>Bilangan pinjaman<input type="number" min="0" name="bil_pinjaman"></label><label>Bilangan pengunjung<input type="number" min="0" name="bil_pengunjung"></label></div><label>Pinjaman digital<input type="number" min="0" name="pinjaman_digital" value="0"></label><p class="note">${ic('shield')} Rekod agregat sahaja — tiada nama atau data peribadi murid disimpan.</p></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => { Auth.perlu('koleksi.urus'); const d = UI.data(el); wajib(d, [['bulan', 'Bulan'], ['bil_pinjaman', 'Bilangan pinjaman'], ['bil_pengunjung', 'Bilangan pengunjung']]); const ada = DB.q('pinjaman', p => p.bulan === d.bulan)[0]; ada ? DB.update('pinjaman', ada.id, d) : DB.insert('pinjaman', d); Audit.log('Statistik penggunaan', d.bulan); c(); App.route(); } }] });
  },
  aktiviti(id) {
    const a = id ? DB.get('aktiviti_pss', id) : {};
    const f = (k, l, type = 'text') => type === 'area' ? `<label>${l}<textarea name="${k}" maxlength="1000">${esc(a[k] ?? '')}</textarea></label>` : `<label>${l}<input type="${type}" name="${k}" value="${esc(a[k] ?? '')}"></label>`;
    UI.modal({ tajuk: id ? 'Sunting Aktiviti PSS' : 'Aktiviti PSS Baharu', lebar: 'wide', isi: `<div class="form">${f('nama', 'Nama program')}<div class="f2">${f('tarikh', 'Tarikh', 'date')}${f('tempat', 'Tempat')}</div>${f('objektif', 'Objektif', 'area')}<div class="f2">${f('sasaran', 'Sasaran peserta')}${f('bil_peserta', 'Bilangan peserta', 'number')}</div>${f('aktiviti', 'Aktiviti yang dilaksanakan', 'area')}${f('pencapaian', 'Pencapaian', 'area')}${f('cabaran', 'Cabaran', 'area')}${f('cadangan', 'Cadangan penambahbaikan', 'area')}
      <div class="f2"><label>Status<select name="status">${UI.pilihan(['Dirancang', 'Selesai'], a.status)}</select></label><label>Tugasan berkaitan<select name="tugasan_id"><option value="">— Tiada —</option>${UI.pilihan(DB.q('tugasan').map(t => [t.id, `${t.id} ${t.nama}`]), a.tugasan_id)}</select></label></div>
      <label class="chk"><input type="checkbox" name="laporan_lengkap" ${a.laporan_lengkap ? 'checked' : ''}> Laporan aktiviti telah lengkap</label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => {
        Auth.perlu('aktiviti.urus');
        const d = UI.data(el); wajib(d, [['nama', 'Nama program']]);
        Object.keys(d).forEach(k => { if (d[k] === '') d[k] = null; });
        id ? DB.update('aktiviti_pss', id, d) : DB.insert('aktiviti_pss', d);
        if (id && d.laporan_lengkap) DB.q('isu', i => i.aktiviti_id === id && i.status === 'Terbuka').forEach(i => URUS.medanKurang(d).length === 0 && DB.update('isu', i.id, { status: 'Selesai' }));
        Audit.log('Aktiviti PSS disimpan', d.nama); c(); UI.toast('Aktiviti disimpan.'); App.route();
      } }] });
  },
  janaLaporan(id) {
    const d = URUS.draftLaporan(id);
    UI.modal({ tajuk: 'Draf Laporan Aktiviti — URUS AI', lebar: 'wide', isi: `<p class="note">${ic('sparkles')} Draf dijana daripada data yang direkodkan sahaja. Bahagian bertanda <span class="missing">${TIADA}</span> perlu dilengkapkan oleh GPM — AI tidak mereka-reka fakta.</p>
      <div class="doc"><h3>${esc(d.tajuk)}</h3>${d.bahagian.map(([k, v]) => `<div class="doc-row"><b>${esc(k)}</b><span class="${v.kosong ? 'missing' : ''}">${esc(v.teks)}</span></div>`).join('')}</div>`,
      butang: [{ label: 'Eksport PDF', onClick: () => Laporan.pdf(Laporan.dariDraf(d)) }, { label: 'Eksport Excel', onClick: () => Laporan.excel(Laporan.dariDraf(d)) }, ...(Auth.can('aktiviti.urus') ? [{ label: 'Lengkapkan Maklumat', kelas: 'primary', onClick: c => { c(); PSS.aktiviti(id); } }] : [])] });
  },
  semakKoleksi() { const r = URUS.semakKoleksi(); Agen.papar('URUS AI — Semakan Koleksi', `<p>Jumlah koleksi: <b>${r.jumlah}</b></p><ul class="bul">${r.dapatan.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`); },
  analisis() { const r = URUS.analisisPenggunaan(); Agen.papar('URUS AI — Analisis Penggunaan PSS', Agen.faktaAndaian(r.fakta, r.andaian)); },
};

/* =================== 5. PROGRAM NILAM DAN LITERASI =================== */
Pages['nilam'] = {
  render() {
    const semua = DB.q('program_nilam');
    const bulanSenarai = [...new Set(semua.map(n => n.bulan))].sort().reverse();
    const m = PS.nilamBulan || bulanSenarai[0] || bulanIni();
    const r = semua.filter(n => n.bulan === m).sort((a, b) => a.kelas.localeCompare(b.kelas));
    const murid = r.reduce((s, n) => s + n.bil_murid, 0), bac = r.reduce((s, n) => s + n.jumlah_bacaan, 0);
    const bawah = r.filter(n => n.jumlah_bacaan / n.bil_murid < n.sasaran_per_murid);
    const lit = DB.q('aktiviti_pss');
    return kepala('Program NILAM dan Literasi', 'Rekod bacaan diagregat mengikut kelas (tiada data peribadi murid dihantar ke AI)', Auth.can('nilam.urus') ? btn('Rekod NILAM', 'Nilam.borang()', 'primary', 'plus') : '') + `
      <div class="filters card"><label>Bulan <select onchange="PS.nilamBulan=this.value;App.route()">${UI.pilihan(bulanSenarai.map(b => [b, fmtBulan(b)]), m)}</select></label></div>
      <div class="stats s3">${stat('Jumlah Bacaan', bac, 'book-open', 'teal', fmtBulan(m))}${stat('Purata Bacaan / Murid', murid ? (bac / murid).toFixed(2) : 0, 'user-round', 'navy', 'Sasaran 4 buah')}${stat('Kelas Bawah Sasaran', bawah.length, 'trending-down', bawah.length ? 'warn' : 'ok')}</div>
      <div class="grid g2">
        ${kad('Bacaan Mengikut Kelas', '<div class="chart"><canvas id="c-nilam"></canvas></div>', '', 'bar-chart-3')}
        ${kad('Analisis URUS AI', `<ul class="bul">${bawah.length ? bawah.map(n => `<li>${esc(n.kelas)}: purata ${(n.jumlah_bacaan / n.bil_murid).toFixed(2)} buah/murid — di bawah sasaran ${n.sasaran_per_murid}. <i>Cadangan: sesi bacaan berpandu bersama guru kelas.</i></li>`).join('') : '<li>Semua kelas mencapai sasaran.</li>'}</ul><p class="note">${ic('info')} Fakta dikira daripada rekod kelas; cadangan perlu dinilai oleh GPM.</p>`, '', 'sparkles')}
      </div>
      ${kad(`Rekod NILAM — ${fmtBulan(m)}`, jadual(['Kelas', 'Bil. Murid', 'Jumlah Bacaan', 'Purata / Murid', 'Sasaran', 'Status', ''], r.map(n => { const p = n.jumlah_bacaan / n.bil_murid; return [esc(n.kelas) + ' ' + demoTag(n), n.bil_murid, n.jumlah_bacaan, p.toFixed(2), n.sasaran_per_murid, p >= n.sasaran_per_murid ? badge('Capai', 'ok') : badge('Bawah sasaran', 'warn'), Auth.can('nilam.urus') ? btn(ic('pencil'), `Nilam.borang('${n.id}')`, 'icon-btn sm') : '']; })))}
      ${kad('Program Literasi', jadual(['Program', 'Tarikh', 'Peserta', 'Status'], lit.map(a => [esc(a.nama), fmtPendekN(a.tarikh), a.bil_peserta ?? '—', badge(a.status)])))}`;
  },
  after() {
    if (!window.Chart) return;
    const semua = DB.q('program_nilam');
    const m = PS.nilamBulan || [...new Set(semua.map(n => n.bulan))].sort().reverse()[0];
    const r = semua.filter(n => n.bulan === m).sort((a, b) => a.kelas.localeCompare(b.kelas));
    App.chart('c-nilam', { type: 'bar', data: { labels: r.map(n => n.kelas), datasets: [{ label: 'Purata bacaan / murid', data: r.map(n => +(n.jumlah_bacaan / n.bil_murid).toFixed(2)), backgroundColor: r.map(n => n.jumlah_bacaan / n.bil_murid >= n.sasaran_per_murid ? css('--teal') : css('--gold')) }, { type: 'line', label: 'Sasaran', data: r.map(n => n.sasaran_per_murid), borderColor: css('--err'), borderDash: [6, 4], pointRadius: 0 }] } });
  },
};
const Nilam = {
  borang(id) {
    const n = id ? DB.get('program_nilam', id) : { bulan: bulanIni(), sasaran_per_murid: 4 };
    UI.modal({ tajuk: id ? 'Sunting Rekod NILAM' : 'Rekod NILAM Baharu', isi: `<div class="form"><div class="f2"><label>Kelas<input name="kelas" maxlength="40" value="${esc(n.kelas || '')}"></label><label>Bulan<input type="month" name="bulan" value="${n.bulan}"></label></div><div class="f2"><label>Bilangan murid<input type="number" min="1" name="bil_murid" value="${n.bil_murid ?? ''}"></label><label>Jumlah bacaan<input type="number" min="0" name="jumlah_bacaan" value="${n.jumlah_bacaan ?? ''}"></label></div><label>Sasaran bacaan / murid / bulan<input type="number" min="0" step="0.5" name="sasaran_per_murid" value="${n.sasaran_per_murid}"></label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => { Auth.perlu('nilam.urus'); const d = UI.data(el); wajib(d, [['kelas', 'Kelas'], ['bulan', 'Bulan'], ['bil_murid', 'Bilangan murid'], ['jumlah_bacaan', 'Jumlah bacaan']]); if (d.bil_murid < 1) throw new Error('Bilangan murid mesti sekurang-kurangnya 1.'); id ? DB.update('program_nilam', id, d) : DB.insert('program_nilam', d); Audit.log('Rekod NILAM', `${d.kelas} ${d.bulan}`); c(); PS.nilamBulan = d.bulan; App.route(); } }] });
  },
};

/* =================== 6. PENGURUSAN EVIDEN =================== */
const JENIS_FAIL = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
Pages['eviden'] = {
  render() {
    let E = DB.q('eviden').sort((a, b) => b.tarikh_muat_naik.localeCompare(a.tarikh_muat_naik));
    if (PS.eviden) E = E.filter(e => e.status_semakan === PS.eviden);
    const up = Auth.can('eviden.muatnaik');
    return kepala('Pengurusan Eviden', 'Muat naik, klasifikasi (dibantu URUS AI), semakan PGB dan rekod audit') + `
      ${up ? kad('Muat Naik Eviden', `<div class="form f-up">
        <label>Fail (PDF, Word, Excel, JPEG, PNG — maks. 5 MB)<input type="file" id="ev-fail" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" onchange="Eviden.pilih(this)"></label>
        <label>Kategori <small id="ev-cadang" class="muted"></small><select id="ev-kat">${UI.pilihan(KATEGORI_EVIDEN)}</select></label>
        <label>Tugasan berkaitan<select id="ev-tug"><option value="">— Tiada —</option>${UI.pilihan(DB.q('tugasan', t => t.pegawai_id === Auth.user.id).map(t => [t.id, `${t.id} ${t.nama}`]))}</select></label>
        <label>Aktiviti berkaitan<select id="ev-ak"><option value="">— Tiada —</option>${UI.pilihan(DB.q('aktiviti_pss').map(a => [a.id, a.nama]))}</select></label>
        <div>${btn('Muat Naik', 'Eviden.muatNaik()', 'primary', 'upload')}</div></div>`, '', 'upload') : ''}
      <section class="card"><div class="filters"><select onchange="PS.eviden=this.value;App.route()" aria-label="Status semakan"><option value="">Semua status semakan</option>${UI.pilihan(['Belum Disemak', 'Disahkan', 'Perlu Pembetulan'], PS.eviden)}</select></div>
      ${jadual(['Nama Fail', 'Kategori', 'Pemilik', 'Tarikh Muat Naik', 'Pautan', 'Status Semakan', 'Komen PGB', ''], E.map(e => [
        `${ic(e.jenis.startsWith('image') ? 'image' : e.jenis.includes('pdf') ? 'file-text' : e.jenis.includes('sheet') ? 'file-spreadsheet' : 'file')} ${esc(e.nama_fail)} ${demoTag(e)}`, esc(e.kategori), esc(namaPendek(namaPengguna(e.pemilik_id))), fmtMasaPendek(e.tarikh_muat_naik),
        [e.tugasan_id && `<a href="#/tugasan?id=${e.tugasan_id}">${e.tugasan_id}</a>`, e.aktiviti_id && esc(e.aktiviti_id)].filter(Boolean).join(', ') || '—',
        badge(e.status_semakan), esc(e.komen_pgb || '—'),
        `<div class="row">${btn(ic('eye'), `Eviden.lihat('${e.id}')`, 'icon-btn sm')}${btn(ic('history'), `Eviden.sejarah('${e.id}')`, 'icon-btn sm')}${Auth.can('eviden.semak') ? btn('Semak', `Eviden.semak('${e.id}')`, 'sm') : ''}${e.pemilik_id === Auth.user.id ? btn(ic('tag'), `Eviden.kategori('${e.id}')`, 'icon-btn sm') : ''}</div>`]))}</section>`;
  },
};
const Eviden = {
  pilih(inp) {
    const f = inp.files[0];
    if (!f) return;
    const r = URUS.cadangKategori(f.name, f.type);
    document.getElementById('ev-kat').value = r.kategori;
    document.getElementById('ev-cadang').innerHTML = `— Cadangan URUS AI: <b>${esc(r.kategori)}</b> (${esc(r.sebab)}; keyakinan ${r.keyakinan}). Anda boleh membetulkannya.`;
    logAgen('URUS AI', 'cadang_kategori', { sebab: `Fail dipilih: ${f.name}`, data: `nama fail & jenis MIME (${f.type || 'tidak diketahui'})`, keputusan: `Cadangan kategori: ${r.kategori}`, kelulusan: 'Boleh diubah pengguna' });
  },
  async muatNaik() {
    try {
      Auth.perlu('eviden.muatnaik');
      const f = document.getElementById('ev-fail').files[0];
      if (!f) throw new Error('Sila pilih fail.');
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      if (!JENIS_FAIL[ext]) throw new Error('Jenis fail tidak disokong. Gunakan PDF, Word, Excel, JPEG atau PNG.');
      if (f.type && !Object.values(JENIS_FAIL).includes(f.type)) throw new Error('Jenis kandungan fail tidak sepadan dengan sambungan fail.');
      if (f.size > 5 * 1024 * 1024) throw new Error('Saiz fail melebihi 5 MB.');
      const nama = f.name.replace(/[^\w.\- ()]/g, '_').slice(0, 120);
      const kat = document.getElementById('ev-kat').value;
      const cad = URUS.cadangKategori(f.name, f.type).kategori;
      const e = DB.insert('eviden', { nama_fail: nama, jenis: f.type || JENIS_FAIL[ext], saiz: f.size, kategori: kat, kategori_cadangan_ai: cad, tugasan_id: document.getElementById('ev-tug').value || null, aktiviti_id: document.getElementById('ev-ak').value || null, pemilik_id: Auth.user.id, tarikh_muat_naik: new Date().toISOString(), status_semakan: 'Belum Disemak', komen_pgb: '', ada_fail: true, sejarah: [{ masa: new Date().toISOString(), oleh: Auth.user.id, tindakan: `Dimuat naik (kategori: ${kat}${kat !== cad ? `; cadangan AI "${cad}" dibetulkan pengguna` : ''})` }] });
      await FileStore.put(e.id, f);
      Notif.add({ peranan: 'PGB', tajuk: 'Eviden baharu untuk semakan', mesej: `${nama} (${kat}) dimuat naik oleh ${Auth.user.nama}.`, sumber: 'GPM', pautan: '#/eviden' });
      Audit.log('Eviden dimuat naik', `${e.id}: ${nama}`);
      UI.toast('Eviden berjaya dimuat naik.'); App.route();
    } catch (err) { UI.toast(err.message, 'err'); }
  },
  async lihat(id) {
    const e = DB.get('eviden', id);
    let isi = `<dl class="dl"><dt>Nama fail</dt><dd>${esc(e.nama_fail)}</dd><dt>Kategori</dt><dd>${esc(e.kategori)}${e.kategori_cadangan_ai && e.kategori_cadangan_ai !== e.kategori ? ` <small class="muted">(cadangan AI: ${esc(e.kategori_cadangan_ai)})</small>` : ''}</dd><dt>Saiz</dt><dd>${(e.saiz / 1024).toFixed(1)} KB</dd><dt>Pemilik</dt><dd>${esc(namaPengguna(e.pemilik_id))}</dd><dt>Status</dt><dd>${badge(e.status_semakan)}</dd></dl>`;
    const blob = e.ada_fail ? await FileStore.get(id).catch(() => null) : null;
    if (!blob) isi += `<p class="note">${ic('info')} ${e.demo ? 'Fail Data Demonstrasi — hanya metadata disimpan, tiada kandungan fail.' : 'Kandungan fail tidak ditemui dalam storan pelayar ini.'}</p>`;
    else {
      const url = URL.createObjectURL(blob);
      isi += e.jenis.startsWith('image/') ? `<img class="preview" src="${url}" alt="${esc(e.nama_fail)}">` : e.jenis.includes('pdf') ? `<iframe class="preview" src="${url}" title="Pratonton PDF"></iframe>` : `<p><a class="btn primary" href="${url}" download="${esc(e.nama_fail)}">${ic('download')} Muat turun fail</a></p>`;
    }
    Audit.log('Eviden dilihat', id);
    UI.modal({ tajuk: 'Paparan Eviden', lebar: 'wide', isi });
  },
  sejarah(id) {
    const e = DB.get('eviden', id);
    const s = DB.q('semakan_eviden', x => x.eviden_id === id);
    UI.modal({ tajuk: `Sejarah Perubahan — ${e.nama_fail}`, isi: jadual(['Masa', 'Oleh', 'Tindakan'], (e.sejarah || []).map(h => [fmtMasaPendek(h.masa), esc(namaPendek(namaPengguna(h.oleh))), esc(h.tindakan)])) + '<h4>Rekod Semakan PGB</h4>' + jadual(['Masa', 'Keputusan', 'Komen'], s.map(x => [fmtMasaPendek(x.masa), badge(x.keputusan), esc(x.komen)])) });
  },
  semak(id) {
    const e = DB.get('eviden', id);
    UI.modal({ tajuk: `Semakan Eviden: ${e.nama_fail}`, isi: `<div class="form"><label>Keputusan<select name="k">${UI.pilihan(['Disahkan', 'Perlu Pembetulan'])}</select></label><label>Komen PGB<textarea name="komen" maxlength="500">${esc(e.komen_pgb || '')}</textarea></label></div>`,
      butang: [{ label: 'Simpan Semakan', kelas: 'primary', onClick: (c, el) => {
        Auth.perlu('eviden.semak');
        const d = UI.data(el);
        DB.update('eviden', id, { status_semakan: d.k, komen_pgb: d.komen, sejarah: [...(e.sejarah || []), { masa: new Date().toISOString(), oleh: Auth.user.id, tindakan: `${d.k}${d.komen ? ': ' + d.komen : ''}` }] });
        DB.insert('semakan_eviden', { eviden_id: id, keputusan: d.k, komen: d.komen, oleh: Auth.user.id, masa: new Date().toISOString() });
        Notif.add({ pengguna_id: e.pemilik_id, tajuk: `Eviden ${d.k.toLowerCase()}`, mesej: `${e.nama_fail}: ${d.komen || d.k}`, sumber: 'PGB', pautan: '#/eviden' });
        Audit.log('Semakan eviden', `${id}: ${d.k}`);
        c(); UI.toast('Semakan disimpan.'); App.route(); App.refreshBadge();
      } }] });
  },
  kategori(id) {
    const e = DB.get('eviden', id);
    UI.modal({ tajuk: 'Betulkan Kategori', isi: `<div class="form"><label>Kategori<select name="k">${UI.pilihan(KATEGORI_EVIDEN, e.kategori)}</select></label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => { const k = UI.data(el).k; DB.update('eviden', id, { kategori: k, sejarah: [...(e.sejarah || []), { masa: new Date().toISOString(), oleh: Auth.user.id, tindakan: `Kategori ditukar: ${e.kategori} → ${k}` }] }); Audit.log('Kategori eviden ditukar', `${id}: ${k}`); c(); App.route(); } }] });
  },
};
