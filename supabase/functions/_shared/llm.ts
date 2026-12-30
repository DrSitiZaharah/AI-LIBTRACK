// AI-LIBTRACK — panggilan LLM dikongsi (API serasi OpenAI). Groq diutamakan jika ada; Google Gemini sebagai alternatif.
// Kunci disimpan sebagai Supabase secrets dan tidak pernah dihantar ke pelayar.

const PENYEDIA = [
  { nama: "Groq", kunci: Deno.env.get("GROQ_API_KEY"), url: "https://api.groq.com/openai/v1/chat/completions",
    model: [Deno.env.get("GROQ_MODEL"), "llama-3.3-70b-versatile", "llama-3.1-8b-instant"] },
  { nama: "Gemini", kunci: Deno.env.get("GEMINI_API_KEY"), url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    model: [Deno.env.get("GEMINI_MODEL"), "gemini-flash-lite-latest", "gemini-flash-latest"] },
].filter((p) => p.kunci).map((p) => ({ ...p, model: p.model.filter(Boolean) as string[] }));

export const llmSedia = () => PENYEDIA.length > 0;

function penaakulan(penyedia: string, model: string) {
  if (penyedia !== "Gemini") return {};
  if (/2\.5/.test(model)) return { reasoning_effort: "none" };
  if (/lite/.test(model)) return { reasoning_effort: "minimal" };
  if (/latest|^gemini-3/.test(model)) return { reasoning_effort: "low" };
  return {};
}

/** Panggil LLM; jika json=true, jawapan dihuraikan sebagai JSON (blok ```json dibuang). */
export async function panggilLLM(sistem: string, pengguna: string, opsyen: { json?: boolean; maks?: number; suhu?: number } = {}) {
  if (!PENYEDIA.length) throw new Error("Kunci AI belum dikonfigurasi di pelayan.");
  let ralat = "";
  const log: string[] = [];
  for (const p of PENYEDIA) {
    // Cuba semula model pertama sekali selepas 2 saat jika pelayan sibuk (503/429) — lonjakan permintaan biasanya sementara
    const giliran = p.model.length ? [p.model[0], ...p.model] : [];
    for (let gi = 0; gi < giliran.length; gi++) {
      const model = giliran[gi];
      if (gi === 1) { if (!/sibuk|high demand|overloaded|HTTP 503|HTTP 429|rate/i.test(ralat)) continue; await new Promise((x) => setTimeout(x, 2000)); }
      const r = await fetch(p.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${p.kunci}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, temperature: opsyen.suhu ?? 0.4, max_tokens: opsyen.maks ?? 1200,
          messages: [{ role: "system", content: sistem }, { role: "user", content: pengguna }],
          ...(opsyen.json ? { response_format: { type: "json_object" } } : {}), ...penaakulan(p.nama, model) }),
        signal: AbortSignal.timeout(45000),
      }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: { message: String(e) } }) }) as unknown as Response);
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const teks: string = j?.choices?.[0]?.message?.content ?? "";
        if (!teks.trim()) { ralat = `${p.nama}: jawapan kosong`; log.push(`${model}: kosong (${j?.choices?.[0]?.finish_reason})`); continue; }
        const modelNama = `${p.nama} ${model}`;
        if (!opsyen.json) return { teks, model: modelNama, data: null as unknown };
        try { return { teks, model: modelNama, data: JSON.parse(teks.replace(/^```(?:json)?\s*|\s*```$/g, "")) as unknown }; }
        catch { ralat = `${p.nama}: JSON tidak sah`; log.push(`${model}: JSON tidak sah (${j?.choices?.[0]?.finish_reason}) ${teks.slice(0, 80)}`); continue; }
      }
      ralat = `${p.nama}: ${(Array.isArray(j) ? j[0]?.error?.message : j?.error?.message) ?? `HTTP ${r.status}`}`;
      log.push(`${model}: ${ralat.slice(0, 120)}`);
      if (r.status === 401 || r.status === 403) break;
    }
  }
  console.error("LLM gagal:", log.join(" | "));
  throw new Error("Perkhidmatan AI gagal: " + log.join(" | ").slice(0, 400));
}

// Penapis kandungan ringkas untuk output kepada kanak-kanak (lapisan tambahan selain arahan sistem).
const TERLARANG = /\b(bodoh|lembap|malas|gagal teruk|bunuh|seks|lucah|dadah|judi|rokok|arak|sial|celaka)\b/i;
export const kandunganSelamat = (s: unknown) => !TERLARANG.test(JSON.stringify(s ?? ""));
