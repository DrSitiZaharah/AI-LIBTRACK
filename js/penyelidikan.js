'use strict';
/* AI-LIBTRACK 2.0 — Fasa 6: Modul Penyelidikan.
   PGB/GPM: kajian pra/pasca, keizinan, analisis statistik deskriptif & inferens asas, eksport tanpa nama (CSV/Excel) + log.
   Murid: soal selidik SMM-AL apabila fasa dibuka dan murid layak (keizinan ibu bapa + persetujuan murid). */

const REKA_BENTUK = { pra_pasca_satu_kumpulan: 'Pra–pasca satu kumpulan', kuasi_eksperimen: 'Kuasi-eksperimen (rawatan vs perbandingan)' };
const STATUS_KAJIAN = ['Draf', 'Pra dibuka', 'Intervensi', 'Pasca dibuka', 'Selesai'];
const TERANG_STATUS = {
  'Draf': 'Sediakan kajian, pilih kelas dan rekod keizinan.',
  'Pra dibuka': 'Murid yang layak menjawab soal selidik PRA (dalam akaun murid).',
  'Intervensi': 'Program bacaan berjalan. Soal selidik ditutup.',
  'Pasca dibuka': 'Murid yang layak menjawab soal selidik PASCA.',
  'Selesai': 'Kajian ditutup. Analisis & eksport.',
};

const Kajian = {
  async fn(body) {
    const { data: s } = await Awan.sb.auth.getSession();
    const c = window.AILIBTRACK_AWAN;
    const r = await fetch(`${c.url}/functions/v1/penyelidikan`, { method: 'POST', signal: AbortSignal.timeout(60000), headers: { 'Content-Type': 'application/json', apikey: c.kunci, Authorization: 'Bearer ' + s.session.access_token }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.ralat || `HTTP ${r.status}`);
    return j;
  },
  async senaraiHTML() {
    const K = await sbq(Awan.sb.from('kajian').select('id,tajuk,reka_bentuk,status,demo,tarikh_mula,tarikh_tamat,kajian_kelas(kumpulan,kelas(nama))').order('dicipta', { ascending: false }));
    return kad('Senarai Kajian', jadual(['Tajuk', 'Reka bentuk', 'Kelas', 'Tempoh', 'Status', ''], K.map(k => [esc(k.tajuk) + (k.demo ? ' <span class="tag-demo">Data rekaan</span>' : ''), esc(REKA_BENTUK[k.reka_bentuk]),
      esc(k.kajian_kelas.map(x => `${x.kelas?.nama} (${x.kumpulan})`).join(', ') || '—'), `${k.tarikh_mula ? fmtT(k.tarikh_mula) : '—'} – ${k.tarikh_tamat ? fmtT(k.tarikh_tamat) : '—'}`, badge(k.status), btn('Buka', `location.hash='#/penyelidikan?k=${k.id}'`, 'sm primary')]), 'Belum ada kajian.'), '', 'flask-conical') +
      kad('Panduan Etika', `<ul class="bul"><li>Dapatkan kelulusan etika (cth. EPRD KPM) sebelum penyelidikan formal; rekod rujukannya dalam kajian.</li><li>Hanya murid dengan <b>keizinan ibu bapa</b> (digital dalam akaun ibu bapa, atau borang bertulis yang direkod sekolah) <b>dan persetujuan murid</b> dimasukkan. Murid boleh menolak tanpa sebarang kesan.</li><li>Data eksport tanpa nama (kod peserta rawak) dan setiap eksport dilog.</li><li>Instrumen SMM-AL v1.0 ialah draf prototaip — validasi melalui kajian rintis sebelum digunakan.</li><li>Jangan dakwa program menyebabkan peningkatan tanpa reka bentuk kajian yang sesuai.</li></ul>`, '', 'shield-check');
  },
  async borangBaru() {
    const [K, I] = await Promise.all([sbq(Awan.sb.from('kelas').select('id,nama').order('nama')), sbq(Awan.sb.from('instrumen_kajian').select('id,nama,versi'))]);
    UI.modal({ tajuk: 'Kajian Baharu', lebar: 'wide', isi: `<div class="form">
      <label>Tajuk kajian<input name="tajuk" maxlength="200"></label><label>Objektif<textarea name="objektif" maxlength="2000"></textarea></label>
      <div class="f2"><label>Reka bentuk<select name="reka_bentuk">${UI.pilihan(Object.entries(REKA_BENTUK))}</select></label><label>Instrumen<select name="instrumen_id">${UI.pilihan(I.map(i => [i.id, `${i.nama} v${i.versi}`]))}</select></label></div>
      <div class="f2"><label>Tarikh mula<input type="date" name="tarikh_mula" value="${hariLalu(0)}"></label><label>Tarikh tamat<input type="date" name="tarikh_tamat" value="${hariLalu(-56)}"></label></div>
      <label>Rujukan kelulusan etika (jika ada)<input name="kelulusan_etika" maxlength="300" placeholder="cth. KPM.600-3/2/3 Jld. xx (xx)"></label>
      <fieldset><legend>Kelas & kumpulan</legend>${K.map(k => `<div class="row"><label class="chk"><input type="checkbox" name="k_${k.id}"> ${esc(k.nama)}</label><select name="g_${k.id}" aria-label="Kumpulan ${esc(k.nama)}">${UI.pilihan([['rawatan', 'Rawatan'], ['perbandingan', 'Perbandingan']])}</select></div>`).join('') || '<p class="empty">Tiada kelas.</p>'}</fieldset></div>`,
      butang: [{ label: 'Cipta Kajian', kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el), kelas = K.filter(k => el.querySelector(`[name=k_${k.id}]`).checked);
        if (!d.tajuk || !kelas.length) throw new Error('Isi tajuk dan pilih sekurang-kurangnya satu kelas.');
        if (d.reka_bentuk === 'kuasi_eksperimen' && new Set(kelas.map(k => d['g_' + k.id])).size < 2) throw new Error('Kuasi-eksperimen memerlukan kelas rawatan dan kelas perbandingan.');
        const [kj] = await sbq(Awan.sb.from('kajian').insert({ sekolah_id: Auth.sekolahId(), tajuk: d.tajuk, objektif: d.objektif || null, reka_bentuk: d.reka_bentuk, instrumen_id: d.instrumen_id, kelulusan_etika: d.kelulusan_etika || null, tarikh_mula: d.tarikh_mula || null, tarikh_tamat: d.tarikh_tamat || null, dicipta_oleh: Auth.user.id }).select('id'));
        await sbq(Awan.sb.from('kajian_kelas').insert(kelas.map(k => ({ kajian_id: kj.id, kelas_id: k.id, kumpulan: d.reka_bentuk === 'kuasi_eksperimen' ? d['g_' + k.id] : 'rawatan' }))));
        Audit.log('Kajian dicipta', d.tajuk);
        c(); UI.toast('Kajian dicipta.'); location.hash = '#/penyelidikan?k=' + kj.id;
      } }] });
  },
  async janaDemo() {
    try { const j = await this.fn({ tindakan: 'jana_demo' }); UI.toast(j.sedia_ada ? 'Kajian demo sudah wujud.' : 'Kajian demo (data rekaan) dijana.'); location.hash = '#/penyelidikan?k=' + j.kajian_id; }
    catch (e) { UI.toast(e.message, 'err'); }
  },

  async butiranHTML(id) {
    const [kj] = await sbq(Awan.sb.from('kajian').select('*, instrumen_kajian(nama,versi,item,skala,nota), kajian_kelas(kumpulan,kelas(nama))').eq('id', id));
    if (!kj) return '<p class="err">Kajian tidak ditemui.</p>';
    const [st, L] = await Promise.all([this.fn({ tindakan: 'status', kajian_id: id }), sbq(Awan.sb.from('log_eksport').select('*').eq('kajian_id', id).order('dicipta', { ascending: false }).limit(20))]);
    const P = st.peserta, i = STATUS_KAJIAN.indexOf(kj.status);
    const ya = (b, t = 'Ya') => b ? badge(t, 'ok') : '—';
    return `<p><a href="#/penyelidikan">${ic('arrow-left')} Senarai kajian</a></p>` +
      (kj.demo ? `<div class="card"><p class="note">${ic('info')} Kajian ini menggunakan <b>DATA REKAAN</b> untuk demonstrasi. Jangan laporkan sebagai dapatan.</p></div>` : '') +
      kad(esc(kj.tajuk), `<p>${esc(kj.objektif || '')}</p><p class="small">Reka bentuk: <b>${esc(REKA_BENTUK[kj.reka_bentuk])}</b> · Instrumen: ${esc(kj.instrumen_kajian.nama)} v${esc(kj.instrumen_kajian.versi)} · Kelas: ${esc(kj.kajian_kelas.map(x => `${x.kelas?.nama} (${x.kumpulan})`).join(', '))} · Kelulusan etika: ${esc(kj.kelulusan_etika || 'belum direkod')}</p>
        <ol class="eko-fasa">${STATUS_KAJIAN.map((s, n) => `<li class="${n < i ? 'ok' : n === i ? 'kini' : ''}"><b>${esc(s)}</b><small>${esc(TERANG_STATUS[s])}</small></li>`).join('')}</ol>
        <div class="row">${i > 0 ? btn('← ' + STATUS_KAJIAN[i - 1], `Kajian.tukarStatus('${id}','${STATUS_KAJIAN[i - 1]}')`, 'sm ghost') : ''}${i < STATUS_KAJIAN.length - 1 ? btn(STATUS_KAJIAN[i + 1] + ' →', `Kajian.tukarStatus('${id}','${STATUS_KAJIAN[i + 1]}')`, 'sm primary') : ''}</div>`, '', 'flask-conical') +
      kad('Peserta & Keizinan', `<div class="stats s3">${Eko.kadStat(`${P.filter(p => p.layak).length}/${P.length}`, 'Murid layak', 'user-check')}${Eko.kadStat(P.filter(p => p.pra).length, 'Respons pra', 'clipboard-list')}${Eko.kadStat(P.filter(p => p.pasca).length, 'Respons pasca', 'clipboard-check')}</div>` +
        jadual(['No.', 'Murid', 'Kelas (kumpulan)', 'Keizinan digital ibu bapa', 'Borang bertulis', 'Persetujuan murid', 'Layak', 'Pra', 'Pasca'], P.map(p => [p.no, esc(p.nama), `${esc(p.kelas)} (${esc(p.kumpulan)})`,
          p.keizinan_digital === 'ya' ? badge('Ya', 'ok') : p.keizinan_digital === 'ditarik balik' ? badge('Ditarik balik', 'err') : '—',
          `<label class="chk"><input type="checkbox" ${p.keizinan_kertas ? 'checked' : ''} ${p.keizinan_digital === 'ditarik balik' ? 'disabled' : ''} onchange="Kajian.kertas('${id}','${p.murid_id}',this.checked)"> Diterima</label>`,
          p.persetujuan_murid === false ? badge('Menolak', 'neutral') : ya(p.persetujuan_murid), ya(p.layak), ya(p.pra, '✓'), ya(p.pasca, '✓')]), 'Tiada murid.') +
        '<p class="small muted">Nama dipaparkan di sini untuk pengurusan keizinan sahaja. Analisis & eksport menggunakan kod peserta rawak. Penarikan balik keizinan digital oleh ibu bapa mengatasi borang bertulis.</p>', '', 'users') +
      kad('Analisis', `<div id="kj-analisis">${btn('Jalankan Analisis', `Kajian.analisis('${id}')`, 'primary', 'sigma')}</div>`, '', 'sigma') +
      kad('Eksport Data Tanpa Nama', `<p class="small">Mengandungi kod peserta, kumpulan, tahap, jawapan item pra/pasca, skor dimensi dan statistik bacaan dalam tempoh kajian. <b>Tiada nama, ID atau tarikh.</b> Setiap eksport dilog.</p>
        <div class="row">${btn('Eksport CSV', `Kajian.eksport('${id}','csv')`, 'sm', 'file-text')}${btn('Eksport Excel', `Kajian.eksport('${id}','xlsx')`, 'sm', 'file-spreadsheet')}</div>
        <h4>Log eksport</h4>${jadual(['Masa', 'Peranan', 'Format', 'Baris', 'Tujuan'], L.map(l => [fmtMasaPendek(l.dicipta), esc(l.peranan), esc(l.format), l.bil_baris, esc(l.tujuan || '')]), 'Belum ada eksport.')}`, '', 'download') +
      kad('Instrumen', `<p class="small">${esc(kj.instrumen_kajian.nota || '')}</p><p class="small">Skala: ${kj.instrumen_kajian.skala.map(s => `${s.nilai} = ${esc(s.label)}`).join(' · ')}</p>${jadual(['Kod', 'Item', 'Dimensi', 'Terbalik'], kj.instrumen_kajian.item.map(it => [it.kod, esc(it.teks), esc(it.dimensi), it.terbalik ? 'Ya' : '']))}`, '', 'list-checks');
  },
  async tukarStatus(id, s) {
    if (!(await UI.sahkan(`Tukar status kajian kepada "${s}"? ${TERANG_STATUS[s]}`))) return;
    await sbq(Awan.sb.from('kajian').update({ status: s }).eq('id', id));
    Audit.log('Status kajian ditukar', s); UI.toast('Status dikemas kini.'); App.route();
  },
  async kertas(id, murid, ada) {
    try { await this.fn({ tindakan: 'keizinan_kertas', kajian_id: id, murid_id: murid, ada }); UI.toast(ada ? 'Borang keizinan direkod.' : 'Rekod borang dibatalkan.'); App.route(); }
    catch (e) { UI.toast(e.message, 'err'); }
  },
  async analisis(id) {
    const el = document.getElementById('kj-analisis');
    el.innerHTML = `<p class="muted">${ic('loader')} Mengira…</p>`; UI.icons();
    try {
      const j = await this.fn({ tindakan: 'analisis', kajian_id: id });
      const fmtP = p => p == null ? '—' : p < 0.001 ? '< 0.001' : p.toFixed(3);
      el.innerHTML = (j.data_rekaan ? `<p class="note">${ic('alert-triangle')} <b>DATA REKAAN</b> — keputusan di bawah hanya menunjukkan cara modul berfungsi.</p>` : '') +
        `<p class="small">Peserta layak: <b>${j.peserta_layak}</b> · Tempoh: ${esc(j.kajian.tempoh)} · Cronbach α (pra): ${j.alpha_pra ?? `— (perlu n ≥ 10; n = ${j.n_alpha})`}</p>` +
        j.kumpulan.map(g => `<h4>Kumpulan ${esc(g.kumpulan)} — n berpasangan = ${g.berpasangan} (pra ${g.pra}, pasca ${g.pasca})</h4>` + (g.disembunyikan ? `<p class="muted">Kurang daripada 5 peserta berpasangan — tidak dianalisis.</p>` :
          jadual(['Dimensi', 'Min pra (SP)', 'Min pasca (SP)', 'Beza min (SP)', 't (dk)', 'p', 'd Cohen'], g.dimensi.map(d => [esc(d.dimensi), `${d.min_pra} (${d.sp_pra})`, `${d.min_pasca} (${d.sp_pasca})`, `${d.min_beza >= 0 ? '+' : ''}${d.min_beza} (${d.sp_beza})`, `${d.t} (${d.dk})`, fmtP(d.p), d.d_cohen ?? '—'])) +
          (g.bacaan ? `<p class="small">Bacaan dalam tempoh kajian (purata setiap peserta): ${g.bacaan.purata_sesi} sesi, ${g.bacaan.purata_minit} minit, ${g.bacaan.purata_buku} buku${g.bacaan.purata_kuiz_peratus != null ? `, kuiz ${g.bacaan.purata_kuiz_peratus}%` : ''}</p>` : ''))).join('') +
        (j.perbandingan ? `<h4>Perbandingan skor perubahan (rawatan − perbandingan)</h4>${jadual(['Dimensi', 'Beza perubahan', 't Welch (dk)', 'p', 'g Hedges'], j.perbandingan.map(d => [esc(d.dimensi), d.beza_perubahan, `${d.t} (${d.dk})`, fmtP(d.p), d.g_hedges ?? '—']))}` : '') +
        `<h4>Batasan & tafsiran</h4><ul class="bul">${j.batasan.map(b => `<li>${esc(b)}</li>`).join('')}</ul><p class="small muted">${esc(j.kaedah)} Analisis dikira oleh sistem (bukan AI). Nilai p tidak bermakna kesan program terbukti.</p>`;
      UI.icons();
    } catch (e) { el.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  },
  eksport(id, format) {
    UI.modal({ tajuk: 'Eksport Data Tanpa Nama', isi: `<div class="form"><p class="note">Eksport akan dilog (masa, peranan, bilangan baris, medan dan tujuan). Simpan fail di lokasi selamat; jangan kongsi di media sosial.</p><label>Tujuan eksport<input name="tujuan" maxlength="300" placeholder="cth. Analisis tesis / laporan kepada PPD"></label></div>`,
      butang: [{ label: 'Eksport', kelas: 'primary', onClick: async (c, el) => {
        const tujuan = UI.data(el).tujuan;
        const j = await this.fn({ tindakan: 'eksport', kajian_id: id, format, tujuan });
        const nama = `kajian_${id.slice(0, 8)}_${hariLalu(0)}`;
        const kamus = [['kod', 'item', 'dimensi', 'terbalik'], ...j.kamus.item.map(i => [i.kod, i.teks, i.dimensi, i.terbalik ? 'ya' : 'tidak']), [], ['skala'], ...j.kamus.skala.map(s => [s.nilai, s.label]), [], ['nota'], ...j.nota.map(n => [n])];
        if (format === 'xlsx') {
          if (!window.XLSX) throw new Error('Pustaka Excel tidak dapat dimuatkan.');
          const wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([j.kolum, ...j.baris]), 'Data');
          XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(kamus), 'Kamus');
          XLSX.writeFile(wb, nama + '.xlsx');
        } else {
          const sel = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
          const csv = '\ufeff' + [j.kolum, ...j.baris].map(r => r.map(sel).join(',')).join('\r\n');
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = nama + '.csv'; a.click(); URL.revokeObjectURL(a.href);
        }
        Audit.log('Eksport data penyelidikan', `${format}, ${j.baris.length} baris`);
        c(); UI.toast(`${j.baris.length} baris dieksport.`); App.route();
      } }] });
  },

  /* ---------- Murid: soal selidik ---------- */
  async muatMurid() {
    const el = document.getElementById('eko-soal');
    if (!el) return;
    try {
      const j = await this.fn({ tindakan: 'soal_selidik' });
      if (!j.senarai.length) { el.remove(); return; }
      el.innerHTML = kad('Soal Selidik Bacaan', j.senarai.map(s => `<p>Sekolah sedang menjalankan kajian tentang minat membaca (<b>${s.fasa === 'pra' ? 'bahagian awal' : 'bahagian akhir'}</b>). Ibu bapa anda telah memberi keizinan. Anda boleh memilih sama ada mahu menjawab — tiada markah dan tiada jawapan salah.</p>
        ${btn('Jawab soal selidik', `Kajian.borangMurid(${esc(JSON.stringify(s))})`, 'primary', 'clipboard-list')} ${btn('Saya tidak mahu menjawab', `Kajian.tolak('${s.kajian_id}')`, 'ghost')}`).join(''), '', 'clipboard-list');
      UI.icons();
    } catch { el.remove(); }
  },
  borangMurid(s) {
    const it = s.instrumen.item, sk = s.instrumen.skala, emo = ['', '😟', '😐', '🙂', '😄'];
    UI.modal({ tajuk: s.instrumen.nama, lebar: 'wide', isi: `<div class="form eko-kuiz"><p class="note">Pilih jawapan yang paling tepat tentang diri anda. Tiada jawapan betul atau salah.</p>${it.map((q, i) => `<fieldset class="radios"><legend><b>${i + 1}.</b> ${esc(q.teks)}</legend><div class="eko-skala">${sk.map(o => `<label class="chk"><input type="radio" name="q${i}" value="${o.nilai}"> ${emo[o.nilai] || ''} ${esc(o.label)}</label>`).join('')}</div></fieldset>`).join('')}</div>`,
      butang: [{ label: 'Hantar', kelas: 'primary', onClick: async (c, el) => {
        const J = it.map((_, i) => { const x = el.querySelector(`[name=q${i}]:checked`); return x ? +x.value : null; });
        if (J.includes(null)) throw new Error('Sila jawab semua soalan.');
        await this.fn({ tindakan: 'jawab', kajian_id: s.kajian_id, setuju: true, jawapan: J });
        c(); UI.toast('Terima kasih kerana menjawab! 🌟'); Eko.route();
      } }] });
  },
  async tolak(id) {
    await this.fn({ tindakan: 'jawab', kajian_id: id, setuju: false });
    UI.toast('Baik, tidak mengapa. Terima kasih.'); Eko.route();
  },
};

Pages['penyelidikan'] = {
  render(q) {
    if (!Awan.aktif) return kepala('Modul Penyelidikan', '') + '<div class="card"><p class="note">Hanya tersedia dalam <b>Mod Dalam Talian</b>.</p></div>';
    if (!['PGB', 'GPM'].includes(Auth.user.peranan)) return kepala('Modul Penyelidikan', '') + '<div class="card"><p class="note">Modul penyelidikan untuk Pengetua/Guru Besar dan GPM sahaja.</p></div>';
    return kepala('Modul Penyelidikan', 'Kajian pra/pasca, keizinan, analisis dan eksport data tanpa nama', q.k ? '' : `<div class="row">${btn('Jana Kajian Demo', 'Kajian.janaDemo()', 'ghost', 'flask-round')}${btn('Kajian Baharu', 'Kajian.borangBaru()', 'primary', 'plus')}</div>`) + '<div id="kj"><p class="muted">Memuatkan…</p></div>';
  },
  async after(q) {
    const el = document.getElementById('kj');
    if (el) try { el.innerHTML = q.k ? await Kajian.butiranHTML(q.k) : await Kajian.senaraiHTML(); UI.icons(); } catch (e) { console.error(e); el.innerHTML = `<div class="card"><p class="err">${esc(e.message)}</p></div>`; }
  },
};

/* Murid: kad soal selidik di Laman Saya */
(() => {
  const H = Eko.halaman, asal = H['MURID:laman'];
  H['MURID:laman'] = async function () {
    const h = await asal.call(this);
    const s0 = this._selepas;
    this._selepas = () => { if (s0) s0(); Kajian.muatMurid(); };
    return '<div id="eko-soal"></div>' + h;
  };
})();
