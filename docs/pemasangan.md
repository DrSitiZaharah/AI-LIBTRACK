# AI-LIBTRACK 2.0 — Panduan Pemasangan dan Operasi

> Versi 2.0 · 31 Disember 2026. Untuk pentadbir teknikal yang memasang AI-LIBTRACK pada projek Supabase baharu.
>
> ⚠️ **Jangan sekali-kali** meletakkan kunci rahsia (service role, kata laluan pangkalan data, kunci LLM, kata laluan aplikasi Gmail, token Twilio) dalam kod, fail repo atau mesej. Simpan sebagai **Supabase secrets** sahaja.

## 1. Keperluan
- Akaun Supabase (rantau Singapura disyorkan) dan akaun GitHub (untuk GitHub Pages).
- Node.js 18+ (untuk `npx supabase` dan alat penjana SQL).
- Kunci API Google Gemini (pilihan: Groq). Tanpa kunci, ciri AI jatuh balik kepada peraturan/templat.
- Pilihan: Gmail dengan App Password **atau** Brevo (e-mel); Twilio (WhatsApp).

## 2. Pangkalan data

Jalankan skrip SQL **mengikut urutan** (SQL Editor Supabase, atau `npx supabase db query --remote=<ref> -f <fail>`):

| # | Fail | Kandungan |
|---|---|---|
| 1 | `supabase/awan.sql` | Jadual `rekod` & `profil`, fungsi `awan_*`, RLS 1.x, data awal. Jana semula dengan `node tools/jana-sql-awan.js` |
| 2 | `supabase/tambah-modul-baharu.sql` | (pilihan) Data demo modul 4 bahagian PSS |
| 3 | `supabase/migrasi/2.0-fasa2-peranan-murid.sql` | Peranan GURU/MURID/IBUBAPA, kelas, murid, keizinan, buku, bacaan |
| 4 | `supabase/migrasi/2.0-fasa3-intervensi-ai.sql` | Saringan, kuiz, intervensi, `cadangan_ai`, notis |
| 5 | `supabase/migrasi/2.0-fasa3-data-demo.sql` | (pilihan) Sinopsis 12 buku rekaan |
| 6 | `supabase/migrasi/2.0-fasa6-penyelidikan.sql` | Modul penyelidikan + instrumen SMM-AL v1.0 |
| 7 | `supabase/migrasi/2.0-fasa6-pembaikan-rls.sql` | Pembaikan rekursi polisi kajian |
| 8 | `supabase/migrasi/2.0-fasa7-keselamatan.sql` | Halang penukaran e-mel log masuk melalui kemas kini diri |

Setiap skrip bersifat **tambahan** dan boleh dijalankan semula. Ia memaparkan baris `hasil` apabila berjaya.

### Rollback
Skrip rollback membuang **objek baharu sahaja** dan tidak menyentuh `rekod` / `profil`. Jalankan dalam urutan terbalik:
1. `2.0-fasa6-rollback.sql`
2. `2.0-fasa3-rollback.sql`
3. `2.0-fasa2-rollback.sql`

Fasa 7 tidak memerlukan rollback berasingan. Untuk mengembalikan definisi lama, jalankan semula definisi `awan_boleh_tulis` daripada `awan.sql`.

### Sandaran (wajib sebelum setiap migrasi)
- Eksport jadual `rekod` dan `profil` (CSV/JSON) melalui Table Editor, **atau** `npx supabase db dump --remote=<ref> > sandaran.sql`.
- Simpan sandaran **di luar** folder repo.

## 3. Secrets

Tetapkan di **Supabase → Project Settings → Edge Functions → Secrets** (atau `npx supabase secrets set NAMA=nilai --project-ref <ref>`). Taip nilai sendiri, jangan kongsi.

| Secret | Diperlukan untuk |
|---|---|
| `GEMINI_API_KEY` (`GEMINI_MODEL` pilihan) | AI generatif (diutamakan) |
| `GROQ_API_KEY` (`GROQ_MODEL` pilihan) | AI generatif (alternatif) |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | E-mel melalui Gmail SMTP |
| `BREVO_API_KEY`, `EMEL_PENGIRIM` | E-mel melalui Brevo (alternatif) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM` | WhatsApp (pilihan) |
| `CRON_SECRET` | Pengesahan panggilan pg_cron ke `pantau-harian` |
| `APP_URL`, `ALLOWED_ORIGIN` | Pautan dalam e-mel; CORS |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` disediakan automatik oleh Supabase.

## 4. Edge Functions

```bash
for f in ai-agen ai-bacaan penyelidikan urus-akaun hantar-notifikasi pantau-harian webhook-twilio; do
  npx -y supabase@latest functions deploy $f --project-ref <ref> --no-verify-jwt --use-api --yes
done
```

`--no-verify-jwt` diperlukan kerana fungsi mengesahkan token sendiri, dan `urus-akaun daftar_penjaga` serta webhook menerima panggilan tanpa sesi. **Jangan** buang semakan pengesahan dalam kod fungsi.

## 5. Penjadual harian (pg_cron)
1. Aktifkan sambungan `pg_cron` dan `pg_net` (Database → Extensions).
2. Simpan nilai `CRON_SECRET` dalam Vault (nama contoh: `kunci_cron`).
3. Jadualkan, contohnya 8.00 pagi waktu Malaysia = 00:00 UTC:
```sql
select cron.schedule('pantau-harian', '0 0 * * *', $$
  select net.http_post(
    url := 'https://<ref>.supabase.co/functions/v1/pantau-harian',
    headers := jsonb_build_object('Content-Type','application/json',
      'x-kunci-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'kunci_cron')),
    body := '{}'::jsonb);
$$);
```

## 6. Bahagian hadapan
1. Kemas kini `js/config.js` dengan URL projek dan kunci **publishable** (awam, bukan service role).
2. Semak `connect-src` dalam CSP `index.html` membenarkan `https://*.supabase.co`.
3. Tolak ke cawangan `main`. GitHub Pages menerbitkan semula secara automatik.
4. Setiap perubahan fail: naikkan versi cache dalam `index.html` **dan** `sw.js`.

Ujian tempatan:
```bash
python -m http.server 8090   # buka http://localhost:8090
```

## 7. Data demonstrasi
- **Akaun & ekosistem bacaan:** log masuk sebagai ADMIN → panggil `urus-akaun` `jana_demo`. Ini mencipta kelas 4 Amanah, guru, 6 murid, ibu bapa dan bacaan rekaan.
- **Kajian demo:** Modul Penyelidikan → **Jana Kajian Demo**.
- **Set semula data PSS demo** (akaun & tetapan dikekalkan): `node tools/jana-set-semula-demo.js`, kemudian jalankan `supabase/set-semula-demo.sql`.

## 8. Semakan selepas pemasangan
| Semakan | Jangkaan |
|---|---|
| Log masuk setiap akaun demo | Menu sesuai peranan |
| Murid cuba membaca rekod murid lain (REST) | Tiada data |
| Panggil Edge Function tanpa token | 401 |
| Papan Pemuka Ekosistem → penggunaan AI | Model dipaparkan; tiada ralat |
| `Jalankan TRACK AI` | Ringkasan amaran |
| Imbasan kebolehcapaian (axe DevTools) | 0 pelanggaran |

## 9. Sebelum rintis dengan murid sebenar (tidak boleh dilangkau)
1. Kelulusan pentadbiran sekolah, PPD/JPN dan **EPRD KPM** (jika untuk penyelidikan).
2. Keizinan bertulis ibu bapa dan persetujuan murid; notis privasi selaras **PDPA 2010**.
3. Gantikan semua data demo; matikan atau buang akaun `@demo`.
4. Aktifkan pengesahan e-mel ibu bapa; pertimbangkan PIN lebih panjang atau log masuk DELIMa.
5. Naik taraf pelan Supabase mengikut bilangan pengguna; tetapkan had AI dan pantau kos LLM.
6. Validasi instrumen SMM-AL (kajian rintis) sebelum melaporkan dapatan.
