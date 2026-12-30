// AI-LIBTRACK 2.0 — urus-akaun: pengurusan akaun MURID dan IBUBAPA (memerlukan kunci service_role; hanya di pelayan).
// Tindakan:
//   cipta_murid    (staf sekolah / guru kelas)  { kelas_id, no_murid, nama_paparan, tahun_lahir?, pin }
//   tukar_pin      (staf sekolah / guru kelas)  { murid_id, pin }
//   jana_jemputan  (staf sekolah / guru kelas)  { murid_id }  → kod 8 aksara, sah 14 hari
//   daftar_penjaga (awam, kod jemputan sah)     { kod, nama, hubungan, emel, kata_laluan }
//   tambah_anak    (IBUBAPA log masuk)          { kod, hubungan }
//   jana_demo      (ADMIN)                      → kelas, murid, guru & ibu bapa demonstrasi (data rekaan)
// Log masuk murid: e-mel sintetik <kodkelas>-<no>@murid.ailibtrack.my + PIN 6 digit (ditukar oleh guru).
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
class Ralat extends Error { constructor(m: string, public s = 400) { super(m); } }

const DOMAIN_MURID = "murid.ailibtrack.my";
const emelMurid = (kod: string, no: number) => `${kod.toLowerCase()}-${String(no).padStart(2, "0")}@${DOMAIN_MURID}`;
const pinSah = (p: unknown) => /^\d{6}$/.test(String(p ?? ""));
const ABJAD = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const kodRawak = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ABJAD[b % ABJAD.length]).join("");
const emelSah = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 120;
const teks = (v: unknown, maks = 80) => String(v ?? "").trim().slice(0, maks);

type Profil = { pengguna_id: string; sekolah_id: string; peranan: string };

async function profilPemanggil(req: Request, url: string): Promise<{ profil: Profil | null; authId: string | null }> {
  const auth = req.headers.get("Authorization") ?? "";
  const apikey = req.headers.get("apikey") ?? "";
  if (!auth) return { profil: null, authId: null };
  const sb = createClient(url, apikey, { global: { headers: { Authorization: auth } } });
  const { data: u } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u?.user) return { profil: null, authId: null };
  const { data: p } = await sb.from("profil").select("pengguna_id,sekolah_id,peranan").maybeSingle();
  return { profil: p as Profil | null, authId: u.user.id };
}

async function bolehUrusKelas(db: SupabaseClient, p: Profil, kelasId: string) {
  const { data: k } = await db.from("kelas").select("id,sekolah_id,kod_kelas").eq("id", kelasId).maybeSingle();
  if (!k) throw new Ralat("Kelas tidak ditemui.", 404);
  if (k.sekolah_id !== p.sekolah_id) throw new Ralat("Kelas di luar sekolah anda.", 403);
  if (["PGB", "GPM", "ADMIN"].includes(p.peranan)) return k;
  if (p.peranan === "GURU") {
    const { data: g } = await db.from("guru_kelas").select("kelas_id").eq("guru_id", p.pengguna_id).eq("kelas_id", kelasId).maybeSingle();
    if (g) return k;
  }
  throw new Ralat("Anda tidak dibenarkan mengurus kelas ini.", 403);
}
async function muridDiurus(db: SupabaseClient, p: Profil, muridId: string) {
  const { data: m } = await db.from("murid").select("id,kelas_id,sekolah_id,auth_id,no_murid,nama_paparan").eq("id", muridId).maybeSingle();
  if (!m) throw new Ralat("Murid tidak ditemui.", 404);
  const k = await bolehUrusKelas(db, p, m.kelas_id);
  return { m, k };
}
async function audit(db: SupabaseClient, sekolah: string, oleh: string, peranan: string, tindakan: string, butiran: string) {
  const id = `LA-${Date.now().toString(36).toUpperCase()}${kodRawak(3)}`;
  await db.from("rekod").insert({ jadual: "log_audit", id, sekolah_id: sekolah,
    data: { id, sekolah_id: sekolah, masa: new Date().toISOString(), pengguna_id: oleh, nama: peranan === "IBUBAPA" ? "Ibu bapa" : oleh, peranan, tindakan, butiran, dicipta: new Date().toISOString() } });
}

async function ciptaMurid(db: SupabaseClient, p: Profil, b: Record<string, unknown>, demo = false) {
  const k = await bolehUrusKelas(db, p, String(b.kelas_id));
  const no = Number(b.no_murid), nama = teks(b.nama_paparan);
  if (!Number.isInteger(no) || no < 1 || no > 99) throw new Ralat("Nombor murid mesti 1 hingga 99.");
  if (!nama) throw new Ralat("Nama paparan diperlukan.");
  if (!pinSah(b.pin)) throw new Ralat("PIN mesti 6 digit.");
  const email = emelMurid(k.kod_kelas, no);
  const { data: au, error: ea } = await db.auth.admin.createUser({ email, password: String(b.pin), email_confirm: true, user_metadata: { jenis: "murid" } });
  if (ea || !au.user) throw new Ralat(/already/i.test(ea?.message ?? "") ? `Nombor murid ${no} sudah digunakan dalam kelas ini.` : `Gagal mencipta akaun: ${ea?.message}`);
  const thn = b.tahun_lahir ? Number(b.tahun_lahir) : null;
  const { data: m, error: em } = await db.from("murid").insert({
    sekolah_id: p.sekolah_id, kelas_id: k.id, no_murid: no, nama_paparan: nama, tahun_lahir: thn,
    minat: Array.isArray(b.minat) ? (b.minat as unknown[]).map((x) => teks(x, 30)).slice(0, 8) : [],
    tahap_bacaan: b.tahap_bacaan ? teks(b.tahap_bacaan, 20) : null, auth_id: au.user.id, demo,
  }).select("id").single();
  if (em) { await db.auth.admin.deleteUser(au.user.id); throw new Ralat(`Gagal menyimpan murid: ${em.message}`); }
  await db.from("profil").upsert({ auth_id: au.user.id, pengguna_id: m.id, sekolah_id: p.sekolah_id, peranan: "MURID", emel: email });
  return { murid_id: m.id, log_masuk: { kod_kelas: k.kod_kelas, no_murid: no } };
}

async function janaJemputan(db: SupabaseClient, p: Profil, muridId: string) {
  const { m } = await muridDiurus(db, p, muridId);
  for (let i = 0; i < 5; i++) {
    const kod = kodRawak(8);
    const { error } = await db.from("jemputan_penjaga").insert({ kod, sekolah_id: m.sekolah_id, murid_id: m.id, dicipta_oleh: p.pengguna_id });
    if (!error) return { kod, sah_hingga: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) };
  }
  throw new Ralat("Gagal menjana kod jemputan. Cuba lagi.");
}

async function tebusKod(db: SupabaseClient, kod: string) {
  const k = teks(kod, 12).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const { data: j } = await db.from("jemputan_penjaga").select("kod,sekolah_id,murid_id,tamat,digunakan_pada").eq("kod", k).maybeSingle();
  if (!j || j.digunakan_pada || new Date(j.tamat) < new Date()) throw new Ralat("Kod jemputan tidak sah, sudah digunakan atau tamat tempoh. Minta kod baharu daripada guru.", 400);
  return j;
}

async function janaDemo(db: SupabaseClient, p: Profil) {
  const S = p.sekolah_id;
  const KOD = "4AMANAH";
  let { data: k } = await db.from("kelas").select("id,kod_kelas").eq("kod_kelas", KOD).maybeSingle();
  if (!k) ({ data: k } = await db.from("kelas").insert({ sekolah_id: S, nama: "4 Amanah", tahap: "Tahun 4", kod_kelas: KOD, demo: true }).select("id,kod_kelas").single());
  const kelasId = k!.id as string;
  // Guru kelas demo (rekod pengguna + akaun Auth). Pautan profil dibuat oleh pencetus awan_pautan_auth.
  const GURU = { id: "U-GURU", emel: "guru@demo.ailibtrack.my" };
  await db.from("rekod").upsert({ jadual: "pengguna", id: GURU.id, sekolah_id: S, data: {
    id: GURU.id, sekolah_id: S, nama: "Cikgu Nurul Huda binti Hassan", emel: GURU.emel, peranan: "GURU", jawatan: "Guru Kelas 4 Amanah", aktif: true, demo: true, telefon: "", dicipta: new Date().toISOString() } });
  const { error: eg } = await db.auth.admin.createUser({ email: GURU.emel, password: "Demo@123", email_confirm: true });
  if (eg && !/already/i.test(eg.message)) throw new Ralat("Guru demo: " + eg.message);
  if (eg) { // akaun sedia ada — pastikan profil dipautkan
    const { data: l } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const u = l?.users.find((x) => x.email === GURU.emel);
    if (u) await db.from("profil").upsert({ auth_id: u.id, pengguna_id: GURU.id, sekolah_id: S, peranan: "GURU", emel: GURU.emel });
  }
  await db.from("guru_kelas").upsert({ guru_id: GURU.id, kelas_id: kelasId, sekolah_id: S });

  // Murid rekaan (nama rekaan; PIN demo 123456)
  const MURID: [number, string, string[], string][] = [
    [1, "Aisyah", ["Haiwan", "Sains"], "Sederhana"], [2, "Daniel", ["Sukan", "Pengembaraan"], "Asas"],
    [3, "Mei Ling", ["Misteri", "Komik"], "Mahir"], [4, "Arjun", ["Sains", "Angkasa"], "Sederhana"],
    [5, "Nur Iman", ["Cerita Rakyat", "Haiwan"], "Asas"], [6, "Hakim", ["Pengembaraan", "Komik"], "Mula"],
  ];
  const { data: ada } = await db.from("murid").select("id,no_murid").eq("kelas_id", kelasId);
  const idMurid = new Map((ada ?? []).map((x) => [x.no_murid, x.id]));
  for (const [no, nama, minat, tahap] of MURID) {
    if (idMurid.has(no)) continue;
    const r = await ciptaMurid(db, p, { kelas_id: kelasId, no_murid: no, nama_paparan: nama, tahun_lahir: 2017, pin: "123456", minat, tahap_bacaan: tahap }, true);
    idMurid.set(no, r.murid_id);
  }
  // Ibu bapa demo, disahkan untuk murid no. 1
  const IB = "ibubapa@demo.ailibtrack.my";
  let ibId: string | undefined;
  const { data: ib, error: ei } = await db.auth.admin.createUser({ email: IB, password: "Demo@123", email_confirm: true, user_metadata: { jenis: "ibubapa" } });
  if (ib?.user) ibId = ib.user.id;
  else if (/already/i.test(ei?.message ?? "")) { const { data: l } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 }); ibId = l?.users.find((x) => x.email === IB)?.id; }
  if (ibId) {
    await db.from("profil").upsert({ auth_id: ibId, pengguna_id: `P-${ibId.slice(0, 8)}`, sekolah_id: S, peranan: "IBUBAPA", emel: IB });
    const m1 = idMurid.get(1)!;
    await db.from("penjaga_murid").upsert({ sekolah_id: S, penjaga_auth: ibId, nama_penjaga: "Puan Salmah binti Yusof", murid_id: m1, hubungan: "Ibu", status: "Disahkan", disahkan_oleh: GURU.id, disahkan_pada: new Date().toISOString(), demo: true }, { onConflict: "penjaga_auth,murid_id" });
    for (const jenis of ["data_bacaan", "ai", "notifikasi"]) await db.from("keizinan").upsert({ sekolah_id: S, murid_id: m1, penjaga_auth: ibId, jenis, setuju: true }, { onConflict: "murid_id,penjaga_auth,jenis" });
  }
  // Katalog buku contoh (judul rekaan / umum) dan rekod bacaan 3 minggu
  const { count: nb } = await db.from("buku").select("id", { count: "exact", head: true }).eq("demo", true);
  if (!nb) await db.from("buku").insert([
    ["Sang Kancil dan Buaya", "Cerita Rakyat", "Mula", 7, 10], ["Misteri Rumah Usang", "Misteri", "Sederhana", 9, 12], ["Pengembaraan ke Gunung Ledang", "Pengembaraan", "Sederhana", 9, 12],
    ["Planet-planet Kita", "Angkasa", "Asas", 8, 11], ["Haiwan Hutan Malaysia", "Haiwan", "Asas", 7, 10], ["Juara Bola Sepak Kampung", "Sukan", "Asas", 8, 11],
    ["Eksperimen Sains di Rumah", "Sains", "Sederhana", 9, 12], ["Komik Si Comel", "Komik", "Mula", 7, 9], ["Detektif Cilik", "Misteri", "Mahir", 10, 13],
    ["Robot Pintar Aiman", "Sains", "Mahir", 10, 13], ["Hikayat Puteri Saadong", "Cerita Rakyat", "Sederhana", 9, 12], ["Kembara Kapal Layar", "Pengembaraan", "Mahir", 10, 13],
  ].map(([tajuk, genre, tahap, a, z]) => ({ sekolah_id: S, tajuk, genre, tahap, umur_min: a, umur_max: z, bahasa: "Melayu", pengarang: "Penulis Contoh", ringkasan: `Contoh buku ${String(genre).toLowerCase()} untuk tujuan demonstrasi.`, demo: true })));
  const { count: nr } = await db.from("rekod_bacaan").select("id", { count: "exact", head: true }).eq("demo", true).eq("sekolah_id", S);
  if (!nr) {
    const { data: bk } = await db.from("buku").select("id,genre").eq("demo", true);
    const rows: Record<string, unknown>[] = [];
    const kekerapan: Record<number, number> = { 1: 9, 2: 4, 3: 11, 4: 7, 5: 2, 6: 1 }; // rekaan, untuk demo
    for (const [no, , minat] of MURID) {
      const pilih = (bk ?? []).filter((x) => minat.includes(String(x.genre)));
      for (let i = 0; i < kekerapan[no]; i++) {
        const b = pilih[i % Math.max(pilih.length, 1)] ?? (bk ?? [])[i % (bk ?? []).length];
        const t = new Date(Date.now() - (i * 2 + no % 2 + (no >= 5 ? 9 : 0)) * 864e5).toISOString().slice(0, 10);
        rows.push({ sekolah_id: S, murid_id: idMurid.get(no), buku_id: b?.id, tarikh: t, minit: 15 + ((i * 7 + no * 3) % 25), halaman: 10 + ((i * 5 + no) % 30), selesai: i % 3 === 0, perasaan: 3 + ((i + no) % 3), demo: true });
      }
    }
    await db.from("rekod_bacaan").insert(rows);
    await db.from("matlamat_bacaan").insert([1, 2, 3, 4].map((no) => ({ sekolah_id: S, murid_id: idMurid.get(no), jenis: "buku", sasaran: 4, tamat: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10), demo: true })));
  }
  return { kelas: KOD, murid: idMurid.size, guru: GURU.emel, ibubapa: IB };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ralat: "Kaedah tidak dibenarkan" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ ralat: "Permintaan tidak sah." }, 400); }
  const tindakan = String(b.tindakan ?? "");
  try {
    if (tindakan === "daftar_penjaga") {
      const nama = teks(b.nama), emel = teks(b.emel, 120).toLowerCase(), kl = String(b.kata_laluan ?? "");
      if (!nama) throw new Ralat("Nama diperlukan.");
      if (!emelSah(emel)) throw new Ralat("Alamat e-mel tidak sah.");
      if (emel.endsWith("@" + DOMAIN_MURID)) throw new Ralat("Alamat e-mel tidak dibenarkan.");
      if (kl.length < 8 || !/[A-Za-z]/.test(kl) || !/\d/.test(kl)) throw new Ralat("Kata laluan mesti sekurang-kurangnya 8 aksara dan mengandungi huruf serta nombor.");
      const j = await tebusKod(db, String(b.kod));
      const { data: au, error } = await db.auth.admin.createUser({ email: emel, password: kl, email_confirm: true, user_metadata: { jenis: "ibubapa" } });
      if (error || !au.user) throw new Ralat(/already/i.test(error?.message ?? "") ? "E-mel ini sudah berdaftar. Log masuk dahulu, kemudian pilih \"Tambah anak\" dan masukkan kod ini." : `Gagal mendaftar: ${error?.message}`);
      await db.from("profil").insert({ auth_id: au.user.id, pengguna_id: `P-${au.user.id.slice(0, 8)}`, sekolah_id: j.sekolah_id, peranan: "IBUBAPA", emel });
      await db.from("penjaga_murid").insert({ sekolah_id: j.sekolah_id, penjaga_auth: au.user.id, nama_penjaga: nama, murid_id: j.murid_id, hubungan: teks(b.hubungan, 20) || "Penjaga" });
      await db.from("jemputan_penjaga").update({ digunakan_pada: new Date().toISOString() }).eq("kod", j.kod);
      await audit(db, j.sekolah_id, `P-${au.user.id.slice(0, 8)}`, "IBUBAPA", "Pendaftaran ibu bapa", "Menunggu pengesahan guru");
      return json({ ok: true, mesej: "Pendaftaran berjaya. Guru akan mengesahkan hubungan anda dengan murid sebelum data dipaparkan." });
    }

    const { profil, authId } = await profilPemanggil(req, url);
    if (!profil || !authId) return json({ ralat: "Sila log masuk." }, 401);

    if (tindakan === "tambah_anak") {
      if (profil.peranan !== "IBUBAPA") throw new Ralat("Hanya akaun ibu bapa.", 403);
      const j = await tebusKod(db, String(b.kod));
      if (j.sekolah_id !== profil.sekolah_id) throw new Ralat("Kod ini untuk sekolah lain. Pendaftaran berbilang sekolah belum disokong.");
      const { data: nama } = await db.from("penjaga_murid").select("nama_penjaga").eq("penjaga_auth", authId).limit(1).maybeSingle();
      await db.from("penjaga_murid").insert({ sekolah_id: j.sekolah_id, penjaga_auth: authId, nama_penjaga: nama?.nama_penjaga ?? "Penjaga", murid_id: j.murid_id, hubungan: teks(b.hubungan, 20) || "Penjaga" });
      await db.from("jemputan_penjaga").update({ digunakan_pada: new Date().toISOString() }).eq("kod", j.kod);
      return json({ ok: true, mesej: "Permohonan dihantar. Menunggu pengesahan guru." });
    }
    if (!["PGB", "GPM", "ADMIN", "GURU"].includes(profil.peranan)) throw new Ralat("Tidak dibenarkan.", 403);

    if (tindakan === "cipta_murid") {
      const r = await ciptaMurid(db, profil, b);
      await audit(db, profil.sekolah_id, profil.pengguna_id, profil.peranan, "Akaun murid dicipta", `murid ${r.murid_id}`);
      return json({ ok: true, ...r });
    }
    if (tindakan === "tukar_pin") {
      if (!pinSah(b.pin)) throw new Ralat("PIN mesti 6 digit.");
      const { m } = await muridDiurus(db, profil, String(b.murid_id));
      if (!m.auth_id) throw new Ralat("Murid ini tiada akaun log masuk.");
      const { error } = await db.auth.admin.updateUserById(m.auth_id, { password: String(b.pin) });
      if (error) throw new Ralat("Gagal menukar PIN: " + error.message);
      await audit(db, profil.sekolah_id, profil.pengguna_id, profil.peranan, "PIN murid ditukar", `murid ${m.id}`);
      return json({ ok: true });
    }
    if (tindakan === "jana_jemputan") {
      const r = await janaJemputan(db, profil, String(b.murid_id));
      await audit(db, profil.sekolah_id, profil.pengguna_id, profil.peranan, "Kod jemputan ibu bapa dijana", `murid ${b.murid_id}`);
      return json({ ok: true, ...r });
    }
    if (tindakan === "jana_demo") {
      if (profil.peranan !== "ADMIN") throw new Ralat("Hanya Pentadbir.", 403);
      return json({ ok: true, ...(await janaDemo(db, profil)) });
    }
    return json({ ralat: "Tindakan tidak dikenali." }, 400);
  } catch (e) {
    const r = e instanceof Ralat ? e : new Ralat((e as Error).message, 500);
    return json({ ralat: r.message }, r.s);
  }
});
