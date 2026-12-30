# Log Perubahan — AI-LIBTRACK

Format berdasarkan [Keep a Changelog](https://keepachangelog.com/). Tarikh dalam waktu Malaysia.

## [2.0.0] — 2026-12-31 · Ekosistem Bacaan Kolaboratif Agentic AI

### Ditambah
- **Peranan baharu:** Guru Kelas, Murid (kod kelas + nombor + PIN) dan Ibu Bapa (kod jemputan + pengesahan guru), dengan RLS berasaskan hubungan (Fasa 2).
- **Keizinan ibu bapa:** data bacaan, AI, notifikasi dan penyelidikan; boleh ditarik balik (Fasa 2).
- **Murid:** rekod bacaan, matlamat, katalog, kuiz kefahaman dan lencana usaha (Fasa 3).
- **RECOMMEND, MOTIVATE, QUIZ dan TEACHER AI**, serta Laluan Intervensi 10 langkah untuk guru (Fasa 3).
- **Log `cadangan_ai`**, butang *Laporkan*, dan halaman *Semakan Output AI* (Fasa 3).
- **Analitik kelas TEACHER AI**, ringkasan mingguan **PARENT AI**, dan mesej ibu bapa ↔ guru (Fasa 4).
- **TRACK AI** (peraturan, harian melalui pg_cron) dan **RESEARCH AI** (Fasa 5).
- **Papan Pemuka Ekosistem** dengan kawalan AI (hidup/mati, had harian) (Fasa 5).
- **Modul Penyelidikan** (Fasa 6):
  - instrumen SMM-AL v1.0;
  - keizinan berlapis (digital/kertas + persetujuan murid);
  - analisis pra/pasca (t berpasangan, d Cohen, Cronbach α, Welch, g Hedges);
  - eksport CSV/Excel tanpa nama dengan log.
- **Kebolehcapaian** (Fasa 7): pautan langkau ke kandungan, dialog boleh capai (Escape, perangkap fokus), nama butang ikon, jadual boleh difokus.
- **Dokumentasi** dalam `docs/` (Fasa 8): manual pengguna, seni bina, API, pemasangan, AI bertanggungjawab.

### Diubah
- Kontras warna mematuhi WCAG 2.2 AA (`--teal-tx`, butang utama, menu sisi, lencana, tema gelap).
- Pustaka PDF dan Excel dimuat atas permintaan, mengurangkan muatan awal kira-kira separuh.
- LLM: Gemini `flash-lite` → `flash`; cuba semula sekali apabila sibuk; had masa 45 s; mesej ralat mesra pengguna.
- Tarikh "hari ini" dikira mengikut waktu Malaysia (UTC+8) di pelayan dan pelayar.

### Keselamatan
- Pembaikan: pengguna bukan ADMIN tidak lagi boleh menukar e-mel log masuk dalam rekod sendiri (risiko pengambilalihan akaun) — `2.0-fasa7-keselamatan.sql`.
- Pembaikan rekursi polisi RLS `kajian` ↔ `kajian_kelas`.
- Ujian: 49 percubaan akses tanpa kebenaran → 0 kebocoran; semua fungsi 401 tanpa token; XSS dipaparkan sebagai teks.

### Batasan diketahui
- Antara muka Bahasa Melayu sahaja; BM/EN belum dibina.
- Semua data murid ialah data rekaan (prototaip). Rintis sebenar memerlukan kelulusan KPM/EPRD dan keizinan PDPA.
- Instrumen SMM-AL belum divalidasi.
- Belum diuji dengan pembaca skrin sebenar atau pada skala daerah/negeri.

## [1.x] — 2026-11-22 hingga 2026-12-17

- **2026-12-17:** e-mel ujian automatik selepas e-mel notifikasi dikemas kini.
- **2026-12-15:** butang WhatsApp Click-to-Chat (wa.me); butang e-mel ujian di Profil.
- **2026-12-13:** WhatsApp melalui Twilio (hantar, status, balasan 1/2/3).
- **2026-12-12:**
  - Mod Dalam Talian / Luar Talian; 5 tema.
  - Menu 4 bahagian PSS + 12 modul baharu.
  - Alat set semula Data Demonstrasi.
- **2026-12-09:**
  - Sambungan awan Supabase (Auth, Realtime, RLS).
  - AI generatif (`ai-agen`).
  - E-mel sebenar (Brevo, Gmail SMTP).
  - PANTAU AI berjadual (pg_cron).
- **2026-11-22:** keluaran awal: pemantauan tugasan GPM, PANTAU / URUS / STRATEGI AI, KPI, laporan PDF/Excel.
