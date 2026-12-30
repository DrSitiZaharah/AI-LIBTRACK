'use strict';
/* AI-LIBTRACK — Halaman (bahagian 2): KPI, Pusat Kawalan Agentic AI, Peringatan, Bimbingan, Laporan, Tetapan */

/* =================== 7. PEMANTAUAN KPI =================== */
Pages['kpi'] = {
  render() {
    const k = KPI.kira(), a = Config.get().ambang;
    const sk = DB.q('skor_kpi').sort((x, y) => y.bulan.localeCompare(x.bulan));
    const semasa = sk.find(s => s.bulan === bulanIni());
    return kepala('Pemantauan KPI', 'Instrumen KPI cadangan inovasi — pemberat, indikator dan ambang boleh dikonfigurasi (bukan standard rasmi KPM)',
      (Auth.can('kpi.konfig') ? btn('Konfigurasi KPI', 'KPIUI.konfig()', 'ghost', 'sliders-horizontal') : '') + (Auth.can('kpi.sahkan') ? btn('Sahkan Skor Bulan Ini', 'KPIUI.sahkan()', 'primary', 'badge-check') : '')) + `
      <div class="stats s3">
        ${stat('Skor Keseluruhan', k.skor + '%', 'gauge', 'teal', `Tahap: ${k.tahap}`)}
        ${stat('Jumlah Pemberat', k.jumlahPemberat + '%', 'scale', k.jumlahPemberat === 100 ? 'ok' : 'err', k.jumlahPemberat === 100 ? 'Sah' : 'Mesti 100%')}
        ${stat('Pengesahan PGB', semasa ? 'Disahkan' : 'Belum', 'badge-check', semasa ? 'ok' : 'gold', semasa ? `${semasa.skor}% oleh ${esc(namaPengguna(semasa.disahkan_oleh))}` : fmtBulan(bulanIni()))}
      </div>
      <p class="note">${ic('sigma')} Formula: <b>Skor Keseluruhan = Σ (Skor Domain × Pemberat / 100)</b>. Skor indikator = min(100, pencapaian ÷ sasaran × 100). Ambang: Cemerlang ≥ ${a.cemerlang}, Baik ≥ ${a.baik}, Sederhana ≥ ${a.sederhana}.</p>
      <div class="grid g2">
        ${kad('Perbandingan Sasaran dan Pencapaian', '<div class="chart"><canvas id="c-kpi"></canvas></div>', '', 'target')}
        ${kad('Analisis Trend', '<div class="chart"><canvas id="c-trend"></canvas></div>', '', 'trending-up')}
      </div>
      ${kad('Skor Mengikut Domain', jadual(['Domain / Indikator', 'Pemberat', 'Sasaran', 'Pencapaian', 'Skor', 'Sumbangan', ''], k.domains.flatMap(d => [
        [`<b>${esc(d.nama)}</b>`, `<b>${d.pemberat}%</b>`, '', '', `<b>${d.skor}</b> ${badge(KPI.tahap(d.skor), d.skor >= a.baik ? 'ok' : d.skor >= a.sederhana ? 'gold' : 'err')}`, `<b>${d.wajaran}</b>`, ''],
        ...d.indikator.map(i => [`<span class="indent">${esc(i.nama)}</span>`, '', `${i.sasaran} ${esc(i.unit)}`, `${i.pencapaian} ${esc(i.unit)} ${i.sumber.startsWith('auto') ? '<small class="muted">(auto)</small>' : ''}`, i.skor, '', !i.sumber.startsWith('auto') && Auth.can('kpi.isi') ? btn(ic('pencil'), `KPIUI.indikator('${i.id}')`, 'icon-btn sm') : '']),
      ])), '', 'table')}
      ${kad('Cadangan Penambahbaikan — STRATEGI AI', `<ul class="bul">${STRATEGI.cadanganKPI().map(c => `<li>${esc(c)}</li>`).join('')}</ul>`, '', 'brain')}
      ${kad('Sejarah Skor Disahkan', jadual(['Bulan', 'Skor', 'Tahap', 'Disahkan Oleh', 'Tarikh'], sk.map(s => [fmtBulan(s.bulan) + ' ' + demoTag(s), s.skor + '%', KPI.tahap(s.skor), esc(namaPendek(namaPengguna(s.disahkan_oleh))), fmtPendekN(s.tarikh_sah)])))}`;
  },
  after() {
    if (!window.Chart) return;
    const k = KPI.kira();
    const ind = k.domains.flatMap(d => d.indikator);
    App.chart('c-kpi', { type: 'bar', data: { labels: k.domains.map(d => d.nama.split(' ').slice(0, 2).join(' ')), datasets: [{ label: 'Skor domain', data: k.domains.map(d => d.skor), backgroundColor: css('--teal') }, { label: 'Sasaran (ambang Baik)', data: k.domains.map(() => Config.get().ambang.baik), backgroundColor: css('--gold') + '88' }] }, options: { scales: { y: { min: 0, max: 100 } } } });
    const sk = DB.q('skor_kpi').sort((a, b) => a.bulan.localeCompare(b.bulan));
    App.chart('c-trend', { type: 'line', data: { labels: [...sk.map(s => fmtBulan(s.bulan).slice(0, 3)), 'Semasa'], datasets: [{ label: 'Skor keseluruhan', data: [...sk.map(s => s.skor), k.skor], borderColor: css('--navy-2'), backgroundColor: css('--navy-2'), tension: .3 }] }, options: { scales: { y: { min: 0, max: 100 } } } });
    void ind;
  },
};
const KPIUI = {
  konfig() {
    const D = DB.q('domain_kpi').sort((a, b) => a.susunan - b.susunan), a = Config.get().ambang;
    UI.modal({ tajuk: 'Konfigurasi KPI', lebar: 'wide', isi: `<div class="form"><h4>Pemberat Domain (jumlah mesti 100%)</h4>${D.map(d => `<div class="f2"><label>Nama domain<input name="n_${d.id}" value="${esc(d.nama)}" maxlength="100"></label><label>Pemberat (%)<input type="number" min="0" max="100" name="w_${d.id}" value="${d.pemberat}" oninput="KPIUI.jumlah(this)"></label></div>`).join('')}
      <p>Jumlah: <b id="kpi-j">${D.reduce((s, d) => s + d.pemberat, 0)}%</b></p>
      <h4>Ambang Prestasi</h4><div class="f2"><label>Cemerlang ≥<input type="number" name="cemerlang" value="${a.cemerlang}"></label><label>Baik ≥<input type="number" name="baik" value="${a.baik}"></label></div><label>Sederhana ≥<input type="number" name="sederhana" value="${a.sederhana}"></label></div>`,
      butang: [{ label: 'Simpan Konfigurasi', kelas: 'primary', onClick: (c, el) => {
        Auth.perlu('kpi.konfig');
        const d = UI.data(el);
        const j = D.reduce((s, x) => s + (+d['w_' + x.id] || 0), 0);
        if (j !== 100) throw new Error(`Jumlah pemberat mesti 100% (kini ${j}%).`);
        if (!(d.cemerlang > d.baik && d.baik > d.sederhana)) throw new Error('Ambang mesti menurun: Cemerlang > Baik > Sederhana.');
        D.forEach(x => DB.update('domain_kpi', x.id, { nama: d['n_' + x.id] || x.nama, pemberat: +d['w_' + x.id] }));
        Config.set({ ambang: { cemerlang: d.cemerlang, baik: d.baik, sederhana: d.sederhana } });
        Audit.log('Konfigurasi KPI dikemas kini', D.map(x => `${x.id}=${d['w_' + x.id]}%`).join(', '));
        c(); UI.toast('Konfigurasi KPI disimpan.'); App.route();
      } }] });
  },
  jumlah(inp) { const f = inp.closest('.form'); document.getElementById('kpi-j').textContent = [...f.querySelectorAll('[name^=w_]')].reduce((s, x) => s + (+x.value || 0), 0) + '%'; },
  indikator(id) {
    const i = DB.get('indikator_kpi', id);
    UI.modal({ tajuk: 'Kemas Kini Indikator', isi: `<div class="form"><label>Indikator<input name="nama" value="${esc(i.nama)}" maxlength="150"></label><div class="f2"><label>Sasaran (${esc(i.unit)})<input type="number" min="0" step="any" name="sasaran" value="${i.sasaran}"></label><label>Pencapaian (${esc(i.unit)})<input type="number" min="0" step="any" name="pencapaian" value="${i.pencapaian}"></label></div></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => { Auth.perlu('kpi.isi'); const d = UI.data(el); if (!(d.sasaran > 0)) throw new Error('Sasaran mesti lebih daripada 0.'); DB.update('indikator_kpi', id, d); Audit.log('Indikator KPI', `${i.nama}: ${d.pencapaian}/${d.sasaran}`); c(); App.route(); } }] });
  },
  async sahkan() {
    Auth.perlu('kpi.sahkan');
    const k = KPI.kira();
    if (k.jumlahPemberat !== 100) return UI.toast('Jumlah pemberat bukan 100% — betulkan konfigurasi dahulu.', 'err');
    if (!await UI.sahkan(`Sahkan skor KPI ${fmtBulan(bulanIni())}: ${k.skor}% (${k.tahap})?`, 'Sahkan')) return;
    const ada = DB.q('skor_kpi', s => s.bulan === bulanIni())[0];
    const rec = { bulan: bulanIni(), skor: k.skor, skor_domain: Object.fromEntries(k.domains.map(d => [d.id, d.skor])), disahkan: true, disahkan_oleh: Auth.user.id, tarikh_sah: hariIni() };
    ada ? DB.update('skor_kpi', ada.id, rec) : DB.insert('skor_kpi', rec);
    Audit.log('Skor KPI disahkan', `${bulanIni()}: ${k.skor}%`);
    UI.toast('Skor KPI disahkan.'); App.route();
  },
};

/* =================== 8. PUSAT KAWALAN AGENTIC AI =================== */
Pages['agen'] = {
  render() {
    const log = DB.q('aktiviti_agen').sort((a, b) => b.masa.localeCompare(a.masa));
    const kira = n => log.filter(l => l.agen === n);
    const AG = [
      [PANTAU, 'radar', 'pantau', [['Jalankan Imbasan Sekarang', 'Agen.pantauImbas()'], ['Ringkasan Mingguan', 'Agen.pantauMingguan()'], ...(Awan.aktif && ['PGB', 'ADMIN'].includes(Auth.user.peranan) ? [['Imbasan Pelayan (pg_cron)', 'Agen.pantauPelayan()']] : [])]],
      [URUS, 'folder-kanban', 'urus', [['Semak Kelengkapan Eviden', 'Agen.urusSemak()'], ['Ringkasan Operasi Bulanan', 'Agen.urusBulanan()'], ['Analisis Penggunaan PSS', 'PSS.analisis()'], ['Semak Koleksi', 'PSS.semakKoleksi()']]],
      [STRATEGI, 'brain', 'strategi', [['Analisis Prestasi', 'Agen.strategiAnalisis()'], ['Ringkasan Eksekutif', 'Agen.strategiEksekutif()'], ['Cadangan KPI', "location.hash='#/kpi'"]]],
    ];
    const S = Simulasi.s;
    const tapis = PS.agenLog ? log.filter(l => l.agen === PS.agenLog) : log;
    const menunggu = DB.q('intervensi', i => i.status === 'Menunggu Kelulusan PGB');
    const ev = DB.q('peristiwa').sort((a, b) => b.masa.localeCompare(a.masa)).slice(0, 12);
    return kepala('Pusat Kawalan Agentic AI', 'Tiga agen berkoordinasi melalui bas peristiwa terkawal; setiap tindakan direkod dan tindakan sensitif memerlukan kelulusan manusia') + `
      <div class="grid g3">${AG.map(([A, ikon, k, aksi]) => { const l = kira(A.nama); return `<section class="card agent ag-card-${k}">
        <div class="agent-h"><div class="agent-ic">${ic(ikon)}</div><div><h2>${A.nama}</h2><small>${esc(A.peranan)}</small></div><span class="dot on" title="Aktif"></span></div>
        <div class="agent-m"><div><b>${l.length}</b><small>tindakan</small></div><div><b>${l.filter(x => x.ralat).length}</b><small>ralat</small></div><div><b>${l[0] ? fmtMasa(l[0].masa).split(', ')[1] : '—'}</b><small>terakhir</small></div></div>
        <div class="tools">${A.alat.map(t => `<code>${t}</code>`).join('')}</div>
        <div class="agent-a">${Auth.can('agen.jalan') ? aksi.map(([lab, fn]) => btn(lab, fn, 'sm')).join('') : ''}</div></section>`; }).join('')}</div>

      <section class="card ai-card"><div class="card-h"><h2>${ic('sparkles')}Pembantu AI Generatif <small class="muted">(LLM sebenar — Groq / Gemini)</small></h2>${AI.ada() ? badge('Aktif', 'ok') : badge('Mod tempatan — tidak tersedia', 'neutral')}</div>
        <p class="muted small">Agen menggunakan model bahasa besar untuk menghuraikan data sebenar sekolah anda. Hanya data agregat dihantar (tiada data peribadi murid). Jawapan ialah cadangan — keputusan akhir oleh PGB.</p>
        <div class="row wrap">${CADANGAN_SOALAN.map(([ag, lab], i) => btn(esc(lab), `Agen.aiCadang(${i})`, 'sm ghost', 'wand-2')).join('')}</div>
        <div class="form ai-tanya"><div class="f2"><label>Agen<select id="ai-agen">${UI.pilihan(['STRATEGI AI', 'PANTAU AI', 'URUS AI'])}</select></label><span></span></div>
        <label>Soalan atau arahan anda<textarea id="ai-soalan" maxlength="1500" placeholder="Contoh: Apakah 3 tindakan paling penting minggu ini untuk mengurangkan tugasan tertangguh?"></textarea></label>
        <div class="row">${btn('Tanya AI', 'Agen.aiTanya()', 'primary', 'send')}</div></div>
        <div id="ai-jawapan" class="ai-jawapan"></div>
      </section>

      <section class="card"><div class="card-h"><h2>${ic('workflow')}Simulasi Aliran Kerja Multi-Agen</h2><div class="row">
        ${btn(S ? 'Mula Semula' : 'Mula Simulasi', 'Agen.simMula()', 'sm ghost', 'play')}
        ${S && S.i < Simulasi.langkah.length ? (Simulasi.langkah[S.i].manual ? btn('Luluskan Intervensi (Tindakan PGB)', 'Agen.simLangkah()', 'sm gold', 'badge-check') : btn('Langkah Seterusnya', 'Agen.simLangkah()', 'sm primary', 'step-forward') + btn('Jalankan hingga kelulusan PGB', 'Agen.simAuto()', 'sm', 'fast-forward')) : ''}
        ${btn('Padam Data Simulasi', 'Agen.simPadam()', 'sm ghost', 'trash-2')}</div></div>
        <p class="note">${ic('shield-check')} Simulasi menggunakan rekod bertanda "Simulasi"; tiada WhatsApp/e-mel sebenar dihantar. Langkah 9 memerlukan klik manusia (kelulusan PGB).</p>
        <ol class="flow">${Simulasi.langkah.map((L, i) => { const h = S && S.hasil.find(x => x.i === i); const now = S && S.i === i; return `<li class="${h ? 'done' : now ? 'now' : ''}"><div class="flow-n">${h ? ic('check') : i + 1}</div><div class="flow-b"><div class="flow-t"><b>${esc(L.tajuk)}</b> <span class="feed-ag ag-${L.agen.split(' ')[0].toLowerCase()}">${esc(L.agen)}</span></div>${h ? `<div class="flow-r">${esc(h.teks)}</div>${h.mesej ? `<pre class="wa">${esc(h.mesej)}</pre>` : ''}` : ''}</div></li>`; }).join('')}</ol>
      </section>

      <div class="grid g2">
        ${kad('Menunggu Kelulusan PGB', menunggu.length ? jadual(['Intervensi', 'Isu', ''], menunggu.map(i => [i.id + ' ' + demoTag(i), esc(i.isu), btn('Buka', "location.hash='#/bimbingan'", 'sm')])) : '<p class="empty">Tiada tindakan menunggu kelulusan.</p>', '', 'hourglass')}
        ${kad('Log Peristiwa (Koordinasi Agen)', jadual(['Masa', 'Peristiwa', 'Data'], ev.map(e => [fmtMasaPendek(e.masa), `<code>${esc(e.jenis)}</code>`, `<small>${esc(e.data)}</small>`]), 'Tiada peristiwa.'), '', 'radio')}
      </div>
      <section class="card"><div class="card-h"><h2>${ic('scroll-text')}Log Tindakan Agen</h2><select onchange="PS.agenLog=this.value;App.route()" aria-label="Tapis agen"><option value="">Semua agen</option>${UI.pilihan(['PANTAU AI', 'URUS AI', 'STRATEGI AI', 'Sistem'], PS.agenLog)}</select></div>
      ${jadual(['Masa', 'Agen', 'Alat', 'Sebab Tindakan', 'Data Digunakan', 'Keputusan', 'Status Kelulusan', 'Ralat'], tapis.slice(0, 80).map(l => [fmtMasaPendek(l.masa), `<span class="feed-ag ag-${l.agen.split(' ')[0].toLowerCase()}">${esc(l.agen)}</span> ${demoTag(l)}`, `<code>${esc(l.alat)}</code>`, esc(l.sebab), `<small>${esc(l.data_digunakan)}</small>`, esc(l.keputusan), badge(l.status_kelulusan, /Menunggu|Perlu/.test(l.status_kelulusan) ? 'gold' : /Diluluskan/.test(l.status_kelulusan) ? 'ok' : 'neutral'), l.ralat ? badge(l.ralat, 'err') : '—']))}
      <p class="muted small">Memaparkan ${Math.min(80, tapis.length)} daripada ${tapis.length} rekod.</p></section>`;
  },
};
const Agen = {
  papar(tajuk, isi) { UI.modal({ tajuk, isi, lebar: 'wide' }); },
  faktaAndaian(f, a) { return `<h4>${ic('database')} Fakta (daripada data)</h4><ul class="bul">${f.map(x => `<li>${esc(x)}</li>`).join('')}</ul><h4>${ic('lightbulb')} Andaian (perlu disahkan)</h4><ul class="bul">${(a.length ? a : ['Tiada andaian dibuat.']).map(x => `<li><i>${esc(x)}</i></li>`).join('')}</ul>`; },
  async pantauImbas() {
    const r = await PANTAU.imbas({ sebab: `Imbasan manual oleh ${Auth.user.nama}` });
    this.papar('PANTAU AI — Keputusan Imbasan', `<p><b>${r.dikesan}</b> tugasan tertangguh dikesan; <b>${r.jana.length}</b> peringatan/laporan baharu; <b>${r.dihentikan}</b> tugasan selesai/menunggu pengesahan (peringatan dihentikan).</p>${jadual(['Tugasan', 'Peringkat', 'Saluran', 'Penerima', 'Status'], r.jana.map(p => [esc(p.tugasan_id), esc(NAMA_PERINGKAT[p.peringkat]), badge(p.saluran, 'info'), esc(p.penerima), badge(p.status)]), 'Tiada peringatan baharu — semua peringkat semasa telah dihantar (pencegahan mesej berulang).')}`);
    App.route(); App.refreshBadge();
  },
  async pantauPelayan() {
    try {
      UI.toast('PANTAU AI sedang mengimbas di pelayan…');
      const { data: ss } = await Awan.sb.auth.getSession();
      const c = window.AILIBTRACK_AWAN;
      const r = await fetch(`${c.url}/functions/v1/pantau-harian`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: c.kunci, Authorization: 'Bearer ' + ss.session.access_token }, body: '{}' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.ralat || `HTTP ${r.status}`);
      const h = j.hasil[0] || {};
      if (h.ralat) throw new Error(h.ralat);
      this.papar('PANTAU AI — Imbasan di Pelayan', `<p>${ic('server')} Imbasan dijalankan oleh <b>Edge Function pantau-harian</b> — penjadual yang sama dijalankan automatik oleh <b>pg_cron setiap hari jam 8.00 pagi</b> walaupun tiada pengguna membuka aplikasi.</p><div class="stats s3">${stat('Tugasan tertangguh', h.dikesan ?? 0, 'alarm-clock', 'err')}${stat('Peringatan baharu', h.peringatan ?? 0, 'send', 'teal')}${stat('E-mel sebenar dihantar', h.dihantar ?? 0, 'mail-check', 'gold')}</div><p class="muted small">${h.peringatan ? 'Rekod baharu dipaparkan dalam menu Peringatan Pintar.' : 'Tiada peringatan baharu — semua peringkat semasa telah dikendalikan (pencegahan mesej berulang).'}${h.intervensi ? ` ${h.intervensi} cadangan intervensi menunggu kelulusan PGB.` : ''}</p>`);
    } catch (e) { UI.toast('Gagal: ' + e.message, 'err'); }
  },
  pantauMingguan() {
    const r = PANTAU.ringkasanMingguan();
    this.papar('PANTAU AI — Ringkasan Pemantauan Mingguan', `<p>Tempoh: <b>${r.tempoh}</b></p><div class="stats s3">${stat('Peringatan', r.peringatan, 'send')}${stat('WhatsApp / E-mel', `${r.whatsapp} / ${r.emel}`, 'message-circle', 'teal')}${stat('Respons GPM', r.respons, 'message-square-reply', 'gold')}</div>${jadual(['Tugasan', 'Lewat', 'Status'], r.tertangguh.map(t => [`${t.id} ${esc(t.nama)}`, `${t.lewat} hari`, badge(t.status)]))}`);
  },
  async urusSemak() {
    const r = await URUS.semakEviden();
    this.papar('URUS AI — Semakan Kelengkapan Dokumentasi', `<p><b>${r.baru.length}</b> isu baharu diwujudkan; <b>${r.belum}</b> eviden belum disemak PGB.</p>${jadual(['Isu', 'Aktiviti', 'Butiran', 'Status'], DB.q('isu').map(i => [i.id, esc(i.tajuk), esc(i.butiran.join('; ')), badge(i.status)]), 'Tiada isu dokumentasi.')}<p class="note">${ic('workflow')} Isu baharu dihantar kepada PANTAU AI untuk semakan tarikh akhir tugasan berkaitan.</p>`);
    App.route();
  },
  urusBulanan() {
    const r = URUS.ringkasanBulanan();
    this.papar(`URUS AI — Ringkasan Operasi ${r.bulan}`, `<dl class="dl"><dt>Aktiviti bulan ini</dt><dd>${r.aktiviti} (${r.aktiviti_selesai} selesai)</dd><dt>Eviden baharu</dt><dd>${r.eviden_baru}</dd><dt>Tugasan disahkan</dt><dd>${r.tugasan_disahkan}</dd><dt>Isu dokumentasi terbuka</dt><dd>${r.isu_terbuka}</dd><dt>Bacaan NILAM</dt><dd>${r.bacaan_nilam}</dd><dt>Pinjaman</dt><dd>${esc(r.pinjaman)}</dd></dl>`);
  },
  aiCadang(i) {
    const [ag, , soalan] = CADANGAN_SOALAN[i];
    document.getElementById('ai-agen').value = ag;
    document.getElementById('ai-soalan').value = soalan;
    this.aiTanya();
  },
  aiTanya() {
    const soalan = document.getElementById('ai-soalan').value.trim();
    if (!soalan) return UI.toast('Sila tulis soalan atau pilih cadangan soalan.', 'warn');
    AI.isi('ai-jawapan', document.getElementById('ai-agen').value, soalan);
  },
  aiButang(elId, agen, tugas) { return `<div class="ai-modal"><div class="row">${btn('Huraian AI Generatif', `AI.isi('${elId}','${agen}',${esc(JSON.stringify(tugas))})`, 'sm gold', 'sparkles')}</div><div id="${elId}"></div></div>`; },
  strategiAnalisis() {
    const a = STRATEGI.analisis();
    this.papar('STRATEGI AI — Analisis Prestasi Tugasan GPM', (AI.ada() ? this.aiButang('ai-m1', 'STRATEGI AI', 'Huraikan analisis prestasi tugasan GPM ini: punca kemungkinan kelewatan, risiko utama, dan cadangan tindakan susulan yang khusus bagi setiap tugasan tertangguh.') : '') + `<div class="stats s3">${stat('Kadar Penyelesaian', a.kadar + '%', 'percent', 'teal')}${stat('Tertangguh', a.tertangguh, 'alarm-clock', 'err')}${stat('Menunggu Pengesahan', a.menunggu, 'hourglass', 'gold')}</div>${this.faktaAndaian(a.fakta, a.andaian)}<h4>${ic('list-todo')} Cadangan Tindakan Susulan</h4><ul class="bul">${a.cadangan.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="note">${ic('info')} Keputusan akhir dibuat oleh PGB.</p>`);
  },
  strategiEksekutif() {
    const r = STRATEGI.ringkasanEksekutif();
    this.papar('STRATEGI AI — Ringkasan Eksekutif', (AI.ada() ? this.aiButang('ai-m2', 'STRATEGI AI', 'Tulis ringkasan eksekutif yang padat untuk Pengetua/Guru Besar berdasarkan data ini, termasuk 3 keutamaan tindakan bulan ini.') : '') + this.faktaAndaian(r.fakta, r.andaian) + `<h4>${ic('list-todo')} Cadangan</h4><ul class="bul">${r.cadangan.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`);
  },
  simMula() { Simulasi.mula(); UI.toast('Simulasi dimulakan.'); App.route(); },
  async simLangkah() {
    try { const t = await Simulasi.seterusnya(); if (t) UI.toast('Langkah selesai.'); } catch (e) { UI.toast(e.message, 'err'); }
    App.route(); App.refreshBadge();
  },
  async simAuto() {
    while (Simulasi.s && Simulasi.s.i < Simulasi.langkah.length && !Simulasi.langkah[Simulasi.s.i].manual) {
      await Simulasi.seterusnya(); App.route(); await new Promise(r => setTimeout(r, 350));
    }
    App.refreshBadge();
  },
  async simPadam() { if (await UI.sahkan('Padam semua rekod bertanda Simulasi?', 'Padam')) { Simulasi.padam(); UI.toast('Data simulasi dipadam.'); App.route(); App.refreshBadge(); } },
};

/* =================== 9. PERINGATAN PINTAR =================== */
Pages['peringatan'] = {
  render() {
    const c = Config.get();
    const P = DB.q('peringatan').sort((a, b) => b.masa.localeCompare(a.masa));
    const R = DB.q('respons_whatsapp').sort((a, b) => b.masa.localeCompare(a.masa));
    const me = Auth.user;
    return kepala('Peringatan Pintar', 'PANTAU AI memeriksa tugasan setiap hari dan menghantar peringatan mengikut jadual',
      btn(WA.boleh() ? 'PERINGATAN WHATSAPP' : 'SIMULASI PERINGATAN WHATSAPP', 'Peringatan.simulasi()', 'gold', 'message-circle') + (Auth.can('agen.jalan') ? btn('Jalankan PANTAU AI Sekarang', 'Agen.pantauImbas()', 'primary', 'radar') : '')) + `
      <div class="grid g2">
        ${kad('Jadual Peringatan', jadual(['Peringkat', 'Tindakan'], PERINGKAT.map(p => [`<b>${esc(p.nama)}</b>`, esc(p.tindakan)]).concat([['<b>Apabila tugasan disahkan selesai</b>', 'Hentikan semua peringatan berkaitan tugasan tersebut']])), '', 'calendar-clock')}
        ${kad('Status Penjadual & Saluran', `<dl class="dl">
          <dt>Imbasan harian automatik</dt><dd>${c.auto_pantau ? badge('Aktif', 'ok') : badge('Dimatikan', 'neutral')} ${Auth.can('pantau.konfig') ? btn(c.auto_pantau ? 'Matikan' : 'Aktifkan', 'Peringatan.togol()', 'sm ghost') : ''}</dd>
          <dt>Imbasan terakhir</dt><dd>${fmtT(c.pantau_terakhir)}</dd>
          <dt>Mod</dt><dd>${c.mod === 'produksi' ? badge('Produksi', 'ok') : badge('Demonstrasi — tiada penghantaran sebenar', 'gold')}</dd>
          <dt>WhatsApp</dt><dd>${badge('Click-to-Chat (dihantar oleh Pengetua)', 'ok')} ${c.mod === 'produksi' && c.wa_aktif ? badge('Automatik: Twilio aktif', 'ok') : ''}</dd>
          <dt>E-mel transaksi</dt><dd>${c.mod === 'produksi' && c.emel_aktif ? badge('Aktif (Gmail)', 'ok') : badge('Tidak aktif', 'neutral')}</dd>
          <dt>Had harian / penerima</dt><dd>${c.had_harian} mesej</dd></dl>
          <p class="note">${ic('shield')} Kunci API disimpan di pelayan (Supabase Edge Functions). Pelayar tidak pernah memegang kunci WhatsApp atau e-mel. Penjadual pelayar berjalan semasa aplikasi dibuka; mod produksi menggunakan pg_cron.</p>`, '', 'server')}
      </div>
      ${kad('Sejarah Peringatan', jadual(['Masa', 'Tugasan', 'Peringkat', 'Saluran', 'Penerima', 'Status', ''], P.slice(0, 100).map(p => [fmtMasaPendek(p.masa), p.tugasan_id ? `<a href="#/tugasan?id=${p.tugasan_id}">${p.tugasan_id}</a>` : '—', esc(NAMA_PERINGKAT[p.peringkat] || p.peringkat) + ' ' + demoTag(p), badge(p.saluran, 'info'), esc(p.penerima), badge(p.status),
        `<div class="row">${btn(ic('eye'), `Peringatan.mesej('${p.id}')`, 'icon-btn sm')}${p.penerima_id === me.id && p.saluran === 'whatsapp' && Auth.can('respons.hantar') ? btn('Balas', `Peringatan.balas('${p.tugasan_id}','${p.id}')`, 'sm') : ''}${WA.boleh() && p.saluran === 'whatsapp' && p.tugasan_id && !String(p.status).startsWith('DIHANTAR') && !String(p.status).startsWith('DISEKAT') ? btn('WhatsApp', `WA.hantar('${p.tugasan_id}','${p.id}')`, 'sm wa', 'send') : ''}</div>`])), '', 'history')}
      ${kad('Respons Dua Hala GPM', jadual(['Masa', 'Tugasan', 'Respons', 'Catatan', 'Anggaran Siap', 'Saluran'], R.map(r => [fmtMasaPendek(r.masa), esc(r.tugasan_id), badge(r.respons, r.respons === 'PERLU BANTUAN' ? 'err' : r.respons === 'SELESAI' ? 'ok' : 'info') + ' ' + demoTag(r), esc(r.catatan || '—'), fmtPendekN(r.anggaran_siap), esc(r.saluran)])), '', 'message-square-reply')}
      ${kad('Rekod Persetujuan Penerima', jadual(['Pengguna', 'Saluran', 'Persetujuan', 'Tarikh', 'Kaedah'], DB.q('persetujuan_notifikasi').map(p => [esc(namaPendek(namaPengguna(p.pengguna_id))), badge(p.saluran, 'info'), p.setuju ? badge('Setuju', 'ok') : badge('Tarik balik', 'err'), fmtMasaPendek(p.tarikh), esc(p.kaedah)])), '', 'shield-check')}`;
  },
};
const Peringatan = {
  simulasi() {
    const T = DB.q('tugasan', t => Tugas.aktif(t)).sort((a, b) => Tugas.lewat(b) - Tugas.lewat(a));
    UI.modal({ tajuk: WA.boleh() ? 'Peringatan WhatsApp' : 'Simulasi Peringatan WhatsApp', isi: `<div class="form"><label>Pilih tugasan<select name="t">${UI.pilihan(T.map(t => [t.id, `${t.id} — ${t.nama}${Tugas.lewat(t) ? ` (lewat ${Tugas.lewat(t)} hari)` : ''}`]))}</select></label></div>`,
      butang: [{ label: 'Papar Mesej', kelas: 'primary', onClick: (c, el) => { const id = UI.data(el).t; c(); this.pratonton(id); } }] });
  },
  pratonton(id) {
    const t = DB.get('tugasan', id), g = DB.raw('pengguna').find(u => u.id === t.pegawai_id);
    const pk = PANTAU.peringkat(bezaHari(t.tarikh_akhir, hariIni()));
    const setuju = DB.q('persetujuan_notifikasi', p => p.pengguna_id === g.id && p.saluran === 'whatsapp' && p.setuju).length;
    const c = Config.get();
    logAgen('PANTAU AI', 'hantar_whatsapp', { sebab: `Simulasi peringatan oleh ${Auth.user.nama}`, data: `tugasan ${id}`, keputusan: 'Pratonton dipaparkan; TIADA mesej dihantar.', kelulusan: 'Simulasi' });
    const boleh = WA.boleh();
    UI.modal({ tajuk: boleh ? 'Pratonton Peringatan WhatsApp' : 'Pratonton Peringatan WhatsApp — SIMULASI', lebar: 'wide',
      butang: boleh ? [{ label: `${ic('send')} Hantar melalui WhatsApp`, kelas: 'primary wa', onClick: c => { c(); WA.hantar(id); } }] : [], isi: `
      ${boleh ? `<div class="sim-flag">${ic('info')} Pratonton — tiada mesej dihantar sehingga anda menekan <b>Hantar melalui WhatsApp</b> dan menghantarnya di WhatsApp.</div>` : `<div class="sim-flag">${ic('flask-conical')} SIMULASI — mesej ini TIDAK dihantar.</div>`}
      <dl class="dl"><dt>Penerima</dt><dd>${esc(g.nama)} (${esc(sembunyiTel(g.telefon))})</dd><dt>Saluran penghantaran</dt><dd>WhatsApp Click-to-Chat rasmi (wa.me) — mesej disediakan oleh PANTAU AI, dihantar oleh Pengetua; GPM mengemas kini status dalam AI-LIBTRACK</dd>
      <dt>Persetujuan penerima</dt><dd>${setuju ? badge('Ada rekod persetujuan', 'ok') : badge('Tiada persetujuan — mesej akan disekat', 'err')}</dd>
      <dt>Peringkat jadual semasa</dt><dd>${pk ? `${esc(pk.nama)} — ${esc(pk.tindakan)}` : 'Tiada peringkat aktif (lebih 3 hari sebelum tarikh akhir)'}</dd></dl>
      <div class="phone"><div class="phone-h">${ic('message-circle')} AI-LIBTRACK</div><pre class="wa">${esc(WA.mesej(t))}</pre></div>
      <details><summary>Pratonton e-mel</summary><pre class="mail"><b>Subjek:</b> ${esc(PANTAU.emel(t, g, pk ? pk.kod : 'AWAL').subjek)}\n\n${esc(PANTAU.emel(t, g, pk ? pk.kod : 'AWAL').mesej)}</pre></details>` });
  },
  mesej(id) {
    const p = DB.get('peringatan', id);
    UI.modal({ tajuk: `Peringatan ${p.id}`, isi: `<dl class="dl"><dt>Saluran</dt><dd>${esc(p.saluran)}</dd><dt>Penerima</dt><dd>${esc(p.penerima)}</dd><dt>Status</dt><dd>${badge(p.status)}</dd>${p.ralat ? `<dt>Ralat</dt><dd>${esc(p.ralat)}</dd>` : ''}<dt>Kunci unik</dt><dd><code>${esc(p.kunci_unik)}</code></dd></dl>${p.subjek ? `<p><b>Subjek:</b> ${esc(p.subjek)}</p>` : ''}<pre class="wa">${esc(p.mesej)}</pre>` });
  },
  balas(tid, pid) {
    const t = DB.get('tugasan', tid);
    if (!t || t.pegawai_id !== Auth.user.id) return UI.toast('Hanya pegawai bertanggungjawab boleh membalas peringatan ini.', 'err');
    UI.modal({ tajuk: `Balas Peringatan: ${t.nama}`, isi: `<p class="note">${ic('info')} Dalam mod produksi, respons ini diterima melalui webhook WhatsApp. Di sini anda boleh merekod respons yang sama terus dalam sistem.</p><div class="form">
      <fieldset class="radios"><legend>Maklum balas</legend>${['SELESAI', 'DALAM PROSES', 'PERLU BANTUAN'].map((r, i) => `<label class="chk"><input type="radio" name="r" value="${r}" ${i === 1 ? 'checked' : ''}> ${i + 1}. ${r}</label>`).join('')}</fieldset>
      <label>Catatan<textarea id="rb-cat" maxlength="500"></textarea></label><label>Anggaran tarikh siap (untuk DALAM PROSES)<input type="date" id="rb-ang"></label></div>`,
      butang: [{ label: 'Hantar Respons', kelas: 'primary', onClick: async (c, el) => {
        Auth.perlu('respons.hantar');
        const r = el.querySelector('[name=r]:checked').value;
        const out = await PANTAU.terimaRespons(tid, r, { catatan: el.querySelector('#rb-cat').value.trim(), anggaran: el.querySelector('#rb-ang').value, sumber: 'dalam sistem', peringatan_id: pid || null });
        c(); UI.toast(out.keputusan); App.route(); App.refreshBadge();
      } }] });
  },
  togol() { Auth.perlu('pantau.konfig'); const c = Config.get(); Config.set({ auto_pantau: !c.auto_pantau }); Audit.log('Imbasan automatik PANTAU AI', !c.auto_pantau ? 'Diaktifkan' : 'Dimatikan'); App.route(); },
};

/* WhatsApp Click-to-Chat rasmi (wa.me): WhatsApp dibuka dengan mesej siap ditaip; pengguna sendiri menekan Hantar.
   Tiada token/akaun diperlukan dan tiada automasi tidak rasmi. Persetujuan penerima tetap diwajibkan. */
const WA = {
  nombor(tel) { let d = String(tel || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '6' + d; return d; },
  sah(tel) { return /^\d{10,15}$/.test(this.nombor(tel)) && !/^60100000\d{3}$/.test(this.nombor(tel)); },
  boleh() { return Auth.can('tugasan.cipta'); },
  mesej(t) {
    const pautan = `${location.origin}${location.pathname}#/tugasan?id=${t.id}`;
    return PANTAU.mesejWA(t).replace(/Mohon tuan\/puan[\s\S]*?3\. PERLU BANTUAN/, `Sila kemas kini status (SELESAI / DALAM PROSES / PERLU BANTUAN) melalui AI-LIBTRACK:\n${pautan}`);
  },
  hantar(tid, pid) {
    if (!this.boleh()) return UI.toast('Hanya Pengetua boleh menghantar peringatan WhatsApp.', 'err');
    const t = DB.get('tugasan', tid);
    if (!t) return UI.toast('Tugasan tidak ditemui.', 'err');
    const g = DB.raw('pengguna').find(u => u.id === t.pegawai_id);
    if (!g || !this.sah(g.telefon)) return UI.toast('GPM belum mendaftar nombor WhatsApp sebenar (Tetapan Sistem → Profil).', 'err');
    if (!DB.q('persetujuan_notifikasi', x => x.pengguna_id === g.id && x.saluran === 'whatsapp' && x.setuju).length) return UI.toast('GPM belum memberi persetujuan menerima WhatsApp — mesej disekat.', 'err');
    const mesej = this.mesej(t);
    window.open(`https://wa.me/${this.nombor(g.telefon)}?text=${encodeURIComponent(mesej)}`, '_blank', 'noopener');
    UI.modal({ tajuk: 'Hantar Peringatan melalui WhatsApp', isi: `<p>${ic('message-circle')} WhatsApp telah dibuka dengan mesej peringatan kepada <b>${esc(g.nama)}</b> (${esc(sembunyiTel(g.telefon))}).</p>
      <ol class="bul"><li>Semak mesej di WhatsApp.</li><li>Tekan <b>Hantar</b> di WhatsApp.</li><li>Kembali ke sini dan tekan <b>"Ya, sudah dihantar"</b> supaya ia direkod.</li></ol>
      <p class="note">${ic('info')} Jika WhatsApp tidak terbuka, benarkan tetingkap timbul (pop-up) atau pasang WhatsApp Desktop / log masuk WhatsApp Web.</p>`,
      butang: [{ label: 'Ya, sudah dihantar', kelas: 'primary', onClick: c => {
        const pk = PANTAU.peringkat(bezaHari(t.tarikh_akhir, hariIni()));
        const data = { status: 'DIHANTAR (WhatsApp manual)', dihantar_oleh: Auth.user.id, masa_hantar: new Date().toISOString() };
        const ada = pid && DB.get('peringatan', pid);
        const row = ada ? DB.update('peringatan', pid, { ...data, mesej }) : DB.insert('peringatan', { tugasan_id: t.id, peringkat: pk ? pk.kod : 'MANUAL', saluran: 'whatsapp', penerima_id: g.id, penerima: sembunyiTel(g.telefon), mesej, subjek: '', masa: new Date().toISOString(), kunci_unik: `${t.id}:MANUAL:${Date.now()}`, ...data });
        logAgen('PANTAU AI', 'hantar_whatsapp', { sebab: `Peringatan "${t.nama}"`, data: `tugasan ${t.id}; peringatan ${row.id}`, keputusan: `Mesej WhatsApp dihantar oleh ${Auth.user.nama} melalui WhatsApp Click-to-Chat (diluluskan manusia).`, kelulusan: 'Diluluskan PGB' });
        Audit.log('Peringatan WhatsApp dihantar', `${t.id} → ${sembunyiTel(g.telefon)}`);
        c(); UI.toast('Peringatan WhatsApp direkod sebagai dihantar.'); App.route(); App.refreshBadge();
      } }] });
  },
};

/* =================== 10. BIMBINGAN DAN INTERVENSI =================== */
Pages['bimbingan'] = {
  render() {
    const I = DB.q('intervensi').sort((a, b) => (a.status === 'Menunggu Kelulusan PGB' ? -1 : 1) - (b.status === 'Menunggu Kelulusan PGB' ? -1 : 1));
    const S = DB.q('sesi_bimbingan').sort((a, b) => (b.dicipta || '').localeCompare(a.dicipta || ''));
    const pgb = Auth.can('intervensi.lulus');
    return kepala('Bimbingan dan Intervensi', 'AI menyediakan cadangan — keputusan akhir dibuat oleh PGB',
      (Auth.can('bantuan.mohon') ? btn('Mohon Bantuan PGB', 'Bimbingan.mohon()', 'ghost', 'life-buoy') : '') + (pgb ? btn('Rekod Intervensi Baharu', 'Bimbingan.borang()', 'primary', 'plus') : '')) + `
      <div class="iv-list">${I.map(i => `<section class="card iv">
        <div class="card-h"><h2>${i.id} ${demoTag(i)}</h2><div>${badge(i.status)}</div></div>
        <dl class="dl">
          <dt>Isu dikenal pasti</dt><dd>${esc(i.isu)} ${i.tugasan_id ? `<a href="#/tugasan?id=${i.tugasan_id}">(${i.tugasan_id})</a>` : ''}</dd>
          <dt>Bukti berkaitan</dt><dd>${esc(i.bukti)}</dd>
          <dt>Cadangan ${esc(i.sumber || 'STRATEGI AI')}</dt><dd class="ai-txt">${esc(i.cadangan_ai)}</dd>
          ${i.andaian && i.andaian.length ? `<dt>Andaian AI</dt><dd><i>${esc(i.andaian.join(' '))}</i></dd>` : ''}
          <dt>Objektif bimbingan</dt><dd>${esc(i.objektif)}</dd>
          <dt>Tindakan diluluskan</dt><dd>${esc(i.tindakan) || '<span class="muted">Belum diluluskan</span>'}</dd>
          <dt>Pegawai bertanggungjawab</dt><dd>${esc(namaPengguna(i.pegawai_id))}</dd>
          <dt>Tarikh pelaksanaan</dt><dd>${fmtT(i.tarikh_pelaksanaan)}</dd><dt>Tarikh susulan</dt><dd>${fmtT(i.tarikh_susulan)}</dd>
          <dt>Sasaran pencapaian</dt><dd>${esc(i.sasaran)}</dd>
          ${i.diluluskan_oleh ? `<dt>Diluluskan oleh</dt><dd>${esc(namaPengguna(i.diluluskan_oleh))} (${fmtT(i.tarikh_lulus)})</dd>` : ''}
          ${i.penilaian_ai ? `<dt>Penilaian STRATEGI AI</dt><dd class="ai-txt">${esc(i.penilaian_ai)}</dd>` : ''}
          <dt>Penilaian susulan PGB</dt><dd>${esc(i.penilaian) || '—'}</dd>
        </dl>
        ${pgb ? `<div class="row">${i.status === 'Menunggu Kelulusan PGB' ? btn('Luluskan', `Bimbingan.lulus('${i.id}')`, 'sm primary', 'check') + btn('Tolak', `Bimbingan.tolak('${i.id}')`, 'sm ghost', 'x') : ''}
          ${i.status === 'Sedang Dilaksanakan' ? btn('Nilai Keberkesanan (STRATEGI AI)', `Bimbingan.nilai('${i.id}')`, 'sm', 'brain') + btn('Tandakan Selesai', `Bimbingan.selesai('${i.id}')`, 'sm ghost', 'flag') + btn('Jadualkan Sesi', `Bimbingan.sesi(null,'${i.id}')`, 'sm ghost', 'calendar-plus') : ''}</div>` : ''}
      </section>`).join('') || '<p class="empty card">Tiada intervensi.</p>'}</div>
      ${kad('Sesi Bimbingan dan Permohonan Bantuan', jadual(['Perkara', 'Tugasan', 'Dimohon/Dijadual oleh', 'Tarikh Sesi', 'Status', 'Hasil', ''], S.map(s => [esc(s.perkara) + ' ' + demoTag(s), s.tugasan_id ? `<a href="#/tugasan?id=${s.tugasan_id}">${s.tugasan_id}</a>` : '—', esc(namaPendek(namaPengguna(s.dimohon_oleh))), fmtPendekN(s.tarikh), badge(s.status), esc(s.hasil || '—'),
        Auth.can('bimbingan.urus') && s.status !== 'Selesai' ? btn(s.status === 'Permohonan Baharu' ? 'Jadualkan' : 'Rekod Hasil', `Bimbingan.sesi('${s.id}')`, 'sm') : ''])), '', 'users')}`;
  },
};
const Bimbingan = {
  lulus(id) {
    const i = DB.get('intervensi', id);
    UI.modal({ tajuk: `Kelulusan PGB — ${id}`, isi: `<p class="ai-txt"><b>Cadangan AI:</b> ${esc(i.cadangan_ai)}</p><div class="form">
      <label>Tindakan yang diluluskan (boleh diubah suai)<textarea name="tindakan" maxlength="800">${esc(i.cadangan_ai)}</textarea></label>
      <label>Pegawai bertanggungjawab<select name="pegawai_id">${UI.pilihan(DB.q('pengguna', u => u.peranan !== 'ADMIN').map(u => [u.id, u.nama]), i.pegawai_id)}</select></label>
      <div class="f2"><label>Tarikh pelaksanaan<input type="date" name="tarikh_pelaksanaan" value="${hariIni()}"></label><label>Tarikh susulan<input type="date" name="tarikh_susulan" value="${tambahHari(7)}"></label></div>
      <label>Sasaran pencapaian<input name="sasaran" maxlength="200" value="${esc(i.sasaran)}"></label></div>`,
      butang: [{ label: 'Luluskan Tindakan', kelas: 'primary', onClick: async (c, el) => { const d = UI.data(el); wajib(d, [['tindakan', 'Tindakan'], ['tarikh_susulan', 'Tarikh susulan']]); if (d.tarikh_susulan < d.tarikh_pelaksanaan) throw new Error('Tarikh susulan mesti selepas tarikh pelaksanaan.'); await STRATEGI.lulusIntervensi(id, d); c(); UI.toast('Intervensi diluluskan; PANTAU AI menjadualkan susulan.'); App.route(); App.refreshBadge(); } }] });
  },
  async tolak(id) {
    Auth.perlu('intervensi.lulus');
    if (!await UI.sahkan('Tolak cadangan intervensi ini?', 'Tolak')) return;
    DB.update('intervensi', id, { status: 'Ditolak', diputuskan_oleh: Auth.user.id });
    logAgen('STRATEGI AI', 'cadang_intervensi', { sebab: `Keputusan PGB terhadap ${id}`, data: `intervensi ${id}`, keputusan: `Ditolak oleh ${Auth.user.nama}.`, kelulusan: 'Ditolak PGB' });
    Audit.log('Intervensi ditolak', id); App.route();
  },
  nilai(id) {
    const r = STRATEGI.nilai(id);
    Agen.papar(`Penilaian Keberkesanan — ${id}`, `<p class="ai-txt">${esc(r.teks)}</p>${r.sebelum ? jadual(['Metrik', 'Sebelum', 'Selepas'], [['Kadar penyelesaian', r.sebelum.kadar + '%', r.kini.kadar + '%'], ['Tugasan tertangguh', r.sebelum.tertangguh, r.kini.tertangguh], ['Kemajuan tugasan sasaran', (r.sebelum.kemajuan_tugasan ?? '—') + '%', (r.kini.kemajuan_tugasan ?? '—') + '%']]) : ''}`);
    App.route();
  },
  selesai(id) {
    UI.modal({ tajuk: `Penilaian Susulan PGB — ${id}`, isi: `<div class="form"><label>Penilaian susulan<textarea name="p" maxlength="800" placeholder="Rumusan keberkesanan intervensi"></textarea></label></div>`,
      butang: [{ label: 'Tandakan Selesai', kelas: 'primary', onClick: (c, el) => { Auth.perlu('intervensi.lulus'); const p = UI.data(el).p; wajib({ p }, [['p', 'Penilaian susulan']]); DB.update('intervensi', id, { status: 'Selesai', penilaian: p }); Audit.log('Intervensi selesai', id); c(); App.route(); } }] });
  },
  borang() {
    UI.modal({ tajuk: 'Rekod Intervensi Baharu', lebar: 'wide', isi: `<div class="form">
      <label>Tugasan berkaitan<select name="tugasan_id"><option value="">— Tiada —</option>${UI.pilihan(DB.q('tugasan').map(t => [t.id, `${t.id} ${t.nama}`]))}</select></label>
      <label>Isu yang dikenal pasti<textarea name="isu" maxlength="500"></textarea></label><label>Bukti berkaitan<textarea name="bukti" maxlength="800"></textarea></label>
      <label>Objektif bimbingan<input name="objektif" maxlength="300"></label><label>Tindakan yang diluluskan<textarea name="tindakan" maxlength="800"></textarea></label>
      <label>Pegawai bertanggungjawab<select name="pegawai_id">${UI.pilihan(DB.q('pengguna', u => u.peranan !== 'ADMIN').map(u => [u.id, u.nama]))}</select></label>
      <div class="f2"><label>Tarikh pelaksanaan<input type="date" name="tarikh_pelaksanaan" value="${hariIni()}"></label><label>Tarikh susulan<input type="date" name="tarikh_susulan" value="${tambahHari(14)}"></label></div>
      <label>Sasaran pencapaian<input name="sasaran" maxlength="200"></label></div>`,
      butang: [{ label: 'Simpan & Laksanakan', kelas: 'primary', onClick: async (c, el) => {
        Auth.perlu('intervensi.lulus');
        const d = UI.data(el); wajib(d, [['isu', 'Isu'], ['tindakan', 'Tindakan'], ['objektif', 'Objektif']]);
        const iv = DB.insert('intervensi', { ...d, tugasan_id: d.tugasan_id || null, cadangan_ai: '(Direkod secara manual oleh PGB)', status: 'Sedang Dilaksanakan', sumber: 'PGB', diluluskan_oleh: Auth.user.id, tarikh_lulus: hariIni(), snapshot_sebelum: STRATEGI.snapshot(d.tugasan_id), penilaian: '' });
        Audit.log('Intervensi direkod', iv.id);
        await Bus.emit('intervensi.diluluskan', { intervensi_id: iv.id });
        c(); App.route();
      } }] });
  },
  mohon() {
    Auth.perlu('bantuan.mohon');
    UI.modal({ tajuk: 'Mohon Bantuan PGB', isi: `<div class="form"><label>Tugasan berkaitan<select name="tugasan_id"><option value="">— Umum —</option>${UI.pilihan(DB.q('tugasan', t => t.pegawai_id === Auth.user.id && Tugas.aktif(t)).map(t => [t.id, `${t.id} ${t.nama}`]))}</select></label><label>Perkara / bantuan diperlukan<textarea name="perkara" maxlength="500"></textarea></label></div>`,
      butang: [{ label: 'Hantar Permohonan', kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el); wajib(d, [['perkara', 'Perkara']]);
        if (d.tugasan_id) await PANTAU.terimaRespons(d.tugasan_id, 'PERLU BANTUAN', { catatan: d.perkara, sumber: 'dalam sistem' });
        else { DB.insert('sesi_bimbingan', { tugasan_id: null, perkara: d.perkara, status: 'Permohonan Baharu', dimohon_oleh: Auth.user.id, hasil: '' }); Notif.add({ peranan: 'PGB', tajuk: 'Permohonan bantuan GPM', mesej: d.perkara, sumber: 'GPM', pautan: '#/bimbingan' }); }
        Audit.log('Permohonan bantuan', d.perkara); c(); UI.toast('Permohonan dihantar kepada PGB.'); App.route();
      } }] });
  },
  sesi(id, ivId) {
    const s = id ? DB.get('sesi_bimbingan', id) : { intervensi_id: ivId, status: 'Permohonan Baharu' };
    const iv = ivId && DB.get('intervensi', ivId);
    UI.modal({ tajuk: id ? 'Sesi Bimbingan' : 'Jadualkan Sesi Bimbingan', isi: `<div class="form"><label>Perkara<input name="perkara" maxlength="300" value="${esc(s.perkara || (iv ? `Bimbingan: ${iv.isu}` : ''))}"></label><label>Objektif<input name="objektif" maxlength="300" value="${esc(s.objektif || (iv ? iv.objektif : ''))}"></label><div class="f2"><label>Tarikh sesi<input type="date" name="tarikh" value="${s.tarikh || tambahHari(2)}"></label><label>Status<select name="status">${UI.pilihan(['Dijadualkan', 'Selesai'], s.status === 'Selesai' ? 'Selesai' : 'Dijadualkan')}</select></label></div><label>Hasil sesi<textarea name="hasil" maxlength="800">${esc(s.hasil || '')}</textarea></label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: (c, el) => {
        Auth.perlu('bimbingan.urus');
        const d = UI.data(el); wajib(d, [['perkara', 'Perkara'], ['tarikh', 'Tarikh sesi']]);
        if (id) DB.update('sesi_bimbingan', id, d); else DB.insert('sesi_bimbingan', { ...d, intervensi_id: ivId, tugasan_id: iv ? iv.tugasan_id : null, dimohon_oleh: Auth.user.id });
        const gpm = s.dimohon_oleh && s.dimohon_oleh !== Auth.user.id ? s.dimohon_oleh : (iv && iv.pegawai_id);
        if (gpm) Notif.add({ pengguna_id: gpm, tajuk: `Sesi bimbingan ${d.status.toLowerCase()}`, mesej: `${d.perkara} — ${fmtT(d.tarikh)}`, sumber: 'PGB', pautan: '#/bimbingan' });
        Audit.log('Sesi bimbingan', `${d.perkara} (${d.status})`); c(); App.route();
      } }] });
  },
};

/* =================== 11. PENJANAAN LAPORAN =================== */
let LAPORAN_SEMASA = null;
Pages['laporan'] = {
  render() {
    const L = LAPORAN_SEMASA;
    return kepala('Penjanaan Laporan Pintar', 'Laporan dalam Bahasa Melayu dengan tarikh penjanaan, sumber data dan status pengesahan; eksport PDF & Excel') + `
      ${[['Laporan Pengurusan dan Pentadbiran', x => !x[0].startsWith('bahan-')], ['Laporan Organisasi Bahan', x => x[0].startsWith('bahan-')]].map(([h, f]) => `<h3 class="rep-h">${h}</h3><div class="rep-grid">${JENIS_LAPORAN.filter(f).map(([k, l, i]) => `<button class="rep ${L && L.jenis === k ? 'on' : ''}" onclick="LaporanUI.jana('${k}')">${ic(i)}<span>${esc(l)}</span></button>`).join('')}</div>`).join('')}
      ${kad('JANA LAPORAN AKTIVITI (URUS AI)', `<div class="filters"><select id="lp-ak" aria-label="Pilih program">${UI.pilihan(DB.q('aktiviti_pss').map(a => [a.id, a.nama]))}</select>${btn('JANA LAPORAN AKTIVITI', "PSS.janaLaporan(document.getElementById('lp-ak').value)", 'primary', 'sparkles')}</div>`, '', 'file-text')}
      ${L ? `<section class="card report"><div class="card-h"><h2>${esc(L.tajuk)}</h2><div class="row">${btn('PDF', 'LaporanUI.pdf()', 'sm', 'file-down')}${btn('Excel', 'LaporanUI.excel()', 'sm', 'sheet')}${Auth.can('laporan.lulus') && L.status.startsWith('Draf') ? btn('Luluskan Laporan', 'LaporanUI.lulus()', 'sm primary', 'badge-check') : ''}</div></div>
        <dl class="dl meta">${Laporan.meta(L).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${k === 'Status pengesahan' ? badge(v, v.startsWith('Draf') ? 'gold' : 'ok') : esc(v)}</dd>`).join('')}<dt>Pengesahan terdahulu</dt><dd>${esc(L.sah_terakhir)}</dd></dl>
        <div class="rep-sum">${L.ringkasan.map(r => `<p>${esc(r)}</p>`).join('')}</div>
        ${L.kolum.length ? jadual(L.kolum, L.baris.map(r => r.map(c => esc(c)))) : ''}</section>` : '<p class="empty card">Pilih jenis laporan untuk dijana.</p>'}`;
  },
};
const LaporanUI = {
  jana(j) { if (!Auth.can('laporan.jana')) return UI.toast('Anda tidak mempunyai kebenaran menjana laporan.', 'err'); LAPORAN_SEMASA = Laporan.jana(j); App.route(); },
  async pdf() { try { await Laporan.pdf(LAPORAN_SEMASA); } catch (e) { UI.toast(e.message, 'err'); } },
  async excel() { try { await Laporan.excel(LAPORAN_SEMASA); } catch (e) { UI.toast(e.message, 'err'); } },
  lulus() { try { Laporan.lulus(LAPORAN_SEMASA); UI.toast('Laporan diluluskan.'); App.route(); } catch (e) { UI.toast(e.message, 'err'); } },
};

/* =================== 12. TETAPAN SISTEM =================== */
Pages['tetapan'] = {
  render() {
    const adm = Auth.user.peranan === 'ADMIN';
    const T = [['profil', 'Profil'], ['paparan', 'Paparan'], ['notifikasi', 'Persetujuan Notifikasi'], ...(adm ? [['integrasi', 'Integrasi AI, WhatsApp & E-mel'], ['pengguna', 'Pengguna'], ['sekolah', 'Sekolah'], ['keselamatan', 'Keselamatan & Sandaran'], ['audit', 'Log Audit']] : [])];
    if (!T.find(t => t[0] === PS.tetapan)) PS.tetapan = 'profil';
    return kepala('Tetapan Sistem', adm ? 'Pentadbiran sistem, integrasi dan keselamatan' : 'Profil, paparan dan persetujuan notifikasi') + tabs(T, PS.tetapan, 'Tetapan.tab') + (Tetapan[PS.tetapan] ? Tetapan[PS.tetapan]() : '');
  },
};
const Tetapan = {
  tab(k) { PS.tetapan = k; App.route(); },
  profil() {
    const u = Auth.user;
    return `<div class="grid g2">${kad('Maklumat Profil', `<div class="form" id="f-prof"><label>Nama<input name="nama" maxlength="100" value="${esc(u.nama)}"></label><label>E-mel<input type="email" value="${esc(u.emel)}" disabled></label><label>E-mel penerima notifikasi <small class="muted">(jika berbeza daripada e-mel log masuk)</small><input type="email" name="emel_notifikasi" maxlength="120" value="${esc(u.emel_notifikasi || '')}" placeholder="${esc(u.emel)}"></label><label>Telefon (WhatsApp)<input name="telefon" maxlength="20" value="${esc(u.telefon || '')}" placeholder="+60xxxxxxxxx"></label><label>Peranan<input value="${esc(NAMA_PERANAN[u.peranan])}" disabled></label><div class="row">${btn('Simpan Profil', 'Tetapan.simpanProfil()', 'primary')}${Awan.aktif ? btn('Hantar E-mel Ujian kepada Saya', 'Tetapan.ujiEmel()', 'ghost', 'mail-check') : ''}</div></div>`)}
      ${kad('Tukar Kata Laluan', Awan.aktif && akaunDemo() ? `<p class="note">${ic('lock')} Kata laluan akaun demonstrasi dikunci supaya semua penilai boleh log masuk dengan kata laluan yang sama.</p>` : `<div class="form" id="f-pw"><label>Kata laluan semasa<input type="password" name="lama" autocomplete="current-password"></label><label>Kata laluan baharu<input type="password" name="baru" autocomplete="new-password"></label><label>Sahkan kata laluan baharu<input type="password" name="sah" autocomplete="new-password"></label>${btn('Tukar Kata Laluan', 'Tetapan.tukarPw()', 'primary')}</div>`)}</div>`;
  },
  simpanProfil() {
    try { const d = UI.data(document.getElementById('f-prof')); wajib(d, [['nama', 'Nama']]); if (d.telefon && !/^\+?\d{9,15}$/.test(d.telefon)) throw new Error('Format telefon tidak sah (contoh: +60123456789).'); if (d.emel_notifikasi && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.emel_notifikasi)) throw new Error('Format e-mel notifikasi tidak sah.'); d.emel_notifikasi = (d.emel_notifikasi || '').trim().toLowerCase(); const emelBaru = d.emel_notifikasi && d.emel_notifikasi !== (Auth.user.emel_notifikasi || ''); Object.assign(Auth.user, d); DB.save(); Audit.log('Profil dikemas kini', ''); UI.toast('Profil disimpan.'); App.shell();
      if (emelBaru && Awan.aktif) (async () => { clearTimeout(Awan._t); for (let i = 0; i < 20 && Awan._sibuk; i++) await new Promise(r => setTimeout(r, 250)); await Awan.segerak().catch(() => {}); for (let i = 0; i < 20 && Awan._sibuk; i++) await new Promise(r => setTimeout(r, 250)); this.ujiEmel(); })(); } catch (e) { UI.toast(e.message, 'err'); }
  },
  async tukarPw() {
    if (Awan.aktif && akaunDemo()) return UI.toast('Kata laluan akaun demonstrasi tidak boleh ditukar.', 'warn');
    try {
      const d = UI.data(document.getElementById('f-pw'));
      if (Awan.aktif) {
        Auth.semakDasar(d.baru);
        if (d.baru !== d.sah) throw new Error('Pengesahan kata laluan tidak sepadan.');
        const { error: e1 } = await Awan.sb.auth.signInWithPassword({ email: Auth.user.emel, password: d.lama });
        if (e1) throw new Error('Kata laluan semasa tidak betul.');
        const { error: e2 } = await Awan.sb.auth.updateUser({ password: d.baru });
        if (e2) throw new Error('Gagal menukar kata laluan: ' + e2.message);
        Audit.log('Kata laluan ditukar', ''); UI.toast('Kata laluan ditukar.'); return App.route();
      }
      if ((await Auth.hash(d.lama, Auth.user.salt)) !== Auth.user.hash) throw new Error('Kata laluan semasa tidak betul.');
      Auth.semakDasar(d.baru);
      if (d.baru !== d.sah) throw new Error('Pengesahan kata laluan tidak sepadan.');
      await Auth.setKataLaluan(Auth.user, d.baru); DB.save(); Audit.log('Kata laluan ditukar', ''); UI.toast('Kata laluan ditukar.'); App.route();
    } catch (e) { UI.toast(e.message, 'err'); }
  },
  paparan() {
    return kad('Tema Paparan', `<p class="muted small">Pilih satu daripada lima tema — terang atau gelap. Pilihan disimpan dalam peranti ini.</p>${App.pemilihTema()}`, '', 'palette');
  },
  notifikasi() {
    const u = Auth.user;
    const row = s => DB.q('persetujuan_notifikasi', p => p.pengguna_id === u.id && p.saluran === s)[0];
    return kad('Persetujuan Menerima Notifikasi', `<p>Peringatan hanya dihantar kepada penerima yang memberikan persetujuan. Persetujuan boleh ditarik balik pada bila-bila masa.</p>${['whatsapp', 'emel'].map(s => { const r = row(s); return `<label class="chk big"><input type="checkbox" ${r && r.setuju ? 'checked' : ''} onchange="Tetapan.setuju('${s}',this.checked)"> Saya bersetuju menerima peringatan tugasan melalui <b>${s === 'whatsapp' ? 'WhatsApp' : 'E-mel'}</b> ${r ? `<small class="muted">(dikemas kini ${fmtMasa(r.dikemaskini || r.tarikh)})</small>` : ''}</label>`; }).join('')}`, '', 'shield-check');
  },
  setuju(s, v) {
    const r = DB.q('persetujuan_notifikasi', p => p.pengguna_id === Auth.user.id && p.saluran === s)[0];
    r ? DB.update('persetujuan_notifikasi', r.id, { setuju: v, tarikh: new Date().toISOString() }) : DB.insert('persetujuan_notifikasi', { pengguna_id: Auth.user.id, saluran: s, setuju: v, tarikh: new Date().toISOString(), kaedah: 'Borang persetujuan dalam sistem' });
    Audit.log('Persetujuan notifikasi', `${s}: ${v ? 'setuju' : 'tarik balik'}`); UI.toast('Persetujuan dikemas kini.');
  },
  integrasi() {
    const c = Config.get();
    return `<div class="grid g2">${kad('Mod & Backend', `<div class="form" id="f-int">
      <label>Mod sistem<select name="mod">${UI.pilihan([['demo', 'Demonstrasi (tiada penghantaran sebenar)'], ['produksi', 'Produksi (hantar melalui backend)']], c.mod)}</select></label>
      ${Awan.aktif ? `<p class="note">${ic('cloud')} Disambungkan ke backend Supabase secara automatik (Edge Functions <code>hantar-notifikasi</code> & <code>ai-agen</code>).</p>` : `<label>URL Supabase Edge Functions<input name="backend_url" placeholder="https://xxxx.supabase.co/functions/v1" value="${esc(c.backend_url)}"></label>
      <label>Kunci awam (anon key) Supabase<input name="anon_key" value="${esc(c.anon_key)}" placeholder="Kunci awam sahaja — JANGAN masukkan kunci rahsia"></label>`}
      <label class="chk"><input type="checkbox" name="wa_aktif" ${c.wa_aktif ? 'checked' : ''}> Aktifkan WhatsApp (Twilio)</label>
      <input type="hidden" name="wa_templat" value="${esc(c.wa_templat)}"><p class="note">WhatsApp dihantar melalui Twilio. GPM perlu menyertai nombor WhatsApp sistem (Sandbox) dahulu.</p>
      <label class="chk"><input type="checkbox" name="emel_aktif" ${c.emel_aktif ? 'checked' : ''}> Aktifkan e-mel transaksi (Gmail)</label>
      <label>Alamat pengirim e-mel<input name="emel_pengirim" type="email" value="${esc(c.emel_pengirim)}"></label>
      <label>Had mesej harian setiap penerima<input type="number" min="1" max="50" name="had_harian" value="${c.had_harian}"></label>
      ${btn('Simpan Integrasi', 'Tetapan.simpanInt()', 'primary')}${Awan.aktif ? btn('Hantar E-mel Ujian kepada Saya', 'Tetapan.ujiEmel()', 'ghost', 'mail-check') : btn('Uji Sambungan Backend', 'Tetapan.uji()', 'ghost')}</div>`, '', 'plug')}
      ${kad('Panduan Keselamatan Integrasi', `<ul class="bul"><li>Kunci Twilio (Account SID, Auth Token, nombor WhatsApp) dan kunci e-mel disimpan sebagai <b>Supabase secrets</b> — bukan dalam pelayar.</li><li>Backend menyemak persetujuan, pencegahan pendua (kunci_unik) dan had harian sebelum menghantar.</li><li>Webhook <code>webhook-twilio</code> mengesahkan tandatangan <code>X-Twilio-Signature</code> dan memadankan nombor pengirim dengan pengguna berdaftar.</li><li>Hanya saluran rasmi (Twilio, rakan WhatsApp Business Platform) digunakan. Automasi WhatsApp Web tidak rasmi tidak digunakan.</li><li>Lihat <code>supabase/README-INTEGRASI.md</code> untuk langkah pemasangan.</li></ul>`, '', 'lock')}</div>`;
  },
  simpanInt() {
    try {
      Auth.perlu('integrasi.urus');
      const d = UI.data(document.getElementById('f-int'));
      if (Awan.aktif) { delete d.backend_url; delete d.anon_key; }
      if (d.backend_url && !/^https:\/\//.test(d.backend_url)) throw new Error('URL backend mesti menggunakan HTTPS.');
      if (d.anon_key && /service_role/i.test(atobSafe(d.anon_key))) throw new Error('Kunci service_role dikesan — JANGAN simpan kunci rahsia dalam pelayar. Gunakan anon key sahaja.');
      if (d.mod === 'produksi' && !d.backend_url && !Awan.aktif) throw new Error('Mod produksi memerlukan URL backend.');
      Config.set(d); Audit.log('Integrasi dikemas kini', `mod=${d.mod}, wa=${d.wa_aktif}, emel=${d.emel_aktif}`); UI.toast('Tetapan integrasi disimpan.'); App.route();
    } catch (e) { UI.toast(e.message, 'err'); }
  },
  async ujiEmel() {
    const u = Auth.user;
    try {
      UI.toast('Menghantar e-mel ujian…');
      const j = await Penghantar.hantar({ saluran: 'emel', penerima_id: u.id, ujian: true, kunci_unik: 'ujian:' + Date.now(),
        subjek: '[AI-LIBTRACK] E-mel Ujian', mesej: `Tuan/Puan ${u.nama},

Ini ialah e-mel ujian daripada sistem AI-LIBTRACK.
Jika anda menerima e-mel ini, penghantaran e-mel sebenar telah berfungsi dengan jayanya.

Masa: ${fmtMasa(new Date().toISOString())}

PANTAU AI
Sistem AI-LIBTRACK` });
      Audit.log('E-mel ujian dihantar', j.ke); UI.toast(`E-mel ujian dihantar ke ${j.ke}. Semak peti masuk (dan folder Spam).`);
    } catch (e) { UI.toast('Gagal: ' + e.message, 'err'); }
  },
  async uji() {
    const c = Config.get();
    if (!c.backend_url) return UI.toast('URL backend belum ditetapkan.', 'warn');
    try { const r = await fetch(c.backend_url.replace(/\/$/, '') + '/hantar-peringatan', { method: 'OPTIONS' }); UI.toast(`Backend boleh dicapai (HTTP ${r.status}).`); }
    catch (e) { UI.toast('Backend tidak dapat dicapai: ' + e.message, 'err'); }
  },
  pengguna() {
    const U = DB.raw('pengguna');
    return kad('Akaun Pengguna', jadual(['Nama', 'E-mel', 'Peranan', 'Sekolah', 'Status', 'Log Masuk Terakhir', ''], U.map(u => [esc(u.nama) + ' ' + demoTag(u), esc(u.emel), esc(NAMA_PERANAN[u.peranan]), esc((DB.raw('sekolah').find(s => s.id === u.sekolah_id) || {}).nama || '—'), u.aktif === false ? badge('Dinyahaktif', 'err') : u.kunci_hingga > Date.now() ? badge('Dikunci', 'warn') : badge('Aktif', 'ok'), fmtMasaPendek(u.log_masuk_terakhir), btn(ic('pencil'), `Tetapan.borangPengguna('${u.id}')`, 'icon-btn sm')])), btn('Pengguna Baharu', 'Tetapan.borangPengguna()', 'sm primary', 'user-plus'), 'users');
  },
  borangPengguna(id) {
    const u = id ? DB.raw('pengguna').find(x => x.id === id) : { peranan: 'GPM', sekolah_id: Auth.sekolahId(), aktif: true };
    UI.modal({ tajuk: id ? 'Sunting Pengguna' : 'Pengguna Baharu', isi: `<div class="form"><label>Nama<input name="nama" maxlength="100" value="${esc(u.nama || '')}"></label><label>E-mel<input type="email" name="emel" maxlength="120" value="${esc(u.emel || '')}"></label><label>Telefon<input name="telefon" maxlength="20" value="${esc(u.telefon || '')}"></label>
      <div class="f2"><label>Peranan<select name="peranan">${UI.pilihan(Object.entries(NAMA_PERANAN).filter(([k]) => !['MURID', 'IBUBAPA'].includes(k)), u.peranan)}</select></label><label>Sekolah<select name="sekolah_id">${UI.pilihan(DB.raw('sekolah').map(s => [s.id, s.nama]), u.sekolah_id)}</select></label></div>
      ${Awan.aktif ? `<p class="note">${ic('info')} Selepas disimpan, pengguna mengaktifkan akaun sendiri melalui pautan <b>Aktifkan akaun</b> di halaman log masuk menggunakan e-mel ini.</p>` : `<label>${id ? 'Set semula kata laluan (biarkan kosong jika tiada perubahan)' : 'Kata laluan sementara'}<input type="password" name="pw" autocomplete="new-password"></label>`}
      <label class="chk"><input type="checkbox" name="aktif" ${u.aktif !== false ? 'checked' : ''}> Akaun aktif</label>${id && u.kunci_hingga ? '<label class="chk"><input type="checkbox" name="buka"> Buka kunci akaun</label>' : ''}</div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: async (c, el) => {
        Auth.perlu('pengguna.urus');
        const d = UI.data(el); wajib(d, [['nama', 'Nama'], ['emel', 'E-mel']]);
        d.emel = d.emel.toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.emel)) throw new Error('Format e-mel tidak sah.');
        if (DB.raw('pengguna').some(x => x.emel === d.emel && x.id !== id)) throw new Error('E-mel telah didaftarkan.');
        if (id === Auth.user.id && (!d.aktif || d.peranan !== 'ADMIN')) throw new Error('Anda tidak boleh menyahaktif atau menurunkan peranan akaun sendiri.');
        const pw = d.pw; delete d.pw; const buka = d.buka; delete d.buka;
        let rec = id ? DB.raw('pengguna').find(x => x.id === id) : null;
        if (!rec) { if (!pw && !Awan.aktif) throw new Error('Kata laluan sementara diperlukan.'); rec = { id: DB.uid('U'), dicipta: new Date().toISOString() }; DB.raw('pengguna').push(rec); }
        if (pw) { Auth.semakDasar(pw); await Auth.setKataLaluan(rec, pw); }
        Object.assign(rec, d); if (buka) { rec.kunci_hingga = null; rec.gagal = 0; }
        DB.save(); Audit.log(id ? 'Pengguna dikemas kini' : 'Pengguna dicipta', `${d.emel} (${d.peranan})`); c(); App.route();
      } }] });
  },
  sekolah() {
    return kad('Sekolah Berdaftar', jadual(['Kod', 'Nama Sekolah', 'Daerah', 'Negeri', 'Bil. Murid', 'Pengguna'], DB.raw('sekolah').map(s => [esc(s.kod), esc(s.nama) + ' ' + demoTag(s), esc(s.daerah), esc(s.negeri), s.bil_murid, DB.raw('pengguna').filter(u => u.sekolah_id === s.id).length])) + '<p class="note">' + ic('shield') + ' Setiap sekolah hanya boleh mengakses data sekolah masing-masing. Log masuk sebagai <code>pgb2@demo.ailibtrack.my</code> untuk menguji pengasingan data.</p>', btn('Daftar Sekolah', 'Tetapan.borangSekolah()', 'sm primary', 'plus'), 'school');
  },
  borangSekolah() {
    UI.modal({ tajuk: 'Daftar Sekolah', isi: `<div class="form"><div class="f2"><label>Kod sekolah<input name="kod" maxlength="10"></label><label>Bil. murid<input type="number" min="0" name="bil_murid"></label></div><label>Nama sekolah<input name="nama" maxlength="150"></label><div class="f2"><label>Daerah<input name="daerah" maxlength="80"></label><label>Negeri<input name="negeri" maxlength="40"></label></div><label>Jenis<select name="jenis">${UI.pilihan(['Sekolah Menengah', 'Sekolah Rendah'])}</select></label></div>`,
      butang: [{ label: 'Daftar', kelas: 'primary', onClick: (c, el) => {
        Auth.perlu('sekolah.urus');
        const d = UI.data(el); wajib(d, [['kod', 'Kod sekolah'], ['nama', 'Nama sekolah'], ['negeri', 'Negeri']]);
        d.kod = d.kod.toUpperCase();
        if (DB.raw('sekolah').some(s => s.kod === d.kod)) throw new Error('Kod sekolah telah didaftarkan.');
        const id = DB.uid('SEK');
        DB.raw('sekolah').push({ id, ...d, dicipta: new Date().toISOString() });
        DB.raw('tetapan').push({ id: DB.uid('TP'), sekolah_id: id, ...JSON.parse(JSON.stringify(Config.DEFAULT)) });
        DB.raw('domain_kpi').push(...DB.q('domain_kpi').map(x => ({ ...x, id: DB.uid('D'), sekolah_id: id, demo: false })));
        DB.save(); Audit.log('Sekolah didaftarkan', `${d.kod} ${d.nama}`); c(); App.route();
      } }] });
  },
  keselamatan() {
    const g = DB.d.global;
    return `<div class="grid g2">${kad('Dasar Keselamatan', `<div class="form" id="f-sec"><label>Tamat tempoh sesi tanpa aktiviti (minit)<input type="number" min="5" max="240" name="sesi_minit" value="${g.sesi_minit}"></label><label>Maksimum cubaan log masuk sebelum akaun dikunci (15 minit)<input type="number" min="3" max="10" name="maks_cubaan" value="${g.maks_cubaan}"></label>${btn('Simpan', 'Tetapan.simpanSec()', 'primary')}</div>
      <ul class="bul"><li>Kata laluan di-hash SHA-256 bergaram (mod tempatan); Supabase Auth dalam mod produksi.</li><li>Kawalan akses berasaskan peranan pada setiap tindakan; Row Level Security di pangkalan data.</li><li>Semua input dibersihkan sebelum dipaparkan (perlindungan XSS).</li><li>Fail eviden disahkan jenis & saiz; disimpan secara setempat (IndexedDB) atau Supabase Storage peribadi.</li><li>Data peribadi murid tidak dihantar kepada perkhidmatan AI luaran — agen menggunakan data agregat.</li></ul>`, '', 'shield')}
      ${kad('Sandaran Data', `<p>Eksport keseluruhan pangkalan data tempatan ke fail JSON, atau pulihkan daripada sandaran.</p><div class="row">${btn('Eksport Sandaran', 'Tetapan.sandaran()', 'primary', 'download')}<label class="btn ghost">${ic('upload')}Pulihkan Sandaran<input type="file" accept=".json" hidden onchange="Tetapan.pulih(this)"></label></div><hr><p><b>Set semula Data Demonstrasi</b> — memadam semua data tempatan dan menjana semula data contoh.</p>${btn('Set Semula Data Demonstrasi', 'Tetapan.setSemula()', 'danger', 'rotate-ccw')}`, '', 'database-backup')}</div>`;
  },
  simpanSec() { try { Auth.perlu('keselamatan.urus'); const d = UI.data(document.getElementById('f-sec')); if (d.sesi_minit < 5 || d.maks_cubaan < 3) throw new Error('Nilai terlalu rendah.'); Object.assign(DB.d.global, d); DB.save(); Audit.log('Dasar keselamatan', JSON.stringify(d)); UI.toast('Dasar keselamatan disimpan.'); } catch (e) { UI.toast(e.message, 'err'); } },
  sandaran() {
    Auth.perlu('keselamatan.urus');
    const blob = new Blob([JSON.stringify(DB.d, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `ailibtrack_sandaran_${hariIni()}.json`; a.click();
    Audit.log('Sandaran dieksport', ''); UI.toast('Sandaran dimuat turun (mengandungi hash kata laluan — simpan dengan selamat).');
  },
  pulih(inp) {
    const f = inp.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = async () => {
      try {
        Auth.perlu('keselamatan.urus');
        if (Awan.aktif) throw new Error('Pemulihan sandaran tidak tersedia dalam mod awan. Sandaran awan diurus oleh Supabase.');
        const d = JSON.parse(r.result);
        if (!d.versi || !Array.isArray(d.pengguna) || !Array.isArray(d.tugasan)) throw new Error('Fail sandaran tidak sah.');
        if (!await UI.sahkan('Pulihkan sandaran ini? Data semasa akan digantikan.', 'Pulihkan')) return;
        DB.d = d; DB.load(); DB.save(); Audit.log('Sandaran dipulihkan', f.name); UI.toast('Sandaran dipulihkan.'); Auth.logout('Sila log masuk semula selepas pemulihan.');
      } catch (e) { UI.toast(e.message, 'err'); }
    };
    r.readAsText(f);
  },
  async setSemula() { if (Awan.aktif) return UI.toast('Set semula Data Demonstrasi dalam mod awan dibuat oleh pentadbir melalui Supabase SQL Editor (fail supabase/awan.sql).', 'warn'); if (await UI.sahkan('Padam semua data tempatan dan jana semula Data Demonstrasi?', 'Set Semula')) { DB.reset(); await Auth.migrate(); Simulasi.s = null; Auth.user = null; sessionStorage.clear(); location.hash = ''; App.loginPage('Data Demonstrasi telah dijana semula.'); } },
  audit() {
    const L = DB.q('log_audit').sort((a, b) => b.masa.localeCompare(a.masa)).slice(0, 300);
    return kad('Log Audit Sistem', jadual(['Masa', 'Pengguna', 'Peranan', 'Tindakan', 'Butiran'], L.map(l => [fmtMasaPendek(l.masa), esc(l.nama), esc(l.peranan), esc(l.tindakan), esc(l.butiran)])), `<span class="muted small">${L.length} rekod terkini</span>`, 'scroll-text');
  },
};
function atobSafe(k) { try { const p = String(k).split('.')[1]; return p ? atob(p.replace(/-/g, '+').replace(/_/g, '/')) : ''; } catch (e) { return ''; } }
