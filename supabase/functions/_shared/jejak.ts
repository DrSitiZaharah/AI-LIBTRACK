// AI-LIBTRACK 2.0 — TRACK AI: pemantauan kemajuan bacaan automatik BERASASKAN PERATURAN (bukan LLM).
// Kitaran: kesan (data bacaan, matlamat, kuiz) → putuskan (peraturan telus di bawah) → bertindak (kemas kini status matlamat,
// notis galakan kepada murid / ibu bapa, amaran kepada guru) → log (cadangan_ai + aktiviti_agen).
// Dijalankan setiap pagi melalui pantau-harian (pg_cron) atau secara manual oleh PGB/GPM.
import { SupabaseClient } from "npm:@supabase/supabase-js@2";

type R = Record<string, any>;
const hariMY = (n = 0) => new Date(Date.now() + 8 * 36e5 - n * 864e5).toISOString().slice(0, 10);
const uid = (p: string) => `${p}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

export const PERATURAN_TRACK = [
  "Matlamat tercapai (bacaan dalam tempoh matlamat ≥ sasaran) → status Tercapai + notis tahniah kepada murid (dan ibu bapa jika keizinan notifikasi tidak ditarik balik)",
  "Matlamat tamat tempoh tanpa dicapai → status Tamat + notis galakan lembut kepada murid untuk menetapkan matlamat baharu",
  "Tiada bacaan 7–13 hari → amaran 'senyap' kepada guru",
  "Minit 7 hari terakhir ≤ 50% daripada 7 hari sebelumnya (dan sebelumnya ≥ 30 minit) → amaran 'menurun' kepada guru",
  "Dua kuiz terakhir < 50% → amaran 'kefahaman' kepada guru",
  "Minit 7 hari terakhir ≥ 1.5× sebelumnya (dan ≥ 60 minit) → maklumat positif 'meningkat' kepada guru",
  "Amaran jenis sama bagi murid yang sama tidak diulang dalam 7 hari",
];

export async function jejakSekolah(db: SupabaseClient, sekolah_id: string, sebab: string) {
  const hariIni = hariMY(0);
  const { data: M0 } = await db.from("murid").select("id,dicipta").eq("sekolah_id", sekolah_id).eq("aktif", true);
  const M = (M0 ?? []) as R[];
  if (!M.length) return { sekolah_id, murid: 0, matlamat_tercapai: 0, matlamat_tamat: 0, amaran: 0 };
  const ids = M.map((m) => m.id);
  const [{ data: Rb }, { data: MT }, { data: KZ }, { data: lama }, { data: tarikNotif }] = await Promise.all([
    db.from("rekod_bacaan").select("murid_id,tarikh,minit,selesai").in("murid_id", ids).gte("tarikh", hariMY(120)),
    db.from("matlamat_bacaan").select("*").in("murid_id", ids).eq("status", "Aktif"),
    db.from("kuiz").select("murid_id,skor,bil_soalan,dijawab_pada").in("murid_id", ids).eq("status", "Dijawab").order("dijawab_pada", { ascending: false }),
    db.from("cadangan_ai").select("murid_id,output").eq("sekolah_id", sekolah_id).eq("komponen", "TRACK AI").gte("dicipta", hariMY(6) + "T00:00:00+08:00"),
    db.from("keizinan").select("murid_id").in("murid_id", ids).eq("jenis", "notifikasi").eq("setuju", false),
  ]);
  const B = (Rb ?? []) as R[];
  const notis: R[] = [], amaran: R[] = [];
  let tercapai = 0, tamat = 0;
  const tiadaNotif = new Set((tarikNotif ?? []).map((t) => t.murid_id));

  // 1. Matlamat
  for (const g of (MT ?? []) as R[]) {
    const r = B.filter((x) => x.murid_id === g.murid_id && x.tarikh >= g.mula && x.tarikh <= g.tamat);
    const capai = g.jenis === "buku" ? r.filter((x) => x.selesai).length : g.jenis === "minit" ? r.reduce((a, x) => a + (x.minit || 0), 0) : new Set(r.map((x) => x.tarikh)).size;
    const label = `${g.sasaran} ${g.jenis === "buku" ? "buku" : g.jenis === "minit" ? "minit" : "hari membaca"}`;
    if (capai >= g.sasaran) {
      await db.from("matlamat_bacaan").update({ status: "Tercapai" }).eq("id", g.id);
      tercapai++;
      notis.push({ sekolah_id, murid_id: g.murid_id, untuk: "MURID", tajuk: "Tahniah! Matlamat tercapai 🎉", mesej: `Anda telah mencapai matlamat ${label}. Usaha anda membuahkan hasil! Mahu tetapkan matlamat baharu yang lebih mencabar sedikit?`, dihantar_oleh: "TRACK AI" });
      if (!tiadaNotif.has(g.murid_id)) notis.push({ sekolah_id, murid_id: g.murid_id, untuk: "IBUBAPA", tajuk: "Anak anda mencapai matlamat bacaan", mesej: `Anak anda telah mencapai matlamat bacaan ${label}. Pujian daripada ibu bapa amat bermakna untuk anak!`, dihantar_oleh: "TRACK AI" });
    } else if (g.tamat < hariIni) {
      await db.from("matlamat_bacaan").update({ status: "Tamat" }).eq("id", g.id);
      tamat++;
      notis.push({ sekolah_id, murid_id: g.murid_id, untuk: "MURID", tajuk: "Matlamat tamat tempoh", mesej: `Tempoh matlamat ${label} telah tamat (${capai}/${g.sasaran}). Tidak mengapa — setiap bacaan tetap bermakna. Cuba tetapkan matlamat baharu yang sesuai dengan anda.`, dihantar_oleh: "TRACK AI" });
    }
  }

  // 2. Amaran trend untuk guru
  const sudah = new Set((lama ?? []).map((l) => `${l.murid_id}:${l.output?.jenis}`));
  for (const m of M) {
    const r = B.filter((x) => x.murid_id === m.id);
    const a7 = r.filter((x) => x.tarikh >= hariMY(6)).reduce((a, x) => a + (x.minit || 0), 0);
    const p7 = r.filter((x) => x.tarikh < hariMY(6) && x.tarikh >= hariMY(13)).reduce((a, x) => a + (x.minit || 0), 0);
    const akhir = r.map((x) => x.tarikh).sort().pop();
    const senyap = akhir ? Math.round((Date.parse(hariIni) - Date.parse(akhir)) / 864e5) : null;
    const kz = ((KZ ?? []) as R[]).filter((k) => k.murid_id === m.id).slice(0, 2);
    const calon: R[] = [];
    if (senyap != null && senyap >= 7 && senyap <= 13) calon.push({ jenis: "senyap", tahap: "perhatian", mesej: `Tiada rekod bacaan selama ${senyap} hari.`, data: { hari_tanpa_bacaan: senyap } });
    if (p7 >= 30 && a7 <= p7 * 0.5) calon.push({ jenis: "menurun", tahap: "perhatian", mesej: `Minit membaca menurun: ${a7} minit (7 hari terakhir) berbanding ${p7} minit sebelumnya.`, data: { minit_7h: a7, minit_7h_sebelum: p7 } });
    if (kz.length === 2 && kz.every((k) => k.skor / k.bil_soalan < 0.5)) calon.push({ jenis: "kefahaman", tahap: "perhatian", mesej: "Dua kuiz kefahaman terakhir di bawah 50% — mungkin perlu bahan pada tahap lebih sesuai atau bacaan berpandu.", data: { kuiz: kz.map((k) => `${k.skor}/${k.bil_soalan}`) } });
    if (a7 >= 60 && a7 >= p7 * 1.5 && p7 > 0) calon.push({ jenis: "meningkat", tahap: "positif", mesej: `Minit membaca meningkat: ${a7} minit berbanding ${p7} minit minggu sebelumnya. Wajar dipuji!`, data: { minit_7h: a7, minit_7h_sebelum: p7 } });
    for (const c of calon) if (!sudah.has(`${m.id}:${c.jenis}`)) amaran.push({ sekolah_id, murid_id: m.id, komponen: "TRACK AI", pengguna_auth: null, ringkasan_input: `jejak:${hariIni}`, output: { ...c, peraturan: true }, model: null });
  }

  if (notis.length) await db.from("notis").insert(notis);
  if (amaran.length) await db.from("cadangan_ai").insert(amaran);
  const masa = new Date().toISOString();
  const log = { id: uid("AG"), sekolah_id, dicipta: masa, agen: "TRACK AI", alat: "jejak_bacaan", masa, sebab, status_kelulusan: "Tidak Perlu", ralat: null,
    data_digunakan: `${M.length} murid, ${B.length} rekod bacaan (120 hari), ${(MT ?? []).length} matlamat aktif`,
    keputusan: `${tercapai} matlamat tercapai, ${tamat} matlamat tamat tempoh, ${amaran.length} amaran/maklumat guru, ${notis.length} notis dihantar (peraturan, tanpa LLM).` };
  await db.from("rekod").insert({ jadual: "aktiviti_agen", id: log.id, sekolah_id, data: log });
  return { sekolah_id, murid: M.length, matlamat_tercapai: tercapai, matlamat_tamat: tamat, amaran: amaran.length, notis: notis.length };
}
