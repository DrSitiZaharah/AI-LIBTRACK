// AI-LIBTRACK — hantar satu peringatan atas permintaan aplikasi (pengguna log masuk).
// Pelayar hanya menghantar ID; mesej, penerima dan kunci API ditentukan di pelayan.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { admin, cors, env, hantarPeringatan, json } from "../_shared/saluran.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ralat: "Kaedah tidak dibenarkan" }, 405);

  // Sahkan identiti pemanggil melalui JWT Supabase Auth
  const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const pengguna = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: `Bearer ${jwt}` } } });
  const { data: auth } = await pengguna.auth.getUser();
  if (!auth?.user) return json({ ralat: "Sesi tidak sah" }, 401);

  const body = await req.json().catch(() => ({}));
  const { tugasan_id, saluran, peringkat } = body as { tugasan_id?: string; saluran?: string; peringkat?: string };
  if (!tugasan_id || !["whatsapp", "emel"].includes(saluran ?? "") || !["AWAL", "HARI_AKHIR", "LEWAT3", "LEWAT7"].includes(peringkat ?? "")) {
    return json({ ralat: "Input tidak sah" }, 400);
  }

  const db = admin();
  const { data: p } = await db.from("pengguna").select("sekolah_id,peranan,aktif").eq("id", auth.user.id).single();
  const { data: t } = await db.from("tugasan").select("*").eq("id", tugasan_id).single();
  // Pengasingan sekolah & kawalan peranan
  if (!p?.aktif || !t || t.sekolah_id !== p.sekolah_id || !["PGB", "GPM", "ADMIN"].includes(p.peranan)) return json({ ralat: "Tiada akses" }, 403);
  if (["Selesai dan Disahkan", "Menunggu Pengesahan"].includes(t.status)) return json({ ralat: "Peringatan dihentikan bagi tugasan ini" }, 409);

  const out = await hantarPeringatan(db, t, peringkat!, saluran as "whatsapp" | "emel");
  await db.from("log_audit").insert({ sekolah_id: t.sekolah_id, pengguna_id: auth.user.id, tindakan: "Peringatan dihantar melalui backend", butiran: `${tugasan_id}:${peringkat}:${saluran} → ${out?.status}` });
  if (out?.status === "GAGAL") return json({ ralat: out.ralat }, 502);
  return json({ status: out?.status, id_mesej: (out as { id_mesej_luar?: string })?.id_mesej_luar ?? null });
});
