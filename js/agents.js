'use strict';
/* AI-LIBTRACK — Tiga Agentic AI (PANTAU, URUS, STRATEGI), bas peristiwa, pendaftaran alat, penjadual dan simulasi multi-agen.
   Agen bersifat deterministik & berasaskan data: setiap keputusan merujuk rekod sebenar dan tidak mereka-reka fakta.
   Setiap tindakan direkod dalam aktiviti_agen (identiti, masa, sebab, data, keputusan, status kelulusan, ralat). */

const Simulasi = { aktif: false };

/* ---------- Log tindakan agen & pemanggilan alat ---------- */
function logAgen(agen, alat, { sebab, data, keputusan, kelulusan = 'Tidak Perlu', ralat = null }) {
  return DB.insert('aktiviti_agen', { agen, alat, masa: new Date().toISOString(), sebab, data_digunakan: data, keputusan, status_kelulusan: kelulusan, ralat });
}
async function guna(agen, alat, sebab, fn) {
  try { return await fn(); }
  catch (e) {
    logAgen(agen, alat, { sebab, data: '-', keputusan: 'Gagal', ralat: e.message || String(e) });
    throw e;
  }
}

/* ---------- Bas peristiwa (event-driven coordination) ---------- */
const Bus = {
  h: {},
  senyap: false,
  on(e, f) { (this.h[e] = this.h[e] || []).push(f); },
  async emit(e, p) {
    DB.insert('peristiwa', { jenis: e, data: JSON.stringify(p), masa: new Date().toISOString() });
    if (this.senyap) return;
    for (const f of this.h[e] || []) {
      try { await f(p); } catch (err) { logAgen('Sistem', 'bas_peristiwa', { sebab: `Pemprosesan peristiwa ${e}`, data: JSON.stringify(p), keputusan: 'Ralat', ralat: err.message }); }
    }
  },
};

/* ---------- Saluran notifikasi (WhatsApp melalui Twilio / E-mel) ---------- */
const Notifier = {
  async send({ saluran, penerima, tugasan, peringkat, mesej, subjek }) {
    const cfg = Config.get();
    const kunci_unik = `${tugasan ? tugasan.id : '-'}:${peringkat}:${saluran}`;
    const rec = {
      tugasan_id: tugasan ? tugasan.id : null, peringkat, saluran, penerima_id: penerima.id,
      penerima: saluran === 'whatsapp' ? sembunyiTel(penerima.telefon) : sembunyiEmel(penerima.emel), mesej, subjek: subjek || '', masa: new Date().toISOString(), kunci_unik,
    };
    // 1. Pencegahan mesej berulang
    if (DB.q('peringatan', p => p.kunci_unik === kunci_unik && !String(p.status).startsWith('GAGAL') && !p.simulasi === !Simulasi.aktif).length) {
      return null;
    }
    // 2. Rekod persetujuan penerima
    const setuju = DB.q('persetujuan_notifikasi', r => r.pengguna_id === penerima.id && r.saluran === saluran && r.setuju).length;
    if (!setuju) return DB.insert('peringatan', { ...rec, status: 'DISEKAT: Tiada persetujuan penerima' });
    // 3. Had penggunaan harian setiap penerima
    const hari = hariIni();
    const kiraan = DB.q('peringatan', p => p.penerima_id === penerima.id && p.masa.slice(0, 10) === hari && /DIHANTAR|SIMULASI/.test(p.status)).length;
    if (kiraan >= cfg.had_harian) return DB.insert('peringatan', { ...rec, status: 'DISEKAT: Had harian dicapai' });
    // 4. Penghantaran: hanya melalui backend (kunci API disimpan di pelayan). Mod demonstrasi tidak menghantar mesej sebenar.
    const aktif = cfg.mod === 'produksi' && (Awan.aktif || cfg.backend_url) && (saluran === 'whatsapp' ? cfg.wa_aktif : cfg.emel_aktif) && !Simulasi.aktif;
    if (!aktif) return DB.insert('peringatan', { ...rec, status: 'SIMULASI — tidak dihantar' });
    const row = DB.insert('peringatan', { ...rec, status: 'MENGHANTAR' });
    if (Awan.aktif) {
      // Mod awan: penghantaran sebenar melalui Edge Function hantar-notifikasi (kunci API di pelayan).
      try {
        const j = await Penghantar.hantar({ saluran, penerima_id: penerima.id, subjek: subjek || `[AI-LIBTRACK] ${tugasan ? tugasan.nama : 'Notifikasi'}`, mesej, kunci_unik });
        DB.update('peringatan', row.id, { status: 'DIHANTAR', id_mesej_luar: j.id_mesej || null, cubaan: 1 });
      } catch (e) {
        DB.update('peringatan', row.id, { status: e.status === 'PENDUA' ? 'DIHANTAR (pendua dihalang pelayan)' : e.status === 'DISEKAT' ? 'DISEKAT: ' + e.message : 'GAGAL', ralat: e.message, cubaan: 1 });
      }
      return row;
    }
    let ralat = '';
    for (let cubaan = 1; cubaan <= 3; cubaan++) {
      try {
        const res = await fetch(cfg.backend_url.replace(/\/$/, '') + '/hantar-peringatan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(cfg.anon_key ? { Authorization: 'Bearer ' + cfg.anon_key, apikey: cfg.anon_key } : {}) },
          body: JSON.stringify({ peringatan_id: row.id, tugasan_id: rec.tugasan_id, saluran, penerima_id: penerima.id, peringkat, kunci_unik, templat: cfg.wa_templat }),
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.ralat || `HTTP ${res.status}`);
        DB.update('peringatan', row.id, { status: 'DIHANTAR', id_mesej_luar: j.id_mesej || null, cubaan });
        return row;
      } catch (e) {
        ralat = e.message;
        await new Promise(r => setTimeout(r, 800 * cubaan));
      }
    }
    DB.update('peringatan', row.id, { status: 'GAGAL', ralat, cubaan: 3 });
    return row;
  },
};

/* Penghantar sebenar (mod awan) — memanggil Edge Function hantar-notifikasi. */
const Penghantar = {
  async hantar(body) {
    const { data: s } = await Awan.sb.auth.getSession();
    if (!s.session) throw new Error('Sesi tamat.');
    const c = window.AILIBTRACK_AWAN;
    let r;
    try {
      r = await fetch(`${c.url}/functions/v1/hantar-notifikasi`, {
        method: 'POST', signal: AbortSignal.timeout(30000),
        headers: { 'Content-Type': 'application/json', apikey: c.kunci, Authorization: 'Bearer ' + s.session.access_token },
        body: JSON.stringify(body),
      });
    } catch (e) { throw new Error('Pelayan notifikasi tidak dapat dicapai.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.ralat || `HTTP ${r.status}`); e.status = j.status; throw e; }
    return j;
  },
};

/* =====================================================================
   AGENTIC AI 1: PANTAU AI — Pemantauan & Peringatan Automatik
   ===================================================================== */
const PERINGKAT = [
  { kod: 'AWAL', nama: '3 hari sebelum tarikh akhir', min: -3, max: -1, saluran: ['emel'], pgb: false, tindakan: 'E-mel peringatan awal kepada GPM' },
  { kod: 'HARI_AKHIR', nama: 'Pada tarikh akhir', min: 0, max: 2, saluran: ['whatsapp', 'emel'], pgb: false, tindakan: 'WhatsApp dan e-mel kepada GPM' },
  { kod: 'LEWAT3', nama: 'Lewat 3 hari', min: 3, max: 6, saluran: ['whatsapp'], pgb: false, tindakan: 'WhatsApp peringatan susulan' },
  { kod: 'LEWAT7', nama: 'Lewat 7 hari', min: 7, max: 13, saluran: ['whatsapp', 'emel'], pgb: true, tindakan: 'WhatsApp dan e-mel kepada GPM; notifikasi kepada PGB' },
  { kod: 'LEWAT14', nama: 'Lewat 14 hari', min: 14, max: Infinity, saluran: [], pgb: true, intervensi: true, tindakan: 'Laporan kelewatan, maklumkan PGB, cadangan intervensi (teguran rasmi hanya selepas kelulusan PGB)' },
];
const NAMA_PERINGKAT = Object.fromEntries(PERINGKAT.map(p => [p.kod, p.nama]));

const PANTAU = {
  nama: 'PANTAU AI',
  peranan: 'Agen Pemantauan dan Peringatan Automatik',
  alat: ['imbas_tugasan', 'kira_kelewatan', 'hantar_whatsapp', 'hantar_emel', 'terima_respons', 'maklum_pgb', 'semak_isu', 'jadual_susulan', 'ringkasan_mingguan'],
  peringkat(hariLewat) { return PERINGKAT.find(p => hariLewat >= p.min && hariLewat <= p.max) || null; },
  statusLewat(t) {
    const d = bezaHari(t.tarikh_akhir, hariIni());
    return d > 0 ? `${d} hari` : d === 0 ? 'Tarikh akhir hari ini' : `Belum lewat (${-d} hari lagi)`;
  },
  pautan(t) { return `${location.origin}${location.pathname}#/tugasan?id=${t.id}`; },
  mesejWA(t) {
    return `Assalamualaikum dan salam sejahtera.

*PERINGATAN AUTOMATIK AI-LIBTRACK*

Tuan/Puan,

Dimaklumkan bahawa tugasan berikut masih belum diselesaikan:

Nama Tugasan: ${t.nama}
Tarikh Akhir: ${fmtT(t.tarikh_akhir)}
Status: ${t.status}
Tempoh Kelewatan: ${this.statusLewat(t)}

Mohon tuan/puan mengemas kini status tugasan melalui sistem AI-LIBTRACK.

Sila pilih maklum balas:
1. SELESAI
2. DALAM PROSES
3. PERLU BANTUAN

Terima kasih atas kerjasama tuan/puan.

PANTAU AI
Sistem AI-LIBTRACK`;
  },
  emel(t, gpm, pk) {
    return {
      subjek: `[AI-LIBTRACK] Peringatan Tugasan: ${t.nama}`,
      mesej: `Tuan/Puan ${gpm.nama},

Adalah dimaklumkan bahawa tugasan di bawah tanggungjawab tuan/puan memerlukan perhatian (${NAMA_PERINGKAT[pk]}).

  ID Tugasan      : ${t.id}
  Nama Tugasan    : ${t.nama}
  Tarikh Akhir    : ${fmtT(t.tarikh_akhir)}
  Status Semasa   : ${t.status} (${t.kemajuan}%)
  Tempoh Kelewatan: ${this.statusLewat(t)}

Sila kemas kini status tugasan melalui pautan selamat berikut (log masuk diperlukan):
${this.pautan(t)}

Sekian, terima kasih.

PANTAU AI
Sistem AI-LIBTRACK
(E-mel ini dijana secara automatik. Sila jangan balas e-mel ini.)`,
    };
  },

  async kirimPeringkat(t, pk, sebab) {
    const gpm = DB.raw('pengguna').find(u => u.id === t.pegawai_id);
    const hasil = [];
    if (!gpm) { logAgen(this.nama, 'kira_kelewatan', { sebab, data: `tugasan ${t.id}`, keputusan: 'Tiada pegawai bertanggungjawab', ralat: 'pegawai_id tidak sah' }); return hasil; }
    for (const saluran of pk.saluran) {
      const isi = saluran === 'whatsapp' ? { mesej: this.mesejWA(t) } : this.emel(t, gpm, pk.kod);
      const r = await guna(this.nama, saluran === 'whatsapp' ? 'hantar_whatsapp' : 'hantar_emel', sebab,
        () => Notifier.send({ saluran, penerima: gpm, tugasan: t, peringkat: pk.kod, ...isi }));
      if (r) hasil.push(r);
    }
    if (pk.pgb) {
      Notif.add({ peranan: 'PGB', tajuk: pk.intervensi ? 'Tugasan kritikal: lewat ≥ 14 hari' : 'Tugasan lewat 7 hari', mesej: `"${t.nama}" lewat ${Tugas.lewat(t)} hari (${t.status}, ${t.kemajuan}%).`, sumber: this.nama, pautan: `#/tugasan?id=${t.id}` });
    }
    if (pk.intervensi) {
      const lap = DB.insert('peringatan', {
        tugasan_id: t.id, peringkat: pk.kod, saluran: 'sistem', penerima_id: 'PGB', penerima: 'PGB (dalam sistem)', masa: new Date().toISOString(),
        kunci_unik: `${t.id}:${pk.kod}:sistem`, status: 'LAPORAN KELEWATAN DIJANA',
        mesej: `Laporan kelewatan: "${t.nama}" lewat ${Tugas.lewat(t)} hari. Kemajuan ${t.kemajuan}%. Catatan GPM: ${t.catatan_gpm || 'tiada sebab direkodkan'}. Peringatan terdahulu: ${DB.q('peringatan', p => p.tugasan_id === t.id).length}. Teguran rasmi TIDAK dihantar tanpa kelulusan PGB.`,
      });
      hasil.push(lap);
      await Bus.emit('tugasan.kritikal', { tugasan_id: t.id });
    }
    return hasil;
  },

  async imbas({ sebab = 'Imbasan manual', hanya } = {}) {
    const semua = DB.q('tugasan', t => !hanya || t.id === hanya);
    const hari = hariIni();
    let dikesan = 0, dihentikan = 0;
    const jana = [];
    for (const t of semua) {
      if (!Tugas.aktif(t)) { dihentikan++; continue; } // Selesai/menunggu pengesahan: peringatan dihentikan
      const d = bezaHari(t.tarikh_akhir, hari);
      if (d > 0) dikesan++;
      const pk = this.peringkat(d);
      if (!pk) continue;
      if (DB.q('peringatan', p => p.tugasan_id === t.id && p.peringkat === pk.kod && !String(p.status).startsWith('GAGAL') && !p.simulasi === !Simulasi.aktif).length) continue;
      const r = await this.kirimPeringkat(t, pk, `${sebab}: ${t.id} berada pada peringkat "${pk.nama}"`);
      jana.push(...r);
    }
    await this.semakSusulan();
    if (!hanya && !Simulasi.aktif) Config.set({ pantau_terakhir: hari });
    logAgen(this.nama, 'imbas_tugasan', {
      sebab, data: `${semua.length} tugasan; tarikh semasa ${fmtT(hari)}`,
      keputusan: `${dikesan} tugasan tertangguh dikesan; ${jana.length} peringatan/laporan baharu dijana; ${dihentikan} tugasan selesai/menunggu pengesahan (peringatan dihentikan).`,
    });
    return { dikesan, jana, dihentikan };
  },

  async semakIsu({ isu_id }) {
    const isu = DB.get('isu', isu_id);
    if (!isu) return;
    const t = isu.tugasan_id && DB.get('tugasan', isu.tugasan_id);
    if (!t) {
      Notif.add({ peranan: 'GPM', tajuk: 'Dokumentasi belum lengkap', mesej: isu.butiran.join('; '), sumber: this.nama, pautan: (a => '#/' + (a && bidangAktiviti(a) === 'Literasi Maklumat' ? 'literasi' : 'galakan'))(isu.aktiviti_id && DB.get('aktiviti_pss', isu.aktiviti_id)) });
      logAgen(this.nama, 'semak_isu', { sebab: `Isu ${isu.id} daripada URUS AI`, data: `isu ${isu.id}`, keputusan: 'Tiada tugasan berkaitan; GPM dimaklumkan melalui notifikasi sistem.' });
      return;
    }
    const d = bezaHari(t.tarikh_akhir, hariIni());
    if (d <= 0 || !Tugas.aktif(t)) {
      logAgen(this.nama, 'semak_isu', { sebab: `Isu ${isu.id} daripada URUS AI`, data: `tugasan ${t.id}, tarikh akhir ${t.tarikh_akhir}`, keputusan: `Tugasan masih dalam tempoh (${this.statusLewat(t)}). Tiada peringatan diperlukan.` });
      return;
    }
    const r = await this.imbas({ sebab: `Susulan isu ${isu.id}`, hanya: t.id });
    logAgen(this.nama, 'semak_isu', { sebab: `Isu ${isu.id} daripada URUS AI`, data: `tugasan ${t.id} lewat ${d} hari`, keputusan: r.jana.length ? `${r.jana.length} peringatan dijana melalui saluran dibenarkan.` : 'Peringatan peringkat semasa telah dihantar sebelum ini (tiada pendua).' });
  },

  async terimaRespons(tugasan_id, respons, { catatan = '', anggaran = '', sumber = 'whatsapp', peringatan_id = null } = {}) {
    const t = DB.get('tugasan', tugasan_id);
    if (!t) throw new Error('Tugasan tidak ditemui.');
    if (!Simulasi.aktif && Auth.user.id !== t.pegawai_id) throw new Error('Pengesahan identiti gagal: hanya pegawai bertanggungjawab boleh menghantar respons.');
    const r = DB.insert('respons_whatsapp', { tugasan_id, peringatan_id, respons, catatan, anggaran_siap: anggaran || null, pengguna_id: t.pegawai_id, saluran: sumber, masa: new Date().toISOString() });
    let keputusan = '';
    if (respons === 'SELESAI') {
      DB.update('tugasan', t.id, { status: 'Menunggu Pengesahan', kemajuan: 100, tarikh_dihantar: hariIni() });
      DB.insert('kemajuan_tugasan', { tugasan_id: t.id, kemajuan: 100, status: 'Menunggu Pengesahan', catatan: 'Dilaporkan SELESAI melalui respons peringatan. ' + catatan, oleh: t.pegawai_id, masa: new Date().toISOString() });
      const ev = DB.q('eviden', e => e.tugasan_id === t.id).length;
      if (!ev) Notif.add({ pengguna_id: t.pegawai_id, tajuk: 'Eviden diperlukan', mesej: `Sila muat naik eviden bagi "${t.nama}" untuk pengesahan PGB.`, sumber: this.nama, pautan: '#/eviden' });
      Notif.add({ peranan: 'PGB', tajuk: 'Tugasan menunggu pengesahan', mesej: `GPM melaporkan "${t.nama}" SELESAI. Pengesahan PGB diperlukan.`, sumber: this.nama, pautan: `#/tugasan?id=${t.id}` });
      keputusan = `Status dilaporkan direkod; tugasan menunggu pengesahan PGB${ev ? '' : '; eviden diminta'}. PANTAU AI tidak mengesahkan penyelesaian.`;
    } else if (respons === 'DALAM PROSES') {
      DB.insert('kemajuan_tugasan', { tugasan_id: t.id, kemajuan: t.kemajuan, status: t.status, catatan: 'Respons: DALAM PROSES. ' + catatan + (anggaran ? ` Anggaran siap: ${fmtT(anggaran)}.` : ''), oleh: t.pegawai_id, masa: new Date().toISOString() });
      if (anggaran) DB.update('tugasan', t.id, { anggaran_siap: anggaran });
      else Notif.add({ pengguna_id: t.pegawai_id, tajuk: 'Anggaran tarikh siap', mesej: `Sila nyatakan anggaran tarikh siap bagi "${t.nama}".`, sumber: this.nama, pautan: `#/tugasan?id=${t.id}` });
      keputusan = 'Kemajuan direkod' + (anggaran ? `; anggaran siap ${fmtT(anggaran)}.` : '; anggaran tarikh siap diminta.');
    } else if (respons === 'PERLU BANTUAN') {
      DB.insert('sesi_bimbingan', { tugasan_id: t.id, intervensi_id: null, perkara: catatan || `Bantuan diperlukan bagi "${t.nama}"`, objektif: '', tarikh: null, status: 'Permohonan Baharu', hasil: '', dimohon_oleh: t.pegawai_id });
      Notif.add({ peranan: 'PGB', tajuk: 'Permohonan bantuan GPM', mesej: `GPM memohon bantuan bagi "${t.nama}". ${catatan}`, sumber: this.nama, pautan: '#/bimbingan' });
      keputusan = 'Rekod permohonan bantuan dibuka; PGB dimaklumkan; sesi bimbingan dicadangkan.';
      await Bus.emit('respons.perlu_bantuan', { tugasan_id: t.id, respons_id: r.id });
    }
    logAgen(this.nama, 'terima_respons', { sebab: `Respons GPM: ${respons}`, data: `tugasan ${t.id}; respons ${r.id}`, keputusan, kelulusan: respons === 'SELESAI' ? 'Menunggu Pengesahan PGB' : 'Tidak Perlu' });
    Audit.log('Respons peringatan', `${t.id}: ${respons}`);
    return { respons: r, keputusan };
  },

  async jadualSusulan({ intervensi_id }) {
    const iv = DB.get('intervensi', intervensi_id);
    if (!iv) return;
    const tarikh = iv.tarikh_susulan || tambahHari(7);
    if (!iv.tarikh_susulan) DB.update('intervensi', iv.id, { tarikh_susulan: tarikh });
    DB.insert('perancangan', { tajuk: `Susulan intervensi ${iv.id}`, tarikh, jenis: 'Susulan', catatan: iv.tindakan || iv.cadangan_ai, sumber: this.nama });
    logAgen(this.nama, 'jadual_susulan', { sebab: `Intervensi ${iv.id} diluluskan PGB`, data: `intervensi ${iv.id}`, keputusan: `Tarikh susulan dijadualkan pada ${fmtT(tarikh)} dan dimasukkan ke takwim.` });
  },

  async semakSusulan() {
    for (const iv of DB.q('intervensi', i => i.status === 'Sedang Dilaksanakan' && i.tarikh_susulan && i.tarikh_susulan <= hariIni() && !i.susulan_dimaklum)) {
      DB.update('intervensi', iv.id, { susulan_dimaklum: true });
      Notif.add({ peranan: 'PGB', tajuk: 'Tarikh susulan intervensi', mesej: `Intervensi ${iv.id} telah mencapai tarikh susulan. Sila nilai keberkesanan.`, sumber: this.nama, pautan: '#/bimbingan' });
      logAgen(this.nama, 'jadual_susulan', { sebab: 'Tarikh susulan dicapai', data: `intervensi ${iv.id}`, keputusan: 'PGB dimaklumkan untuk penilaian susulan.' });
    }
  },

  ringkasanMingguan() {
    const dari = tambahHari(-7);
    const p = DB.q('peringatan', x => x.masa.slice(0, 10) >= dari);
    const r = DB.q('respons_whatsapp', x => x.masa.slice(0, 10) >= dari);
    const lewat = Tugas.tertangguh().sort((a, b) => Tugas.lewat(b) - Tugas.lewat(a));
    const kira = k => p.filter(x => x.saluran === k).length;
    const out = {
      tempoh: `${fmtT(dari)} – ${fmtT(hariIni())}`, peringatan: p.length, whatsapp: kira('whatsapp'), emel: kira('emel'), respons: r.length,
      tertangguh: lewat.map(t => ({ id: t.id, nama: t.nama, lewat: Tugas.lewat(t), status: t.status })),
    };
    logAgen(this.nama, 'ringkasan_mingguan', { sebab: 'Permintaan ringkasan mingguan', data: 'peringatan, respons_whatsapp, tugasan', keputusan: `${p.length} peringatan, ${r.length} respons, ${lewat.length} tugasan tertangguh.` });
    return out;
  },
};

/* =====================================================================
   AGENTIC AI 2: URUS AI — Pengurusan & Dokumentasi PSS
   ===================================================================== */
const MEDAN_LAPORAN = [['tarikh', 'Tarikh'], ['tempat', 'Tempat'], ['objektif', 'Objektif'], ['sasaran', 'Sasaran peserta'], ['bil_peserta', 'Bilangan peserta'],
  ['aktiviti', 'Aktiviti yang dilaksanakan'], ['pencapaian', 'Pencapaian'], ['cabaran', 'Cabaran'], ['cadangan', 'Cadangan penambahbaikan']];
const TIADA = 'Maklumat belum tersedia';

const URUS = {
  nama: 'URUS AI',
  peranan: 'Agen Pengurusan dan Dokumentasi PSS',
  alat: ['semak_kelengkapan_eviden', 'cadang_kategori', 'jana_draf_laporan', 'cadang_takwim', 'analisis_penggunaan', 'semak_koleksi', 'ringkasan_bulanan'],
  medanKurang(a) { return MEDAN_LAPORAN.filter(([k]) => a[k] === null || a[k] === undefined || a[k] === '').map(([, l]) => l); },

  async semakAktiviti(a, { emit = true } = {}) {
    const evid = DB.q('eviden', e => e.aktiviti_id === a.id || (a.tugasan_id && e.tugasan_id === a.tugasan_id)).length;
    const kurang = this.medanKurang(a);
    const masalah = [];
    if (!a.laporan_lengkap) masalah.push('Laporan aktiviti belum lengkap');
    if (!evid) masalah.push('Tiada eviden dimuat naik');
    if (kurang.length) masalah.push(`${TIADA}: ${kurang.join(', ')}`);
    if (!masalah.length) return null;
    if (DB.q('isu', i => i.aktiviti_id === a.id && i.status === 'Terbuka').length) return null;
    const isu = DB.insert('isu', { jenis: 'Dokumentasi tidak lengkap', aktiviti_id: a.id, tugasan_id: a.tugasan_id || null, tajuk: a.nama, butiran: masalah, status: 'Terbuka', dicipta_oleh: this.nama });
    logAgen(this.nama, 'semak_kelengkapan_eviden', { sebab: `Aktiviti "${a.nama}" berstatus Selesai`, data: `aktiviti ${a.id}; ${evid} eviden; ${kurang.length} medan kosong`, keputusan: `Rekod isu ${isu.id} diwujudkan: ${masalah.join('; ')}.` });
    if (emit) await Bus.emit('isu.dicipta', { isu_id: isu.id });
    return isu;
  },
  async semakEviden() {
    const baru = [];
    for (const a of DB.q('aktiviti_pss', x => x.status === 'Selesai')) { const i = await this.semakAktiviti(a); if (i) baru.push(i); }
    const belum = DB.q('eviden', e => e.status_semakan === 'Belum Disemak').length;
    logAgen(this.nama, 'semak_kelengkapan_eviden', { sebab: 'Semakan kelengkapan dokumentasi', data: `${DB.q('aktiviti_pss').length} aktiviti; ${DB.q('eviden').length} eviden`, keputusan: `${baru.length} isu baharu; ${belum} eviden belum disemak PGB.` });
    return { baru, belum };
  },

  cadangKategori(nama, jenis = '') {
    const n = (nama || '').toLowerCase();
    const peta = [
      [/laporan|report/, 'Laporan Aktiviti'], [/minit|mesyuarat|meeting/, 'Minit Mesyuarat'], [/nilam|bacaan/, 'Rekod NILAM'],
      [/inventori|stok|koleksi|katalog|opname/, 'Rekod Koleksi & Inventori'], [/hadir|kehadiran|peserta|attendance/, 'Senarai Kehadiran'],
      [/pelan|takwim|perancangan|jadual/, 'Perancangan & Takwim'], [/surat|memo|pekeliling/, 'Surat & Pekeliling'], [/gambar|foto|photo/, 'Gambar Aktiviti'],
    ];
    for (const [re, k] of peta) if (re.test(n)) return { kategori: k, sebab: `nama fail mengandungi kata kunci "${n.match(re)[0]}"`, keyakinan: 'Tinggi' };
    if (/^image\//.test(jenis) || /\.(jpe?g|png)$/.test(n)) return { kategori: 'Gambar Aktiviti', sebab: 'jenis fail ialah imej', keyakinan: 'Sederhana' };
    if (/sheet|excel/.test(jenis) || /\.xlsx?$/.test(n)) return { kategori: 'Data & Statistik', sebab: 'jenis fail ialah hamparan Excel', keyakinan: 'Sederhana' };
    return { kategori: 'Lain-lain', sebab: 'tiada padanan kata kunci', keyakinan: 'Rendah' };
  },

  draftLaporan(aktiviti_id) {
    const a = DB.get('aktiviti_pss', aktiviti_id);
    if (!a) throw new Error('Aktiviti tidak ditemui.');
    const ev = DB.q('eviden', e => e.aktiviti_id === a.id || (a.tugasan_id && e.tugasan_id === a.tugasan_id));
    const val = (k) => {
      const v = a[k];
      if (v === null || v === undefined || v === '') return { teks: TIADA, kosong: true };
      return { teks: k === 'tarikh' ? fmtT(v) : k === 'bil_peserta' ? `${v} orang` : String(v), kosong: false };
    };
    const bahagian = [['Nama program', { teks: a.nama, kosong: false }], ...MEDAN_LAPORAN.map(([k, l]) => [l, val(k)]),
      ['Senarai eviden', ev.length ? { teks: ev.map(e => `${e.nama_fail} (${e.kategori}, ${e.status_semakan})`).join('; '), kosong: false } : { teks: TIADA, kosong: true }]];
    const kosong = bahagian.filter(b => b[1].kosong).length;
    logAgen(this.nama, 'jana_draf_laporan', { sebab: `Permintaan JANA LAPORAN AKTIVITI oleh ${Auth.user.nama}`, data: `aktiviti ${a.id}; ${ev.length} eviden`, keputusan: `Draf dijana; ${kosong} bahagian ditanda "${TIADA}". Tiada fakta ditambah di luar data.`, kelulusan: 'Draf — perlu semakan pengguna' });
    return { aktiviti: a, tajuk: `LAPORAN AKTIVITI: ${a.nama.toUpperCase()}`, bahagian, kosong };
  },

  cadangTakwim(tahun) {
    const y = tahun || today0().getFullYear() + 1;
    const senarai = [
      [1, 'Mesyuarat Jawatankuasa PSS Kali 1', 'Mesyuarat'], [1, 'Pelancaran Program NILAM', 'Program'], [2, 'Sesi Orientasi PSS Murid Baharu', 'Program'],
      [2, 'Latihan Pengawas PSS Sesi 1', 'Latihan'], [3, 'Stok opname separuh tahun (fasa 1)', 'Pengurusan'], [4, 'Bengkel Literasi Maklumat', 'Program'],
      [5, 'Mesyuarat Jawatankuasa PSS Kali 2', 'Mesyuarat'], [6, 'Laporan Penggunaan PSS Separuh Tahun', 'Laporan'], [7, 'Sambutan Bulan Membaca', 'Program'],
      [8, 'Program Bicara Buku', 'Program'], [9, 'Mesyuarat Jawatankuasa PSS Kali 3', 'Mesyuarat'], [10, 'Pameran Buku Minggu Literasi', 'Program'],
      [11, 'Stok opname akhir tahun', 'Pengurusan'], [11, 'Anugerah NILAM peringkat sekolah', 'Program'], [12, 'Laporan Tahunan PSS dan Pelan Strategik', 'Laporan'],
    ].map(([m, tajuk, jenis]) => ({ tajuk, jenis, tarikh: `${y}-${String(m).padStart(2, '0')}-15` }));
    const sedia = new Set(DB.q('perancangan').map(p => p.tajuk.toLowerCase() + p.tarikh.slice(0, 7)));
    const out = senarai.filter(s => !sedia.has(s.tajuk.toLowerCase() + s.tarikh.slice(0, 7)));
    logAgen(this.nama, 'cadang_takwim', { sebab: `Cadangan takwim tahunan ${y}`, data: 'Templat aktiviti PSS lazim; perancangan sedia ada', keputusan: `${out.length} cadangan entri takwim (perlu dipilih oleh pengguna).`, kelulusan: 'Perlu pilihan pengguna' });
    return { tahun: y, senarai: out };
  },

  analisisPenggunaan() {
    const p = DB.q('pinjaman').sort((a, b) => a.bulan.localeCompare(b.bulan));
    if (p.length < 2) return { fakta: ['Data penggunaan tidak mencukupi untuk analisis trend.'], andaian: [] };
    const lengkap = p.filter(x => x.bulan < bulanIni());
    const [x, y] = lengkap.slice(-2);
    const fakta = [`Data ${p.length} bulan direkodkan (${fmtBulan(p[0].bulan)} – ${fmtBulan(p[p.length - 1].bulan)}).`];
    const andaian = [];
    if (x && y) {
      const ubah = pct(y.bil_pinjaman - x.bil_pinjaman, x.bil_pinjaman);
      fakta.push(`Pinjaman ${fmtBulan(y.bulan)}: ${y.bil_pinjaman} naskhah (${ubah >= 0 ? '+' : ''}${ubah}% berbanding ${fmtBulan(x.bulan)}).`);
      fakta.push(`Pengunjung ${fmtBulan(y.bulan)}: ${y.bil_pengunjung} orang; pinjaman digital: ${y.pinjaman_digital}.`);
      const dig = lengkap.map(r => r.pinjaman_digital);
      if (dig.every((v, i) => i === 0 || v >= dig[i - 1])) andaian.push('Pinjaman digital meningkat secara konsisten — kemungkinan kesan promosi e-Buku (andaian, perlu disahkan).');
    }
    const semasa = p.find(r => r.bulan === bulanIni());
    if (semasa) fakta.push(`Bulan semasa (${fmtBulan(semasa.bulan)}) belum lengkap: ${semasa.bil_pinjaman} pinjaman setakat ini.`);
    logAgen(this.nama, 'analisis_penggunaan', { sebab: 'Analisis rekod penggunaan PSS', data: `pinjaman (${p.length} bulan)`, keputusan: fakta[1] || fakta[0] });
    return { fakta, andaian };
  },

  semakKoleksi() {
    const k = DB.q('koleksi');
    const dapatan = [];
    k.forEach(c => {
      const rosak = pct(c.rosak, c.jumlah);
      if (rosak >= 5) dapatan.push(`${c.kategori}: ${c.rosak} item rosak (${rosak}%) — cadangkan pelupusan/pembaikan.`);
      if (c.jumlah && c.dipinjam / c.jumlah > 0.12) dapatan.push(`${c.kategori}: kadar pinjaman tinggi (${pct(c.dipinjam, c.jumlah)}%) — pertimbangkan penambahan naskhah.`);
    });
    const jumlah = k.reduce((s, c) => s + c.jumlah, 0);
    logAgen(this.nama, 'semak_koleksi', { sebab: 'Semakan koleksi dan inventori', data: `${k.length} kategori koleksi; ${jumlah} item`, keputusan: `${dapatan.length} dapatan.` });
    return { jumlah, dapatan: dapatan.length ? dapatan : ['Tiada isu koleksi yang melepasi ambang semakan.'] };
  },

  ringkasanBulanan() {
    const m = bulanIni();
    const ak = DB.q('aktiviti_pss', a => (a.tarikh || '').startsWith(m));
    const out = {
      bulan: fmtBulan(m),
      aktiviti: ak.length, aktiviti_selesai: ak.filter(a => a.status === 'Selesai').length,
      eviden_baru: DB.q('eviden', e => (e.tarikh_muat_naik || '').startsWith(m)).length,
      tugasan_disahkan: DB.q('tugasan', t => (t.tarikh_pengesahan || '').startsWith(m)).length,
      isu_terbuka: DB.q('isu', i => i.status === 'Terbuka').length,
      bacaan_nilam: DB.q('program_nilam', n => n.bulan === m).reduce((s, n) => s + n.jumlah_bacaan, 0),
      pinjaman: (DB.q('pinjaman', p => p.bulan === m)[0] || {}).bil_pinjaman ?? TIADA,
    };
    logAgen(this.nama, 'ringkasan_bulanan', { sebab: 'Ringkasan operasi bulanan', data: 'aktiviti_pss, eviden, tugasan, isu, program_nilam, pinjaman', keputusan: `${out.aktiviti} aktiviti, ${out.eviden_baru} eviden baharu, ${out.isu_terbuka} isu terbuka.` });
    return out;
  },
};

/* =====================================================================
   KPI — pengiraan automatik (instrumen boleh dikonfigurasi)
   ===================================================================== */
const KPI = {
  nilaiAuto(sumber) {
    const T = DB.q('tugasan');
    if (sumber === 'auto:kadar_siap') return pct(T.filter(t => t.status === 'Selesai dan Disahkan').length, T.length);
    if (sumber === 'auto:dalam_tempoh') {
      const s = T.filter(t => t.status === 'Selesai dan Disahkan');
      return pct(s.filter(t => (t.tarikh_selesai || t.tarikh_pengesahan) <= t.tarikh_akhir).length, s.length);
    }
    if (sumber === 'auto:nilam') {
      const bulan = [...new Set(DB.q('program_nilam').map(n => n.bulan))].sort();
      const lengkap = bulan.filter(b => b < bulanIni());
      const b = lengkap[lengkap.length - 1] || bulan[bulan.length - 1];
      const r = DB.q('program_nilam', n => n.bulan === b);
      const murid = r.reduce((s, n) => s + n.bil_murid, 0);
      return murid ? Math.round((r.reduce((s, n) => s + n.jumlah_bacaan, 0) / murid) * 100) / 100 : 0;
    }
    if (sumber === 'auto:pengunjung' || sumber === 'auto:pinjaman') {
      const p = DB.q('pinjaman', x => x.bulan < bulanIni()).sort((a, b) => a.bulan.localeCompare(b.bulan)).slice(-3);
      if (!p.length) return 0;
      const k = sumber === 'auto:pengunjung' ? 'bil_pengunjung' : 'bil_pinjaman';
      return Math.round(p.reduce((s, x) => s + x[k], 0) / p.length);
    }
    return 0;
  },
  kira() {
    const cfg = Config.get();
    const domains = DB.q('domain_kpi').sort((a, b) => a.susunan - b.susunan).map(d => {
      const ind = DB.q('indikator_kpi', i => i.domain_id === d.id).map(i => {
        const pencapaian = i.sumber.startsWith('auto') ? this.nilaiAuto(i.sumber) : (+i.pencapaian || 0);
        const skor = i.sasaran ? Math.min(100, (pencapaian / i.sasaran) * 100) : 0;
        return { ...i, pencapaian, skor: Math.round(skor * 10) / 10 };
      });
      const skor = ind.length ? ind.reduce((s, i) => s + i.skor, 0) / ind.length : 0;
      return { ...d, indikator: ind, skor: Math.round(skor * 10) / 10, wajaran: Math.round((skor * d.pemberat / 100) * 100) / 100 };
    });
    const jumlahPemberat = domains.reduce((s, d) => s + (+d.pemberat), 0);
    const skor = Math.round(domains.reduce((s, d) => s + d.skor * d.pemberat / 100, 0) * 10) / 10;
    return { domains, skor, jumlahPemberat, tahap: this.tahap(skor, cfg.ambang) };
  },
  tahap(s, a) {
    a = a || Config.get().ambang;
    return s >= a.cemerlang ? 'Cemerlang' : s >= a.baik ? 'Baik' : s >= a.sederhana ? 'Sederhana' : 'Perlu Intervensi';
  },
};

/* =====================================================================
   AGENTIC AI 3: STRATEGI AI — Analitik Prestasi & Sokongan Kepimpinan
   ===================================================================== */
const STRATEGI = {
  nama: 'STRATEGI AI',
  peranan: 'Agen Analitik Prestasi dan Sokongan Kepimpinan',
  alat: ['analisis_prestasi', 'kira_kpi', 'analisis_tugasan', 'cadang_intervensi', 'nilai_intervensi', 'ringkasan_eksekutif', 'cadangan_kpi'],

  analisis({ log = true } = {}) {
    const T = DB.q('tugasan');
    const by = s => T.filter(t => t.status === s).length;
    const lewat = T.filter(t => Tugas.lewat(t) > 0).sort((a, b) => Tugas.lewat(b) - Tugas.lewat(a));
    const r = {
      jumlah: T.length, selesai: by('Selesai dan Disahkan'), menunggu: by('Menunggu Pengesahan'), proses: by('Sedang Dilaksanakan'),
      belum: by('Belum Mula'), perlu: by('Perlu Penambahbaikan'), tertangguh: lewat.length, lewat,
    };
    r.kadar = pct(r.selesai, r.jumlah);
    r.fakta = [
      `${r.jumlah} tugasan GPM direkodkan dalam sistem.`,
      `${r.selesai} tugasan selesai dan disahkan — kadar penyelesaian ${r.kadar}%.`,
      `${r.menunggu} tugasan menunggu pengesahan PGB; ${r.proses} sedang dilaksanakan; ${r.belum} belum mula; ${r.perlu} perlu penambahbaikan.`,
      `${r.tertangguh} tugasan tertangguh (melepasi tarikh akhir).`,
      ...lewat.map(t => `${t.id} "${t.nama}": lewat ${Tugas.lewat(t)} hari, kemajuan ${t.kemajuan}%. Sebab direkodkan: ${t.catatan_gpm || 'tiada sebab direkodkan'}.`),
    ];
    r.andaian = [];
    const kat = {};
    lewat.forEach(t => kat[t.kategori] = (kat[t.kategori] || 0) + 1);
    const top = Object.entries(kat).sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] >= 2) r.andaian.push(`Kelewatan tertumpu pada kategori "${top[0]}" (${top[1]} tugasan) — kemungkinan beban kerja atau keperluan sokongan dalam bidang ini.`);
    if (lewat.some(t => /masa|guru ganti|beban/i.test(t.catatan_gpm || ''))) r.andaian.push('Kekangan masa GPM mungkin menjadi faktor utama kelewatan berdasarkan catatan yang direkodkan.');
    if (lewat.some(t => !t.catatan_gpm)) r.andaian.push('Sebahagian tugasan tertangguh tiada sebab direkodkan — punca sebenar belum diketahui.');
    lewat.forEach(t => {
      const n = DB.q('peringatan', p => p.tugasan_id === t.id && p.saluran !== 'sistem').length;
      const resp = DB.q('respons_whatsapp', x => x.tugasan_id === t.id).length;
      if (n >= 3 && !resp) r.andaian.push(`${t.id}: ${n} peringatan tanpa respons — peringatan bertulis mungkin kurang berkesan; perbincangan bersemuka mungkin diperlukan.`);
    });
    r.cadangan = [];
    lewat.forEach(t => {
      const d = Tugas.lewat(t);
      if (d >= 14) r.cadangan.push(`${t.id}: Sesi bimbingan bersemuka dan penetapan semula tarikh akhir yang realistik (lewat ${d} hari).`);
      else if (d >= 7) r.cadangan.push(`${t.id}: Semak beban tugas GPM; pertimbangkan agihan sebahagian kerja kepada pengawas/AJK PSS.`);
      else if (t.status === 'Belum Mula') r.cadangan.push(`${t.id}: Pecahkan tugasan kepada langkah kecil dengan tarikh semakan mingguan.`);
      else r.cadangan.push(`${t.id}: Pantau kemajuan melalui susulan PANTAU AI; tiada intervensi formal diperlukan buat masa ini.`);
    });
    if (r.menunggu) r.cadangan.push(`Sahkan ${r.menunggu} tugasan yang menunggu pengesahan PGB untuk mengemas kini kadar penyelesaian sebenar.`);
    if (r.kadar < 60) r.cadangan.push('Adakan mesyuarat pemantauan dwi-mingguan ringkas antara PGB dan GPM.');
    r.ringkasan = `Kadar penyelesaian semasa ${r.kadar}% (${r.selesai}/${r.jumlah}). ${r.tertangguh} tugasan tertangguh${lewat[0] ? `, paling kritikal "${lewat[0].nama}" (lewat ${Tugas.lewat(lewat[0])} hari)` : ''}. ${r.menunggu} tugasan menunggu pengesahan PGB.`;
    if (log) logAgen(this.nama, 'analisis_prestasi', { sebab: 'Analisis prestasi tugasan GPM', data: `${r.jumlah} tugasan, peringatan, respons`, keputusan: r.ringkasan });
    return r;
  },

  analisisTugasan(id) {
    const t = DB.get('tugasan', id);
    const p = DB.q('peringatan', x => x.tugasan_id === id);
    const resp = DB.q('respons_whatsapp', x => x.tugasan_id === id).sort((a, b) => b.masa.localeCompare(a.masa));
    const fakta = [`Lewat ${Tugas.lewat(t)} hari; status ${t.status}; kemajuan ${t.kemajuan}%.`, `${p.length} peringatan/laporan direkodkan.`,
      resp[0] ? `Respons terkini GPM: ${resp[0].respons}${resp[0].catatan ? ` — "${resp[0].catatan}"` : ''}.` : 'Tiada respons GPM direkodkan.',
      `Catatan GPM: ${t.catatan_gpm || 'tiada'}.`];
    const andaian = [];
    if (resp[0] && resp[0].respons === 'PERLU BANTUAN') andaian.push('GPM memerlukan sokongan sumber atau tenaga kerja untuk menyiapkan tugasan.');
    if (t.kemajuan < 50) andaian.push('Kemajuan rendah menunjukkan tugasan mungkin terlalu besar untuk diselesaikan tanpa pecahan langkah.');
    logAgen(this.nama, 'analisis_tugasan', { sebab: `Analisis isu tugasan ${id}`, data: `tugasan ${id}, ${p.length} peringatan, ${resp.length} respons`, keputusan: fakta.join(' ') });
    return { t, fakta, andaian };
  },

  async cadangIntervensi({ tugasan_id, sebab = 'Tugasan kritikal' }) {
    const t = DB.get('tugasan', tugasan_id);
    if (!t) return null;
    const ada = DB.q('intervensi', i => i.tugasan_id === tugasan_id && ['Menunggu Kelulusan PGB', 'Sedang Dilaksanakan'].includes(i.status) && !i.simulasi === !Simulasi.aktif)[0];
    if (ada) {
      logAgen(this.nama, 'cadang_intervensi', { sebab, data: `tugasan ${tugasan_id}`, keputusan: `Intervensi ${ada.id} sedia wujud (${ada.status}); tiada pendua dicipta.` });
      return ada;
    }
    const an = this.analisisTugasan(tugasan_id);
    const d = Tugas.lewat(t);
    const resp = DB.q('respons_whatsapp', x => x.tugasan_id === tugasan_id).sort((a, b) => b.masa.localeCompare(a.masa))[0];
    const cad = [];
    if (resp && resp.respons === 'PERLU BANTUAN') cad.push('Adakan sesi bimbingan bersama GPM untuk mengenal pasti sokongan yang diperlukan');
    if (d >= 14) cad.push('tetapkan tarikh akhir baharu yang realistik dengan semakan mingguan');
    else cad.push('tetapkan semakan kemajuan dalam tempoh 7 hari');
    if (t.kemajuan < 50) cad.push('pecahkan tugasan kepada langkah kecil dengan sasaran bertarikh');
    cad.push('pertimbangkan agihan sebahagian kerja kepada pengawas/AJK PSS');
    const iv = DB.insert('intervensi', {
      tugasan_id, isu: `"${t.nama}" ${d ? `lewat ${d} hari` : 'memerlukan sokongan'} (${sebab}).`, bukti: an.fakta.join(' '),
      cadangan_ai: cad.join('; ') + '.', objektif: `Tugasan diselesaikan dan disahkan sebelum ${fmtT(tambahHari(14))}.`, tindakan: '', pegawai_id: t.pegawai_id,
      tarikh_pelaksanaan: null, tarikh_susulan: null, sasaran: 'Kemajuan 100% dan disahkan PGB', status: 'Menunggu Kelulusan PGB', sumber: this.nama, penilaian: '',
      andaian: an.andaian,
    });
    Notif.add({ peranan: 'PGB', tajuk: 'Cadangan intervensi baharu', mesej: `STRATEGI AI mencadangkan intervensi bagi "${t.nama}". Keputusan akhir oleh PGB.`, sumber: this.nama, pautan: '#/bimbingan' });
    logAgen(this.nama, 'cadang_intervensi', { sebab, data: `tugasan ${tugasan_id}; ${an.fakta.length} fakta`, keputusan: `Cadangan intervensi ${iv.id} dihantar kepada PGB.`, kelulusan: 'Menunggu Kelulusan PGB' });
    return iv;
  },

  snapshot(tugasan_id) {
    const a = this.analisis({ log: false });
    const t = tugasan_id && DB.get('tugasan', tugasan_id);
    return { kadar: a.kadar, tertangguh: a.tertangguh, kemajuan_tugasan: t ? t.kemajuan : null, status_tugasan: t ? t.status : null, masa: new Date().toISOString() };
  },

  async lulusIntervensi(id, data) {
    const iv = DB.get('intervensi', id);
    if (!iv) throw new Error('Intervensi tidak ditemui.');
    if (!(Simulasi.aktif && iv.simulasi)) Auth.perlu('intervensi.lulus');
    DB.update('intervensi', id, {
      ...data, status: 'Sedang Dilaksanakan', diluluskan_oleh: Auth.user.id, tarikh_lulus: hariIni(),
      tarikh_pelaksanaan: data.tarikh_pelaksanaan || hariIni(), snapshot_sebelum: this.snapshot(iv.tugasan_id),
    });
    logAgen(this.nama, 'cadang_intervensi', { sebab: `Keputusan PGB terhadap ${id}`, data: `intervensi ${id}`, keputusan: `Diluluskan oleh ${Auth.user.nama}.`, kelulusan: 'Diluluskan PGB' });
    Audit.log('Intervensi diluluskan', `${id}: ${data.tindakan || iv.cadangan_ai}`);
    if (iv.pegawai_id) Notif.add({ pengguna_id: iv.pegawai_id, tajuk: 'Intervensi diluluskan', mesej: `PGB meluluskan tindakan: ${data.tindakan || iv.cadangan_ai}`, sumber: 'PGB', pautan: '#/bimbingan' });
    await Bus.emit('intervensi.diluluskan', { intervensi_id: id });
  },

  nilai(id) {
    const iv = DB.get('intervensi', id);
    if (!iv) throw new Error('Intervensi tidak ditemui.');
    const sebelum = iv.snapshot_sebelum;
    const kini = this.snapshot(iv.tugasan_id);
    if (!sebelum) return { teks: 'Tiada data asas (snapshot) sebelum intervensi — penilaian perbandingan tidak dapat dibuat.', sebelum, kini };
    const fakta = [
      `Kadar penyelesaian keseluruhan: ${sebelum.kadar}% → ${kini.kadar}% (${kini.kadar - sebelum.kadar >= 0 ? '+' : ''}${Math.round((kini.kadar - sebelum.kadar) * 10) / 10} mata).`,
      `Tugasan tertangguh: ${sebelum.tertangguh} → ${kini.tertangguh}.`,
    ];
    if (sebelum.kemajuan_tugasan != null && kini.kemajuan_tugasan != null) fakta.push(`Kemajuan tugasan sasaran: ${sebelum.kemajuan_tugasan}% → ${kini.kemajuan_tugasan}% (${kini.status_tugasan}).`);
    const baik = (kini.kemajuan_tugasan ?? 0) > (sebelum.kemajuan_tugasan ?? 0) || kini.tertangguh < sebelum.tertangguh;
    const kesimpulan = baik ? 'Terdapat perubahan positif selepas intervensi.' : 'Belum terdapat perubahan ketara — pertimbangkan penyesuaian tindakan.';
    const teks = fakta.join(' ') + ' ' + kesimpulan + ' (Penilaian berdasarkan data sistem; pengesahan akhir oleh PGB.)';
    DB.update('intervensi', id, { penilaian_ai: teks, snapshot_selepas: kini });
    logAgen(this.nama, 'nilai_intervensi', { sebab: `Penilaian keberkesanan ${id}`, data: 'snapshot sebelum & selepas', keputusan: kesimpulan, kelulusan: 'Menunggu pengesahan PGB' });
    return { teks, fakta, kesimpulan, sebelum, kini };
  },

  cadanganKPI() {
    const k = KPI.kira();
    const a = Config.get().ambang;
    const out = k.domains.filter(d => d.skor < a.baik).map(d => {
      const lemah = d.indikator.filter(i => i.skor < a.baik).map(i => `${i.nama} (${i.pencapaian}/${i.sasaran} ${i.unit})`);
      return `${d.nama} — skor ${d.skor}: tumpukan kepada ${lemah.join('; ') || 'indikator domain ini'}.`;
    });
    // Log hanya apabila hasil berubah (paparan halaman KPI tidak mencipta log berulang).
    const kunci = `${hariIni()}|${out.join('|')}`;
    if (this._kunciKPI !== kunci) {
      this._kunciKPI = kunci;
      logAgen(this.nama, 'cadangan_kpi', { sebab: 'Analisis jurang KPI', data: `${k.domains.length} domain, ambang baik ${a.baik}`, keputusan: `${out.length} domain di bawah ambang.` });
    }
    return out.length ? out : ['Semua domain mencapai ambang "Baik". Kekalkan pemantauan berkala.'];
  },

  ringkasanEksekutif() {
    const a = this.analisis({ log: false });
    const k = KPI.kira();
    const iv = DB.q('intervensi');
    const ev = DB.q('eviden', e => e.status_semakan === 'Belum Disemak').length;
    const trend = DB.q('skor_kpi').sort((x, y) => x.bulan.localeCompare(y.bulan));
    const akhir = trend[trend.length - 1];
    const out = {
      fakta: [
        `Skor KPI keseluruhan semasa: ${k.skor}% (${k.tahap})${akhir ? `; skor disahkan terakhir ${akhir.skor}% (${fmtBulan(akhir.bulan)})` : ''}.`,
        `Kadar penyelesaian tugasan: ${a.kadar}% (${a.selesai}/${a.jumlah}); ${a.tertangguh} tertangguh; ${a.menunggu} menunggu pengesahan.`,
        `${ev} eviden belum disemak PGB.`,
        `Intervensi: ${iv.filter(i => i.status === 'Menunggu Kelulusan PGB').length} menunggu kelulusan, ${iv.filter(i => i.status === 'Sedang Dilaksanakan').length} sedang dilaksanakan, ${iv.filter(i => i.status === 'Selesai').length} selesai.`,
      ],
      andaian: a.andaian,
      cadangan: [...a.cadangan.slice(0, 4), ...this.cadanganKPI().slice(0, 2)],
    };
    logAgen(this.nama, 'ringkasan_eksekutif', { sebab: 'Ringkasan eksekutif untuk PGB', data: 'tugasan, KPI, eviden, intervensi', keputusan: out.fakta[0] });
    return out;
  },
};

/* ---------- Koordinasi antara agen ---------- */
Bus.on('isu.dicipta', p => PANTAU.semakIsu(p));
Bus.on('tugasan.kritikal', p => STRATEGI.cadangIntervensi({ tugasan_id: p.tugasan_id, sebab: 'PANTAU AI: tugasan lewat ≥ 14 hari' }));
Bus.on('respons.perlu_bantuan', p => STRATEGI.cadangIntervensi({ tugasan_id: p.tugasan_id, sebab: 'GPM memohon bantuan' }));
Bus.on('intervensi.diluluskan', p => PANTAU.jadualSusulan(p));

/* ---------- Penjadual (dalam pelayar). Mod produksi: pg_cron + Edge Function pantau-harian. ---------- */
const Penjadual = {
  t: null,
  mula() { this.henti(); setTimeout(() => this.tik(), 1500); this.t = setInterval(() => this.tik(), 60000); },
  henti() { if (this.t) clearInterval(this.t); this.t = null; },
  async tik() {
    if (!Auth.user || this.sibuk) return;
    this.sibuk = true;
    try {
      const c = Config.get(), h = hariIni();
      if (c.urus_terakhir !== h) { Config.set({ urus_terakhir: h }); await URUS.semakEviden(); }
      if (c.auto_pantau && c.pantau_terakhir !== h) { await PANTAU.imbas({ sebab: 'Imbasan harian berjadual' }); App.refreshBadge(); }
    } catch (e) { console.error(e); }
    finally { this.sibuk = false; }
  },
};

/* ---------- Simulasi aliran kerja multi-agen (11 langkah) ---------- */
Object.assign(Simulasi, {
  s: null,
  async jalan(fn) { this.aktif = true; Bus.senyap = true; try { return await fn(); } finally { this.aktif = false; Bus.senyap = false; } },
  mula() { this.padam(true); this.s = { i: 0, hasil: [] }; },
  langkah: [
    { tajuk: 'Tugasan menjadi tertangguh', agen: 'Sistem', fn: async s => {
      const ak = DB.insert('aktiviti_pss', { nama: 'Program Bicara Buku November [SIMULASI]', tarikh: tambahHari(-12), tempat: 'PSS', objektif: 'Meningkatkan kemahiran ulasan buku.', sasaran: 'Murid Tingkatan 2', bil_peserta: null, aktiviti: null, pencapaian: null, cabaran: null, cadangan: null, status: 'Selesai', laporan_lengkap: false });
      const t = DB.insert('tugasan', { nama: 'Laporan Program Bicara Buku November [SIMULASI]', keterangan: 'Tugasan simulasi.', kategori: 'Laporan', pegawai_id: Tugas.gpm()[0].id, tarikh_mula: tambahHari(-20), tarikh_akhir: tambahHari(-8), keutamaan: 'Tinggi', status: 'Sedang Dilaksanakan', kemajuan: 30, catatan_gpm: '', aktiviti_id: ak.id });
      DB.update('aktiviti_pss', ak.id, { tugasan_id: t.id });
      s.t = t.id; s.ak = ak.id;
      return `Tugasan ${t.id} "${t.nama}" melepasi tarikh akhir (${fmtT(t.tarikh_akhir)}) — lewat ${Tugas.lewat(t)} hari, kemajuan 30%.`;
    } },
    { tajuk: 'URUS AI mengesan laporan aktiviti belum lengkap', agen: 'URUS AI', fn: async s => {
      const isu = await URUS.semakAktiviti(DB.get('aktiviti_pss', s.ak), { emit: false });
      s.isu = isu.id;
      return `Isu ${isu.id} diwujudkan: ${isu.butiran.join('; ')}.`;
    } },
    { tajuk: 'PANTAU AI menyemak tarikh akhir tugasan', agen: 'PANTAU AI', fn: async s => {
      const t = DB.get('tugasan', s.t); const pk = PANTAU.peringkat(bezaHari(t.tarikh_akhir, hariIni()));
      logAgen('PANTAU AI', 'kira_kelewatan', { sebab: `Isu ${s.isu} daripada URUS AI`, data: `tugasan ${t.id}, tarikh akhir ${t.tarikh_akhir}`, keputusan: `Lewat ${Tugas.lewat(t)} hari — peringkat "${pk.nama}".` });
      return `Tarikh akhir telah melepasi had: lewat ${Tugas.lewat(t)} hari → peringkat "${pk.nama}" (${pk.tindakan}).`;
    } },
    { tajuk: 'PANTAU AI menghantar peringatan melalui saluran dibenarkan', agen: 'PANTAU AI', fn: async s => {
      const r = await PANTAU.imbas({ sebab: `Susulan isu ${s.isu}`, hanya: s.t });
      s.wa = r.jana.find(x => x.saluran === 'whatsapp');
      return `${r.jana.length} rekod dijana: ${r.jana.map(x => `${x.saluran.toUpperCase()} → ${x.penerima} [${x.status}]`).join('; ')}. Mod simulasi: tiada mesej sebenar dihantar.`;
    }, mesej: s => s.wa && s.wa.mesej },
    { tajuk: 'GPM memberikan respons', agen: 'GPM', fn: async s => {
      s.resp = 'PERLU BANTUAN';
      return 'GPM membalas "3. PERLU BANTUAN" — catatan: "Memerlukan bantuan pengawas PSS untuk mengumpul data peserta."';
    } },
    { tajuk: 'Sistem merekod respons', agen: 'PANTAU AI', fn: async s => {
      const r = await PANTAU.terimaRespons(s.t, s.resp, { catatan: 'Memerlukan bantuan pengawas PSS untuk mengumpul data peserta.', sumber: 'whatsapp (simulasi webhook)', peringatan_id: s.wa && s.wa.id });
      return r.keputusan;
    } },
    { tajuk: 'STRATEGI AI menganalisis isu', agen: 'STRATEGI AI', fn: async s => {
      const a = STRATEGI.analisisTugasan(s.t);
      return `FAKTA: ${a.fakta.join(' ')} ANDAIAN: ${a.andaian.join(' ') || 'tiada.'}`;
    } },
    { tajuk: 'STRATEGI AI mencadangkan intervensi kepada PGB', agen: 'STRATEGI AI', fn: async s => {
      const iv = await STRATEGI.cadangIntervensi({ tugasan_id: s.t, sebab: 'GPM memohon bantuan' });
      s.iv = iv.id;
      return `Cadangan ${iv.id}: ${iv.cadangan_ai} Status: ${iv.status}.`;
    } },
    { tajuk: 'PGB meluluskan tindakan', agen: 'PGB', manual: true, fn: async s => {
      await STRATEGI.lulusIntervensi(s.iv, { tindakan: 'Dua pengawas PSS ditugaskan membantu GPM; sesi bimbingan 30 minit; tarikh akhir baharu 7 hari.', tarikh_susulan: tambahHari(7) });
      return `Intervensi ${s.iv} diluluskan oleh ${Auth.user.nama} (pengesahan manusia).`;
    } },
    { tajuk: 'PANTAU AI memantau tarikh susulan', agen: 'PANTAU AI', fn: async s => {
      await PANTAU.jadualSusulan({ intervensi_id: s.iv });
      // GPM melaksanakan tindakan: kemajuan dikemas kini & dihantar untuk pengesahan
      DB.update('tugasan', s.t, { kemajuan: 100, status: 'Menunggu Pengesahan', tarikh_dihantar: hariIni() });
      DB.insert('kemajuan_tugasan', { tugasan_id: s.t, kemajuan: 100, status: 'Menunggu Pengesahan', catatan: 'Laporan disiapkan dengan bantuan pengawas.', oleh: DB.get('tugasan', s.t).pegawai_id, masa: new Date().toISOString() });
      return `Tarikh susulan ${fmtT(DB.get('intervensi', s.iv).tarikh_susulan)} dijadualkan dalam takwim. GPM kemudian mengemas kini kemajuan kepada 100% (menunggu pengesahan PGB).`;
    } },
    { tajuk: 'STRATEGI AI menilai perubahan selepas intervensi', agen: 'STRATEGI AI', fn: async s => STRATEGI.nilai(s.iv).teks },
  ],
  async seterusnya() {
    if (!this.s) this.mula();
    const L = this.langkah[this.s.i];
    if (!L) return null;
    const teks = await this.jalan(() => L.fn(this.s));
    this.s.hasil.push({ i: this.s.i, teks, mesej: L.mesej ? L.mesej(this.s) : null, masa: new Date().toISOString() });
    this.s.i++;
    return teks;
  },
  padam(senyap) {
    TABLES.forEach(t => { DB.d[t] = DB.d[t].filter(r => !r.simulasi); });
    DB.d.log_audit = DB.d.log_audit.filter(r => !r.simulasi);
    DB.save();
    this.s = null;
    if (!senyap) Audit.log('Data simulasi dipadam', 'Semua rekod bertanda simulasi dibuang');
  },
});
