# 🛡️ EduGuard CBT & Smart Evaluator

Platform Asesmen & Ujian Sekolah Berbasis Komputer (CBT) Tingkat Menengah (SMP/SMA) yang mengombinasikan antarmuka ramah anak (*calm & modern UX*), sistem keamanan *lockdown* anti-curang, modul evaluasi psikometrik butir soal otomatis, serta **Rapor Pintar** yang memotivasi siswa.

---

## 🌟 Fitur Utama

### 1. Keamanan & Kejujuran (Smart Anti-Cheat & Lockdown)
- **Blokir Interaksi Terlarang**: Mencegah klik kanan (`contextmenu`), salin-tempel (`copy`, `cut`, `paste`), dan *developer tools* / shortcut print (`F12`, `Cmd+Option+I`, `Cmd+P`).
- **Deteksi Perpindahan Tab / Jendela**: Memantau `visibilitychange` dan `blur` event, mencatat histori pelanggaran, dan menampilkan peringatan bertingkat dengan batas maksimal toleransi sebelum submit otomatis.
- **Enforcement Layar Penuh (Fullscreen)**: Mewajibkan mode layar penuh dengan modal *recovery* interaktif jika siswa keluar layar penuh.
- **Deterministic Seeded Shuffling**: Mengacak urutan butir soal dan opsi (A-B-C-D) per siswa menggunakan seed `student_id + exam_id`. Layar setiap siswa berbeda untuk mencegah mencontek tetangga, namun penilaian server tetap 100% konsisten.

### 2. Pengalaman Murid (UX Ramah Anak & Fokus)
- **Desain Minimalis & Tenang**: Palet pastel yang menenangkan dan tipografi berkontras nyaman untuk mengurangi kecemasan ujian.
- **Palet Nomor Soal Interaktif**: Grid nomor dengan status instan: *Dijawab (Hijau)*, *Ragu-ragu (Kuning/Oranye)*, dan *Belum Dijawab (Abu-abu)*.
- **Simpan Otomatis (Auto-Save)**: Setiap klik opsi jawaban langsung tersimpan seketika di *local storage* dan server.
- **Dukungan Formula Matematika & Simbol Sains**: Rendering KaTeX berkecepatan tinggi untuk rumus pecahan, akar, eksponen, aljabar, dan blok kode pemrograman.

### 3. Panel Guru & Penilaian Berbobot Adil
- **Impor Soal Massal**: Dukungan unggah CSV, JSON, atau salin-tempel format tabel spreadsheet.
- **Editor Soal Visual**: *Live preview* rumus KaTeX, gambar pendukung, topik kompetensi, tingkat kesukaran, dan bobot nilai per butir soal.
- **Rekalkulasi Dinamis Otomatis**: Jika guru memperbaiki kunci jawaban atau bobot soal setelah siswa selesai, satu klik tombol *Hitung Ulang* akan memperbarui seluruh nilai siswa secara instan.
- **Kendali Distribusi**: Tombol toggle untuk menahan/merilis Rapor Pintar serta membuka/mengunci pembahasan soal antar sesi kelas.

### 4. Modul Analisis Evaluasi Butir Soal (Item Analysis)
- **Tingkat Kesukaran (Difficulty Index - $P$)**:
  $$P = \frac{\text{Jumlah Siswa Menjawab Benar}}{\text{Total Siswa}}$$
  Kategori: 🟢 **Mudah** ($P \ge 0.70$), 🟡 **Sedang** ($0.30 \le P < 0.70$), 🔴 **Sulit** ($P < 0.30$).
- **Daya Pembeda (Discrimination Index - $D$)**:
  Membandingkan 27% kelompok siswa nilai atas ($U$) vs 27% kelompok siswa nilai bawah ($L$):
  $$D = \frac{U_{\text{benar}} - L_{\text{benar}}}{N_{\text{kelompok}}}$$
  Kategori: **Sangat Baik** ($D \ge 0.40$), **Baik** ($0.30 \le D < 0.40$), **Cukup** ($0.20 \le D < 0.30$), atau **Jelek / Revisi** ($D < 0.20$ / negatif).
- **Efektivitas Pengecoh (Distractor Analysis)**:
  Distribusi persentase tiap opsi dengan peringatan otomatis jika:
  - Ada opsi dengan 0% pemilih (*terlalu jelas salah / tidak berfungsi*).
  - Pengecoh dipilih lebih banyak oleh kelompok atas (*berpotensi ambigu*).

### 5. Rapor Pintar Murid (Smart Report & Growth Tracker)
- **Pemecahan Nilai per Topik (Topic Breakdown)**: Visualisasi capaian kompetensi dasar lengkap dengan badge warna (🟢 *Sudah Menguasai* $\ge 75\%$ / 🟡 *Perlu Latihan Lagi* $< 75\%$).
- **Grafik Perkembangan (Progress Tracker)**: Grafik garis tren nilai membandingkan asesmen saat ini dengan riwayat kuis sebelumnya.
- **Ulasan Personal & Pesan Motivasi Pedagogis**: Kalimat apresiasi yang membangun berdasarkan kelebihan dan area perbaikan siswa.
- **Tinjau Pembahasan Terkontrol**: Analisis nomor yang salah beserta langkah penyelesaian langkah-demi-langkah (diatur oleh izin guru).

### 6. Integrasi Google Sheets API (3-Sheet Structure)
Menyediakan integrasi terstruktur ke dalam 3 lembar kerja:
1. `Daftar Soal`: Data butir soal, formula, opsi, bobot, dan kunci.
2. `Hasil Ujian`: Timestamp, Nama Siswa, NISN, Skor Akhir, Durasi, Pelanggaran, dan Capaian Topik.
3. `Analisis Butir Soal`: Rekap real-time indeks $P$, $D$, dan catatan efektivitas pengecoh.

---

## 🚀 Cara Menjalankan Proyek

```bash
# 1. Masuk ke direktori
cd /Users/rifqiazis/.gemini/antigravity/scratch/eduguard-cbt

# 2. Jalankan development server
npm run dev

# 3. Buka di browser
# http://localhost:3000
```

---

## 📑 Skrip Google Apps Script Siap Pakai (Opsional)

Untuk menghubungkan spreadsheet secara langsung via webhook URL:
1. Buka Google Sheets baru.
2. Klik menu **Extensions** > **Apps Script**.
3. Tempel kode berikut dan klik **Deploy** > **New Deployment** (Web app, Anyone):

```javascript
function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // Tab 1: Daftar Soal
  var sheetSoal = ss.getSheetByName("Daftar Soal") || ss.insertSheet("Daftar Soal");
  sheetSoal.clear();
  sheetSoal.getRange(1, 1, data.sheets.daftarSoal.length, data.sheets.daftarSoal[0].length).setValues(data.sheets.daftarSoal);

  // Tab 2: Hasil Ujian
  var sheetHasil = ss.getSheetByName("Hasil Ujian") || ss.insertSheet("Hasil Ujian");
  sheetHasil.clear();
  sheetHasil.getRange(1, 1, data.sheets.hasilUjian.length, data.sheets.hasilUjian[0].length).setValues(data.sheets.hasilUjian);

  // Tab 3: Analisis Butir Soal
  var sheetAnalisis = ss.getSheetByName("Analisis Butir Soal") || ss.insertSheet("Analisis Butir Soal");
  sheetAnalisis.clear();
  sheetAnalisis.getRange(1, 1, data.sheets.analisisButirSoal.length, data.sheets.analisisButirSoal[0].length).setValues(data.sheets.analisisButirSoal);

  return ContentService.createTextOutput(JSON.stringify({
    success: true,
    message: "Data CBT dan Analisis Butir Soal berhasil diperbarui secara real-time!",
    rowsSynced: data.sheets.hasilUjian.length + data.sheets.analisisButirSoal.length
  })).setMimeType(ContentService.MimeType.JSON);
}
```
Salin Web App URL yang dihasilkan dan tempelkan ke modal *Sinkron Google Sheets* di dashboard pengajar.
