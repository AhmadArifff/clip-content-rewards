# 10 - System Architecture (Nuxt 3 + Express TS + Local Worker)

Dokumen fondasi arsitektur sistem `clip-content-rewards` untuk pengembangan lokal berkinerja tinggi.

## 1. Topologi Monorepo (`npm Workspaces`)

```text
clip-content-rewards/
├── package.json             # Root npm Workspaces (`apps/*`, `packages/*`) - 1 perintah `npm run dev`
├── DESIGN.md                # Arah visual resmi 3 Tema Switchable (editing-room, daylight-editorial, creator-tactile)
├── packages/
│   └── shared/              # @clip/shared: 6 Kontrak Zod, TypeScript Types, Theme IDs & API Contracts BERSAMA
├── apps/
│   ├── web/                 # Nuxt 3 / Vue 3 SPA Studio (TypeScript, Pinia, Vue Query, Tailwind, 3-Theme Engine)
│   │   ├── assets/css/      # Token CSS & slicing 3 tema (themes.css)
│   │   ├── components/      # Shell & komponen reusable lintas tema (ThemeSwitcher, DoctorCard, Modals)
│   │   ├── composables/     # useApi, useThemeCopy, SSE progress, chunked uploader
│   │   ├── pages/           # /login, /setup, /campaigns, /campaigns/[id]/studio, /clips/[id], /settings/*
│   │   └── stores/          # Pinia stores (auth, theme, studio)
│   └── api/                 # Express.js + TypeScript Backend, Prisma ORM & Local FFmpeg Worker
│       ├── prisma/          # schema.prisma (11 model SQLite WAL, Postgres-portable) & seed.ts
│       ├── assets/fonts/    # Bundled local fonts untuk FFmpeg ASS subtitle Windows
│       └── src/
│           ├── config/      # Env loader (Zod), storage path guard, Prisma client (WAL)
│           ├── controllers/ # HTTP request/response mapping ONLY
│           ├── middlewares/ # Auth guard, RBAC, Zod validator, error handler
│           ├── repositories/# Prisma DB access layer
│           ├── routes/      # Modular routes per resource (/auth, /system, /api-keys, /presets, /target-profiles, ...)
│           ├── services/    # Core business logic mengembalikan ServiceResult<T> + AI Adapters + FFmpeg Engine
│           ├── utils/       # AES-256-GCM crypto, key masking, log sanitizer
│           └── workers/     # Persistent SQLite Job Queue + startup zombie-job recovery + SSE Event Bus
└── storage/                 # Git-ignored local media (uploads, renders, transcripts, exports, temp, SQLite .db)
```

## 2. Kontrak Layer & `ServiceResult<T>` Pattern
- **Route -> Middleware (Auth + Zod) -> Controller -> Service -> Repository / Adapter**.
- Controller dilarang memanggil Prisma, AI SDK, atau `spawn('ffmpeg')` secara langsung.
- Seluruh metode Service mengembalikan objek terstruktur:
  ```ts
  type ServiceResult<T> =
    | { ok: true; data: T; meta?: Record<string, unknown> }
    | { ok: false; code: string; message: string; statusCode: number; details?: unknown };
  ```
- Seluruh response JSON API wajib murni data (tanpa raw HTML), konsisten format `{ success, data, error, meta }`.

## 3. Strategi Komunikasi Real-Time (SSE)
- Proses asinkron (transkripsi video panjang, batch render multi-varian, regenerate clip) berjalan pada **Local Persistent Job Queue** di dalam proses Express (atau child worker terpisah).
- Frontend berlangganan pembaruan live via **Server-Sent Events (`GET /api/jobs/:batchId/stream`)** dengan fallback polling `TanStack Vue Query` apabila koneksi terputus sementara.

## 4. Relative-Path API Standard
- Frontend Nuxt 3 memanggil backend via proxy relative path (`/api/...`) sehingga tidak ada hardcoded `http://localhost:PORT` di komponen Vue dan tetap mulus ketika diakses dari HP melalui IP LAN lokal.

---

## 5. Penjelasan Bahasa Awam & Kamus Istilah (*Plain-Language Glossary*)

> [!NOTE] **Penjelasan Bahasa Awam**
> `clip-content-rewards` bekerja seperti bengkel produksi video pribadi yang berjalan 100% di laptop Anda sendiri. Bagian depan (`apps/web`) adalah meja kendali yang Anda klik di browser (termasuk dari HP lewat Wi-Fi lokal), bagian belakang (`apps/api`) adalah otak pengatur antrean dan penghubung ke AI, sedangkan `FFmpeg` lokal adalah mesin pemotong dan perakit videonya sehingga Anda tidak perlu membayar langganan render bulanan.

| Istilah Teknis | Penjelasan Bahasa Awam |
| :--- | :--- |
| **BYOK (Bring Your Own Key)** | Anda memasang kunci API AI milik Anda sendiri (misal Gemini atau Groq gratis) ke brankas terenkripsi lokal tanpa perantara atau biaya tambahan. |
| **EDL (Edit Decision List)** | Daftar rencana potong video berbentuk teks terstruktur (detik mulai, detik akhir, teks hook, warna, suara, efek transisi) yang dibaca mesin FFmpeg untuk merender video. |
| **SQLite WAL Mode** | Database berbentuk 1 file lokal di hard disk Anda yang dioptimalkan agar pembacaan halaman dan penulisan antrean render tetap lancar tanpa saling mengunci. |
| **Safe-Zone 9:16** | Area aman layar HP vertikal agar teks judul dan subtitle tidak tertutup tombol Like, Komentar, atau deskripsi di TikTok, Reels, dan YouTube Shorts. |
| **Audio Mix QA (BS.1770 / LUFS)** | Pengukur standar kenyaringan suara internasional setelah video selesai dirender agar suara tidak terlalu pelan, tidak pecah (*clipping*), dan benar-benar senyap saat mode Mute `0%`. |
| **Arsip Ringan** | Fitur pembersihan ruang SSD dengan menghapus berkas video `.mp4` besar yang sudah tayang sambil tetap menyimpan skor viral, Upload Playbook, kalender, dan laporan Excel Anda. |
| **Payout Guard (`403`)** | Pengaman otomatis yang memblokir penggunaan gambar AI atau perubahan suara panggung jika dokumen brief campaign melarangnya agar klaim reward tidak gagal. |

---

## 6. Daftar Variabel Lingkungan `.env` Global (Key-Only, Zero Value)

Seluruh variabel divalidasi ketat oleh Zod pada `apps/api/src/config/env.ts` (file `.env` di root proyek masuk `.gitignore` dan **dilarang** menampilkan nilainya pada dokumentasi maupun log):

| Nama Key `.env` | Tipe / Default | Fungsi | Rahasia? |
| :--- | :--- | :--- | :---: |
| `NODE_ENV` | `development` \| `test` \| `production` | Menentukan mode runtime Express & kebijakan cookie/logging. | Tidak |
| `API_PORT` | Integer (default `4000`) | Port HTTP server backend Express lokal. | Tidak |
| `WEB_PORT` | Integer (default `3000`) | Port HTTP dev server frontend Nuxt 3. | Tidak |
| `DATABASE_URL` | String path file SQLite | Lokasi berkas database lokal `storage/clip_content_rewards.db`. | Tidak |
| `APP_ENCRYPTION_KEY` | 64 karakter hex (32 byte) | Kunci master enkripsi `AES-256-GCM` untuk melindungi kunci API BYOK di database. | **Ya (Key-Only)** |
| `JWT_SECRET` | String >= 32 karakter | Kunci penandatanganan token sesi login `HttpOnly` cookie dan token approval biaya. | **Ya (Key-Only)** |
| `JWT_EXPIRES_IN` | Durasi (default `7d`) | Masa berlaku bawaan token sesi (login mendukung `30d` Remember Me vs `1d`). | Tidak |
| `FFMPEG_PATH` | Path binary (default `ffmpeg`) | Lokasi binary FFmpeg `8.1.2` lokal untuk render video, SFX, dan Audio QA. | Tidak |
| `FFPROBE_PATH` | Path binary (default `ffprobe`) | Lokasi binary FFprobe lokal untuk analisis durasi, resolusi, dan audio diagnostic. | Tidak |
| `MAX_RENDER_CONCURRENCY` | Integer `1..2` (default `1`) | Batas maksimum proses render FFmpeg bersamaan agar CPU/RAM laptop tidak hang. | Tidak |
| `MAX_UPLOAD_MB` | Integer `50..4096` (default `2048`) | Batas ukuran maksimum unggahan video mentah lokal per berkas. | Tidak |

---

## 7. Peta Observability & Pemeriksaan Kesehatan Sistem (1 Pintu)

| Komponen / Layanan | Lokasi Log / Resource | Cara Cek Kesehatan (Read-Only) | Gejala Jika Bermasalah | PIC |
| :--- | :--- | :--- | :--- | :--- |
| **API Express & Web Nuxt** | Output stdout terminal `npm run dev` (`API :4000`, `WEB :3000`) | `GET /api/system/doctor` atau buka panel System Doctor di `/settings/api-keys` | Layar menampilkan `NETWORK_ERROR` / gagal memuat data | AhmadArifff |
| **Local Render Queue Worker** | Tabel `render_jobs` & `generation_batches` (SQLite) | Cek status antrean di `/campaigns/:id/batches/:batchId` atau `SELECT status, COUNT(*) FROM render_jobs GROUP BY status` | Status render macet di `processing` (dipulihkan otomatis oleh zombie recovery saat restart) | AhmadArifff |
| **Media Engine (FFmpeg/FFprobe & SFX)** | Binary `FFMPEG_PATH`, `FFPROBE_PATH`, & cache `storage/cache/sfx/` | Cek kartu FFmpeg & `sfxEngine` pada `GET /api/system/doctor` | Render gagal, durasi tidak terbaca, atau preview SFX error | AhmadArifff |
| **Brankas BYOK & Koneksi AI** | Tabel `api_keys` (kolom `encrypted_key` AES-256-GCM) | Klik tombol **Uji Koneksi** di `/settings/api-keys` (status `last_test_ok`) | Error `BYOK_KEY_REQUIRED`, `STT_FAILED`, atau `HTTP 429` kuota habis | AhmadArifff |
| **Storage Lokal & Retensi Disk** | Direktori `storage/` (`uploads/`, `renders/`, `temp/`, `cache/`) | `GET /api/system/storage` & menu `/maintenance` | Peringatan kuota disk di header/sidebar atau error `FILE_MISSING_ON_DISK` | AhmadArifff |
