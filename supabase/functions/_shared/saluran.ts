// AI-LIBTRACK — saluran penghantaran rasmi (dikongsi oleh Edge Functions).
// Semua kunci dibaca daripada Supabase secrets; tiada kunci dalam pelayar.
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`Secret ${k} belum ditetapkan`);
  return v;
};
export const admin = (): SupabaseClient => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

export const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

export const PERINGKAT = [
  { kod: "AWAL", min: -3, max: -1, saluran: ["emel"], pgb: false },
  { kod: "HARI_AKHIR", min: 0, max: 2, saluran: ["whatsapp", "emel"], pgb: false },
  { kod: "LEWAT3", min: 3, max: 6, saluran: ["whatsapp"], pgb: false },
  { kod: "LEWAT7", min: 7, max: 13, saluran: ["whatsapp", "emel"], pgb: true },
  { kod: "LEWAT14", min: 14, max: Infinity, saluran: [], pgb: true },
] as const;
export const peringkat = (hari: number) => PERINGKAT.find((p) => hari >= p.min && hari <= p.max) ?? null;

const BULAN = ["Januari", "Februari", "Mac", "April", "Mei", "Jun", "Julai", "Ogos", "September", "Oktober", "November", "Disember"];
export const fmtT = (s: string) => { const d = new Date(s + "T00:00:00"); return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`; };
export const hariIniMY = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10); // Asia/Kuala_Lumpur
export const bezaHari = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** WhatsApp Business Platform (Cloud API) — mesej templat yang diluluskan Meta.
 *  Templat contoh "peringatan_tugasan_gpm" (bahasa: ms) dengan 4 pemboleh ubah badan:
 *  {{1}} nama tugasan, {{2}} tarikh akhir, {{3}} status, {{4}} tempoh kelewatan;
 *  dan 3 butang Balas Pantas: SELESAI, DALAM PROSES, PERLU BANTUAN. */
export async function hantarWhatsApp(to: string, templat: string, param: string[]) {
  const res = await fetch(`https://graph.facebook.com/v21.0/${env("WA_PHONE_NUMBER_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WA_ACCESS_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", to: to.replace(/[^\d]/g, ""), type: "template",
      template: { name: templat, language: { code: "ms" }, components: [{ type: "body", parameters: param.map((text) => ({ type: "text", text })) }] },
    }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j?.error?.message ?? `WhatsApp HTTP ${res.status}`);
  return j.messages?.[0]?.id as string;
}

/** E-mel transaksi melalui Resend (boleh diganti dengan Gmail API — lihat README-INTEGRASI.md). */
export async function hantarEmel(to: string, subjek: string, teks: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("EMEL_PENGIRIM"), to: [to], subject: subjek, text: teks }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j?.message ?? `E-mel HTTP ${res.status}`);
  return j.id as string;
}

type Tugasan = { id: string; sekolah_id: string; nama: string; tarikh_akhir: string; status: string; kemajuan: number; pegawai_id: string };

/** Hantar satu peringatan dengan semua kawalan: persetujuan, pendua, had harian, percubaan semula, log status. */
export async function hantarPeringatan(db: SupabaseClient, t: Tugasan, kod: string, saluran: "whatsapp" | "emel") {
  const kunci_unik = `${t.id}:${kod}:${saluran}`;
  const { data: ada } = await db.from("peringatan").select("id").eq("kunci_unik", kunci_unik).not("status", "like", "GAGAL%").maybeSingle();
  if (ada) return { status: "PENDUA_DIABAIKAN" };

  const { data: g } = await db.from("pengguna").select("id,nama,emel,telefon,aktif").eq("id", t.pegawai_id).single();
  const { data: cfg } = await db.from("tetapan").select("*").eq("sekolah_id", t.sekolah_id).single();
  const asas = { sekolah_id: t.sekolah_id, tugasan_id: t.id, peringkat: kod, saluran, penerima_id: g.id, kunci_unik };

  const { data: setuju } = await db.from("persetujuan_notifikasi").select("setuju").eq("pengguna_id", g.id).eq("saluran", saluran).maybeSingle();
  if (!setuju?.setuju) return (await db.from("peringatan").insert({ ...asas, status: "DISEKAT: Tiada persetujuan penerima" }).select().single()).data;

  const hari = hariIniMY();
  const { count } = await db.from("peringatan").select("id", { count: "exact", head: true }).eq("penerima_id", g.id).gte("masa", hari).eq("status", "DIHANTAR");
  if ((count ?? 0) >= (cfg?.had_harian ?? 15)) return (await db.from("peringatan").insert({ ...asas, status: "DISEKAT: Had harian dicapai" }).select().single()).data;

  const aktif = cfg?.mod === "produksi" && (saluran === "whatsapp" ? cfg.wa_aktif : cfg.emel_aktif);
  if (!aktif) return (await db.from("peringatan").insert({ ...asas, status: "SIMULASI — tidak dihantar" }).select().single()).data;

  const lewat = bezaHari(t.tarikh_akhir, hari);
  const tempoh = lewat > 0 ? `${lewat} hari` : lewat === 0 ? "Tarikh akhir hari ini" : `Belum lewat (${-lewat} hari lagi)`;
  const pautan = `${Deno.env.get("APP_URL") ?? ""}#/tugasan?id=${t.id}`;
  const subjek = `[AI-LIBTRACK] Peringatan Tugasan: ${t.nama}`;
  const teks = `Tuan/Puan ${g.nama},\n\nTugasan berikut memerlukan perhatian:\n\nNama Tugasan: ${t.nama}\nTarikh Akhir: ${fmtT(t.tarikh_akhir)}\nStatus: ${t.status} (${t.kemajuan}%)\nTempoh Kelewatan: ${tempoh}\n\nSila kemas kini status melalui pautan selamat (log masuk diperlukan):\n${pautan}\n\nPANTAU AI\nSistem AI-LIBTRACK`;
  const { data: row, error } = await db.from("peringatan").insert({ ...asas, status: "MENGHANTAR", subjek: saluran === "emel" ? subjek : null, mesej: teks, penerima: saluran === "whatsapp" ? g.telefon?.slice(0, 5) + "****" : g.emel }).select().single();
  if (error) return { status: "PENDUA_DIABAIKAN" }; // indeks unik menghalang penghantaran serentak

  let ralat = "";
  for (let cubaan = 1; cubaan <= 3; cubaan++) {
    try {
      const id = saluran === "whatsapp"
        ? await hantarWhatsApp(g.telefon, cfg.wa_templat, [t.nama, fmtT(t.tarikh_akhir), t.status, tempoh])
        : await hantarEmel(g.emel, subjek, teks);
      await db.from("peringatan").update({ status: "DIHANTAR", id_mesej_luar: id, cubaan }).eq("id", row.id);
      return { ...row, status: "DIHANTAR" };
    } catch (e) {
      ralat = (e as Error).message;
      await new Promise((r) => setTimeout(r, 1000 * cubaan));
    }
  }
  await db.from("peringatan").update({ status: "GAGAL", ralat, cubaan: 3 }).eq("id", row.id);
  return { ...row, status: "GAGAL", ralat };
}

export async function logAgen(db: SupabaseClient, sekolah_id: string, agen: string, alat: string, sebab: string, data_digunakan: string, keputusan: string, status_kelulusan = "Tidak Perlu", ralat: string | null = null) {
  await db.from("aktiviti_agen").insert({ sekolah_id, agen, alat, sebab, data_digunakan, keputusan, status_kelulusan, ralat });
}
