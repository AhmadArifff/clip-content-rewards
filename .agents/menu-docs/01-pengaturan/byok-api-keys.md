---
id: "byok-api-keys"
title: "Autentikasi Lokal (Remember Me 30 Hari) & Brankas BYOK API Keys"
project: "clip-content-rewards"
category: "01-pengaturan"
route: "/settings/api-keys"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "PARTIAL_LOCK"
last_commit: "c1f05bc"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["auth", "remember-me", "byok", "aes-256-gcm", "security", "multi-theme"]
database_tables:
  - "users"
  - "api_keys"
shared_dependencies:
  - "auth.global.ts"
  - "requireAuth"
  - "crypto.ts"
  - "DoctorPanel.vue"
cross_menu_links:
  - "master-presets-doctor"
  - "panduan-interaktif-dan-troubleshooter"
  - "semantic-music-studio"
---

# Autentikasi Lokal (Remember Me 30 Hari) & Brankas BYOK API Keys

> **Informasi Modul**: Route: `/login` & `/settings/api-keys` | Penanggung Jawab: **AhmadArifff** | Status: **`Done`** | Standar: **`V3`** | Terakhir Diperbarui: **2026-12-06**

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Melindungi akses studio lokal melalui akun pemilik dengan fitur **Ingat Saya (Remember Me 30 Hari)** serta menyediakan brankas aman untuk menyimpan, mengedit model, dan menguji API Key AI milik pengguna (**BYOK**: Gemini, OpenAI, Claude, OpenRouter, Groq, Deepgram, fal.ai, ComfyUI lokal/LAN, dan Audio8 TTS).
2. **Alur & Mesin Utama**: Kunci API dienkripsi di backend menggunakan `AES-256-GCM` sebelum masuk ke tabel `api_keys` SQLite, hanya dikembalikan dalam format ter-masking (`AIza...1234`), mendukung pembaruan nama model secara inline (`PATCH /api/api-keys/:id`), dan dapat diuji koneksinya secara langsung via adapter ping dengan batas waktu 8 detik serta proteksi anti-SSRF.
3. **Dampak Nyata**: Pengguna bebas menggunakan kuota AI miliknya sendiri (termasuk mode `$0` gratis memakai 1 kunci Gemini + opsional Groq Whisper) tanpa biaya langganan perantara dan terjamin bebas dari kebocoran kunci rahasia di UI, jaringan, maupun log server.

> [!NOTE] **Penjelasan Bahasa Awam**
> Halaman ini berfungsi seperti **pintu masuk berkunci + brankas pribadi** untuk studio lokal Anda. Saat login, Anda bisa mencentang *"Ingat saya selama 30 hari"* agar tidak repot mengetik ulang sandi setiap hari, dan email terakhir Anda otomatis diisi oleh browser. Di dalam menu **Brankas API**, Anda cukup menempelkan kunci API AI milik sendiri sekali saja; sistem langsung menguncinya rapat-rapat dengan enkripsi tingkat bank sehingga hanya beberapa huruf awal dan akhir yang tampak di layar.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Brankas Kunci AI & Telemetri Mesin | route: /settings/api-keys | layout: split-2col
header: breadcrumb: Pengaturan > Brankas API & Mesin | title: Brankas Kunci AI & Telemetri Mesin | subtitle: Konfigurasikan penyedia analisis brief, transkripsi kata, TTS, visual bridge, serta pantau status FFmpeg lokal | badge: AES-256-GCM
alerts:
  - info | Mode 100% Gratis Aktif (Google AI Studio + Opsional Groq Whisper) | Tampil permanen di panel daftar kunci untuk memandu setup $0 tanpa kartu kredit
buttons:
  - primary | Simpan Kunci Terenkripsi | #btn-save-api-key | Mengenkripsi kunci BYOK dan menyimpannya ke tabel api_keys
  - secondary | Periksa Ulang Doctor | #btn-refresh-doctor | Memindai ulang status FFmpeg, FFprobe, SQLite WAL, SFX Engine, dan kapasitas disk
  - secondary | Uji Koneksi | .btn-test-key | Memanggil pingAiProvider() (timeout 8 detik) dan memperbarui status Terhubung/Gagal
  - secondary | Ubah Model | .btn-edit-model | Membuka form inline PATCH /api/api-keys/:id untuk mengubah nama model tanpa menempel ulang kunci
panels:
  - col: full | title: Panel System Doctor (Telemetri Mesin Lokal) | kind: kv | items: FFmpeg 8.1.2, FFprobe, SQLite WAL, Font Subtitle, SFX Engine $0, Disk Terpakai | desc: Memverifikasi kesiapan perangkat lokal sebelum produksi
  - col: left | title: Form Tambah Kunci API (BYOK) | kind: text | items: 9 Penyedia AI, 5 Peran Studio, Nama Penanda, Model Bawaan, Input Kunci Rahasia | desc: Menambahkan kunci cloud atau URL server lokal/LAN (ComfyUI/Audio8)
  - col: right | title: Daftar Kunci Terpasang (Ter-masking) | kind: list | items: Badge Provider/Role, Status Uji Terakhir, Masking Preview, Toggle Aktif, Uji/Edit/Hapus | desc: Menampilkan daftar kredensial aman tanpa pernah mengekspos plaintext
form: Penyedia AI (select, wajib) | Peran di Studio (select: brain/stt/tts/image/video, wajib) | Nama Penanda (text, wajib) | Model Bawaan (text+datalist, wajib) | API Key / URL Lokal (password, wajib)
toasts:
  - success | "Kunci API berhasil dienkripsi dan disimpan ke brankas lokal." | Muncul setelah HTTP 201 & daftar kunci auto-refresh
  - error | "Gagal menguji koneksi API atau batas kuota tercapai." | HTTP 400/401/429 | TS-01
  - error | "Alamat server lokal/LAN ditolak oleh pelindung SSRF." | HTTP 400 | TS-03
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Autentikasi Lokal & Brankas BYOK API Keys
actors:
  - id: owner | label: Pemilik Studio (Admin) | type: person | side: left | role: Pengelola Akun & Kunci BYOK
  - id: sqlite | label: SQLite WAL (users & api_keys) | type: system | side: right | role: Penyimpanan Terenkripsi Lokal
  - id: providers | label: Penyedia AI / Layanan LAN | type: system | side: right | role: Gemini, Groq, OpenAI, Fal, ComfyUI, Audio8
usecases:
  - id: UC-01 | label: Setup Akun Awal & Login (Remember Me 30 Hari) | summary: Membuat akun pemilik pertama kali dan masuk memakai cookie HttpOnly 30 hari atau 1 hari
  - id: UC-02 | label: Simpan Kunci BYOK Terenkripsi AES-256-GCM | summary: Menambahkan kunci cloud atau URL LAN terenkripsi dengan preview ter-masking
  - id: UC-03 | label: Uji Koneksi Live & Edit Model Inline | summary: Memverifikasi kuota/model penyedia AI secara live dan memperbarui versi model tanpa input ulang kunci
  - id: UC-04 | label: Toggle Aktif & Hapus Kunci BYOK | summary: Menonaktifkan sementara atau menghapus permanen kunci milik akun yang login
  - id: UC-05 | label: Sanitasi Rahasia & Proteksi Anti-SSRF | summary: Memastikan token tidak pernah bocor ke log/DOM dan URL lokal dibatasi ke localhost/LAN aman
links:
  - owner -> UC-01
  - owner -> UC-02
  - owner -> UC-03
  - owner -> UC-04
  - UC-01 -> sqlite : Verifikasi bcryptjs & terbitkan JWT Cookie
  - UC-02 -.include.-> UC-05
  - UC-02 -> sqlite : Simpan ciphertext + iv + auth_tag
  - UC-03 -.include.-> UC-05
  - UC-03 -> providers : Ping koneksi (timeout 8 detik)
  - UC-04 -> sqlite : Update is_active atau delete by user_id
```

### 2B. Tabel Use Case Scenario (Bahasa Awam)

| ID | Aktor | Kondisi Awal (Pre-Condition) | Alur Utama (Aksi -> Respon Sistem) | Alur Alternatif | Kondisi Akhir (Post-Condition) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-01** | Pemilik Studio | Membuka `/login` di browser lokal. | 1. Jika belum ada akun, mengisi form Setup Akun Pertama.<br>2. Pada login harian, email terakhir otomatis terisi; pengguna memasukkan sandi & mencentang **Ingat saya selama 30 hari**.<br>3. Server menerbitkan cookie `HttpOnly` 30 hari (`Max-Age=2592000`) dan mengarahkan ke studio. | Jika centang Remember Me dimatikan, sesi berlaku 1 hari (`Max-Age=86400`). Jika sandi salah, muncul error `INVALID_CREDENTIALS`. | Pengguna masuk ke studio dengan sesi aman. |
| **UC-02** | Pemilik Studio | Sudah login dan berada di `/settings/api-keys`. | 1. Memilih penyedia AI (misal `Google Gemini`), peran (`brain`), nama penanda, model, dan menempel kunci API.<br>2. Klik **Simpan Kunci Terenkripsi**.<br>3. Server mengenkripsi dengan `AES-256-GCM` dan mengembalikan hanya `maskedPreview`. | Jika memilih `comfyui_local` atau `audio8_tts` dengan URL publik non-LAN, sistem menolak demi mencegah kebocoran SSRF. | Kunci tersimpan aman di `api_keys` tanpa plaintext di UI/API. |
| **UC-03** | Pemilik Studio | Sudah memiliki minimal 1 kunci tersimpan. | 1. Klik **Uji Koneksi** -> backend mendekripsi sesaat di RAM lalu memanggil `pingAiProvider()` (maks 8 detik).<br>2. Untuk mengganti versi model (misal `gemini-2.5-flash` -> `gemini-2.5-flash-lite`), klik **Ubah Model**, ketik model baru, lalu simpan. | Jika kunci salah/kuota habis, badge berubah `Gagal Uji` disertai penjelasan ramah tanpa membocorkan kunci. | Status `last_test_ok` dan `default_model` terperbarui di SQLite. |
| **UC-04** | Pemilik Studio | Ingin menghentikan sementara atau membuang kunci lama. | 1. Klik saklar **Aktif/Nonaktif** untuk menonaktifkan kunci tanpa menghapusnya, atau klik ikon **Hapus**. | Tidak ada (akses dipastikan hanya milik `user_id` sesi aktif). | Kunci nonaktif tidak dipakai AI Gateway, atau baris terhapus permanen. |

### 2C. Diagram Alir Proses (`Mermaid`)

```mermaid
graph TD
  A["Input API Key di Nuxt 3 (/settings/api-keys)"] --> B{"Auth Cookie & Zod Valid?"}
  B -- "Gagal" --> C["Respon 401/422 Human-Friendly"]
  B -- "Valid" --> D["AES-256-GCM Encrypt + Mask Preview"]
  D --> E["Simpan ke SQLite (api_keys)"]
  E --> F["Tampilkan Daftar Ter-masking + Tombol Uji Koneksi / Edit Model"]
```

### 2D. Peta Komponen Arsitektur
- **Frontend Pages**: `apps/web/pages/login.vue`, `apps/web/pages/settings/api-keys.vue`
- **Frontend Layout & Stores**: `apps/web/components/layout/StudioShell.vue`, `apps/web/components/shared/ThemeSwitcher.vue`, `apps/web/components/studio/DoctorPanel.vue`, `apps/web/stores/auth.ts`, `apps/web/stores/theme.ts`
- **Shared Zod Contracts**: `packages/shared/src/index.ts` (`AuthSetupInputSchema`, `AuthLoginInputSchema`, `CreateApiKeyInputSchema`, `UpdateApiKeyInputSchema`, `AiProviderSchema`, `AiKeyRoleSchema`)
- **Backend Routes & Controllers**: `apps/api/src/routes/auth.routes.ts`, `apps/api/src/routes/api-key.routes.ts`, `apps/api/src/controllers/auth.controller.ts`, `apps/api/src/controllers/api-key.controller.ts`
- **Backend Services & Utils**: `apps/api/src/services/auth.service.ts`, `apps/api/src/services/api-key.service.ts`, `apps/api/src/services/ai/provider-ping.adapter.ts`, `apps/api/src/utils/crypto.ts`
- **Repositories**: `apps/api/src/repositories/user.repository.ts`, `apps/api/src/repositories/api-key.repository.ts`

---

## 3. Matriks Basis Data & Prasyarat `.env` (Key-Only)

### 3A. Matriks Tabel & Kolom DB

| Tabel Prisma / Storage | Kolom Kunci | Tipe Aksi | Skenario Alur | Keterangan & Logika Status |
| :--- | :--- | :--- | :--- | :--- |
| `users` | `id`, `email`, `name`, `password_hash`, `role` | `INSERT` / `SELECT` | **Core Flow** | Registrasi pemilik studio pertama (`bcryptjs` cost 12) & validasi login |
| `api_keys` | `provider`, `role`, `label`, `encrypted_key`, `iv`, `auth_tag`, `masked_preview`, `default_model` | `INSERT` | **Core Flow** | Simpan API key / URL LAN terenkripsi `AES-256-GCM` |
| `api_keys` | `label`, `default_model`, `last_tested_at`, `last_test_ok`, `is_active` | `UPDATE` | **Core Flow** | Edit model inline (`M19`), catat hasil uji koneksi & toggle status aktif |
| `api_keys` | `id`, `user_id` | `DELETE` | **Core Flow** | Penghapusan permanen kunci terisolasi kepemilikan `user_id` |

### 3B. Prasyarat `.env` & Infrastruktur (Key-Only, Zero Value)

| Nama Variabel `.env` | Lokasi | Fungsi | Rahasia? |
| :--- | :--- | :--- | :---: |
| `APP_ENCRYPTION_KEY` | `.env` (root) | Kunci master 64-hex (32 byte) untuk enkripsi/dekripsi `AES-256-GCM` pada tabel `api_keys`. | **Ya (Key-Only)** |
| `JWT_SECRET` | `.env` (root) | Kunci penandatanganan sesi login JWT `HttpOnly` cookie. | **Ya (Key-Only)** |
| `JWT_EXPIRES_IN` | `.env` (root) | Durasi dasar sesi token (override otomatis `30d` bila `rememberMe=true` atau `1d` bila `false`). | Tidak |
| `DATABASE_URL` | `.env` (root) | Path file SQLite WAL lokal penyimpan tabel `users` dan `api_keys`. | Tidak |

---

## 4. Aturan Bisnis, Kontrak API & Keamanan Per-Menu

### 4A. Aturan Main (Bahasa Awam) & Logika Kunci
1. **Satu Akun Pemilik Awal**: Endpoint setup hanya aktif sekali saat tabel `users` masih kosong; setelah ada pemilik, registrasi publik ditutup otomatis (`409 SETUP_ALREADY_COMPLETED`).
2. **Remember Me 30 Hari**: Centang *Ingat saya selama 30 hari* (aktif default) menerbitkan sesi 30 hari (`2592000` detik) dan menyimpan hanya alamat email (bukan password!) di `localStorage` (`clip_studio_remembered_email`) untuk memudahkan login berikutnya.
3. **Mode 100% Gratis Berjalan dengan 1 Kunci**: 1 kunci `gemini` peran `brain` otomatis melayani analisis brief/EDL sekaligus fallback transkripsi audio (Gemini Native Audio STT) dengan pacer anti-429 dan waterfall `pro -> flash -> flash-lite`.

### 4B. Kontrak Payload API

| Endpoint | Method | Contoh Request | Contoh Response (`200 / 201`) |
| :--- | :---: | :--- | :--- |
| `/api/auth/login` | `POST` | `{ "email": "owner@studio.local", "password": "<rahasia>", "rememberMe": true }` | `Set-Cookie: clip_session=...; HttpOnly; Max-Age=2592000` + `{ "success": true, "data": { "user": { "id": "...", "name": "...", "role": "admin" } } }` |
| `/api/api-keys` | `GET` | *(cookie sesi)* | `{ "success": true, "data": { "items": [{ "id": "...", "provider": "gemini", "role": "brain", "maskedPreview": "AIza...1234", "defaultModel": "gemini-2.5-flash", "isActive": true }], "providerCatalog": { ... } } }` |
| `/api/api-keys` | `POST` | `{ "provider": "gemini", "role": "brain", "label": "Gemini Utama", "apiKey": "<diisi_user>", "defaultModel": "gemini-2.5-flash" }` | `201 Created` dengan objek ter-masking (tanpa `encryptedKey`/`iv`/`authTag`) |
| `/api/api-keys/:id` | `PATCH` | `{ "label": "Gemini Flash Lite", "defaultModel": "gemini-2.5-flash-lite" }` | `200 OK` memperbarui nama/model tanpa menyentuh ciphertext kunci |
| `/api/api-keys/:id/test` | `POST` | *(tanpa body)* | `200 OK` `{ "success": true, "data": { "ping": { "ok": true, "statusMessage": "Terhubung..." } } }` |

### 4C. Keamanan & Privasi Per-Menu
- **Auth Guard Global**: Seluruh endpoint `/api/api-keys/*` dan halaman `/settings/*` wajib melewati `requireAuth` (`HttpOnly`, `SameSite=Lax`) dan `auth.global.ts`.
- **Zero Plaintext Leak**: Query `apiKeyRepository.listByUser()` menggunakan `select` eksplisit yang mengecualikan `encryptedKey`, `iv`, dan `authTag`.
- **Sanitasi Error & Anti-SSRF**: `sanitizeSecretFromText()` menyaring token `Bearer` dan query `?key=` sebelum log/error dikembalikan; penyedia lokal (`comfyui_local`, `audio8_tts`) dibatasi hanya ke alamat `localhost` / IP LAN privat.

---

## 5. Kendala Lapangan (5A Edge Cases) & Runbook Troubleshooting (5B)

### 5A. Tabel Edge Cases Lapangan

| Kendala Lapangan | Dampak Awam | Respon Sistem | Mekanisme Teknis |
| :--- | :--- | :--- | :--- |
| User memanggil `/api/auth/setup` saat akun sudah ada | Risiko pengambilalihan akun lokal secara paksa | Pendaftaran ditolak dengan pesan akun sudah terinisialisasi | `authService.setupAdmin()` memeriksa jumlah `users` dan mengembalikan `409 SETUP_ALREADY_COMPLETED`. |
| API Key invalid, kuota habis (`429`), atau internet mati saat Test Connection | Tombol Uji Koneksi menggantung lama atau membocorkan kunci di pesan error | Timeout bersih 8 detik + pesan ramah penyebab kegagalan | `pingAiProvider()` memakai `AbortController` 8000ms + `sanitizeSecretFromText()`. |
| Data ciphertext di SQLite rusak atau `APP_ENCRYPTION_KEY` diganti | Dekripsi kunci gagal saat panggilan AI | Sistem menolak dekripsi korup dan meminta pasang ulang kunci | Mode `AES-256-GCM` memverifikasi integritas `authTag` 16-byte di `decryptSecret()`. |
| Server lokal Audio8 TTS memakai endpoint `/health` (port `:8024`) bukan `/v1/models` | Uji koneksi awalnya gagal palsu walau server hidup | Uji koneksi tetap melaporkan server sehat | `provider-ping.adapter.ts` otomatis melakukan fallback pengecekan ke `/health` untuk `audio8_tts`. |

### 5B. Runbook Troubleshooting (`runbook`)

```runbook
menu: Autentikasi Lokal & Brankas BYOK API Keys | owner: AhmadArifff | escalate: AhmadArifff
- id: TS-01 | gejala: Uji Koneksi gagal dengan pesan kuota habis (429) atau unauthorized (401/403) | kode: BYOK_KEY_REQUIRED | dampak: tinggi
  cek: log: stdout terminal API :4000 | file: apps/api/src/services/ai/provider-ping.adapter.ts
  sql: SELECT id, provider, role, default_model, is_active, last_test_ok, last_tested_at FROM api_keys WHERE user_id = ?
  penyebab: API Key tidak aktif, salah tempel, atau kuota gratis model utama sedang penuh sementara
  solusi: Cek ulang kunci di dashboard penyedia, klik Ubah Model ke gemini-2.5-flash-lite, lalu klik Uji Koneksi ulang
  terkait: UC-03, FN-03
- id: TS-02 | gejala: Lupa email login akun lokal atau sesi login cepat keluar | kode: INVALID_CREDENTIALS | dampak: sedang
  cek: log: stdout terminal API :4000 | file: apps/api/src/services/auth.service.ts
  sql: SELECT id, email, name, role, created_at FROM users ORDER BY created_at ASC LIMIT 5
  penyebab: Email salah ketik atau kotak centang Ingat Saya (30 hari) tidak diaktifkan saat masuk
  solusi: Pastikan email sesuai baris tabel users dan aktifkan centang Ingat saya selama 30 hari pada halaman /login
  terkait: UC-01, FN-01
- id: TS-03 | gejala: URL ComfyUI atau Audio8 TTS ditolak saat simpan/uji koneksi | kode: VALIDATION_ERROR | dampak: sedang
  cek: log: stdout terminal API :4000 | file: apps/api/src/services/ai/provider-ping.adapter.ts
  sql: SELECT id, provider, role, label, is_active FROM api_keys WHERE provider IN ('comfyui_local', 'audio8_tts')
  penyebab: URL bukan alamat localhost/LAN valid atau layanan lokal pada port :8188 / :8024 belum dinyalakan
  solusi: Gunakan format http://127.0.0.1:8188 atau IP LAN lokal dan pastikan layanan terkait sudah berjalan
  terkait: UC-02, FN-02
```

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID Uji | Skenario Uji | Input Data | Hasil UI yang Diharapkan | Hasil DB / API yang Diharapkan |
| :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Akses privat tanpa login | `GET /api/api-keys` tanpa cookie | Redirect ke `/login` | HTTP `401 UNAUTHORIZED` |
| `TC-02` | Login dengan Remember Me aktif vs nonaktif | `rememberMe: true` lalu `false` | Email tersimpan di form login, sesi tetap aktif | Cookie `Max-Age=2592000` (30 hari) vs `86400` (1 hari) |
| `TC-03` | Setup akun & simpan kunci BYOK | Email valid + key contoh | Toast hijau, kartu tampil format masking (`xxxx...6655`) | Baris `api_keys` terenkripsi, response bebas plaintext |
| `TC-04` | Edit model inline & Switch 3 Tema Studio | Ubah model ke `gemini-2.5-flash-lite` + ganti 3 tema | Model langsung terbarui; shell, tipografi & copywriting berubah mulus | `api_keys.default_model` terupdate; tema di `localStorage` |

---

## 7. Panduan Tanya-Jawab Cepat (Executive & User Q&A)

1. **Apakah API Key saya ikut ter-upload ke GitHub?**
   Tidak. Kunci disimpan terenkripsi `AES-256-GCM` di `storage/clip_content_rewards.db` dan kunci master berada di `.env`; keduanya diblokir ketat oleh `.gitignore`.
2. **Kombinasi kunci apa yang paling hemat (`$0` gratis) untuk mulai?**
   Cukup 1 kunci **Google Gemini** (`gemini-2.5-flash`) dari Google AI Studio gratisan sudah otomatis melayani *Otak Analisis* sekaligus *Transkrip Video (Gemini Native Audio STT)* dengan kompresi token, jeda anti-429, dan waterfall otomatis ke `gemini-2.5-flash-lite`. Anda juga bisa menambahkan **Groq Whisper** (`whisper-large-v3-turbo`) gratis tanpa kartu kredit untuk transkrip super cepat.
3. **Apakah fitur "Ingat saya selama 30 hari" menyimpan password saya di browser?**
   Tidak. Browser hanya menyimpan alamat email untuk auto-isi kolom email, sedangkan autentikasi menggunakan cookie sesi `HttpOnly` bertanda tangan JWT yang tidak bisa dibaca JavaScript.

---

## 8. Riwayat Perubahan & Komitmen Tim (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :---: | :--- | :---: | :--- |
| 2026-11-26 | `59d5d90` | AhmadArifff | **M4** | Implementasi awal Auth lokal, Brankas BYOK AES-256-GCM, Test Connection 6 provider, dan 3 Tema Switchable UI. |
| 2026-11-28 | `HEAD` | AhmadArifff | **M16** | Optimasi Free-Tier Quota Manager (pacer anti-429, retry, Gemini model waterfall `pro -> flash -> flash-lite`), kompresi prompt hemat 65% token, Gemini Native Audio STT, & panduan Mode 100% Gratis di UI. |
| 2026-11-28 | `HEAD` | AhmadArifff | **M19** | Penambahan fitur edit inline nama model & label (`PATCH /api/api-keys/:id`) serta verifikasi ketersediaan model langsung saat Uji Koneksi. |
| 2026-11-30 | `d78de62` | AhmadArifff | **M24C** | Perluasan provider `fal`, `comfyui_local`, `audio8_tts` + peran `image`/`video` dengan SSRF Guard lokal/LAN & fallback ping `/health` Audio8 `:8024`. |
| 2026-12-06 | `609307e` | AhmadArifff | **M25B** | Penambahan fitur **Ingat Saya (Remember Me 30 Hari)** (`rememberMe: default(true)`, cookie `Max-Age=2592000` vs `86400`), auto-isi email terakhir, dan tombol toggle lihat sandi di `/login`. |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (*Button, Form & Switcher*)

### 9A. Matriks Keterlacakan Per-Konten

| No | Elemen UI & File Vue | Composable / Store | Endpoint HTTP | Rantai Fungsi Backend | Tabel DB Terdampak |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Form Setup / Login + Remember Me**<br>`apps/web/pages/login.vue` | `useAuthStore().setupAdmin()` / `login()` | `POST /api/auth/setup`, `POST /api/auth/login` | `authController` -> `authService` -> `userRepository` | `users` (`INSERT` / `SELECT`) |
| **2** | **Form Tambah Kunci BYOK**<br>`apps/web/pages/settings/api-keys.vue` | `apiRequest('/api/api-keys')` | `POST /api/api-keys` | `apiKeyController.create` -> `apiKeyService.createKey` -> `encryptSecret` -> `apiKeyRepository.create` | `api_keys` (`INSERT`) |
| **3** | **Form Inline Edit Model**<br>`apps/web/pages/settings/api-keys.vue` | `apiRequest('/api/api-keys/:id')` | `PATCH /api/api-keys/:id` | `apiKeyController.update` -> `apiKeyService.updateKey` -> `apiKeyRepository.updateMeta` | `api_keys` (`UPDATE`: `label`, `default_model`) |
| **4** | **Tombol Uji Koneksi**<br>`apps/web/pages/settings/api-keys.vue` | `apiRequest('/api/api-keys/:id/test')` | `POST /api/api-keys/:id/test` | `apiKeyController.testConnection` -> `apiKeyService.testConnection` -> `pingAiProvider` -> `apiKeyRepository.updateTestStatus` | `api_keys` (`UPDATE`: `last_tested_at`, `last_test_ok`) |
| **5** | **Theme Switcher 3 Gaya**<br>`apps/web/components/shared/ThemeSwitcher.vue` | `useThemeStore().setTheme()` + `useThemeCopy()` | Client-side (`localStorage`) | N/A | N/A (`data-theme` DOM attribute) |

### 9B. Flow Testing Per-Konten dengan Ilustrasi Data Kasar

#### Konten 1: Form Tambah Kunci BYOK, Edit Model & Uji Koneksi
- **Kondisi Awal di Layar:** Bagian *Kunci Terpasang (0)* menampilkan panduan pasang 1 Brain + 1 Transkrip.
- **Langkah Uji:**
  1. Buka `/settings/api-keys`.
  2. Pilih Penyedia `Google Gemini`, Peran `Otak Analisis (LLM)`, isi Nama Penanda `"Gemini Utama"`, tempel API Key, klik tombol simpan.
  3. Klik tombol **`Uji Koneksi`** pada kartu kunci yang baru muncul.
- **Hasil UI yang Diharapkan:** Muncul notifikasi sukses, kartu menampilkan preview ter-masking (`AIza...xxxx`), lalu badge status berubah menjadi `Terhubung` atau `Gagal Uji` sesuai respons live penyedia.
- **Hasil DB yang Diharapkan:** Tabel `api_keys` bertambah 1 baris dengan kolom `encrypted_key`, `iv`, `auth_tag` terisi hex acak dan `last_tested_at` terisi timestamp ISO.

---

## 10. Disambiguasi Fitur Kembar & Batas Konteks Lintas-Menu

| Topik / Fitur Mirip | Yang Ditangani di Modul INI (`/settings/api-keys`) | Yang Berada di Modul LAIN (Jangan Tertukar!) | Perbedaan Kunci |
| :--- | :--- | :--- | :--- |
| **Koneksi AI Provider** | Penyimpanan terenkripsi, masking, edit nama model, dan ping koneksi dasar API Key. | Eksekusi prompt Brief Parser (`M5`), AI Director (`M6`), Re-Editor (`M8`), dan AI Visual/TTS Bridge (`M24C`). | Modul ini hanya mengelola kredensial & kesehatan koneksi, tidak mengirim transkrip/brief. |

- **Batas Tanggung Jawab Modul Ini:**
  - **BERTANGGUNG JAWAB ATAS:** Autentikasi sesi lokal (termasuk Remember Me 30 hari), manajemen brankas BYOK terenkripsi, dan tampilan System Doctor di halaman pengaturan utama.
  - **TIDAK MENANGANI:** Pengolahan dokumen brief, upload video mentah, atau pemrosesan antrean render FFmpeg.

---

## 11. Peta Fungsi, Kontrak Lock & Diagram Teknis Lanjutan

### 11A. Registry Kontrak Fungsi (`FN-01..04`)

| Kode | Nama Fungsi / File | Status Lock | Kontrak Ringkas |
| :--- | :--- | :---: | :--- |
| **FN-01** | `authService.login` (`apps/api/src/services/auth.service.ts`) | `LOCKED` | Memvalidasi kredensial `bcryptjs` dan menerbitkan JWT berdurasi `30d` (`rememberMe=true`) atau `1d` (`rememberMe=false`). |
| **FN-02** | `encryptSecret` / `decryptSecret` (`apps/api/src/utils/crypto.ts`) | `LOCKED` | Enkripsi/dekripsi simetris `AES-256-GCM` memakai `APP_ENCRYPTION_KEY` dengan IV acak 12-byte dan `authTag` 16-byte. |
| **FN-03** | `pingAiProvider` (`apps/api/src/services/ai/provider-ping.adapter.ts`) | `SHARED` | Menguji kesehatan 9 penyedia AI/LAN (timeout 8 detik, anti-SSRF, sanitasi secret, fallback `/health` untuk `audio8_tts`). |
| **FN-04** | `apiKeyService.getActiveDecryptedKey` (`apps/api/src/services/api-key.service.ts`) | `SHARED` | Mengambil kunci terdekripsi khusus di memori server untuk adapter AI/STT/TTS/Image/Video milik `userId` aktif. |

### 11B. Sequence Diagram Uji Koneksi BYOK (`sequenceDiagram`)

```mermaid
sequenceDiagram
    participant U as Pemilik Studio
    participant W as api-keys.vue
    participant C as apiKeyController
    participant S as apiKeyService + crypto.ts
    participant P as pingAiProvider()
    participant DB as SQLite (api_keys)

    U->>W: Klik "Uji Koneksi"
    W->>C: POST /api/api-keys/:id/test
    C->>S: testConnection(userId, keyId)
    S->>DB: SELECT encrypted_key, iv, auth_tag, provider, default_model
    S->>S: decryptSecret() di RAM saja
    S->>P: pingAiProvider(provider, key, model) [timeout 8s]
    P-->>S: { ok, statusMessage } (ter-sanitasi)
    S->>DB: UPDATE last_tested_at, last_test_ok
    S-->>W: 200 OK { ping } (0 plaintext key)
```

---

## 12. Log Pengecualian & Penyesuaian Flow (*Exception / ADR Log*)

| ID | Tanggal | Fungsi / Komponen Terdampak | Alasan Penyesuaian | Persetujuan |
| :--- | :---: | :--- | :--- | :---: |
| **EXC-2026-002** | 2026-12-06 | `authService.login` (`FN-01`, `LOCKED`) & `auth.controller.ts` | Menambahkan opsi `rememberMe` (`default: true`) sehingga pengguna lokal dapat memperpanjang masa berlaku cookie HttpOnly JWT hingga 30 hari (`Max-Age=2592000`) tanpa mengorbankan keamanan cookie. | Disetujui eksplisit oleh user pada sprint `M25B` (2026-12-06) |
