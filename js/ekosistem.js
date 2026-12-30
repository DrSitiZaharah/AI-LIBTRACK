'use strict';
/* AI-LIBTRACK 2.0 — Ekosistem Bacaan: peranan GURU, MURID dan IBUBAPA (Mod Dalam Talian sahaja).
   Data murid disimpan dalam jadual khas Supabase yang dilindungi Row Level Security mengikut hubungan:
   murid → data sendiri; ibu bapa → anak yang disahkan guru; guru → kelas sendiri; PGB/GPM → sekolah.
   Akaun murid/ibu bapa diurus oleh Edge Function urus-akaun (kunci service_role hanya di pelayan). */

const PERANAN_EKO = ['GURU', 'MURID', 'IBUBAPA'];
const DOMAIN_MURID = 'murid.ailibtrack.my';
const PERASAAN = ['', '😞', '🙁', '😐', '🙂', '😄'];
const GENRE = ['Cerita Rakyat', 'Pengembaraan', 'Misteri', 'Sains', 'Angkasa', 'Haiwan', 'Sukan', 'Komik'];

async function sbq(p) { const { data, error } = await p; if (error) throw new Error(error.message); return data; }
// Tarikh mengikut waktu Malaysia (UTC+8), selaras dengan pelayan
const hariLalu = n => new Date(Date.now() + 8 * 36e5 - n * 864e5).toISOString().slice(0, 10);

const Eko = {
  NAV: {
    MURID: [['laman', 'Laman Saya', 'house'], ['rekod', 'Rekod Bacaan', 'book-plus'], ['matlamat', 'Matlamat Saya', 'target'], ['katalog', 'Pilih Buku', 'library'], ['kuiz', 'Kuiz Kefahaman', 'circle-help']],
    GURU: [['kelas', 'Kelas Saya', 'users'], ['intervensi', 'Laluan Intervensi', 'route'], ['mesej', 'Mesej Ibu Bapa', 'mail'], ['semakan-ai', 'Semakan Output AI', 'shield-alert'], ['urus', 'Urus Murid', 'user-plus'], ['penjaga', 'Pengesahan Ibu Bapa', 'shield-check']],
    IBUBAPA: [['anak', 'Anak Saya', 'heart'], ['keizinan', 'Keizinan', 'file-check'], ['tambah', 'Tambah Anak', 'user-plus']],
  },
  sb() { return Awan.sb; },

  /** Dipanggil oleh Auth.lepasLoginAwan untuk peranan ekosistem. */
  async mula(p) {
    const sb = this.sb();
    const sek = (await sbq(sb.from('rekod').select('data').eq('jadual', 'sekolah').eq('id', p.sekolah_id)))[0];
    let nama = '', murid = null;
    if (p.peranan === 'GURU') nama = ((await sbq(sb.from('rekod').select('data').eq('jadual', 'pengguna').eq('id', p.pengguna_id)))[0] || {}).data?.nama;
    if (p.peranan === 'MURID') { murid = (await sbq(sb.from('murid').select('id,nama_paparan,kelas_id,minat,tahap_bacaan,tahun_lahir').eq('id', p.pengguna_id)))[0]; nama = murid?.nama_paparan; }
    if (p.peranan === 'IBUBAPA') nama = ((await sbq(sb.from('penjaga_murid').select('nama_penjaga').limit(1)))[0] || {}).nama_penjaga;
    const { data: s } = await sb.auth.getSession();
    return { id: p.pengguna_id, peranan: p.peranan, sekolah_id: p.sekolah_id, nama: nama || NAMA_PERANAN[p.peranan], emel: s.session?.user.email || '', eko: true, murid, sekolah_nama: sek?.data?.nama || '', aktif: true };
  },

  async fn(body) {
    const { data: s } = await Awan.sb.auth.getSession();
    const c = window.AILIBTRACK_AWAN;
    const r = await fetch(`${c.url}/functions/v1/urus-akaun`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: c.kunci, ...(s.session ? { Authorization: 'Bearer ' + s.session.access_token } : {}) }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.ralat || `HTTP ${r.status}`);
    return j;
  },

  shell() {
    const u = Auth.user;
    document.body.classList.toggle('eko-murid', u.peranan === 'MURID');
    const nav = this.NAV[u.peranan];
    document.getElementById('app').innerHTML = `
    <div class="shell">
      <a class="skip-link" href="javascript:void(0)" onclick="document.getElementById('view').focus()">Langkau ke kandungan utama</a>
      <header class="topbar">
        <button class="icon-btn menu-btn" onclick="document.body.classList.toggle('nav-open')" aria-label="Menu">${ic('menu')}</button>
        <a class="brand" href="#/${nav[0][0]}">${LOGO}<span>AI-LIBTRACK</span></a>
        <div class="school">${ic('school')}<span>${esc(u.sekolah_nama)}</span></div>
        <div class="top-r">
          <button class="icon-btn" onclick="App.bukaTema()" aria-label="Pilih tema" title="Pilih tema">${ic('palette')}</button>
          <div class="profile"><div class="avatar">${esc((u.nama || 'U')[0])}</div><div class="pn"><b>${esc(u.nama)}</b><small>${esc(NAMA_PERANAN[u.peranan])}</small></div></div>
          <button class="btn sm ghost" onclick="Auth.logout()">${ic('log-out')}<span class="hide-sm">Log Keluar</span></button>
        </div>
      </header>
      <nav class="sidebar" aria-label="Menu utama">
        <div class="nav-h">Ekosistem Bacaan</div>
        ${nav.map(([k, l, i]) => `<a href="#/${k}" data-r="${k}">${ic(i)}<span>${esc(l)}</span></a>`).join('')}
        <div class="side-foot"><span class="badge b-ok">Dalam Talian</span> <span class="tag-demo">Data murid rekaan (prototaip)</span></div>
      </nav>
      <div class="scrim" onclick="document.body.classList.remove('nav-open')"></div>
      <main class="main" id="view" tabindex="-1"></main>
    </div>`;
    this.route();
  },

  async route() {
    const u = Auth.user;
    const nav = this.NAV[u.peranan];
    let r = location.hash.replace(/^#\/?/, '').split('?')[0];
    if (!nav.some(n => n[0] === r)) r = nav[0][0];
    const view = document.getElementById('view');
    if (!view) return this.shell();
    document.querySelectorAll('.sidebar a').forEach(a => a.classList.toggle('on', a.dataset.r === r));
    document.body.classList.remove('nav-open');
    view.innerHTML = `<p class="muted" style="padding:24px">${ic('loader')} Memuatkan…</p>`; UI.icons();
    App.charts.forEach(c => c.destroy()); App.charts = [];
    this._selepas = null;
    try { view.innerHTML = await this.halaman[u.peranan + ':' + r].call(this); }
    catch (e) { console.error(e); view.innerHTML = `<div class="card"><h2>Ralat memaparkan halaman</h2><p>${esc(e.message)}</p></div>`; }
    UI.icons();
    if (this._selepas) { const f = this._selepas; this._selepas = null; f(); }
    window.scrollTo(0, 0);
  },

  /* ---------- Data & pengiraan bersama ---------- */
  async bacaan(muridIds, dari = hariLalu(13)) {
    if (!muridIds.length) return [];
    return sbq(this.sb().from('rekod_bacaan').select('id,murid_id,buku_id,tajuk_bebas,tarikh,minit,halaman,selesai,perasaan,refleksi,buku(tajuk,genre)').in('murid_id', muridIds).gte('tarikh', dari).order('tarikh', { ascending: false }).limit(2000));
  },
  ringkas(R) {
    const hari = new Set(R.map(r => r.tarikh));
    const terakhir = R[0]?.tarikh || null;
    let streak = 0; for (let i = 0; i < 60; i++) { if (hari.has(hariLalu(i))) streak++; else if (i > 0) break; }
    return { sesi: R.length, minit: R.reduce((a, r) => a + (r.minit || 0), 0), buku: R.filter(r => r.selesai).length, hari: hari.size, terakhir, streak,
      senyap: terakhir ? Math.round((Date.parse(hariLalu(0)) - Date.parse(terakhir)) / 864e5) : null };
  },
  lencana(s, jumlah) {
    return [
      ['🌱', 'Langkah Pertama', 'Rekod bacaan pertama', jumlah.sesi >= 1],
      ['🔥', 'Konsisten 3 Hari', 'Membaca 3 hari berturut-turut', s.streak >= 3],
      ['📚', '5 Buku Selesai', 'Menamatkan 5 buah buku', jumlah.buku >= 5],
      ['⏱️', '100 Minit', 'Membaca selama 100 minit', jumlah.minit >= 100],
      ['🌟', 'Penjelajah Genre', 'Membaca 3 genre berbeza', jumlah.genre >= 3],
    ];
  },
  /** Mesej galakan berasaskan templat (bukan AI). Fokus usaha & kemajuan, tanpa perbandingan dengan murid lain. */
  galakan(s, nama) {
    if (!s.sesi) return `Hai ${nama}! Mari mulakan pengembaraan membaca hari ini. Pilih buku yang anda suka — walaupun 10 minit sudah hebat! 🌱`;
    if (s.streak >= 3) return `Hebat, ${nama}! Anda membaca ${s.streak} hari berturut-turut. Teruskan rentak ini! 🔥`;
    if (s.senyap >= 4) return `Kami rindu anda di dunia buku, ${nama}! Cuba baca 10 minit hari ini — sedikit pun sudah bermakna. 📖`;
    return `Bagus, ${nama}! ${s.minit} minit membaca dalam 2 minggu ini. Setiap halaman menjadikan anda pembaca yang lebih yakin. 🌟`;
  },
  kadStat(nilai, label, ikon, ton = 'info') { return `<div class="stat s-${ton}"><div class="stat-ic">${ic(ikon)}</div><div><div class="stat-v">${esc(String(nilai))}</div><div class="stat-l">${esc(label)}</div></div></div>`; },

  /* ---------- Halaman ---------- */
  halaman: {
    /* ===== MURID ===== */
    async 'MURID:laman'() {
      const u = Auth.user, m = u.murid;
      const semua = await sbq(this.sb().from('rekod_bacaan').select('tarikh,minit,selesai,buku(genre)').eq('murid_id', m.id).limit(1000));
      const R = await this.bacaan([m.id]);
      const s = this.ringkas(R);
      const jum = { sesi: semua.length, buku: semua.filter(r => r.selesai).length, minit: semua.reduce((a, r) => a + (r.minit || 0), 0), genre: new Set(semua.map(r => r.buku?.genre).filter(Boolean)).size };
      const mt = await sbq(this.sb().from('matlamat_bacaan').select('*').eq('murid_id', m.id).eq('status', 'Aktif').order('tamat').limit(3));
      const lc = this.lencana(s, jum);
      return kepala(`Hai, ${m.nama_paparan}! 👋`, 'Laman bacaan peribadi anda', btn('Rekod Bacaan Baharu', 'Eko.borangBacaan()', 'primary', 'book-plus')) + `
      <div class="card eko-galakan" id="eko-galakan"><p>${esc(this.galakan(s, m.nama_paparan))}</p><small class="muted">Mesej galakan automatik (templat)</small></div>
      <div class="stats">${this.kadStat(s.sesi, 'Sesi membaca (14 hari)', 'book-open')}${this.kadStat(s.minit, 'Minit membaca (14 hari)', 'timer')}${this.kadStat(s.streak, 'Hari berturut-turut', 'flame')}${this.kadStat(jum.buku, 'Buku selesai (semua)', 'book-check')}</div>
      <div class="grid g2">
        ${kad('Matlamat Saya', mt.length ? mt.map(g => { const w = semua.filter(r => r.tarikh >= g.mula && r.tarikh <= g.tamat); const capai = g.jenis === 'buku' ? w.filter(r => r.selesai).length : g.jenis === 'minit' ? w.reduce((a, r) => a + (r.minit || 0), 0) : new Set(w.map(r => r.tarikh)).size; const pct = Math.min(100, Math.round(capai / g.sasaran * 100)); return `<div class="eko-mt"><b>${g.sasaran} ${g.jenis === 'buku' ? 'buku' : g.jenis === 'minit' ? 'minit' : 'hari membaca'}</b> <small class="muted">sebelum ${fmtT(g.tamat)}</small><div class="bar"><span style="width:${pct}%"></span></div><small>${capai} / ${g.sasaran} (${pct}%)</small></div>`; }).join('') : `<p class="empty">Belum ada matlamat. ${btn('Tetapkan Matlamat', "location.hash='#/matlamat'", 'sm')}</p>`, '', 'target')}
        ${kad('Lencana Pencapaian', `<div class="eko-lencana">${lc.map(([e, n, k, ok]) => `<div class="${ok ? 'ok' : ''}" title="${esc(k)}"><span>${e}</span><b>${esc(n)}</b><small>${ok ? 'Diperoleh!' : esc(k)}</small></div>`).join('')}</div><p class="small muted">Lencana diberi atas usaha anda sendiri — bukan pertandingan.</p>`, '', 'award')}
      </div>
      ${kad('Bacaan Terkini', this.senaraiBacaan(R.slice(0, 8)), '', 'history')}`;
    },
    async 'MURID:rekod'() {
      const R = await this.bacaan([Auth.user.murid.id], hariLalu(90));
      return kepala('Rekod Bacaan', 'Catat setiap kali anda membaca', btn('Rekod Bacaan Baharu', 'Eko.borangBacaan()', 'primary', 'book-plus')) + kad('Sejarah Bacaan (90 hari)', this.senaraiBacaan(R, true), '', 'history');
    },
    async 'MURID:matlamat'() {
      const M = await sbq(this.sb().from('matlamat_bacaan').select('*').eq('murid_id', Auth.user.murid.id).order('dicipta', { ascending: false }).limit(20));
      return kepala('Matlamat Saya', 'Anda yang memilih matlamat sendiri — pilih yang mencabar tetapi boleh dicapai', btn('Matlamat Baharu', 'Eko.borangMatlamat()', 'primary', 'target')) +
        kad('Senarai Matlamat', jadual(['Matlamat', 'Tempoh', 'Status', 'Ditetapkan oleh'], M.map(g => [`${g.sasaran} ${g.jenis === 'buku' ? 'buku' : g.jenis === 'minit' ? 'minit' : 'hari membaca'}`, `${fmtT(g.mula)} – ${fmtT(g.tamat)}`, badge(g.status), esc(g.ditetapkan_oleh === 'murid' ? 'Saya' : 'Guru')]), 'Belum ada matlamat.'), '', 'target');
    },
    async 'MURID:katalog'() {
      const m = Auth.user.murid;
      const B = await sbq(this.sb().from('buku').select('id,tajuk,genre,tahap,umur_min,umur_max,ringkasan').order('tajuk').limit(500));
      const minat = new Set(m.minat || []);
      const sesuai = B.filter(b => minat.has(b.genre));
      const kad1 = b => `<div class="eko-buku"><b>${esc(b.tajuk)}</b><small>${esc(b.genre || '')} · ${esc(b.tahap || '')}</small><p>${esc(b.ringkasan || '')}</p>${btn('Saya baca buku ini', `Eko.borangBacaan('${b.id}')`, 'sm')}</div>`;
      return kepala('Pilih Buku', 'Pilih buku yang anda minati') +
        kad(`Sesuai dengan minat anda${minat.size ? ` (${[...minat].join(', ')})` : ''}`, sesuai.length ? `<div class="eko-grid">${sesuai.map(kad1).join('')}</div><p class="small muted">Dipadankan mengikut minat yang direkodkan (peraturan mudah).</p>` : '<p class="empty">Tiada padanan. Lihat semua buku di bawah.</p>', '', 'sparkles') +
        kad('Semua Buku', `<div class="eko-grid">${B.map(kad1).join('')}</div>`, '', 'library');
    },

    /* ===== GURU ===== */
    async 'GURU:kelas'() {
      const K = await this.kelasGuru();
      if (!K.length) return kepala('Kelas Saya', '') + '<div class="card"><p class="empty">Anda belum ditugaskan ke mana-mana kelas. Hubungi GPM atau Pentadbir.</p></div>';
      let out = kepala('Kelas Saya', 'Pemantauan bacaan murid (14 hari terakhir)');
      for (const k of K) out += await this.panelKelas(k);
      return out;
    },
    async 'GURU:urus'() {
      const K = await this.kelasGuru();
      let out = kepala('Urus Murid', 'Cipta akaun murid, tukar PIN dan jana kod jemputan ibu bapa');
      for (const k of K) out += await this.panelUrus(k);
      return out || '<p class="empty">Tiada kelas.</p>';
    },
    async 'GURU:penjaga'() { return kepala('Pengesahan Ibu Bapa', 'Sahkan hubungan ibu bapa–murid sebelum ibu bapa boleh melihat data anak') + await this.panelPenjaga(); },

    /* ===== IBU BAPA ===== */
    async 'IBUBAPA:anak'() {
      const P = await sbq(this.sb().from('penjaga_murid').select('id,status,hubungan,murid_id,murid(id,nama_paparan,kelas(nama))').eq('penjaga_auth', (await this.sb().auth.getUser()).data.user.id));
      const sah = P.filter(p => p.status === 'Disahkan'), tunggu = P.filter(p => p.status === 'Menunggu');
      let out = kepala('Anak Saya', 'Kemajuan bacaan anak anda');
      if (tunggu.length) out += `<div class="card"><p class="note">${ic('hourglass')} ${tunggu.length} permohonan menunggu pengesahan guru. Data akan dipaparkan selepas disahkan.</p></div>`;
      if (!sah.length) return out + '<div class="card"><p class="empty">Belum ada anak yang disahkan.</p></div>';
      const R = await this.bacaan(sah.map(p => p.murid_id));
      for (const p of sah) {
        const Rm = R.filter(r => r.murid_id === p.murid_id), s = this.ringkas(Rm), m = p.murid;
        out += kad(`${m.nama_paparan} — ${m.kelas?.nama || ''}`, `<div class="stats">${this.kadStat(s.sesi, 'Sesi membaca (14 hari)', 'book-open')}${this.kadStat(s.minit, 'Minit membaca', 'timer')}${this.kadStat(s.buku, 'Buku selesai', 'book-check')}${this.kadStat(s.terakhir ? fmtT(s.terakhir) : '—', 'Bacaan terakhir', 'calendar')}</div>
          <h4>Bacaan terkini</h4>${this.senaraiBacaan(Rm.slice(0, 5))}
          <div id="pa-${m.id}" class="eko-pa" data-murid="${m.id}"><h4>Cadangan sokongan di rumah</h4><ul class="bul">${(s.senyap === null || s.senyap >= 4
            ? ['Luangkan 10–15 minit membaca bersama anak pada waktu yang sama setiap hari.', 'Biar anak memilih buku mengikut minatnya.', 'Tanya satu soalan ringkas tentang cerita selepas membaca — tanpa tekanan.']
            : ['Puji usaha anak, bukan sahaja hasilnya.', 'Ajak anak bercerita tentang buku kegemarannya.', 'Jadilah teladan — biar anak melihat anda membaca juga.']).map(t => `<li>${esc(t)}</li>`).join('')}</ul>
          <p class="small muted">Cadangan umum berasaskan templat.</p></div>
          <div class="row">${btn('Hantar mesej kepada guru', `EkoAI.borangMesejGuru('${m.id}')`, 'sm', 'mail')}</div>`, '', 'heart');
      }
      return out;
    },
    async 'IBUBAPA:keizinan'() {
      const uid = (await this.sb().auth.getUser()).data.user.id;
      const P = await sbq(this.sb().from('penjaga_murid').select('murid_id,status,murid(nama_paparan)').eq('penjaga_auth', uid).neq('status', 'Ditolak'));
      const Z = await sbq(this.sb().from('keizinan').select('murid_id,jenis,setuju,tarikh').eq('penjaga_auth', uid));
      const JENIS = [['data_bacaan', 'Merekod dan memaparkan data bacaan anak kepada guru dan ibu bapa'], ['ai', 'Menggunakan komponen AI untuk cadangan buku, kuiz dan maklum balas'], ['notifikasi', 'Menerima peringatan dan cadangan sokongan bacaan'], ['penyelidikan', 'Menggunakan data tanpa nama untuk penyelidikan keberkesanan program']];
      return kepala('Keizinan', 'Anda boleh memberi atau menarik balik keizinan pada bila-bila masa') + P.map(p => kad(p.murid?.nama_paparan || 'Anak (menunggu pengesahan guru)', `<div class="form">${JENIS.map(([j, l]) => { const z = Z.find(x => x.murid_id === p.murid_id && x.jenis === j); return `<label class="chk"><input type="checkbox" ${z?.setuju ? 'checked' : ''} onchange="Eko.izin('${p.murid_id}','${j}',this.checked)"> ${esc(l)}${z ? ` <small class="muted">(${fmtT(z.tarikh)})</small>` : ''}</label>`; }).join('')}</div>`, '', 'file-check')).join('') + '<p class="small muted">Versi notis keizinan 1.0 · Data minimum sahaja dikumpul (nama paparan, kelas, tahun lahir, rekod bacaan). Tiada No. MyKad.</p>';
    },
    async 'IBUBAPA:tambah'() {
      return kepala('Tambah Anak', 'Masukkan kod jemputan yang diberikan oleh guru kelas') + kad('Kod Jemputan', `<div class="form" id="f-anak"><label>Kod jemputan (8 aksara)<input name="kod" maxlength="8" style="text-transform:uppercase" autocomplete="off"></label><label>Hubungan<select name="hubungan">${UI.pilihan(['Ibu', 'Bapa', 'Penjaga'])}</select></label>${btn('Hantar', 'Eko.tambahAnak()', 'primary')}</div>`, '', 'user-plus');
    },
  },

  senaraiBacaan(R, padam) {
    return jadual(['Tarikh', 'Buku', 'Minit', 'Halaman', 'Selesai', 'Perasaan', ...(padam ? [''] : [])], R.map(r => [fmtT(r.tarikh), esc(r.buku?.tajuk || r.tajuk_bebas || '—'), r.minit ?? '—', r.halaman ?? '—', r.selesai ? '✅' : '', PERASAAN[r.perasaan] || '', ...(padam ? [btn(ic('trash-2'), `Eko.padamBacaan('${r.id}')`, 'icon-btn sm')] : [])]), 'Belum ada rekod bacaan.');
  },

  async kelasGuru() {
    const G = await sbq(this.sb().from('guru_kelas').select('kelas_id,kelas(id,nama,tahap,kod_kelas)').eq('guru_id', Auth.user.id));
    return G.map(g => g.kelas).filter(Boolean);
  },
  async panelKelas(k) {
    const M = await sbq(this.sb().from('murid').select('id,no_murid,nama_paparan,tahap_bacaan,minat').eq('kelas_id', k.id).eq('aktif', true).order('no_murid'));
    const [R, KZ] = await Promise.all([this.bacaan(M.map(m => m.id)), M.length ? sbq(this.sb().from('kuiz').select('murid_id,skor,bil_soalan').in('murid_id', M.map(m => m.id)).eq('status', 'Dijawab')) : []]);
    const TR = M.length ? await sbq(this.sb().from('cadangan_ai').select('murid_id,output,dicipta').eq('komponen', 'TRACK AI').in('murid_id', M.map(m => m.id)).gte('dicipta', new Date(Date.now() - 7 * 864e5).toISOString()).order('dicipta', { ascending: false })) : [];
    const kef = id => { const k = KZ.filter(x => x.murid_id === id); return k.length ? Math.round(k.reduce((a, x) => a + x.skor / x.bil_soalan * 100, 0) / k.length) + '%' : '—'; };
    const baris = M.map(m => ({ m, s: this.ringkas(R.filter(r => r.murid_id === m.id)) }));
    const perlu = baris.filter(b => b.s.senyap === null || b.s.senyap >= 7);
    const purata = baris.length ? Math.round(baris.reduce((a, b) => a + b.s.minit, 0) / baris.length) : 0;
    return kad(`${k.nama} (${k.tahap}) · kod kelas ${k.kod_kelas}`, `<div class="stats">${this.kadStat(M.length, 'Murid', 'users')}${this.kadStat(baris.filter(b => b.s.sesi).length, 'Murid membaca (14 hari)', 'book-open')}${this.kadStat(purata, 'Purata minit / murid', 'timer')}${this.kadStat(perlu.length, 'Mungkin perlu galakan', 'hand-heart')}</div>
      ${jadual(['No.', 'Murid', 'Tahap', 'Sesi', 'Minit', 'Buku selesai', 'Kefahaman kuiz', 'Bacaan terakhir', 'Status'], baris.map(({ m, s }) => [m.no_murid, esc(m.nama_paparan), esc(m.tahap_bacaan || '—'), s.sesi, s.minit, s.buku, kef(m.id), s.terakhir ? fmtT(s.terakhir) : '—',
        s.senyap === null || s.senyap >= 7 ? badge('Mungkin perlu galakan', 'warn') : s.senyap >= 4 ? badge('Pantau', 'info') : badge('Aktif membaca', 'ok')]))}
      <p class="small muted">"Mungkin perlu galakan" = tiada rekod bacaan dalam 7 hari (peraturan mudah, bukan label prestasi). Keputusan intervensi dibuat oleh guru.</p>
      ${TR.length ? `<div class="eko-track"><b>${ic('radar')} TRACK AI (7 hari)</b>${TR.map(a => `<div>${badge(a.output.tahap === 'positif' ? 'Positif' : 'Perhatian', a.output.tahap === 'positif' ? 'ok' : 'warn')} <b>${esc(M.find(m => m.id === a.murid_id)?.nama_paparan || '')}</b> — ${esc(a.output.mesej)}</div>`).join('')}<small class="muted">Amaran berasaskan peraturan (bukan LLM).</small></div>` : ''}
      <div id="kelas-ai-${k.id}" class="eko-kelas-ai">${btn('Analitik Kelas TEACHER AI', `EkoAI.analitikKelas('${k.id}')`, 'primary', 'sparkles')} <small class="muted">Tafsiran corak bacaan kelas & cadangan sokongan (murid dihantar sebagai kod, tanpa nama).</small></div>`, '', 'users');
  },
  async panelUrus(k) {
    const M = await sbq(this.sb().from('murid').select('id,no_murid,nama_paparan,tahun_lahir,aktif').eq('kelas_id', k.id).order('no_murid'));
    return kad(`${k.nama} · kod kelas ${k.kod_kelas}`, jadual(['No.', 'Murid', 'Log masuk murid', ''], M.map(m => [m.no_murid, esc(m.nama_paparan) + (m.aktif ? '' : ' ' + badge('Tidak aktif', 'neutral')), `<code>${esc(k.kod_kelas)}</code> · no. ${m.no_murid} · PIN`,
      `<div class="row">${btn('Tukar PIN', `Eko.tukarPin('${m.id}','${esc(m.nama_paparan.replace(/['"\\]/g, ''))}')`, 'sm ghost', 'key-round')}${btn('Kod Ibu Bapa', `Eko.jemputan('${m.id}','${esc(m.nama_paparan.replace(/['"\\]/g, ''))}')`, 'sm ghost', 'ticket')}</div>`]), 'Belum ada murid.'),
      btn('Tambah Murid', `Eko.borangMurid('${k.id}')`, 'sm primary', 'user-plus'), 'user-plus');
  },
  async panelPenjaga() {
    const P = await sbq(this.sb().from('penjaga_murid').select('id,nama_penjaga,hubungan,status,dicipta,murid(nama_paparan,no_murid,kelas(nama))').order('dicipta', { ascending: false }));
    return kad('Permohonan Ibu Bapa', jadual(['Tarikh', 'Ibu bapa', 'Hubungan', 'Murid', 'Status', ''], P.map(p => [fmtT(p.dicipta), esc(p.nama_penjaga), esc(p.hubungan), `${esc(p.murid?.nama_paparan)} (${esc(p.murid?.kelas?.nama || '')})`, badge(p.status, p.status === 'Disahkan' ? 'ok' : p.status === 'Ditolak' ? 'err' : 'warn'),
      p.status === 'Menunggu' ? `<div class="row">${btn('Sahkan', `Eko.sahkan('${p.id}','Disahkan')`, 'sm primary')}${btn('Tolak', `Eko.sahkan('${p.id}','Ditolak')`, 'sm ghost')}</div>` : '']), 'Tiada permohonan.'), '', 'shield-check') +
      '<p class="small muted">Sahkan hanya selepas memastikan identiti ibu bapa (cth. bersemuka atau melalui rekod sekolah).</p>';
  },

  /* ---------- Tindakan ---------- */
  async borangBacaan(bukuId = '') {
    const B = await sbq(this.sb().from('buku').select('id,tajuk').order('tajuk').limit(500));
    UI.modal({ tajuk: 'Rekod Bacaan Baharu', isi: `<div class="form">
      <label>Buku<select name="buku_id"><option value="">— Buku lain (taip di bawah) —</option>${UI.pilihan(B.map(b => [b.id, b.tajuk]), bukuId)}</select></label>
      <label>Tajuk buku lain<input name="tajuk_bebas" maxlength="120"></label>
      <div class="f2"><label>Berapa minit?<input type="number" name="minit" min="1" max="600" value="15"></label><label>Berapa halaman?<input type="number" name="halaman" min="0" max="2000"></label></div>
      <label class="chk"><input type="checkbox" name="selesai"> Saya sudah habis membaca buku ini</label>
      <fieldset class="radios eko-rasa"><legend>Bagaimana perasaan anda?</legend>${[1, 2, 3, 4, 5].map(i => `<label><input type="radio" name="perasaan" value="${i}" ${i === 4 ? 'checked' : ''}><span>${PERASAAN[i]}</span></label>`).join('')}</fieldset>
      <label>Apa yang anda pelajari? (pilihan)<textarea name="refleksi" maxlength="500"></textarea></label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el);
        if (!d.buku_id && !String(d.tajuk_bebas || '').trim()) throw new Error('Pilih buku atau taip tajuk buku.');
        const m = Auth.user.murid;
        await sbq(this.sb().from('rekod_bacaan').insert({ sekolah_id: Auth.user.sekolah_id, murid_id: m.id, buku_id: d.buku_id || null, tajuk_bebas: d.buku_id ? null : d.tajuk_bebas.trim(), minit: +d.minit || null, halaman: d.halaman === '' ? null : +d.halaman, selesai: !!el.querySelector('[name=selesai]').checked, perasaan: +(el.querySelector('[name=perasaan]:checked') || {}).value || null, refleksi: (d.refleksi || '').trim() || null }));
        c(); UI.toast('Syabas! Bacaan anda direkod. 🌟'); this.route();
      } }] });
  },
  async padamBacaan(id) { if (await UI.sahkan('Padam rekod bacaan ini?', 'Padam')) { await sbq(this.sb().from('rekod_bacaan').delete().eq('id', id)); UI.toast('Rekod dipadam.'); this.route(); } },
  borangMatlamat() {
    UI.modal({ tajuk: 'Matlamat Baharu', isi: `<div class="form"><p class="note">Pilih matlamat yang mencabar tetapi boleh dicapai. Anda boleh mula kecil!</p>
      <div class="f2"><label>Saya mahu membaca<input type="number" name="sasaran" min="1" max="1000" value="3"></label><label>Jenis<select name="jenis">${UI.pilihan([['buku', 'buku'], ['minit', 'minit'], ['hari', 'hari membaca']])}</select></label></div>
      <label>Sebelum<input type="date" name="tamat" value="${hariLalu(-14)}" min="${hariLalu(-1)}"></label></div>`,
      butang: [{ label: 'Tetapkan', kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el);
        await sbq(this.sb().from('matlamat_bacaan').insert({ sekolah_id: Auth.user.sekolah_id, murid_id: Auth.user.murid.id, jenis: d.jenis, sasaran: +d.sasaran, tamat: d.tamat, ditetapkan_oleh: 'murid' }));
        c(); UI.toast('Matlamat ditetapkan. Anda boleh! 💪'); this.route();
      } }] });
  },
  borangMurid(kelasId) {
    UI.modal({ tajuk: 'Tambah Murid', isi: `<div class="form"><p class="note">${ic('shield')} Kumpul data minimum sahaja. Jangan masukkan No. MyKad. Untuk prototaip, gunakan nama rekaan.</p>
      <div class="f2"><label>Nombor murid (1–99)<input type="number" name="no_murid" min="1" max="99"></label><label>Tahun lahir<input type="number" name="tahun_lahir" min="2005" max="2022"></label></div>
      <label>Nama paparan<input name="nama_paparan" maxlength="80"></label>
      <label>Minat (pilih)<select name="minat" multiple size="4">${UI.pilihan(GENRE)}</select></label>
      <label>PIN log masuk (6 digit)<input name="pin" inputmode="numeric" maxlength="6" pattern="\\d{6}" autocomplete="off"></label></div>`,
      butang: [{ label: 'Cipta Akaun', kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el);
        const minat = [...el.querySelector('[name=minat]').selectedOptions].map(o => o.value);
        const j = await this.fn({ tindakan: 'cipta_murid', kelas_id: kelasId, no_murid: +d.no_murid, nama_paparan: d.nama_paparan, tahun_lahir: d.tahun_lahir ? +d.tahun_lahir : null, pin: d.pin, minat });
        c(); UI.toast(`Akaun dicipta. Murid log masuk dengan kod kelas ${j.log_masuk.kod_kelas}, nombor ${j.log_masuk.no_murid} dan PIN.`); this.route(); if (Pages.ekosistem && !Auth.user.eko) App.route();
      } }] });
  },
  tukarPin(id, nama) {
    UI.modal({ tajuk: `Tukar PIN — ${nama}`, isi: `<div class="form"><label>PIN baharu (6 digit)<input name="pin" inputmode="numeric" maxlength="6" autocomplete="off"></label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: async (c, el) => { await this.fn({ tindakan: 'tukar_pin', murid_id: id, pin: UI.data(el).pin }); c(); UI.toast('PIN ditukar.'); } }] });
  },
  async jemputan(id, nama) {
    const j = await this.fn({ tindakan: 'jana_jemputan', murid_id: id });
    UI.modal({ tajuk: `Kod Jemputan Ibu Bapa — ${nama}`, isi: `<p>Berikan kod ini kepada ibu bapa/penjaga <b>${esc(nama)}</b>:</p><p class="eko-kod">${esc(j.kod)}</p><p class="small muted">Sah hingga ${fmtT(j.sah_hingga)} · sekali guna. Ibu bapa mendaftar di halaman log masuk → "Ibu bapa: daftar dengan kod jemputan". Anda perlu mengesahkan permohonan mereka selepas itu.</p>` });
  },
  async sahkan(id, status) {
    await sbq(this.sb().from('penjaga_murid').update({ status, disahkan_oleh: Auth.user.id, disahkan_pada: new Date().toISOString() }).eq('id', id));
    UI.toast(status === 'Disahkan' ? 'Ibu bapa disahkan. Mereka kini boleh melihat kemajuan bacaan anak.' : 'Permohonan ditolak.'); Auth.user.eko ? this.route() : App.route();
  },
  async izin(muridId, jenis, setuju) {
    const uid = (await this.sb().auth.getUser()).data.user.id;
    try { await sbq(this.sb().from('keizinan').upsert({ sekolah_id: Auth.user.sekolah_id, murid_id: muridId, penjaga_auth: uid, jenis, setuju, tarikh: new Date().toISOString() }, { onConflict: 'murid_id,penjaga_auth,jenis' })); UI.toast(setuju ? 'Keizinan diberi.' : 'Keizinan ditarik balik.'); }
    catch (e) { UI.toast(e.message, 'err'); }
  },
  async tambahAnak() {
    const d = UI.data(document.getElementById('f-anak'));
    try { const j = await this.fn({ tindakan: 'tambah_anak', kod: d.kod, hubungan: d.hubungan }); UI.toast(j.mesej); location.hash = '#/anak'; }
    catch (e) { UI.toast(e.message, 'err'); }
  },

  /* ---------- Log masuk murid & pendaftaran ibu bapa (skrin log masuk) ---------- */
  loginMurid(isi) {
    if (!Awan.aktif) return UI.toast('Log masuk murid memerlukan Mod Dalam Talian.', 'warn');
    const m = UI.modal({ tajuk: 'Log Masuk Murid', isi: `<div class="form eko-login"><label>Kod kelas<input name="kod" maxlength="12" autocomplete="off" style="text-transform:uppercase" value="${isi ? '4AMANAH' : ''}"></label><label>Nombor saya<input type="number" name="no" min="1" max="99" value="${isi ? 1 : ''}"></label><label>PIN (6 digit)<input type="password" name="pin" inputmode="numeric" maxlength="6" autocomplete="off" value="${isi ? '123456' : ''}"></label></div>`,
      butang: [{ label: `${ic('log-in')} Masuk`, kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el), kod = String(d.kod || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''), no = parseInt(d.no, 10);
        if (!kod || !no || !/^\d{6}$/.test(d.pin || '')) throw new Error('Isi kod kelas, nombor dan PIN 6 digit.');
        try { await Auth.login(`${kod.toLowerCase()}-${String(no).padStart(2, '0')}@${DOMAIN_MURID}`, d.pin); }
        catch (e) { throw new Error(/internet/i.test(e.message) ? e.message : 'Kod kelas, nombor atau PIN tidak betul. Minta bantuan guru anda.'); }
        c(); location.hash = '#/laman'; App.shell();
      } }] });
    if (isi) setTimeout(() => m.el.querySelector('[data-b="0"]').click(), 100);
  },
  daftarIbuBapa() {
    if (!Awan.aktif) return UI.toast('Pendaftaran ibu bapa memerlukan Mod Dalam Talian.', 'warn');
    UI.modal({ tajuk: 'Daftar Ibu Bapa / Penjaga', isi: `<div class="form"><p class="note">${ic('ticket')} Anda memerlukan <b>kod jemputan</b> daripada guru kelas anak anda.</p>
      <label>Kod jemputan<input name="kod" maxlength="8" style="text-transform:uppercase" autocomplete="off"></label>
      <div class="f2"><label>Nama anda<input name="nama" maxlength="80" autocomplete="name"></label><label>Hubungan<select name="hubungan">${UI.pilihan(['Ibu', 'Bapa', 'Penjaga'])}</select></label></div>
      <label>E-mel<input type="email" name="emel" autocomplete="email"></label>
      <div class="f2"><label>Kata laluan<input type="password" name="kata_laluan" autocomplete="new-password"></label><label>Sahkan kata laluan<input type="password" name="sah" autocomplete="new-password"></label></div>
      <label class="chk"><input type="checkbox" name="setuju"> Saya ibu bapa/penjaga sah murid ini dan bersetuju dengan notis privasi AI-LIBTRACK.</label></div>`,
      butang: [{ label: 'Daftar', kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el);
        if (!el.querySelector('[name=setuju]').checked) throw new Error('Sila tandakan pengakuan dan persetujuan.');
        Auth.semakDasar(d.kata_laluan); if (d.kata_laluan !== d.sah) throw new Error('Pengesahan kata laluan tidak sepadan.');
        const j = await this.fn({ tindakan: 'daftar_penjaga', kod: d.kod, nama: d.nama, hubungan: d.hubungan, emel: d.emel, kata_laluan: d.kata_laluan });
        c(); App.loginPage(j.mesej + ' Anda boleh log masuk sekarang.');
      } }] });
  },
};

/* ---------- Halaman staf (PGB / GPM / ADMIN): Kelas dan Murid ---------- */
Pages['ekosistem'] = {
  render() {
    if (!Awan.aktif) return kepala('Kelas dan Murid', 'Ekosistem Bacaan') + '<div class="card"><p class="note">Modul Ekosistem Bacaan (guru, murid, ibu bapa) hanya tersedia dalam <b>Mod Dalam Talian</b> kerana data murid tidak disimpan dalam peranti.</p></div>';
    const urus = ['ADMIN', 'GPM', 'PGB'].includes(Auth.user.peranan);
    return kepala('Kelas dan Murid', 'Ekosistem Bacaan — kelas, guru kelas, akaun murid dan pengesahan ibu bapa', urus ? btn('Tambah Kelas', 'EkoStaf.borangKelas()', 'primary', 'plus') : '') + '<div id="eko-staf"><p class="muted">Memuatkan…</p></div>';
  },
  async after() {
    const el = document.getElementById('eko-staf');
    if (!el) return;
    try {
      const K = await sbq(Awan.sb.from('kelas').select('id,nama,tahap,kod_kelas,demo,guru_kelas(guru_id)').order('nama'));
      const guru = DB.raw('pengguna').filter(u => u.peranan === 'GURU');
      let h = kad('Senarai Kelas', jadual(['Kelas', 'Tahap', 'Kod kelas', 'Guru kelas', ''], K.map(k => [esc(k.nama) + (k.demo ? ' <span class="tag-demo">Data rekaan</span>' : ''), esc(k.tahap), `<code>${esc(k.kod_kelas)}</code>`,
        esc(k.guru_kelas.map(g => namaPengguna(g.guru_id)).join(', ') || '—'), btn('Tetapkan Guru', `EkoStaf.tetapGuru('${k.id}')`, 'sm ghost', 'user-cog')]), 'Belum ada kelas.'), '', 'school');
      if (Auth.user.peranan !== 'ADMIN') for (const k of K) h += await Eko.panelKelas(k);
      for (const k of K) h += await Eko.panelUrus(k);
      h += await Eko.panelPenjaga();
      if (!guru.length) h = `<div class="card"><p class="note">${ic('info')} Belum ada akaun Guru. Pentadbir boleh menambah pengguna berperanan <b>Guru Kelas</b> di Tetapan Sistem → Pengguna.</p></div>` + h;
      el.innerHTML = h; UI.icons();
    } catch (e) { el.innerHTML = `<div class="card"><p class="err">${esc(e.message)}</p></div>`; }
  },
};
const EkoStaf = {
  borangKelas() {
    UI.modal({ tajuk: 'Tambah Kelas', isi: `<div class="form"><div class="f2"><label>Nama kelas<input name="nama" maxlength="60" placeholder="cth. 4 Amanah"></label><label>Tahap<select name="tahap">${UI.pilihan([...[1, 2, 3, 4, 5, 6].map(n => 'Tahun ' + n), ...[1, 2, 3, 4, 5].map(n => 'Tingkatan ' + n)])}</select></label></div>
      <label>Kod kelas (4–12 huruf/nombor, unik)<input name="kod_kelas" maxlength="12" style="text-transform:uppercase" placeholder="cth. 4AMANAH"></label></div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el), kod = String(d.kod_kelas || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!d.nama || kod.length < 4) throw new Error('Isi nama kelas dan kod kelas (sekurang-kurangnya 4 aksara).');
        try { await sbq(Awan.sb.from('kelas').insert({ sekolah_id: Auth.sekolahId(), nama: d.nama.trim(), tahap: d.tahap, kod_kelas: kod })); }
        catch (e) { throw new Error(/duplicate|unique/i.test(e.message) ? 'Kod kelas sudah digunakan. Pilih kod lain.' : e.message); }
        Audit.log('Kelas dicipta', `${d.nama} (${kod})`); c(); UI.toast('Kelas ditambah.'); App.route();
      } }] });
  },
  async tetapGuru(kelasId) {
    const guru = DB.raw('pengguna').filter(u => u.peranan === 'GURU' && u.aktif !== false);
    if (!guru.length) return UI.toast('Belum ada akaun Guru. Tambah di Tetapan Sistem → Pengguna.', 'warn');
    const ada = (await sbq(Awan.sb.from('guru_kelas').select('guru_id').eq('kelas_id', kelasId))).map(g => g.guru_id);
    UI.modal({ tajuk: 'Tetapkan Guru Kelas', isi: `<div class="form">${guru.map(g => `<label class="chk"><input type="checkbox" value="${esc(g.id)}" ${ada.includes(g.id) ? 'checked' : ''}> ${esc(g.nama)}</label>`).join('')}</div>`,
      butang: [{ label: 'Simpan', kelas: 'primary', onClick: async (c, el) => {
        const pilih = [...el.querySelectorAll('input:checked')].map(i => i.value);
        const buang = ada.filter(x => !pilih.includes(x)), tambah = pilih.filter(x => !ada.includes(x));
        if (buang.length) await sbq(Awan.sb.from('guru_kelas').delete().eq('kelas_id', kelasId).in('guru_id', buang));
        if (tambah.length) await sbq(Awan.sb.from('guru_kelas').insert(tambah.map(g => ({ guru_id: g, kelas_id: kelasId, sekolah_id: Auth.sekolahId() }))));
        Audit.log('Guru kelas ditetapkan', `${kelasId}: ${pilih.join(', ')}`); c(); UI.toast('Guru kelas dikemas kini.'); App.route();
      } }] });
  },
};
