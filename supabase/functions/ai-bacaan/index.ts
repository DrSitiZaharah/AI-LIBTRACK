// AI-LIBTRACK 2.0 — ai-bacaan: komponen pintar ekosistem bacaan murid.
//   RECOMMEND AI  cadang_buku       — penapisan peraturan (umur, tahap, belum dibaca) + LLM memilih & menerangkan sebab
//   MOTIVATE AI   motivasi          — galakan peribadi & cadangan matlamat boleh dicapai (SDT/SCT); cache sehari
//   QUIZ AI       jana_kuiz / jawab_kuiz — soalan kefahaman daripada ringkasan berlesen ATAU ringkasan murid sendiri;
//                                      kunci jawapan disimpan berasingan & diskor di pelayan
//   TEACHER AI    cadang_intervensi — (awal) cadangan sokongan berasaskan data untuk guru; guru yang memutuskan
//   lapor                           — pengguna melaporkan output AI yang salah / tidak sesuai
// Privasi: tiada nama murid dihantar kepada LLM — hanya umur, minat, tahap & statistik bacaan.
// Keizinan: diblok jika ibu bapa yang disahkan menarik balik keizinan "ai". Had: 30 permintaan/pengguna/hari, 1000/sekolah/hari.
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";
import { kandunganSelamat, llmSedia, panggilLLM } from "../_shared/llm.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
class Ralat extends Error { constructor(m: string, public s = 400) { super(m); } }
type R = Record<string, any>;
const hari = (n = 0) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

const ASAS = `Anda ialah komponen pintar dalam AI-LIBTRACK, sistem galakan membaca di sekolah Malaysia.
PERATURAN WAJIB:
- Tulis dalam Bahasa Melayu Malaysia standard (ejaan DBP), mesra kanak-kanak, ringkas dan positif. Jangan guna Bahasa Indonesia.
- Kandungan mesti sesuai umur murid sekolah. Tiada keganasan, kandungan dewasa, label negatif ("lemah", "malas", "bodoh") atau perbandingan dengan murid lain.
- Fokus pada usaha, kemajuan dan pilihan murid (autonomi, kompetensi, keterhubungan; efikasi kendiri).
- Asaskan jawapan pada DATA yang diberi sahaja. Jangan reka fakta tentang buku yang tiada dalam data.
- Jawab dalam JSON sahaja mengikut format yang diminta.`;

async function konteks(req: Request) {
  const url = Deno.env.get("SUPABASE_URL")!;
  const auth = req.headers.get("Authorization") ?? "";
  const user = createClient(url, req.headers.get("apikey") ?? "", { global: { headers: { Authorization: auth } } });
  const { data: u } = await user.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u?.user) throw new Ralat("Sila log masuk.", 401);
  const { data: p } = await user.from("profil").select("pengguna_id,sekolah_id,peranan").maybeSingle();
  if (!p) throw new Ralat("Tiada profil.", 403);
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  return { user, db, authId: u.user.id, p: p as R };
}

/** Murid sasaran: MURID → diri sendiri; pendidik → murid yang boleh diurus (disemak dengan RLS klien pengguna). */
async function muridSasaran(c: Awaited<ReturnType<typeof konteks>>, muridId?: string) {
  if (c.p.peranan === "MURID") {
    const { data } = await c.db.from("murid").select("*").eq("auth_id", c.authId).eq("aktif", true).maybeSingle();
    if (!data) throw new Ralat("Profil murid tidak ditemui.", 404);
    return data as R;
  }
  if (!["GURU", "PGB", "GPM"].includes(c.p.peranan) || !muridId) throw new Ralat("Tidak dibenarkan.", 403);
  const { data: ok } = await c.user.rpc("pendidik_murid", { m: muridId });
  if (!ok) throw new Ralat("Anda tidak dibenarkan mengakses murid ini.", 403);
  const { data } = await c.db.from("murid").select("*").eq("id", muridId).maybeSingle();
  return data as R;
}

async function semakKeizinanHad(db: SupabaseClient, m: R, authId: string) {
  const { data: tarik } = await db.from("keizinan").select("murid_id").eq("murid_id", m.id).eq("jenis", "ai").eq("setuju", false).limit(1);
  if (tarik?.length) throw new Ralat("Ibu bapa/penjaga tidak memberi keizinan penggunaan AI untuk murid ini. Ciri AI dimatikan.", 403);
  const mula = hari(0) + "T00:00:00Z";
  const { count: n1 } = await db.from("cadangan_ai").select("id", { count: "exact", head: true }).eq("pengguna_auth", authId).gte("dicipta", mula);
  if ((n1 ?? 0) >= 30) throw new Ralat("Had harian penggunaan AI anda telah dicapai. Cuba lagi esok.", 429);
  const { count: n2 } = await db.from("cadangan_ai").select("id", { count: "exact", head: true }).eq("sekolah_id", m.sekolah_id).gte("dicipta", mula);
  if ((n2 ?? 0) >= 1000) throw new Ralat("Had harian penggunaan AI sekolah telah dicapai.", 429);
}

async function statistik(db: SupabaseClient, m: R) {
  const { data: R0 } = await db.from("rekod_bacaan").select("tarikh,minit,selesai,buku_id,tajuk_bebas,buku(tajuk,genre,tahap)").eq("murid_id", m.id).order("tarikh", { ascending: false }).limit(200);
  const Rb = (R0 ?? []) as R[];
  const r14 = Rb.filter((r) => r.tarikh >= hari(13));
  const { data: kz } = await db.from("kuiz").select("skor,bil_soalan").eq("murid_id", m.id).eq("status", "Dijawab").order("dicipta", { ascending: false }).limit(5);
  const kefahaman = kz?.length ? Math.round(kz.reduce((a, k) => a + (k.skor / k.bil_soalan) * 100, 0) / kz.length) : null;
  return {
    Rb, umur: m.tahun_lahir ? new Date().getFullYear() - m.tahun_lahir : null,
    sesi_14h: r14.length, minit_14h: r14.reduce((a, r) => a + (r.minit || 0), 0), hari_14h: new Set(r14.map((r) => r.tarikh)).size,
    buku_selesai: Rb.filter((r) => r.selesai).length, bacaan_terakhir: Rb[0]?.tarikh ?? null,
    genre_dibaca: [...new Set(Rb.map((r) => r.buku?.genre).filter(Boolean))], purata_kefahaman: kefahaman,
  };
}

async function simpan(db: SupabaseClient, m: R | null, sekolah: string, komponen: string, authId: string, input: string, output: unknown, model: string | null) {
  const { data } = await db.from("cadangan_ai").insert({ sekolah_id: sekolah, murid_id: m?.id ?? null, komponen, pengguna_auth: authId, ringkasan_input: input.slice(0, 500), output, model }).select("id").single();
  return data?.id as string;
}

/* ---------------- RECOMMEND AI ---------------- */
const TAHAP = ["Mula", "Asas", "Sederhana", "Mahir"];
async function cadangBuku(c: Awaited<ReturnType<typeof konteks>>, b: R) {
  const m = await muridSasaran(c, b.murid_id);
  await semakKeizinanHad(c.db, m, c.authId);
  const s = await statistik(c.db, m);
  const { data: B } = await c.db.from("buku").select("id,tajuk,genre,tahap,umur_min,umur_max,ringkasan").or(`sekolah_id.is.null,sekolah_id.eq.${m.sekolah_id}`).limit(500);
  const dibaca = new Set(s.Rb.map((r) => r.buku_id).filter(Boolean));
  const ti = TAHAP.indexOf(m.tahap_bacaan ?? "");
  // Penapisan peraturan: belum dibaca, sesuai umur, tahap ±1 (cabaran berperingkat)
  let calon = (B ?? []).filter((x) => !dibaca.has(x.id))
    .filter((x) => s.umur == null || ((x.umur_min ?? 0) <= s.umur + 1 && (x.umur_max ?? 99) >= s.umur - 1))
    .filter((x) => ti < 0 || Math.abs(TAHAP.indexOf(x.tahap ?? "") - ti) <= 1);
  if (calon.length < 3) calon = (B ?? []).filter((x) => !dibaca.has(x.id));
  calon = calon.slice(0, 40);
  if (!calon.length) return { cadangan: [], tip: "Anda sudah membaca semua buku dalam katalog. Minta GPM tambah buku baharu!", model: null, kaedah: "peraturan" };

  const minat: string[] = m.minat ?? [];
  const peraturan = () => calon.map((x) => ({ x, skor: (minat.includes(x.genre) ? 3 : 0) + (TAHAP.indexOf(x.tahap) === ti + 1 ? 1 : 0) + (s.genre_dibaca.includes(x.genre) ? 0 : 0.5) }))
    .sort((a, z) => z.skor - a.skor).slice(0, 3)
    .map(({ x }) => ({ buku_id: x.id, tajuk: x.tajuk, sebab: minat.includes(x.genre) ? `Sesuai dengan minat anda dalam ${x.genre}.` : `Cuba genre baharu: ${x.genre}.` }));

  let out: R = { cadangan: peraturan(), tip: "", kaedah: "peraturan" }, model: string | null = null;
  if (llmSedia()) {
    try {
      const senarai = calon.map((x, i) => `${i + 1}. ${x.tajuk} | genre: ${x.genre} | tahap: ${x.tahap} | umur ${x.umur_min}-${x.umur_max} | ${String(x.ringkasan ?? "").slice(0, 160)}`).join("\n");
      const r = await panggilLLM(`${ASAS}\nAnda RECOMMEND AI: pilih buku yang sesuai untuk seorang murid.`,
        `PROFIL MURID: umur ${s.umur ?? "tidak diketahui"}; minat: ${minat.join(", ") || "-"}; tahap bacaan: ${m.tahap_bacaan ?? "-"}; genre pernah dibaca: ${s.genre_dibaca.join(", ") || "-"}; sesi 14 hari: ${s.sesi_14h}.
BUKU CALON (nombor. tajuk | maklumat):\n${senarai}
TUGAS: Pilih TEPAT 3 buku daripada senarai calon sahaja (guna nombor). Utamakan minat murid; satu boleh mencabar sedikit (tahap seterusnya) atau genre baharu untuk meluaskan minat. Beri sebab ringkas (maks 20 patah perkataan) yang ditujukan kepada murid ("anda"). Beri satu tip membaca ringkas.
FORMAT JSON: {"pilihan":[{"no":1,"sebab":"..."}],"tip":"..."}`, { json: true, maks: 1500 });
      const d = r.data as R;
      const pil = (Array.isArray(d?.pilihan) ? d.pilihan : []).map((p: R) => ({ x: calon[Number(p.no) - 1], sebab: String(p.sebab ?? "").slice(0, 200) }))
        .filter((p: R) => p.x).slice(0, 3);
      if (pil.length && kandunganSelamat(d)) {
        out = { cadangan: pil.map((p: R) => ({ buku_id: p.x.id, tajuk: p.x.tajuk, sebab: p.sebab })), tip: String(d.tip ?? "").slice(0, 200), kaedah: "peraturan + LLM" };
        model = r.model;
      }
    } catch (e) { console.error("RECOMMEND jatuh balik:", (e as Error).message); out.nota = "AI tidak tersedia; cadangan peraturan dipaparkan."; }
  }
  out.id = await simpan(c.db, m, m.sekolah_id, "RECOMMEND AI", c.authId, `umur ${s.umur}; minat ${minat.join(",")}; tahap ${m.tahap_bacaan}; ${calon.length} calon`, out, model);
  out.model = model;
  return out;
}

/* ---------------- MOTIVATE AI ---------------- */
async function motivasi(c: Awaited<ReturnType<typeof konteks>>) {
  const m = await muridSasaran(c);
  const { data: ada } = await c.db.from("cadangan_ai").select("id,output,model").eq("murid_id", m.id).eq("komponen", "MOTIVATE AI").gte("dicipta", hari(0) + "T00:00:00Z").neq("status", "Dilaporkan").order("dicipta", { ascending: false }).limit(1);
  if (ada?.length) return { ...ada[0].output, id: ada[0].id, model: ada[0].model, cache: true };
  await semakKeizinanHad(c.db, m, c.authId);
  const s = await statistik(c.db, m);
  const { data: mt } = await c.db.from("matlamat_bacaan").select("jenis,sasaran,tamat").eq("murid_id", m.id).eq("status", "Aktif").limit(3);
  const r = await panggilLLM(`${ASAS}\nAnda MOTIVATE AI: beri galakan membaca yang peribadi dan jujur kepada murid.`,
    `DATA (2 minggu): sesi ${s.sesi_14h}, minit ${s.minit_14h}, hari membaca ${s.hari_14h}, buku selesai (semua) ${s.buku_selesai}, bacaan terakhir ${s.bacaan_terakhir ?? "tiada"}, purata kefahaman kuiz ${s.purata_kefahaman ?? "tiada"}%. Matlamat aktif: ${JSON.stringify(mt ?? [])}. Minat: ${(m.minat ?? []).join(", ")}.
TUGAS: (1) mesej galakan 1–2 ayat yang menyebut usaha sebenar murid (jangan reka nombor); (2) cadangan matlamat KECIL yang boleh dicapai dalam 7 hari, sedikit lebih tinggi daripada prestasi semasa; (3) satu cabaran membaca yang menyeronokkan.
FORMAT JSON: {"mesej":"...","matlamat":{"jenis":"minit|buku|hari","sasaran":nombor,"hari":7},"cabaran":"..."}`, { json: true, maks: 1000, suhu: 0.6 });
  const d = r.data as R;
  if (!d?.mesej || !kandunganSelamat(d)) throw new Ralat("Maaf, galakan tidak dapat dijana. Cuba lagi.", 502);
  const jenis = ["minit", "buku", "hari"].includes(d.matlamat?.jenis) ? d.matlamat.jenis : "minit";
  const out = { mesej: String(d.mesej).slice(0, 300), matlamat: { jenis, sasaran: Math.max(1, Math.min(jenis === "minit" ? 600 : 14, Math.round(Number(d.matlamat?.sasaran) || (jenis === "minit" ? 60 : 2)))), hari: 7 }, cabaran: String(d.cabaran ?? "").slice(0, 200) };
  const id = await simpan(c.db, m, m.sekolah_id, "MOTIVATE AI", c.authId, `sesi ${s.sesi_14h}; minit ${s.minit_14h}`, out, r.model);
  return { ...out, id, model: r.model };
}

/* ---------------- QUIZ AI ---------------- */
async function janaKuiz(c: Awaited<ReturnType<typeof konteks>>, b: R) {
  const m = await muridSasaran(c);
  await semakKeizinanHad(c.db, m, c.authId);
  let sumber = "ringkasan_murid", teks = String(b.ringkasan ?? "").trim(), bukuId: string | null = b.buku_id ?? null, tajuk = String(b.tajuk ?? "").slice(0, 120);
  if (bukuId) {
    const { data: bk } = await c.db.from("buku").select("tajuk,ringkasan").eq("id", bukuId).maybeSingle();
    if (!bk) throw new Ralat("Buku tidak ditemui.");
    tajuk = bk.tajuk;
    if (!teks) { teks = String(bk.ringkasan ?? ""); sumber = "ringkasan_buku"; }
  }
  if (teks.length < 40) throw new Ralat(sumber === "ringkasan_murid" ? "Tulis ringkasan cerita sekurang-kurangnya 2 ayat (40 aksara)." : "Ringkasan buku ini terlalu pendek. Tulis ringkasan anda sendiri.");
  teks = teks.slice(0, 1500);
  const s = await statistik(c.db, m);
  const r = await panggilLLM(`${ASAS}\nAnda QUIZ AI: sediakan kuiz kefahaman bacaan.`,
    `UMUR MURID: ${s.umur ?? "9-12"} tahun. TAJUK: ${tajuk || "-"}.
TEKS (${sumber === "ringkasan_buku" ? "ringkasan rasmi buku" : "ringkasan yang ditulis oleh murid sendiri"}):\n"""${teks}"""
TUGAS: Bina 3 soalan aneka pilihan berdasarkan TEKS sahaja (jangan tambah fakta luar). Campurkan: 1 soalan fakta, 1 soalan urutan/sebab-akibat, 1 soalan inferens/pengajaran. Setiap soalan 3 pilihan, satu jawapan betul, dan penjelasan ringkas yang membina.
FORMAT JSON: {"soalan":[{"s":"...","pilihan":["...","...","..."],"betul":0,"penjelasan":"..."}]}`, { json: true, maks: 2500, suhu: 0.3 });
  const d = r.data as R;
  const S = (Array.isArray(d?.soalan) ? d.soalan : []).filter((q: R) => q?.s && Array.isArray(q.pilihan) && q.pilihan.length >= 2 && q.pilihan.length <= 4 && Number.isInteger(q.betul) && q.betul >= 0 && q.betul < q.pilihan.length).slice(0, 5);
  if (S.length < 2 || !kandunganSelamat(S)) throw new Ralat("Kuiz tidak dapat dijana dengan baik. Cuba tulis ringkasan yang lebih jelas.", 502);
  const { data: kz, error } = await c.db.from("kuiz").insert({ sekolah_id: m.sekolah_id, murid_id: m.id, buku_id: bukuId, sumber, teks_sumber: sumber === "ringkasan_murid" ? teks : null,
    soalan: S.map((q: R) => ({ s: String(q.s).slice(0, 300), pilihan: q.pilihan.map((p: unknown) => String(p).slice(0, 150)) })), bil_soalan: S.length, model: r.model }).select("id,soalan,bil_soalan").single();
  if (error) throw new Ralat(error.message, 500);
  await c.db.from("kunci_kuiz").insert({ kuiz_id: kz.id, jawapan: S.map((q: R) => q.betul), penjelasan: S.map((q: R) => String(q.penjelasan ?? "").slice(0, 300)) });
  await simpan(c.db, m, m.sekolah_id, "QUIZ AI", c.authId, `${sumber}; ${teks.length} aksara`, { kuiz_id: kz.id, bil_soalan: S.length }, r.model);
  return { kuiz: kz, model: r.model };
}
async function jawabKuiz(c: Awaited<ReturnType<typeof konteks>>, b: R) {
  const m = await muridSasaran(c);
  const { data: kz } = await c.db.from("kuiz").select("*").eq("id", b.kuiz_id).eq("murid_id", m.id).maybeSingle();
  if (!kz) throw new Ralat("Kuiz tidak ditemui.", 404);
  if (kz.status === "Dijawab") throw new Ralat("Kuiz ini sudah dijawab.");
  const { data: kk } = await c.db.from("kunci_kuiz").select("*").eq("kuiz_id", kz.id).single();
  const J: number[] = Array.isArray(b.jawapan) ? b.jawapan.map((x: unknown) => Number(x)) : [];
  if (J.length !== kz.bil_soalan) throw new Ralat("Sila jawab semua soalan.");
  const betul: number[] = kk.jawapan;
  const skor = J.filter((x, i) => x === betul[i]).length;
  await c.db.from("kuiz").update({ jawapan_murid: J, skor, status: "Dijawab", dijawab_pada: new Date().toISOString() }).eq("id", kz.id);
  const pct = Math.round(skor / kz.bil_soalan * 100);
  return { skor, bil_soalan: kz.bil_soalan, betul, penjelasan: kk.penjelasan,
    maklum_balas: pct === 100 ? "Cemerlang! Anda memahami bacaan dengan sangat baik. 🌟" : pct >= 60 ? "Bagus! Anda faham sebahagian besar cerita. Semak penjelasan untuk soalan yang tersilap. 👍" : "Usaha yang baik! Cuba baca semula bahagian penting, kemudian cuba kuiz lain. Setiap percubaan menjadikan anda lebih mahir. 💪" };
}

/* ---------------- TEACHER AI (awal): cadangan sokongan untuk guru ---------------- */
async function cadangIntervensi(c: Awaited<ReturnType<typeof konteks>>, b: R) {
  if (c.p.peranan === "MURID") throw new Ralat("Tidak dibenarkan.", 403);
  const m = await muridSasaran(c, b.murid_id);
  await semakKeizinanHad(c.db, m, c.authId);
  const s = await statistik(c.db, m);
  const { data: sr } = await c.db.from("saringan_bacaan").select("jenis,minat_membaca,keyakinan,kekerapan_seminggu,tarikh").eq("murid_id", m.id).order("tarikh", { ascending: false }).limit(2);
  // Keperluan dikenal pasti dengan peraturan yang telus
  const keperluan: string[] = [];
  if (s.sesi_14h === 0 || (s.bacaan_terakhir && s.bacaan_terakhir < hari(7))) keperluan.push("Kekerapan membaca rendah (tiada bacaan dalam 7 hari)");
  if (s.purata_kefahaman != null && s.purata_kefahaman < 60) keperluan.push(`Kefahaman perlu sokongan (purata kuiz ${s.purata_kefahaman}%)`);
  if (sr?.[0]?.keyakinan && sr[0].keyakinan <= 2) keperluan.push("Keyakinan membaca rendah (saringan)");
  if (sr?.[0]?.minat_membaca && sr[0].minat_membaca <= 2) keperluan.push("Minat membaca rendah (saringan)");
  if (!keperluan.length) keperluan.push("Tiada keperluan khusus dikesan — teruskan galakan dan cabaran berperingkat");
  let out: R = { keperluan, tindakan: [], mesej_ibubapa: "" }, model: string | null = null;
  const r = await panggilLLM(`${ASAS}\nAnda TEACHER AI: bantu guru merancang sokongan bacaan yang positif. Guru membuat keputusan akhir. Jangan cadangkan hukuman, label atau persaingan.`,
    `DATA MURID (tanpa nama): umur ${s.umur ?? "-"}; tahap ${m.tahap_bacaan ?? "-"}; minat ${(m.minat ?? []).join(", ") || "-"}; sesi 14 hari ${s.sesi_14h}; minit ${s.minit_14h}; bacaan terakhir ${s.bacaan_terakhir ?? "tiada"}; buku selesai ${s.buku_selesai}; purata kefahaman ${s.purata_kefahaman ?? "tiada data"}; saringan terkini ${JSON.stringify(sr?.[0] ?? null)}.
KEPERLUAN DIKESAN: ${keperluan.join("; ")}.
TUGAS: Cadangkan 2–3 tindakan sokongan praktikal untuk guru (cth. bacaan berpasangan, buku tahap lebih mudah dalam genre kegemaran, matlamat kecil harian, sesi bacaan bersama di PSS), dengan sebab berasaskan data. Sediakan juga draf mesej ringkas, mesra dan tidak menghakimi kepada ibu bapa (maks 60 patah perkataan) — guru akan menyemak sebelum menghantar.
FORMAT JSON: {"tindakan":[{"tindakan":"...","sebab":"..."}],"mesej_ibubapa":"..."}`, { json: true, maks: 1500 });
  const d = r.data as R;
  if (Array.isArray(d?.tindakan) && kandunganSelamat(d)) {
    out = { keperluan, tindakan: d.tindakan.slice(0, 3).map((t: R) => ({ tindakan: String(t.tindakan ?? "").slice(0, 300), sebab: String(t.sebab ?? "").slice(0, 300) })), mesej_ibubapa: String(d.mesej_ibubapa ?? "").slice(0, 600) };
    model = r.model;
  }
  out.id = await simpan(c.db, m, m.sekolah_id, "TEACHER AI", c.authId, keperluan.join("; "), out, model);
  out.model = model;
  return out;
}

async function lapor(c: Awaited<ReturnType<typeof konteks>>, b: R) {
  const laporan = String(b.laporan ?? "").trim().slice(0, 1000);
  if (!laporan) throw new Ralat("Nyatakan masalah output AI.");
  const { data: ca } = await c.user.from("cadangan_ai").select("id").eq("id", b.cadangan_id).maybeSingle(); // RLS: mesti boleh melihat
  if (!ca) throw new Ralat("Rekod cadangan tidak ditemui.", 404);
  await c.db.from("cadangan_ai").update({ status: "Dilaporkan", laporan }).eq("id", ca.id);
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ralat: "Kaedah tidak dibenarkan" }, 405);
  try {
    const b = await req.json().catch(() => ({})) as R;
    const c = await konteks(req);
    const t = String(b.tindakan ?? "");
    if (["motivasi", "jana_kuiz", "cadang_intervensi"].includes(t) && !llmSedia()) throw new Ralat("Perkhidmatan AI belum dikonfigurasi.", 503);
    if (t === "cadang_buku") return json(await cadangBuku(c, b));
    if (t === "motivasi") return json(await motivasi(c));
    if (t === "jana_kuiz") return json(await janaKuiz(c, b));
    if (t === "jawab_kuiz") return json(await jawabKuiz(c, b));
    if (t === "cadang_intervensi") return json(await cadangIntervensi(c, b));
    if (t === "lapor") return json(await lapor(c, b));
    return json({ ralat: "Tindakan tidak dikenali." }, 400);
  } catch (e) {
    const r = e instanceof Ralat ? e : new Ralat((e as Error).message, 500);
    return json({ ralat: r.message }, r.s);
  }
});
