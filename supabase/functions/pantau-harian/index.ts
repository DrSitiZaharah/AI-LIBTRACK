// AI-LIBTRACK — PANTAU AI: imbasan harian berjadual (dipanggil oleh pg_cron).
// Mengesan tugasan lewat, menghantar peringatan mengikut jadual, memaklumkan PGB dan
// mencipta cadangan intervensi (Menunggu Kelulusan PGB) bagi kelewatan >= 14 hari.
import { admin, bezaHari, hariIniMY, hantarPeringatan, json, logAgen, peringkat } from "../_shared/saluran.ts";

Deno.serve(async (req) => {
  // Hanya penjadual (kunci service role) boleh memanggil fungsi ini
  if (req.headers.get("Authorization") !== `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`) return json({ ralat: "Tidak dibenarkan" }, 401);
  const db = admin();
  const hari = hariIniMY();
  const { data: tugasan, error } = await db.from("tugasan").select("*").not("status", "in", '("Selesai dan Disahkan","Menunggu Pengesahan")');
  if (error) return json({ ralat: error.message }, 500);

  const ringkasan: Record<string, { dikesan: number; dijana: number }> = {};
  for (const t of tugasan ?? []) {
    const r = (ringkasan[t.sekolah_id] ??= { dikesan: 0, dijana: 0 });
    const lewat = bezaHari(t.tarikh_akhir, hari);
    if (lewat > 0) r.dikesan++;
    const pk = peringkat(lewat);
    if (!pk) continue;
    try {
      for (const s of pk.saluran) {
        const out = await hantarPeringatan(db, t, pk.kod, s as "whatsapp" | "emel");
        if (out && out.status !== "PENDUA_DIABAIKAN") r.dijana++;
      }
      if (pk.pgb) {
        const { data: sudah } = await db.from("peringatan").select("id").eq("kunci_unik", `${t.id}:${pk.kod}:sistem`).maybeSingle();
        if (!sudah) {
          await db.from("peringatan").insert({ sekolah_id: t.sekolah_id, tugasan_id: t.id, peringkat: pk.kod, saluran: "sistem", penerima: "PGB", status: pk.kod === "LEWAT14" ? "LAPORAN KELEWATAN DIJANA" : "PGB DIMAKLUMKAN", kunci_unik: `${t.id}:${pk.kod}:sistem`, mesej: `"${t.nama}" lewat ${lewat} hari. Catatan GPM: ${t.catatan_gpm || "tiada sebab direkodkan"}.` });
          await db.from("notifikasi").insert({ sekolah_id: t.sekolah_id, peranan: "PGB", tajuk: pk.kod === "LEWAT14" ? "Tugasan kritikal: lewat ≥ 14 hari" : "Tugasan lewat 7 hari", mesej: `"${t.nama}" lewat ${lewat} hari.`, sumber: "PANTAU AI", pautan: `#/tugasan?id=${t.id}` });
          if (pk.kod === "LEWAT14") {
            const { data: iv } = await db.from("intervensi").select("id").eq("tugasan_id", t.id).in("status", ["Menunggu Kelulusan PGB", "Sedang Dilaksanakan"]).maybeSingle();
            if (!iv) {
              await db.from("intervensi").insert({ sekolah_id: t.sekolah_id, tugasan_id: t.id, isu: `"${t.nama}" lewat ${lewat} hari.`, bukti: `Kemajuan ${t.kemajuan}%; catatan GPM: ${t.catatan_gpm || "tiada"}.`, cadangan_ai: "Sesi bimbingan bersemuka; tetapkan tarikh akhir baharu yang realistik dengan semakan mingguan; pertimbangkan agihan kerja kepada pengawas/AJK PSS.", objektif: "Tugasan diselesaikan dan disahkan dalam 14 hari.", pegawai_id: t.pegawai_id, status: "Menunggu Kelulusan PGB", sumber: "STRATEGI AI" });
              await logAgen(db, t.sekolah_id, "STRATEGI AI", "cadang_intervensi", "PANTAU AI: tugasan lewat ≥ 14 hari", `tugasan ${t.id}`, "Cadangan intervensi dihantar kepada PGB. Teguran rasmi tidak dihantar tanpa kelulusan.", "Menunggu Kelulusan PGB");
            }
          }
        }
      }
    } catch (e) {
      await logAgen(db, t.sekolah_id, "PANTAU AI", "imbas_tugasan", "Imbasan harian berjadual", `tugasan ${t.id}`, "Gagal", "Tidak Perlu", (e as Error).message);
    }
  }
  for (const [sek, r] of Object.entries(ringkasan)) {
    await logAgen(db, sek, "PANTAU AI", "imbas_tugasan", "Imbasan harian berjadual (pg_cron)", `tugasan aktif; tarikh ${hari}`, `${r.dikesan} tugasan tertangguh dikesan; ${r.dijana} peringatan diproses.`);
  }
  return json({ ok: true, hari, ringkasan });
});
