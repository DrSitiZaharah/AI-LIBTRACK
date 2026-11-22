# AI-LIBTRACK — Panduan Integrasi Produksi

## 1. Pangkalan data (Supabase)

1. Cipta projek Supabase (rantau Singapura disyorkan).
2. Jalankan `schema.sql` dalam **SQL Editor**.
3. Daftarkan pengguna melalui Supabase Auth, kemudian masukkan profil ke jadual `pengguna` (dengan `sekolah_id` dan `peranan`).
4. Aktifkan `pg_cron` dan `pg_net`, simpan kunci service role dalam Vault sebagai `service_role_key`, kemudian nyahkomen blok `cron.schedule` di hujung `schema.sql`.

## 2. Secrets (disimpan di pelayan sahaja)

```bash
supabase secrets set WA_ACCESS_TOKEN=... WA_PHONE_NUMBER_ID=... WA_APP_SECRET=... WA_VERIFY_TOKEN=...
supabase secrets set RESEND_API_KEY=... EMEL_PENGIRIM="AI-LIBTRACK <noreply@sekolah.edu.my>"
supabase secrets set APP_URL=https://ailibtrack.sekolah.edu.my/ ALLOWED_ORIGIN=https://ailibtrack.sekolah.edu.my
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` disediakan secara automatik dalam Edge Functions.

## 3. Edge Functions

```bash
supabase functions deploy pantau-harian --no-verify-jwt
supabase functions deploy hantar-peringatan
supabase functions deploy webhook-whatsapp --no-verify-jwt
```

| Fungsi | Peranan |
|---|---|
| `pantau-harian` | Imbasan harian PANTAU AI (pg_cron). Hanya menerima kunci service role. |
| `hantar-peringatan` | Penghantaran atas permintaan pengguna log masuk (JWT Supabase disahkan; pengasingan sekolah disemak). |
| `webhook-whatsapp` | Menerima status penghantaran & balasan butang (SELESAI / DALAM PROSES / PERLU BANTUAN). Tandatangan `X-Hub-Signature-256` dan nombor pengirim disahkan. |

## 4. WhatsApp Business Platform (Cloud API)

1. Meta Business Manager → WhatsApp → daftar nombor perniagaan sekolah.
2. Cipta templat **Utility** `peringatan_tugasan_gpm`, bahasa **Malay (ms)**:

   ```
   PERINGATAN AUTOMATIK AI-LIBTRACK
   Tuan/Puan, tugasan berikut masih belum diselesaikan:
   Nama Tugasan: {{1}}
   Tarikh Akhir: {{2}}
   Status: {{3}}
   Tempoh Kelewatan: {{4}}
   Mohon kemas kini status melalui sistem AI-LIBTRACK.
   ```
   Butang *Quick Reply*: `SELESAI`, `DALAM PROSES`, `PERLU BANTUAN`.
3. Webhook URL: `https://<PROJECT_REF>.supabase.co/functions/v1/webhook-whatsapp`, token pengesahan = `WA_VERIFY_TOKEN`, langgan medan `messages`.
4. Rekod persetujuan penerima dalam `persetujuan_notifikasi` sebelum menghantar (sistem menyekat penghantaran tanpa persetujuan).

Automasi WhatsApp Web tidak rasmi **tidak** digunakan.

## 5. E-mel

Fungsi `hantarEmel` dalam `_shared/saluran.ts` menggunakan Resend. Untuk **Gmail API**, gantikan badan fungsi dengan panggilan `gmail.users.messages.send` menggunakan akaun perkhidmatan Google Workspace sekolah (delegasi domain) — tandatangan fungsi kekal sama.

## 6. Sambungkan aplikasi

Dalam aplikasi: **Tetapan → Integrasi** (Pentadbir) → mod *Produksi*, URL `https://<PROJECT_REF>.supabase.co/functions/v1`, anon key, aktifkan WhatsApp/E-mel.

> **Penting:** aplikasi semasa menyimpan data dan sesi secara tempatan. Fungsi `hantar-peringatan` memerlukan JWT Supabase Auth, jadi penghantaran daripada pelayar hanya berfungsi selepas `DB` dan `Auth` (js/db.js, js/auth.js) disambungkan kepada Supabase. Imbasan berjadual `pantau-harian` dan webhook berfungsi secara bebas terus pada pangkalan data Supabase.

## 7. Keselamatan

- Kunci rahsia tidak pernah berada dalam pelayar; aplikasi menolak kunci `service_role`.
- RLS memastikan setiap sekolah hanya mengakses data sendiri.
- Indeks unik `peringatan_unik` + `kunci_unik` menghalang mesej berulang; `had_harian` mengehadkan penghantaran per penerima.
- Percubaan semula 3 kali dengan jarak bertambah; status `GAGAL` direkod bersama ralat.
