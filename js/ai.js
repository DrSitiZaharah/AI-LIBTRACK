'use strict';
/* AI-LIBTRACK — lapisan AI generatif (LLM Groq melalui Supabase Edge Function `ai-agen`).
   Kunci API berada di pelayan sahaja. Pelayar menghantar data agregat sekolah — tiada data peribadi murid.
   Setiap panggilan direkod dalam aktiviti_agen. Output AI ialah draf/cadangan; keputusan akhir oleh PGB. */

const AI = {
  ada() { return Awan.aktif; },

  /** Konteks agregat sekolah untuk LLM. */
  konteks() {
    const a = STRATEGI.analisis({ log: false });
    const k = KPI.kira();
    const sek = DB.raw('sekolah').find(s => s.id === Auth.sekolahId()) || {};
    const iv = DB.q('intervensi');
    const resp = DB.q('respons_whatsapp');
    return {
      tarikh_hari_ini: hariIni(),
      sekolah: { nama: sek.nama, jenis: sek.jenis, bil_murid: sek.bil_murid },
      tugasan: {
        jumlah: a.jumlah, selesai_disahkan: a.selesai, menunggu_pengesahan: a.menunggu, sedang_dilaksanakan: a.proses,
        belum_mula: a.belum, perlu_penambahbaikan: a.perlu, tertangguh: a.tertangguh, kadar_penyelesaian_peratus: a.kadar,
        senarai_tertangguh: a.lewat.map(t => ({
          id: t.id, nama: t.nama, kategori: t.kategori, keutamaan: t.keutamaan, hari_lewat: Tugas.lewat(t), kemajuan_peratus: t.kemajuan,
          status: t.status, catatan_gpm: t.catatan_gpm || null,
          bil_peringatan: DB.q('peringatan', p => p.tugasan_id === t.id && p.saluran !== 'sistem').length,
          respons_terkini: (resp.filter(r => r.tugasan_id === t.id).sort((x, y) => y.masa.localeCompare(x.masa))[0] || {}).respons || null,
        })),
        akan_datang_7_hari: DB.q('tugasan', t => Tugas.aktif(t) && Tugas.baki(t) >= 0 && Tugas.baki(t) <= 7).map(t => ({ id: t.id, nama: t.nama, baki_hari: Tugas.baki(t), kemajuan_peratus: t.kemajuan })),
      },
      kpi: { skor_keseluruhan: k.skor, tahap: k.tahap, domain: k.domains.map(d => ({ nama: d.nama, pemberat: d.pemberat, skor: d.skor })) },
      trend_kpi_bulanan: DB.q('skor_kpi').sort((x, y) => x.bulan.localeCompare(y.bulan)).slice(-6).map(s => ({ bulan: s.bulan, skor: s.skor })),
      eviden_belum_disemak: DB.q('eviden', e => e.status_semakan === 'Belum Disemak').length,
      intervensi: { menunggu_kelulusan: iv.filter(i => i.status === 'Menunggu Kelulusan PGB').length, sedang_dilaksanakan: iv.filter(i => i.status === 'Sedang Dilaksanakan').length, selesai: iv.filter(i => i.status === 'Selesai').length },
      aktiviti_pss_terkini: DB.q('aktiviti_pss').sort((x, y) => String(y.tarikh).localeCompare(String(x.tarikh))).slice(0, 6).map(x => ({ nama: x.nama, tarikh: x.tarikh, status: x.status, laporan_lengkap: !!x.laporan_lengkap })),
      fakta_sistem: a.fakta, andaian_sistem: a.andaian,
    };
  },

  async tanya(agen, tugas, data) {
    if (!this.ada()) throw new Error('AI generatif hanya tersedia dalam mod awan (log masuk melalui Supabase).');
    const { data: s } = await Awan.sb.auth.getSession();
    if (!s.session) throw new Error('Sesi tamat. Sila log masuk semula.');
    const c = window.AILIBTRACK_AWAN;
    let r;
    try {
      r = await fetch(`${c.url}/functions/v1/ai-agen`, {
        method: 'POST', signal: AbortSignal.timeout(90000),
        headers: { 'Content-Type': 'application/json', apikey: c.kunci, Authorization: 'Bearer ' + s.session.access_token },
        body: JSON.stringify({ agen, tugas, data: data || this.konteks() }),
      });
    } catch (e) { throw new Error(e.name === 'TimeoutError' ? 'AI mengambil masa terlalu lama. Sila cuba semula.' : 'Perkhidmatan AI tidak dapat dicapai. Semak sambungan internet.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      logAgen(agen, 'llm_generatif', { sebab: tugas.slice(0, 140), data: 'data agregat sekolah', keputusan: 'Gagal', ralat: j.ralat || `HTTP ${r.status}` });
      throw new Error(j.ralat || (r.status === 404 ? 'Fungsi AI belum dipasang di pelayan.' : `Ralat AI (HTTP ${r.status})`));
    }
    logAgen(agen, 'llm_generatif', { sebab: tugas.slice(0, 140), data: 'data agregat sekolah (tiada data peribadi murid)', keputusan: `Jawapan dijana oleh model ${j.model}${j.token ? ` (${j.token} token)` : ''}.` });
    return j;
  },

  /** Markdown ringkas → HTML selamat. */
  html(md) {
    const baris = String(md || '').replace(/\r/g, '').split('\n');
    let out = '', dlmSenarai = false;
    const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>');
    for (const b of baris) {
      const m = b.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (m) { if (!dlmSenarai) { out += '<ul class="bul">'; dlmSenarai = true; } out += `<li>${inline(m[1])}</li>`; continue; }
      if (dlmSenarai) { out += '</ul>'; dlmSenarai = false; }
      const h = b.match(/^\s*#{1,6}\s+(.*)$/);
      if (h) out += `<h4>${inline(h[1])}</h4>`;
      else if (/^\s*\*\*[^*]+\*\*:?\s*$/.test(b)) out += `<h4>${inline(b.replace(/\*\*/g, '').replace(/:$/, ''))}</h4>`;
      else if (b.trim()) out += `<p>${inline(b)}</p>`;
    }
    if (dlmSenarai) out += '</ul>';
    return out;
  },

  kotak(j) {
    return `<div class="ai-out">${this.html(j.teks)}${j.terpotong ? '<p class="note">Jawapan dipendekkan kerana had panjang — minta bahagian tertentu untuk butiran lanjut.</p>' : ''}<p class="ai-meta">${ic('sparkles')} Dijana oleh AI (${esc(j.model)}) berdasarkan data sistem. Sila semak sebelum digunakan — keputusan akhir oleh PGB.</p></div>`;
  },

  /** Isi elemen sasaran dengan jawapan AI (dengan status memuatkan & ralat). */
  async isi(elId, agen, tugas, data) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.innerHTML = `<p class="muted">${ic('loader')} ${esc(agen)} sedang menganalisis data…</p>`; UI.icons();
    try { const j = await this.tanya(agen, tugas, data); el.innerHTML = this.kotak(j); }
    catch (e) { el.innerHTML = `<p class="note warn">${ic('alert-triangle')} ${esc(e.message)}</p>`; }
    UI.icons();
  },
};

const CADANGAN_SOALAN = [
  ['STRATEGI AI', 'Ringkasan eksekutif untuk mesyuarat', 'Sediakan ringkasan eksekutif prestasi Pusat Sumber Sekolah dan tugasan GPM untuk dibentangkan dalam mesyuarat pengurusan sekolah.'],
  ['STRATEGI AI', 'Punca kelewatan & intervensi', 'Analisis kemungkinan punca tugasan GPM tertangguh dan cadangkan intervensi yang sesuai mengikut keutamaan.'],
  ['STRATEGI AI', 'Pelan tindakan 30 hari', 'Cadangkan pelan tindakan 30 hari (mingguan) untuk meningkatkan skor KPI domain yang paling lemah dan menyelesaikan tugasan tertangguh.'],
  ['PANTAU AI', 'Draf mesej galakan untuk GPM', 'Draf satu mesej WhatsApp ringkas (maksimum 80 patah perkataan), sopan dan memberi semangat kepada GPM tentang tugasan tertangguh paling kritikal. Format: mesej sahaja, tanpa bahagian Fakta/Andaian.'],
  ['URUS AI', 'Status dokumentasi & eviden', 'Nilai status dokumentasi aktiviti PSS dan eviden, kenal pasti jurang laporan, dan cadangkan langkah melengkapkannya.'],
];
