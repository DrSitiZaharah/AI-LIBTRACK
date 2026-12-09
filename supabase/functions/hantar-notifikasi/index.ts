// AI-LIBTRACK — hantar-notifikasi: penghantaran sebenar e-mel (Gmail SMTP / Brevo) [WhatsApp Cloud API akan ditambah].
// Kawalan keselamatan di pelayan:
//  - Pemanggil mesti log masuk dan mempunyai profil AI-LIBTRACK.
//  - Penerima mesti pengguna aktif dalam SEKOLAH YANG SAMA (dibaca melalui RLS) — bukan alamat bebas.
//  - Persetujuan penerima untuk saluran berkenaan diwajibkan.
//  - Pencegahan pendua (kunci_unik) & had harian setiap penerima disemak di pelayan.
//  - Kelayakan (GMAIL_USER + GMAIL_APP_PASSWORD, atau BREVO_API_KEY) kekal sebagai Supabase secrets.
import { createClient } from "npm:@supabase/supabase-js@2";
import { emelSah, hantarEmel, hariMY } from "../_shared/emel.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const HAD_HARIAN = 20;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ralat: "Kaedah tidak dibenarkan" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  const apikey = req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, apikey, { global: { headers: { Authorization: auth } } });
  const { data: u } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u?.user) return json({ ralat: "Sesi tidak sah. Sila log masuk semula." }, 401);
  const { data: profil } = await sb.from("profil").select("pengguna_id,sekolah_id,peranan").maybeSingle();
  if (!profil) return json({ ralat: "Akaun tiada profil AI-LIBTRACK." }, 403);

  const b = await req.json().catch(() => ({})) as { saluran?: string; penerima_id?: string; subjek?: string; mesej?: string; kunci_unik?: string; ujian?: boolean };
  const saluran = b.saluran;
  if (saluran !== "emel") return json({ ralat: "Saluran belum disokong oleh pelayan." }, 400);
  const subjek = String(b.subjek ?? "").slice(0, 200).trim();
  const mesej = String(b.mesej ?? "").slice(0, 6000).trim();
  if (!b.penerima_id || !subjek || !mesej) return json({ ralat: "Input tidak lengkap." }, 400);

  // Penerima: pengguna dalam sekolah yang sama (RLS menapis sekolah lain)
  const { data: pr } = await sb.from("rekod").select("data,sekolah_id").eq("jadual", "pengguna").eq("id", b.penerima_id).maybeSingle();
  const p = pr?.data as Record<string, unknown> | undefined;
  if (!p || pr!.sekolah_id !== profil.sekolah_id || p.aktif === false) return json({ ralat: "Penerima tidak sah bagi sekolah anda." }, 403);
  if (b.ujian && b.penerima_id !== profil.pengguna_id) return json({ ralat: "E-mel ujian hanya boleh dihantar kepada diri sendiri." }, 403);
  const ke = String(p.emel_notifikasi || p.emel || "").trim();
  if (!emelSah(ke)) return json({ ralat: "Alamat e-mel penerima tidak sah." }, 400);

  // Persetujuan (kecuali e-mel ujian kepada diri sendiri)
  if (!b.ujian) {
    const { data: ps } = await sb.from("rekod").select("data").eq("jadual", "persetujuan_notifikasi").eq("sekolah_id", profil.sekolah_id)
      .eq("data->>pengguna_id", b.penerima_id).eq("data->>saluran", "emel");
    if (!(ps ?? []).some((x) => (x.data as { setuju?: boolean }).setuju)) return json({ ralat: "Penerima belum memberi persetujuan menerima e-mel.", status: "DISEKAT" }, 409);
  }

  // Had harian setiap penerima
  const hari = hariMY(); // waktu Malaysia
  const { count } = await sb.from("rekod").select("id", { count: "exact", head: true }).eq("jadual", "hantaran").eq("sekolah_id", profil.sekolah_id)
    .eq("data->>penerima_id", b.penerima_id).eq("data->>hari", hari);
  if ((count ?? 0) >= HAD_HARIAN) return json({ ralat: "Had harian penerima dicapai.", status: "DISEKAT" }, 429);

  // Pencegahan pendua di pelayan: kunci_unik hanya boleh dihantar sekali
  const kunci = `${profil.sekolah_id}:${b.kunci_unik || crypto.randomUUID()}`;
  const rekod = { jadual: "hantaran", id: kunci, sekolah_id: profil.sekolah_id,
    data: { id: kunci, sekolah_id: profil.sekolah_id, saluran, penerima_id: b.penerima_id, hari, oleh: profil.pengguna_id, masa: new Date().toISOString(), status: "MENGHANTAR" } };
  const { data: masuk, error: e1 } = await sb.from("rekod").upsert(rekod, { onConflict: "jadual,id", ignoreDuplicates: true }).select("id");
  if (e1) return json({ ralat: "Gagal merekod hantaran: " + e1.message }, 500);
  if (!masuk?.length) return json({ status: "PENDUA", ralat: "Peringatan ini telah dihantar sebelum ini." }, 409);

  try {
    const id = await hantarEmel(ke, String(p.nama ?? ""), subjek, mesej);
    await sb.from("rekod").update({ data: { ...rekod.data, status: "DIHANTAR", id_mesej: id } }).eq("jadual", "hantaran").eq("id", kunci);
    return json({ status: "DIHANTAR", id_mesej: id, ke: ke.replace(/^(.{2}).*(@.*)$/, "$1***$2") });
  } catch (e) {
    // Benarkan cubaan semula: buang rekod hantaran yang gagal
    await sb.from("rekod").delete().eq("jadual", "hantaran").eq("id", kunci);
    return json({ ralat: (e as Error).message }, 502);
  }
});
