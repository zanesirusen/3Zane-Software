# Update Notes

## Rangkuman Update — 3 November 2026

Catatan ini merangkum perubahan dari evaluasi awal project hingga update terbaru.

### Download aset

- Bisa memasukkan hingga **1.000 ID aset unik** dalam satu pekerjaan. Aplikasi memeriksa metadata dan mengunduh aset lewat beberapa request internal secara otomatis; pengguna cukup memulai pekerjaan sekali.
- Pemeriksaan metadata menggunakan request internal hingga 25 ID. Download menggunakan request internal hingga 50 ID.
- Setiap request download dibatasi hingga **128 MiB** data gabungan dan setiap aset dibatasi hingga **64 MiB**. Aset yang tertunda karena batas gabungan request otomatis dilanjutkan lewat request berikutnya. Batas per aset tetap berlaku.
- Proses download menggunakan streaming file individual, bukan ZIP. File yang selesai dapat disimpan tanpa menunggu aset lain dalam request yang sama.
- Kegagalan batas ukuran tidak diulang tanpa guna. Aset yang gagal, terhenti, atau belum selesai dapat ditinjau dari riwayat antrean dan dimuat kembali untuk dicoba.
- Pemrosesan dan stream dapat dibatalkan; hasil yang sudah tersimpan tetap ada.

### Pratinjau dan pengelolaan antrean

- Sebelum download, pratinjau menunjukkan jumlah ID unik, duplikat, status metadata, dan memungkinkan pengguna memfilter serta memilih aset.
- Ukuran file tidak tersedia dari metadata Roblox, sehingga diperiksa saat data sedang diunduh.
- Riwayat antrean menyimpan status non-rahasia secara lokal, menyediakan pencarian, filter status, pagination, dan pemulihan ID gagal atau terhenti.
- Daftar aset dan riwayat menggunakan pagination agar tetap ringan untuk pekerjaan besar.
- Progres dan log menampilkan status aset serta informasi kegagalan dengan lebih jelas.

### Publish melalui Roblox Open Cloud

- Aplikasi desktop dapat memublikasikan hasil download sebagai aset Roblox baru menggunakan Open Cloud API key yang disimpan di Accounts.
- Pengguna dapat memilih tujuan user atau group. Hasil publish, ID asal/hasil, status pemrosesan, dan kegagalan dilaporkan di antrean.
- File yang tidak didukung, tidak memiliki metadata, atau melebihi batas publish Roblox dilewati dengan keterangan; file download tetap tersimpan.
- Aset yang berhasil dipublikasikan dapat dikelola di Published Assets dan diekspor ke format yang tersedia.
- Cookie Roblox dan Open Cloud API key disimpan terenkripsi di perangkat desktop. API key tidak dikirim ke server 3Zane. Publish tidak mentransfer kepemilikan atau mengubah aset Roblox yang sudah ada.

### Website dan aplikasi desktop

- Website root (`/`) kini menjadi landing page produk berisi fitur, penjelasan alur download/publish, dan tombol download installer Windows langsung.
- Dashboard downloader dipisahkan ke `/app.html`; aplikasi desktop membuka dashboard tersebut.
- Landing page menjelaskan penggunaan cookie Roblox untuk download dan Open Cloud API key untuk publish, termasuk bahwa key disimpan di perangkat desktop.
- Tombol download mengarah langsung ke installer Windows terbaru, bukan halaman daftar rilis.
- Dokumentasi updater desktop diperbarui: pemeriksaan saat aplikasi dibuka, saat window aktif kembali, dan setiap dua menit. Auto-update tersedia untuk installer NSIS; build portable perlu diperbarui manual.

### Keamanan dan sesi

- Halaman Electron dibatasi ke dashboard tepercaya. Hak akses preload/kredensial dipersempit; cookie download hanya dapat diambil setelah submit form tepercaya dengan otorisasi sekali pakai yang singkat.
- Permission Electron dibatasi; hanya sanitized clipboard write yang diizinkan untuk tombol salin.
- Kebijakan Content Security Policy dan browser permissions diperketat.
- Sesi dashboard berlaku **30 hari**. Setelah kedaluwarsa, masukkan kembali Dashboard Access Key untuk membuka sesi baru.
- `SPOOFER_API_KEY` tetap dipertahankan sebagai pemeriksaan konfigurasi deployment sesuai keputusan pengguna.

### Rilis, dokumentasi, dan pembersihan

- Workflow rilis desktop menjalankan seluruh test sebelum packaging dan publish. Jika test gagal, rilis dihentikan.
- Dukungan respons ZIP lama dan dependency `archiver` dihapus; klien multi-aset menggunakan stream file individual.
- README diperbarui untuk mencerminkan batas request, proses resume, sesi 30 hari, landing page, publish, dan interval updater.

### Verifikasi

- Test suite terakhir: **126 lulus, 0 gagal**.
- Pemeriksaan sintaks JavaScript, file JSON, dan `git diff --check` juga lulus pada validasi terakhir.
