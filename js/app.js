'use strict';
/* AI-LIBTRACK — kerangka aplikasi: log masuk, navigasi, penghala, notifikasi, tema */

const NAV_KUMP = [
  { tajuk: '', item: [['papan-pemuka', 'Papan Pemuka', 'layout-dashboard']] },
  { tajuk: 'Pengurusan dan Pentadbiran', ikon: 'briefcase', item: [
    ['perancangan', 'Perancangan dan Takwim', 'calendar-days'],
    ['tugasan', 'Pengurusan Tugasan GPM', 'list-checks'],
    ['deskripsi-tugas', 'Deskripsi Tugas GPM', 'clipboard-list'],
    ['fail-kuasa', 'Fail Kuasa', 'folder-lock'],
    ['eviden', 'Pengurusan Eviden', 'folder-open'],
    ['kpi', 'Pemantauan KPI', 'gauge'],
    ['peringatan', 'Peringatan Pintar', 'bell-ring'],
    ['bimbingan', 'Bimbingan dan Intervensi', 'handshake'],
    ['agen', 'Pusat Kawalan Agentic AI', 'bot'],
    ['laporan', 'Penjanaan Laporan', 'file-bar-chart'],
    ['tetapan', 'Tetapan Sistem', 'settings'],
    ['rubrik', 'Rubrik Pemantauan PSS Cemerlang', 'award'],
  ] },
  { tajuk: 'Organisasi Bahan', ikon: 'library', item: [
    ['koleksi', 'Koleksi Bahan', 'library'],
    ['inventori', 'Inventori', 'clipboard-check'],
    ['statistik-bahan', 'Statistik Bahan', 'bar-chart-3'],
    ['proses-teknik', 'Proses Teknik Bahan', 'stamp'],
    ['perolehan', 'Perolehan Bahan', 'shopping-cart'],
  ] },
  { tajuk: 'Program Galakan Membaca', ikon: 'book-open', item: [
    ['nilam', 'Program Bacaan NILAM', 'book-open-check'],
    ['galakan', 'Aktiviti Galakan Membaca', 'megaphone'],
  ] },
  { tajuk: 'Literasi Maklumat', ikon: 'search', item: [
    ['literasi', 'Aktiviti Literasi Maklumat', 'lightbulb'],
    ['kelas-maklumat', 'Kelas Kemahiran Maklumat', 'graduation-cap'],
  ] },
  { tajuk: 'Ekosistem Bacaan', ikon: 'users-round', item: [
    ['ekosistem-pemuka', 'Papan Pemuka Ekosistem', 'layout-dashboard'],
    ['ekosistem', 'Kelas dan Murid', 'users-round'],
    ['penyelidikan', 'Modul Penyelidikan', 'flask-conical'],
  ] },
];
const NAV = NAV_KUMP.flatMap(g => g.item);
const ALIAS_LALUAN = { 'pusat-sumber': 'koleksi' };
const TEMA = [
  { id: 'klasik', nama: 'Terang Klasik', mod: 'light', w: ['#f2f5f9', '#0f2a4a', '#0d9488'] },
  { id: 'lautan', nama: 'Biru Lautan', mod: 'light', w: ['#eef5fb', '#0c2d57', '#0369a1'] },
  { id: 'mawar', nama: 'Mawar Lembut', mod: 'light', w: ['#fbf3f7', '#4a1d3f', '#be185d'] },
  { id: 'gelap', nama: 'Gelap Malam', mod: 'dark', w: ['#0b1320', '#121d2e', '#2dd4bf'] },
  { id: 'hutan', nama: 'Hutan Malam', mod: 'dark', w: ['#07130d', '#0e1f17', '#34d399'] },
];
const LOGO = `<svg viewBox="0 0 40 40" class="logo-svg" aria-hidden="true"><rect width="40" height="40" rx="10" fill="var(--teal)"/><path d="M10 11h7a3 3 0 0 1 3 3v15a2.5 2.5 0 0 0-2.5-2.5H10z M30 11h-7a3 3 0 0 0-3 3v15a2.5 2.5 0 0 1 2.5-2.5H30z" fill="#fff"/><circle cx="30" cy="30" r="6" fill="var(--gold)"/><path d="M27.5 30l1.8 1.8 3.2-3.4" stroke="#0f2a4a" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>`;

const App = {
  charts: [],
  async init() {
    this.tema(this.temaAsal(), false);
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service worker gagal didaftarkan:', e));
    Awan.init();
    DB.load();
    await Auth.migrate();
    window.addEventListener('hashchange', () => { if (Auth.user) Auth.user.eko ? Eko.route() : this.route(); });
    ['click', 'keydown'].forEach(e => document.addEventListener(e, () => Auth.touch(), { passive: true }));
    setInterval(() => { if (Auth.user && Auth.expired()) Auth.logout('Sesi tamat tempoh kerana tiada aktiviti.'); }, 20000);
    if (Awan.aktif) document.getElementById('app').innerHTML = '<p style="padding:24px">Menyambung ke pangkalan data awan…</p>';
    if (await Auth.restore()) this.shell(); else this.loginPage();
  },
  temaAsal() { try { return localStorage.getItem('ailibtrack_tema') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'gelap' : 'klasik'); } catch (e) { return 'klasik'; } },
  tema(t, render = true) {
    t = { light: 'klasik', dark: 'gelap' }[t] || t;
    const T = TEMA.find(x => x.id === t) || TEMA[0];
    const h = document.documentElement;
    h.dataset.theme = T.mod; h.dataset.palet = T.id;
    try { localStorage.setItem('ailibtrack_tema', T.id); } catch (e) { /* abaikan */ }
    document.querySelectorAll('.tema-pilih button').forEach(b => { const on = b.dataset.tema === T.id; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    if (render && Auth.user) this.route();
  },
  /** Lima pilihan tema (terang & gelap) sebagai butang radio. */
  pemilihTema() {
    const kini = document.documentElement.dataset.palet;
    return `<div class="tema-pilih" role="radiogroup" aria-label="Pilihan tema">${TEMA.map(t => `<button type="button" role="radio" data-tema="${t.id}" aria-checked="${t.id === kini}" class="${t.id === kini ? 'on' : ''}" onclick="App.tema('${t.id}')"><span class="sw">${t.w.map(c => `<i style="background:${c}"></i>`).join('')}</span>${t.nama}<small>${t.mod === 'dark' ? 'Gelap' : 'Terang'}</small></button>`).join('')}</div>`;
  },
  bukaTema() { UI.modal({ tajuk: 'Pilih Tema Paparan', isi: `<div class="tema-modal">${this.pemilihTema()}</div>` }); },
  /** Pemilih mod sambungan: Dalam Talian (awan) atau Luar Talian (data dalam peranti). */
  pemilihMod() {
    if (!Awan.boleh()) return '';
    const awan = Awan.aktif;
    const ket = Awan.sebab === 'tiada-internet' ? `<p class="note">${ic('wifi-off')} Tiada sambungan internet dikesan — sistem dibuka dalam Mod Luar Talian.</p>`
      : (awan && !navigator.onLine ? `<p class="note">${ic('wifi-off')} Tiada sambungan internet — pilih <b>Luar Talian</b> untuk log masuk tanpa internet.</p>` : '');
    return `<div class="login-tetapan"><b>${ic('wifi')}Mod sambungan</b>${ket}<div class="mod-sambung" role="radiogroup" aria-label="Mod sambungan">
      <button type="button" role="radio" aria-checked="${awan}" class="${awan ? 'on' : ''}" onclick="App.tukarMod('awan')"><b>${ic('cloud')}Dalam Talian</b><small>Data dikongsi PGB–GPM, AI &amp; e-mel sebenar</small></button>
      <button type="button" role="radio" aria-checked="${!awan}" class="${awan ? '' : 'on'}" onclick="App.tukarMod('tempatan')"><b>${ic('hard-drive')}Luar Talian</b><small>Tanpa internet — data dalam peranti ini</small></button>
    </div><p class="mod-ket">${awan ? 'Jika internet terputus selepas log masuk, kerja anda disimpan dalam peranti dan diselaraskan secara automatik apabila internet kembali.' : 'Data Luar Talian disimpan dalam pelayar peranti ini sahaja dan tidak dikongsi dengan pengguna lain.'}</p></div>`;
  },
  tukarMod(m) {
    if ((m === 'awan') === Awan.aktif) return;
    if (m === 'awan' && !navigator.onLine) return UI.toast('Tiada sambungan internet. Sambung ke internet dahulu untuk Mod Dalam Talian.', 'warn');
    try { localStorage.setItem('ailibtrack_sambungan', m); } catch (e) { /* abaikan */ }
    const u = new URL(location.href); u.searchParams.delete('tempatan'); u.hash = '';
    location.replace(u.toString());
  },

  loginPage(mesej) {
    this.charts.forEach(c => c.destroy()); this.charts = [];
    document.getElementById('app').innerHTML = `
    <main class="login">
      <section class="login-brand">
        <div class="brand-row">${LOGO}<b>AI-LIBTRACK</b></div>
        <h1>Pemantauan Pintar, Pengurusan Cekap, Kepimpinan Berimpak.</h1>
        <p>Sistem Pintar Pemantauan Tugas Guru Perpustakaan dan Media serta Pengurusan Pusat Sumber Sekolah.</p>
        <ul class="login-ag">
          <li>${ic('radar')}<div><b>PANTAU AI</b><span>Pemantauan & peringatan automatik</span></div></li>
          <li>${ic('folder-kanban')}<div><b>URUS AI</b><span>Pengurusan & dokumentasi PSS</span></div></li>
          <li>${ic('brain')}<div><b>STRATEGI AI</b><span>Analitik prestasi & sokongan kepimpinan</span></div></li>
        </ul>
      </section>
      <section class="login-form">
        <form id="f-login" class="card" autocomplete="on">
          <h2>Log Masuk</h2>
          ${mesej ? `<p class="note">${esc(mesej)}</p>` : ''}
          <label>E-mel<input type="email" name="emel" required autocomplete="username"></label>
          <label>Kata laluan<input type="password" name="pw" required autocomplete="current-password"></label>
          <p id="login-err" class="err" role="alert"></p>
          <button class="btn primary block" type="submit">${ic('log-in')}Log Masuk</button>
          ${Awan.aktif ? `<div class="eko-masuk"><button type="button" class="btn block" onclick="Eko.loginMurid()">${ic('backpack')}Log Masuk Murid (kod kelas + PIN)</button><a href="javascript:Eko.daftarIbuBapa()">${ic('ticket')}Ibu bapa: daftar dengan kod jemputan</a></div>` : ''}
          ${Awan.aktif ? `<p class="small muted" style="margin:6px 0 0">Guru baharu? <a href="javascript:App.daftar()">Aktifkan akaun</a> menggunakan e-mel yang didaftarkan oleh Pentadbir.</p>` : ''}
          <div class="demo-acc">
            <p><b>Akaun Data Demonstrasi</b> <small class="muted">(kata laluan: Demo@123)</small></p>
            <div class="row">
              <button type="button" class="btn sm ghost" onclick="App.isiDemo('pgb@demo.ailibtrack.my')">${ic('user-round-check')}Pengetua</button>
              <button type="button" class="btn sm ghost" onclick="App.isiDemo('gpm@demo.ailibtrack.my')">${ic('book-user')}GPM</button>
              <button type="button" class="btn sm ghost" onclick="App.isiDemo('admin@demo.ailibtrack.my')">${ic('shield')}Pentadbir</button>
              ${Awan.aktif ? `<button type="button" class="btn sm ghost" onclick="App.isiDemo('guru@demo.ailibtrack.my')">${ic('presentation')}Guru</button>
              <button type="button" class="btn sm ghost" onclick="Eko.loginMurid(true)">${ic('backpack')}Murid</button>
              <button type="button" class="btn sm ghost" onclick="App.isiDemo('ibubapa@demo.ailibtrack.my')">${ic('heart-handshake')}Ibu Bapa</button>` : ''}
            </div>
          </div>
        </form>
        ${this.pemilihMod()}
        <div class="login-tetapan"><b>${ic('palette')}Tema paparan</b>${this.pemilihTema()}</div>
      </section>
    </main>`;
    document.getElementById('f-login').onsubmit = async e => {
      e.preventDefault();
      const d = UI.data(e.target);
      const err = document.getElementById('login-err');
      err.textContent = '';
      const b = e.target.querySelector('button[type=submit]'); b.disabled = true;
      try { await Auth.login(d.emel, d.pw); if (!location.hash || Auth.user.eko) location.hash = Auth.user.eko ? '' : '#/papan-pemuka'; this.shell(); }
      catch (x) { err.textContent = x.message; }
      finally { b.disabled = false; }
    };
    UI.icons();
  },
  daftar() {
    UI.modal({ tajuk: 'Aktifkan Akaun', isi: `<div class="form"><p class="note">Gunakan e-mel yang telah didaftarkan oleh Pentadbir Sistem sekolah anda. E-mel pengesahan mungkin dihantar ke peti masuk anda.</p><label>E-mel<input type="email" name="emel" autocomplete="username"></label><label>Kata laluan baharu<input type="password" name="pw" autocomplete="new-password"></label><label>Sahkan kata laluan<input type="password" name="sah" autocomplete="new-password"></label></div>`,
      butang: [{ label: 'Aktifkan', kelas: 'primary', onClick: async (c, el) => {
        const d = UI.data(el); wajib(d, [['emel', 'E-mel'], ['pw', 'Kata laluan']]);
        Auth.semakDasar(d.pw); if (d.pw !== d.sah) throw new Error('Pengesahan kata laluan tidak sepadan.');
        const { data, error } = await Awan.sb.auth.signUp({ email: d.emel.trim().toLowerCase(), password: d.pw, options: { emailRedirectTo: location.origin + location.pathname } });
        if (error) throw new Error(/registered|exists/i.test(error.message) ? 'E-mel ini telah diaktifkan. Sila log masuk.' : error.message);
        c();
        if (data.session) { await Awan.sb.auth.signOut(); }
        App.loginPage(data.session ? 'Akaun diaktifkan. Sila log masuk.' : 'Semak e-mel anda dan klik pautan pengesahan, kemudian log masuk.');
      } }] });
  },
  isiDemo(emel) { const f = document.getElementById('f-login'); f.emel.value = emel; f.pw.value = 'Demo@123'; f.requestSubmit(); },

  shell() {
    const u = Auth.user;
    if (u.eko) return Eko.shell();
    document.body.classList.remove('eko-murid');
    const sek = DB.raw('sekolah').find(s => s.id === u.sekolah_id);
    document.getElementById('app').innerHTML = `
    <div class="shell">
      <a class="skip-link" href="javascript:void(0)" onclick="document.getElementById('view').focus()">Langkau ke kandungan utama</a>
      <header class="topbar">
        <button class="icon-btn menu-btn" onclick="document.body.classList.toggle('nav-open')" aria-label="Menu">${ic('menu')}</button>
        <a class="brand" href="#/papan-pemuka">${LOGO}<span>AI-LIBTRACK</span></a>
        <div class="school">${ic('school')}<span>${esc(sek ? sek.nama : '')}</span></div>
        <div class="top-r">
          <span class="today">${ic('calendar')}${tarikhPenuh()}</span>
          <button class="icon-btn" onclick="App.bukaTema()" aria-label="Pilih tema" title="Pilih tema">${ic('palette')}</button>
          <div class="notif-w"><button class="icon-btn" id="bell" onclick="App.notif()" aria-label="Notifikasi">${ic('bell')}<span class="dotc" id="nbadge" hidden></span></button><div id="npanel" class="npanel" hidden></div></div>
          <div class="profile"><div class="avatar">${esc(u.nama.split(' ').filter(w => !/^(encik|puan|cik|tuan|haji|hajah)$/i.test(w))[0][0] || 'U')}</div><div class="pn"><b>${esc(u.nama)}</b><small>${esc(NAMA_PERANAN[u.peranan])}</small></div></div>
          <button class="btn sm ghost" onclick="Auth.logout()">${ic('log-out')}<span class="hide-sm">Log Keluar</span></button>
        </div>
      </header>
      <nav class="sidebar" aria-label="Menu utama">
        ${NAV_KUMP.map((g, n) => (g.tajuk ? `<div class="nav-h">${n}. ${esc(g.tajuk)}</div>` : '') + g.item.map(([k, l, i]) => `<a href="#/${k}" data-r="${k}">${ic(i)}<span>${esc(l)}</span></a>`).join('')).join('')}
        <div class="side-foot">${Config.demo() ? '<span class="tag-demo">Mod Demonstrasi</span>' : '<span class="badge b-ok">Mod Produksi</span>'}${Awan.aktif ? ' <span id="awan-st" class="badge b-ok">Awan: diselaraskan</span>' : ' <span class="badge">Luar Talian: data peranti</span>'}</div>
      </nav>
      <div class="scrim" onclick="document.body.classList.remove('nav-open')"></div>
      <main class="main" id="view" tabindex="-1"></main>
    </div>`;
    this.route();
    this.refreshBadge();
    if (Awan.aktif) Awan.status(Awan.luar ? 'luar' : (Awan._st || 'ok'));
    Penjadual.mula();
  },

  parse() {
    const h = location.hash.replace(/^#\/?/, '') || 'papan-pemuka';
    let [r, qs] = h.split('?');
    r = ALIAS_LALUAN[r] || r;
    return { r: Pages[r] ? r : 'papan-pemuka', q: Object.fromEntries(new URLSearchParams(qs || '')) };
  },
  route(keepFocus) {
    if (!Auth.user) return;
    if (Auth.user.eko) return Eko.route();
    const { r, q } = this.parse();
    const view = document.getElementById('view');
    if (!view) return this.shell();
    const scroll = view.scrollTop;
    const fokus = keepFocus && document.activeElement && document.activeElement.type === 'search' ? document.activeElement.selectionStart : null;
    this.charts.forEach(c => c.destroy()); this.charts = [];
    try { view.innerHTML = Pages[r].render(q); }
    catch (e) { console.error(e); view.innerHTML = `<div class="card"><h2>Ralat memaparkan halaman</h2><p>${esc(e.message)}</p></div>`; }
    document.querySelectorAll('.sidebar a').forEach(a => a.classList.toggle('on', a.dataset.r === r));
    document.body.classList.remove('nav-open');
    UI.icons();
    if (this._last === r) view.scrollTop = scroll; else window.scrollTo(0, 0);
    this._last = r;
    if (fokus !== null) { const s = view.querySelector('input[type=search]'); if (s) { s.focus(); s.setSelectionRange(fokus, fokus); } }
    try { if (Pages[r].after) Pages[r].after(q); } catch (e) { console.error(e); }
    if (q.id && r === 'tugasan') history.replaceState(null, '', '#/tugasan');
    if (q.lewat) history.replaceState(null, '', '#/' + r);
  },
  chart(id, cfg) {
    const el = document.getElementById(id);
    if (!el || !window.Chart) return;
    Chart.defaults.color = css('--muted');
    Chart.defaults.borderColor = css('--border');
    Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";
    cfg.options = { responsive: true, maintainAspectRatio: false, animation: { duration: 500 }, ...(cfg.options || {}) };
    this.charts.push(new Chart(el, cfg));
  },
  refreshBadge() {
    const b = document.getElementById('nbadge');
    if (!b || !Auth.user) return;
    const n = Notif.mine().filter(x => !x.dibaca).length;
    b.hidden = !n; b.textContent = n > 9 ? '9+' : n;
  },
  notif() {
    const p = document.getElementById('npanel');
    if (!p.hidden) { p.hidden = true; return; }
    const N = Notif.mine().slice(0, 15);
    p.innerHTML = `<div class="np-h"><b>Notifikasi</b><button class="btn sm ghost" onclick="App.bacaSemua()">Tandakan semua dibaca</button></div>${N.length ? N.map(n => `<a class="np-i ${n.dibaca ? '' : 'unread'}" href="${esc(n.pautan || '#/papan-pemuka')}" onclick="App.baca('${n.id}')"><span class="feed-ag ag-${String(n.sumber).split(' ')[0].toLowerCase()}">${esc(n.sumber)}</span><b>${esc(n.tajuk)}</b><span>${esc(n.mesej)}</span><small>${fmtMasa(n.dicipta)}</small></a>`).join('') : '<p class="empty">Tiada notifikasi.</p>'}`;
    p.hidden = false;
    setTimeout(() => document.addEventListener('click', function tutup(e) { if (!e.target.closest('.notif-w')) { p.hidden = true; document.removeEventListener('click', tutup); } }), 0);
  },
  baca(id) { const n = DB.get('notifikasi', id); if (n) { n.dibaca = true; DB.save(); } document.getElementById('npanel').hidden = true; this.refreshBadge(); },
  bacaSemua() { Notif.mine().forEach(n => n.dibaca = true); DB.save(); this.refreshBadge(); document.getElementById('npanel').hidden = true; },
};

document.addEventListener('DOMContentLoaded', () => App.init().catch(e => {
  console.error(e);
  document.getElementById('app').innerHTML = `<p style="padding:24px">Ralat memulakan AI-LIBTRACK: ${esc(e.message)}. Pastikan aplikasi dibuka melalui pelayan web (http://localhost) dan bukan file://.</p>`;
}));
