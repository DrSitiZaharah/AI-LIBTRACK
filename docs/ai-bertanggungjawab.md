# AI-LIBTRACK 2.0 — Panduan Penggunaan AI Bertanggungjawab

> Versi 2.0 · 31 Disember 2026. Untuk PGB, GPM, guru, penyelidik dan pembangun.

## 1. Prinsip asas
1. **Manusia membuat keputusan.** AI mencadang; guru, PGB atau ibu bapa memutuskan. Tiada tindakan ke atas murid atau staf berlaku tanpa kelulusan manusia.
2. **Jujur tentang apa itu "AI".** Setiap komponen dilabel mengikut jenis sebenar. Hanya komponen yang benar-benar *mengesan → menaakul → bertindak → memaklumkan* dipanggil **agen**.
3. **Data minimum.** AI menerima data yang perlu sahaja. Nama murid tidak dihantar kepada model bahasa untuk analitik kelas (kod M1, M2…). **Tiada No. MyKad** disimpan.
4. **Keizinan dihormati.** Jika ibu bapa menarik balik keizinan *AI*, ciri AI disekat untuk anak itu dan murid itu dikecualikan daripada analitik LLM.
5. **Tiada stigma, hukuman atau persaingan.** Tiada papan kedudukan. Lencana diberi atas usaha. Elakkan label seperti "lemah"; gunakan "perlu sokongan".
6. **Telus dan boleh dilaporkan.** Semua output AI dilog dan boleh dilaporkan oleh pengguna.

## 2. Klasifikasi jujur 10 komponen

| Komponen | Jenis sebenar | Kawalan manusia |
|---|---|---|
| PANTAU AI | **Agen** (peraturan + tindakan + LLM) | PGB meluluskan teguran / intervensi |
| URUS AI | Penjana dokumen (LLM) | GPM menyemak draf |
| STRATEGI AI | Analitik + LLM | PGB membuat keputusan |
| RECOMMEND AI | Penapis peraturan + LLM | Murid bebas memilih; guru menghantar cadangan |
| MOTIVATE AI | Penjana maklum balas (LLM) | Murid memilih sama ada menerima matlamat |
| QUIZ AI | Penjana kuiz (LLM); skor dikira kod | Guru menyemak kuiz |
| TRACK AI | **Peraturan sahaja (tiada LLM, bukan agen)** | Guru menilai amaran |
| TEACHER AI | Peraturan telus + LLM | Guru meluluskan setiap intervensi & notis |
| PARENT AI | Data sebenar + LLM | Templat jika AI gagal |
| RESEARCH AI | Agregat + LLM deskriptif; statistik dikira kod | Penyelidik mentafsir |

## 3. Apa yang AI boleh dan tidak boleh lakukan

| ✅ Boleh | ❌ Tidak boleh |
|---|---|
| Mencadang buku, matlamat, aktiviti dan soalan kuiz | Mendiagnosis masalah pembelajaran atau disleksia |
| Meringkaskan corak bacaan kelas | Melabel atau menyenaraihitamkan murid |
| Mendraf notis dan laporan untuk disemak | Menghantar mesej kepada ibu bapa tanpa guru |
| Memberi tafsiran deskriptif data agregat | Mendakwa program *menyebabkan* peningkatan |

## 4. Tanggungjawab mengikut peranan

**Guru**
- Baca output AI dengan kritis. Sahkan dengan pengetahuan anda tentang murid.
- Semak kuiz QUIZ AI, terutamanya soalan yang dilaporkan murid.
- Gunakan *Semakan Output AI* sekurang-kurangnya seminggu sekali; utamakan output *Dilaporkan*.
- Sunting draf notis sebelum dihantar. Pastikan nada menyokong, bukan menghukum.

**PGB / GPM**
- Tetapkan had AI yang munasabah (Papan Pemuka Ekosistem) dan pantau kos.
- Pantau kadar *jatuh balik kepada peraturan* dan output dilaporkan.
- Matikan AI ekosistem jika terdapat kandungan tidak sesuai berulang, dan laporkan kepada pembangun.

**Ibu bapa**
- Ringkasan PARENT AI ialah panduan, bukan penilaian rasmi. Bincang dengan guru jika ragu.
- Anda berhak menarik balik keizinan pada bila-bila masa (menu *Keizinan*).

**Murid**
- Anda bebas memilih buku sendiri. Tekan **Laporkan** jika AI memberi jawapan pelik atau tidak sesuai.

## 5. Kawalan teknikal sedia ada
- Kunci LLM di pelayan sahaja. Pelayar tidak pernah melihatnya.
- Prompt sistem mewajibkan Bahasa Melayu standard dan kandungan sesuai umur, serta melarang reka fakta.
- Penapis kandungan untuk kanak-kanak (senarai perkataan, asas).
- Had sehari bagi setiap pengguna dan sekolah; suis hidup/mati AI ekosistem.
- Cache harian mengurangkan kos dan memastikan output konsisten.
- Kunci jawapan kuiz disimpan berasingan; murid tidak boleh membacanya.
- Log `cadangan_ai`: komponen, model, ringkasan input, output, status semakan, laporan pengguna.

## 6. Etika penyelidikan
1. **Kelulusan dahulu.** Kajian melibatkan murid sebenar memerlukan kelulusan sekolah, PPD/JPN dan EPRD KPM.
2. **Keizinan berlapis.**
   - Ibu bapa: digital atau borang bertulis.
   - Murid: persetujuan sendiri; murid boleh menolak tanpa sebarang akibat.
   - Penarikan balik digital mengatasi borang kertas.
3. **Tanpa nama.**
   - Eksport menggunakan kod rawak, tanpa nama, ID atau tarikh.
   - Tujuan eksport wajib dan dilog.
   - Kumpulan kurang daripada 5 murid tidak dipaparkan.
4. **Laporan jujur.**
   - Asingkan **data sebenar**, **data demo/rekaan**, **sasaran** dan **cadangan AI**.
   - Reka bentuk satu kumpulan pra–pasca **tidak** boleh membuktikan sebab-akibat. Gunakan bahasa "dikaitkan dengan" atau "perubahan diperhatikan".
   - Laporkan saiz kesan dan batasan, bukan nilai p sahaja.
5. **Instrumen.** SMM-AL v1.0 **belum divalidasi**. Jalankan kajian rintis (kebolehpercayaan, kesahan konstruk) sebelum dapatan digunakan secara rasmi.
6. **Data demonstrasi** dalam sistem ini direka tanpa "kesan" yang dibuat-buat, dan tidak boleh dilaporkan sebagai dapatan.

## 7. Pelaporan insiden AI
1. Pengguna menekan **Laporkan** pada output. Status menjadi *Dilaporkan*.
2. Guru menyemak dan menetapkan status *Ditolak* atau *Diperbetulkan*.
3. Untuk kandungan berbahaya atau berulang: PGB/GPM mematikan AI ekosistem dan memaklumkan pembangun dengan tarikh, komponen dan ID log (tanpa data peribadi murid).

## 8. Rujukan
- Akta Perlindungan Data Peribadi 2010 (Akta 709).
- UNESCO (2021). *AI and education: Guidance for policy-makers.* https://doi.org/10.54675/PCSP7350
- Ryan, R. M., & Deci, E. L. (2000). *American Psychologist, 55*(1), 68–78. https://doi.org/10.1037/0003-066X.55.1.68
- Bandura, A. (2001). *Annual Review of Psychology, 52*, 1–26. https://doi.org/10.1146/annurev.psych.52.1.1
