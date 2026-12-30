'use strict';
/* AI-LIBTRACK 2.0 — Fasa 3: komponen pintar bacaan (RECOMMEND AI, MOTIVATE AI, QUIZ AI, TEACHER AI awal)
   dan Laluan Intervensi 10 langkah. Panggilan AI melalui Edge Function ai-bacaan (kunci di pelayan).
   Setiap output AI boleh dilaporkan; keputusan pendidikan dibuat oleh guru. */

const LANGKAH_INTERVENSI = [
  ['Saringan awal', 'Minat, kekerapan dan keyakinan membaca'],
  ['Kenal pasti keperluan', 'Analisis data secara telus'],
  ['Cadangkan bahan', 'Buku dan aktiviti sesuai (RECOMMEND AI)'],
  ['Tetapkan matlamat', 'Matlamat peribadi yang boleh dicapai'],
  ['Pantau kemajuan', 'Kekerapan, tempoh dan bacaan terkini'],
  ['Penilaian kefahaman', 'Keputusan kuiz (QUIZ AI)'],
  ['Cadangkan sokongan', 'Tindakan sokongan (TEACHER AI), diluluskan guru'],
  ['Maklumkan ibu bapa', 'Notis disemak & dihantar oleh guru'],
  ['Saringan semula', 'Bandingkan dengan saringan awal'],
  ['Laraskan cadangan', 'Jana semula cadangan berdasarkan data terkini'],
];
const SKALA5 = ['', '1 — Sangat rendah', '2 — Rendah', '3 — Sederhana', '4 — Tinggi', '5 — Sangat tinggi'];

const EkoAI = {
  async ai(body) {
    const { data: s } = await Awan.sb.auth.getSession();
    const c = window.AILIBTRACK_AWAN;
    const r = await fetch(`${c.url}/functions/v1/ai-bacaan`, { method: 'POST', signal: AbortSignal.timeout(60000), headers: { 'Content-Type': 'application/json', apikey: c.kunci, Authorization: 'Bearer ' + s.session.access_token }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.ralat || `HTTP ${r.status}`);
    return j;
  },
  labelAI(komponen, model, id) {
    return `<p class="small muted eko-ai-lbl">${ic('sparkles')} Dijana oleh <b>${esc(komponen)}</b>${model ? ` (${esc(model)})` : ' (peraturan)'} · ${id ? `<a href="javascript:EkoAI.lapor('${id}')">Laporkan jika salah / tidak sesuai</a>` : ''}</p>`;
  },
  lapor(id) {
    UI.modal({ tajuk: 'Laporkan Output AI', isi: `<div class="form"><p class="note">Laporan anda membantu guru menyemak dan membetulkan output AI.</p><label>Apa masalahnya?<textarea name="laporan" maxlength="1000" placeholder="cth. Buku tidak sesuai umur / jawapan kuiz salah / mesej tidak sesuai"></textarea></label></div>`,
      butang: [{ label: 'Hantar Laporan', kelas: 'primary', onClick: async (c, el) => { await this.ai({ tindakan: 'lapor', cadangan_id: id, laporan: UI.data(el).laporan }); c(); UI.toast('Terima kasih. Laporan dihantar untuk semakan guru.'); } }] });
  },

  /* ---------- MOTIVATE AI (laman murid) ---------- */
  async muatMotivasi() {
    const el = document.getElementById('eko-galakan');
    if (!el) return;
    try {
      const j = await this.ai({ tindakan: 'motivasi' });
      const m = j.matlamat;
      el.innerHTML = `<p>${esc(j.mesej)}</p>${j.cabaran ? `<p class="eko-cabaran">${ic('flag')} <b>Cabaran:</b> ${esc(j.cabaran)}</p>` : ''}
        ${m ? `<p class="small">Cadangan matlamat 7 hari: <b>${m.sasaran} ${m.jenis === 'buku' ? 'buku' : m.jenis === 'minit' ? 'minit' : 'hari membaca'}</b> ${btn('Jadikan matlamat saya', `EkoAI.terimaMatlamat('${m.jenis}',${+m.sasaran})`, 'sm')}</p>` : ''}
        ${this.labelAI('MOTIVATE AI', j.model, j.id)}`;
      UI.icons();
    } catch (e) { el.insertAdjacentHTML('beforeend', `<p class="small muted">(Galakan AI tidak tersedia: ${esc(e.message)})</p>`); }
  },
  async terimaMatlamat(jenis, sasaran) {
    await sbq(Awan.sb.from('matlamat_bacaan').insert({ sekolah_id: Auth.user.sekolah_id, murid_id: Auth.user.murid.id, jenis, sasaran, tamat: hariLalu(-7), ditetapkan_oleh: 'murid' }));
    UI.toast('Matlamat ditetapkan. Anda boleh! 💪'); Eko.route();
  },

  /* ---------- RECOMMEND AI ---------- */
  async cadangBuku(elId, muridId) {
    const el = document.getElementById(elId);
    el.innerHTML = `<p class="muted">${ic('loader')} RECOMMEND AI sedang memilih buku…</p>`; UI.icons();
    try {
      const j = await this.ai({ tindakan: 'cadang_buku', ...(muridId ? { murid_id: muridId } : {}) });
      el.innerHTML = (j.cadangan.length ? `<div class="eko-grid">${j.cadangan.map(c => `<div class="eko-buku eko-cadang"><b>${esc(c.tajuk)}</b><p>${esc(c.sebab)}</p>${muridId ? '' : btn('Saya baca buku ini', `Eko.borangBacaan('${c.buku_id}')`, 'sm')}</div>`).join('')}</div>` : '<p class="empty">Tiada cadangan.</p>')
        + (j.tip ? `<p class="small">${ic('lightbulb')} ${esc(j.tip)}</p>` : '')
        + `<p class="small muted">Kaedah: ${esc(j.kaedah)} — ditapis mengikut umur, tahap bacaan dan buku yang belum dibaca. Anda bebas memilih buku lain.</p>`
        + this.labelAI('RECOMMEND AI', j.model, j.id)
        + (muridId ? btn('Hantar cadangan kepada murid', `EkoAI.hantarCadangan('${muridId}', ${esc(JSON.stringify(j.cadangan.map(c => c.tajuk)))})`, 'sm primary', 'send') : '');
      UI.icons();
    } catch (e) { el.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  },
  async hantarCadangan(muridId, tajuk) {
    await sbq(Awan.sb.from('notis').insert({ sekolah_id: Auth.user.sekolah_id || Auth.sekolahId(), murid_id: muridId, untuk: 'MURID', tajuk: 'Cadangan buku daripada guru', mesej: `Cikgu mencadangkan buku ini untuk anda: ${tajuk.join(', ')}. Pilih yang paling menarik!`, dihantar_oleh: Auth.user.id }));
    UI.toast('Cadangan dihantar kepada murid.');
  },

  /* ---------- QUIZ AI ---------- */
  async halamanKuiz() {
    const m = Auth.user.murid;
    const K = await sbq(Awan.sb.from('kuiz').select('id,dicipta,status,skor,bil_soalan,sumber,semakan_guru,buku(tajuk)').eq('murid_id', m.id).order('dicipta', { ascending: false }).limit(30));
    const dijawab = K.filter(k => k.status === 'Dijawab');
    const purata = dijawab.length ? Math.round(dijawab.reduce((a, k) => a + k.skor / k.bil_soalan * 100, 0) / dijawab.length) : null;
    return kepala('Kuiz Kefahaman', 'Uji kefahaman selepas membaca — untuk belajar, bukan untuk bersaing', btn('Kuiz Baharu', 'EkoAI.borangKuiz()', 'primary', 'sparkles')) +
      `<div class="stats s3">${Eko.kadStat(dijawab.length, 'Kuiz dijawab', 'circle-help')}${Eko.kadStat(purata == null ? '—' : purata + '%', 'Purata kefahaman', 'brain', 'ok')}${Eko.kadStat(K.length - dijawab.length, 'Belum dijawab', 'hourglass', 'navy')}</div>` +
      kad('Kuiz Saya', jadual(['Tarikh', 'Buku', 'Sumber', 'Skor', 'Ulasan guru', ''], K.map(k => [fmtT(k.dicipta), esc(k.buku?.tajuk || '—'), k.sumber === 'ringkasan_murid' ? 'Ringkasan saya' : 'Ringkasan buku', k.status === 'Dijawab' ? `${k.skor}/${k.bil_soalan}` : badge('Belum dijawab', 'warn'), esc(k.semakan_guru || '—'),
        k.status === 'Dijawab' ? '' : btn('Jawab', `EkoAI.jawab('${k.id}')`, 'sm primary')]), 'Belum ada kuiz. Tekan "Kuiz Baharu".'), '', 'circle-help') +
      '<p class="small muted">Soalan dijana oleh QUIZ AI daripada ringkasan rasmi buku atau ringkasan yang anda tulis sendiri. Guru boleh menyemak kuiz dan keputusan. Skor kuiz ialah sokongan pembelajaran, bukan penilaian rasmi.</p>';
  },
  async borangKuiz() {
    const R = await sbq(Awan.sb.from('rekod_bacaan').select('buku_id,buku(tajuk)').eq('murid_id', Auth.user.murid.id).not('buku_id', 'is', null).order('tarikh', { ascending: false }).limit(30));
    const buku = [...new Map(R.map(r => [r.buku_id, r.buku?.tajuk])).entries()];
    UI.modal({ tajuk: 'Kuiz Baharu', isi: `<div class="form"><label>Buku yang saya baca<select name="buku_id"><option value="">— Buku lain —</option>${UI.pilihan(buku)}</select></label>
      <label>Ringkasan saya (pilihan jika memilih buku; wajib untuk buku lain)<textarea name="ringkasan" maxlength="1500" rows="5" placeholder="Ceritakan secara ringkas apa yang berlaku dalam buku itu…"></textarea></label>
      <label>Tajuk buku lain<input name="tajuk" maxlength="120"></label>
      <p class="small muted">Jika anda menulis ringkasan sendiri, soalan akan dibina daripada ringkasan anda.</p></div>`,
      butang: [{ label: `${ic('sparkles')} Jana Kuiz`, kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el);
        const b = el.closest('.modal').querySelector('[data-b="0"]'); b.disabled = true; b.textContent = 'QUIZ AI sedang menyediakan soalan…';
        try { const j = await this.ai({ tindakan: 'jana_kuiz', buku_id: d.buku_id || null, ringkasan: d.ringkasan, tajuk: d.tajuk }); c(); this.jawab(j.kuiz.id, j.kuiz); }
        finally { b.disabled = false; b.innerHTML = `${ic('sparkles')} Jana Kuiz`; }
      } }] });
  },
  async jawab(id, kz) {
    kz = kz || (await sbq(Awan.sb.from('kuiz').select('id,soalan,bil_soalan').eq('id', id)))[0];
    UI.modal({ tajuk: 'Kuiz Kefahaman', lebar: 'wide', isi: `<div class="form eko-kuiz">${kz.soalan.map((q, i) => `<fieldset class="radios"><legend><b>${i + 1}.</b> ${esc(q.s)}</legend>${q.pilihan.map((p, j) => `<label class="chk"><input type="radio" name="q${i}" value="${j}"> ${esc(p)}</label>`).join('')}</fieldset>`).join('')}</div>`,
      butang: [{ label: 'Hantar Jawapan', kelas: 'primary', onClick: async (c, el) => {
        const J = kz.soalan.map((_, i) => { const x = el.querySelector(`[name=q${i}]:checked`); return x ? +x.value : null; });
        if (J.includes(null)) throw new Error('Sila jawab semua soalan.');
        const r = await this.ai({ tindakan: 'jawab_kuiz', kuiz_id: kz.id, jawapan: J });
        c();
        UI.modal({ tajuk: `Keputusan: ${r.skor}/${r.bil_soalan}`, lebar: 'wide', isi: `<p class="eko-galakan-teks">${esc(r.maklum_balas)}</p>${kz.soalan.map((q, i) => `<div class="eko-kuiz-h ${J[i] === r.betul[i] ? 'ok' : 'x'}"><b>${i + 1}. ${esc(q.s)}</b><p>${J[i] === r.betul[i] ? '✅' : '❌'} Jawapan anda: ${esc(q.pilihan[J[i]])}${J[i] === r.betul[i] ? '' : `<br>Jawapan betul: <b>${esc(q.pilihan[r.betul[i]])}</b>`}</p>${r.penjelasan?.[i] ? `<small>${esc(r.penjelasan[i])}</small>` : ''}</div>`).join('')}` });
        if (location.hash.includes('kuiz')) Eko.route();
      } }] });
  },

  /* ---------- Guru: Laluan Intervensi ---------- */
  async halamanIntervensi() {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    const K = await Eko.kelasGuru();
    const M = K.length ? await sbq(Awan.sb.from('murid').select('id,no_murid,nama_paparan,kelas_id').in('kelas_id', K.map(k => k.id)).eq('aktif', true).order('no_murid')) : [];
    const pilih = q.get('murid') || '';
    const senarai = `<div class="form"><label>Pilih murid<select onchange="location.hash='#/intervensi?murid='+this.value"><option value="">— Pilih murid —</option>${UI.pilihan(M.map(m => [m.id, `${m.no_murid}. ${m.nama_paparan}`]), pilih)}</select></label></div>`;
    let h = kepala('Laluan Intervensi Bacaan', '10 langkah sokongan bacaan peribadi — guru membuat setiap keputusan') + kad('Murid', senarai, '', 'users');
    if (!pilih) return h + '<p class="small muted">Pilih murid untuk melihat laluan intervensi. Elakkan label negatif; fokus pada sokongan dan kemajuan.</p>';
    return h + await this.laluan(M.find(m => m.id === pilih));
  },
  async laluan(m) {
    if (!m) return '<p class="err">Murid tidak ditemui.</p>';
    const sb = Awan.sb;
    const [SR, MT, KZ, IV, NT, PJ] = await Promise.all([
      sbq(sb.from('saringan_bacaan').select('*').eq('murid_id', m.id).order('tarikh')),
      sbq(sb.from('matlamat_bacaan').select('*').eq('murid_id', m.id).order('dicipta', { ascending: false }).limit(5)),
      sbq(sb.from('kuiz').select('id,dicipta,skor,bil_soalan,status,sumber,semakan_guru').eq('murid_id', m.id).order('dicipta', { ascending: false }).limit(10)),
      sbq(sb.from('intervensi_bacaan').select('*').eq('murid_id', m.id).order('dicipta', { ascending: false })),
      sbq(sb.from('notis').select('*').eq('murid_id', m.id).order('dicipta', { ascending: false }).limit(10)),
      sbq(sb.from('penjaga_murid').select('status').eq('murid_id', m.id).eq('status', 'Disahkan')),
    ]);
    const R = await Eko.bacaan([m.id], hariLalu(29));
    const s = Eko.ringkas(R.filter(r => r.tarikh >= hariLalu(13)));
    const awal = SR.find(x => x.jenis === 'awal'), semula = [...SR].reverse().find(x => x.jenis === 'semula');
    const kzJ = KZ.filter(k => k.status === 'Dijawab');
    const kef = kzJ.length ? Math.round(kzJ.reduce((a, k) => a + k.skor / k.bil_soalan * 100, 0) / kzJ.length) : null;
    const selesai = [!!awal, false, false, MT.some(x => x.status === 'Aktif'), R.length > 0, kzJ.length > 0, IV.some(x => x.status !== 'Dicadangkan' && x.status !== 'Dibatalkan'), NT.some(n => n.untuk === 'IBUBAPA'), !!semula, false];
    const sr = x => x ? `Minat ${x.minat_membaca ?? '—'}/5 · Keyakinan ${x.keyakinan ?? '—'}/5 · ${x.kekerapan_seminggu ?? '—'} kali/minggu · ${fmtT(x.tarikh)}` : '—';
    const isi = [
      `${sr(awal)} ${btn(awal ? 'Kemas kini' : 'Rekod saringan awal', `EkoAI.borangSaringan('${m.id}','awal')`, 'sm')}`,
      `<div id="iv-analisis"><p class="small muted">Tekan butang untuk menganalisis data murid. Keperluan dikenal pasti dengan peraturan yang telus; cadangan tindakan oleh TEACHER AI.</p>${btn('Analisis keperluan', `EkoAI.analisis('${m.id}')`, 'sm primary', 'sparkles')}</div>`,
      `<div id="iv-cadang">${btn('Jana cadangan buku', `EkoAI.cadangBuku('iv-cadang','${m.id}')`, 'sm', 'sparkles')}</div>`,
      `${MT.length ? MT.map(g => `${g.sasaran} ${g.jenis} sebelum ${fmtT(g.tamat)} ${badge(g.status)} <small class="muted">(${g.ditetapkan_oleh === 'murid' ? 'dipilih murid' : 'guru'})</small>`).join('<br>') : 'Tiada matlamat.'} ${btn('Cadangkan matlamat', `EkoAI.borangMatlamatGuru('${m.id}')`, 'sm')}`,
      `14 hari: <b>${s.sesi}</b> sesi · <b>${s.minit}</b> minit · ${s.hari} hari membaca · bacaan terakhir ${s.terakhir ? fmtT(s.terakhir) : '—'}`,
      `${kzJ.length ? `Purata ${kef}% daripada ${kzJ.length} kuiz. ` : 'Belum ada kuiz dijawab. '}${KZ.map(k => `<a href="javascript:EkoAI.lihatKuiz('${k.id}')">${fmtT(k.dicipta)}${k.status === 'Dijawab' ? ` (${k.skor}/${k.bil_soalan})` : ' (belum)'}</a>`).join(' · ')}`,
      `${IV.length ? jadual(['Keperluan', 'Tindakan', 'Status', ''], IV.map(v => [esc(v.keperluan), esc(v.tindakan) + `<br><small class="muted">${esc(v.sumber)}</small>`, badge(v.status), `<select onchange="EkoAI.statusIv('${v.id}',this.value)" aria-label="Status">${UI.pilihan(['Dicadangkan', 'Diluluskan', 'Dilaksanakan', 'Selesai', 'Dibatalkan'], v.status)}</select>`])) : '<p class="small muted">Belum ada intervensi. Gunakan Langkah 2 untuk cadangan, atau tambah sendiri.</p>'} ${btn('Tambah intervensi', `EkoAI.borangIv('${m.id}')`, 'sm')}`,
      `${PJ.length ? `${NT.filter(n => n.untuk === 'IBUBAPA').length} notis dihantar. ` : '<span class="muted">Tiada ibu bapa disahkan untuk murid ini.</span> '}${PJ.length ? btn('Tulis notis kepada ibu bapa', `EkoAI.borangNotis('${m.id}')`, 'sm') : ''}`,
      `${sr(semula)} ${awal && semula ? `<br><b>Perubahan:</b> minat ${(semula.minat_membaca ?? 0) - (awal.minat_membaca ?? 0) >= 0 ? '+' : ''}${(semula.minat_membaca ?? 0) - (awal.minat_membaca ?? 0)}, keyakinan ${(semula.keyakinan ?? 0) - (awal.keyakinan ?? 0) >= 0 ? '+' : ''}${(semula.keyakinan ?? 0) - (awal.keyakinan ?? 0)}, kekerapan ${(semula.kekerapan_seminggu ?? 0) - (awal.kekerapan_seminggu ?? 0) >= 0 ? '+' : ''}${(semula.kekerapan_seminggu ?? 0) - (awal.kekerapan_seminggu ?? 0)}/minggu <small class="muted">(perbandingan deskriptif; bukan bukti sebab-akibat)</small>` : ''} ${awal ? btn('Rekod saringan semula', `EkoAI.borangSaringan('${m.id}','semula')`, 'sm') : '<small class="muted">Lakukan saringan awal dahulu.</small>'}`,
      `<div id="iv-laras">${btn('Jana semula cadangan (data terkini)', `EkoAI.cadangBuku('iv-laras','${m.id}')`, 'sm', 'refresh-cw')}</div>`,
    ];
    return kad(`Laluan Intervensi — ${m.nama_paparan}`, `<ol class="eko-langkah">${LANGKAH_INTERVENSI.map(([t, k], i) => `<li class="${selesai[i] ? 'ok' : ''}"><div class="eko-langkah-h"><span>${i + 1}</span><div><b>${esc(t)}</b><small>${esc(k)}</small></div></div><div class="eko-langkah-b">${isi[i]}</div></li>`).join('')}</ol>`, '', 'route');
  },
  borangSaringan(muridId, jenis) {
    UI.modal({ tajuk: jenis === 'awal' ? 'Saringan Awal Bacaan' : 'Saringan Semula Bacaan', isi: `<div class="form"><p class="note">Gunakan soalan yang sama untuk saringan awal dan semula supaya perbandingan adil.</p>
      <label>Minat membaca<select name="minat_membaca">${UI.pilihan([1, 2, 3, 4, 5].map(i => [String(i), SKALA5[i]]), '3')}</select></label>
      <label>Keyakinan membaca<select name="keyakinan">${UI.pilihan([1, 2, 3, 4, 5].map(i => [String(i), SKALA5[i]]), '3')}</select></label>
      <label>Kekerapan membaca seminggu (anggaran)<input type="number" name="kekerapan_seminggu" min="0" max="14" value="2"></label>
      <label>Genre diminati<select name="minat" multiple size="4">${UI.pilihan(GENRE)}</select></label>
      <label>Catatan guru<textarea name="catatan" maxlength="1000"></textarea></label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el), minat = [...el.querySelector('[name=minat]').selectedOptions].map(o => o.value);
        await sbq(Awan.sb.from('saringan_bacaan').insert({ sekolah_id: Auth.user.sekolah_id || Auth.sekolahId(), murid_id: muridId, jenis, minat, minat_membaca: +d.minat_membaca, keyakinan: +d.keyakinan, kekerapan_seminggu: +d.kekerapan_seminggu, catatan: d.catatan || null, dinilai_oleh: Auth.user.id }));
        if (minat.length) await sbq(Awan.sb.from('murid').update({ minat }).eq('id', muridId));
        c(); UI.toast('Saringan direkod.'); Eko.route();
      } }] });
  },
  async analisis(muridId) {
    const el = document.getElementById('iv-analisis');
    el.innerHTML = `<p class="muted">${ic('loader')} TEACHER AI sedang menganalisis…</p>`; UI.icons();
    try {
      const j = await this.ai({ tindakan: 'cadang_intervensi', murid_id: muridId });
      this._draf = j.mesej_ibubapa || '';
      el.innerHTML = `<b>Keperluan dikesan (peraturan):</b><ul class="bul">${j.keperluan.map(k => `<li>${esc(k)}</li>`).join('')}</ul>
        ${j.tindakan.length ? `<b>Cadangan tindakan:</b>${j.tindakan.map((t, i) => `<div class="eko-cadang-iv"><p><b>${esc(t.tindakan)}</b><br><small>${esc(t.sebab)}</small></p>${btn('Luluskan & rekod', `EkoAI.lulusIv('${muridId}', ${i})`, 'sm primary', 'check')}</div>`).join('')}` : ''}
        ${j.mesej_ibubapa ? `<p class="small"><b>Draf mesej ibu bapa</b> (boleh disunting di Langkah 8): ${esc(j.mesej_ibubapa)}</p>` : ''}
        ${this.labelAI('TEACHER AI', j.model, j.id)}`;
      this._iv = { murid: muridId, j }; UI.icons();
    } catch (e) { el.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  },
  async lulusIv(muridId, i) {
    const { j } = this._iv || {};
    const t = j && j.tindakan[i];
    if (!t) return;
    await sbq(Awan.sb.from('intervensi_bacaan').insert({ sekolah_id: Auth.user.sekolah_id || Auth.sekolahId(), murid_id: muridId, keperluan: j.keperluan.join('; ').slice(0, 500), tindakan: t.tindakan, sumber: 'Cadangan TEACHER AI — diluluskan guru', status: 'Diluluskan', dicadang_oleh: 'TEACHER AI', diluluskan_oleh: Auth.user.id, diluluskan_pada: new Date().toISOString(), tarikh_semakan: hariLalu(-14) }));
    if (j.id) await Awan.sb.from('cadangan_ai').update({ status: 'Diterima' }).eq('id', j.id);
    UI.toast('Intervensi diluluskan dan direkod (semakan dalam 14 hari).'); Eko.route();
  },
  borangIv(muridId) {
    UI.modal({ tajuk: 'Tambah Intervensi', isi: `<div class="form"><label>Keperluan<input name="keperluan" maxlength="500"></label><label>Tindakan sokongan<textarea name="tindakan" maxlength="1000"></textarea></label><label>Tarikh semakan<input type="date" name="tarikh_semakan" value="${hariLalu(-14)}"></label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el); if (!d.keperluan || !d.tindakan) throw new Error('Isi keperluan dan tindakan.');
        await sbq(Awan.sb.from('intervensi_bacaan').insert({ sekolah_id: Auth.user.sekolah_id || Auth.sekolahId(), murid_id: muridId, keperluan: d.keperluan, tindakan: d.tindakan, sumber: 'Guru', status: 'Diluluskan', dicadang_oleh: Auth.user.id, diluluskan_oleh: Auth.user.id, diluluskan_pada: new Date().toISOString(), tarikh_semakan: d.tarikh_semakan || null }));
        c(); UI.toast('Intervensi direkod.'); Eko.route();
      } }] });
  },
  async statusIv(id, status) { await sbq(Awan.sb.from('intervensi_bacaan').update({ status }).eq('id', id)); UI.toast('Status dikemas kini.'); },
  borangMatlamatGuru(muridId) {
    UI.modal({ tajuk: 'Cadangkan Matlamat', isi: `<div class="form"><p class="note">Bincang dengan murid — matlamat yang dipilih bersama lebih bermakna.</p><div class="f2"><label>Sasaran<input type="number" name="sasaran" min="1" max="1000" value="3"></label><label>Jenis<select name="jenis">${UI.pilihan([['buku', 'buku'], ['minit', 'minit'], ['hari', 'hari membaca']])}</select></label></div><label>Sebelum<input type="date" name="tamat" value="${hariLalu(-14)}"></label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: async (c, el) => { const d = UI.data(el); await sbq(Awan.sb.from('matlamat_bacaan').insert({ sekolah_id: Auth.user.sekolah_id || Auth.sekolahId(), murid_id: muridId, jenis: d.jenis, sasaran: +d.sasaran, tamat: d.tamat, ditetapkan_oleh: 'guru' })); c(); UI.toast('Matlamat ditetapkan.'); Eko.route(); } }] });
  },
  borangNotis(muridId) {
    UI.modal({ tajuk: 'Notis kepada Ibu Bapa', isi: `<div class="form"><p class="note">${ic('shield')} Semak mesej sebelum menghantar. Elakkan maklumat sensitif atau label negatif. Notis dipaparkan dalam akaun ibu bapa yang disahkan sahaja.</p>
      <label>Tajuk<input name="tajuk" maxlength="150" value="Sokongan membaca di rumah"></label><label>Mesej<textarea name="mesej" maxlength="2000" rows="6">${esc(this._draf || '')}</textarea></label></div>`,
      butang: [{ label: 'Hantar Notis', kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el); if (!d.mesej.trim()) throw new Error('Mesej kosong.');
        await sbq(Awan.sb.from('notis').insert({ sekolah_id: Auth.user.sekolah_id || Auth.sekolahId(), murid_id: muridId, untuk: 'IBUBAPA', tajuk: d.tajuk, mesej: d.mesej.trim(), dihantar_oleh: Auth.user.id }));
        c(); UI.toast('Notis dihantar kepada ibu bapa.'); Eko.route();
      } }] });
  },
  async lihatKuiz(id) {
    const [k] = await sbq(Awan.sb.from('kuiz').select('*').eq('id', id));
    const [kk] = await sbq(Awan.sb.from('kunci_kuiz').select('*').eq('kuiz_id', id));
    UI.modal({ tajuk: `Kuiz ${fmtT(k.dicipta)} — ${k.status === 'Dijawab' ? `${k.skor}/${k.bil_soalan}` : 'belum dijawab'}`, lebar: 'wide', isi: `${k.teks_sumber ? `<p class="small"><b>Ringkasan murid:</b> ${esc(k.teks_sumber)}</p>` : ''}${k.soalan.map((q, i) => `<div class="eko-kuiz-h ${k.jawapan_murid ? (k.jawapan_murid[i] === kk?.jawapan[i] ? 'ok' : 'x') : ''}"><b>${i + 1}. ${esc(q.s)}</b><p>${q.pilihan.map((p, j) => `${j === kk?.jawapan[i] ? '✔' : '•'} ${esc(p)}${k.jawapan_murid && k.jawapan_murid[i] === j ? ' ← murid' : ''}`).join('<br>')}</p></div>`).join('')}
      <div class="form"><label>Semakan guru (dipaparkan kepada murid)<textarea id="kz-semak" maxlength="1000">${esc(k.semakan_guru || '')}</textarea></label></div><p class="small muted">Dijana oleh QUIZ AI (${esc(k.model || '')}). Jika soalan salah, nyatakan dalam semakan dan laporkan melalui Semakan Output AI.</p>`,
      butang: [{ label: 'Simpan Semakan', kelas: 'primary', onClick: async (c, el) => { await sbq(Awan.sb.from('kuiz').update({ semakan_guru: el.querySelector('#kz-semak').value.trim() || null, disemak_oleh: Auth.user.id }).eq('id', id)); c(); UI.toast('Semakan disimpan.'); } }] });
  },

  /* ---------- Guru: Semakan Output AI ---------- */
  async halamanSemakan() {
    const A = await sbq(Awan.sb.from('cadangan_ai').select('id,dicipta,komponen,status,laporan,output,model,ringkasan_input,murid(nama_paparan)').order('dicipta', { ascending: false }).limit(100));
    const ringkas = a => a.komponen === 'RECOMMEND AI' ? (a.output.cadangan || []).map(c => c.tajuk).join(', ') : a.komponen === 'MOTIVATE AI' ? a.output.mesej : a.komponen === 'TEACHER AI' ? (a.output.ringkasan || (a.output.tindakan || []).map(t => t.tindakan).join(' / ')) : a.komponen === 'PARENT AI' ? a.output.ringkasan : `${a.output.bil_soalan || ''} soalan`;
    const dl = A.filter(a => a.status === 'Dilaporkan').length;
    return kepala('Semakan Output AI', 'Semak, terima, tolak atau betulkan output komponen AI bagi murid anda') +
      `<div class="stats s3">${Eko.kadStat(A.length, 'Output AI (100 terkini)', 'sparkles')}${Eko.kadStat(dl, 'Dilaporkan', 'flag', dl ? 'err' : 'ok')}${Eko.kadStat(A.filter(a => a.status === 'Diterima').length, 'Diterima', 'check', 'ok')}</div>` +
      kad('Log Output AI', jadual(['Masa', 'Komponen', 'Murid', 'Output', 'Model', 'Status', ''], A.map(a => [fmtMasaPendek(a.dicipta), badge(a.komponen, 'info'), esc(a.murid?.nama_paparan || (String(a.ringkasan_input || '').startsWith('kelas:') ? 'Seluruh kelas' : '—')), esc(String(ringkas(a) || '').slice(0, 140)) + (a.laporan ? `<br><small class="err">Laporan: ${esc(a.laporan)}</small>` : ''), esc(a.model || 'peraturan'), badge(a.status, a.status === 'Dilaporkan' ? 'err' : a.status === 'Diterima' ? 'ok' : 'neutral'),
        `<select onchange="EkoAI.statusAI('${a.id}',this.value)" aria-label="Status">${UI.pilihan(['Baharu', 'Diterima', 'Ditolak', 'Dilaporkan', 'Diperbetulkan'], a.status)}</select>`]), 'Belum ada output AI.'), '', 'shield-alert') +
      '<p class="small muted">Semua output AI dilog untuk ketelusan. Output AI ialah sokongan — bukan pengganti pertimbangan profesional guru.</p>';
  },
  async statusAI(id, status) { await sbq(Awan.sb.from('cadangan_ai').update({ status }).eq('id', id)); UI.toast('Status output AI dikemas kini.'); },

  /* ---------- Fasa 4: TEACHER AI — analitik kelas ---------- */
  async analitikKelas(kelasId, segar) {
    const el = document.getElementById('kelas-ai-' + kelasId);
    el.innerHTML = `<p class="muted">${ic('loader')} TEACHER AI sedang menganalisis corak bacaan kelas…</p>`; UI.icons();
    try {
      const [j, M] = await Promise.all([this.ai({ tindakan: 'ringkasan_kelas', kelas_id: kelasId, segar: !!segar }), sbq(Awan.sb.from('murid').select('id,nama_paparan').eq('kelas_id', kelasId))]);
      const nama = id => esc(M.find(m => m.id === id)?.nama_paparan || 'Murid');
      const st = j.statistik, beza = st.minit_14h - st.minit_14h_sebelum;
      el.innerHTML = `<h4>${ic('sparkles')} Analitik Kelas</h4>
        <div class="stats s3">${Eko.kadStat(`${st.membaca_14h}/${st.murid}`, 'Murid membaca (14 hari)', 'book-open')}${Eko.kadStat(`${st.minit_14h} (${beza >= 0 ? '+' : ''}${beza})`, 'Minit kelas vs 14 hari sebelum', 'trending-up', beza >= 0 ? 'ok' : 'navy')}${Eko.kadStat(st.purata_kefahaman == null ? '—' : st.purata_kefahaman + '%', 'Purata kefahaman kuiz', 'brain')}</div>
        ${st.genre_popular.length ? `<p class="small"><b>Genre popular (14 hari):</b> ${st.genre_popular.map(g => `${esc(g.genre)} (${g.sesi})`).join(', ')}</p>` : ''}
        <p class="small muted">Nombor di atas dikira terus daripada rekod dalam sistem (peraturan). Tafsiran di bawah oleh TEACHER AI.</p>
        <div class="eko-galakan"><p>${esc(j.ringkasan)}</p></div>
        <div class="grid g2">
          ${kad('Kekuatan Kelas', `<ul class="bul">${j.kekuatan.map(k => `<li>${esc(k)}</li>`).join('')}</ul>`, '', 'star')}
          ${kad('Aktiviti Kelas Dicadangkan', j.aktiviti_kelas.map(a => `<p><b>${esc(a.aktiviti)}</b><br><small>${esc(a.sebab)}</small></p>`).join('') || '<p class="empty">—</p>', '', 'users-round')}
        </div>
        ${kad('Murid yang Mungkin Memerlukan Sokongan', j.perhatian.length ? j.perhatian.map(p => `<div class="eko-cadang-iv"><p><b>${nama(p.murid_id)}</b> — ${esc(p.sebab)}<br><small>Cadangan: ${esc(p.cadangan)}</small></p>${btn('Buka laluan intervensi', `location.hash='#/intervensi?murid=${p.murid_id}'`, 'sm')}</div>`).join('') : '<p class="empty">Tiada murid dikenal pasti memerlukan sokongan khusus.</p>', '', 'hand-heart')}
        ${j.dikecualikan ? `<p class="small muted">${j.dikecualikan} murid dikecualikan daripada analisis AI kerana ibu bapa tidak memberi keizinan AI.</p>` : ''}
        <p class="small muted">${j.cache ? `Analisis hari ini (disimpan ${fmtMasaPendek(j.dicipta)}). ` : ''}${btn('Jana semula', `EkoAI.analitikKelas('${kelasId}', true)`, 'sm ghost', 'refresh-cw')}</p>
        ${this.labelAI('TEACHER AI', j.model, j.id)}`;
      UI.icons();
    } catch (e) { el.innerHTML = `<p class="err">${esc(e.message)}</p>${btn('Cuba lagi', `EkoAI.analitikKelas('${kelasId}')`, 'sm')}`; }
  },

  /* ---------- Fasa 4: PARENT AI ---------- */
  async muatParentAI(muridId, segar) {
    const el = document.getElementById('pa-' + muridId);
    if (!el) return;
    const asal = el.innerHTML;
    el.insertAdjacentHTML('afterbegin', `<p class="muted pa-muat">${ic('loader')} PARENT AI sedang menyediakan ringkasan mingguan…</p>`); UI.icons();
    try {
      const j = await this.ai({ tindakan: 'ringkasan_ibubapa', murid_id: muridId, segar: !!segar });
      const d = j.data;
      el.innerHTML = `<h4>${ic('sparkles')} Ringkasan Mingguan</h4>
        <p class="small muted">Minggu ini: ${d.minggu_ini.sesi} sesi, ${d.minggu_ini.minit} minit, ${d.minggu_ini.buku_selesai} buku selesai · Minggu lepas: ${d.minggu_lepas.sesi} sesi, ${d.minggu_lepas.minit} minit${d.purata_kefahaman_kuiz != null ? ` · Purata kuiz ${d.purata_kefahaman_kuiz}%` : ''} (data sebenar)</p>
        <div class="eko-galakan"><p>${esc(j.ringkasan)}</p>${j.pujian ? `<p class="small">${ic('heart')} <b>Puji anak anda:</b> ${esc(j.pujian)}</p>` : ''}</div>
        <h4>Aktiviti di rumah (10–15 minit)</h4><ul class="bul">${j.aktiviti_rumah.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
        ${j.soalan_perbualan.length ? `<h4>Soalan untuk berbual tentang buku</h4><ul class="bul">${j.soalan_perbualan.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
        ${this.labelAI('PARENT AI', j.model, j.id)}`;
      UI.icons();
    } catch (e) { el.innerHTML = asal; el.insertAdjacentHTML('beforeend', `<p class="small muted">(Ringkasan PARENT AI tidak tersedia: ${esc(e.message)})</p>`); }
  },
  borangMesejGuru(muridId) {
    UI.modal({ tajuk: 'Mesej kepada Guru Kelas', isi: `<div class="form"><p class="note">Mesej dihantar kepada guru kelas anak anda melalui sistem. Elakkan maklumat sensitif (cth. maklumat perubatan terperinci).</p><label>Mesej<textarea name="mesej" maxlength="1000" rows="5"></textarea></label></div>`,
      butang: [{ label: 'Hantar', kelas: 'primary', onClick: async (c, el) => { await this.ai({ tindakan: 'mesej_guru', murid_id: muridId, mesej: UI.data(el).mesej }); c(); UI.toast('Mesej dihantar kepada guru.'); } }] });
  },

  /* ---------- Fasa 4: Guru — Mesej Ibu Bapa ---------- */
  async halamanMesej() {
    const K = await Eko.kelasGuru();
    const M = K.length ? await sbq(Awan.sb.from('murid').select('id,no_murid,nama_paparan,kelas(nama)').in('kelas_id', K.map(k => k.id)).eq('aktif', true).order('no_murid')) : [];
    const N = M.length ? await sbq(Awan.sb.from('notis').select('*').in('murid_id', M.map(m => m.id)).in('untuk', ['GURU', 'IBUBAPA']).order('dicipta', { ascending: false }).limit(200)) : [];
    const baru = N.filter(n => n.untuk === 'GURU' && !n.dibaca).map(n => n.id);
    if (baru.length) Awan.sb.from('notis').update({ dibaca: true }).in('id', baru).then(() => {});
    const nm = id => M.find(m => m.id === id);
    return kepala('Mesej Ibu Bapa', 'Komunikasi dua hala guru–ibu bapa tentang bacaan murid') +
      `<div class="stats s3">${Eko.kadStat(N.filter(n => n.untuk === 'GURU').length, 'Mesej diterima', 'inbox')}${Eko.kadStat(baru.length, 'Belum dibaca', 'mail', baru.length ? 'warn' : 'ok')}${Eko.kadStat(N.filter(n => n.untuk === 'IBUBAPA').length, 'Notis dihantar', 'send')}</div>` +
      kad('Perbualan', N.length ? N.map(n => { const m = nm(n.murid_id); return `<div class="eko-notis ${n.untuk === 'GURU' && baru.includes(n.id) ? 'baru' : ''} ${n.untuk === 'GURU' ? 'masuk' : 'keluar'}"><small class="muted">${n.untuk === 'GURU' ? '⬅ Daripada ibu bapa' : '➡ Kepada ibu bapa'} · ${esc(m?.nama_paparan || '')} (${esc(m?.kelas?.nama || '')}) · ${fmtMasaPendek(n.dicipta)}</small><br><b>${esc(n.tajuk)}</b><p>${esc(n.mesej)}</p>${n.untuk === 'GURU' ? btn('Balas', `EkoAI._draf='';EkoAI.borangNotis('${n.murid_id}')`, 'sm', 'reply') : ''}</div>`; }).join('') : '<p class="empty">Belum ada mesej.</p>', '', 'mail') +
      '<p class="small muted">Ibu bapa hanya boleh menghantar mesej selepas hubungan mereka dengan murid disahkan oleh guru. Had 10 mesej sehari bagi setiap ibu bapa.</p>';
  },

  /* ---------- Notis (murid & ibu bapa) ---------- */
  async notisHTML(muridIds, untuk) {
    if (!muridIds.length) return '';
    const N = await sbq(Awan.sb.from('notis').select('id,tajuk,mesej,dicipta,dibaca,murid_id').in('murid_id', muridIds).eq('untuk', untuk).order('dicipta', { ascending: false }).limit(10));
    if (!N.length) return '';
    const baru = N.filter(n => !n.dibaca).map(n => n.id);
    if (baru.length) Awan.sb.from('notis').update({ dibaca: true }).in('id', baru).then(() => {});
    return kad('Mesej daripada Guru', N.map(n => `<div class="eko-notis ${n.dibaca ? '' : 'baru'}"><b>${esc(n.tajuk)}</b> <small class="muted">${fmtT(n.dicipta)}</small><p>${esc(n.mesej)}</p></div>`).join(''), '', 'mail');
  },
};

/* ---------- Sambungan halaman ekosistem ---------- */
(() => {
  const H = Eko.halaman;
  const lamanAsal = H['MURID:laman'];
  H['MURID:laman'] = async function () { const h = await lamanAsal.call(this); this._selepas = () => EkoAI.muatMotivasi(); return h + await EkoAI.notisHTML([Auth.user.murid.id], 'MURID'); };
  const katalogAsal = H['MURID:katalog'];
  H['MURID:katalog'] = async function () {
    const h = await katalogAsal.call(this);
    const i = h.indexOf('<section class="card">');
    return h.slice(0, i) + `${kad('Cadangan Untuk Saya', `<div id="eko-rec"><p class="small muted">RECOMMEND AI memilih 3 buku mengikut minat, umur dan tahap bacaan anda.</p>${btn('Cadangkan buku untuk saya', "EkoAI.cadangBuku('eko-rec')", 'primary', 'sparkles')}</div>`, '', 'sparkles')}` + h.slice(i);
  };
  H['MURID:kuiz'] = () => EkoAI.halamanKuiz();
  H['GURU:intervensi'] = () => EkoAI.halamanIntervensi();
  H['GURU:semakan-ai'] = () => EkoAI.halamanSemakan();
  H['GURU:mesej'] = () => EkoAI.halamanMesej();
  const anakAsal = H['IBUBAPA:anak'];
  H['IBUBAPA:anak'] = async function () {
    const h = await anakAsal.call(this);
    const P = await sbq(Awan.sb.from('penjaga_murid').select('murid_id').eq('status', 'Disahkan'));
    this._selepas = () => document.querySelectorAll('.eko-pa').forEach(el => EkoAI.muatParentAI(el.dataset.murid));
    return h + await EkoAI.notisHTML(P.map(p => p.murid_id), 'IBUBAPA');
  };
})();

/* ==================== Fasa 5: Papan Pemuka Ekosistem (PGB/GPM) ==================== */
const KOMPONEN_AI = [
  ['PANTAU AI', 'Peraturan berjadual + notifikasi', 'Pemantauan tugasan & peringatan (sedia ada)', 'agen'],
  ['URUS AI', 'Peraturan + LLM (draf)', 'Semakan laporan & draf pentadbiran (sedia ada)', 'agen'],
  ['STRATEGI AI', 'LLM (cadangan; PGB meluluskan)', 'Cadangan strategi & intervensi pengurusan (sedia ada)', 'agen'],
  ['RECOMMEND AI', 'Penapis peraturan + LLM', 'Cadangan buku murid', 'eko'],
  ['MOTIVATE AI', 'LLM (cache harian)', 'Galakan & cadangan matlamat murid', 'eko'],
  ['QUIZ AI', 'LLM; diskor di pelayan', 'Kuiz kefahaman', 'eko'],
  ['TRACK AI', 'Peraturan automatik (tanpa LLM)', 'Status matlamat, notis & amaran trend', 'eko'],
  ['TEACHER AI', 'Peraturan + LLM', 'Analitik kelas & cadangan intervensi guru', 'eko'],
  ['PARENT AI', 'Data sebenar + LLM', 'Ringkasan mingguan ibu bapa', 'eko'],
  ['RESEARCH AI', 'Agregat + LLM (deskriptif)', 'Analisis penyelidikan sekolah', 'eko'],
];
const LABEL_AMARAN = { senyap: ['Tiada bacaan', 'warn'], menurun: ['Menurun', 'warn'], kefahaman: ['Kefahaman', 'info'], meningkat: ['Meningkat', 'ok'] };

Pages['ekosistem-pemuka'] = {
  render() {
    if (!Awan.aktif) return kepala('Papan Pemuka Ekosistem', '') + '<div class="card"><p class="note">Hanya tersedia dalam <b>Mod Dalam Talian</b>.</p></div>';
    if (!['PGB', 'GPM'].includes(Auth.user.peranan)) return kepala('Papan Pemuka Ekosistem', '') + '<div class="card"><p class="note">Papan pemuka ini untuk Pengetua/Guru Besar dan GPM sahaja. Pentadbir sistem tidak melihat data bacaan murid (prinsip data minimum).</p></div>';
    return kepala('Papan Pemuka Ekosistem', 'Gambaran sekolah: bacaan, sokongan, komponen AI dan penggunaan AI', btn('Jalankan TRACK AI', 'EkoPemuka.jejak()', 'primary', 'radar')) + '<div id="eko-pemuka"><p class="muted">Memuatkan…</p></div>';
  },
  async after() {
    const el = document.getElementById('eko-pemuka');
    if (el) try { el.innerHTML = await EkoPemuka.html(); UI.icons(); } catch (e) { console.error(e); el.innerHTML = `<div class="card"><p class="err">${esc(e.message)}</p></div>`; }
  },
};

const EkoPemuka = {
  tetapan() { const t = Config.get().ai_eko || {}; return { aktif: t.aktif !== false, had_pengguna: +t.had_pengguna || 30, had_sekolah: +t.had_sekolah || 1000 }; },
  async html() {
    const sb = Awan.sb, d30 = new Date(Date.now() - 30 * 864e5).toISOString(), hariIni = hariLalu(0);
    const [K, M, P, KZ, IV, A] = await Promise.all([
      sbq(sb.from('kelas').select('id,nama').order('nama')),
      sbq(sb.from('murid').select('id,nama_paparan,kelas_id,demo').eq('aktif', true)),
      sbq(sb.from('penjaga_murid').select('murid_id').eq('status', 'Disahkan')),
      sbq(sb.from('kuiz').select('murid_id,skor,bil_soalan,dijawab_pada').eq('status', 'Dijawab')),
      sbq(sb.from('intervensi_bacaan').select('murid_id,status')),
      sbq(sb.from('cadangan_ai').select('id,komponen,status,model,dicipta,murid_id,output,laporan').gte('dicipta', d30).order('dicipta', { ascending: false }).limit(2000)),
    ]);
    const R = await Eko.bacaan(M.map(m => m.id));
    const s = Eko.ringkas(R);
    const membaca = new Set(R.map(r => r.murid_id));
    const kef = L => L.length ? Math.round(L.reduce((a, k) => a + k.skor / k.bil_soalan * 100, 0) / L.length) + '%' : '—';
    const ivAktif = IV.filter(v => ['Diluluskan', 'Dilaksanakan'].includes(v.status));
    const nm = id => esc(M.find(m => m.id === id)?.nama_paparan || '—');
    const semuaDemo = M.length && M.every(m => m.demo);
    // 1. Ringkasan sekolah
    let h = (semuaDemo ? `<div class="card"><p class="note">${ic('info')} Semua murid dalam ekosistem ialah <b>data rekaan (prototaip)</b>. Angka di bawah untuk demonstrasi sahaja — bukan dapatan sebenar.</p></div>` : '') +
      `<div class="stats">${Eko.kadStat(M.length, 'Murid aktif', 'users')}${Eko.kadStat(`${membaca.size}/${M.length}`, 'Murid membaca (14 hari)', 'book-open')}${Eko.kadStat(s.minit, 'Minit membaca (14 hari)', 'timer')}${Eko.kadStat(kef(KZ), 'Purata kefahaman kuiz', 'brain')}</div>
       <div class="stats">${Eko.kadStat(K.length, 'Kelas', 'school', 'navy')}${Eko.kadStat(new Set(P.map(p => p.murid_id)).size, 'Murid dengan ibu bapa disahkan', 'heart', 'navy')}${Eko.kadStat(ivAktif.length, 'Intervensi aktif', 'route', 'navy')}${Eko.kadStat(KZ.length, 'Kuiz dijawab (semua)', 'circle-help', 'navy')}</div>`;
    // 2. Mengikut kelas
    h += kad('Mengikut Kelas (14 hari)', jadual(['Kelas', 'Murid', 'Membaca', 'Minit', 'Kefahaman kuiz', 'Intervensi aktif', 'Ibu bapa disahkan'], K.map(k => {
      const ids = new Set(M.filter(m => m.kelas_id === k.id).map(m => m.id)), Rk = R.filter(r => ids.has(r.murid_id));
      return [esc(k.nama), ids.size, `${new Set(Rk.map(r => r.murid_id)).size}/${ids.size}`, Rk.reduce((a, r) => a + (r.minit || 0), 0), kef(KZ.filter(x => ids.has(x.murid_id))), ivAktif.filter(v => ids.has(v.murid_id)).length, new Set(P.filter(p => ids.has(p.murid_id)).map(p => p.murid_id)).size];
    }), 'Belum ada kelas.'), '', 'school');
    // 3. TRACK AI
    const T = A.filter(a => a.komponen === 'TRACK AI' && a.dicipta >= new Date(Date.now() - 7 * 864e5).toISOString());
    const logT = DB.q('aktiviti_agen', x => x.agen === 'TRACK AI').sort((a, z) => z.masa > a.masa ? 1 : -1)[0];
    h += kad('TRACK AI — Amaran & Maklumat (7 hari)', `<p class="small muted">${ic('info')} TRACK AI ialah pemantauan <b>berasaskan peraturan</b> (tanpa LLM). Ia berjalan setiap pagi bersama PANTAU AI, mengemas kini status matlamat, menghantar notis galakan kepada murid/ibu bapa dan memberi amaran kepada guru. ${logT ? `Larian terakhir: ${fmtMasaPendek(logT.masa)} — ${esc(logT.keputusan)}` : 'Belum pernah dijalankan.'}</p>` +
      jadual(['Tarikh', 'Murid', 'Jenis', 'Butiran'], T.map(a => [fmtMasaPendek(a.dicipta), nm(a.murid_id), badge(...(LABEL_AMARAN[a.output.jenis] || [a.output.jenis, 'neutral'])), esc(a.output.mesej)]), 'Tiada amaran dalam 7 hari.') +
      `<details class="small"><summary>Peraturan TRACK AI</summary><ul class="bul">${['Matlamat tercapai → status Tercapai + notis tahniah (murid & ibu bapa)', 'Matlamat tamat tempoh → status Tamat + galakan menetapkan matlamat baharu', 'Tiada bacaan 7–13 hari → amaran guru', 'Minit 7 hari ≤ 50% minggu sebelumnya (≥ 30 minit) → amaran guru', 'Dua kuiz terakhir < 50% → amaran guru', 'Minit meningkat ≥ 1.5× (≥ 60 minit) → maklumat positif', 'Amaran sama tidak diulang dalam 7 hari'].map(x => `<li>${x}</li>`).join('')}</ul></details>`, '', 'radar');
    // 4. Komponen AI & penggunaan
    const ag = DB.q('aktiviti_agen', x => x.masa >= d30);
    const guna = n => KOMPONEN_AI.find(k => k[0] === n)[3] === 'agen' ? ag.filter(x => x.agen === n).length : A.filter(a => a.komponen === n).length;
    h += kad('10 Komponen AI — Status & Penggunaan (30 hari)', jadual(['Komponen', 'Jenis sebenar', 'Fungsi', 'Penggunaan 30 hari', 'Dilaporkan'], KOMPONEN_AI.map(([n, j, f, src]) => [`<b>${esc(n)}</b>`, esc(j), esc(f), src === 'agen' ? `${guna(n)} tindakan` : `${guna(n)} output`, src === 'agen' ? '—' : (A.filter(a => a.komponen === n && a.status === 'Dilaporkan').length || '0')])) +
      '<p class="small muted">"Jenis sebenar" menerangkan cara setiap komponen berfungsi dengan jujur — bukan semua komponen ialah ejen AI autonomi. Keputusan pendidikan dan pengurusan dibuat oleh manusia.</p>', '', 'cpu');
    // 5. Kawalan penggunaan AI
    const t = this.tetapan();
    const llm = A.filter(a => a.komponen !== 'TRACK AI');
    const kini = llm.filter(a => new Date(a.dicipta).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }) === hariIni).length;
    const jatuh = A.filter(a => a.komponen === 'RECOMMEND AI' && !a.model).length;
    const lapor = A.filter(a => a.status === 'Dilaporkan');
    const model = [...new Set(llm.map(a => a.model).filter(Boolean))];
    h += kad('Pemantauan & Kawalan Penggunaan AI', `<div class="stats s3">${Eko.kadStat(`${kini} / ${t.had_sekolah}`, 'Permintaan AI hari ini / had sekolah', 'gauge', kini > t.had_sekolah * .8 ? 'warn' : 'ok')}${Eko.kadStat(llm.length, 'Output AI (30 hari)', 'sparkles')}${Eko.kadStat(lapor.length, 'Dilaporkan (30 hari)', 'flag', lapor.length ? 'warn' : 'ok')}</div>
      <p class="small">Model digunakan: ${model.map(esc).join(', ') || '—'} · Cadangan buku jatuh balik kepada peraturan (AI tidak tersedia): ${jatuh}</p>
      ${lapor.length ? `<h4>Output dilaporkan</h4>${jadual(['Tarikh', 'Komponen', 'Murid', 'Laporan', 'Status'], lapor.slice(0, 15).map(a => [fmtMasaPendek(a.dicipta), badge(a.komponen, 'info'), a.murid_id ? nm(a.murid_id) : 'Peringkat kelas/sekolah', esc(a.laporan || ''), `<select onchange="EkoAI.statusAI('${a.id}',this.value)" aria-label="Status">${UI.pilihan(['Baharu', 'Diterima', 'Ditolak', 'Dilaporkan', 'Diperbetulkan'], a.status)}</select>`]))}` : ''}
      <h4>Tetapan</h4><div class="form" id="f-ai-eko"><label class="chk"><input type="checkbox" name="aktif" ${t.aktif ? 'checked' : ''}> Aktifkan ciri AI ekosistem bacaan (RECOMMEND, MOTIVATE, QUIZ, TEACHER, PARENT, RESEARCH)</label>
        <div class="f2"><label>Had permintaan sehari bagi setiap pengguna<input type="number" name="had_pengguna" min="1" max="200" value="${t.had_pengguna}"></label><label>Had permintaan sehari bagi sekolah<input type="number" name="had_sekolah" min="10" max="20000" value="${t.had_sekolah}"></label></div>
        ${btn('Simpan Tetapan AI', 'EkoPemuka.simpan()', 'primary', 'save')}</div>
      <p class="small muted">Apabila dimatikan, TRACK AI (peraturan) dan semua data tetap berfungsi; hanya panggilan model bahasa dihentikan. Kunci API disimpan di pelayan sahaja.</p>`, '', 'gauge');
    // 6. RESEARCH AI
    h += kad('RESEARCH AI — Analisis Deskriptif Sekolah', `<div id="eko-research"><p class="small muted">Menganalisis data <b>agregat</b> (trend 8 minggu, saringan awal vs semula, kuiz, intervensi). Kumpulan kurang daripada 5 murid tidak dipaparkan. Analisis ini deskriptif — <b>tidak membuktikan sebab-akibat</b>. Eksport data penyelidikan tanpa nama akan disediakan dalam Fasa 6.</p>${btn('Jana Analisis RESEARCH AI', 'EkoPemuka.research()', 'primary', 'flask-conical')}</div>`, '', 'flask-conical');
    return h;
  },
  async simpan() {
    const d = UI.data(document.getElementById('f-ai-eko'));
    const aktif = document.querySelector('#f-ai-eko [name=aktif]').checked;
    Config.set({ ai_eko: { aktif, had_pengguna: Math.max(1, Math.min(200, +d.had_pengguna || 30)), had_sekolah: Math.max(10, Math.min(20000, +d.had_sekolah || 1000)) } });
    Audit.log('Tetapan AI ekosistem dikemas kini', `aktif=${aktif}, had_pengguna=${d.had_pengguna}, had_sekolah=${d.had_sekolah}`);
    UI.toast('Tetapan AI disimpan.');
  },
  async jejak() {
    try {
      UI.toast('TRACK AI sedang berjalan…');
      const j = await EkoAI.ai({ tindakan: 'jalan_jejak' });
      UI.toast(`TRACK AI: ${j.matlamat_tercapai} matlamat tercapai, ${j.matlamat_tamat} tamat tempoh, ${j.amaran} amaran baharu.`);
      if (Awan.segerak) await Awan.segerak().catch(() => {});
      App.route();
    } catch (e) { UI.toast(e.message, 'err'); }
  },
  async research() {
    const el = document.getElementById('eko-research');
    el.innerHTML = `<p class="muted">${ic('loader')} RESEARCH AI sedang menganalisis data agregat…</p>`; UI.icons();
    try {
      const j = await EkoAI.ai({ tindakan: 'analisis_penyelidikan' });
      const g = j.agregat, sp = g.saringan_berpasangan;
      el.innerHTML = (j.data_rekaan ? `<p class="note">${ic('alert-triangle')} <b>DATA REKAAN (prototaip).</b> Analisis ini menunjukkan cara modul berfungsi sahaja dan tidak boleh digunakan sebagai bukti.</p>` : '') +
        `<h4>Data agregat (dikira oleh sistem)</h4>${jadual(['Minggu', 'Tempoh', 'Sesi', 'Minit', 'Murid aktif'], g.trend_mingguan.map(w => [w.minggu, `${fmtT(w.dari)} – ${fmtT(w.hingga)}`, w.sesi, w.minit, w.murid_aktif]))}
        <p class="small">Saringan berpasangan (awal vs semula): n = ${sp.n}${sp.nota ? ` — ${esc(sp.nota)}` : ` · perubahan purata minat ${sp.purata_perubahan_minat}, keyakinan ${sp.purata_perubahan_keyakinan}, kekerapan ${sp.purata_perubahan_kekerapan}/minggu`} · Kuiz: n = ${g.kuiz.n}${g.kuiz.purata_peratus != null ? `, purata ${g.kuiz.purata_peratus}%` : ' (n < 5)'} · Keizinan penyelidikan: ${g.keizinan_penyelidikan.setuju} setuju, ${g.keizinan_penyelidikan.tidak} tidak, ${g.keizinan_penyelidikan.tiada_rekod} tiada rekod</p>
        <h4>Pemerhatian deskriptif (RESEARCH AI)</h4><ul class="bul">${j.dapatan.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        <h4>Batasan</h4><ul class="bul">${j.batasan.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        <h4>Cadangan reka bentuk kajian</h4><p>${esc(j.reka_bentuk_cadangan)}</p>
        ${j.soalan_kajian.length ? `<h4>Soalan kajian yang boleh diuji</h4><ul class="bul">${j.soalan_kajian.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${EkoAI.labelAI('RESEARCH AI', j.model, j.id)}`;
      UI.icons();
    } catch (e) { el.innerHTML = `<p class="err">${esc(e.message)}</p>${btn('Cuba lagi', 'EkoPemuka.research()', 'sm')}`; }
  },
};
