'use strict';
/* AI-LIBTRACK — penyegerakan awan (Supabase).
   Cache tempatan DB.d kekal sebagai sumber pantas untuk UI; setiap perubahan dikesan (beza snapshot)
   dan dihantar ke jadual `rekod`. Perubahan pengguna lain diterima serta-merta melalui Realtime. */

function stabil(v) {
  return JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x))
    ? Object.keys(x).sort().reduce((a, key) => { a[key] = x[key]; return a; }, {}) : x);
}

const Awan = {
  aktif: false, sb: null, ch: null, snap: new Map(), _t: null, _ui: null, _sibuk: false, _lagi: false,
  sebab: '', luar: false, CKEY: 'ailibtrack_awan_cache',

  /** Konfigurasi awan tersedia (pengguna boleh memilih Dalam Talian / Luar Talian). */
  boleh() { const c = window.AILIBTRACK_AWAN; return !!(c && c.url && c.kunci); },
  pilihan() { try { return localStorage.getItem('ailibtrack_sambungan') || 'awan'; } catch (e) { return 'awan'; } },

  init() {
    const c = window.AILIBTRACK_AWAN;
    if (!this.boleh() || /[?&]tempatan\b/.test(location.search) || this.pilihan() === 'tempatan') return false;
    let cache = false; try { cache = !!localStorage.getItem(this.CKEY); } catch (e) { /* abaikan */ }
    // Tiada internet: kekal dalam mod awan hanya jika ada sesi tersimpan untuk diteruskan; jika tidak, guna Luar Talian.
    if (!window.supabase || (!navigator.onLine && !cache)) { this.sebab = 'tiada-internet'; return false; }
    if (!navigator.onLine) this.luar = true;
    if (/^sb_secret_/.test(c.kunci) || /service_role/i.test(atobSafe(c.kunci))) { console.error('Kunci rahsia dikesan dalam config.js — mod awan dimatikan.'); return false; }
    this.sb = supabase.createClient(c.url, c.kunci, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ailibtrack_awan_auth' } });
    this.aktif = true;
    window.addEventListener('offline', () => { this.luar = true; this.status('luar'); });
    window.addEventListener('online', () => this.sambungSemula());
    return true;
  },

  /* ---------- Simpanan luar talian (perubahan semasa internet terputus) ---------- */
  simpanCache() {
    clearTimeout(this._c);
    this._c = setTimeout(async () => {
      try {
        if (!Auth.user || !DB.d) return;
        const { data } = await this.sb.auth.getSession();
        const uid = data && data.session && data.session.user.id;
        if (!uid) return;
        localStorage.setItem(this.CKEY, JSON.stringify({ uid, pengguna: Auth.user.id, masa: Date.now(), d: DB.d, snap: [...this.snap] }));
      } catch (e) { console.warn('Simpanan luar talian gagal:', e); }
    }, 800);
  },
  dariCache(uid) {
    try {
      const c = JSON.parse(localStorage.getItem(this.CKEY));
      if (!c || c.uid !== uid || Date.now() - c.masa > 7 * 864e5) return false;
      DB.d = c.d; TABLES.forEach(t => { if (!Array.isArray(DB.d[t])) DB.d[t] = []; });
      this.snap = new Map(c.snap); this.luar = true;
      return true;
    } catch (e) { return false; }
  },
  buangCache() { clearTimeout(this._c); try { localStorage.removeItem(this.CKEY); } catch (e) { /* abaikan */ } },
  ralatRangkaian(e) { return !navigator.onLine || /failed to fetch|fetch failed|networkerror|network request|load failed|timeout|ERR_INTERNET/i.test(String((e && (e.message || e.name)) || e)); },

  /** Internet kembali: hantar perubahan tertunda, muat semula data terkini dan sambung semula masa nyata. */
  async sambungSemula() {
    if (!this.aktif || !Auth.user || this._sambung) return;
    this._sambung = true;
    try {
      await this.segerak(true);
      if (this._st === 'err') throw new Error('Penyegerakan belum berjaya');
      const id = Auth.user.id;
      await this.muat();
      Auth.user = DB.raw('pengguna').find(x => x.id === id) || Auth.user;
      this.luar = false;
      this.langgan();
      this.simpanCache();
      UI.toast('Sambungan internet pulih — data telah diselaraskan dengan awan.', 'ok');
      App.route();
    } catch (e) { console.warn(e); setTimeout(() => { this._sambung = false; this.sambungSemula(); }, 8000); return; }
    this._sambung = false;
  },
  k(t, id) { return t + '\u0001' + id; },
  sekolahBaris(t, r) { return r.sekolah_id || (t === 'sekolah' ? r.id : null); },

  kosong() {
    const d = { versi: 1, global: { sesi_minit: 30, maks_cubaan: 5 } };
    try { Object.assign(d.global, JSON.parse(localStorage.getItem('ailibtrack_global')) || {}); } catch (e) { /* abaikan */ }
    TABLES.forEach(t => { d[t] = []; });
    return d;
  },

  /** Muat semua rekod yang dibenarkan RLS (sekolah sendiri) ke dalam cache. */
  async muat() {
    const d = this.kosong();
    this.snap.clear();
    for (let dari = 0; ; dari += 1000) {
      const { data, error } = await this.sb.from('rekod').select('jadual,id,data').order('jadual').order('id').range(dari, dari + 999);
      if (error) throw new Error('Gagal memuatkan data awan: ' + error.message);
      for (const x of data) {
        if (!d[x.jadual]) continue;
        d[x.jadual].push(x.data);
        this.snap.set(this.k(x.jadual, x.id), stabil(x.data));
      }
      if (data.length < 1000) break;
    }
    DB.d = d;
  },

  jadual() { clearTimeout(this._t); this._t = setTimeout(() => this.segerak(), 350); this.simpanCache(); },

  async upsert(rows) {
    if (!rows.length) return [];
    const { error } = await this.sb.from('rekod').upsert(rows);
    if (!error) return [];
    if (!error.code) throw error; // ralat rangkaian — cuba semula kemudian
    // Satu baris ditolak (contoh: tiada kebenaran) — hantar satu demi satu supaya baris lain tidak tersekat.
    const ditolak = [];
    for (const r of rows) {
      const { error: e } = await this.sb.from('rekod').upsert(r);
      if (e) { if (!e.code) throw e; ditolak.push({ r, e }); }
    }
    return ditolak;
  },

  async segerak(paksa) {
    if (!this.aktif || (!Auth.user && !paksa) || (Auth.user && Auth.user.eko)) return;
    if (this._sibuk) { this._lagi = true; return; }
    this._sibuk = true;
    this.status('sync');
    try {
      const naik = [], ada = new Set(), baru = new Map();
      const masa = new Date().toISOString();
      for (const t of TABLES) for (const r of DB.d[t] || []) {
        if (!r || r.id == null) continue;
        const key = this.k(t, String(r.id)); ada.add(key);
        const s = stabil(r);
        if (this.snap.get(key) !== s) { naik.push({ jadual: t, id: String(r.id), sekolah_id: this.sekolahBaris(t, r), data: r, dikemaskini: masa }); baru.set(key, s); }
      }
      const buang = [...this.snap.keys()].filter(key => !ada.has(key));
      let ditolak = [];
      for (let i = 0; i < naik.length; i += 400) ditolak = ditolak.concat(await this.upsert(naik.slice(i, i + 400)));
      for (const [key, s] of baru) this.snap.set(key, s);
      const ikut = {};
      buang.forEach(key => { const [t, id] = key.split('\u0001'); (ikut[t] = ikut[t] || []).push(id); });
      for (const [t, ids] of Object.entries(ikut)) {
        for (let i = 0; i < ids.length; i += 200) {
          const { error } = await this.sb.from('rekod').delete().eq('jadual', t).in('id', ids.slice(i, i + 200));
          if (error) throw error;
        }
        ids.forEach(id => this.snap.delete(this.k(t, id)));
      }
      if (ditolak.length) {
        console.warn('Rekod ditolak oleh pelayan:', ditolak);
        UI.toast(`${ditolak.length} perubahan tidak disimpan ke awan kerana tiada kebenaran.`, 'warn');
      }
      this.status('ok');
      this.simpanCache();
    } catch (e) {
      console.error(e);
      this.status(this.ralatRangkaian(e) ? 'luar' : 'err', e.message);
      clearTimeout(this._t); this._t = setTimeout(() => this.segerak(), 5000);
    } finally {
      this._sibuk = false;
      if (this._lagi) { this._lagi = false; this.jadual(); }
    }
  },

  /** Langgan perubahan masa nyata (RLS memastikan hanya data sekolah sendiri diterima). */
  langgan() {
    this.henti();
    this.ch = this.sb.channel('rekod-' + Auth.sekolahId())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rekod' }, p => this.terima(p))
      .subscribe(st => { if (st === 'SUBSCRIBED') this.status('ok'); else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') this.status('err', 'Sambungan masa nyata terputus'); });
  },
  henti() { if (this.ch) { this.sb.removeChannel(this.ch); this.ch = null; } },

  terima(p) {
    if (!DB.d) return;
    const t = (p.new && p.new.jadual) || (p.old && p.old.jadual);
    if (!t || !DB.d[t]) return;
    if (p.eventType === 'DELETE') {
      const id = String(p.old.id), key = this.k(t, id);
      if (!this.snap.has(key)) return;
      DB.d[t] = DB.d[t].filter(r => String(r.id) !== id);
      this.snap.delete(key);
    } else {
      const r = p.new.data, key = this.k(t, String(r.id)), s = stabil(r);
      if (this.snap.get(key) === s) return; // gema perubahan sendiri
      const ada = DB.d[t].find(x => String(x.id) === String(r.id));
      if (ada) { Object.keys(ada).forEach(x => { if (!(x in r)) delete ada[x]; }); Object.assign(ada, r); }
      else DB.d[t].push(r);
      this.snap.set(key, s);
      if (t === 'pengguna' && Auth.user && ada === Auth.user && Auth.user.aktif === false) return Auth.logout('Akaun anda telah dinyahaktifkan oleh Pentadbir.');
    }
    this.simpanCache();
    this.segarUI();
  },

  /** Kemas kini paparan tanpa mengganggu pengguna yang sedang menaip atau membuka tetingkap. */
  segarUI() {
    clearTimeout(this._ui);
    this._ui = setTimeout(() => {
      if (!Auth.user) return;
      App.refreshBadge();
      const a = document.activeElement;
      const sibuk = document.getElementById('modal-root').children.length || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.closest('#view'));
      if (!sibuk) App.route();
    }, 600);
  },

  status(s, msg) {
    this._st = s;
    const el = document.getElementById('awan-st');
    if (!el) return;
    if (s === 'ok' && this.luar) s = 'luar';
    const L = { ok: ['Awan: diselaraskan', 'b-ok'], sync: ['Awan: menyimpan…', 'b-info'], err: ['Awan: ralat — cuba semula', 'b-warn'], luar: ['Luar talian: disimpan dalam peranti', 'b-warn'] }[s] || ['Awan', ''];
    el.className = 'badge ' + L[1]; el.textContent = L[0]; el.title = msg || '';
  },

  /** Simpan perubahan tertunda dan tamatkan sesi awan. */
  async tamat() {
    clearTimeout(this._t);
    try { await this.segerak(true); } catch (e) { /* abaikan */ }
    this.henti();
    this.buangCache();
    await this.sb.auth.signOut().catch(() => {});
    this.snap.clear();
    DB.d = this.kosong();
  },
};
