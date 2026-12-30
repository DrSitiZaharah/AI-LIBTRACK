// AI-LIBTRACK 2.0 — penyelidikan: Modul Penyelidikan (Fasa 6)
//   MURID   : soal_selidik, jawab               — soal selidik pra/pasca (hanya jika layak: keizinan ibu bapa + persetujuan murid)
//   PGB/GPM : status, keizinan_kertas, analisis, eksport, jana_demo
// Kelayakan peserta = TIDAK ditarik balik  DAN  murid tidak menolak  DAN  tiada penarikan digital ibu bapa
//                     DAN (keizinan digital ibu bapa "penyelidikan" = ya  ATAU  borang keizinan bertulis direkod sekolah)
// Analisis: deskriptif + ujian-t berpasangan + saiz kesan; kumpulan < 5 peserta disembunyikan. Tiada dakwaan sebab-akibat.
// Eksport: tanpa nama (kod peserta rawak), tanpa tarikh/nama/ID; setiap eksport dilog dalam log_eksport.
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
class Ralat extends Error { constructor(m: string, public s = 400) { super(m); } }
type R = Record<string, any>;
const SEL_MIN = 5;
const hariMY = (n = 0) => new Date(Date.now() + 8 * 36e5 - n * 864e5).toISOString().slice(0, 10);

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
type K = Awaited<ReturnType<typeof konteks>>;

function kodRawak() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", b = crypto.getRandomValues(new Uint8Array(6));
  return "P-" + [...b].map((x) => a[x % a.length]).join("");
}

async function kajianSekolah(c: K, id: string) {
  if (!["PGB", "GPM"].includes(c.p.peranan)) throw new Ralat("Hanya Pengetua/GB atau GPM.", 403);
  const { data: kj } = await c.db.from("kajian").select("*, instrumen_kajian(*)").eq("id", id).eq("sekolah_id", c.p.sekolah_id).maybeSingle();
  if (!kj) throw new Ralat("Kajian tidak ditemui.", 404);
  return kj as R;
}

/** Senarai murid dalam kelas kajian beserta status keizinan & kelayakan. */
async function pesertaKajian(db: SupabaseClient, kj: R) {
  const { data: KK } = await db.from("kajian_kelas").select("kelas_id,kumpulan,kelas(nama,tahap)").eq("kajian_id", kj.id);
  const kelasIds = (KK ?? []).map((k) => k.kelas_id);
  if (!kelasIds.length) return [];
  const { data: M } = await db.from("murid").select("id,nama_paparan,no_murid,kelas_id,tahun_lahir,demo").in("kelas_id", kelasIds).eq("aktif", true).order("no_murid");
  const ids = (M ?? []).map((m) => m.id);
  const [{ data: Z }, { data: P }, { data: RS }] = await Promise.all([
    db.from("keizinan").select("murid_id,setuju").in("murid_id", ids).eq("jenis", "penyelidikan"),
    db.from("peserta_kajian").select("*").eq("kajian_id", kj.id),
    db.from("respons_kajian").select("murid_id,fasa,jawapan").eq("kajian_id", kj.id),
  ]);
  return (M ?? []).map((m) => {
    const kk = (KK ?? []).find((k) => k.kelas_id === m.kelas_id) as R;
    const z = (Z ?? []).filter((x) => x.murid_id === m.id);
    const tarikDigital = z.some((x) => !x.setuju), setujuDigital = z.some((x) => x.setuju);
    const pk = (P ?? []).find((x) => x.murid_id === m.id) as R | undefined;
    const layak = !tarikDigital && !pk?.ditarik_balik && pk?.persetujuan_murid !== false && (setujuDigital || !!pk?.keizinan_kertas);
    const r = (RS ?? []).filter((x) => x.murid_id === m.id);
    return { m, kumpulan: kk?.kumpulan, kelas: kk?.kelas, pk, tarikDigital, setujuDigital, layak,
      pra: r.find((x) => x.fasa === "pra")?.jawapan ?? null, pasca: r.find((x) => x.fasa === "pasca")?.jawapan ?? null };
  });
}

async function pastikanPeserta(db: SupabaseClient, kajianId: string, muridId: string, patch: R = {}) {
  const { data: ada } = await db.from("peserta_kajian").select("*").eq("kajian_id", kajianId).eq("murid_id", muridId).maybeSingle();
  if (ada) { if (Object.keys(patch).length) await db.from("peserta_kajian").update(patch).eq("kajian_id", kajianId).eq("murid_id", muridId); return; }
  for (let i = 0; i < 5; i++) {
    const { error } = await db.from("peserta_kajian").insert({ kajian_id: kajianId, murid_id: muridId, kod_peserta: kodRawak(), ...patch });
    if (!error) return;
    if (!/duplicate|unique/i.test(error.message)) throw new Ralat(error.message, 500);
  }
}

/* ---------------- MURID ---------------- */
async function muridSaya(c: K) {
  if (c.p.peranan !== "MURID") throw new Ralat("Untuk murid sahaja.", 403);
  const { data: m } = await c.db.from("murid").select("*").eq("auth_id", c.authId).eq("aktif", true).maybeSingle();
  if (!m) throw new Ralat("Profil murid tidak ditemui.", 404);
  return m as R;
}
const FASA: Record<string, string> = { "Pra dibuka": "pra", "Pasca dibuka": "pasca" };

async function soalSelidik(c: K) {
  const m = await muridSaya(c);
  const { data: KK } = await c.db.from("kajian_kelas").select("kajian_id").eq("kelas_id", m.kelas_id);
  if (!KK?.length) return { senarai: [] };
  const { data: KJ } = await c.db.from("kajian").select("*, instrumen_kajian(nama,skala,item)").in("id", KK.map((k) => k.kajian_id)).in("status", Object.keys(FASA));
  const out = [];
  for (const kj of (KJ ?? []) as R[]) {
    const p = (await pesertaKajian(c.db, kj)).find((x) => x.m.id === m.id);
    if (!p?.layak) continue;
    const fasa = FASA[kj.status];
    if (p[fasa as "pra" | "pasca"]) continue;
    out.push({ kajian_id: kj.id, tajuk: kj.tajuk, fasa, instrumen: kj.instrumen_kajian });
  }
  return { senarai: out };
}

async function jawab(c: K, b: R) {
  const m = await muridSaya(c);
  const { data: kj } = await c.db.from("kajian").select("*, instrumen_kajian(item,skala)").eq("id", b.kajian_id).maybeSingle();
  if (!kj || !FASA[kj.status]) throw new Ralat("Soal selidik ini tidak dibuka.");
  const p = (await pesertaKajian(c.db, kj)).find((x) => x.m.id === m.id);
  if (!p?.layak) throw new Ralat("Anda tidak termasuk dalam kajian ini.", 403);
  const fasa = FASA[kj.status];
  if (b.setuju === false) { await pastikanPeserta(c.db, kj.id, m.id, { persetujuan_murid: false }); return { ok: true, menolak: true }; }
  const item = kj.instrumen_kajian.item as R[], nilai = (kj.instrumen_kajian.skala as R[]).map((s) => s.nilai);
  const J = Array.isArray(b.jawapan) ? b.jawapan.map(Number) : [];
  if (J.length !== item.length || J.some((x: number) => !nilai.includes(x))) throw new Ralat("Sila jawab semua soalan.");
  await pastikanPeserta(c.db, kj.id, m.id, { persetujuan_murid: true });
  const { error } = await c.db.from("respons_kajian").insert({ kajian_id: kj.id, murid_id: m.id, fasa, jawapan: J });
  if (error) throw new Ralat(/duplicate|unique/i.test(error.message) ? "Anda sudah menjawab soal selidik ini." : error.message);
  return { ok: true };
}

/* ---------------- PGB/GPM ---------------- */
async function status(c: K, b: R) {
  const kj = await kajianSekolah(c, b.kajian_id);
  const P = await pesertaKajian(c.db, kj);
  return { peserta: P.map((p) => ({ murid_id: p.m.id, nama: p.m.nama_paparan, no: p.m.no_murid, kelas: p.kelas?.nama, kumpulan: p.kumpulan,
    keizinan_digital: p.tarikDigital ? "ditarik balik" : p.setujuDigital ? "ya" : "tiada", keizinan_kertas: !!p.pk?.keizinan_kertas,
    persetujuan_murid: p.pk?.persetujuan_murid ?? null, layak: p.layak, pra: !!p.pra, pasca: !!p.pasca })) };
}

async function keizinanKertas(c: K, b: R) {
  const kj = await kajianSekolah(c, b.kajian_id);
  const P = await pesertaKajian(c.db, kj);
  const ids: string[] = Array.isArray(b.murid_ids) ? b.murid_ids : [b.murid_id];
  for (const id of ids) {
    if (!P.some((p) => p.m.id === id)) throw new Ralat("Murid bukan dalam kelas kajian.", 400);
    await pastikanPeserta(c.db, kj.id, id, { keizinan_kertas: !!b.ada, keizinan_direkod_oleh: c.p.pengguna_id });
  }
  return { ok: true };
}

// ---- Statistik ----
const purata = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const sp = (a: number[]) => { if (a.length < 2) return 0; const m = purata(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
const b2 = (x: number) => Math.round(x * 100) / 100;
// Fungsi beta tak lengkap ternormal (pecahan berterusan, Numerical Recipes) untuk nilai-p taburan t
function lgamma(x: number): number {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015;
  for (const c of g) s += c / ++y;
  return -t + Math.log(2.5066282746310005 * s / x);
}
function betacf(a: number, b: number, x: number) {
  let c = 1, d = 1 - (a + b) * x / (a + 1); if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; h *= d * c;
    aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-7) break;
  }
  return h;
}
function ibeta(a: number, b: number, x: number) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}
const pDuaHujung = (t: number, df: number) => ibeta(df / 2, 0.5, df / (df + t * t));

function skorDimensi(J: number[], item: R[], maks: number) {
  const D: Record<string, number[]> = {};
  item.forEach((it, i) => { const v = it.terbalik ? maks + 1 - J[i] : J[i]; (D[it.dimensi] ??= []).push(v); });
  const o: Record<string, number> = {};
  for (const [k, v] of Object.entries(D)) o[k] = purata(v);
  o["Keseluruhan"] = purata(item.map((it, i) => it.terbalik ? maks + 1 - J[i] : J[i]));
  return o;
}
function alpha(M: number[][]) { // Cronbach alpha; M = baris peserta × item
  const k = M[0]?.length ?? 0; if (M.length < 10 || k < 2) return null;
  const vi = Array.from({ length: k }, (_, j) => sp(M.map((r) => r[j])) ** 2).reduce((a, b) => a + b, 0);
  const vt = sp(M.map((r) => r.reduce((a, b) => a + b, 0))) ** 2;
  return vt ? b2(k / (k - 1) * (1 - vi / vt)) : null;
}

async function bacaanTempoh(db: SupabaseClient, kj: R, ids: string[]) {
  const dari = kj.tarikh_mula ?? String(kj.dicipta).slice(0, 10), hingga = kj.tarikh_tamat ?? hariMY(0);
  const [{ data: Rb }, { data: KZ }] = await Promise.all([
    db.from("rekod_bacaan").select("murid_id,minit,selesai,tarikh").in("murid_id", ids).gte("tarikh", dari).lte("tarikh", hingga),
    db.from("kuiz").select("murid_id,skor,bil_soalan,dijawab_pada").in("murid_id", ids).eq("status", "Dijawab").gte("dijawab_pada", dari + "T00:00:00+08:00").lte("dijawab_pada", hingga + "T23:59:59+08:00"),
  ]);
  return { dari, hingga, Rb: (Rb ?? []) as R[], KZ: (KZ ?? []) as R[] };
}

async function analisis(c: K, b: R) {
  const kj = await kajianSekolah(c, b.kajian_id);
  const ins = kj.instrumen_kajian, item = ins.item as R[], maks = Math.max(...(ins.skala as R[]).map((s) => s.nilai));
  const P = (await pesertaKajian(c.db, kj)).filter((p) => p.layak);
  const dim = [...new Set(item.map((i) => i.dimensi)), "Keseluruhan"];
  const kumpulan = kj.reka_bentuk === "kuasi_eksperimen" ? ["rawatan", "perbandingan"] : ["rawatan"];
  const bt = await bacaanTempoh(c.db, kj, P.map((p) => p.m.id));
  const hasil: R[] = [];
  const gain: Record<string, Record<string, number[]>> = {};
  for (const g of kumpulan) {
    const Pg = P.filter((p) => kj.reka_bentuk !== "kuasi_eksperimen" || p.kumpulan === g);
    const pas = Pg.filter((p) => p.pra && p.pasca);
    const baris: R = { kumpulan: g, layak: Pg.length, pra: Pg.filter((p) => p.pra).length, pasca: Pg.filter((p) => p.pasca).length, berpasangan: pas.length, disembunyikan: pas.length < SEL_MIN, dimensi: [] };
    gain[g] = {};
    if (!baris.disembunyikan) {
      for (const d of dim) {
        const A = pas.map((p) => skorDimensi(p.pra, item, maks)[d]), B = pas.map((p) => skorDimensi(p.pasca, item, maks)[d]);
        const D = B.map((x, i) => x - A[i]); gain[g][d] = D;
        const sd = sp(D), n = D.length, t = sd ? purata(D) / (sd / Math.sqrt(n)) : 0;
        baris.dimensi.push({ dimensi: d, min_pra: b2(purata(A)), sp_pra: b2(sp(A)), min_pasca: b2(purata(B)), sp_pasca: b2(sp(B)), min_beza: b2(purata(D)), sp_beza: b2(sd),
          t: b2(t), dk: n - 1, p: sd ? Math.round(pDuaHujung(Math.abs(t), n - 1) * 1000) / 1000 : null, d_cohen: sd ? b2(purata(D) / sd) : null });
      }
      const ids = new Set(Pg.map((p) => p.m.id));
      const Rg = bt.Rb.filter((r) => ids.has(r.murid_id)), Kg = bt.KZ.filter((k) => ids.has(k.murid_id));
      baris.bacaan = { purata_sesi: b2(Rg.length / Pg.length), purata_minit: b2(Rg.reduce((a, r) => a + (r.minit || 0), 0) / Pg.length), purata_buku: b2(Rg.filter((r) => r.selesai).length / Pg.length), purata_kuiz_peratus: Kg.length ? b2(purata(Kg.map((k) => k.skor / k.bil_soalan * 100))) : null };
    }
    hasil.push(baris);
  }
  let banding = null;
  if (kj.reka_bentuk === "kuasi_eksperimen" && hasil.every((h) => !h.disembunyikan)) {
    banding = dim.map((d) => { // ujian-t Welch ke atas skor perubahan (rawatan − perbandingan)
      const a = gain.rawatan[d], z = gain.perbandingan[d], va = sp(a) ** 2 / a.length, vz = sp(z) ** 2 / z.length, se = Math.sqrt(va + vz);
      const t = se ? (purata(a) - purata(z)) / se : 0, df = se ? (va + vz) ** 2 / (va ** 2 / (a.length - 1) + vz ** 2 / (z.length - 1)) : 0;
      const spGab = Math.sqrt(((a.length - 1) * sp(a) ** 2 + (z.length - 1) * sp(z) ** 2) / (a.length + z.length - 2));
      return { dimensi: d, beza_perubahan: b2(purata(a) - purata(z)), t: b2(t), dk: b2(df), p: se ? Math.round(pDuaHujung(Math.abs(t), df) * 1000) / 1000 : null, g_hedges: spGab ? b2((purata(a) - purata(z)) / spGab) : null };
    });
  }
  const praSemua = P.filter((p) => p.pra).map((p) => (p.pra as number[]).map((v, i) => item[i].terbalik ? maks + 1 - v : v));
  const demo = P.length > 0 && P.every((p) => p.m.demo);
  const batasan = [
    ...(demo ? ["DATA REKAAN (prototaip): keputusan ini hanya menunjukkan cara modul berfungsi dan tidak boleh dilaporkan sebagai dapatan."] : []),
    ...(kj.reka_bentuk === "pra_pasca_satu_kumpulan" ? ["Reka bentuk satu kumpulan tanpa kumpulan perbandingan: perubahan pra–pasca TIDAK boleh dikaitkan secara sebab-akibat dengan program (kesan kematangan, ujian berulang, peristiwa luar)."] : ["Reka bentuk kuasi-eksperimen tanpa rawak: perbezaan antara kumpulan mungkin dipengaruhi faktor lain (perbezaan awal kelas, guru)."]),
    "Instrumen SMM-AL v1.0 belum divalidasi; kebolehpercayaan & kesahan perlu ditentukan melalui kajian rintis.",
    "Data laporan kendiri murid; terdedah kepada bias kehendak sosial.",
    `Kumpulan dengan kurang daripada ${SEL_MIN} peserta berpasangan tidak dianalisis (perlindungan privasi & kestabilan statistik).`,
    ...(!kj.kelulusan_etika ? ["Tiada rujukan kelulusan etika direkod. Penyelidikan formal memerlukan kelulusan (cth. EPRD KPM) sebelum data digunakan untuk penerbitan."] : []),
  ];
  return { kajian: { tajuk: kj.tajuk, reka_bentuk: kj.reka_bentuk, status: kj.status, tempoh: `${bt.dari} hingga ${bt.hingga}`, instrumen: `${ins.nama} v${ins.versi}`, kelulusan_etika: kj.kelulusan_etika },
    peserta_layak: P.length, kumpulan: hasil, perbandingan: banding, alpha_pra: alpha(praSemua), n_alpha: praSemua.length, data_rekaan: demo, batasan,
    kaedah: "Skor dimensi = purata item (item terbalik diskor semula). Ujian-t berpasangan dua hujung; d Cohen = min beza / SP beza. Kuasi-eksperimen: ujian-t Welch ke atas skor perubahan, g Hedges. Cronbach alpha (data pra) jika n ≥ 10." };
}

async function eksport(c: K, b: R) {
  const kj = await kajianSekolah(c, b.kajian_id);
  const tujuan = String(b.tujuan ?? "").trim().slice(0, 300);
  if (tujuan.length < 5) throw new Ralat("Nyatakan tujuan eksport (untuk log audit).");
  const ins = kj.instrumen_kajian, item = ins.item as R[], maks = Math.max(...(ins.skala as R[]).map((s) => s.nilai));
  const P = (await pesertaKajian(c.db, kj)).filter((p) => p.layak && (p.pra || p.pasca));
  for (const p of P) await pastikanPeserta(c.db, kj.id, p.m.id);
  const { data: KOD } = await c.db.from("peserta_kajian").select("murid_id,kod_peserta").eq("kajian_id", kj.id);
  const bt = await bacaanTempoh(c.db, kj, P.map((p) => p.m.id));
  const dim = [...new Set(item.map((i) => i.dimensi)), "Keseluruhan"];
  const kolum = ["kod_peserta", "kumpulan", "tahap", ...item.map((i) => `pra_${i.kod}`), ...item.map((i) => `pasca_${i.kod}`),
    ...dim.map((d) => `pra_skor_${d.replace(/\s+/g, "_")}`), ...dim.map((d) => `pasca_skor_${d.replace(/\s+/g, "_")}`), "sesi_bacaan", "minit_bacaan", "buku_selesai", "purata_kuiz_peratus"];
  const baris = P.map((p) => {
    const Rm = bt.Rb.filter((r) => r.murid_id === p.m.id), Km = bt.KZ.filter((k) => k.murid_id === p.m.id);
    const sa = p.pra ? skorDimensi(p.pra, item, maks) : null, sb = p.pasca ? skorDimensi(p.pasca, item, maks) : null;
    return [KOD?.find((k) => k.murid_id === p.m.id)?.kod_peserta ?? "", p.kumpulan ?? "", p.kelas?.tahap ?? "",
      ...item.map((_, i) => p.pra?.[i] ?? ""), ...item.map((_, i) => p.pasca?.[i] ?? ""),
      ...dim.map((d) => sa ? b2(sa[d]) : ""), ...dim.map((d) => sb ? b2(sb[d]) : ""),
      Rm.length, Rm.reduce((a, r) => a + (r.minit || 0), 0), Rm.filter((r) => r.selesai).length, Km.length ? b2(purata(Km.map((k) => k.skor / k.bil_soalan * 100))) : ""];
  }).sort((a, z) => String(a[0]) < String(z[0]) ? -1 : 1); // susunan mengikut kod, bukan nombor murid
  await c.db.from("log_eksport").insert({ sekolah_id: c.p.sekolah_id, kajian_id: kj.id, oleh_auth: c.authId, peranan: c.p.peranan, format: String(b.format ?? "csv").slice(0, 10), bil_baris: baris.length, medan: kolum, tujuan });
  const demo = P.length > 0 && P.every((p) => p.m.demo);
  return { kolum, baris, kamus: { item: item.map((i) => ({ kod: i.kod, teks: i.teks, dimensi: i.dimensi, terbalik: i.terbalik })), skala: ins.skala, instrumen: `${ins.nama} v${ins.versi}`,
    nota: ["Data tanpa nama: tiada nama, ID murid, tarikh lahir atau tarikh respons.", "Hanya peserta yang layak (keizinan ibu bapa + persetujuan murid) dimasukkan.", "Item terbalik (lihat kamus) BELUM diskor semula dalam lajur item mentah; lajur skor dimensi telah diskor semula.", ...(demo ? ["DATA REKAAN (prototaip) — bukan data sebenar."] : [])] } };
}

/* Data demonstrasi: kajian contoh dengan respons REKAAN (hanya jika semua murid kelas ialah data rekaan). */
async function janaDemo(c: K) {
  if (!["PGB", "GPM"].includes(c.p.peranan)) throw new Ralat("Hanya Pengetua/GB atau GPM.", 403);
  const { data: K0 } = await c.db.from("kelas").select("id").eq("sekolah_id", c.p.sekolah_id).eq("demo", true).limit(1);
  if (!K0?.length) throw new Ralat("Tiada kelas demo.");
  const { data: M } = await c.db.from("murid").select("id,demo").eq("kelas_id", K0[0].id).eq("aktif", true);
  if (!M?.length || M.some((m) => !m.demo)) throw new Ralat("Kelas mengandungi murid sebenar — data demo tidak dijana.");
  const { data: ada } = await c.db.from("kajian").select("id").eq("sekolah_id", c.p.sekolah_id).eq("demo", true).limit(1);
  if (ada?.length) return { ok: true, kajian_id: ada[0].id, sedia_ada: true };
  const { data: ins } = await c.db.from("instrumen_kajian").select("id,item").eq("kod", "SMM-AL").eq("versi", "1.0").single();
  const { data: kj, error } = await c.db.from("kajian").insert({ sekolah_id: c.p.sekolah_id, tajuk: "[DEMO] Kajian rintis motivasi membaca 4 Amanah", objektif: "Demonstrasi aliran modul penyelidikan menggunakan data rekaan.",
    reka_bentuk: "pra_pasca_satu_kumpulan", instrumen_id: ins!.id, status: "Selesai", tarikh_mula: hariMY(28), tarikh_tamat: hariMY(0), dicipta_oleh: c.p.pengguna_id, demo: true }).select("id").single();
  if (error) throw new Ralat(error.message, 500);
  await c.db.from("kajian_kelas").insert({ kajian_id: kj.id, kelas_id: K0[0].id, kumpulan: "rawatan" });
  // Nilai rekaan deterministik dengan perubahan bercampur (naik, sama, turun) — bukan untuk membuktikan apa-apa kesan
  const n = (ins!.item as R[]).length;
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (const m of M) {
    await pastikanPeserta(c.db, kj.id, m.id, { keizinan_kertas: true, keizinan_direkod_oleh: "DEMO", persetujuan_murid: true });
    const asas = 2 + Math.round(rnd());
    const pra = Array.from({ length: n }, () => Math.max(1, Math.min(4, asas + Math.round(rnd() * 2 - 1))));
    const pasca = pra.map((v) => Math.max(1, Math.min(4, v + Math.round(rnd() * 2 - 0.8))));
    await c.db.from("respons_kajian").insert([{ kajian_id: kj.id, murid_id: m.id, fasa: "pra", jawapan: pra, demo: true }, { kajian_id: kj.id, murid_id: m.id, fasa: "pasca", jawapan: pasca, demo: true }]);
  }
  return { ok: true, kajian_id: kj.id };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ralat: "Kaedah tidak dibenarkan" }, 405);
  try {
    const b = await req.json().catch(() => ({})) as R;
    const c = await konteks(req);
    const t = String(b.tindakan ?? "");
    if (t === "soal_selidik") return json(await soalSelidik(c));
    if (t === "jawab") return json(await jawab(c, b));
    if (t === "status") return json(await status(c, b));
    if (t === "keizinan_kertas") return json(await keizinanKertas(c, b));
    if (t === "analisis") return json(await analisis(c, b));
    if (t === "eksport") return json(await eksport(c, b));
    if (t === "jana_demo") return json(await janaDemo(c));
    return json({ ralat: "Tindakan tidak dikenali." }, 400);
  } catch (e) {
    const r = e instanceof Ralat ? e : new Ralat((e as Error).message, 500);
    return json({ ralat: r.message }, r.s);
  }
});
