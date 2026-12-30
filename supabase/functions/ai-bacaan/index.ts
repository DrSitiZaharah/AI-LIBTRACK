// AI-LIBTRACK 2.0 — ai-bacaan: komponen pintar ekosistem bacaan murid.
//   RECOMMEND AI  cadang_buku       — penapisan peraturan (umur, tahap, belum dibaca) + LLM memilih & menerangkan sebab
//   MOTIVATE AI   motivasi          — galakan peribadi & cadangan matlamat boleh dicapai (SDT/SCT); cache sehari
//   QUIZ AI       jana_kuiz / jawab_kuiz — soalan kefahaman daripada ringkasan berlesen ATAU ringkasan murid sendiri;
//                                      kunci jawapan disimpan berasingan & diskor di pelayan
//   TEACHER AI    cadang_intervensi — (awal) cadangan sokongan berasaskan data untuk guru; guru yang memutuskan
//   TEACHER AI    ringkasan_kelas   — (Fasa 4) analitik kelas: statistik peraturan + tafsiran LLM, murid dikod M1..Mn
//   PARENT AI     ringkasan_ibubapa — (Fasa 4) ringkasan mingguan & aktiviti rumah untuk ibu bapa yang disahkan
//   mesej_guru                      — (Fasa 4) ibu bapa yang disahkan menghantar mesej kepada guru (had 10/hari)
//   TRACK AI      jalan_jejak       — (Fasa 5) pemantauan berasaskan peraturan (_shared/jejak.ts); juga berjadual melalui pantau-harian
//   RESEARCH AI   analisis_penyelidikan — (Fasa 5) analisis DESKRIPTIF agregat (penindasan sel < 5); tiada dakwaan sebab-akibat
//   lapor                           — pengguna melaporkan output AI yang salah / tidak sesuai
// Privasi: tiada nama murid dihantar kepada LLM — hanya umur, minat, tahap & statistik bacaan.
// Keizinan: diblok jika ibu bapa yang disahkan menarik balik keizinan "ai". Had: 30 permintaan/pengguna/hari, 1000/sekolah/hari.
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";
import { kandunganSelamat, llmSedia, panggilLLM } from "../_shared/llm.ts";
import { jejakSekolah } from "../_shared/jejak.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
class Ralat extends Error { constructor(m: string, public s = 400) { super(m); } }
type R = Record<string, any>;
// Tarikh mengikut waktu Malaysia (UTC+8) — selaras dengan tarikh rekod bacaan & tempoh "hari ini"
const hari = (n = 0) => new Date(Date.now() + 8 * 36e5 - n * 864e5).toISOString().slice(0, 10);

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

/** Tetapan AI ekosistem sekolah (Papan Pemuka Ekosistem → Kawalan Penggunaan AI). */
async function tetapanAI(db: SupabaseClient, sekolah: string) {
  const { data } = await db.from("rekod").select("data").eq("jadual", "tetapan").eq("sekolah_id", sekolah).limit(1);
  const t = (data?.[0]?.data?.ai_eko ?? {}) as R;
  return { aktif: t.aktif !== false, had_pengguna: Math.max(1, Math.min(200, Number(t.had_pengguna) || 30)), had_sekolah: Math.max(10, Math.min(20000, Number(t.had_sekolah) || 1000)) };
}
async function semakHad(db: SupabaseClient, authId: string, sekolah: string) {
  const t = await tetapanAI(db, sekolah);
  if (!t.aktif) throw new Ralat("Ciri AI ekosistem bacaan telah dimatikan oleh pentadbir sekolah.", 403);
  const mula = hari(0) + "T00:00:00+08:00";
  const { count: n1 } = await db.from("cadangan_ai").select("id", { count: "exact", head: true }).eq("pengguna_auth", authId).gte("dicipta", mula);
  if ((n1 ?? 0) >= t.had_pengguna) throw new Ralat(`Had harian penggunaan AI anda (${t.had_pengguna}) telah dicapai. Cuba lagi esok.`, 429);
  const { count: n2 } = await db.from("cadangan_ai").select("id", { count: "exact", head: true }).eq("sekolah_id", sekolah).neq("komponen", "TRACK AI").gte("dicipta", mula);
  if ((n2 ?? 0) >= t.had_sekolah) throw new Ralat("Had harian penggunaan AI sekolah telah dicapai.", 429);
}
async function semakKeizinanHad(db: SupabaseClient, m: R, authId: string) {
  const { data: tarik } = await db.from("keizinan").select("murid_id").eq("murid_id", m.id).eq("jenis", "ai").eq("setuju", false).limit(1);
  if (tarik?.length) throw new Ralat("Ibu bapa/penjaga tidak memberi keizinan penggunaan AI untuk murid ini. Ciri AI dimatikan.", 403);
  await semakHad(db, authId, m.sekolah_id);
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
  const { data: ada } = await c.db.from("cadangan_ai").select("id,output,model").eq("murid_id", m.id).eq("komponen", "MOTIVATE AI").gte("dicipta", hari(0) + "T00:00:00+08:00").neq("status", "Dilaporkan").order("dicipta", { ascending: false }).limit(1);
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

/* ---------------- Fasa 4: TEACHER AI (analitik kelas) ---------------- */
const hadPengguna = (db: SupabaseClient, authId: string, sekolah: string) => semakHad(db, authId, sekolah);
const purata = (a: number[]) => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;

async function ringkasanKelas(c: Awaited<ReturnType<typeof konteks>>, b: R) {
  if (!["GURU", "PGB", "GPM"].includes(c.p.peranan)) throw new Ralat("Tidak dibenarkan.", 403);
  // RLS klien pengguna: hanya murid yang boleh diakses pengguna ini
  const { data: M0 } = await c.user.from("murid").select("id,no_murid,tahun_lahir,tahap_bacaan,minat,sekolah_id").eq("kelas_id", b.kelas_id).eq("aktif", true).order("no_murid");
  const M = (M0 ?? []) as R[];
  if (!M.length) throw new Ralat("Tiada murid dalam kelas ini atau anda tidak dibenarkan.", 403);
  const { data: ok } = await c.user.rpc("pendidik_murid", { m: M[0].id });
  if (!ok) throw new Ralat("Tidak dibenarkan.", 403);
  const sekolah = M[0].sekolah_id;
  const kunci = `kelas:${b.kelas_id}`;
  if (!b.segar) {
    const { data: ada } = await c.db.from("cadangan_ai").select("id,output,model,dicipta").eq("komponen", "TEACHER AI").eq("ringkasan_input", kunci).gte("dicipta", hari(0) + "T00:00:00+08:00").neq("status", "Dilaporkan").order("dicipta", { ascending: false }).limit(1);
    if (ada?.length) return { ...ada[0].output, id: ada[0].id, model: ada[0].model, cache: true, dicipta: ada[0].dicipta };
  }
  await hadPengguna(c.db, c.authId, sekolah);
  const ids = M.map((m) => m.id);
  const [{ data: Rb }, { data: KZ }, { data: TZ }] = await Promise.all([
    c.db.from("rekod_bacaan").select("murid_id,tarikh,minit,selesai,buku(genre)").in("murid_id", ids).gte("tarikh", hari(27)),
    c.db.from("kuiz").select("murid_id,skor,bil_soalan").in("murid_id", ids).eq("status", "Dijawab"),
    c.db.from("keizinan").select("murid_id").in("murid_id", ids).eq("jenis", "ai").eq("setuju", false),
  ]);
  const tarik = new Set((TZ ?? []).map((t) => t.murid_id));
  const thn = new Date().getFullYear();
  const per = M.map((m, i) => {
    const r = (Rb ?? []).filter((x) => x.murid_id === m.id);
    const a = r.filter((x) => x.tarikh >= hari(13)), z = r.filter((x) => x.tarikh < hari(13));
    const kz = (KZ ?? []).filter((k) => k.murid_id === m.id).map((k) => k.skor / k.bil_soalan * 100);
    const akhir = r.map((x) => x.tarikh).sort().pop() ?? null;
    return { kod: `M${i + 1}`, murid_id: m.id, keizinan_ai: !tarik.has(m.id), umur: m.tahun_lahir ? thn - m.tahun_lahir : null, tahap: m.tahap_bacaan ?? null, minat: m.minat ?? [],
      sesi_14h: a.length, minit_14h: a.reduce((x, y) => x + (y.minit || 0), 0), sesi_14h_sebelum: z.length, minit_14h_sebelum: z.reduce((x, y) => x + (y.minit || 0), 0),
      buku_selesai_28h: r.filter((x) => x.selesai).length, hari_sejak_bacaan: akhir ? Math.round((Date.parse(hari(0)) - Date.parse(akhir)) / 864e5) : null,
      kefahaman: purata(kz), bil_kuiz: kz.length };
  });
  const genre: Record<string, number> = {};
  for (const r of (Rb ?? []) as R[]) if (r.buku?.genre && r.tarikh >= hari(13)) genre[r.buku.genre] = (genre[r.buku.genre] ?? 0) + 1;
  // Statistik kelas (peraturan, data sebenar dalam sistem)
  const statistik = {
    murid: M.length, membaca_14h: per.filter((p) => p.sesi_14h > 0).length, minit_14h: per.reduce((a, p) => a + p.minit_14h, 0), minit_14h_sebelum: per.reduce((a, p) => a + p.minit_14h_sebelum, 0),
    tiada_bacaan_7h: per.filter((p) => p.hari_sejak_bacaan == null || p.hari_sejak_bacaan >= 7).length, purata_kefahaman: purata(per.filter((p) => p.kefahaman != null).map((p) => p.kefahaman!)),
    genre_popular: Object.entries(genre).sort((a, z) => z[1] - a[1]).slice(0, 5).map(([g, n]) => ({ genre: g, sesi: n })),
  };
  const dataLLM = per.filter((p) => p.keizinan_ai).map(({ murid_id: _m, keizinan_ai: _k, ...x }) => x);
  const r = await panggilLLM(`${ASAS}\nAnda TEACHER AI: bantu guru kelas memahami corak bacaan kelasnya dan merancang sokongan. Guru membuat keputusan. Murid dikenal pasti dengan kod sahaja (M1, M2, …). Jangan cadangkan hukuman, ranking, label atau persaingan antara murid.`,
    `STATISTIK KELAS: ${JSON.stringify(statistik)}
DATA MURID (kod tanpa nama; 14h = 14 hari terakhir; "sebelum" = 14 hari sebelumnya): ${JSON.stringify(dataLLM)}
TUGAS:
1. "ringkasan": 2–3 ayat tentang corak bacaan kelas, berasaskan nombor sebenar di atas (jangan reka nombor; nyatakan jika data terhad). Bezakan jumlah kelas dengan murid individu — jangan kata "semua murid" meningkat kecuali data setiap murid menunjukkannya. Jangan rujuk kod murid dalam ringkasan.
2. "kekuatan": 2 perkara positif kelas.
3. "perhatian": murid (kod) yang mungkin memerlukan sokongan — sebab berasaskan data + satu cadangan sokongan positif. Maks 5. Jangan sertakan murid yang tiada isu.
4. "aktiviti_kelas": 2 aktiviti bacaan kelas yang inklusif dan tidak bersaing, sesuai dengan genre popular.
FORMAT JSON: {"ringkasan":"...","kekuatan":["..."],"perhatian":[{"kod":"M1","sebab":"...","cadangan":"..."}],"aktiviti_kelas":[{"aktiviti":"...","sebab":"..."}]}`, { json: true, maks: 2000, suhu: 0.4 });
  const d = r.data as R;
  if (!d?.ringkasan || !kandunganSelamat(d)) throw new Ralat("Analitik AI tidak dapat dijana. Cuba lagi.", 502);
  const peta = new Map(per.map((p) => [p.kod, p.murid_id]));
  const out = {
    statistik, ringkasan: String(d.ringkasan).slice(0, 600),
    kekuatan: (Array.isArray(d.kekuatan) ? d.kekuatan : []).slice(0, 3).map((x: unknown) => String(x).slice(0, 250)),
    perhatian: (Array.isArray(d.perhatian) ? d.perhatian : []).filter((x: R) => peta.has(x?.kod)).slice(0, 5).map((x: R) => ({ murid_id: peta.get(x.kod), sebab: String(x.sebab ?? "").slice(0, 300), cadangan: String(x.cadangan ?? "").slice(0, 300) })),
    aktiviti_kelas: (Array.isArray(d.aktiviti_kelas) ? d.aktiviti_kelas : []).slice(0, 3).map((x: R) => ({ aktiviti: String(x.aktiviti ?? "").slice(0, 300), sebab: String(x.sebab ?? "").slice(0, 300) })),
    dikecualikan: M.length - dataLLM.length,
  };
  const id = await simpan(c.db, null, sekolah, "TEACHER AI", c.authId, kunci, out, r.model);
  return { ...out, id, model: r.model, dicipta: new Date().toISOString() };
}

/* ---------------- Fasa 4: PARENT AI ---------------- */
async function anakDisahkan(c: Awaited<ReturnType<typeof konteks>>, muridId: string) {
  if (c.p.peranan !== "IBUBAPA") throw new Ralat("Tidak dibenarkan.", 403);
  const { data: pj } = await c.db.from("penjaga_murid").select("murid_id").eq("penjaga_auth", c.authId).eq("murid_id", muridId).eq("status", "Disahkan").maybeSingle();
  if (!pj) throw new Ralat("Anak ini belum disahkan oleh guru.", 403);
  const { data: m } = await c.db.from("murid").select("*").eq("id", muridId).single();
  return m as R;
}
async function ringkasanIbuBapa(c: Awaited<ReturnType<typeof konteks>>, b: R) {
  const m = await anakDisahkan(c, b.murid_id);
  if (!b.segar) {
    const { data: ada } = await c.db.from("cadangan_ai").select("id,output,model,dicipta").eq("murid_id", m.id).eq("komponen", "PARENT AI").gte("dicipta", hari(0) + "T00:00:00+08:00").neq("status", "Dilaporkan").order("dicipta", { ascending: false }).limit(1);
    if (ada?.length) return { ...ada[0].output, id: ada[0].id, model: ada[0].model, cache: true };
  }
  await semakKeizinanHad(c.db, m, c.authId);
  const s = await statistik(c.db, m);
  const r7 = s.Rb.filter((r) => r.tarikh >= hari(6)), p7 = s.Rb.filter((r) => r.tarikh < hari(6) && r.tarikh >= hari(13));
  const { data: mt } = await c.db.from("matlamat_bacaan").select("jenis,sasaran,tamat").eq("murid_id", m.id).eq("status", "Aktif").limit(3);
  const data = { umur: s.umur, minat: m.minat ?? [], minggu_ini: { sesi: r7.length, minit: r7.reduce((a, r) => a + (r.minit || 0), 0), buku_selesai: r7.filter((r) => r.selesai).length, tajuk: [...new Set(r7.map((r) => r.buku?.tajuk ?? r.tajuk_bebas).filter(Boolean))].slice(0, 5) },
    minggu_lepas: { sesi: p7.length, minit: p7.reduce((a, r) => a + (r.minit || 0), 0) }, purata_kefahaman_kuiz: s.purata_kefahaman, matlamat_aktif: mt ?? [] };
  const r = await panggilLLM(`${ASAS}\nAnda PARENT AI: terangkan kemajuan bacaan anak kepada ibu bapa dengan bahasa mudah, mesra dan tidak menghakimi, serta cadangkan sokongan di rumah. Rujuk murid sebagai "anak anda".`,
    `DATA BACAAN (sebenar, direkod dalam sistem): ${JSON.stringify(data)}
TUGAS: (1) "ringkasan": 2–3 ayat tentang bacaan minggu ini berbanding minggu lepas, guna nombor sebenar sahaja; jika tiada bacaan, nyatakan dengan lembut. (2) "pujian": satu perkara yang ibu bapa boleh puji (usaha). (3) "aktiviti_rumah": 3 aktiviti 10–15 minit yang praktikal dan percuma, sesuai minat anak. (4) "soalan_perbualan": 2 soalan santai untuk berbual tentang buku. Elakkan nada menyalahkan ibu bapa atau anak.
FORMAT JSON: {"ringkasan":"...","pujian":"...","aktiviti_rumah":["..."],"soalan_perbualan":["..."]}`, { json: true, maks: 1200, suhu: 0.5 });
  const d = r.data as R;
  if (!d?.ringkasan || !kandunganSelamat(d)) throw new Ralat("Ringkasan tidak dapat dijana. Cuba lagi.", 502);
  const out = { data: { minggu_ini: data.minggu_ini, minggu_lepas: data.minggu_lepas, purata_kefahaman_kuiz: data.purata_kefahaman_kuiz },
    ringkasan: String(d.ringkasan).slice(0, 600), pujian: String(d.pujian ?? "").slice(0, 250),
    aktiviti_rumah: (Array.isArray(d.aktiviti_rumah) ? d.aktiviti_rumah : []).slice(0, 3).map((x: unknown) => String(x).slice(0, 250)),
    soalan_perbualan: (Array.isArray(d.soalan_perbualan) ? d.soalan_perbualan : []).slice(0, 2).map((x: unknown) => String(x).slice(0, 200)) };
  const id = await simpan(c.db, m, m.sekolah_id, "PARENT AI", c.authId, `minggu ini ${data.minggu_ini.sesi} sesi`, out, r.model);
  return { ...out, id, model: r.model };
}

/* ---------------- Fasa 4: mesej ibu bapa → guru ---------------- */
async function mesejGuru(c: Awaited<ReturnType<typeof konteks>>, b: R) {
  const m = await anakDisahkan(c, b.murid_id);
  const mesej = String(b.mesej ?? "").trim().slice(0, 1000);
  if (mesej.length < 2) throw new Ralat("Tulis mesej anda.");
  const { count } = await c.db.from("notis").select("id", { count: "exact", head: true }).eq("dihantar_oleh", c.authId).gte("dicipta", hari(0) + "T00:00:00+08:00");
  if ((count ?? 0) >= 10) throw new Ralat("Had 10 mesej sehari telah dicapai.", 429);
  const { data: pj } = await c.db.from("penjaga_murid").select("nama_penjaga,hubungan").eq("penjaga_auth", c.authId).eq("murid_id", m.id).maybeSingle();
  await c.db.from("notis").insert({ sekolah_id: m.sekolah_id, murid_id: m.id, untuk: "GURU", tajuk: `Mesej daripada ${pj?.hubungan ?? "ibu bapa"} (${String(pj?.nama_penjaga ?? "").slice(0, 60)})`.slice(0, 150), mesej, dihantar_oleh: c.authId });
  return { ok: true };
}

/* ---------------- Fasa 5: TRACK AI (manual) & RESEARCH AI ---------------- */
function staf(c: Awaited<ReturnType<typeof konteks>>) {
  if (!["PGB", "GPM"].includes(c.p.peranan)) throw new Ralat("Hanya Pengetua/GB atau GPM.", 403);
}
async function jalanJejak(c: Awaited<ReturnType<typeof konteks>>) {
  staf(c);
  return await jejakSekolah(c.db, c.p.sekolah_id, "TRACK AI dijalankan secara manual dari Papan Pemuka Ekosistem");
}
const SEL_MIN = 5; // penindasan sel kecil: statistik kumpulan < 5 murid tidak dipaparkan
async function analisisPenyelidikan(c: Awaited<ReturnType<typeof konteks>>) {
  staf(c);
  const sk = c.p.sekolah_id;
  await semakHad(c.db, c.authId, sk);
  const { data: M0 } = await c.db.from("murid").select("id").eq("sekolah_id", sk).eq("aktif", true);
  const ids = (M0 ?? []).map((m) => m.id);
  if (!ids.length) throw new Ralat("Tiada data murid.");
  const [{ data: Rb }, { data: SR }, { data: KZ }, { data: IV }, { data: KZN }] = await Promise.all([
    c.db.from("rekod_bacaan").select("murid_id,tarikh,minit,selesai").in("murid_id", ids).gte("tarikh", hari(55)),
    c.db.from("saringan_bacaan").select("murid_id,jenis,minat_membaca,keyakinan,kekerapan_seminggu,tarikh").in("murid_id", ids),
    c.db.from("kuiz").select("skor,bil_soalan").in("murid_id", ids).eq("status", "Dijawab"),
    c.db.from("intervensi_bacaan").select("status").in("murid_id", ids),
    c.db.from("keizinan").select("murid_id,setuju").in("murid_id", ids).eq("jenis", "penyelidikan"),
  ]);
  // Trend mingguan (8 minggu), data agregat sahaja
  const minggu = Array.from({ length: 8 }, (_, i) => {
    const dari = hari(7 * (7 - i) + 6), hingga = hari(7 * (7 - i));
    const r = (Rb ?? []).filter((x) => x.tarikh >= dari && x.tarikh <= hingga);
    return { minggu: i + 1, dari, hingga, sesi: r.length, minit: r.reduce((a, x) => a + (x.minit || 0), 0), murid_aktif: new Set(r.map((x) => x.murid_id)).size };
  });
  // Saringan berpasangan (awal terawal vs semula terkini)
  const pas: R[] = [];
  for (const id of ids) {
    const s1 = (SR ?? []).filter((x) => x.murid_id === id && x.jenis === "awal").sort((a, z) => a.tarikh < z.tarikh ? -1 : 1)[0];
    const s2 = (SR ?? []).filter((x) => x.murid_id === id && x.jenis === "semula").sort((a, z) => a.tarikh > z.tarikh ? -1 : 1)[0];
    if (s1 && s2) pas.push({ minat: (s2.minat_membaca ?? 0) - (s1.minat_membaca ?? 0), keyakinan: (s2.keyakinan ?? 0) - (s1.keyakinan ?? 0), kekerapan: (s2.kekerapan_seminggu ?? 0) - (s1.kekerapan_seminggu ?? 0) });
  }
  const p = (k: string) => pas.length >= SEL_MIN ? Math.round(pas.reduce((a, x) => a + x[k], 0) / pas.length * 100) / 100 : null;
  const agregat = {
    murid_aktif: ids.length, tempoh: `${hari(55)} hingga ${hari(0)}`, trend_mingguan: minggu,
    saringan_berpasangan: { n: pas.length, purata_perubahan_minat: p("minat"), purata_perubahan_keyakinan: p("keyakinan"), purata_perubahan_kekerapan: p("kekerapan"), nota: pas.length < SEL_MIN ? `n < ${SEL_MIN}: purata tidak dipaparkan (penindasan sel kecil)` : "" },
    kuiz: { n: (KZ ?? []).length, purata_peratus: (KZ ?? []).length >= SEL_MIN ? Math.round((KZ ?? []).reduce((a, k) => a + k.skor / k.bil_soalan * 100, 0) / (KZ ?? []).length) : null },
    intervensi: Object.fromEntries(["Dicadangkan", "Diluluskan", "Dilaksanakan", "Selesai", "Dibatalkan"].map((s) => [s, (IV ?? []).filter((v) => v.status === s).length])),
    keizinan_penyelidikan: { setuju: (KZN ?? []).filter((k) => k.setuju).length, tidak: (KZN ?? []).filter((k) => !k.setuju).length, tiada_rekod: ids.length - new Set((KZN ?? []).map((k) => k.murid_id)).size },
  };
  const { count: bukanDemo } = await c.db.from("murid").select("id", { count: "exact", head: true }).eq("sekolah_id", sk).eq("aktif", true).eq("demo", false);
  const demo = (bukanDemo ?? 0) === 0; // semua murid aktif ialah data rekaan
  const r = await panggilLLM(`${ASAS}\nAnda RESEARCH AI: pembantu analisis penyelidikan untuk pentadbir sekolah. Anda menulis analisis DESKRIPTIF sahaja. Anda TIDAK BOLEH mendakwa program/sistem menyebabkan peningkatan. Nyatakan batasan dengan jujur. Rujuk teori SDT (Ryan & Deci, 2000) dan SCT (Bandura, 2001) hanya sebagai kerangka, bukan bukti.`,
    `DATA AGREGAT SEKOLAH (tiada data individu): ${JSON.stringify(agregat)}
${demo ? "PERHATIAN: Ini prototaip dengan DATA REKAAN untuk demonstrasi — nyatakan dengan jelas bahawa dapatan tidak boleh digunakan sebagai bukti." : ""}
TUGAS:
1. "dapatan": 3–4 pemerhatian deskriptif berdasarkan nombor (cth. trend mingguan). Guna perkataan "diperhatikan", "secara deskriptif".
2. "batasan": 3–4 batasan (cth. saiz sampel, tiada kumpulan kawalan, data laporan kendiri, tempoh pendek, data rekaan).
3. "reka_bentuk_cadangan": cadangan reka bentuk kajian yang sesuai untuk menilai kesan (cth. kuasi-eksperimen ujian pra/pasca dengan kumpulan perbandingan, instrumen sah, kelulusan etika EPRD KPM & keizinan ibu bapa).
4. "soalan_kajian": 2 soalan kajian yang boleh diuji.
FORMAT JSON: {"dapatan":["..."],"batasan":["..."],"reka_bentuk_cadangan":"...","soalan_kajian":["..."]}`, { json: true, maks: 2000, suhu: 0.3 });
  const d = r.data as R;
  if (!Array.isArray(d?.dapatan) || !kandunganSelamat(d)) throw new Ralat("Analisis tidak dapat dijana. Cuba lagi.", 502);
  const L = (x: unknown, n: number) => (Array.isArray(x) ? x : []).slice(0, n).map((y) => String(y).slice(0, 400));
  const out = { agregat, data_rekaan: demo, dapatan: L(d.dapatan, 5), batasan: L(d.batasan, 5), reka_bentuk_cadangan: String(d.reka_bentuk_cadangan ?? "").slice(0, 1200), soalan_kajian: L(d.soalan_kajian, 3) };
  const id = await simpan(c.db, null, sk, "RESEARCH AI", c.authId, `agregat ${ids.length} murid; berpasangan n=${pas.length}`, out, r.model);
  return { ...out, id, model: r.model };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ralat: "Kaedah tidak dibenarkan" }, 405);
  try {
    const b = await req.json().catch(() => ({})) as R;
    const c = await konteks(req);
    const t = String(b.tindakan ?? "");
    if (["motivasi", "jana_kuiz", "cadang_intervensi", "ringkasan_kelas", "ringkasan_ibubapa", "analisis_penyelidikan"].includes(t) && !llmSedia()) throw new Ralat("Perkhidmatan AI belum dikonfigurasi.", 503);
    if (t === "cadang_buku") return json(await cadangBuku(c, b));
    if (t === "motivasi") return json(await motivasi(c));
    if (t === "jana_kuiz") return json(await janaKuiz(c, b));
    if (t === "jawab_kuiz") return json(await jawabKuiz(c, b));
    if (t === "cadang_intervensi") return json(await cadangIntervensi(c, b));
    if (t === "lapor") return json(await lapor(c, b));
    if (t === "ringkasan_kelas") return json(await ringkasanKelas(c, b));
    if (t === "ringkasan_ibubapa") return json(await ringkasanIbuBapa(c, b));
    if (t === "mesej_guru") return json(await mesejGuru(c, b));
    if (t === "jalan_jejak") return json(await jalanJejak(c));
    if (t === "analisis_penyelidikan") return json(await analisisPenyelidikan(c));
    return json({ ralat: "Tindakan tidak dikenali." }, 400);
  } catch (e) {
    const m = (e as Error).message ?? "";
    if (!(e instanceof Ralat) && m.startsWith("Perkhidmatan AI gagal")) { console.error(m); return json({ ralat: "Perkhidmatan AI sedang sibuk. Sila cuba lagi dalam beberapa minit." }, 503); }
    const r = e instanceof Ralat ? e : new Ralat(m, 500);
    return json({ ralat: r.message }, r.s);
  }
});
