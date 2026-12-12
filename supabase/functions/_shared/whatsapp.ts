// AI-LIBTRACK — penghantaran WhatsApp melalui Twilio (rakan rasmi WhatsApp Business Platform).
// Secrets (Supabase): TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM (cth. whatsapp:+14155238886 — nombor Sandbox).
// Kunci tidak pernah dihantar ke pelayar.

export const telefonSah = (t: unknown) => /^\+?\d{9,15}$/.test(String(t ?? "").replace(/[\s-]/g, ""));
export function e164(t: string) {
  let d = String(t).replace(/\D/g, "");
  if (d.startsWith("0")) d = "6" + d; // 012... → 6012...
  return "+" + d;
}
export const digit = (t: unknown) => String(t ?? "").replace(/\D/g, "").replace(/^0/, "60");
export const sembunyiTel = (t: string) => { const d = e164(t); return d.length > 7 ? d.slice(0, 5) + "****" + d.slice(-3) : d; };
export const urlWebhook = () => `${Deno.env.get("SUPABASE_URL")}/functions/v1/webhook-twilio`;
export const waSedia = () => !!(Deno.env.get("TWILIO_ACCOUNT_SID") && Deno.env.get("TWILIO_AUTH_TOKEN"));

export async function hantarWhatsApp(ke: string, mesej: string): Promise<string> {
  const sid = Deno.env.get("TWILIO_ACCOUNT_SID"), tok = Deno.env.get("TWILIO_AUTH_TOKEN");
  if (!sid || !tok) throw new Error("WhatsApp belum dikonfigurasi di pelayan (TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN).");
  if (!telefonSah(ke)) throw new Error("Nombor telefon penerima tidak sah.");
  const dari0 = (Deno.env.get("TWILIO_WHATSAPP_FROM") ?? "+14155238886").trim();
  const dari = dari0.startsWith("whatsapp:") ? dari0 : "whatsapp:" + e164(dari0);
  const body = new URLSearchParams({ From: dari, To: "whatsapp:" + e164(ke), Body: mesej.slice(0, 1500), StatusCallback: urlWebhook() });
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(`${sid}:${tok}`), "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({})) as { sid?: string; message?: string; code?: number };
  if (!r.ok) throw new Error(`Twilio: ${j.message ?? "HTTP " + r.status}${j.code ? ` (kod ${j.code})` : ""}`);
  return j.sid ?? "";
}

/** Sahkan pengepala X-Twilio-Signature (HMAC-SHA1, base64) — https://www.twilio.com/docs/usage/security */
export async function tandatanganTwilioSah(url: string, param: Record<string, string>, sig: string | null) {
  const tok = Deno.env.get("TWILIO_AUTH_TOKEN");
  if (!tok || !sig) return false;
  const data = url + Object.keys(param).sort().map((k) => k + param[k]).join("");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(tok), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
  const kira = btoa(String.fromCharCode(...mac));
  if (kira.length !== sig.length) return false;
  let d = 0; for (let i = 0; i < kira.length; i++) d |= kira.charCodeAt(i) ^ sig.charCodeAt(i);
  return d === 0;
}

export function tafsirRespons(teks: string) {
  const s = teks.trim().toUpperCase();
  if (s === "1" || s.startsWith("SELESAI")) return "SELESAI";
  if (s === "2" || s.startsWith("DALAM PROSES")) return "DALAM PROSES";
  if (s === "3" || s.startsWith("PERLU BANTUAN") || s === "BANTUAN") return "PERLU BANTUAN";
  return null;
}
