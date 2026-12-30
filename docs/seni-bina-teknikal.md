# AI-LIBTRACK 2.0 — Dokumentasi Teknikal (Seni Bina)

> Versi 2.0 · 31 Disember 2026. Untuk pembangun dan pentadbir teknikal.
> Rujukan berkaitan: [Rujukan API](rujukan-api.md) · [Pemasangan](pemasangan.md) · [AI Bertanggungjawab](ai-bertanggungjawab.md)

## 1. Gambaran keseluruhan

```
 Pelayar (SPA statik, GitHub Pages)                    Supabase (rantau Singapura)
 ┌───────────────────────────────┐   HTTPS + JWT   ┌──────────────────────────────────┐
 │ index.html, css/, js/          │ ──────────────▶ │ Auth  (e-mel/kata laluan; murid:  │
 │  • kunci awam (publishable)    │                 │        e-mel sintetik + PIN)      │
 │  • tiada rahsia                │ ◀── Realtime ── │ PostgREST + RLS (Postgres 15+)    │
 │ sw.js (luar talian, cache)     │                 │ Edge Functions (Deno)             │
 └───────────────────────────────┘                 │  └─ secrets: LLM, e-mel, Twilio   │
                                                    │ pg_cron ─▶ pantau-harian (harian) │
                                                    └──────────────┬───────────────────┘
                                                                   │ HTTPS (kunci pelayan)
                                                    Gemini / Groq (LLM) · Gmail/Brevo · Twilio
```

**Prinsip:**
1. **Tiada rahsia di pelayar.** Hanya URL projek dan kunci *publishable*. Kunci LLM, e-mel dan Twilio disimpan sebagai Supabase secrets.
2. **Kawalan akses di pangkalan data.** Setiap jadual dilindungi Row Level Security (RLS). Antara muka hanya menyembunyikan menu, bukan sempadan keselamatan.
3. **Logik AI di pelayan.** Edge Function membaca data sendiri berdasarkan identiti pemanggil. Pelayar tidak boleh membekalkan data palsu kepada AI.
4. **Tambahan, bukan gantian.** Modul 2.0 menambah jadual baharu; jadual `rekod` 1.x kekal.

## 2. Bahagian hadapan (front end)

| Fail | Tanggungjawab |
|---|---|
| `index.html` | Titik masuk; CSP; senarai skrip dengan `?v=<versi>` (pemecah cache) |
| `sw.js` | Service worker: cache fail aplikasi & pustaka CDN; `CACHE` mesti sama dengan `?v=` |
| `js/config.js` | URL Supabase dan kunci awam |
| `js/util.js` | Tarikh BM, `esc()` (anti-XSS), `UI.modal` (Escape, perangkap fokus), `UI.toast`, `Pustaka` (muat PDF/Excel atas permintaan) |
| `js/db.js`, `js/awan.js`, `js/auth.js` | Lapisan data 1.x (jadual `rekod`), penyelarasan awan & cache luar talian, log masuk & RBAC |
| `js/agents.js`, `js/ai.js` | PANTAU / URUS / STRATEGI AI (1.x) |
| `js/pages1-3.js`, `js/reports.js` | Modul PSS 1.x dan laporan PDF/Excel. `jadual()` dan `btn()` menjana markup boleh capai |
| `js/app.js` | Kerangka staf, menu `NAV_KUMP`, penghala hash |
| `js/ekosistem.js` | Kerangka & halaman GURU / MURID / IBUBAPA, halaman staf *Kelas dan Murid* |
| `js/ekosistem-ai.js` | `EkoAI` (RECOMMEND, MOTIVATE, QUIZ, TEACHER, PARENT, laluan intervensi, semakan output AI) dan `EkoPemuka` (Papan Pemuka Ekosistem) |
| `js/penyelidikan.js` | `Kajian`: Modul Penyelidikan (staf) dan soal selidik murid |

**Pustaka CDN:**
- Dimuat sentiasa: Chart.js, Lucide, supabase-js.
- Dimuat atas permintaan: jsPDF + autotable, SheetJS.

**Kemas kini versi:** setiap penghantaran mesti menaikkan `?v=` dalam `index.html` **dan** `CACHE` dalam `sw.js` serentak:
```
sed -i 's/<lama>/<baharu>/g' index.html sw.js
```

## 3. Model data

### 3.1 Jadual 1.x (pengurusan PSS)
- `rekod(jadual text, id text, sekolah_id text, data jsonb, ...)` ialah jadual generik untuk semua entiti 1.x (tugasan, pengguna, sekolah, tetapan, eviden, NILAM…). Diskriminator ialah lajur `jadual`.
- `profil(auth_id uuid, pengguna_id, sekolah_id, peranan, emel)` memautkan akaun Supabase Auth kepada pengguna AI-LIBTRACK. Ia diselaraskan oleh pencetus `awan_segerak_profil` / `awan_pautan_auth`.
- Kebenaran menulis `rekod` disemak oleh `awan_boleh_tulis(jadual, sekolah, data)`. Bukan ADMIN hanya boleh mengemas kini rekod `pengguna` sendiri **tanpa** menukar peranan, status aktif atau e-mel log masuk (Fasa 7).

### 3.2 Jadual 2.0 (ekosistem bacaan)

| Migrasi | Jadual |
|---|---|
| `2.0-fasa2-peranan-murid.sql` | `kelas`, `murid`, `guru_kelas`, `penjaga_murid`, `jemputan_penjaga`, `keizinan`, `buku`, `rekod_bacaan`, `matlamat_bacaan` |
| `2.0-fasa3-intervensi-ai.sql` | `saringan_bacaan`, `kuiz`, `kunci_kuiz`, `intervensi_bacaan`, `cadangan_ai`, `notis` |
| `2.0-fasa6-penyelidikan.sql` | `instrumen_kajian`, `kajian`, `kajian_kelas`, `peserta_kajian`, `respons_kajian`, `log_eksport` |

**Pengurangan data murid:**
- Nama paparan, tahun lahir (bukan tarikh penuh), minat dan tahap bacaan sahaja.
- **Tiada No. MyKad.**
- Lajur `demo boolean` menandakan data rekaan.

**Hubungan utama:**
```
sekolah ─┬─ kelas ─┬─ guru_kelas ── (pengguna GURU)
         │         └─ murid ─┬─ penjaga_murid ── (pengguna IBUBAPA, disahkan?)
         │                   ├─ keizinan (data_bacaan | ai | notifikasi | penyelidikan)
         │                   ├─ rekod_bacaan ── buku
         │                   ├─ matlamat_bacaan, saringan_bacaan, intervensi_bacaan
         │                   ├─ kuiz ── kunci_kuiz (tidak boleh dibaca murid)
         │                   ├─ cadangan_ai (log semua output AI), notis
         │                   └─ peserta_kajian ── respons_kajian
         └─ kajian ─┬─ kajian_kelas
                    └─ instrumen_kajian (SMM-AL v1.0)
```

### 3.3 Fungsi pembantu RLS (`security definer`, `search_path` ditetapkan)

| Fungsi | Pulangan |
|---|---|
| `awan_sekolah()`, `awan_peranan()`, `awan_pengguna()`, `awan_staf()` | Konteks pengguna semasa daripada `profil` |
| `saya_murid()` | ID murid jika pemanggil ialah MURID |
| `anak_saya()` | ID murid yang penjaganya ialah pemanggil **dan disahkan** |
| `kelas_guru_saya()` | Kelas yang ditugaskan kepada GURU pemanggil |
| `boleh_lihat_murid(m)`, `boleh_urus_murid(m)`, `pendidik_murid(m)` | Semakan hubungan murid |
| `penyelidik()` | PGB/GPM |
| `kajian_sekolah_saya(k)`, `kajian_kelas_guru(k)` | Elak rekursi polisi `kajian` ↔ `kajian_kelas` |

Semua fungsi memulangkan null/false untuk pengguna tanpa log masuk.

### 3.4 Matriks kebenaran (dikuatkuasakan RLS)

| Data | PGB | GPM | ADMIN | GURU | MURID | IBUBAPA |
|---|---|---|---|---|---|---|
| `rekod` (PSS) | B/T | B/T | B/T | profil sendiri | ✗ | ✗ |
| Profil murid | sekolah | sekolah | sekolah | kelas sendiri | diri | anak disahkan |
| Bacaan / matlamat | B/T sekolah | B/T sekolah | ✗ | kelas sendiri | diri | baca anak disahkan |
| Kuiz / kunci kuiz | sekolah | sekolah | ✗ | kelas | kuiz sendiri / **✗ kunci** | ✗ |
| `cadangan_ai`, intervensi | sekolah | sekolah | ✗ | kelas | ✗ | ✗ |
| Keizinan | baca | baca | baca | baca kelas | ✗ | urus sendiri |
| Kajian / analisis / eksport | penuh | penuh | ✗ | status kelas | jawapan sendiri | ✗ |

Ujian Fasa 7: 49 percubaan akses tanpa kebenaran merentas 6 peranan → **0 kebocoran**.

## 4. Edge Functions

| Fungsi | JWT | Ringkasan |
|---|---|---|
| `ai-agen` | Profil staf | PANTAU / URUS / STRATEGI AI (LLM) untuk data agregat 1.x |
| `ai-bacaan` | Pengguna ekosistem | RECOMMEND, MOTIVATE, QUIZ, TEACHER, PARENT, TRACK (manual), RESEARCH AI; mesej ibu bapa→guru; lapor output |
| `penyelidikan` | PGB/GPM; MURID | Soal selidik, status kajian, keizinan kertas, analisis statistik, eksport tanpa nama, kajian demo |
| `urus-akaun` | Staf / GURU; awam untuk pendaftaran | Cipta murid, tukar PIN, kod jemputan, daftar penjaga, tambah anak, data demo (ADMIN) |
| `hantar-notifikasi` | Profil | E-mel (Gmail SMTP / Brevo) atau WhatsApp (Twilio) kepada pengguna sekolah yang sama, dengan persetujuan & had harian |
| `pantau-harian` | `x-kunci-cron` atau PGB/ADMIN | PANTAU AI harian + **TRACK AI** (`_shared/jejak.ts`) |
| `webhook-twilio` | Tandatangan Twilio | Status & balasan WhatsApp GPM (1/2/3) |

Semua fungsi dipasang dengan `--no-verify-jwt`; **setiap fungsi mengesahkan JWT sendiri** (atau tandatangan / kunci cron) dan memulangkan 401 jika tidak sah.

**Modul bersama (`supabase/functions/_shared/`):**
- `llm.ts`: panggilan Gemini/Groq, cuba semula sekali selepas 2 s, had masa 45 s, ralat sibuk → 503 mesra pengguna.
- `jejak.ts`: TRACK AI berasaskan peraturan.
- `emel.ts`, `whatsapp.ts`, `saluran.ts`: penghantaran notifikasi.

Butiran permintaan/respons: [rujukan-api.md](rujukan-api.md).

## 5. Komponen AI

| # | Komponen | Jenis sebenar | Lokasi |
|---|---|---|---|
| 1 | PANTAU AI | Agen: peraturan + tindakan + LLM | `js/agents.js`, `pantau-harian`, `ai-agen` |
| 2 | URUS AI | Penjana dokumen (LLM) | `ai-agen` |
| 3 | STRATEGI AI | Analitik + LLM | `js/agents.js`, `ai-agen` |
| 4 | RECOMMEND AI | Penapis peraturan + LLM | `ai-bacaan` `cadang_buku` |
| 5 | MOTIVATE AI | LLM (cache sehari) | `ai-bacaan` `motivasi` |
| 6 | QUIZ AI | LLM; skor di pelayan | `ai-bacaan` `jana_kuiz`, `jawab_kuiz` |
| 7 | TRACK AI | **Peraturan sahaja (tanpa LLM)** | `_shared/jejak.ts` |
| 8 | TEACHER AI | Peraturan telus + LLM | `ai-bacaan` `cadang_intervensi`, `ringkasan_kelas` |
| 9 | PARENT AI | Data sebenar + LLM | `ai-bacaan` `ringkasan_ibubapa` |
| 10 | RESEARCH AI | Agregat + LLM deskriptif; statistik inferens dikira kod | `ai-bacaan` `analisis_penyelidikan`, `penyelidikan` `analisis` |

**Kawalan:**
- `rekod` jadual `tetapan` → `data.ai_eko = { aktif, had_pengguna, had_sekolah }` (lalai 30 / 1000 sehari).
- Keizinan "ai" yang ditarik balik menyekat AI untuk murid berkenaan.
- Semua output dilog dalam `cadangan_ai`.

## 6. Penjadualan
`pg_cron` memanggil `pantau-harian` setiap pagi (waktu Malaysia) dengan pengepala `x-kunci-cron` (= secret `CRON_SECRET`). Ia menjalankan:
1. PANTAU AI: peringatan tugasan AWAL / HARI_AKHIR / LEWAT3 / LEWAT7 / LEWAT14, dengan pencegahan pendua `kunci_unik`.
2. TRACK AI:
   - Status matlamat (Tercapai/Tamat).
   - Notis tahniah/galakan kepada murid, dan kepada ibu bapa jika keizinan notifikasi tidak ditarik balik.
   - Amaran guru: *senyap*, *menurun*, *kefahaman*, *meningkat*. Amaran yang sama tidak diulang dalam 7 hari.

Setiap langkah dalam `try/catch` sendiri; kegagalan satu sekolah tidak menghentikan yang lain.

## 7. Keselamatan

| Kawalan | Pelaksanaan |
|---|---|
| Pengesahan | Supabase Auth; murid menggunakan e-mel sintetik `kod-kelas-no@murid…` + PIN; had cubaan Supabase |
| Kebenaran | RLS pada setiap jadual; tiada hak `anon` ke atas jadual |
| Rahsia | Supabase secrets sahaja; imbasan git (kod & sejarah) bersih |
| XSS | `esc()` pada semua data pengguna; CSP mengehadkan sumber skrip & `connect-src` kepada `*.supabase.co` |
| Input | Fungsi memulangkan 400/403/404 untuk input tidak sah; tiada ralat dalaman didedahkan |
| Webhook | Tandatangan Twilio disahkan |
| Audit | Tindakan akaun dilog; eksport penyelidikan dilog dalam `log_eksport` |
| Privasi penyelidikan | Kumpulan < 5 disembunyikan; eksport tanpa nama dengan kod rawak |

**Risiko diterima:**
- Fungsi pembantu RLS boleh dipanggil `anon` tetapi memulangkan null.
- CSP masih memerlukan `'unsafe-inline'` kerana pengendali `onclick` sebaris.

**Batasan prototaip:**
- Pendaftaran ibu bapa tanpa pengesahan e-mel.
- PIN 6 digit.
- Ibu bapa terhad kepada satu sekolah.

## 8. Kebolehcapaian & prestasi
- WCAG 2.2 AA: imbasan axe-core pada 21 skrin + tema gelap → 0 pelanggaran automatik (Fasa 7). Pemboleh ubah `--teal-tx` memastikan kontras teks ≥ 4.5:1.
- Muatan awal: kira-kira 300 KB dimampatkan selepas pustaka eksport dimuat atas permintaan.
- REST p50 150–360 ms; fungsi bukan-LLM p50 570–850 ms (diukur dari Malaysia, skala prototaip).

## 9. Batasan dan kerja masa depan
- Antara muka dwibahasa BM/EN belum dilaksanakan.
- Ujian pembaca skrin sebenar dan ujian kebolehgunaan dengan pengguna sasaran belum dijalankan.
- Ujian beban skala daerah/negeri, indeks tambahan dan paparan bahan untuk laporan agregat.
- Peranan PPD/JPN (laporan agregat tanpa nama) belum dibina.
- Penapis kandungan LLM berasaskan senarai perkataan (asas).
- Instrumen SMM-AL v1.0 perlu divalidasi (kajian rintis, analisis faktor).
