# AI-LIBTRACK 2.0 — Manual Pengguna

> Versi 2.0 · 31 Disember 2026 · Antara muka dalam Bahasa Melayu
>
> **Data Demonstrasi:** semua nama murid, ibu bapa, guru dan sekolah dalam akaun demo ialah **rekaan**. Jangan masukkan data murid sebenar ke dalam sistem prototaip ini tanpa kelulusan rasmi (lihat [Panduan AI Bertanggungjawab](ai-bertanggungjawab.md)).

Alamat aplikasi: <https://drsitizaharah.github.io/AI-LIBTRACK/>

## Kandungan
1. [Asas: log masuk, tema, papan kekunci](#1-asas)
2. [Pengetua / Guru Besar (PGB)](#2-pengetua--guru-besar-pgb)
3. [Guru Perpustakaan dan Media (GPM)](#3-guru-perpustakaan-dan-media-gpm)
4. [Pentadbir Sistem (ADMIN)](#4-pentadbir-sistem-admin)
5. [Guru Kelas (GURU)](#5-guru-kelas-guru)
6. [Murid](#6-murid)
7. [Ibu Bapa / Penjaga](#7-ibu-bapa--penjaga)
8. [Soalan lazim dan penyelesaian masalah](#8-soalan-lazim)

---

## 1. Asas

### 1.1 Cara log masuk

| Pengguna | Cara log masuk |
|---|---|
| PGB, GPM, ADMIN, Guru Kelas, Ibu Bapa | E-mel dan kata laluan di skrin utama |
| Murid | Pautan **Log Masuk Murid** → kod kelas, nombor murid dan PIN 6 digit (diberi oleh guru) |
| Ibu bapa baharu | Pautan **Daftar Ibu Bapa / Penjaga** → kod jemputan daripada guru (lihat [7.1](#71-mendaftar-kali-pertama)) |

**Akaun demonstrasi** (kata laluan `Demo@123`; murid PIN `123456`):

| Peranan | Log masuk |
|---|---|
| Pengetua / Guru Besar | `pgb@demo.ailibtrack.my` |
| Guru Perpustakaan dan Media | `gpm@demo.ailibtrack.my` |
| Pentadbir Sistem | `admin@demo.ailibtrack.my` |
| Guru Kelas 4 Amanah | `guru@demo.ailibtrack.my` |
| Ibu bapa (Puan Salmah, anak: Aisyah) | `ibubapa@demo.ailibtrack.my` |
| Murid | Kod kelas `4AMANAH`, nombor 1–6 |

### 1.2 Tema dan paparan
- Ikon **palet** di bar atas: pilih tema (termasuk tema gelap).
- Aplikasi menyesuaikan diri dengan telefon, tablet dan komputer.

### 1.3 Kebolehcapaian
- **Tab** untuk bergerak antara butang; **Enter** untuk menekan.
- Tekan **Tab** sekali selepas halaman dibuka untuk memaparkan pautan **"Langkau ke kandungan utama"**.
- Dalam tetingkap dialog: **Escape** menutup dialog; fokus kekal di dalam dialog sehingga ditutup.
- Jadual yang lebar boleh ditatal dengan anak panah papan kekunci selepas difokus.

### 1.4 Label AI
Setiap output AI dilabel dengan nama komponennya (contoh: *RECOMMEND AI*) dan sama ada ia dijana oleh **model bahasa (LLM)** atau **peraturan**. Butang **Laporkan** di bawah output digunakan jika output salah, tidak sesuai atau mengelirukan. Output yang dilaporkan disemak oleh guru.

---

## 2. Pengetua / Guru Besar (PGB)

PGB melihat seluruh sekolah. Data murid dipaparkan secara **agregat** (mengikut kelas) secara lalai.

### 2.1 Modul pengurusan PSS (sedia ada)
Menu sisi dibahagikan kepada 4 bahagian PSS:

| Bahagian | Modul |
|---|---|
| 1. Pengurusan dan Pentadbiran | Perancangan dan Takwim, Pengurusan Tugasan GPM, Deskripsi Tugas, Fail Kuasa, Eviden, Pemantauan KPI, Peringatan Pintar, Bimbingan dan Intervensi, Pusat Kawalan Agentic AI, Penjanaan Laporan, Tetapan Sistem, Rubrik PSS Cemerlang |
| 2. Organisasi Bahan | Koleksi, Inventori, Statistik Bahan, Proses Teknik, Perolehan |
| 3. Program Galakan Membaca | Program Bacaan NILAM, Aktiviti Galakan Membaca |
| 4. Literasi Maklumat | Aktiviti Literasi Maklumat, Kelas Kemahiran Maklumat |

Tugas utama PGB:
- **Mengesahkan tugasan** yang dilaporkan selesai oleh GPM (Pengurusan Tugasan).
- **Meluluskan** teguran, intervensi dan cadangan STRATEGI AI (Pusat Kawalan Agentic AI). AI tidak bertindak ke atas staf tanpa kelulusan PGB.
- **Menjana laporan** PDF/Excel (Penjanaan Laporan). Pustaka PDF/Excel dimuat kali pertama butang eksport ditekan; ia memerlukan sambungan internet.

### 2.2 Ekosistem Bacaan
Kumpulan menu **Ekosistem Bacaan**:

**a) Papan Pemuka Ekosistem**
- Ringkasan sekolah: murid aktif, sesi bacaan, minit, matlamat tercapai.
- Jadual mengikut kelas.
- **Amaran TRACK AI** (contoh: kelas yang senyap, trend menurun).
- Jadual **10 komponen AI**, setiap satu dengan jenis sebenar dan penggunaan 30 hari.
- **Pemantauan AI:** penggunaan hari ini berbanding had, model yang digunakan, kekerapan jatuh balik kepada peraturan, dan bilangan output dilaporkan.
- **Kawalan AI:** hidupkan/matikan AI ekosistem; tetapkan had permintaan sehari bagi setiap pengguna dan bagi sekolah. Tekan **Simpan Tetapan AI**. Tetapan dikuatkuasakan di pelayan.
- **Jalankan TRACK AI:** menjalankan semakan trend secara manual. Ia juga berjalan automatik setiap pagi.
- **Jana Analisis RESEARCH AI:** analisis deskriptif agregat seluruh sekolah. Kumpulan kurang daripada 5 murid disembunyikan.

**b) Kelas dan Murid**
- **Tambah Kelas**, **Tetapkan Guru**, **Tambah Murid**, **Tukar PIN** dan **Kod Ibu Bapa** (kod jemputan).

**c) Modul Penyelidikan** (lihat [2.3](#23-modul-penyelidikan))

### 2.3 Modul Penyelidikan
Digunakan untuk kajian pra/pasca motivasi membaca dengan instrumen **SMM-AL v1.0** (12 item, 4 dimensi). Instrumen ini **belum divalidasi**; kajian rintis diperlukan sebelum dapatan dilaporkan secara rasmi.

1. **Kajian Baharu:** isi tajuk, reka bentuk (satu kumpulan pra–pasca, atau kuasi-eksperimen dengan kumpulan kawalan), kelas terlibat, tarikh. Simpan → status **Draf**.
2. **Keizinan bertulis:** jika ibu bapa menandatangani borang kertas, tandakan murid berkenaan dalam butiran kajian. Murid layak hanya jika ibu bapa izin (digital **atau** kertas) **dan** murid sendiri bersetuju. Penarikan balik digital oleh ibu bapa mengatasi borang kertas.
3. **Tukar status** mengikut urutan: Draf → **Pra dibuka** (murid menjawab) → **Intervensi** → **Pasca dibuka** → **Selesai**. Setiap pertukaran meminta pengesahan.
4. **Jalankan Analisis:** min, sisihan piawai, ujian-t berpasangan, d Cohen, Cronbach α (n ≥ 10). Untuk kuasi-eksperimen: ujian Welch dan g Hedges. Batasan reka bentuk dipaparkan bersama keputusan. **Jangan** mendakwa sistem *menyebabkan* perubahan.
5. **Eksport CSV** atau **Eksport Excel**: nyatakan **tujuan** (wajib). Fail mengandungi kod peserta rawak sahaja, tanpa nama, ID atau tarikh, dan helaian kamus data. Setiap eksport direkod dalam log.

**Jana Kajian Demo** mencipta kajian berlabel **[DEMO]** dengan respons rekaan untuk latihan.

---

## 3. Guru Perpustakaan dan Media (GPM)

GPM mempunyai akses sama seperti PGB ke modul PSS dan Ekosistem Bacaan, kecuali kelulusan yang dikhaskan untuk PGB.

Tugas utama:
- **Tugasan:** kemas kini status, muat naik eviden, laporkan selesai. Jika WhatsApp diaktifkan, GPM boleh membalas peringatan dengan **1** (Selesai), **2** (Dalam proses) atau **3** (Perlu bantuan).
- **Rekod PSS:** koleksi, inventori, NILAM, aktiviti galakan dan literasi.
- **URUS AI:** menjana draf laporan aktiviti. **Semak dan sunting** sebelum digunakan.
- **Profil:** kemas kini e-mel notifikasi dan nombor WhatsApp. E-mel log masuk tidak boleh diubah sendiri; hubungi Pentadbir.
- **Ekosistem Bacaan dan Modul Penyelidikan:** seperti PGB ([2.2](#22-ekosistem-bacaan), [2.3](#23-modul-penyelidikan)).

---

## 4. Pentadbir Sistem (ADMIN)

- **Tetapan Sistem:** maklumat sekolah, pengguna staf, peranan, mod demo/produksi.
- **Pengguna:** tambah atau nyahaktifkan akaun staf; tukar e-mel log masuk staf (hanya ADMIN).
- **Kelas dan Murid:** mengurus akaun murid dan pengesahan ibu bapa.
- ADMIN **tidak** boleh melihat rekod bacaan murid atau Modul Penyelidikan. Ini disengajakan untuk meminimumkan akses kepada data murid.

---

## 5. Guru Kelas (GURU)

Guru hanya melihat murid dalam **kelas yang ditugaskan**.

### 5.1 Kelas Saya
- Jadual murid: sesi bacaan, minit, hari sejak bacaan terakhir, matlamat dan **kefahaman kuiz** (purata skor).
- **Amaran TRACK AI** untuk kelas anda (contoh: murid tidak membaca 7 hari, trend menurun, kefahaman rendah, peningkatan ketara).
- **Analitik Kelas TEACHER AI:** ringkasan corak kelas dan cadangan tindakan. Murid dihantar kepada AI sebagai kod (M1, M2…), bukan nama. Murid yang ibu bapanya tidak memberi keizinan AI dikecualikan. Tekan **Jana semula** untuk data terkini (hasil disimpan sehari).

### 5.2 Laluan Intervensi (10 langkah)
Dari *Kelas Saya*, tekan **Buka laluan intervensi** bagi murid, kemudian ikuti langkah:

| # | Langkah | Apa yang dilakukan |
|---|---|---|
| 1 | Saringan awal | Isi skala 1–5: minat, kekerapan, keyakinan membaca |
| 2 | Kenal pasti keperluan | Sistem memaparkan keperluan berdasarkan data (peraturan telus) |
| 3 | Cadangkan bahan | **Jana cadangan buku** (RECOMMEND AI) → **Hantar cadangan kepada murid** |
| 4 | Tetapkan matlamat | Matlamat peribadi yang boleh dicapai |
| 5 | Pantau kemajuan | Kekerapan, tempoh, bacaan terkini |
| 6 | Penilaian kefahaman | Keputusan kuiz |
| 7 | Cadangkan sokongan | **Analisis keperluan** (TEACHER AI) mencadangkan 2–3 tindakan → **Luluskan & rekod** |
| 8 | Maklumkan ibu bapa | **Tulis notis kepada ibu bapa** → semak draf → **Hantar Notis** |
| 9 | Saringan semula | **Rekod saringan semula**; perbandingan deskriptif dengan saringan awal |
| 10 | Laraskan cadangan | **Jana semula cadangan (data terkini)** |

Elakkan label yang menstigma (contoh: "lemah"). Gunakan bahasa sokongan.

### 5.3 Mesej Ibu Bapa
Perbualan dua hala dengan ibu bapa yang disahkan. Tekan **Balas** untuk menjawab.

### 5.4 Semakan Output AI
Log 100 output AI terkini untuk murid anda. Tukar status setiap output kepada **Diterima**, **Ditolak**, **Dilaporkan** atau **Diperbetulkan**. Utamakan output berstatus *Dilaporkan*. Untuk kuiz, buka kuiz murid dan tulis **semakan guru** (dipaparkan kepada murid) → **Simpan Semakan**.

### 5.5 Urus Murid
**Tambah Murid** (nama paparan, tahun lahir, minat, tahap bacaan; **tiada No. MyKad**), **Tukar PIN**, dan **Kod Ibu Bapa** untuk menjana kod jemputan. Beri kod kepada ibu bapa secara peribadi.

### 5.6 Pengesahan Ibu Bapa
Ibu bapa yang mendaftar dengan kod jemputan akan muncul di sini. Sahkan identiti mereka (contoh: semasa hari bertemu guru) sebelum menekan **Sahkan**. Hanya selepas disahkan, ibu bapa boleh melihat data anak.

---

## 6. Murid

### 6.1 Laman Saya
- Mesej galakan dan **MOTIVATE AI** (cadangan matlamat dan cabaran mingguan).
- **Lencana usaha:** Langkah Pertama, Konsisten 3 Hari, 5 Buku Selesai, 100 Minit, Penjelajah Genre. Lencana bukan pertandingan; tiada papan kedudukan.
- Notis daripada guru.
- **Soal selidik kajian** (jika anda layak): **Jawab soal selidik**. Anda boleh memilih **Saya tidak mahu menjawab**.

### 6.2 Rekod Bacaan
Tekan **Rekod Bacaan Baharu**: pilih buku (atau tulis tajuk sendiri), tarikh, minit, halaman, rasa (emoji) dan refleksi ringkas.

### 6.3 Matlamat Saya
**Matlamat Baharu** (contoh: 60 minit dalam 7 hari), atau **Cadangkan matlamat** untuk cadangan MOTIVATE AI → **Jadikan matlamat saya**. Kemajuan dikira daripada bacaan dalam tempoh matlamat. TRACK AI menandakan matlamat **Tercapai** atau **Tamat** setiap pagi.

### 6.4 Pilih Buku
Katalog buku mengikut umur dan tahap. Tekan **Cadangkan buku untuk saya** (RECOMMEND AI) untuk 3 cadangan beserta sebab, kemudian **Saya baca buku ini**. Anda bebas memilih buku lain.

### 6.5 Kuiz Kefahaman
**Kuiz Baharu** → pilih buku yang telah dibaca (atau tulis ringkasan sendiri) → 3 soalan → **Hantar Jawapan**. Setiap kuiz dijawab sekali; penjelasan dipaparkan selepas menjawab. Semakan guru dipaparkan apabila ada.

---

## 7. Ibu Bapa / Penjaga

### 7.1 Mendaftar kali pertama
1. Dapatkan **kod jemputan** daripada guru kelas anak.
2. Di skrin log masuk, tekan **Daftar Ibu Bapa / Penjaga**.
3. Isi kod jemputan, nama, hubungan, e-mel dan kata laluan.
4. Tunggu guru **mengesahkan** anda. Sebelum disahkan, data anak tidak dipaparkan.

### 7.2 Anak Saya
- Ringkasan bacaan anak dan matlamat.
- **Ringkasan Mingguan (PARENT AI):** minggu ini berbanding minggu lepas, pujian, 3 aktiviti di rumah, 2 soalan perbualan. Jika AI tidak tersedia, templat asas dipaparkan.
- **Hantar mesej kepada guru:** maksimum 10 mesej sehari.

### 7.3 Keizinan
Anda boleh memberi atau **menarik balik** keizinan pada bila-bila masa:

| Keizinan | Maksud |
|---|---|
| Data bacaan | Merekod dan memaparkan data bacaan anak kepada guru dan ibu bapa |
| AI | Komponen AI untuk cadangan buku, kuiz dan maklum balas. Jika ditarik balik, ciri AI disekat untuk anak anda |
| Notifikasi | Peringatan dan cadangan sokongan bacaan |
| Penyelidikan | Data **tanpa nama** untuk penyelidikan keberkesanan program |

### 7.4 Tambah Anak
Masukkan kod jemputan kedua daripada guru untuk memautkan anak lain.

---

## 8. Soalan lazim

| Masalah | Penyelesaian |
|---|---|
| "Perkhidmatan AI sedang sibuk" | Model AI luaran sedang padat. Cuba lagi selepas 1–2 minit. Ciri bukan AI tetap berfungsi |
| "Had penggunaan AI harian dicapai" | Had ditetapkan oleh PGB/GPM. Cuba esok atau minta had dinaikkan |
| Murid lupa PIN | Guru kelas: **Urus Murid** → **Tukar PIN** |
| Ibu bapa tidak nampak data anak | Pastikan guru telah **mengesahkan** akaun, dan keizinan *Data bacaan* aktif |
| Butang PDF/Excel tidak berfungsi | Perlukan internet untuk muat pustaka kali pertama. Semak sambungan dan cuba lagi |
| Paparan lama selepas kemas kini | Muat semula halaman (Ctrl+F5 / tarik ke bawah di telefon) |
| Soal selidik tidak muncul untuk murid | Kajian mesti berstatus *Pra dibuka* atau *Pasca dibuka*, dan murid mesti layak (keizinan + persetujuan) |
