# KomikinAja — Baca Komik Online

Platform baca komik online (manga / manhwa / manhua) berbahasa Indonesia. Dirancang sebagai prototipe usability dengan fitur akun & peran, katalog komik, mode baca, favorit & riwayat, komunitas, studio kreator, dan dompet koin (demo).

## Tech Stack

- [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Vite 8](https://vite.dev/)
- [Tailwind CSS 4](https://tailwindcss.com/)
- [React Router 7](https://reactrouter.com/)
- [Supabase](https://supabase.com/) (Auth, Database, Storage, Realtime)
- [Kitsu API](https://kitsu.docs.apiary.io/) untuk katalog komik publik
- [Vercel Analytics](https://vercel.com/docs/analytics)
- PWA (manifest + service worker)
- Vitest + Testing Library (unit test)

## Struktur Direktori

```
src/
  pages/        # Halaman & rute aplikasi
  components/   # Komponen UI yang digunakan berulang
  context/      # React Context (auth, bahasa, tema)
  services/     # API Kitsu, Supabase, wallet, komentar, komunitas, dll.
  types/        # Type definitions TypeScript
  vite-env.d.ts
supabase/migrations/  # Skema database Supabase (0001–0009)
public/         # Aset statis, manifest, service worker
```

## Setup dan Instalasi

### 1. Clone dan install dependency

```bash
npm install
```

### 2. Konfigurasi Supabase

Salin `.env.example` menjadi `.env` dan isi dengan kredensial Supabase:

```bash
cp .env.example .env
```

Buka `.env`, lalu isi:

```
VITE_SUPABASE_URL=https://xxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=public-anon-key-anda
```

Kredensial diambil dari **Supabase Dashboard → Project Settings → API**.

> ⚠️ Jangan pernah commit file `.env`. File ini sudah diabaikan di `.gitignore`.
> Aplikasi tetap bisa dijalankan tanpa Supabase (mode demo offline), tetapi fitur akun, wallet, dan studio kreator akan terbatas.

### 3. Jalankan database migration (opsional untuk fitur lengkap)

Jika ingin menggunakan fitur akun, wallet, studio kreator, komentar, dan komunitas, jalankan migration ke project Supabase:

```bash
# Opsi A: via Supabase CLI
supabase db push

# Opsi B: jalankan SQL secara manual
cat supabase/migrations/0001_init.sql | ... # (atau semua file migrasi)
```

File migrasi tersedia di `supabase/migrations/`.

### 4. Jalankan development server

```bash
npm run dev
```

Buka `http://localhost:5173`.

### 5. Scripts yang tersedia

| Perintah | Keterangan |
|----------|------------|
| `npm run dev` | Menjalankan dev server dengan HMR |
| `npm run build` | Type-check + build produksi |
| `npm run preview` | Preview build produksi secara lokal |
| `npm run lint` | Menjalankan ESLint |
| `npm run test` | Menjalankan Vitest (35 test) |

## Fitur Utama

- **Katalog komik** — browse, cari, filter genre/status, urutkan dari Kitsu API
- **Detail komik** — sinopsis, genre, penulis, favorit, komentar
- **Mode baca** — reader halaman untuk komik kreator, pengaturan zoom/tema, progres baca
- **Autentikasi** — login/register (email & Google), peran pembaca/kreator, akun banned
- **Favorit & Riwayat** — simpan komik favorit dan lanjutkan dari terakhir dibaca
- **Komunitas** — daftar & detail komunitas, diskusi
- **Studio Kreator** — unggah komik & chapter (gambar/PDF), atur chapter premium/gratis
- **Dompet Koin (Demo)** — top-up simulasi, unlock chapter premium, beri tip kepada kreator
- **Panel Admin** — moderasi pengguna & konten
- **PWA** — installable, offline-ready untuk navigasi SPA & aset statis

## Batasan Demo

- Katalog komik publik (non-kreator) diambil dari **Kitsu API** yang hanya menyediakan metadata, bukan halaman baca penuh. Mode baca penuh berlaku untuk komik yang diunggah kreator melalui Studio.
- Dompet koin dan transaksi bersifat **demo** (simulasi). Data disimpan di Supabase bila tersedia, atau `localStorage` sebagai fallback offline.
- Peran pengguna (`reader` / `author`) ditentukan saat registrasi/pilihan peran.

## Kontribusi

1. Buat branch fitur: `git checkout -b fitur/nama-fitur`
2. Commit perubahan: `git commit -m "feat: deskripsi singkat"`
3. Buka Pull Request

## Lisensi

Proyek ini dibuat untuk keperluan Tugas Besar Interaksi Komputer Manusia.