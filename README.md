# AI-LIBTRACK

**AI-Powered Library and Media Teacher Task Monitoring & Intelligence System**
Sistem Pintar Pemantauan Tugas Guru Perpustakaan dan Media serta Pengurusan Pusat Sumber Sekolah.

> *Pemantauan Pintar, Pengurusan Cekap, Kepimpinan Berimpak.*

## Cara menjalankan

```bash
python -m http.server 8090
```

Buka `http://localhost:8090`. (Jalankan dalam folder projek. Mesti melalui pelayan web — bukan `file://`.)

**Akaun Data Demonstrasi** (kata laluan `Demo@123`):

| Peranan | E-mel |
|---|---|
| Pengetua / Guru Besar | `pgb@demo.ailibtrack.my` |
| Guru Perpustakaan dan Media | `gpm@demo.ailibtrack.my` |
| Pentadbir Sistem | `admin@demo.ailibtrack.my` |
| PGB sekolah kedua (ujian pengasingan data) | `pgb2@demo.ailibtrack.my` |

## Struktur projek

```
ai-libtrack/
├── index.html              Titik masuk aplikasi
├── css/app.css             Tema navy/teal/emas, mod cerah & gelap, responsif
├── js/
│   ├── util.js             Tarikh (BM), keselamatan HTML, modal, toast
│   ├── db.js               Lapisan data berskop sekolah, audit, notifikasi, storan fail (IndexedDB)
│   ├── seed.js             Data Demonstrasi (SMK Seri Permata)
│   ├── auth.js             Log masuk, hash kata laluan, kunci akaun, RBAC
│   ├── agents.js           PANTAU AI, URUS AI, STRATEGI AI, KPI, bas peristiwa, penjadual, simulasi
│   ├── reports.js          10 laporan + eksport PDF/Excel
│   ├── pages1.js           Papan Pemuka, Takwim, Tugasan, Pusat Sumber, NILAM, Eviden
│   ├── pages2.js           KPI, Pusat Kawalan AI, Peringatan, Bimbingan, Laporan, Tetapan
│   └── app.js              Kerangka, navigasi, penghala
└── supabase/
    ├── schema.sql          22 jadual teras + sokongan, RLS pengasingan sekolah, pg_cron
    ├── README-INTEGRASI.md Panduan WhatsApp Cloud API, e-mel dan pemasangan produksi
    └── functions/          Edge Functions: pantau-harian, hantar-peringatan, webhook-whatsapp
```

## Status pembangunan mengikut fasa

| Fasa | Kandungan | Status |
|---|---|---|
| 1 — Sistem teras | Log masuk, Papan Pemuka PGB/GPM/Pentadbir, tugasan, eviden, pangkalan data, RBAC | ✅ Berfungsi (storan tempatan) |
| 2 — Tiga Agentic AI | PANTAU, URUS, STRATEGI, Pusat Kawalan, log tindakan, koordinasi bas peristiwa | ✅ Berfungsi |
| 3 — Automasi | Penjadual harian, jadual peringatan, respons dua hala, kelulusan, susulan | ✅ Dalam aplikasi · ⚙️ Backend sedia (perlu akaun Supabase/Meta) |
| 4 — Analitik & laporan | KPI boleh dikonfigurasi, graf, bimbingan, intervensi, 10 laporan, PDF & Excel | ✅ Berfungsi |
| 5 — Pengujian | Senarai semak di bawah | ✅ Ujian fungsi asas dijalankan |

### Mod demonstrasi vs produksi

- **Mod demonstrasi (lalai):** semua data disimpan dalam pelayar (localStorage + IndexedDB untuk fail). Peringatan direkod dengan status `SIMULASI — tidak dihantar`. Tiada mesej sebenar dihantar.
- **Mod produksi:** `supabase/schema.sql` dan Edge Functions telah disediakan dan menghantar melalui WhatsApp Cloud API dan e-mel transaksi. Untuk menggunakannya sepenuhnya, lapisan `DB`/`Auth` dalam aplikasi perlu disambungkan kepada Supabase (Supabase Auth + jadual yang sama) — struktur jadual sengaja dibuat sepadan untuk memudahkan peralihan ini. Lihat `supabase/README-INTEGRASI.md`.

## Agentic AI

Agen bersifat **deterministik dan berasaskan data** — setiap keputusan merujuk rekod sebenar, membezakan **fakta** daripada **andaian**, dan tidak mereka-reka maklumat (medan kosong ditanda *"Maklumat belum tersedia"*). Tiada data peribadi murid dihantar ke perkhidmatan AI luaran.

| Agen | Alat (tool) | Peristiwa |
|---|---|---|
| PANTAU AI | `imbas_tugasan`, `kira_kelewatan`, `hantar_whatsapp`, `hantar_emel`, `terima_respons`, `maklum_pgb`, `semak_isu`, `jadual_susulan`, `ringkasan_mingguan` | mendengar `isu.dicipta`, `intervensi.diluluskan`; menerbitkan `tugasan.kritikal`, `respons.perlu_bantuan` |
| URUS AI | `semak_kelengkapan_eviden`, `cadang_kategori`, `jana_draf_laporan`, `cadang_takwim`, `analisis_penggunaan`, `semak_koleksi`, `ringkasan_bulanan` | menerbitkan `isu.dicipta` |
| STRATEGI AI | `analisis_prestasi`, `kira_kpi`, `analisis_tugasan`, `cadang_intervensi`, `nilai_intervensi`, `ringkasan_eksekutif`, `cadangan_kpi` | mendengar `tugasan.kritikal`, `respons.perlu_bantuan` |

Setiap tindakan direkod dalam `aktiviti_agen`: identiti agen, masa, sebab, data digunakan, keputusan, status kelulusan dan ralat. Tindakan sensitif (intervensi, pengesahan tugasan, kelulusan laporan, skor KPI) memerlukan kelulusan PGB.

## Senarai semak pengujian

1. Log masuk sebagai **Pengetua** → Papan Pemuka memaparkan 8 kad, graf dan senarai kritikal.
2. **Pusat Kawalan Agentic AI → Mula Simulasi → Jalankan hingga kelulusan PGB → Luluskan Intervensi → Langkah Seterusnya** (11 langkah aliran multi-agen).
3. **Peringatan Pintar → SIMULASI PERINGATAN WHATSAPP** → pratonton mesej, penerima dan saluran (tiada penghantaran).
4. Log masuk sebagai **GPM** → Kemas kini kemajuan tugasan; Balas peringatan (SELESAI / DALAM PROSES / PERLU BANTUAN); muat naik eviden (URUS AI mencadangkan kategori).
5. Kembali sebagai **Pengetua** → sahkan tugasan, semak eviden, luluskan intervensi, jana & luluskan laporan, eksport PDF/Excel.
6. **KPI → Konfigurasi KPI** → cuba pemberat yang tidak berjumlah 100% (mesti ditolak).
7. Log masuk sebagai `pgb2@…` → hanya 2 tugasan sekolah kedua kelihatan (pengasingan data).
8. Cuba kata laluan salah 5 kali → akaun dikunci 15 minit.
9. **Tetapan → Keselamatan & Sandaran** (Pentadbir) → eksport sandaran / set semula Data Demonstrasi.

> Nota: instrumen KPI dan pemberatnya ialah cadangan inovasi yang boleh dikonfigurasi, bukan standard rasmi KPM.

## Mod Awan (Supabase) — data sebenar dikongsi

Aplikasi kini disambungkan ke Supabase (`js/config.js`, kunci awam *publishable* sahaja).

- **Log masuk sebenar** melalui Supabase Auth; akaun demo: `pgb@demo.ailibtrack.my`, `gpm@demo.ailibtrack.my`, `admin@demo.ailibtrack.my` (kata laluan `Demo@123`).
- **Data dikongsi masa nyata**: perubahan oleh GPM terus kelihatan kepada PGB (Supabase Realtime) dan sebaliknya.
- **Row Level Security**: setiap sekolah hanya boleh membaca/menulis data sendiri; GPM tidak boleh menukar peranan sendiri; pengguna tanpa log masuk tiada akses.
- **Guru baharu**: Pentadbir mendaftarkan e-mel di *Tetapan → Pengguna*, kemudian guru klik **Aktifkan akaun** di halaman log masuk.
- **Pasang / set semula pangkalan data**: jalankan `node tools/jana-sql-awan.js`, kemudian tampal `supabase/awan.sql` ke Supabase SQL Editor dan klik Run.
- **Mod tempatan** (tanpa awan): pilih **Luar Talian** di halaman log masuk, atau tambah `?tempatan` pada URL.

## Menu 4 Bahagian PSS

Menu sisi dan Papan Pemuka (Pengetua & GPM) disusun mengikut 4 bahagian:

1. **Pengurusan dan Pentadbiran** — Perancangan & Takwim, Tugasan GPM, Deskripsi Tugas GPM, Fail Kuasa, Eviden, KPI, Peringatan Pintar, Bimbingan & Intervensi, Agentic AI, Laporan, Tetapan, Rubrik PSS Cemerlang
2. **Organisasi Bahan** — Koleksi Bahan (nisbah buku : murid), Inventori (pelupusan & hapus kira, kelulusan Pengetua), Statistik Bahan (graf DDC), Proses Teknik, Perolehan (SUWA / PCG / Yuran Khas)
3. **Program Galakan Membaca** — NILAM (rekod, statistik, penganugerahan), Kempen & Teknik Bacaan
4. **Literasi Maklumat** — Aktiviti Literasi Maklumat, Kelas Kemahiran Maklumat

Kandungan contoh (deskripsi tugas, rubrik, fail kuasa) boleh disunting dan bukan dokumen rasmi KPM.
Data Demonstrasi modul baharu ke awan (tambahan sahaja): `node tools/jana-set-semula-demo.js --tambah` → jalankan `supabase/tambah-modul-baharu.sql`.

## Dalam Talian / Luar Talian

Pengguna memilih mod di halaman log masuk (pilihan disimpan dalam peranti):

| Mod | Data | AI & e-mel | Internet |
| --- | --- | --- | --- |
| **Dalam Talian** | Supabase — dikongsi PGB–GPM, masa nyata | Sebenar | Perlu untuk log masuk |
| **Luar Talian** | Pelayar peranti ini sahaja (tidak dikongsi) | Simulasi | Tidak perlu |

- `sw.js` (service worker) menyimpan fail aplikasi & pustaka CDN supaya aplikasi boleh dibuka tanpa internet.
- Dalam Talian: jika internet terputus selepas log masuk, perubahan disimpan dalam peranti (`ailibtrack_awan_cache`) dan diselaraskan secara automatik apabila internet kembali (rekod terakhir disimpan menang). Salinan dipadam apabila log keluar.
- Tiada internet semasa aplikasi dibuka dan tiada sesi tersimpan → aplikasi beralih ke Luar Talian secara automatik.

## Tema

Lima tema boleh dipilih di halaman log masuk, ikon palet di bar atas, atau Tetapan Sistem → Paparan: Terang Klasik, Biru Lautan, Mawar Lembut (terang); Gelap Malam, Hutan Malam (gelap).

## AI Generatif (LLM sebenar)

- Edge Function `supabase/functions/ai-agen` memanggil **Google Gemini** (atau **Groq**) — kunci disimpan sebagai Supabase secret (`GEMINI_API_KEY` / `GROQ_API_KEY`), tidak pernah dihantar ke pelayar.
- Hanya pengguna log masuk yang mempunyai profil AI-LIBTRACK boleh menggunakannya; data yang dihantar ialah data agregat sekolah (tiada data peribadi murid).
- Gunakan di **Pusat Kawalan Agentic AI → Pembantu AI Generatif**, atau butang **Huraian AI Generatif** dalam Analisis Prestasi / Ringkasan Eksekutif STRATEGI AI.
- Pasang semula: `npx supabase functions deploy ai-agen --remote=<ref> --no-verify-jwt --use-api`

## Penjadual Pelayan (pg_cron)

- Edge Function `pantau-harian` menjalankan PANTAU AI di pelayan **setiap hari jam 8.00 pagi (waktu Malaysia)** melalui `pg_cron` — walaupun tiada pengguna membuka aplikasi.
- Peraturan sama seperti dalam aplikasi (AWAL, HARI_AKHIR, LEWAT3, LEWAT7, LEWAT14), pencegahan pendua `kunci_unik`, persetujuan penerima, e-mel sebenar hanya dalam Mod Produksi.
- Dilindungi oleh secret `CRON_SECRET`; PGB/Pentadbir juga boleh menjalankannya secara manual: *Pusat Kawalan Agentic AI → PANTAU AI → Imbasan Pelayan (pg_cron)*.
- E-mel dihantar melalui Gmail (`GMAIL_USER`, `GMAIL_APP_PASSWORD` sebagai Supabase secrets) — modul `supabase/functions/_shared/emel.ts`.

## AI-LIBTRACK 2.0 — Ekosistem Bacaan Kolaboratif
Peranan baharu: **Guru Kelas**, **Murid** dan **Ibu Bapa**, dengan 10 komponen AI (RECOMMEND, MOTIVATE, QUIZ, TRACK, TEACHER, PARENT, RESEARCH, serta PANTAU, URUS, STRATEGI sedia ada), Laluan Intervensi 10 langkah dan Modul Penyelidikan.

- Modul ini tersedia dalam Mod Dalam Talian sahaja. Semua data murid ialah **data rekaan** (prototaip).
- Murid log masuk dengan **kod kelas + nombor + PIN**. Demo: `4AMANAH`, nombor 1–6, PIN `123456`.
- Akaun demo lain: `guru@demo.ailibtrack.my`, `ibubapa@demo.ailibtrack.my` (kata laluan `Demo@123`).
- Kawalan akses dikuatkuasakan di pangkalan data (Row Level Security).
- Diuji untuk keselamatan, kebolehcapaian WCAG 2.2 AA dan prestasi (Fasa 7).

📚 **Dokumentasi penuh:** [`docs/`](docs/README.md) · [Manual Pengguna](docs/manual-pengguna.md) · [AI Bertanggungjawab](docs/ai-bertanggungjawab.md) · [Teknikal](docs/seni-bina-teknikal.md) · [API](docs/rujukan-api.md) · [Pemasangan](docs/pemasangan.md) · [Log Perubahan](CHANGELOG.md)

📄 **PDF:** [Manual Pengguna](docs/pdf/AI-LIBTRACK-2.0-Manual-Pengguna.pdf) · [Panduan AI Bertanggungjawab](docs/pdf/AI-LIBTRACK-2.0-Panduan-AI-Bertanggungjawab.pdf)
