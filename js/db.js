'use strict';
/* AI-LIBTRACK — lapisan data tempatan (mod demonstrasi / luar talian).
   Struktur jadual sepadan dengan supabase/schema.sql supaya boleh dipindahkan ke Supabase PostgreSQL. */

const TABLES = [
  'sekolah', 'pengguna', 'peranan_pengguna', 'tugasan', 'kemajuan_tugasan', 'perancangan', 'aktiviti_pss', 'koleksi',
  'pinjaman', 'program_nilam', 'eviden', 'semakan_eviden', 'domain_kpi', 'indikator_kpi', 'skor_kpi', 'peringatan',
  'persetujuan_notifikasi', 'respons_whatsapp', 'sesi_bimbingan', 'intervensi', 'aktiviti_agen', 'log_audit',
  // jadual sokongan
  'notifikasi', 'isu', 'laporan', 'peristiwa', 'tetapan',
  // modul 4 bahagian (Pengurusan, Organisasi Bahan, Galakan Membaca, Literasi Maklumat)
  'deskripsi_tugas', 'fail_kuasa', 'rubrik_pss', 'pelupusan', 'koleksi_ddc', 'proses_teknik', 'perolehan',
  'anugerah_nilam', 'teknik_bacaan', 'kelas_maklumat',
];
const JADUAL_BAHARU = ['deskripsi_tugas', 'fail_kuasa', 'rubrik_pss', 'pelupusan', 'koleksi_ddc', 'proses_teknik', 'perolehan', 'anugerah_nilam', 'teknik_bacaan', 'kelas_maklumat'];
const PREFIX = {
  tugasan: 'T', kemajuan_tugasan: 'KT', perancangan: 'PR', aktiviti_pss: 'AK', koleksi: 'KO', pinjaman: 'PJ', program_nilam: 'NL',
  eviden: 'EV', semakan_eviden: 'SE', indikator_kpi: 'IN', skor_kpi: 'SK', peringatan: 'PG', persetujuan_notifikasi: 'PN',
  respons_whatsapp: 'RW', sesi_bimbingan: 'SB', intervensi: 'IV', aktiviti_agen: 'AG', log_audit: 'LA', notifikasi: 'NF',
  isu: 'IS', laporan: 'LP', peristiwa: 'PE', tetapan: 'TP', pengguna: 'U', sekolah: 'SEK',
  deskripsi_tugas: 'DT', fail_kuasa: 'FK', rubrik_pss: 'RB', pelupusan: 'PL', koleksi_ddc: 'DDC', proses_teknik: 'PT', perolehan: 'PO',
  anugerah_nilam: 'AN', teknik_bacaan: 'TB', kelas_maklumat: 'KM',
};

const DB = {
  KEY: 'ailibtrack_db_v1',
  d: null,
  load() {
    if (Awan.aktif) { if (!this.d) this.d = Awan.kosong(); return; }
    try { this.d = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { this.d = null; }
    if (!this.d || !this.d.versi) { this.d = Seed.build(); this.save(); }
    TABLES.forEach(t => { if (!Array.isArray(this.d[t])) this.d[t] = []; });
    if (!this.d.global) this.d.global = { sesi_minit: 30, maks_cubaan: 5 };
    if ((this.d.versi || 1) < 2) { // naik taraf: isi Data Demonstrasi bagi modul baharu
      const s = Seed.build();
      JADUAL_BAHARU.forEach(t => { if (!this.d[t].length) this.d[t] = s[t]; });
      this.d.versi = 2; this.save();
    }
    if (this.d.versi < 3) { // naik taraf: sejarah NILAM 6 bulan
      const ada = new Set(this.d.program_nilam.map(n => n.id));
      this.d.program_nilam.push(...Seed.build().program_nilam.filter(n => n.id.startsWith('NL-H') && !ada.has(n.id)));
      this.d.versi = 3; this.save();
    }
  },
  save() {
    if (Awan.aktif) {
      try { localStorage.setItem('ailibtrack_global', JSON.stringify(this.d.global)); } catch (e) { /* abaikan */ }
      return Awan.jadual();
    }
    try { localStorage.setItem(this.KEY, JSON.stringify(this.d)); }
    catch (e) { UI.toast('Storan pelayar penuh — sila eksport sandaran dan kosongkan log lama.', 'err'); }
  },
  reset() { localStorage.removeItem(this.KEY); this.d = null; this.load(); },
  uid(p) { return `${p}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`; },
  raw(t) { return this.d[t]; },
  /** Pertanyaan berskop sekolah: pengguna hanya melihat data sekolah sendiri. */
  q(t, fn) {
    const s = Auth.sekolahId();
    return this.d[t].filter(r => (!('sekolah_id' in r) || r.sekolah_id === s) && (!fn || fn(r)));
  },
  get(t, id) { return this.q(t, r => r.id === id)[0] || null; },
  insert(t, row) {
    const r = { id: row.id || this.uid(PREFIX[t] || t.slice(0, 3).toUpperCase()), sekolah_id: Auth.sekolahId(), dicipta: new Date().toISOString(), ...row };
    if (Simulasi.aktif) r.simulasi = true;
    this.d[t].push(r);
    this.save();
    return r;
  },
  update(t, id, patch) {
    const r = this.get(t, id);
    if (!r) throw new Error('Rekod tidak ditemui atau anda tiada akses kepada rekod ini.');
    Object.assign(r, patch, { dikemaskini: new Date().toISOString() });
    this.save();
    return r;
  },
  remove(t, id) {
    const r = this.get(t, id);
    if (!r) return;
    this.d[t] = this.d[t].filter(x => x !== r);
    this.save();
  },
};

const Config = {
  DEFAULT: {
    mod: 'demo', backend_url: '', anon_key: '', wa_aktif: false, emel_aktif: false, wa_templat: 'peringatan_tugasan_gpm',
    emel_pengirim: 'noreply@sekolah.edu.my', had_harian: 15, auto_pantau: true, pantau_terakhir: null, urus_terakhir: null,
    ambang: { cemerlang: 85, baik: 70, sederhana: 50 },
  },
  get() {
    let c = DB.q('tetapan')[0];
    if (!c) c = DB.insert('tetapan', JSON.parse(JSON.stringify(this.DEFAULT)));
    return c;
  },
  set(p) { DB.update('tetapan', this.get().id, p); },
  demo() { return this.get().mod !== 'produksi'; },
};

const Audit = {
  log(tindakan, butiran = '', u) {
    u = u || Auth.user;
    DB.d.log_audit.push({
      id: DB.uid('LA'), sekolah_id: u ? u.sekolah_id : null, pengguna_id: u ? u.id : 'sistem', nama: u ? u.nama : 'Sistem',
      peranan: u ? u.peranan : '-', tindakan, butiran: String(butiran).slice(0, 500), masa: new Date().toISOString(), simulasi: Simulasi.aktif || undefined,
    });
    if (DB.d.log_audit.length > 2000) DB.d.log_audit.splice(0, DB.d.log_audit.length - 2000);
    DB.save();
  },
};

const Notif = {
  add({ peranan, pengguna_id, tajuk, mesej, sumber = 'Sistem', pautan = '' }) {
    return DB.insert('notifikasi', { peranan: peranan || null, pengguna_id: pengguna_id || null, tajuk, mesej, sumber, pautan, dibaca: false });
  },
  mine() {
    const u = Auth.user;
    return DB.q('notifikasi', n => n.pengguna_id === u.id || (n.peranan && n.peranan === u.peranan)).sort((a, b) => b.dicipta.localeCompare(a.dicipta));
  },
};

/* Penyimpanan fail eviden dalam IndexedDB (fail tidak dihantar ke mana-mana pelayan dalam mod demonstrasi). */
const FileStore = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('ailibtrack_fail', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('fail');
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('fail', mode);
      const req = fn(t.objectStore('fail'));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
    });
  },
  put(id, blob) { return this.tx('readwrite', s => s.put(blob, id)); },
  get(id) { return this.tx('readonly', s => s.get(id)); },
  del(id) { return this.tx('readwrite', s => s.delete(id)); },
};

/* Pengiraan berkaitan tugasan */
const Tugas = {
  aktif(t) { return !['Selesai dan Disahkan', 'Menunggu Pengesahan'].includes(t.status); },
  lewat(t) { if (!this.aktif(t)) return 0; const d = bezaHari(t.tarikh_akhir, hariIni()); return d > 0 ? d : 0; },
  baki(t) { return bezaHari(hariIni(), t.tarikh_akhir); },
  tertangguh() { return DB.q('tugasan', t => this.lewat(t) > 0); },
  gpm() { return DB.q('pengguna', u => u.peranan === 'GPM' && u.aktif !== false); },
  pgb() { return DB.q('pengguna', u => u.peranan === 'PGB' && u.aktif !== false); },
};
function namaPengguna(id) { const u = DB.raw('pengguna').find(x => x.id === id); return u ? u.nama : '—'; }
