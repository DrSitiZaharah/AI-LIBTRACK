// AI-LIBTRACK — pantau-harian: PANTAU AI berjadual di pelayan (pg_cron setiap pagi 8.00 waktu Malaysia).
// Berjalan walaupun tiada pengguna membuka aplikasi. Peraturan sama seperti PANTAU AI dalam aplikasi:
//   AWAL (-3..-1 hari) e-mel | HARI_AKHIR (0..2) WA+e-mel | LEWAT3 (3..6) WA | LEWAT7 (7..13) WA+e-mel+PGB | LEWAT14 (>=14) laporan + cadangan intervensi
// Pencegahan pendua melalui kunci_unik; persetujuan penerima diwajibkan; mesej sebenar hanya dalam Mod Produksi.
// Akses: pg_cron (pengepala x-kunci-cron = CRON_SECRET) atau PGB/Pentadbir yang log masuk (sekolah sendiri sahaja).
import { createClient } from "npm:@supabase/supabase-js@2";
import { emelSah, hantarEmel, hariMY, sembunyiEmel } from "../_shared/emel.ts";
import { hantarWhatsApp, sembunyiTel } from "../_shared/whatsapp.ts";
import { jejakSekolah } from "../_shared/jejak.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-kunci-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

type R = Record<string, any>;
const PERINGKAT = [
  { kod: "AWAL", nama: "3 hari sebelum tarikh akhir", min: -3, max: -1, saluran: ["emel"], pgb: false },
  { kod: "HARI_AKHIR", nama: "Pada tarikh akhir", min: 0, max: 2, saluran: ["whatsapp", "emel"], pgb: false },
  { kod: "LEWAT3", nama: "Lewat 3 hari", min: 3, max: 6, saluran: ["whatsapp"], pgb: false },
  { kod: "LEWAT7", nama: "Lewat 7 hari", min: 7, max: 13, saluran: ["whatsapp", "emel"], pgb: true },
  { kod: "LEWAT14", nama: "Lewat 14 hari", min: 14, max: Infinity, saluran: [] as string[], pgb: true, intervensi: true },
];
const BULAN = ["Januari", "Februari", "Mac", "April", "Mei", "Jun", "Julai", "Ogos", "September", "Oktober", "November", "Disember"];
const fmtT = (d: string) => { const [y, m, h] = d.split("-").map(Number); return `${h} ${BULAN[m - 1]} ${y}`; };
const bezaHari = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400e3);
const uid = (p: string) => `${p}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
const APP = Deno.env.get("APP_URL") ?? "https://drsitizaharah.github.io/AI-LIBTRACK/";

function statusLewat(t: R, hari: string) {
  const d = bezaHari(t.tarikh_akhir, hari);
  return d > 0 ? `${d} hari` : d === 0 ? "Tarikh akhir hari ini" : `Belum lewat (${-d} hari lagi)`;
}
function emel(t: R, gpm: R, pk: R, hari: string) {
  return {
    subjek: `[AI-LIBTRACK] Peringatan Tugasan: ${t.nama}`,
    mesej: `Tuan/Puan ${gpm.nama},

Adalah dimaklumkan bahawa tugasan di bawah tanggungjawab tuan/puan memerlukan perhatian (${pk.nama}).

  ID Tugasan      : ${t.id}
  Nama Tugasan    : ${t.nama}
  Tarikh Akhir    : ${fmtT(t.tarikh_akhir)}
  Status Semasa   : ${t.status} (${t.kemajuan}%)
  Tempoh Kelewatan: ${statusLewat(t, hari)}

Sila kemas kini status tugasan melalui pautan selamat berikut (log masuk diperlukan):
${APP}#/tugasan?id=${t.id}

Sekian, terima kasih.

PANTAU AI
Sistem AI-LIBTRACK
(E-mel ini dijana secara automatik oleh penjadual pelayan. Sila jangan balas e-mel ini.)`,
  };
}

async function imbasSekolah(db: ReturnType<typeof createClient>, sekolah_id: string, sebab: string) {
  const { data: rows, error } = await db.from("rekod").select("jadual,id,data").eq("sekolah_id", sekolah_id)
    .in("jadual", ["tugasan", "pengguna", "peringatan", "persetujuan_notifikasi", "tetapan", "intervensi"]);
  if (error) throw error;
  const by = (j: string) => (rows ?? []).filter((r) => r.jadual === j).map((r) => r.data as R);
  const cfg = by("tetapan")[0] ?? {};
  if (cfg.auto_pantau === false) return { sekolah_id, dilangkau: "auto_pantau dimatikan" };
  const pengguna = by("pengguna"), peringatan = by("peringatan"), setuju = by("persetujuan_notifikasi"), iv = by("intervensi");
  const produksi = cfg.mod === "produksi";
  const hari = hariMY(), masa = new Date().toISOString();
  const baru: R[] = [], notif: R[] = [], ivBaru: R[] = [];
  let dikesan = 0, dihantar = 0, gagal = 0;

  const ada = (k: string) => peringatan.some((p) => p.kunci_unik === k && !String(p.status).startsWith("GAGAL") && !p.simulasi);
  for (const t of by("tugasan")) {
    if (["Selesai dan Disahkan", "Menunggu Pengesahan"].includes(t.status) || t.simulasi) continue;
    const d = bezaHari(t.tarikh_akhir, hari);
    if (d > 0) dikesan++;
    const pk = PERINGKAT.find((p) => d >= p.min && d <= p.max);
    if (!pk) continue;
    const gpm = pengguna.find((u) => u.id === t.pegawai_id);
    if (!gpm) continue;
    for (const saluran of pk.saluran) {
      const kunci_unik = `${t.id}:${pk.kod}:${saluran}`;
      if (ada(kunci_unik)) continue;
      const isi = saluran === "emel" ? emel(t, gpm, pk, hari) : { subjek: "", mesej: `Tuan/Puan ${gpm.nama ?? ""},\n\nTugasan berikut masih belum diselesaikan:\n\nNama Tugasan: ${t.nama}\nTarikh Akhir: ${t.tarikh_akhir}\nStatus: ${t.status} (${t.kemajuan}%)\nTempoh Kelewatan: ${statusLewat(t, hari)}\n\nSila pilih maklum balas:\n1. SELESAI\n2. DALAM PROSES\n3. PERLU BANTUAN\n\n(Balas mesej ini dengan 1, 2 atau 3)\n\nPANTAU AI\nSistem AI-LIBTRACK` };
      const rec: R = { id: uid("PG"), sekolah_id, dicipta: masa, masa, tugasan_id: t.id, peringkat: pk.kod, saluran, penerima_id: gpm.id,
        penerima: saluran === "emel" ? sembunyiEmel(String(gpm.emel_notifikasi || gpm.emel)) : (gpm.telefon ? sembunyiTel(String(gpm.telefon)) : "WhatsApp GPM"), ...isi, kunci_unik, sumber: "Penjadual pelayan (pg_cron)" };
      const ok = setuju.some((p) => p.pengguna_id === gpm.id && p.saluran === saluran && p.setuju);
      if (!ok) rec.status = "DISEKAT: Tiada persetujuan penerima";
      else if (!produksi || !(saluran === "emel" ? cfg.emel_aktif : cfg.wa_aktif)) rec.status = "SIMULASI — tidak dihantar";
      else {
        const ke = String(saluran === "emel" ? (gpm.emel_notifikasi || gpm.emel || "") : (gpm.telefon || ""));
        try {
          if (saluran === "emel" && !emelSah(ke)) throw new Error("Alamat e-mel tidak sah");
          rec.id_mesej_luar = saluran === "emel" ? await hantarEmel(ke, String(gpm.nama ?? ""), isi.subjek, isi.mesej) : await hantarWhatsApp(ke, isi.mesej);
          rec.status = "DIHANTAR"; dihantar++;
        } catch (e) { rec.status = "GAGAL"; rec.ralat = (e as Error).message; gagal++; }
      }
      baru.push(rec);
    }
    if (pk.pgb) {
      const k = `${t.id}:${pk.kod}:pgb`;
      if (!ada(k)) {
        notif.push({ id: uid("NF"), sekolah_id, dicipta: masa, peranan: "PGB", pengguna_id: null, dibaca: false, sumber: "PANTAU AI", pautan: `#/tugasan?id=${t.id}`,
          tajuk: pk.intervensi ? "Tugasan kritikal: lewat ≥ 14 hari" : "Tugasan lewat 7 hari", mesej: `"${t.nama}" lewat ${d} hari (${t.status}, ${t.kemajuan}%).` });
        baru.push({ id: uid("PG"), sekolah_id, dicipta: masa, masa, tugasan_id: t.id, peringkat: pk.kod, saluran: "sistem", penerima_id: "PGB", penerima: "PGB (dalam sistem)",
          kunci_unik: k, status: "NOTIFIKASI PGB", mesej: `PGB dimaklumkan: "${t.nama}" lewat ${d} hari.`, sumber: "Penjadual pelayan (pg_cron)" });
      }
    }
    if ((pk as R).intervensi) {
      const k = `${t.id}:${pk.kod}:sistem`;
      if (!ada(k)) {
        baru.push({ id: uid("PG"), sekolah_id, dicipta: masa, masa, tugasan_id: t.id, peringkat: pk.kod, saluran: "sistem", penerima_id: "PGB", penerima: "PGB (dalam sistem)",
          kunci_unik: k, status: "LAPORAN KELEWATAN DIJANA", sumber: "Penjadual pelayan (pg_cron)",
          mesej: `Laporan kelewatan: "${t.nama}" lewat ${d} hari. Kemajuan ${t.kemajuan}%. Catatan GPM: ${t.catatan_gpm || "tiada sebab direkodkan"}. Teguran rasmi TIDAK dihantar tanpa kelulusan PGB.` });
        if (!iv.some((i) => i.tugasan_id === t.id && ["Menunggu Kelulusan PGB", "Sedang Dilaksanakan"].includes(i.status) && !i.simulasi)) {
          ivBaru.push({ id: uid("IV"), sekolah_id, dicipta: masa, tugasan_id: t.id, pegawai_id: t.pegawai_id, status: "Menunggu Kelulusan PGB", sumber: "STRATEGI AI",
            isu: `"${t.nama}" lewat ${d} hari (PANTAU AI: tugasan lewat ≥ 14 hari).`, bukti: `Lewat ${d} hari; status ${t.status}; kemajuan ${t.kemajuan}%. Catatan GPM: ${t.catatan_gpm || "tiada"}.`,
            cadangan_ai: "Adakan sesi bimbingan bersama GPM; tetapkan tarikh akhir baharu yang realistik dengan semakan mingguan; pecahkan tugasan kepada langkah kecil bertarikh.",
            objektif: "Tugasan diselesaikan dan disahkan dalam tempoh 14 hari.", tindakan: "", tarikh_pelaksanaan: null, tarikh_susulan: null, sasaran: "Kemajuan 100% dan disahkan PGB", penilaian: "", andaian: [] });
          notif.push({ id: uid("NF"), sekolah_id, dicipta: masa, peranan: "PGB", pengguna_id: null, dibaca: false, sumber: "STRATEGI AI", pautan: "#/bimbingan",
            tajuk: "Cadangan intervensi baharu", mesej: `STRATEGI AI mencadangkan intervensi bagi "${t.nama}". Keputusan akhir oleh PGB.` });
        }
      }
    }
  }
  const log: R = { id: uid("AG"), sekolah_id, dicipta: masa, agen: "PANTAU AI", alat: "imbas_tugasan", masa, sebab, status_kelulusan: "Tidak Perlu", ralat: gagal ? `${gagal} penghantaran gagal` : null,
    data_digunakan: `${by("tugasan").length} tugasan, ${peringatan.length} peringatan terdahulu`,
    keputusan: `${dikesan} tugasan tertangguh; ${baru.filter((b) => b.saluran !== "sistem").length} peringatan baharu (${dihantar} mesej sebenar dihantar); ${ivBaru.length} cadangan intervensi.` };
  const semua = [...baru.map((d) => ["peringatan", d]), ...notif.map((d) => ["notifikasi", d]), ...ivBaru.map((d) => ["intervensi", d]), ["aktiviti_agen", log]] as [string, R][];
  const { error: e2 } = await db.from("rekod").insert(semua.map(([jadual, d]) => ({ jadual, id: d.id, sekolah_id, data: d })));
  if (e2) throw e2;
  return { sekolah_id, dikesan, peringatan: baru.length, dihantar, gagal, intervensi: ivBaru.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ralat: "Kaedah tidak dibenarkan" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  let sekolah: string[] = [], sebab = "Imbasan harian berjadual di pelayan (pg_cron)";
  const rahsia = Deno.env.get("CRON_SECRET");
  if (rahsia && req.headers.get("x-kunci-cron") === rahsia) {
    const { data } = await db.from("rekod").select("id").eq("jadual", "sekolah");
    sekolah = (data ?? []).map((s) => s.id);
  } else {
    const auth = req.headers.get("Authorization") ?? "";
    const apikey = req.headers.get("apikey") ?? "";
    const sb = createClient(url, apikey, { global: { headers: { Authorization: auth } } });
    const { data: u } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
    if (!u?.user) return json({ ralat: "Tidak dibenarkan" }, 401);
    const { data: p } = await sb.from("profil").select("sekolah_id,peranan").maybeSingle();
    if (!p || !["PGB", "ADMIN"].includes(p.peranan)) return json({ ralat: "Hanya PGB atau Pentadbir boleh menjalankan imbasan pelayan." }, 403);
    sekolah = [p.sekolah_id];
    sebab = "Imbasan pelayan dijalankan secara manual";
  }
  const hasil = [];
  for (const s of sekolah) {
    try { hasil.push(await imbasSekolah(db, s, sebab)); } catch (e) { hasil.push({ sekolah_id: s, ralat: (e as Error).message }); }
    // TRACK AI (Fasa 5) — berasingan supaya kegagalannya tidak menjejaskan PANTAU AI
    try { hasil.push({ track: await jejakSekolah(db, s, sebab) }); } catch (e) { hasil.push({ sekolah_id: s, track_ralat: (e as Error).message }); }
  }
  return json({ tarikh: hariMY(), hasil });
});
