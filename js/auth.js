'use strict';
/* AI-LIBTRACK — pengesahan identiti & kawalan akses berasaskan peranan (RBAC).
   Mod tempatan: kata laluan disimpan sebagai SHA-256(garam + kata laluan). Mod produksi: gunakan Supabase Auth. */

const KEBENARAN = {
  PGB: ['tugasan.cipta', 'tugasan.sahkan', 'eviden.semak', 'intervensi.lulus', 'laporan.lulus', 'laporan.jana', 'kpi.sahkan', 'kpi.konfig', 'kpi.isi',
    'bimbingan.urus', 'takwim.urus', 'agen.jalan', 'pantau.konfig', 'deskripsi.urus', 'failkuasa.urus', 'rubrik.isi', 'pelupusan.lulus'],
  GPM: ['tugasan.kemaskini', 'eviden.muatnaik', 'aktiviti.urus', 'nilam.urus', 'koleksi.urus', 'laporan.jana', 'bantuan.mohon', 'takwim.urus',
    'agen.jalan', 'kpi.isi', 'respons.hantar', 'failkuasa.urus', 'rubrik.isi'],
  ADMIN: ['pengguna.urus', 'sekolah.urus', 'integrasi.urus', 'keselamatan.urus', 'audit.lihat', 'agen.jalan', 'pantau.konfig'],
};
const NAMA_PERANAN = { PGB: 'Pengetua / Guru Besar', GPM: 'Guru Perpustakaan dan Media', ADMIN: 'Pentadbir Sistem', GURU: 'Guru Kelas', MURID: 'Murid', IBUBAPA: 'Ibu Bapa / Penjaga' };

const Auth = {
  SKEY: 'ailibtrack_sesi',
  user: null,
  sekolahId() { return this.user ? this.user.sekolah_id : null; },
  can(p) { return !!this.user && (KEBENARAN[this.user.peranan] || []).includes(p); },
  perlu(p) { if (!this.can(p)) throw new Error('Anda tidak mempunyai kebenaran untuk tindakan ini.'); },

  async hash(pw, salt) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pw));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  },
  garam() { return [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); },
  async setKataLaluan(u, pw) { u.salt = this.garam(); u.hash = await this.hash(pw, u.salt); delete u.kata_laluan_awal; },
  semakDasar(pw) {
    if (!pw || pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw new Error('Kata laluan mesti sekurang-kurangnya 8 aksara dan mengandungi huruf serta nombor.');
  },
  async migrate() {
    if (Awan.aktif) return;
    let ubah = false;
    for (const u of DB.raw('pengguna')) if (u.kata_laluan_awal) { await this.setKataLaluan(u, u.kata_laluan_awal); ubah = true; }
    if (ubah) DB.save();
  },

  async login(emel, pw) {
    emel = String(emel || '').trim().toLowerCase();
    if (Awan.aktif) {
      const { error } = await Awan.sb.auth.signInWithPassword({ email: emel, password: pw });
      if (error) {
        if (Awan.ralatRangkaian(error)) throw new Error('Tiada sambungan internet. Pilih "Luar Talian" di bawah untuk bekerja tanpa internet.');
        if (/confirm/i.test(error.message)) throw new Error('E-mel belum disahkan. Sila klik pautan pengesahan dalam e-mel anda.');
        if (error.status === 429 || /rate/i.test(error.message)) throw new Error('Terlalu banyak cubaan log masuk. Sila cuba semula sebentar lagi.');
        throw new Error('E-mel atau kata laluan tidak sah.');
      }
      return this.lepasLoginAwan();
    }
    const u = DB.raw('pengguna').find(x => x.emel.toLowerCase() === emel);
    const g = DB.d.global;
    if (!u || u.aktif === false) { await this.hash(pw, 'x'); throw new Error('E-mel atau kata laluan tidak sah.'); }
    if (u.kunci_hingga && Date.now() < u.kunci_hingga) {
      throw new Error(`Akaun dikunci sementara kerana terlalu banyak cubaan gagal. Cuba semula selepas ${Math.ceil((u.kunci_hingga - Date.now()) / 60000)} minit.`);
    }
    if ((await this.hash(pw, u.salt)) !== u.hash) {
      u.gagal = (u.gagal || 0) + 1;
      if (u.gagal >= g.maks_cubaan) { u.kunci_hingga = Date.now() + 15 * 60000; u.gagal = 0; Audit.log('Akaun dikunci', `${u.emel} — ${g.maks_cubaan} cubaan gagal`, u); }
      else Audit.log('Log masuk gagal', u.emel, u);
      DB.save();
      throw new Error('E-mel atau kata laluan tidak sah.');
    }
    u.gagal = 0; u.kunci_hingga = null; u.log_masuk_terakhir = new Date().toISOString();
    this.user = u;
    this.touch(true);
    Audit.log('Log masuk', `${u.emel} (${u.peranan})`);
    return u;
  },
  /** Mod awan: pautkan sesi Supabase kepada profil pengguna, muat data sekolah dan mula penyegerakan. */
  async lepasLoginAwan(pulih) {
    let p = null, error = null;
    try { ({ data: p, error } = await Awan.sb.from('profil').select('pengguna_id,sekolah_id,peranan').maybeSingle()); } catch (e) { error = e; }
    if (error && pulih && Awan.ralatRangkaian(error)) return this.pulihLuarTalian();
    if (error) { await Awan.sb.auth.signOut(); throw new Error('Gagal menyemak profil: ' + error.message); }
    if (!p) { await Awan.sb.auth.signOut(); throw new Error('Akaun ini belum didaftarkan oleh Pentadbir Sistem AI-LIBTRACK. Sila hubungi pentadbir sekolah anda.'); }
    if (PERANAN_EKO.includes(p.peranan)) {
      // Ekosistem Bacaan: tiada data pengurusan dimuatkan; akses data melalui jadual ber-RLS sahaja.
      try { this.user = await Eko.mula(p); }
      catch (e) { if (!pulih) await Awan.sb.auth.signOut(); throw e; }
      this.touch(true);
      return this.user;
    }
    try { await Awan.muat(); }
    catch (e) { if (pulih && Awan.ralatRangkaian(e)) return this.pulihLuarTalian(); throw e; }
    const u = DB.raw('pengguna').find(x => x.id === p.pengguna_id);
    if (!u || u.aktif === false) { await Awan.tamat(); throw new Error('Akaun anda tidak aktif. Sila hubungi Pentadbir Sistem.'); }
    this.user = u;
    if (!pulih) { u.log_masuk_terakhir = new Date().toISOString(); Audit.log('Log masuk', `${u.emel} (${u.peranan})`); }
    this.touch(true);
    Awan.langgan();
    Awan.simpanCache();
    return u;
  },
  /** Internet terputus semasa sesi awan: teruskan dengan salinan data dalam peranti. */
  async pulihLuarTalian() {
    const { data } = await Awan.sb.auth.getSession();
    const uid = data && data.session && data.session.user.id;
    let c = null; try { c = JSON.parse(localStorage.getItem(Awan.CKEY)); } catch (e) { /* abaikan */ }
    if (!uid || !c || !Awan.dariCache(uid)) throw new Error('Tiada sambungan internet dan tiada salinan data dalam peranti.');
    const u = DB.raw('pengguna').find(x => x.id === c.pengguna && x.aktif !== false);
    if (!u) throw new Error('Profil pengguna tidak ditemui dalam salinan peranti.');
    this.user = u;
    this.touch(true);
    setTimeout(() => UI.toast('Tiada internet — anda bekerja secara luar talian. Perubahan akan diselaraskan apabila internet kembali.', 'warn'), 300);
    return u;
  },
  touch(force) {
    if (!this.user) return;
    const s = { uid: this.user.id, tamat: Date.now() + DB.d.global.sesi_minit * 60000 };
    if (force || !this._t || Date.now() - this._t > 15000) { sessionStorage.setItem(this.SKEY, JSON.stringify(s)); this._t = Date.now(); }
  },
  async restore() {
    if (Awan.aktif) {
      try {
        const { data } = await Awan.sb.auth.getSession();
        if (!data.session) return false;
        if (this.expired()) { await Awan.sb.auth.signOut(); return false; }
        await this.lepasLoginAwan(true);
        return true;
      } catch (e) { console.error(e); return false; }
    }
    try {
      const s = JSON.parse(sessionStorage.getItem(this.SKEY));
      if (!s || Date.now() > s.tamat) return false;
      const u = DB.raw('pengguna').find(x => x.id === s.uid && x.aktif !== false);
      if (!u) return false;
      this.user = u; this.touch(true); return true;
    } catch (e) { return false; }
  },
  expired() { try { const s = JSON.parse(sessionStorage.getItem(this.SKEY)); return !s || Date.now() > s.tamat; } catch (e) { return true; } },
  logout(sebab) {
    if (this.user) Audit.log('Log keluar', sebab || 'Log keluar oleh pengguna');
    this.user = null;
    sessionStorage.removeItem(this.SKEY);
    Penjadual.henti();
    if (Awan.aktif) Awan.tamat();
    location.hash = '';
    App.loginPage(sebab);
  },
};
