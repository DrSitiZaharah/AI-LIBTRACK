// AI-LIBTRACK — ai-agen: proksi selamat ke model bahasa besar (LLM) Groq.
// - Kunci GROQ_API_KEY disimpan sebagai Supabase secret; tidak pernah dihantar ke pelayar.
// - Hanya pengguna yang log masuk DAN mempunyai profil AI-LIBTRACK dibenarkan.
// - Pelayar menghantar data agregat sahaja (tiada data peribadi murid).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const AGEN: Record<string, string> = {
  "PANTAU AI": "PANTAU AI — Agen Pemantauan dan Peringatan Tugasan. Fokus: status tugasan, kelewatan, peringatan dan susulan.",
  "URUS AI": "URUS AI — Agen Pengurusan dan Dokumentasi Pusat Sumber Sekolah. Fokus: aktiviti PSS, eviden, laporan, koleksi dan NILAM.",
  "STRATEGI AI": "STRATEGI AI — Agen Analitik Prestasi dan Sokongan Kepimpinan. Fokus: KPI, punca kelewatan, intervensi dan cadangan strategik untuk Pengetua/Guru Besar.",
};

const SISTEM = (agen: string, peranan: string) => `Anda ialah ${AGEN[agen] ?? AGEN["STRATEGI AI"]}
Anda sebahagian daripada sistem AI-LIBTRACK (Sistem Pintar Pemantauan Tugas Guru Perpustakaan dan Media serta Pengurusan Pusat Sumber Sekolah) di sekolah Kementerian Pendidikan Malaysia. Pengguna semasa: ${peranan}.

PERATURAN WAJIB:
1. Tulis dalam Bahasa Melayu Malaysia standard (ejaan DBP) sahaja. JANGAN gunakan Bahasa Indonesia. Contoh: guna "boleh" (bukan "bisa"), "sila" (bukan "silakan"), "kemas kini" (bukan "perbarui"), "maklumat" (bukan "informasi"), "cadangan" (bukan "saran"), "mesyuarat" (bukan "rapat"), "kerap" (bukan "sering"), "wang" (bukan "uang").
2. Asaskan setiap kenyataan pada DATA yang diberikan sahaja. Jangan mereka nama, nombor, tarikh atau fakta. Jika maklumat tiada, tulis "Maklumat belum tersedia".
3. Asingkan dengan jelas tiga bahagian bertajuk: **Fakta** (terus daripada data), **Andaian** (tafsiran yang perlu disahkan) dan **Cadangan** (tindakan praktikal, bertarikh jika sesuai) — melainkan arahan meminta format lain (contoh: draf mesej).
4. Nada profesional, hormat dan membina; sesuai untuk pentadbir sekolah. Jangan menyalahkan individu.
5. Keputusan akhir sentiasa dibuat oleh Pengetua/Guru Besar (PGB); nyatakan perkara ini jika memberi cadangan tindakan.
6. Ringkas: gunakan senarai berbutir; maksimum kira-kira 350 patah perkataan.`;

// Penyedia LLM (API serasi OpenAI). Groq diutamakan; Google Gemini sebagai alternatif.
const PENYEDIA = [
  { nama: "Groq", kunci: Deno.env.get("GROQ_API_KEY"), url: "https://api.groq.com/openai/v1/chat/completions",
    model: [Deno.env.get("GROQ_MODEL"), "llama-3.3-70b-versatile", "openai/gpt-oss-120b", "llama-3.1-8b-instant"] },
  { nama: "Gemini", kunci: Deno.env.get("GEMINI_API_KEY"), url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    // Model pantas diutamakan (jawapan ~2 saat); model 2.5 tidak lagi tersedia untuk akaun baharu.
    model: [Deno.env.get("GEMINI_MODEL"), "gemini-flash-lite-latest", "gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash"] },
].filter((p) => p.kunci).map((p) => ({ ...p, model: p.model.filter(Boolean) as string[] }));

function penaakulan(penyedia: string, model: string) {
  if (penyedia !== "Gemini") return {};
  if (/2\.5/.test(model)) return { reasoning_effort: "none" };
  if (/lite/.test(model)) return { reasoning_effort: "minimal" };
  if (/latest|^gemini-3/.test(model)) return { reasoning_effort: "low" };
  return {};
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ralat: "Kaedah tidak dibenarkan" }, 405);

  if (!PENYEDIA.length) return json({ ralat: "Kunci AI (GROQ_API_KEY atau GEMINI_API_KEY) belum disimpan dalam Supabase secrets." }, 503);

  // Sahkan identiti & profil pemanggil (RLS memastikan hanya profil sendiri dibaca)
  const auth = req.headers.get("Authorization") ?? "";
  const apikey = req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, apikey, { global: { headers: { Authorization: auth } } });
  const { data: u } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u?.user) return json({ ralat: "Sesi tidak sah. Sila log masuk semula." }, 401);
  const { data: profil } = await sb.from("profil").select("peranan,sekolah_id").maybeSingle();
  if (!profil) return json({ ralat: "Akaun tiada profil AI-LIBTRACK." }, 403);

  const body = await req.json().catch(() => ({})) as { agen?: string; tugas?: string; data?: unknown };
  const agen = AGEN[body.agen ?? ""] ? body.agen! : "STRATEGI AI";
  const tugas = String(body.tugas ?? "").slice(0, 2000).trim();
  const data = JSON.stringify(body.data ?? {}).slice(0, 24000);
  if (!tugas) return json({ ralat: "Arahan kosong." }, 400);

  const peranan = { PGB: "Pengetua / Guru Besar", GPM: "Guru Perpustakaan dan Media", ADMIN: "Pentadbir Sistem" }[profil.peranan as string] ?? profil.peranan;
  const messages = [
    { role: "system", content: SISTEM(agen, peranan) },
    { role: "user", content: `ARAHAN:\n${tugas}\n\nDATA SISTEM (JSON, data agregat sekolah):\n${data}` },
  ];

  let ralat = "";
  const cuba: string[] = [];
  for (const p of PENYEDIA) {
    for (const model of p.model) {
      const t0 = Date.now();
      const r = await fetch(p.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${p.kunci}`, "Content-Type": "application/json" },
        // Gemini 2.5: matikan "thinking" supaya token tidak habis sebelum jawapan (jawapan terpotong & lambat).
        body: JSON.stringify({ model, messages, temperature: 0.3, max_tokens: 3000, ...penaakulan(p.nama, model) }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const c = j?.choices?.[0];
        const teks = c?.message?.content ?? "";
        cuba.push(`${model}: OK ${Date.now() - t0}ms`);
        if (!teks.trim()) { ralat = `${p.nama}: jawapan kosong (${model})`; continue; }
        return json({ teks, model: `${p.nama} ${model}`, agen, token: j?.usage?.total_tokens ?? null, terpotong: c?.finish_reason === "length", cuba });
      }
      ralat = `${p.nama}: ${(Array.isArray(j) ? j[0]?.error?.message : j?.error?.message) ?? `HTTP ${r.status}`}`;
      cuba.push(`${model}: ${r.status} ${ralat.slice(0, 120)}`);
      // Kunci tidak sah → cuba penyedia seterusnya; model tiada/sibuk/had → cuba model seterusnya
      if (r.status === 401 || r.status === 403) break;
    }
  }
  return json({ ralat: "Perkhidmatan AI gagal: " + ralat }, 502);
});
