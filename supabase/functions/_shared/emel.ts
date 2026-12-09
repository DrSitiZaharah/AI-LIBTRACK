// AI-LIBTRACK — modul penghantaran e-mel dikongsi (Gmail SMTP melalui App Password; Brevo sebagai alternatif).
import nodemailer from "npm:nodemailer@6.9.16";

const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function htmlEmel(subjek: string, mesej: string) {
  const isi = escHtml(mesej).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#0d9488">$1</a>').replace(/\n/g, "<br>");
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif">
<div style="max-width:600px;margin:24px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0">
<div style="background:#0f2a4a;color:#fff;padding:16px 22px;font-weight:700;font-size:18px">AI-LIBTRACK <span style="color:#c9a227;font-weight:600;font-size:13px">· PANTAU AI</span></div>
<div style="padding:22px;color:#1e293b;font-size:14px;line-height:1.6"><h2 style="margin:0 0 12px;font-size:16px;color:#0f2a4a">${escHtml(subjek)}</h2><div style="font-family:Consolas,Menlo,monospace;font-size:13px">${isi}</div></div>
<div style="padding:12px 22px;background:#f8fafc;color:#64748b;font-size:12px">Pemantauan Pintar, Pengurusan Cekap, Kepimpinan Berimpak. — E-mel automatik; anda menerimanya kerana telah memberi persetujuan dalam AI-LIBTRACK.</div>
</div></body></html>`;
}

export async function hantarEmel(ke: string, nama: string, subjek: string, mesej: string): Promise<string | null> {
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
    body: JSON.stringify({ sender: { name: "AI-LIBTRACK (PANTAU AI)", email: dari }, to: [{ email: ke, name: nama }], subject: subjek, textContent: mesej, htmlContent: htmlEmel(subjek, mesej) }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Brevo: ${j?.message ?? `HTTP ${r.status}`}`);
  return j?.messageId ?? null;
}

export const emelSah = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
export const sembunyiEmel = (e: string) => e.replace(/^(.{2}).*(@.*)$/, "$1***$2");
export const hariMY = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
