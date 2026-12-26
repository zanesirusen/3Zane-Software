# Update Notes

## Yang baru di 3Zane — 3 November 2026

### Download asset

Sekarang kamu bisa memasukkan sampai **1.000 ID sekaligus**. Tinggal mulai satu kali; aplikasi akan mengurus request kecil di belakang layar dan lanjut otomatis sampai antrean selesai.

- Sebelum download, kamu bisa cek metadata, jumlah ID duplikat, lalu pilih asset yang mau diproses.
- Proses download dibagi ke request maksimal 50 ID. Kalau satu request mencapai batas data 128 MiB, asset sisanya dilanjutkan otomatis di request berikutnya.
- Setiap file dibatasi maksimal 64 MiB. Ukuran file baru diketahui saat proses download berjalan.
- File disimpan satu per satu, jadi nggak perlu menunggu semua asset selesai dulu.
- Kalau ada asset gagal atau proses terputus, ID-nya bisa dimuat lagi dari Log History untuk dicoba ulang. File yang sudah tersimpan tetap aman.

### Download lalu publish

Di aplikasi desktop, asset yang selesai diunduh bisa langsung dipublikasikan sebagai **asset baru** lewat Roblox Open Cloud.

- Simpan Open Cloud API key di Accounts, lalu pilih akun user atau group tujuan.
- Kalau Roblox menolak file atau formatnya belum didukung, aplikasi akan memberi tahu. File hasil download tetap tersimpan.
- Asset yang berhasil dipublikasikan muncul di Published Assets dan bisa dicari, diatur, atau diekspor.
- Cookie Roblox dan Open Cloud API key disimpan terenkripsi di komputer. API key tidak dikirim ke server 3Zane.

### Website dan desktop

Halaman utama website sekarang berisi penjelasan fitur dan tombol untuk langsung mengunduh installer Windows. Dashboard downloader tetap tersedia terpisah di `/app.html`, dan aplikasi desktop langsung membukanya.

### Keamanan dan update aplikasi

- Sesi dashboard berlaku **30 hari**. Kalau habis, masukkan lagi Dashboard Access Key untuk lanjut.
- Akses Electron ke kredensial dibatasi. Cookie download hanya bisa diambil setelah form download dikirim, dengan izin sekali pakai yang cepat kedaluwarsa.
- Rilis desktop sekarang menjalankan test lebih dulu. Kalau test gagal, proses rilis berhenti.
- Aplikasi installer mengecek update saat dibuka, saat kembali aktif, dan setiap dua menit. Versi portable perlu diperbarui manual.
- Download multi-asset sekarang memakai stream file individual; dukungan ZIP lama dan dependency `archiver` sudah dihapus.

### Pengecekan

Pada pengecekan kode terakhir, **126 test lulus**.
