// AI-LIBTRACK — webhook-twilio: respons dua hala WhatsApp (Twilio).
//  - Mesej masuk GPM (1 SELESAI / 2 DALAM PROSES / 3 PERLU BANTUAN) → direkod & diproses oleh PANTAU AI.
//  - Status penghantaran (delivered/read/failed) → kemas kini rekod peringatan.
// Keselamatan: tandatangan X-Twilio-Signature disahkan dengan TWILIO_AUTH_TOKEN; nombor pengirim mesti
// sepadan dengan telefon pengguna berdaftar; PANTAU AI tidak mengesahkan penyelesaian (PGB yang mengesahkan).
import { createClient } from "npm:@supabase/supabase-js@2";
import { digit, tafsirRespons, tandatanganTwilioSah, urlWebhook } from "../_shared/whatsapp.ts";

type R = Record<string, any>;
const twiml = (teks?: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${teks ? `<Message>${teks.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</Message>` : ""}</Response>`, { headers: { "Content-Type": "text/xml" } });
const uid = (p: string) => `${p}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Dilarang", { status: 405 });
  const param = Object.fromEntries(new URLSearchParams(await req.text())) as Record<string, string>;
  if (!(await tandatanganTwilioSah(urlWebhook(), param, req.headers.get("X-Twilio-Signature")))) return new Response("Tandatangan tidak sah", { status: 401 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const masa = new Date().toISOString();

  // ---------- 1. Status penghantaran ----------
  if (param.MessageStatus && !param.Body) {
    const st = param.MessageStatus;
    if (!["delivered", "read", "failed", "undelivered"].includes(st)) return twiml();
    const { data: rows } = await db.from("rekod").select("id,data").eq("jadual", "peringatan").eq("data->>id_mesej_luar", param.MessageSid);
    for (const r of rows ?? []) {
      const gagal = st === "failed" || st === "undelivered";
      const ralat = gagal ? (param.ErrorCode === "63016" ? "Di luar tetingkap 24 jam — GPM perlu menghantar mesej ke nombor WhatsApp sistem dahulu (Sandbox)." : `Twilio ${param.ErrorCode ?? st}`) : null;
      await db.from("rekod").update({ data: { ...r.data, status: gagal ? "GAGAL" : `DIHANTAR (${st === "read" ? "dibaca" : "diterima"})`, ralat }, dikemaskini: masa }).eq("jadual", "peringatan").eq("id", r.id);
    }
    return twiml();
  }

  // ---------- 2. Mesej masuk daripada GPM ----------
  const dari = digit(String(param.From ?? "").replace(/^whatsapp:/, ""));
  const badan = String(param.Body ?? "").trim();
  if (/^join\s/i.test(badan)) return twiml(); // mesej sertai Sandbox
  const { data: urs } = await db.from("rekod").select("sekolah_id,data").eq("jadual", "pengguna");
  const u = (urs ?? []).map((x) => x.data as R).find((x) => x.aktif !== false && x.telefon && digit(x.telefon) === dari);
  if (!u) return twiml("Nombor ini tidak berdaftar dalam AI-LIBTRACK. Sila daftar nombor telefon di Tetapan Sistem → Profil.");
  const respons = tafsirRespons(badan);
  if (!respons) return twiml("AI-LIBTRACK: balas dengan 1 (SELESAI), 2 (DALAM PROSES) atau 3 (PERLU BANTUAN) bagi peringatan tugasan terakhir.");

  const S = u.sekolah_id;
  const { data: pr } = await db.from("rekod").select("data").eq("jadual", "peringatan").eq("sekolah_id", S)
    .eq("data->>penerima_id", u.id).eq("data->>saluran", "whatsapp").like("data->>status", "DIHANTAR%");
  const senarai = (pr ?? []).map((x) => x.data as R).filter((p) => p.tugasan_id).sort((a, b) => String(b.masa).localeCompare(String(a.masa)));
  const p = senarai.find((x) => x.id_mesej_luar && x.id_mesej_luar === param.OriginalRepliedMessageSid) ?? senarai[0];
  if (!p) return twiml("Tiada peringatan tugasan aktif untuk dibalas.");
  const { data: tr } = await db.from("rekod").select("data").eq("jadual", "tugasan").eq("id", p.tugasan_id).maybeSingle();
  const t = tr?.data as R | undefined;
  if (!t) return twiml("Tugasan tidak ditemui.");

  const rid = `RW-${param.MessageSid}`;
  const { data: ada } = await db.from("rekod").select("id").eq("jadual", "respons_whatsapp").eq("id", rid).maybeSingle();
  if (ada) return twiml(); // Twilio menghantar semula — abaikan pendua

  const baru: [string, R][] = [["respons_whatsapp", { id: rid, sekolah_id: S, dicipta: masa, tugasan_id: t.id, peringatan_id: p.id, respons, catatan: "", anggaran_siap: null, pengguna_id: u.id, saluran: "whatsapp", masa, id_mesej_luar: param.MessageSid }]];
  const notif = (o: R) => baru.push(["notifikasi", { id: uid("NF"), sekolah_id: S, dicipta: masa, pengguna_id: null, peranan: null, dibaca: false, sumber: "PANTAU AI", pautan: "", ...o }]);
  let keputusan = "", balas = "";
  if (respons === "SELESAI") {
    await db.from("rekod").update({ data: { ...t, status: "Menunggu Pengesahan", kemajuan: 100, tarikh_dihantar: masa.slice(0, 10), dikemaskini: masa }, dikemaskini: masa }).eq("jadual", "tugasan").eq("id", t.id);
    baru.push(["kemajuan_tugasan", { id: uid("KT"), sekolah_id: S, dicipta: masa, tugasan_id: t.id, kemajuan: 100, status: "Menunggu Pengesahan", catatan: "Dilaporkan SELESAI melalui WhatsApp.", oleh: u.id, masa }]);
    notif({ peranan: "PGB", tajuk: "Tugasan menunggu pengesahan", mesej: `GPM melaporkan "${t.nama}" SELESAI melalui WhatsApp. Pengesahan PGB diperlukan.`, pautan: `#/tugasan?id=${t.id}` });
    keputusan = "Status dilaporkan direkod; tugasan menunggu pengesahan PGB. PANTAU AI tidak mengesahkan penyelesaian.";
    balas = `Terima kasih. "${t.nama}" ditanda SELESAI dan kini menunggu pengesahan Pengetua. Sila muat naik eviden dalam AI-LIBTRACK.`;
  } else if (respons === "DALAM PROSES") {
    baru.push(["kemajuan_tugasan", { id: uid("KT"), sekolah_id: S, dicipta: masa, tugasan_id: t.id, kemajuan: t.kemajuan, status: t.status, catatan: "Respons WhatsApp: DALAM PROSES.", oleh: u.id, masa }]);
    notif({ pengguna_id: u.id, tajuk: "Anggaran tarikh siap", mesej: `Sila nyatakan anggaran tarikh siap bagi "${t.nama}".`, pautan: `#/tugasan?id=${t.id}` });
    keputusan = "Kemajuan direkod; anggaran tarikh siap diminta.";
    balas = `Terima kasih. Kemajuan "${t.nama}" direkod. Sila kemas kini anggaran tarikh siap dalam AI-LIBTRACK.`;
  } else {
    baru.push(["sesi_bimbingan", { id: uid("SB"), sekolah_id: S, dicipta: masa, tugasan_id: t.id, intervensi_id: null, perkara: `Bantuan diperlukan bagi "${t.nama}" (melalui WhatsApp)`, objektif: "", tarikh: null, status: "Permohonan Baharu", hasil: "", dimohon_oleh: u.id }]);
    notif({ peranan: "PGB", tajuk: "Permohonan bantuan GPM", mesej: `GPM memohon bantuan bagi "${t.nama}" melalui WhatsApp.`, pautan: "#/bimbingan" });
    keputusan = "Rekod permohonan bantuan dibuka; PGB dimaklumkan; sesi bimbingan dicadangkan.";
    balas = `Terima kasih. Permohonan bantuan bagi "${t.nama}" telah dihantar kepada Pengetua.`;
  }
  baru.push(["aktiviti_agen", { id: uid("AG"), sekolah_id: S, dicipta: masa, agen: "PANTAU AI", alat: "terima_respons", masa, sebab: `Respons WhatsApp GPM: ${respons}`, data_digunakan: `tugasan ${t.id}; peringatan ${p.id}`, keputusan, status_kelulusan: respons === "SELESAI" ? "Menunggu Pengesahan PGB" : "Tidak Perlu", ralat: null }]);
  const { error } = await db.from("rekod").insert(baru.map(([jadual, d]) => ({ jadual, id: d.id, sekolah_id: S, data: d })));
  if (error) return twiml("Maaf, respons tidak dapat direkod. Sila kemas kini terus dalam AI-LIBTRACK.");
  return twiml(balas);
});
