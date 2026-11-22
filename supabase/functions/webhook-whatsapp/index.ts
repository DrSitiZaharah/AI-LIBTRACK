// AI-LIBTRACK — Webhook WhatsApp Cloud API: menerima respons dua hala GPM.
// GET  : pengesahan webhook (hub.verify_token)
// POST : mesej masuk; tandatangan X-Hub-Signature-256 disahkan dengan WA_APP_SECRET.
import { admin, env, json, logAgen } from "../_shared/saluran.ts";

async function tandatanganSah(raw: string, sig: string | null) {
  if (!sig?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env("WA_APP_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  const a = sig.slice(7);
  if (a.length !== hex.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ hex.charCodeAt(i);
  return d === 0;
}

function tafsir(teks: string) {
  const s = teks.trim().toUpperCase();
  if (s === "1" || s.startsWith("SELESAI")) return "SELESAI";
  if (s === "2" || s.startsWith("DALAM PROSES")) return "DALAM PROSES";
  if (s === "3" || s.startsWith("PERLU BANTUAN")) return "PERLU BANTUAN";
  return null;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    if (url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === env("WA_VERIFY_TOKEN")) {
      return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
    }
    return new Response("Dilarang", { status: 403 });
  }
  const raw = await req.text();
  if (!(await tandatanganSah(raw, req.headers.get("X-Hub-Signature-256")))) return json({ ralat: "Tandatangan tidak sah" }, 401);

  const db = admin();
  const body = JSON.parse(raw);
  for (const entry of body.entry ?? []) for (const ch of entry.changes ?? []) {
    const v = ch.value ?? {};
    // Kemas kini status penghantaran (sent/delivered/read/failed)
    for (const st of v.statuses ?? []) {
      await db.from("peringatan").update({ status: st.status === "failed" ? "GAGAL" : `DIHANTAR (${st.status})`, ralat: st.errors?.[0]?.title ?? null }).eq("id_mesej_luar", st.id);
    }
    for (const m of v.messages ?? []) {
      const teks = m.button?.text ?? m.interactive?.button_reply?.title ?? m.text?.body ?? "";
      const respons = tafsir(teks);
      const konteks = m.context?.id;
      if (!respons || !konteks) continue;
      // Kaitkan balasan dengan peringatan asal & sahkan identiti nombor penerima
      const { data: p } = await db.from("peringatan").select("id,sekolah_id,tugasan_id,penerima_id").eq("id_mesej_luar", konteks).maybeSingle();
      if (!p) continue;
      const { data: g } = await db.from("pengguna").select("telefon").eq("id", p.penerima_id).single();
      if (!g?.telefon || g.telefon.replace(/\D/g, "") !== String(m.from).replace(/\D/g, "")) {
        await logAgen(db, p.sekolah_id, "PANTAU AI", "terima_respons", "Webhook WhatsApp", `mesej ${m.id}`, "Ditolak", "Tidak Perlu", "Nombor pengirim tidak sepadan dengan penerima");
        continue;
      }
      const { error } = await db.from("respons_whatsapp").insert({ sekolah_id: p.sekolah_id, tugasan_id: p.tugasan_id, peringatan_id: p.id, respons, pengguna_id: p.penerima_id, saluran: "whatsapp", id_mesej_luar: m.id });
      if (error) continue; // pendua (id_mesej_luar unik)
      let keputusan = "";
      if (respons === "SELESAI") {
        // PANTAU AI tidak mengesahkan penyelesaian — hanya menandakan untuk pengesahan PGB
        await db.from("tugasan").update({ status: "Menunggu Pengesahan", kemajuan: 100, tarikh_dihantar: new Date().toISOString().slice(0, 10) }).eq("id", p.tugasan_id);
        await db.from("notifikasi").insert({ sekolah_id: p.sekolah_id, peranan: "PGB", tajuk: "Tugasan menunggu pengesahan", mesej: "GPM melaporkan SELESAI melalui WhatsApp.", sumber: "PANTAU AI", pautan: `#/tugasan?id=${p.tugasan_id}` });
        keputusan = "Status dilaporkan direkod; menunggu pengesahan PGB; eviden diminta jika tiada.";
      } else if (respons === "DALAM PROSES") {
        await db.from("notifikasi").insert({ sekolah_id: p.sekolah_id, pengguna_id: p.penerima_id, tajuk: "Anggaran tarikh siap", mesej: "Sila nyatakan anggaran tarikh siap dalam AI-LIBTRACK.", sumber: "PANTAU AI", pautan: `#/tugasan?id=${p.tugasan_id}` });
        keputusan = "Kemajuan direkod; anggaran tarikh siap diminta.";
      } else {
        await db.from("sesi_bimbingan").insert({ sekolah_id: p.sekolah_id, tugasan_id: p.tugasan_id, perkara: "Permohonan bantuan melalui WhatsApp", status: "Permohonan Baharu", dimohon_oleh: p.penerima_id });
        await db.from("notifikasi").insert({ sekolah_id: p.sekolah_id, peranan: "PGB", tajuk: "Permohonan bantuan GPM", mesej: "GPM memilih PERLU BANTUAN.", sumber: "PANTAU AI", pautan: "#/bimbingan" });
        keputusan = "Permohonan bantuan dibuka; PGB dimaklumkan; sesi bimbingan dicadangkan.";
      }
      await logAgen(db, p.sekolah_id, "PANTAU AI", "terima_respons", `Respons WhatsApp: ${respons}`, `peringatan ${p.id}`, keputusan, respons === "SELESAI" ? "Menunggu Pengesahan PGB" : "Tidak Perlu");
    }
  }
  return json({ ok: true });
});
