# ChillPod Frontend

ChillPod adalah antarmuka untuk layanan smart locker, termasuk locker berpendingin untuk makanan dan minuman. Repository Angular ini menyediakan aplikasi pelanggan, dashboard mitra, dan library bersama.

## Tampilan

### Customer webapp

Halaman awal untuk memulai pemesanan locker.

![Halaman awal customer webapp ChillPod](docs/screenshots/customer-welcome.png)

### Partner dashboard

Halaman awal untuk masuk sebagai mitra atau melihat informasi kemitraan.

![Halaman awal partner dashboard ChillPod](docs/screenshots/partner-welcome.png)

Screenshot diambil dari halaman publik aplikasi yang berjalan secara lokal; halaman dashboard internal membutuhkan akun mitra.

## Aplikasi dan fitur

| Proyek | Kegunaan | Produksi |
| --- | --- | --- |
| `projects/webapp` | Memilih jenis dan durasi locker, membuat dan mengelola booking, serta mengakses profil. Pelanggan dapat masuk atau melanjutkan sebagai tamu. | [Customer webapp](https://thankful-pond-051daf600.6.azurestaticapps.net) |
| `projects/dashboard` | Dashboard mitra untuk melihat lokasi, status locker dan booking, grafik sensor, serta menjalankan aksi yang tersedia. | [Partner dashboard](https://ambitious-tree-0df744e00.6.azurestaticapps.net) |
| `projects/shared` | Komponen, model, utilitas API, dan aset yang digunakan bersama. | — |

Pada dashboard, data dan aksi yang tersedia bergantung pada akun, lokasi, dan respons backend. Pembatalan booking pelanggan tersedia untuk booking berstatus `BOOKED` sebelum waktu mulai.

## Teknologi dan arsitektur

- Angular 21, TypeScript, SCSS, dan RxJS.
- Supabase Auth menangani autentikasi dan sesi; frontend mengirim access token ke ChillPod API sebagai bearer token.
- Data aplikasi dan perintah perangkat melalui [ChillPod API](https://chillpod-api-dadzgsbxgmewc4g9.malaysiawest-01.azurewebsites.net), bukan melalui query database langsung dari frontend.
- GitHub Actions menjalankan build dan tes, kemudian workflow deploy menerbitkan kedua aplikasi ke Azure Static Web Apps.

## Menjalankan secara lokal

Gunakan Node.js 26 seperti pada CI, lalu instal dependensi dari root repository:

```bash
npm ci
```

Jalankan masing-masing aplikasi pada terminal terpisah:

```bash
npx ng serve webapp
```

Buka [http://localhost:4201](http://localhost:4201).

```bash
npx ng serve dashboard
```

Buka [http://localhost:4200](http://localhost:4200). Port dapat diganti dengan opsi `--port` jika sudah digunakan.

Konfigurasi development memakai `/api` dan proxy masing-masing aplikasi untuk meneruskan permintaan ke backend. Konfigurasi Supabase development berada di `projects/webapp/src/environments/environment.development.ts` dan `projects/dashboard/src/environments/environment.development.ts`. Akses fitur yang terhubung memerlukan layanan backend dan Supabase yang dapat dijangkau; dashboard internal memerlukan akun mitra yang sesuai.

Build produksi menggunakan placeholder Supabase di masing-masing `environment.ts`. Workflow deploy menggantinya menggunakan GitHub Actions secrets `SUPABASE_URL` dan `SUPABASE_ANON_KEY`. Jangan memasukkan service-role key atau kredensial rahasia ke kode frontend.

## Build dan tes

Dari root repository:

```bash
npx ng build shared --configuration production
npx ng build webapp --configuration production
npx ng build dashboard --configuration production

npx ng test shared --watch=false
npx ng test webapp --watch=false
npx ng test dashboard --watch=false
```

Hasil build aplikasi berada di `dist/webapp/browser` dan `dist/dashboard/browser`. Perintah yang sama dijalankan oleh workflow Frontend CI.
