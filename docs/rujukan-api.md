# AI-LIBTRACK 2.0 — Rujukan API (Edge Functions)

> Versi 2.0 · 31 Disember 2026

## Konvensyen

**Permintaan:**
```
POST https://<PROJECT_REF>.supabase.co/functions/v1/<fungsi>
apikey: <kunci publishable>
Authorization: Bearer <access_token sesi Supabase>
Content-Type: application/json

{ "tindakan": "<nama>", ...parameter }
```

**Respons:**
- Berjaya: `200` dengan objek JSON.
- Ralat: `{ "ralat": "<mesej BM>" }` dengan kod status:

| Kod | Maksud |
|---|---|
| 400 | Permintaan / tindakan tidak sah, JSON rosak, parameter tiada |
| 401 | Tiada token atau token tidak sah |
| 403 | Peranan / hubungan tidak dibenarkan, had AI dicapai, keizinan ditarik balik, AI dimatikan |
| 404 | Rekod tidak wujud **atau bukan milik pemanggil** (tidak didedahkan bezanya) |
| 503 | Perkhidmatan AI sibuk (selepas satu cubaan semula) |

**Peraturan am:**
- Fungsi AI mencatat setiap output dalam `cadangan_ai` dan memulangkan `id` (rujukan log) dan `model`.
- `model: null` / `kaedah: "peraturan"` menandakan jatuh balik kepada peraturan.
- `cache: true` menandakan output disimpan semula pada hari yang sama.

---

## `ai-bacaan`

| Tindakan | Peranan | Parameter | Hasil |
|---|---|---|---|
| `cadang_buku` | MURID; GURU/PGB/GPM (dengan `murid_id`) | `murid_id?` | `cadangan[]` (buku + `sebab`), `tip`. Calon ditapis ikut umur, tahap ±1 dan belum dibaca |
| `motivasi` | MURID | — | `mesej`, `matlamat {jenis, sasaran, hari}`, `cabaran`. Cache sehari |
| `jana_kuiz` | MURID | `buku_id` **atau** `tajuk` + `ringkasan` | `kuiz` (3 soalan aneka pilihan; jawapan disimpan berasingan dalam `kunci_kuiz`) |
| `jawab_kuiz` | MURID | `kuiz_id`, `jawapan[]` | `skor`, `bil_soalan`, `betul[]`, `penjelasan[]`. Hanya sekali bagi setiap kuiz |
| `cadang_intervensi` | GURU, PGB, GPM | `murid_id` | keperluan (peraturan), `tindakan[]` + `sebab`, `mesej_ibubapa` (draf) |
| `ringkasan_kelas` | GURU (kelas sendiri), PGB, GPM | `kelas_id`, `segar?` | `statistik`, tafsiran TEACHER AI. Murid dihantar sebagai kod M1..Mn. Cache sehari |
| `ringkasan_ibubapa` | IBUBAPA (anak disahkan) | `murid_id`, `segar?` | Minggu ini vs lepas, pujian, 3 aktiviti, 2 soalan perbualan |
| `mesej_guru` | IBUBAPA (anak disahkan) | `murid_id`, `mesej` | Notis kepada guru kelas. Had 10 sehari |
| `lapor` | Semua | `cadangan_id`, `laporan` | Status output → `Dilaporkan` |
| `jalan_jejak` | PGB, GPM | — | Jalankan TRACK AI untuk sekolah sekarang |
| `analisis_penyelidikan` | PGB, GPM | — | Analisis deskriptif agregat (trend 8 minggu, saringan, kuiz, intervensi, keizinan). Kumpulan < 5 disembunyikan |

**Had:**
- `tetapan.ai_eko.had_pengguna` (lalai 30) dan `had_sekolah` (lalai 1000) sehari. Kiraan sekolah tidak termasuk TRACK AI.
- Jika `ai_eko.aktif = false` → 403.

---

## `penyelidikan`

| Tindakan | Peranan | Parameter | Hasil |
|---|---|---|---|
| `soal_selidik` | MURID | — | Kajian aktif yang murid layak (fasa *Pra dibuka* / *Pasca dibuka*) dan belum dijawab, beserta item instrumen |
| `jawab` | MURID | `kajian_id`, `setuju` (bool), `jawapan{}` | Simpan respons, atau rekod penolakan jika `setuju=false`. Sekali bagi setiap fasa |
| `status` | PGB, GPM | `kajian_id` | Peserta, kelayakan, bilangan respons pra/pasca |
| `keizinan_kertas` | PGB, GPM | `kajian_id`, `murid_id` atau `murid_ids[]`, `ada` (bool) | Rekod / buang borang keizinan bertulis |
| `analisis` | PGB, GPM | `kajian_id` | Min, SP mengikut dimensi; t berpasangan, p, d Cohen; Cronbach α (n ≥ 10); Welch + g Hedges (kuasi-eksperimen); statistik bacaan; `batasan[]` |
| `eksport` | PGB, GPM | `kajian_id`, `tujuan` (wajib), `format` | `kolum[]`, `baris[]` dengan `kod_peserta` rawak `P-XXXXXX`; tiada nama/ID/tarikh. Dilog dalam `log_eksport` |
| `jana_demo` | PGB, GPM | — | Cipta "[DEMO] Kajian rintis…" dengan respons rekaan (sekali) |

**Kelayakan peserta:** tidak ditarik balik **dan** murid tidak menolak **dan** tiada penarikan digital **dan** (keizinan digital "penyelidikan" **atau** borang kertas).

---

## `urus-akaun`

| Tindakan | Peranan | Parameter | Hasil |
|---|---|---|---|
| `cipta_murid` | PGB, GPM, ADMIN, GURU (kelas sendiri) | `kelas_id`, `nama_paparan`, `no_murid`, `pin` (6 digit), `tahun_lahir?`, `minat?`, `tahap_bacaan?` | Akaun Auth + rekod `murid`. Diaudit |
| `tukar_pin` | Seperti di atas | `murid_id`, `pin` | Diaudit |
| `jana_jemputan` | Seperti di atas | `murid_id` | `kod` jemputan sekali guna |
| `daftar_penjaga` | Awam (tanpa log masuk) | `kod`, `nama`, `hubungan`, `emel`, `kata_laluan` | Akaun IBUBAPA + `penjaga_murid` (belum disahkan) |
| `tambah_anak` | IBUBAPA | `kod`, `hubungan` | Pautan anak tambahan (belum disahkan) |
| `jana_demo` | ADMIN | — | Kelas 4 Amanah, guru, 6 murid, ibu bapa, bacaan rekaan |

---

## `ai-agen` (1.x)
Badan permintaan: `{ agen: "PANTAU AI" | "URUS AI" | "STRATEGI AI", tugas: string, data: object }`

Peranan: profil staf. Data yang dihantar mestilah **agregat** (tiada data peribadi murid). Hasil: `{ teks, model, agen, token, terpotong }`. LLM gagal → 502.

## `hantar-notifikasi`
Badan permintaan: `{ saluran: "emel" | "whatsapp", penerima_id, subjek?, mesej, kunci_unik?, ujian? }`

- Penerima mesti pengguna aktif sekolah yang sama dan telah memberi persetujuan saluran.
- Had 20 mesej sehari bagi setiap penerima.
- Pendua dihalang melalui `kunci_unik`.

## `pantau-harian`
- Panggilan pg_cron dengan pengepala `x-kunci-cron: <CRON_SECRET>`: semua sekolah.
- PGB/ADMIN yang log masuk: sekolah sendiri sahaja.
- Hasil: ringkasan imbasan PANTAU AI dan TRACK AI.

## `webhook-twilio`
Menerima POST borang daripada Twilio (tandatangan `X-Twilio-Signature` disahkan). Balasan GPM `1` / `2` / `3` dipetakan kepada SELESAI / DALAM PROSES / PERLU BANTUAN untuk peringatan tugasan terakhir. Balasan dalam TwiML.

---

## Akses REST terus (PostgREST)
Pelayar membaca/menulis jadual 2.0 terus melalui `supabase-js` (contoh: `rekod_bacaan`, `matlamat_bacaan`, `keizinan`, `notis`). Semua tertakluk kepada RLS ([seni-bina-teknikal.md §3.4](seni-bina-teknikal.md#34-matriks-kebenaran-dikuatkuasakan-rls)). Operasi yang memerlukan logik pelayan, seperti cipta akaun, AI, skor kuiz dan eksport, **hanya** melalui Edge Functions.
