// AI-LIBTRACK — hantar-notifikasi: penghantaran sebenar e-mel (Gmail SMTP / Brevo) [WhatsApp Cloud API akan ditambah].
// Kawalan keselamatan di pelayan:
//  - Pemanggil mesti log masuk dan mempunyai profil AI-LIBTRACK.
//  - Penerima mesti pengguna aktif dalam SEKOLAH YANG SAMA (dibaca melalui RLS) — bukan alamat bebas.
//  - Persetujuan penerima untuk saluran berkenaan diwajibkan.
//  - Pencegahan pendua (kunci_unik) & had harian setiap penerima disemak di pelayan.
//  - Kelayakan (GMAIL_USER + GMAIL_APP_PASSWORD, atau BREVO_API_KEY) kekal sebagai Supabase secrets.
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const HAD_HARIAN = 20;
const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function htmlEmel(subjek: string, mesej: string) {
  const isi = escHtml(mesej).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#0d9488">$1</a>').replace(/\n/g, "<br>");
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif">
<div style="max-width:600px;margin:24px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0">
<div style="background:#0f2a4a;color:#fff;padding:16px 22px;font-weight:700;font-size:18px">AI-LIBTRACK <span style="color:#c9a227;font-weight:600;font-size:13px">· PANTAU AI</span></div>
<div style="padding:22px;color:#1e293b;font-size:14px;line-height:1.6"><h2 style="margin:0 0 12px;font-size:16px;color:#0f2a4a">${escHtml(subjek)}</h2><div style="font-family:Consolas,Menlo,monospace;font-size:13px;white-space:normal">${isi}</div></div>
<div style="padding:12px 22px;background:#f8fafc;color:#64748b;font-size:12px">Pemantauan Pintar, Pengurusan Cekap, Kepimpinan Berimpak. — E-mel automatik; anda menerimanya kerana telah memberi persetujuan dalam AI-LIBTRACK.</div>
</div></body></html>`;
}

async function hantarEmel(ke: string, nama: string, subjek: string, mesej: string) {
  const gUser = Deno.env.get("GMAIL_USER"), gPass = (Deno.env.get("GMAIL_APP_PASSWORD") ?? "").replace(/\s+/g, "");
  if (gUser && gPass) {
    // Gmail SMTP (port 465 SSL — port 25/587 disekat di Edge Functions)
    const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: gUser, pass: gPass } });
    try {
      const info = await t.sendMail({ from: `"AI-LIBTRACK (PANTAU AI)" <${gUser}>`, to: { name: nama, address: ke }, subject: subjek, text: mesej, html: htmlEmel(subjek, mesej) });
      return info.messageId ?? null;
    } catch (e) {
      const m = (e as Error).message || String(e);
      throw new Error(/Invalid login|BadCredentials|535/i.test(m) ? "Gmail menolak log masuk — semak GMAIL_USER dan GMAIL_APP_PASSWORD (App Password 16 huruf)." : "Gmail: " + m);
    }
  }
  const kunci = Deno.env.get("BREVO_API_KEY"), dari = Deno.env.get("EMEL_PENGIRIM");
  if (!kunci || !dari) throw new Error("Kelayakan e-mel belum disimpan dalam Supabase secrets (GMAIL_USER + GMAIL_APP_PASSWORD).");
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": kunci, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "AI-LIBTRACK (PANTAU AI)", email: dari },
      to: [{ email: ke, name: nama }],
      subject: subjek, textContent: mesej, htmlContent: htmlEmel(subjek, mesej),
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Brevo: ${j?.message ?? `HTTP ${r.status}`}`);
  return j?.messageId ?? null;
}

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
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ke)) return json({ ralat: "Alamat e-mel penerima tidak sah." }, 400);

  // Persetujuan (kecuali e-mel ujian kepada diri sendiri)
  if (!b.ujian) {
    const { data: ps } = await sb.from("rekod").select("data").eq("jadual", "persetujuan_notifikasi").eq("sekolah_id", profil.sekolah_id)
      .eq("data->>pengguna_id", b.penerima_id).eq("data->>saluran", "emel");
    if (!(ps ?? []).some((x) => (x.data as { setuju?: boolean }).setuju)) return json({ ralat: "Penerima belum memberi persetujuan menerima e-mel.", status: "DISEKAT" }, 409);
  }

  // Had harian setiap penerima
  const hari = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // waktu Malaysia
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
