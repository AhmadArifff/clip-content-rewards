# PRD: Clip Content Rewards - AI Auto-Editor, Viral Scorer & Upload Playbook Studio

**Product:** Clip Content Rewards (`clip-content-rewards`)
**Author:** Product Management & Architecture Team
**Owner:** AhmadArifff
**Date:** 2026-12-06
**Version:** v2.6
**Status:** Production V2 Active (M0-M25C Complete & Verified)
**Repository:** `https://github.com/AhmadArifff/clip-content-rewards.git`
**Technical Blueprint:** [technical-blueprint-m3.md](./.agents/knowledge/technical-blueprint-m3.md)

---

## 1. Executive Summary

**Clip Content Rewards** adalah aplikasi studio produksi konten video berbasis web yang berjalan secara **lokal (PC/Laptop)** dengan mesin render **FFmpeg lokal** dan kecerdasan buatan berbasis **BYOK (Bring Your Own Key) AI API**. Aplikasi ini membantu kreator dan clipper mengubah **brief campaign** (`.doc`, `.docx`, `.pdf`) dan **video mentah (raw footage)** dari pemilik campaign *Content Rewards* menjadi banyak variasi konten siap upload untuk **TikTok** dan **YouTube (Shorts & Long)**. Setiap video hasil generate dilengkapi **Skor Viral terukur**, **Prediksi Dampak & Kritik Spesifik**, **Upload Playbook lengkap** (strategi backsound/trending sound, judul, deskripsi, hashtag, jam tayang optimal sesuai target audiens), fitur **Edit Ulang / Regenerate per Video menggunakan Prompt** (misalnya mute atau mengecilkan suara asli untuk diganti sound musik TikTok/YouTube), serta **Download Satuan maupun Bulk ZIP**.

---

## 2. Problem Statement

### 2.1 Background

Program *Content Rewards* (seperti campaign clipping untuk brand, podcaster, streamer, atau produk digital) membayar kreator berdasarkan performa tayangan (views/CPM) pada video yang mematuhi brief campaign di TikTok dan YouTube. Pemilik campaign biasanya hanya memberikan dua bahan mentah: dokumen brief aturan (`.pdf` atau `.doc`/`.docx`) dan rekaman video mentah berdurasi panjang atau beberapa potongan klip mentah.

### 2.2 Problem

> **Problem:** Kreator dan clipper harus membaca brief secara manual, memilah momen terbaik dari video mentah, mengedit banyak variasi sudut pandang (hook, pacing, subtitle, audio), meriset metadata upload (jam tayang, tag, caption, musik), serta melakukan revisi berulang satu per satu ketika audio, subtitle, atau kepatuhan brief belum tepat.
>
> **Who is affected:** Clipper solo, kreator konten *Content Rewards*, dan tim mikro-agensi yang mengejar volume serta rasio viralitas tinggi di TikTok dan YouTube.
>
> **Impact:** Proses produksi manual memakan waktu lama per video, membatasi jumlah eksperimen variasi (A/B testing angle & target audiens), berisiko melanggar syarat brief sehingga klaim reward ditolak, dan menghasilkan metadata upload yang kurang selaras dengan target negara maupun demografi audiens.

### 2.3 Key Workflow Gaps Identified

| Area | Kondisi Manual Saat Ini | Solusi `clip-content-rewards` |
| :--- | :--- | :--- |
| **Kepatuhan Brief** | Syarat wajib (CTA, hashtag, durasi, larangan) sering terlewat saat terburu-buru mengedit. | AI Brief Parser mengekstrak aturan Do's/Don'ts terstruktur dan memeriksa kepatuhan otomatis per video. |
| **Variasi & Eksperimen** | Kreator hanya sempat membuat 1-2 editan karena keterbatasan waktu editing. | AI Director merancang banyak variasi EDL sekaligus (berbeda hook, angle kontroversi, target usia/negara) dan merendernya paralel secara lokal. |
| **Strategi Audio Lapangan** | Suara video mentah sering bertabrakan dengan musik trending TikTok/YouTube saat akan di-upload. | Mode audio awal & Preset Regenerate 1-klik (*Mute 0%*, *Ducking 15-30%*, *Normalize Vokal*) beserta panduan volume di Upload Playbook. |
| **Evaluasi & Iterasi** | Sulit menilai bagian mana dari video yang lemah sebelum benar-benar di-upload. | Viral Score 6 dimensi + Prediksi Dampak + Kritik berbasis timestamp yang bisa langsung dijadikan prompt perbaikan per video. |
| **Biaya Operasional** | SaaS auto-clipper berlangganan mahal, sering ada watermark, dan terkunci pada kuota kredit. | Berjalan 100% lokal (FFmpeg native gratis) dengan sistem BYOK API Key milik user sendiri. |

---

## 3. Target Users

### 3.1 Primary Persona: Solo Content Rewards Clipper

**Name:** Raka (Solo Clipper & Creator)
**Role:** Kreator konten short-form yang mengikuti banyak campaign *Content Rewards* (TikTok & YouTube Shorts).
**Demographics:** Usia 19-32 tahun, terbiasa mengoperasikan browser dan aplikasi TikTok/YouTube Studio, ingin hasil cepat tanpa harus ahli software editing kompleks setiap kali membuat variasi.

| Attribute | Detail |
| :--- | :--- |
| **Goals** | Menghasilkan 5-10 variasi clip berkualitas tinggi per campaign dengan cepat, mematuhi seluruh aturan brief, tahu persis kapan dan bagaimana cara upload agar peluang viral maksimal. |
| **Pain Points** | Capek memotong video mentah secara manual, bingung memilih hook yang cocok untuk audiens negara/usia tertentu, sering lupa mengecilkan/mute suara asli sebelum ditambah musik TikTok, dan ingin revisi 1 video saja tanpa mengulang semuanya. |
| **Current Workflow** | Baca PDF brief -> potong manual di CapCut/Premiere -> buat subtitle manual -> tebak jam tayang dan hashtag -> export satu per satu. |
| **Tech Proficiency** | Menengah (mampu menyalin API Key Gemini/OpenAI/Groq ke halaman pengaturan lokal). |

### 3.2 Secondary Persona: Micro Clipping Agency Operator

**Name:** Dinda (Campaign Operator)
**Role:** Pengelola beberapa akun TikTok & YouTube untuk berbagai target market (Indonesia, US, Global).

| Attribute | Detail |
| :--- | :--- |
| **Goals** | Memproduksi batch konten terstandar per campaign, membandingkan skor viral tiap variasi, menyaring clip terbaik, dan mengunduh paket ZIP lengkap (video + playbook + cover + subtitle) untuk dibagikan ke uploader. |
| **Pain Points** | Konsistensi kualitas antar video tidak seragam, pencatatan caption/tag/jam tayang terpisah-pisah di catatan manual. |
| **Tech Proficiency** | Menengah sampai mahir. |

### 3.3 Anti-Personas (NOT Building For in v1.0)

- **Studio Film / VFX Profesional:** Aplikasi ini tidak menggantikan NLE sinematik berbasis keyframe 3D kompleks (After Effects / DaVinci Resolve Fusion).
- **SaaS Multi-Tenant Publik Berbayar (Cloud Hosting):** Versi v1.0 difokuskan untuk eksekusi **lokal di PC/Laptop user** (gratis biaya server render), bukan platform SaaS multi-tenant skala ribuan pengguna bersamaan.

---

## 4. Proposed Solution & Locked Technical Architecture

### 4.1 Solution Overview

Sistem terdiri dari dua lapisan ringan yang berjalan di mesin lokal user:
1. **Frontend Studio (`Nuxt 3 / Vue 3`)**: Antarmuka studio responsif (desktop untuk produksi & mobile-friendly untuk preview/download) untuk mengelola API Key BYOK, Campaign, Brief, Raw Video, Parameter Targeting, Monitoring Render Live, Review Viral Score + Playbook + Safe-Zone Player, Prompt Re-Editor per Video, dan Export.
2. **Backend API & Local Render Worker (`Express.js + TypeScript + Local FFmpeg`)**: Mengelola autentikasi lokal, enkripsi AES-256-GCM untuk API Key BYOK, parsing `.doc/.docx/.pdf`, manajemen file media lokal, integrasi BYOK LLM & Speech-to-Text, persistent job queue lokal, rendering deterministik via **FFmpeg** (terverifikasi `v8.1.2-full_build` lokal), serta streaming download ZIP.

### 4.2 Core Feature Matrix (MoSCoW Prioritization)

| # | Feature Module | Priority | Description |
| :-: | :--- | :---: | :--- |
| 1 | **Local Auth & Workspace Guard** | `P0 (Must)` | Login aman + JWT/Session lokal untuk melindungi halaman studio dan brankas API Key. |
| 2 | **BYOK AI API Key Manager & System Doctor** | `P0 (Must)` | Input & enkripsi API Key (Gemini, OpenAI, Claude, OpenRouter, Groq Whisper), tombol Test Connection, estimasi token, dan cek kesiapan FFmpeg/FFprobe lokal. |
| 3 | **Campaign & Brief Document Parser** | `P0 (Must)` | CRUD Campaign, upload brief `.pdf`/`.docx`/`.doc`/teks, ekstraksi AI ke aturan terstruktur (Do's, Don'ts, CTA, Tag wajib, Durasi) yang dapat disunting user. |
| 4 | **Raw Video, Supporting Assets & Chunked Transcript** | `P0 (Must)` | Chunked upload video mentah + supporting assets (logo/watermark PNG, outro, B-roll), FFprobe + Audio Diagnostic, auto-chunking audio (<=20MB/chunk) untuk video panjang >1 jam ke STT, dan silence detection. |
| 5 | **Target Audience Matrix, Framing & Saved Profiles** | `P0 (Must)` | Parameter target lengkap + 3 Mode Framing 16:9->9:16 (*Center Crop*, *Fit-Width Blurred BG*, *Split-Screen*), Mode Batch (*Distinct Moments <=30% overlap* vs *A/B Hook Test*), dan simpan/muat Profil Target Audiens reusable. |
| 6 | **Multi-Variant AI Auto-Editor (EDL + FFmpeg + Bundled Fonts)** | `P0 (Must)` | AI Director menyusun banyak EDL JSON berbeda; Worker lokal merender batch MP4 9:16/16:9 dengan progress live (SSE), bundled local fonts Windows, safe-zone caption, watermark/outro overlay, hook banner, dan audio control. |
| 7 | **Viral Score, Impact Prediction & Critique** | `P0 (Must)` | Skor 0-100 dalam 6 dimensi + Brief Compliance Checklist + Narasi dampak upload + Kritik spesifik ber-timestamp dengan tombol 1-klik kirim ke prompt regenerate. |
| 8 | **Upload Playbook Generator** | `P0 (Must)` | Panduan siap pakai per video: strategi backsound/trending sound TikTok & YT, 3 judul A/B, caption/deskripsi, hashtag tiered, jam tayang optimal lintas country/timezone/usia, pinned comment, cover frame. |
| 9 | **Iterative Prompt Re-Editor & Versioning** | `P0 (Must)` | Edit ulang 1 video spesifik lewat prompt natural atau Quick-Action Presets lapangan (mute 0%, ducking 15-30%, normalize, cut hook, tighten silence, geser safe-zone, edit typo subtitle) + riwayat `v1..vN` & rollback. |
| 10 | **Single & Bulk Streaming ZIP Export** | `P0 (Must)` | Unduh satuan (`.mp4` + playbook + `.srt` + `cover.jpg`) atau unduh keseluruhan sekaligus dalam arsip ZIP terstruktur anti-OOM. |
| 11 | **Safe-Zone Preview Overlay** | `P0 (Must)` | Toggle simulasi tata letak tombol & caption TikTok / YouTube Shorts langsung di atas video player. |
| 12 | **Dynamic Master Data Management** | `P1 (Should)` | CRUD data master (Country presets, Age groups, Editing styles, Quick prompt presets) di database agar bebas hardcode. |
| 13 | **Reference Video Style Cloner (`reelmimic`)** | `P2 (Could / V2)` | Kloning pacing & ritme cut dari video referensi kompetitor viral. |
| 14 | **Visual Timeline Editor (`openmotion`)** | `P2 (Could / V2)` | Editor multi-track manual di browser sebagai pelengkap prompt re-editor. |

### 4.3 Locked Architecture & Tech Stack (Confirmed by Owner)

| Component | Technology Choice | Rationale |
| :--- | :--- | :--- |
| **Frontend Framework** | `Nuxt 3 / Vue 3` (TypeScript, SPA Studio Mode) | Ringan, startup cepat di lokal, reaktif untuk player video, SSE progress, dan formulir kompleks. |
| **State Management** | `Pinia` (Client State) + `TanStack Vue Query` (Server State) | Pemisahan bersih antara state editor/UI lokal dengan cache API & sinkronisasi status render. |
| **UI Component System** | `Tailwind CSS` + `Shadcn Vue` (Radix Vue / Reka UI) | Aksesibilitas WCAG AA bawaan, ringan, mudah dikustomisasi mengikuti Design DNA studio. |
| **Motion & Micro-UI** | `Vue Transition` + `@vueuse/motion` / `motion` | Transisi halus pada panel editor, gauge skor viral, dan status batch tanpa membebani CPU lokal. |
| **Backend Server** | `Express.js` (Node.js v24 + TypeScript) | Modular, ringan, kontrol penuh atas file streaming, chunked upload, SSE, dan proses child FFmpeg. |
| **Database & ORM** | `SQLite` (Default Lokal Zero-Config) + `Prisma ORM` | Tanpa perlu install server DB terpisah di lokal; mudah dimigrasi ke PostgreSQL jika suatu saat pindah ke VPS. |
| **Job Queue & Concurrency** | `Persistent Local Job Queue` (berbasis tabel SQLite + Worker Pool konfirmasi concurrency 1-2 job) | Bebas ketergantungan Docker/Redis di PC lokal, tahan restart, dan melindungi CPU/RAM dari overload saat render paralel. |
| **Video & Audio Engine** | `Local FFmpeg 8.1.2` + `FFprobe` + `ASS/HyperFrames Subtitle Engine` | 100% gratis tanpa biaya token render per detik, deterministik, presisi milidetik untuk cut, crop, caption, dan audio ducking/mute. |
| **Document Parsing** | `pdf-parse` (`.pdf`), `mammoth` (`.docx`), extractor fallback (`.doc`), plus AI vision fallback opsional untuk PDF scan | Menangani seluruh format dokumen brief yang umum dikirim owner Content Rewards. |
| **AI Gateway (BYOK)** | Modular Provider Adapters: **Google Gemini**, **OpenAI**, **Anthropic Claude**, **OpenRouter** (Brain/EDL/Scorer) + **Groq Whisper / OpenAI Whisper / Deepgram** (Word-Level STT) | Fleksibel memakai API key apa pun yang dimiliki user; validasi respons ketat memakai **Zod**. |
| **Authentication & Crypto** | Local Auth (`Argon2`/`bcryptjs` + `HttpOnly JWT Cookie` + RBAC) + `Node crypto AES-256-GCM` | Mematuhi Mandatory Auth Policy dan memastikan API Key BYOK tersimpan terenkripsi di disk lokal. |
| **Bulk Archive Engine** | `archiver` (Node.js Streaming ZIP) | Membungkus banyak video + playbook langsung ke HTTP response stream tanpa memakan RAM besar. |

### 4.4 End-to-End User Flow

```text
[1. Setup Awal]
Login Lokal -> Cek System Doctor (FFmpeg OK) -> Tempel BYOK API Key -> Test Connection OK
      |
      v
[2. Buat Campaign & Input Bahan]
Create Campaign -> Upload Brief (.pdf/.docx/.doc/teks) -> AI Ekstrak Rulebook (Do's/Don'ts/CTA) -> User Review & Confirm
                -> Upload Raw Video (Chunked) -> FFprobe + Word-Level Transcript + Silence Map
      |
      v
[3. Konfigurasi Target & Generate Multi-Varian]
Set Parameter (Platform, Country, Usia, Persona, Kontroversi, Hook, Emosi, Gaya Edit, Audio Mode, Jumlah Variasi)
-> Cek Estimasi Token -> Klik "Generate Batch"
-> Worker Lokal (SSE Live Progress): Plan N EDL JSON -> Render N Video MP4 -> Hitung Viral Score + Playbook + Kritik
      |
      v
[4. Review Hasil, Impact & Prompt Re-Editor]
Bandingkan Variasi (Urut Skor Tertinggi) -> Putar Video dengan Toggle Safe-Zone TikTok/YT Shorts
-> Baca Upload Playbook (Musik/Sound, Judul, Caption, Tag, Jam Tayang, Pinned Comment)
-> Baca Projected Impact & Kritik Spesifik
-> (Opsional) Pilih 1 Video -> Ketik Prompt / Klik Preset ("Mute/Kecilkan Audio Asli 15% untuk Sound TikTok") / Klik "Terapkan Kritik"
   -> AI Patch EDL JSON -> Render Versi v2 -> Bandingkan v1 vs v2 (Skor & Video) -> Pilih Versi Final
      |
      v
[5. Export & Download]
Download Satuan (.mp4 + playbook + .srt + cover)  ATAU  Download Keseluruhan (Streaming Bulk ZIP Terstruktur)
```

### 4.5 High-Level Screen Overview (Detail ASCII Wireframe di M3)

1. **Screen 1 - Login & Workspace Setup (`/login`, `/settings/api-keys`)**: Form login bersih, kartu status *System Doctor* (FFmpeg/FFprobe/Storage), formulir BYOK API Key per peran (AI Director vs Speech-to-Text), tombol *Test Connection*, dan pengelola *Master Presets*.
2. **Screen 2 - Campaign Dashboard (`/campaigns`)**: Ringkasan campaign aktif, batas waktu, jumlah batch/clip ter-generate, status kepatuhan brief, dan tombol buat campaign baru.
3. **Screen 3 - Campaign Studio: Brief, Media & Target Configurator (`/campaigns/:id/studio`)**: 3 langkah berurutan dalam satu workspace terpadu: (A) Upload & Review Brief Rulebook, (B) Upload Raw Video & Inspeksi Transkrip, (C) Panel Target Audience & Viral Matrix + Estimasi Token + Tombol Generate Batch.
4. **Screen 4 - Multi-Variant Results & Comparison Board (`/campaigns/:id/batches/:batchId`)**: Progress bar live per clip saat rendering, grid kartu hasil terurut dari Viral Score tertinggi, badge *Brief Compliance* (`PASS`/`WARN`/`FAIL`), dan tombol aksi cepat *Inspeksi*, *Download*, atau *Bulk ZIP*.
5. **Screen 5 - Clip Inspector, Upload Playbook & Prompt Re-Editor (`/clips/:clipId`)**: Tata letak 2 kolom presisi:
   - **Kolom Kiri:** Video Preview Player (dengan toggle *Safe-Zone Overlay TikTok / YouTube Shorts*), pemilih versi (`v1`, `v2`, `v3`), perbandingan skor sebelum/sesudah, dan tombol Download Satuan.
   - **Kolom Kanan (Tab Terstruktur):**
     - Tab 1: **Skor Viral, Dampak & Kritik** (6 dimensi skor, checklist brief, proyeksi dampak audiens, daftar kritik ber-timestamp + tombol *"Kirim ke Prompt"*).
     - Tab 2: **Upload Playbook** (instruksi audio/musik trending, 3 opsi judul, caption, hashtag tiered, jam tayang optimal + alasan, pinned comment, cover frame, tombol *Copy All*).
     - Tab 3: **Edit Ulang / Regenerate Prompt** (kotak prompt bebas, chip *Quick-Action Presets Lapangan*, editor typo subtitle inline, preview diff EDL, dan tombol *Regenerate Versi Baru*).

---

## 5. Scope Definition

### 5.1 In Scope (MVP v1.0)

- Autentikasi lokal & enkripsi brankas BYOK API Key (AES-256-GCM).
- Manajemen Campaign + parser dokumen brief `.pdf`, `.docx`, `.doc`, dan teks mentah.
- Chunked upload video mentah lokal + metadata FFprobe + word-level transcription (via BYOK STT) + silence detection.
- Konfigurasi lengkap Target Audience & Viral Matrix (Country, Usia, Bahasa, Gender, Persona/Niche, Kontroversi, Hook, Emosi, KPI, Platform, Editing Style, Caption Style, Mode Audio Awal, Batch Count).
- Multi-variant EDL generation & rendering video lokal via FFmpeg (cut, concat, smart 9:16 crop, audio normalize/duck/mute, animated safe-zone subtitles, hook banner, cover extraction).
- Viral Score Breakdown (6 dimensi) + Brief Compliance Check + Projected Upload Impact + Actionable Critique.
- Upload Playbook lengkap (strategi backsound/trending sound TikTok & YT, judul, caption, tag, jam tayang optimal per country/timezone/usia, pinned comment).
- Iterative Prompt Re-Editor spesifik per video + Quick-Action Presets lapangan + Inline Subtitle Editor + Clip Versioning (`v1..vN`) & Rollback.
- Video Preview Player dengan Safe-Zone Overlay TikTok & YouTube Shorts.
- Export satuan dan Bulk Streaming ZIP terstruktur.
- Master data dinamis (Country, Age Group, Editing Style, Prompt Presets) tanpa hardcode.

### 5.2 Out of Scope (Not in v1.0)

- Auto-publish langsung ke API TikTok/YouTube (memerlukan verifikasi aplikasi berbayar & pembatasan OAuth ketat; v1.0 berfokus pada hasil video + Playbook siap upload manual agar aman dari pembatasan akun).
- Cloud multi-tenant SaaS hosting, payment gateway berlangganan, atau GPU AI video generation berat (Sora/Veo/Wan2.1 character swap).
- Timeline NLE multi-track manual penuh di browser (direncanakan untuk V2 via `openmotion`).

### 5.3 Future Considerations (Phase 2 / V2 Backlog)

- Kloning ritme cut & struktur pacing dari video kompetitor viral (`reelmimic`).
- Visual Timeline Editor multi-track di browser (`openmotion`).
- Auto face-tracking & active-speaker crop berbasis Computer Vision lokal (`ml-vision`).
- Anotasi langsung di atas frame video & Brand Asset Kit reusable (`motlab` + `motlab-assets`).
- Ekspor kalender konten & laporan performa campaign ke `.xlsx` (`excel-export`).
- Migrasi opsional ke PostgreSQL + Redis untuk mode VPS tim multi-user.

---

## 6. User Stories & Acceptance Criteria

### Epic 1: Local Auth, System Preflight & BYOK API Key Manager

#### Story 1.1: Manajemen API Key BYOK Terenkripsi
**As a** kreator konten,
**I want to** menempelkan API Key AI milik saya sendiri (LLM & Transcriber) dan menguji koneksinya,
**So that** saya dapat menjalankan seluruh proses analisis brief, scoring, dan auto-editing tanpa berlangganan SaaS tambahan dan key saya tetap aman.

**Priority:** `P0` | **Milestone:** `M4`

**Acceptance Criteria:**
- [ ] **Given** user sudah login dan membuka `/settings/api-keys`, **When** user memilih provider (misal Google Gemini / OpenAI / Groq), menempelkan API Key, dan menekan *Simpan*, **Then** API Key dienkripsi dengan `AES-256-GCM` sebelum disimpan ke SQLite dan antarmuka hanya menampilkan versi ter-masking (`AIza...9x2k`).
- [ ] **Given** API Key telah tersimpan, **When** user menekan *Test Connection*, **Then** sistem melakukan panggilan ping ringan ke provider terkait dan menampilkan status *Terhubung* (beserta daftar model aktif) atau pesan error human-friendly bila key tidak valid/kuota habis.
- [ ] **Given** user mengakses halaman Studio, **When** sistem memeriksa environment lokal, **Then** indikator *System Doctor* menampilkan status `FFmpeg`, `FFprobe`, dan sisa ruang penyimpanan lokal secara jelas.

**Edge Cases:**
- [ ] Apa yang terjadi jika user belum memasang API Key STT (Whisper) tetapi sudah memasang Gemini? Sistem memberi pilihan fallback (misal Gemini native audio understanding untuk video pendek atau panduan cepat mendaftar Groq Whisper gratis).
- [ ] API Key tidak pernah dikirim ulang dalam bentuk plaintext pada response JSON API maupun ditulis ke file log server.

---

### Epic 2: Campaign, Brief Document Parser & Raw Media Ingestion

#### Story 2.1: Upload & Ekstraksi Terstruktur Dokumen Brief (`.doc/.docx/.pdf`)
**As a** clipper Content Rewards,
**I want to** mengunggah file brief campaign dalam format `.pdf`, `.docx`, atau `.doc` dari pemilik campaign,
**So that** sistem otomatis mengekstrak seluruh aturan wajib dan larangan campaign tanpa saya catat manual.

**Priority:** `P0` | **Milestone:** `M5`

**Acceptance Criteria:**
- [ ] **Given** user berada di dalam sebuah campaign, **When** user mengunggah file `.pdf`, `.docx`, atau `.doc` (atau menempelkan teks brief), **Then** backend mengekstrak teks mentah dan memanggil BYOK LLM (tervalidasi Zod) untuk menghasilkan **Brief Rulebook** berisi: tujuan campaign, platform target, rentang durasi wajib, elemen wajib (CTA, hashtag wajib, mention, disclosure), larangan keras (*Don'ts*), dan tone brand.
- [ ] **Given** Brief Rulebook telah diekstrak, **When** user menemukan 1 poin syarat yang kurang tepat, **Then** user dapat menyunting, menambah, atau menghapus poin aturan tersebut sebelum menyimpannya sebagai brief aktif.

**Edge Cases:**
- [ ] Jika file `.pdf` berupa hasil scan gambar (teks kosong saat diekstrak `pdf-parse`), sistem mendeteksi teks kosong dan menawarkan fallback: ekstraksi via multimodal vision LLM (jika provider mendukung) atau input paste teks manual.
- [ ] File korup atau ekstensi di luar whitelist ditolak dengan pesan validasi yang jelas.

#### Story 2.2: Upload Video Mentah, Supporting Assets, Audio Diagnostic & Auto-Chunked Transcription
**As a** clipper,
**I want to** mengunggah video mentah (termasuk rekaman panjang >1 jam) beserta asset tambahan campaign (logo/watermark PNG, outro, B-roll) dan mendapatkan transkrip ber-timestamp plus diagnosa audio otomatis,
**So that** AI tidak pernah gagal karena batas ukuran API Whisper dan dapat menempelkan logo/watermark wajib brief sekaligus memberi saran mode audio terbaik.

**Priority:** `P0` | **Milestone:** `M5`

**Acceptance Criteria:**
- [ ] **Given** user mengunggah video mentah (`.mp4`/`.mov`/`.mkv`/`.webm`), **When** upload selesai via chunked upload, **Then** sistem menjalankan `ffprobe` (durasi, resolusi, FPS, codec audio, loudness LUFS, ada/tidaknya track audio), menampilkan **Audio Diagnostic Card** (rekomendasi otomatis *Original*, *Ducking 15-30%*, atau *Mute 0%*), dan mendeteksi *silence intervals*.
- [ ] **Given** video mentah berdurasi panjang sehingga ekstrak audio melebihi `20 MB` (batas aman API Groq/OpenAI Whisper 25 MB), **When** proses transkripsi berjalan, **Then** sistem otomatis memecah audio menjadi segmen <=10 menit (overlap 2 detik), mentranskrip berurutan, lalu menggabungkan kembali *word-level timestamps* secara mulus tanpa duplikasi kata.
- [ ] **Given** pemilik campaign memberikan logo/watermark PNG transparan, bumper outro, atau video B-roll terpisah, **When** user mengunggahnya sebagai *Supporting Asset* (`asset_type: watermark | outro | broll`), **Then** asset tersebut terdaftar di campaign dan dapat dipilih untuk dirender otomatis melalui EDL.
- [ ] **Given** video mentah tidak memiliki dialog (murni visual/B-roll), **When** transkripsi menghasilkan teks kosong, **Then** sistem tidak gagal, melainkan menandai mode *Visual-Only / B-Roll* dan menggunakan deteksi perubahan adegan (*scene detection*) sebagai dasar pemotongan.

---

### Epic 3: Target Audience Matrix & Multi-Variant AI Auto-Editor

#### Story 3.1: Konfigurasi Strategi Viral & Generate Batch Multi-Varian
**As a** kreator,
**I want to** mengatur target audiens dan strategi viral secara rinci lalu meminta AI membuat beberapa variasi editan sekaligus,
**So that** saya bisa membandingkan pendekatan mana yang paling berpeluang viral sesuai brief.

**Priority:** `P0` | **Milestone:** `M6`

**Acceptance Criteria:**
- [ ] **Given** Brief Rulebook dan Video Mentah sudah siap, **When** user membuka panel konfigurasi generate, **Then** user dapat memilih seluruh parameter berikut (diambil dari master data dinamis + opsi kustom):
  1. **Platform & Rasio:** TikTok (9:16), YouTube Shorts (9:16), YouTube Long (16:9).
  2. **Demografi & Wilayah:** Country/Region (ID, US, UK, MY, SG, Global, dll.), Bahasa & Gaya Bahasa, Rentang Usia (13-17, 18-24, 25-34, 35-44, 45+), Gender Focus.
  3. **Personalisasi & Psikologi Viral:** Persona/Niche audiens, Tingkat Kontroversi/Polarisasi (*Aman/Edukasi*, *Opini Tegas*, *Hot Take*, *Debat Terkendali - Policy Safe*), Tipe Hook 3 Detik Pertama (*Curiosity Gap*, *Bold Claim*, *Pattern Interrupt*, *Pain Point*, *Storytelling*, *Myth-Busting*, *Listicle*), Pemicu Emosi Utama, dan Primary KPI Goal (*Watch-Time/Loop*, *Comments/Debate*, *Shares/Saves*, *Conversion/Click*).
  4. **Gaya Produksi, Framing, Multi-Video & Anti-Cut Ending:** Editing Style/Pacing (*Fast-Cut Retention*, *Clean Talking-Head*, *Cinematic Story*, *Podcast Highlight*), **Mode Framing 16:9 -> 9:16** (*Center Crop*, *Fit-Width + Blurred Background*, *Split-Screen*, *Smart Auto-Track 9:16*), Gaya Caption/Subtitle (*Hormozi Bold*, *Clean Minimal*, *Bilingual*, *Off*), Mode Audio Awal (*Original 100% Normalized*, *Original Ducking 20%*, *Mute Total 0%*), **Mode Diversifikasi Batch** (*Distinct Moments* vs *A/B Hook Test*), **Distribusi Multi-Raw-Video** (seluruh video mentah yang diunggah pada campaign didistribusikan otomatis lintas variasi agar tidak hanya memecah 1 video pertama), **Mode Penyelesaian Video (`clipEndingMode`)** (*Tuntas di Akhir Kalimat / Anti-Terpotong* dengan *Speech Boundary Snapper* pada tanda baca & jeda bicara, *Video Utuh Full Tanpa Potong Akhir*, atau *Seri Bersambung Part 1 -> Part 2* lengkap dengan teaser CTA), **Kunci Bahasa Target Negara** (otomatis mengunci 100% teks layar Hook/CTA/Judul/Caption/Hashtag ke Bahasa Inggris/Target saat wilayah selain `ID` dipilih agar algoritma TikTok/YouTube luar negeri tidak tercampur sinyal bahasa Indonesia), serta **Jumlah Variasi** (1-10 clip).
  5. **Profil Preset Target Audiens Reusable:** User dapat menyimpan kombinasi parameter target di atas sebagai *Target Profile* (misal `"Akun ID Gen-Z Santai"`, `"Akun US Finance Hot-Take"`) dan memuat ulang dalam 1 klik untuk campaign berikutnya.
- [ ] **Given** parameter lengkap dipilih, **When** user menekan *Generate Batch*, **Then** sistem menampilkan estimasi token API terlebih dahulu, lalu menjalankan queue worker lokal yang memancarkan progress real-time via SSE untuk setiap clip (*Planning EDL -> Cutting -> Audio Mixing -> Subtitles -> Scoring -> Done*).
- [ ] **Given** 1 dari 5 clip gagal karena timeout/rate-limit API, **When** batch selesai diproses, **Then** 4 clip yang berhasil tetap tersimpan utuh dan clip yang gagal memiliki tombol *Retry Clip Ini* tanpa mengulang keseluruhan batch.

---

### Epic 4: Viral Score, Impact Analysis, Critique & Upload Playbook

#### Story 4.1: Evaluasi Skor Viral, Prediksi Dampak, Kritik & Petunjuk Cara Upload
**As a** kreator,
**I want to** melihat skor viral, penjelasan dampak upload, kritik spesifik, dan petunjuk lengkap cara upload untuk setiap video hasil generate,
**So that** saya tahu apakah video sudah layak tayang atau bagian spesifik mana yang perlu diperbaiki dulu sebelum di-upload.

**Priority:** `P0` | **Milestone:** `M7`

**Acceptance Criteria:**
- [ ] **Given** sebuah clip selesai dirender, **When** user membuka *Clip Inspector*, **Then** sistem menampilkan **Viral Score Total (0-100)** beserta rincian 6 sub-skor: *Hook Strength (0-3s)*, *Retention & Pacing*, *Brief Compliance* (daftar syarat Pass/Warn/Fail), *Target Audience Fit*, *Engagement/Share Trigger*, dan *Audio & Safe-Zone Health*.
- [ ] **Given** user membuka tab **Upload Playbook**, **Then** sistem menampilkan panduan siap eksekusi yang 100% selaras dengan Country, Usia, Platform, dan Mode Audio clip tersebut:
  - **Strategi Backsound/Musik:** Rekomendasi vibe/genre/BPM + instruksi volume eksak saat upload di aplikasi (misal: *"Video ini ber-audio asli 15%; di TikTok pilih Trending Sound kategori [X] dan atur Original Sound 15% + Added Sound 85%"* atau *"Audio asli di-mute 0%; tambahkan Trending Sound 100%"*).
  - **Judul / Cover Text:** 3 opsi A/B.
  - **Caption / Deskripsi:** Mengikuti gaya bahasa target + otomatis memuat mention/CTA/disclosure wajib brief.
  - **Hashtag / Tag:** Dikelompokkan menjadi *Mandatory Campaign Tags*, *Niche Tags*, dan *Broad Discovery Tags*.
  - **Jam Tayang Optimal:** Rentang jam & hari terbaik dalam zona waktu target Country + penjelasan berbasis kebiasaan kelompok usia.
  - **Engagement Booster:** 2 ide *Pinned Comment* pemicu interaksi + frame cover rekomendasi.
- [ ] **Given** user membuka panel **Dampak & Kritik**, **Then** sistem menyajikan narasi *Projected Upload Impact* dan daftar *Actionable Critique* berbasis timestamp di mana setiap item kritik memiliki tombol **1-Klik "Perbaiki dengan Prompt"**.
- [ ] **Given** user memutar preview video, **When** user mengaktifkan toggle **Safe-Zone Overlay (TikTok / YouTube Shorts)**, **Then** overlay transparan mengikuti tata letak aplikasi HP aktual 2026:
  - **TikTok (9:16):** Tab atas tipis (`Teman | Mengikuti | Saran` + Search, `~9%`), rail aksi kanan (`Avatar +`, `Heart`, `Comment`, `Bookmark`, `Share`, `Sound Disc`, `~17%-20%` kanan), dan blok metadata bawah kiri (`Efek`, nama kreator, caption 2 baris + hashtag, ticker audio, `~29%` bawah).
  - **YouTube Shorts (9:16):** Pojok kanan atas saja (`Search` + `...`, kiri/tengah atas terbuka bersih), rail aksi kanan (`Heart/Like`, `Comment`, `Simpan`, `Bagikan`, `Remix`, thumbnail audio kotak, `~17%-20%` kanan), dan blok bawah kiri (`Avatar + @Handle + tombol Subscribe putih` + judul 1 baris, `~22%` bawah).

---

### Epic 5: Iterative Prompt Re-Editor (Regenerate per Video) & Clip Versioning

#### Story 5.1: Edit Ulang & Regenerate 1 Video Spesifik dengan Prompt Penyesuaian
**As a** kreator,
**I want to** mengedit ulang hanya 1 video tertentu menggunakan prompt bahasa alami atau tombol cepat lapangan (seperti mute/mengecilkan audio asli untuk diganti musik TikTok/YouTube),
**So that** saya bisa memperbaiki kekurangan dari hasil review/kritik secara presisi tanpa membuang hasil editan lain yang sudah bagus.

**Priority:** `P0` | **Milestone:** `M8`

**Acceptance Criteria:**
- [ ] **Given** user membuka clip versi `v1`, **When** user mengetik prompt penyesuaian (contoh: *"suara audio asli belum sesuai brief, tolong mute total atau kecilkan ke 15% karena akan diganti sound musik di TikTok, dan naikkan subtitle supaya tidak ketutup caption"*), **Then** AI menerjemahkan prompt menjadi **EDL Patch JSON** yang hanya memodifikasi properti terkait, me-render versi baru (`v2`), dan menjalankan ulang scoring + update instruksi audio di Upload Playbook secara otomatis!
- [ ] **Given** user ingin revisi cepat tanpa mengetik panjang, **Then** tersedia **Quick-Action Presets Lapangan** yang dapat diklik (tunggal maupun kombinasi):
  - *Mute Audio Asli (0%)* (siap ganti sound TikTok/YT),
  - *Kecilkan Audio Asli ke 15% / 30%* (ducking untuk latar sound trending),
  - *Normalize & Clean Vokal Asli*,
  - *Potong 2 Detik Awal / Langsung ke Punchline*,
  - *Perketat Semua Jeda Hening (Fast Jump-Cut)*,
  - *Naikkan Posisi Subtitle ke Safe-Zone*,
  - *Perbesar / Ubah Gaya Subtitle*,
  - *Zoom-in 115% / Re-frame 9:16*,
  - *Sisipkan CTA / Watermark / Disclaimer Wajib Brief*.
- [ ] **Given** terdapat typo kata pada subtitle, **When** user membuka **Inline Subtitle Editor**, **Then** user dapat menyunting teks kata per kata secara langsung dan merender ulang tanpa perlu menebak lewat prompt.
- [ ] **Given** clip memiliki beberapa versi (`v1`, `v2`, `v3`), **When** user membandingkan versi, **Then** user dapat melihat perbandingan video & delta skor viral (*Before vs After*) serta memilih versi mana pun sebagai *Final Version* atau melakukan *Rollback*.

---

### Epic 6: Export & Download (Single & Bulk Streaming ZIP)

#### Story 6.1: Download Satuan & Download Keseluruhan Sekaligus
**As a** kreator,
**I want to** mengunduh video satu per satu beserta playbook-nya, atau mengunduh semua video final sekaligus dalam satu file ZIP rapi,
**So that** saya bisa langsung memindahkan file ke HP atau membagikannya ke tim uploader dengan cepat.

**Priority:** `P0` | **Milestone:** `M9`

**Acceptance Criteria:**
- [ ] **Given** user memilih 1 clip yang sudah final, **When** user menekan *Download Video*, **Then** browser mengunduh `.mp4` (H.264 + AAC yuv420p, kompatibel penuh di iOS/Android/TikTok/YouTube) dan user juga dapat mengunduh `upload-playbook.txt`, `subtitles.srt`, `cover.jpg`, atau menekan *Copy All Playbook*.
- [ ] **Given** user berada di halaman hasil batch, **When** user menekan *Download Semua (ZIP)* (atau memilih filter seperti *Hanya Final* / *Score >= 80* / pilihan manual), **Then** backend men-stream file ZIP terstruktur (`00-RINGKASAN-CAMPAIGN-DAN-JADWAL-UPLOAD.md` + folder per clip berisi video, playbook, `.srt`, dan `cover.jpg`) tanpa menyebabkan lonjakan RAM (*streaming archiver*).

---

### Epic 7: Storage Maintenance, Lifecycle Retention & Content Hygiene Center (`M18`)

#### Story 7.1: Pemantauan Kapasitas Disk, Peringatan Klip Menganggur >= 30 Hari & Pembersihan Aman
**As a** kreator lokal yang memproduksi banyak batch video,
**I want to** memiliki 1 menu khusus pemeliharaan penyimpanan yang memberi insight kapasitas disk, memperingatkan konten yang >= 30 hari belum dicek maupun dijadwalkan upload, serta menyediakan opsi Arsip Ringan / Pin / Snooze / Hapus Aman,
**So that** disk laptop tidak menumpuk oleh file MP4 mati tanpa kehilangan riwayat Skor Viral, Upload Playbook, Kalender, dan Laporan Excel.

**Priority:** `P1 (V2 Production)` | **Milestone:** `M18`

**Acceptance Criteria (9 Skenario Lapangan Terverifikasi):**
- [ ] **Given** klip hasil generate tidak pernah dibuka (`lastInspectedAt`), belum diunduh (`downloadCount`), dan belum dijadwalkan (`unscheduled`) melewati ambang peringatan dini (default `14 hari`) atau ambang kritis (default `30 hari`), **When** user membuka studio, **Then** badge angka notifikasi tampil pada menu **Maintenance** di sidebar + banner pengingat di Dashboard `/campaigns`, dan tab *Perlu Keputusan* di `/maintenance` menampilkan alasan, usia hari, ukuran MB, serta tombol aksi **Cek**, **Jadwalkan**, **Lindungi (Pin)**, **Snooze 30 Hari**, **Arsip Ringan (Hapus MP4)**, dan **Hapus Permanen**.
- [ ] **Given** klip sudah berstatus **Sudah Tayang (`published`)**, **When** user memilih **Arsip Ringan (`prune-media`)**, **Then** hanya berkas fisik besar (`.mp4`, `.ass`, `.srt`) yang dihapus untuk menghemat ~98% disk, sementara `cover.jpg`, Skor Viral, Upload Playbook, jadwal Kalender, dan Laporan Excel tetap utuh 100%.
- [ ] **Given** terdapat versi revisi lama non-aktif (`v1`, `v2`), video mentah raksasa di `storage/uploads/` dari campaign kedaluwarsa/selesai, atau file temp/orphan/render gagal, **When** user meninjau tab terkait di `/maintenance`, **Then** tersedia aksi 1-klik dengan modal **Dry-Run Preview MB** (kebijakan **Zero Silent Auto-Delete**: tidak ada penghapusan diam-diam tanpa persetujuan user), blokir otomatis HTTP `409` saat ada render berjalan, kebijakan retensi dinamis di tabel `master_presets` (`retention_policy`), serta audit trail di tabel `storage_cleanup_logs`.

---

### Epic 8: AI Multimodal Cinema Director, Precision Subtitle Sync, Multi-Persona Critic Council, Algorithm Autopsy & Generative B-Roll Roadmap (`M19`-`M23`)

#### Story 8.1: Multi-Video Cinema Remix 100% Gratis (Gemini Vision + FFmpeg 8.1.2 Cinema VFX + Edit Model BYOK) (`M19`)
**As a** kreator konten,
**I want to** menggabungkan momen-momen terbaik dari banyak video mentah (Video 1 + Video 2 + Video 3) menjadi 1 film pendek baru bergaya sinematik dengan transisi halus, color grading, gerak kamera, dan AI yang benar-benar melihat isi visual video secara 100% gratis, serta dapat mengedit nama model API Key tersimpan (seperti `gemini-3.5-flash`) tanpa menempel ulang kunci rahasia,
**So that** hasil editan terasa seperti karya editor film / CapCut AI profesional dan bukan sekadar video mentah ditempel teks.

**Priority:** `P0 (V2 Core Cinema)` | **Milestone:** `M19`

**Acceptance Criteria:**
- [ ] **Given** user memiliki kunci BYOK tersimpan di `/settings/api-keys`, **When** user menekan tombol **Ubah Model**, **Then** user dapat mengganti `defaultModel` (termasuk memilih atau mengetik `gemini-3.5-flash`, `gemini-2.5-flash`, `gemini-2.5-flash-lite`) dan nama penanda tanpa mengubah secret terenkripsi, lalu menguji ketersediaan model lewat tombol **Uji Koneksi**.
- [ ] **Given** user mengunggah `>= 2` video mentah dan memilih mode **`Cinema AI Remix`**, **When** batch dimulai, **Then** sistem otomatis mentranskrip video ber-audio yang belum ditranskrip (`Groq Whisper` / `Gemini STT`), mengekstrak contact-sheet storyboard `3x2` lokal (100% gratis) untuk dikirim ke **Gemini Multimodal Vision AI** (dengan `thinkingBudget: 0` untuk model `2.5-flash` & waterfall otomatis), lalu merakit variasi film pendek yang menggabungkan segmen lintas video (`>= 2` sumber berbeda dalam 1 klip) menggunakan FFmpeg 8.1.2 (`xfade` transitions, `acrossfade` audio, 5 preset Cinema Color Grading, per-segment Speed Ramp `0.6x-1.6x`, dan smooth `zoompan` camera motion).
- [ ] **Given** batch selesai dirender, **When** user melihat halaman Detail Batch, **Then** tampil indikator transparan sumber penyutradaraan (`Disutradarai Gemini Vision AI` vs `Mode Cinema Lokal` beserta alasannya) serta lencana `Remix N Video | M Shot | K Transisi` pada setiap kartu klip.

#### Story 8.2: Precision Subtitle Sync Engine & Smart Anti-Double-Caption Detector (`M20` - 100% Gratis)
**As a** kreator yang sering menerima video mentah campuran (sebagian sudah ada subtitle bawaan / burned-in dari brand, sebagian video musik tanpa dialog, sebagian talking-head polos),
**I want to** memastikan subtitle yang dibuat aplikasi selalu sinkron tepat detik pengucapannya (tidak muncul lebih awal dari `0:00` atau bergeser saat ada `speed`/`xfade`) serta otomatis mendeteksi dan melewati subtitle pada video mentah yang sudah memiliki subtitle bawaan,
**So that** hasil akhir 100% bersih tanpa subtitle muncul prematur, tanpa token titik halusinasi Whisper, dan bebas dari double subtitle yang saling tumpang tindih.

**Priority:** `P0 (V2 Quality Critical)` | **Milestone:** `M20`

**Acceptance Criteria:**
- [ ] **Given** video mentah musik menghasilkan token halusinasi Whisper (seperti `"."`, `"..."`, `"[Music]"`) atau timeline memiliki banyak segmen dengan `speed` dan overlap `xfade`, **When** `ass-subtitle.builder.ts` merakit `subtitles.ass` & `subtitles.srt`, **Then** seluruh token tanda baca murni disaring, pengelompokan kata wajib pecah pada batas segmen dan jeda hening `>= 0.65s`, dan seluruh timestamp dikalkulasi dengan rumus timeline `computeEdlSegmentTimeline()` yang identik dengan FFmpeg renderer (kompensasi `speed` & `xfade`, zero early-start & zero inverted timestamps).
- [ ] **Given** salah satu video mentah sudah memiliki trek subtitle lunak (`ffprobe` stream `subtitle`) atau burned-in subtitle pada piksel video, **When** pemeriksaan otomatis berjalan (1x per video via Gemini Vision di atas contact-sheet `3x2` yang sama, di-cache permanen di `audioDiagnosticJson`) atau user mengaktifkan saklar manual *"Sudah ada subtitle bawaan (jangan timpa)"* di kartu video Studio, **Then** mode default `captionOverlapMode = 'auto_skip_embedded'` otomatis melewati burn-in subtitle hanya untuk segmen video tersebut (sementara segmen video lain yang polos tetap mendapat subtitle sinkron).
- [ ] **Given** Hook Banner dirender di atas video, **Then** teks hook layar bebas dari tag demografi/negara dalam kurung seperti `(Young Creators & Professionals)` atau `(US)`.

#### Story 8.3: HD & YouTube 16:9 Cover Candidate Downloader + Multi-Persona Film Critic Council & Anti-Hallucination Re-Editor (`M21` - 100% Gratis)
**As a** kreator yang ingin mengunduh kandidat cover tajam untuk thumbnail YouTube sekaligus mengasah hasil editan lewat masukan kritikus film legendaris tanpa terjebak AI slop atau halusinasi edit,
**I want to** mengunduh langsung setiap kandidat cover dalam resolusi HD asli maupun format Thumbnail YouTube `1280x720` (16:9), meminta bedah gabungan dari 1-3 lensa kritikus (Perspektif Umum, Matriks Target Audiens, Roger Ebert, Eric Sasono/Adrian J. Pasaribu Cinema Poetica, Pauline Kael, Shandy Gasella, Cine Crib, Tony Zhou, Mark Kermode) di Tab Edit Prompt, serta melihat verifikasi diff perubahan nyata (*Before vs After*) sebelum dan sesudah render ulang,
**So that** setiap thumbnail siap upload ke YouTube Studio dan setiap revisi prompt benar-benar mengeksekusi perubahan nyata di FFmpeg tanpa halusinasi ID media maupun render kloningan sia-sia.

**Priority:** `P0 (V2 Quality & Creator Craft)` | **Milestone:** `M21`

**Acceptance Criteria:**
- [ ] **Given** user memindai 6 kandidat cover di panel *Pemilih Sampul / Cover Terbaik*, **When** user klik tombol **`HD`** atau **`YT 16:9`** pada salah satu kartu kandidat, **Then** backend mengekstrak langsung dari `video.mp4` (`-q:v 2`) dalam resolusi Full HD asli atau Thumbnail YouTube `1280x720` (`fit-blur-bg` 16:9) dengan header `Content-Disposition: attachment`.
- [ ] **Given** user berada di Tab **Edit Prompt** (`/clips/:clipId`), **When** user memilih 1-3 peran kritikus (termasuk kombinasi dua kutub seperti *Roger Ebert + Pauline Kael* atau *Matriks Target + Tony Zhou*) dan menekan **`Minta Kritik & Solusi AI`**, **Then** `critic-council.service.ts` membedah klip berdasarkan fakta EDL aktual (beserta contact-sheet visual saat Gemini Vision aktif) dengan *Engine Capability Manifest* dan aturan anti-slop ketat, menghasilkan kritik per peran, sintesis gabungan, dan 1-klik tombol **`Terapkan Solusi ke Kotak Prompt`**.
- [ ] **Given** user memeriksa atau mengirimkan prompt revisi, **When** `POST /preview-patch` atau `POST /regenerate` berjalan, **Then** `verifyAndDiffEdlPatch()` memvalidasi seluruh `mediaAssetId` & batas durasi terhadap `availableSources[]`, mendukung patch `colorGrade`, `speed`, `transition`, `motion`, & `audio`, menampilkan tabel **Before vs After Diff**, serta memblokir *silent no-op* dengan HTTP `422 PATCH_NO_EFFECTIVE_CHANGE`.

#### Story 8.4: Post-Upload Algorithm Autopsy, Visual/Audio Originality Shield & 70/30 Closed-Loop Campaign Memory (`M22` - 100% Gratis)
**As a** kreator Content Rewards yang mengejar CPM tinggi dari views nyata di TikTok, YouTube Shorts, dan Reels,
**I want to** mengecek skor originalitas anti-duplikat sebelum upload (Visual dHash + Struktur Edit + Sidik Jari Audio + `-map_metadata -1`, bersifat rekomendasi lembut), melakukan autopsi kenapa video yang sudah tayang views-nya sedikit lewat Screenshot Analytics (pre-fill untuk konfirmasi 2 detik) maupun Bulk CSV YouTube Studio, serta membiarkan AI Director belajar otomatis lewat Rolling Campaign Playbook 70/30 (ambang minimal 3-5 video),
**So that** setiap batch berikutnya makin tajam meniru pola pemenang CPM tanpa overfitting pada 1 video anomali dan tanpa terkena filter *Unoriginal Content*.

**Priority:** `P0 (V2 Closed-Loop CPM Engine)` | **Milestone:** `M22`

**Acceptance Criteria:**
- [ ] **Given** sebuah klip selesai dirender FFmpeg (`-map_metadata -1`), **When** `originality-shield.service.ts` berjalan, **Then** sistem menghitung 64-bit Visual dHash Delta + Struktur Edit + Transformasi Audio (`low`/`medium`/`high` risk) beserta saran perbaikan 1-klik ke Edit Prompt tanpa pernah memblokir unduhan MP4.
- [ ] **Given** user mengunggah Screenshot Analytics di Tab **Autopsi** (`/clips/:clipId`), **When** Gemini Vision selesai mengekstrak metrik, **Then** angka dimasukkan ke Form Manual Cepat (*pre-filled*) untuk diverifikasi 2 detik sebelum disimpan ke `clip_performance_logs` dan menghasilkan Autopsi 4 Pilar yang mengkorelasikan titik drop retensi terhadap `Segmen #N` EDL nyata.
- [ ] **Given** user mengimpor CSV YouTube Studio di `/campaigns/:id/studio`, **Then** sistem menjalankan **Bulk Upsert** anti-duplikat berdasarkan `externalVideoId`/judul dan memperbarui `CampaignLearningPlaybook` (3 Winning Hooks, 3 Retention Killers, 3 Active Guardrails dengan ambang `>= 3` video serta rasio 70% Eksploitasi / 30% Eksplorasi untuk `edl-director.service.ts`).

#### Story 8.5: Brief Capability Guard & Radar Insight Fitur Self-Evolving (`/capabilities`) (`M23A` - 100% Gratis)
**As a** pemilik studio Content Rewards yang menghadapi format brief campaign baru yang terus berkembang (musik live, podcast, gaming, produk UGC, trailer),
**I want to** memiliki penjaga otomatis (*Brief Capability Guard*) saat mengunggah file `.pdf`/`.docx`/`.doc`/teks brief yang langsung mencocokkan setiap syarat brief terhadap katalog kapabilitas dokumentasi sistem aktual (`.agents/menu-docs/` + manifest engine), serta mengelola daftar celah/kebutuhan fitur baru pada menu khusus **Radar Kapabilitas & Insight Fitur (`/capabilities`)**,
**So that** saya langsung tahu sebelum produksi apakah sistem sudah 100% siap menangani brief tersebut, menghindari risiko gagal payout, dan memiliki backlog evolusi versi berbasis kebutuhan nyata di lapangan.

**Priority:** `P0 (V2 Self-Evolving Governance)` | **Milestone:** `M23A (Pilar A)`

**Acceptance Criteria:**
- [ ] **Given** user mengunggah atau memindai ulang dokumen brief campaign (`.pdf`, `.docx`, `.doc`, `.txt`, atau paste teks), **When** `brief-capability-guard.service.ts` berjalan, **Then** sistem membaca katalog kapabilitas aktual yang diindeks dari `.agents/menu-docs/README.md` + manifest engine aktif, menghasilkan **Skor Kesiapan Sistem (0-100%)**, mengklasifikasi setiap persyaratan brief ke `supported` / `partial` / `gap` beserta mitigasi payout, dan menyimpannya ke `campaign_briefs.capability_audit_json`.
- [ ] **Given** ditemukan persyaratan berstatus `gap` atau `partial`, **When** guard selesai menganalisis, **Then** sistem melakukan **auto-upsert terdeduplikasi** berdasarkan `capabilityKey` ke tabel `system_feature_insights` (menambah `demandCount` + menautkan ID/nama campaign sumber tanpa menduplikasi baris yang sama).
- [ ] **Given** user membuka menu baru **`/capabilities`** di sidebar (selaras 3 tema Studio), **Then** user dapat melihat inventaris modul dokumentasi aktif, menyaring backlog insight berdasarkan status (`discovered` / `planned` / `in_progress` / `shipped`) & prioritas (`critical` / `high` / `medium`), mengubah status & target versi (`v2.3`, `v2.4`), mencatat insight manual, dan menekan **Salin Blueprint Milestone (Markdown)** untuk langsung dipakai pada siklus pengembangan versi berikutnya.

#### Story 8.6: Paket Adaptasi Brief Musik Live Performance & Payout Qualification Gate (`M23B` - 100% Gratis)
**As a** clipper yang menggarap brief musik *live performance* (seperti kolaborasi konser CMA/festival yang melarang musik tambahan, mewajibkan *lowercase on-screen text*, menyasar `Instagram Reels`, serta menerapkan syarat pencairan *minimum engagement rate* & batas views tertentu),
**I want to** memilih `instagram_reels` sebagai platform target, mengunci audio live 100% (`speed=1.0`, zero ducking/pitch-shift, Originality Shield Mode Aman Musik), mendeteksi puncak energi/klimaks musik lokal via FFmpeg, merender teks on-screen sesuai aturan huruf (`lowercase`/`preserve`/`uppercase`) dari bank kalimat brief, serta mengecek kelayakan pencairan payout secara otomatis di Tab Autopsi,
**So that** klip musik live performance tetap otentik, membuka langsung pada momen musikal terkuat, dan 100% mematuhi aturan bayaran brief.

**Priority:** `P0 (V2 Music & Payout Compliance)` | **Milestone:** `M23B (Pilar B - Done)`

**Acceptance Criteria:**
- [x] **Given** user membuat campaign atau mengunggah brief musik *live performance* (`TikTok · Instagram Reels · YouTube Shorts`, `8 seconds minimum`, `keep live audio / no added music`, `lowercase on-screen text` + bank kalimat per angle, `>= 2,000 views` + tabel Minimum Engagement Rate), **When** `brief-parser.service.ts` berjalan, **Then** sistem mengekstrak `instagram_reels`, `minSec: 8`, `contentCategory: 'music_live_performance'`, `audioPolicy: 'strict_keep_original'`, `onScreenTextRule`, dan `payoutQualification` secara terstruktur.
- [x] **Given** video mentah konser diunggah, **When** `media-probe.service.ts` & `edl-director.service.ts` berjalan, **Then** sistem memindai Top 5 puncak energi audio lokal via FFmpeg PCM RMS (`energyPeaks`), mengunci `originalVolume = 1.0`, `muteOriginal = false`, `speed = 1.0` (termasuk di `edl-patcher` & `viral-evaluator`), merender teks `HookClean` sesuai `textCase: 'lowercase'` bebas emoji kotak kosong di Windows `libass`, dan menjalankan Originality Shield dalam **Mode Aman Musik Live**.
- [x] **Given** user mencatat performa pasca-upload di Tab **Autopsi**, **Then** sistem otomatis mengevaluasi **Gerbang Kelayakan Pencairan Payout Brief** (`LOLOS` vs `BELUM LOLOS` berdasarkan batas views & ER standar per platform/tier view) serta memperbarui status kapabilitas di Radar Fitur (`/capabilities`) menjadi `shipped` (`v2.3.0-M23B`).

#### Story 8.7: Semantic Music Video Studio (`/music-studio`), Hardware-Aware AI Feasibility Advisor & 3-Opsi Engine (`M24A` -> `M24B` -> `M24C`)
**As a** kreator *Content Rewards* yang menerima brief musik *Sound-Only* (wajib pakai lagu/sound resmi, visual bebas berkreasi sesuai genre, lirik, dan tema sinematik),
**I want to** tetap memulai dari menu Campaign agar brief dideteksi otomatis (`approved_footage_only` vs `sound_only_free_visual` + `aiVisualPolicy`), lalu dialihkan ke menu khusus **`/music-studio`** yang terlebih dahulu memindai spesifikasi nyata perangkat saya (CPU, RAM, GPU/VRAM, Disk) dan membandingkannya dengan persyaratan **Opsi A (100% Gratis CPU)**, **Opsi B (Hybrid Still-to-Film 2.5D)**, serta **Opsi C (GPU Lokal ComfyUI / Cloud BYOK AI Video)** lengkap dengan penjelasan detail dampak perangkat, estimasi lama render, ekspektasi hasil, dan mitigasi bug sebelum saya memilih opsi dan merender video sinematik,
**So that** saya dapat menghasilkan video musik sinematik 9:16 yang menyatu ke ekosistem Skor Viral/Playbook/Autopsi Campaign tanpa takut laptop hang/OOM, tanpa boncos biaya API, dan 100% patuh aturan brief.

**Priority:** `P1 (V2 Expansion - Phased M24A -> M24B -> M24C)` | **Blueprint:** [blueprint-m24-semantic-music-studio.md](./.agents/knowledge/blueprint-m24-semantic-music-studio.md)

**Acceptance Criteria Per Pilar:**
- [ ] **`M24A` (Pilar A - Deteksi Brief, Device Profiler & AI Feasibility Advisor + Storyboard Semantik):** Brief Parser mendeteksi `visualSourceMode` & `aiVisualPolicy` + menampilkan tombol 1-klik ke `/music-studio`; backend membaca spesifikasi perangkat lokal nyata (CPU, RAM, GPU/VRAM, Disk, FFmpeg encoders, ComfyUI `:8188`) dan menghasilkan laporan kelayakan 5 dimensi (Verdict, Dampak, Estimasi Lama, Kualitas Hasil, Bug & Solusi) untuk Opsi A/B/C; modul analisis audio mengekstrak BPM Beat Grid, struktur lagu, lirik, mood/genre, serta Storyboard `shot-director` + hook/caption `instagram-agent`.
- [ ] **`M24B` (Pilar B - Renderer Opsi A 100% Gratis CPU + Mesin Kamera 2.5D Opsi B Lokal):** Opsi A merender *Code-Artistic / Kinetic Lyric* & *Semantic Stock / Local B-Roll* terkunci ketukan beat (mendukung audio lagu 100% maupun Mute 0% siap tempel Official Sound); Opsi B merender gambar diam (unggahan user atau cloud) menjadi film 2.5D (`zoompan` half-res anti-OOM + transisi `xfade`); hasil MP4 langsung masuk ke tabel `Clip` Campaign asal.
- [ ] **`M24C` (Pilar C - Opsional AI Visual Generator Bridge & `audio8-tts`):** Jembatan BYOK Cloud Image (untuk Opsi B otomatis), ComfyUI Lokal `:8188` (terkunci keras jika perangkat non-CUDA / VRAM < 8 GB), dan Cloud BYOK AI Video (Seedance/Veo/fal.ai/`make-an-anime`) dengan **Mandatory Cost Estimate Gate** + guard keras `aiVisualPolicy: forbidden_no_ai`, plus opsi narasi `audio8-tts`.

#### Story 8.8: Dual-Workspace Creator Suite Hub (`/`), Context-Aware Login, 1-Klik Switcher & Campaign Deadline (`M26A` - 100% Lokal `$0`)
**As a** kreator yang menjalankan dua lini produksi berbeda (**Clip Content Rewards** untuk campaign CPM dan **Affiliate Commerce Studio** untuk TikTok Shop, Shopee, Tokopedia),
**I want to** memiliki halaman Company Profile (`/`) yang menjelaskan kedua sistem beserta status fitur aktif vs pengembangan secara transparan, memilih sistem tujuan sejak login, berpindah workspace 1-klik di ketiga tema tanpa login ulang, serta mencatat tenggat waktu campaign anti-geser timezone WIB,
**So that** tampilan kerja Clipper dan Affiliate tetap terpisah rapi, tidak membingungkan, dan siap menyambut Kalender Drag & Drop `M26B` serta produksi Affiliate `M26C`-`M26E`.

**Priority:** `P0 (V2.10 Dual-Workspace Foundation)` | **Milestone:** `M26A (Done)` | **Blueprint:** [blueprint-suite-affiliate-and-audit-hub.md](./.agents/knowledge/blueprint-suite-affiliate-and-audit-hub.md)

**Acceptance Criteria:**
- [x] **Given** pengunjung atau user yang sudah login (Remember Me 30 hari) membuka `/`, **Then** tampil halaman Company Profile Suite yang memuat data dari `GET /api/system/public-overview` (100% zero-PII, zero query tabel user/campaign/API key) lengkap dengan 2 kartu peluncur workspace dan peta roadmap `M26A`-`M26E`.
- [x] **Given** user memilih Clipper atau Affiliate dari `/` atau `/login?workspace=...`, **When** login berhasil, **Then** `useWorkspaceStore` mengarahkan langsung ke `/campaigns` atau `/affiliate` menggunakan 1 akun lokal & 1 Brankas API BYOK bersama.
- [x] **Given** user berada di dalam studio pada salah satu dari 3 tema (`editing-room`, `daylight-editorial`, `creator-tactile`), **When** user menekan tombol switcher `Clipper` / `Affiliate` / `Suite`, **Then** navigasi sidebar/topbar berganti dinamis sesuai konteks workspace tanpa logout dan tanpa horizontal overflow pada viewport mobile `390px`.
- [x] **Given** user mengisi atau memperbarui `Tenggat Waktu Campaign` (`YYYY-MM-DD`) di `/campaigns` atau `/campaigns/:id/studio`, **Then** tanggal dinormalisasi ke `YYYY-MM-DDT12:00:00.000Z` (UTC noon anti-geser WIB `UTC+7`) dan tampil dengan badge countdown harian akurat.

#### Story 8.9: Kalender Timeline Interaktif Drag & Drop Gaya Google Calendar, Guard Deadline, Anti-Bentrok & Ekspor `.ics` (`M26B` - 100% Lokal `$0`)
**As a** kreator Clipper Content Rewards maupun Affiliate Commerce,
**I want to** mengatur jadwal tayang klip secara visual lewat papan kalender Mingguan (7 Hari x Pagi/Siang/Malam) dan Bulanan ala Google Calendar dengan Drag & Drop beranimasi halus, melihat pita merah tenggat campaign beserta peringatan saat melewati deadline, mendeteksi bentrok jam `< 2 jam`, memakai tombol Pindah Cepat di HP, melihat pin evaluasi `H+1/H+3/H+7`, serta mengunduh `.ics` dan Excel 3-sheet,
**So that** tidak ada klip yang gagal cair karena lewat tenggat campaign maupun saling kanibal jam tayang.

**Priority:** `P0 (V2.11 Interactive Calendar Engine)` | **Milestone:** `M26B (Done)`

**Acceptance Criteria:**
- [x] **Given** user membuka `/calendar`, **Then** tersedia Dock Siap Upload (`Semua Siap` / `Final`), Grid Mingguan 7 Hari x 3 Pita Jam, Grid Bulanan, dan Tabel Matriks lengkap animasi FLIP/Spring (`prefers-reduced-motion`), Optimistic UI + Toast Undo 5 detik + Auto-Rollback, serta modal Quick-Move untuk layar mobile `390px`.
- [x] **Given** campaign memiliki `deadlineAt`, **Then** grid menampilkan pita merah `BATAS CAMPAIGN`, drop melewati tenggat memunculkan modal konfirmasi Guard Deadline, dan `POST /api/calendar/auto-schedule` (`respectDeadline: true`) hanya menjadwalkan `<= deadlineAt` sembari melaporkan klip yang tidak muat.
- [x] **Given** 2 klip pada tanggal & platform sama berjarak `< 2 jam` atau klip berstatus `published`, **Then** sistem menandai `hasTimeCollision` (badge `Bentrok < 2 jam`), mendukung label `Instagram Reels` & marketplace di UI + `.xlsx`, menghasilkan pin evaluasi `H+1/H+3/H+7`, dan menyediakan unduhan `.ics` lokal.

#### Story 8.10: Brankas Produk Affiliate, Parser Anti-Overclaim (`$0` + Opt-In AI) & Brankas Talent UGC Wajah/Tubuh/Klip/Suara (`M26C` - 100% Lokal)
**As a** kreator afiliasi TikTok Shop, Shopee Video, dan Tokopedia,
**I want to** menyimpan daftar produk beserta foto/video produk, harga normal/promo, persentase komisi, dan deskripsi lengkap yang otomatis dianalisis secara gratis (`$0`) sekaligus diaudit dari klaim medis/BPOM palsu maupun sebutan marketplace kompetitor, serta menyimpan profil foto wajah, foto tubuh, klip talking-head/reaksi, dan sampel suara saya sendiri secara 100% lokal,
**So that** seluruh bahan produk dan persona UGC siap dipakai ulang pada Generator Video Afiliasi 3-Tier (`M26D`) tanpa risiko violation/shadowban maupun kebocoran privasi wajah ke cloud.

**Priority:** `P0 (V2.12 Affiliate Vault Foundation)` | **Milestone:** `M26C (Done)`

**Acceptance Criteria:**
- [x] **Given** user menyimpan produk affiliate di `/affiliate`, **Then** sistem memvalidasi `promoPriceIdr <= priceIdr`, menghitung diskon & estimasi komisi per order, mengekstrak USP + 7 sudut konten harian (`$0` default + tombol opt-in AI BYOK), serta mendeteksi frasa overclaim medis/BPOM/absolut dan sebutan marketplace kompetitor beserta saran kalimat aman.
- [x] **Given** user mengunggah lampiran foto/video produk (maks 20 aset), **Then** video produk divalidasi FFprobe lokal, dilayani via preview aman HTTP `206 Range`, dan folder fisik otomatis dibersihkan saat produk dihapus.
- [x] **Given** user mengelola profil Talent UGC di `/affiliate/ugc`, **Then** sistem menegakkan Hard-Guard `consentConfirmed = true` (`400 UGC_CONSENT_REQUIRED`), menyimpan foto wajah/tubuh, sampel suara, dan hingga 8 klip reaksi/talking-head secara 100% lokal di `storage/affiliate/ugc/`, serta menghitung kesiapan Tier 1 (`$0` CPU Real UGC) & Tier 2 (`$0` 2.5D) secara jujur.

### Story 8.11: Studio Generator Video Affiliate 3-Tier ($0 CPU), Safe-Zone Keranjang Marketplace & Sprint 7 Hari Kalender (`M26D`)

**As a** kreator afiliasi yang ingin memproduksi konten harian konsisten di TikTok Shop, Shopee Video, dan Tokopedia menggunakan laptop CPU lokal,
**I want to** merakit dan merender video 9:16 secara gratis (`$0` CPU) memakai klip UGC asli (Tier 1 Split-Screen / PiP) maupun foto produk/UGC 2.5D hemat RAM (Tier 2), melihat overlay zona aman keranjang kuning/oranye/hijau, menyusun paket **Sprint 7 Hari** dalam 1 klik, serta menggeser jadwalnya lewat Google Calendar Drag & Drop tanpa mencampur jadwal Clipper,
**So that** produksi video jualan harian berjalan terukur, aman dari blokir overclaim maupun teks tertutup keranjang belanja, dan selalu tepat jadwal.

**Priority:** `P0 (V2.13 Affiliate Video Production)` | **Milestone:** `M26D (Done)`

**Acceptance Criteria:**
- [x] **Given** user memilih produk & talent UGC di `/affiliate/studio`, **Then** sistem dapat membuat 1 draft atau **Sprint 7 Hari** terjadwal otomatis (`POST /api/affiliate/projects/sprint-7-days`) dengan 7 sudut hook harian berbeda.
- [x] **Given** user mengeksekusi render, **Then** sistem menegakkan **Pre-Flight Compliance Guard (`400 AFFILIATE_COMPLIANCE_BLOCKED`)** dan **Tier 3 Hardware Hard-Guard (`400 AFFILIATE_TIER3_HARDWARE_OR_COST_GATE`)**, memproses antrean bersama (`concurrency = 1`), menghasilkan MP4 `1080x1920` (`-map_metadata -1`) + `cover.jpg` + ASS Safe-Zone adaptif (`MarginV` 690/710/660 bebas emoji tahu) + BS.1770 `audioQa` + HTTP `206 Range` streaming & `?download=1`.
- [x] **Given** user membuka `/calendar?workspace=affiliate`, **Then** seluruh jadwal Sprint 7 Hari tampil terisolasi dari Clipper, mendukung Drag & Drop (`PATCH /api/affiliate/projects/:id/schedule`), deteksi bentrok `< 2 jam`, dan Pin Evaluasi `H+1/H+3/H+7` saat ditandai tayang.

### Story 8.12: Pusat Audit & Evaluasi Tim Virtual 4 Peran (`/audit`) untuk Clipper & Affiliate + Auto-Feed Sprint 70/30 (`M26E`)

**As a** kreator yang menjalankan campaign Clipper Content Rewards sekaligus Affiliate Commerce Studio,
**I want to** mengevaluasi performa konten secara berkala (`Pre-Flight`, `H+1`, `H+3`, `H+7`, `H+14`, `H+30`) bersama 4 peran auditor virtual independen secara gratis (`$0` lokal + opsi AI BYOK), mendapatkan vonis tegas `SCALE` / `ITERATE` / `KILL`, serta langsung mengubah sudut Affiliate yang menang menjadi paket Sprint 7 Hari berikutnya (70% Exploit / 30% Explore),
**So that** setiap siklus konten berjalan seperti agensi terukur tanpa memboroskan token AI, tanpa membunuh video prematur di `H+1`, dan tanpa menggandakan naskah overclaim.

**Priority:** `P0 (V2.14 Dual-Workspace Suite Completion)` | **Milestone:** `M26E (Done)`

**Acceptance Criteria:**
- [x] **Given** user membuka `/audit` atau mengklik pin `Audit H+1/H+3/H+7` di `/calendar`, **Then** sistem menampilkan daftar konten & KPI terisolasi 100% per workspace (`clipper` vs `affiliate`) tanpa mencampur data.
- [x] **Given** user mencatat checkpoint & menjalankan rapat 4 peran (`POST /api/audit/evaluate`), **Then** sistem menilai Creative Strategist, Editor/Compliance QA, Growth Analyst, dan Revenue Manager secara deterministik `$0` (plus opt-in AI BYOK), menegakkan Early-Stage Guard pada `Pre-Flight`/`H+1`, menghitung CTR/CVR/estimasi komisi atau proyeksi CPM secara transparan, dan menyimpan riwayat di `virtual_team_audit_records`.
- [x] **Given** user mengklik **Susun Sprint 7 Hari Berikutnya (70/30)** pada audit Affiliate yang lolos compliance (`POST /api/audit/:id/spawn-next-sprint`), **Then** sistem membuat 5 proyek Exploit sudut juara + 2 proyek Explore baru yang langsung terjadwal di `/calendar?workspace=affiliate` (dan menolak HTTP `400 AUDIT_SPAWN_COMPLIANCE_BLOCKED` bila naskah sumber masih `high_risk`).

---

## 7. Core Data Contracts (Overview)

### 7.1 Entity Overview (SQLite WAL + Prisma - Detail Skema di `technical-blueprint-m3.md`)

Tabel inti yang dikunci di M3 dan diimplementasikan sejak M4 (11 model):
- `users` (autentikasi lokal, role RBAC)
- `api_keys` (provider, role `brain`/`stt`/`tts`, ciphertext AES-256-GCM, iv, auth_tag, masked_preview, model_default, is_active)
- `master_presets` (category: `country`/`age_group`/`editing_style`/`hook_type`/`framing_mode`/`prompt_preset`, code, label_id, config_json, sort_order, is_active - **Zero Hardcoded Policy**)
- `target_profiles` (user_id, profile_name, description, target_config_json, is_default - profil target audiens reusable multi-akun)
- `campaigns` (user_id, title, brand_owner, platform_targets_json, reward_notes, deadline_at, status)
- `campaign_briefs` (campaign_id, source_type, original_filename, raw_text, parsed_rulebook_json, confirmed_by_user)
- `media_assets` (campaign_id, asset_type `raw_video`/`watermark`/`outro`/`broll`, file_path, duration_sec, width, height, fps, has_audio, loudness_lufs, audio_diagnostic_json, transcript_json, silences_json)
- `generation_batches` (campaign_id, target_profile_id, target_config_json, batch_diversity_mode, requested_count, status, estimated_tokens, actual_tokens)
- `clips` (batch_id, angle_title, active_version_id, is_approved, status)
- `clip_versions` (clip_id, version_number, user_prompt, edl_json, output_video_path, output_srt_path, cover_image_path, viral_score_total, score_breakdown_json, impact_critique_json, upload_playbook_json, render_duration_ms)
- `render_jobs` (entity_type, entity_id, status `queued`/`processing`/`completed`/`failed`, progress_pct, stage_label, error_message, retry_count)

### 7.2 Kontrak Deterministik `EDL JSON v1.1` (Edit Decision List)

Setiap video dihasilkan dan diedit ulang melalui satu kontrak JSON yang divalidasi Zod agar hasil render deterministik dan perubahan lewat prompt di M8 bersifat terarah (*targeted patch*):

```json
{
  "schemaVersion": "1.1",
  "aspectRatio": "9:16",
  "framingMode": "fit_blur_bg",
  "resolution": { "width": 1080, "height": 1920, "fps": 30 },
  "segments": [
    { "mediaAssetId": "asset_01", "startSec": 12.4, "endSec": 18.9, "zoom": 1.05, "cropX": "center" },
    { "mediaAssetId": "asset_01", "startSec": 34.1, "endSec": 58.2, "zoom": 1.0, "cropX": "center" }
  ],
  "audio": {
    "originalVolume": 0.15,
    "muteOriginal": false,
    "normalizeLufs": -14,
    "intendedPlatformSound": "tiktok_trending_overlay"
  },
  "hookBanner": {
    "enabled": true,
    "text": "Banyak clipper rugi karena salah setting ini",
    "startSec": 0.0,
    "endSec": 3.0,
    "position": "top_safe_zone"
  },
  "captions": {
    "enabled": true,
    "style": "hormozi_bold",
    "fontFamily": "Montserrat-ExtraBold",
    "safeZonePreset": "tiktok_9_16",
    "verticalOffsetPct": 72,
    "overrides": []
  },
  "supportingOverlays": {
    "watermarkAssetId": null,
    "watermarkPosition": "top_left_safe",
    "watermarkOpacity": 0.85,
    "outroAssetId": null
  },
  "complianceOverlays": {
    "ctaText": "Cek link di bio",
    "ctaStartSec": 26.0,
    "disclosureText": ""
  }
}
```

---

## 8. Non-Functional Requirements

### 8.1 Performance & Resource Safety (Local PC)

| Metric | Target | Safeguard |
| :--- | :--- | :--- |
| UI Page Load (Lokal) | < 1.5s | Nuxt 3 SPA ringan + lazy-loaded media thumbnails |
| API CRUD Response (p95) | < 150ms | SQLite WAL mode + indeks query terstruktur |
| Max Concurrent FFmpeg Renders | 1-2 worker (configurable di Settings) | Melindungi CPU & RAM laptop agar tidak freeze saat batch 5-10 clip |
| Chunked Video Upload | Mendukung file hingga 2 GB lokal | Streaming disk write per chunk, bebas buffering penuh di RAM |
| Bulk ZIP Export | Streaming langsung ke client | Memakai `archiver` stream, stabil meski total bundle > 1 GB |

### 8.2 Security & Authentication Policy

- **Mandatory Auth & RBAC:** Seluruh halaman studio dan endpoint `/api/*` dilindungi autentikasi login lokal & role guard.
- **BYOK Secret Protection:** API Key dienkripsi `AES-256-GCM` memakai `APP_ENCRYPTION_KEY` di `.env` (wajib masuk `.gitignore`). Tidak pernah terekspos plaintext pada response API, DOM, ataupun console/file log.
- **Anti Shell-Injection FFmpeg:** Eksekusi `ffmpeg` / `ffprobe` **WAJIB** menggunakan `child_process.spawn(bin, argsArray)` (bukan string concatenation via `exec`), dengan sanitasi path absolut terbatas di dalam direktori `storage/` proyek (*path traversal protection*).
- **File Upload Validation:** Validasi MIME type + magic bytes + ekstensi whitelist untuk `.pdf`, `.docx`, `.doc`, dan format video standar.
- **Strict Boundary Validation:** Seluruh payload HTTP dan seluruh keluaran JSON dari AI API divalidasi dengan **Zod** sebelum menyentuh DB atau FFmpeg.

### 8.3 Accessibility & Responsiveness

- Kepatuhan **WCAG 2.1 AA** (rasio kontras teks >= 4.5:1, kontrol UI >= 3:1).
- Navigasi keyboard penuh untuk reviewer clip (Play/Pause `Space`, navigasi antar tab, konfirmasi modal `Escape`).
- Layout desktop-first untuk produksi studio, namun **mobile-responsive** pada halaman *Results* dan *Clip Inspector* agar user bisa membuka via jaringan Wi-Fi lokal (LAN) dari HP untuk langsung preview & unduh `.mp4` ke galeri HP lalu upload ke TikTok/YouTube!

---

## 9. Success Metrics & Launch Criteria (v1.0)

### 9.1 Operational Goals

| Metric | Measurement Method |
| :--- | :--- |
| **End-to-End Batch Completion** | 1 campaign dengan brief PDF/DOCX + raw video berhasil menghasilkan minimal 3 variasi MP4 siap putar + skor + playbook tanpa error manual. |
| **Brief Compliance Detection** | Seluruh syarat wajib (durasi, hashtag, CTA, larangan) dari brief uji terdeteksi akurat dan tampil pada checklist setiap clip. |
| **Targeted Prompt Regenerate Accuracy** | Prompt lapangan (contoh: *"mute audio asli"* atau *"kecilkan volume ke 15%"*) mengubah parameter audio pada `v2` secara terukur (diverifikasi via `ffprobe` / waveform) serta memperbarui instruksi audio di Upload Playbook. |
| **Safe-Zone Visual Integrity** | 0 subtitle terpotong atau bertumpuk dengan area tombol TikTok/YouTube Shorts pada preset safe-zone default. |
| **Download Integrity** | Unduhan satuan dan bulk ZIP 100% dapat diekstrak dan diputar normal di VLC, browser, serta perangkat Android/iOS. |

### 9.2 Launch Readiness Gate (M10)

- [ ] Seluruh unit test, integration test, dan Playwright E2E flow lulus tanpa error.
- [ ] Mandatory Delivery Gate 4-Blok (`antislop`) berstatus `PASS`.
- [ ] Seluruh modul terdokumentasi di `.agents/menu-docs/` (Standar V2) dan tersinkron ke `documentasi-projects` via `sync-docs.js`.
- [ ] Repositori GitHub `main` dan `dev` tersinkron bersih bebas file rahasia/media mentah.

---

## 10. Dependencies, Risks & Mitigations

| Risk | Probability | Impact | Mitigation |
| :--- | :---: | :---: | :--- |
| **AI API Rate Limit / Quota Habis saat Batch** | Sedang | Tinggi | Implementasi exponential backoff, retry parsial per clip, dan estimator token sebelum klik Generate. |
| **CPU/RAM Laptop Penuh saat Render Banyak Variasi** | Tinggi | Tinggi | Batasi concurrency FFmpeg default = 1 (maks 2 di settings), gunakan preset encoding efisien (`-preset fast`/`veryfast`), dan tampilkan tombol *Pause/Cancel Batch*. |
| **PDF Brief Berupa Scan Gambar (Bukan Teks)** | Sedang | Sedang | Deteksi panjang teks hasil `pdf-parse`; jika kosong, tawarkan ekstraksi via multimodal vision LLM atau paste teks manual. |
| **Audio Video Mentah Berisi Musik Berhak Cipta** | Tinggi | Tinggi | Sediakan pilihan *Mute Audio Asli (0%)* & *Ducking (15-30%)* sejak awal generate maupun lewat 1-klik preset regenerate, plus peringatan di Upload Playbook. |
| **Storage Lokal Penuh oleh Render Versi Lama** | Sedang | Sedang | Sediakan indikator pemakaian disk di dashboard dan tombol *Bersihkan Versi Usang / Cache Temp* yang aman. |
| **AI Menghasilkan Timestamp di Luar Durasi Video** | Sedang | Tinggi | Validator Zod + clamp durasi berbasis hasil `ffprobe` aktual sebelum dikirim ke worker FFmpeg; auto-repair prompt jika invalid. |

---

## 11. Timeline, Governance & References

- **Master Milestone & Skill Matrix:** Lihat [MILESTONE.md](./MILESTONE.md) (`M0` sampai `M10` + `V2 Backlog`).
- **Governance & Dokumentasi Proyek (dibangun di M2):** Mengikuti arsitektur `.agents/` Standar V2 (`AGENTS.md`, `rules/`, `workflows/`, `menu-docs/`, `knowledge/`, `02-session-state/`, `04-case-bank/`, dan mirroring `sync-docs.js` ke portal `documentasi-projects`).

### Glossary

| Term | Definition |
| :--- | :--- |
| **Content Rewards** | Model campaign creator/clipper di mana pemilik brand/kreator memberikan imbalan (biasanya berbasis views/CPM) untuk video yang dibuat sesuai brief campaign. |
| **BYOK (Bring Your Own Key)** | Pola arsitektur di mana pengguna memakai API Key AI miliknya sendiri (Gemini, OpenAI, Claude, Groq, dll.) secara langsung tanpa markup kredit platform. |
| **EDL (Edit Decision List)** | Representasi JSON deterministik berisi daftar potongan timestamp, crop, level audio, hook banner, dan konfigurasi subtitle yang menjadi jembatan antara AI dan mesin render FFmpeg. |
| **Safe-Zone** | Area aman pada frame vertikal 9:16 di TikTok dan YouTube Shorts yang bebas dari tutupan tombol interaksi kanan, tab atas, dan teks caption bawah. |
| **Audio Ducking** | Teknik mengecilkan volume suara asli video (misalnya ke 15%-30%) agar tetap terdengar samar atau memberi ruang bersih bagi musik latar/trending sound platform. |

### Changelog

| Version | Date | Author | Changes |
| :--- | :--- | :--- | :--- |
| `v1.0` | 2026-11-26 | AhmadArifff & AI PM | Initial baseline PRD (M1): Locked Nuxt 3/Vue 3 + Express + SQLite/Prisma + Local FFmpeg + BYOK architecture, full 3-stage flow, targeting matrix, upload playbook, prompt re-editor, & bulk ZIP export. |
| `v1.1` | 2026-11-26 | AhmadArifff & AI Architect/Critic | M3 Gap Audit upgrade: Menambahkan Whisper audio chunking (<=20MB/chunk) untuk video >1 jam, supporting assets (watermark/logo/outro/B-roll), 3 mode framing 16:9->9:16, reusable `target_profiles`, anti-duplicate batch diversity mode, bundled local Windows fonts, audio diagnostic pre-generate, serta tautan ke `technical-blueprint-m3.md`. |
| `v1.2` | 2026-11-28 | AhmadArifff & AI Architect | M16-M17 Field Feedback upgrade: Menambahkan Free-Tier AI Quota Guard + Gemini Native Audio STT, Multi-Raw-Video Distribution, Anti-Cut Speech Boundary Snapper & `clipEndingMode` (`complete_story`/`full_source`/`part_series`), Target-Country Content Language Lock (anti-leak algoritma luar negeri), dan kalibrasi Safe-Zone Overlay TikTok & YouTube Shorts sesuai antarmuka HP aktual 2026. |
| `v1.3` | 2026-11-28 | AhmadArifff & AI Architect | M18 Storage Maintenance & Content Lifecycle Retention (Epic 7): Menambahkan 9 skenario lapangan pemeliharaan disk lokal, tracking interaksi (`lastInspectedAt`/`downloadCount`), alert retensi 14/30 hari + badge sidebar, Arsip Ringan (hapus MP4 pertahankan Playbook/Kalender/Excel), pembersih versi non-aktif/orphan/raw lama, kebijakan Zero Silent Auto-Delete, dan `StorageCleanupLog`. |
| `v1.4` | 2026-11-28 | AhmadArifff & AI Architect | M19 AI Multimodal Cinema Director & Multi-Video Remix Engine 100% Gratis (Epic 8): Menambahkan Edit Nama Model BYOK (`gemini-3.5-flash` dll.), Auto-Transcribe sebelum generate, FFmpeg Contact-Sheet Storyboard Indexer untuk Gemini Vision, True Cross-Video Cinema Remix (5 struktur film berbeda), FFmpeg Cinema VFX (`xfade`, `acrossfade`, 5 Color Grading, Speed Ramp, Motion), serta pencatatan roadmap opsional M21 (BYOK Generative Video B-Roll Seedance/Veo/fal.ai). |
| `v1.5` | 2026-11-28 | AhmadArifff & AI Architect | M20 Precision Subtitle Sync Engine & Smart Anti-Double-Caption Detector (Epic 8 Story 8.2, 100% Gratis): Filter halusinasi tanda baca Whisper, isolasi pengelompokan kata per segmen & jeda hening `>= 0.65s`, kompensasi presisi `speed` + `xfade` melalui `computeEdlSegmentTimeline()`, deteksi 3 lapis subtitle bawaan (FFprobe soft stream + Gemini Vision 1x cached pada contact-sheet + saklar manual UI), skip subtitle per segmen (`auto_skip_embedded`), serta pembersihan tag demografi pada Hook Banner. |
| `v1.6` | 2026-11-28 | AhmadArifff & AI Architect | M21 HD & YouTube 16:9 Cover Candidate Downloader + Multi-Persona Film Critic Council & Anti-Hallucination Prompt Re-Editor (Epic 8 Story 8.3, 100% Gratis): Unduh kandidat cover Full HD & Thumbnail YouTube `1280x720`, Dewan Kritikus 9 lensa (Umum, Matriks Target, Roger Ebert, Cinema Poetica, Pauline Kael, Shandy Gasella, Cine Crib, Tony Zhou, Mark Kermode) dengan kombinasi 1-3 peran & Engine Capability Manifest anti-slop, plus `EdlPatchSchema.colorGrade`, `verifyAndDiffEdlPatch()`, Dry-Run Preview Patch, dan Zero Silent No-Op Guard (`422`). |
| `v1.7` | 2026-11-29 | AhmadArifff & AI Architect | M22 Post-Upload Algorithm Autopsy, Visual/Audio Originality Shield & 70/30 Closed-Loop Campaign Memory (Epic 8 Story 8.4, 100% Gratis): FFmpeg `-map_metadata -1` + 64-bit Visual dHash/Struktur/Audio Anti-Duplicate Shield (soft advisory non-blocking), Screenshot Analytics Pre-Fill -> Konfirmasi 2 Detik -> Autopsi 4 Pilar berkorelasi segmen EDL, Bulk Upsert CSV YouTube Studio, dan Rolling Campaign Playbook (`>=3` sampel kuat + 70% Exploit / 30% Explore) terhubung ke AI Director (`M23` Seedance/Veo opsional). |
| `v2.1` | 2026-11-30 | AhmadArifff & AI Architect | M24A (Pilar A) Semantic Music Video Studio (`/music-studio`), Sound-Only Brief Router & Hardware-Aware AI Feasibility Advisor: Deteksi `visualSourceMode` (`sound_only_free_visual` vs `approved_footage_only`) & `aiVisualPolicy` (`allowed` vs `forbidden_no_ai`) di Brief Parser & Capability Guard (`v2.4.0-M24A`) dengan pengalihan 1-klik dari Studio Campaign ke `/music-studio`; Device Readiness Profiler read-only & Advisor 5 Dimensi anti-halusinasi untuk Opsi A/B/C1/C2; FFmpeg PCM Beat Grid + Mode Official Sound Manual; serta Storyboard 6 lapis `shot-director` & Linter Caption `instagram-agent` pada 3 tema switchable. |
| `v2.2` | 2026-11-30 | AhmadArifff & AI Architect | M24B (Pilar B) Local 100% Free Cinematic Music Renderer (Opsi A1 Canvas + Opsi A2 Local B-Roll) & Still-to-Film 2.5D Camera Engine (Opsi B half-res `540x960`): Galeri aset visual per shot + pemetaan slot, antrean render berbagi `MAX_RENDER_CONCURRENCY=1`, offset mulai Chorus, 5 Color Grading SIMD, `xfade` beat-synced, ASS Safe-Zone Lyrics bebas emoji tofu, `-map_metadata -1`, Audio Lagu 100% vs Mute `0%`, preview HTTP `206 Range`, serta integrasi penuh ke `GenerationBatch` -> `Clip` -> `ClipVersion` (`v2.5.0-M24B`). |
| `v2.3` | 2026-11-30 | AhmadArifff & AI Architect | M24C (Pilar C) Optional AI Visual Bridge & Voiceover TTS (`v2.6.0-M24C`): Jalur `$0` gratis (Pollinations 9:16 Keyframe + Windows Offline TTS + Audio8 TTS lokal/LAN) & BYOK Cloud Pro (`gemini`, `openai`, `fal`, `comfyui_local`) lengkap dengan SSRF Guard, Hardware Hard-Guard CUDA >= 8 GB, validator ComfyUI API Prompt JSON, Mandatory Cost Preview & Signed Approval Token, Payout Guard `403`, cache receipt per shot, chunking TTS `<= 150 karakter`, normalisasi `-14 LUFS`, serta auto-ducking FFmpeg `25%` (menutup celah `ai_voiceover_dubbing_tts` menjadi `supported`). |
| `v2.4` | 2026-12-06 | AhmadArifff & AI Architect | M25A (Pilar A) Smart Transition & Hook SFX Audio Engine (`v2.7.0-M25A`, `$0` CPU Lokal): Audit 86 skill global + mesin SFX prosedural stereo 48kHz bawaan 6 preset (`whoosh_transition`, `cinematic_riser`, `impact_boom`, `hook_pop`, `camera_shutter`, `subtle_tick`) dengan kalibrasi milidetik `t - peak_s` (`adelay` + `amix` + `alimiter`), auto-detect opsional CLI `earshot`, API katalog & pratinjau HTTP `206 Range` (`/api/sfx/*`), 2 preset cepat Prompt Re-Editor, integrasi penuh Clip Auto-Editor + Visual Timeline + `/music-studio` + System Doctor, serta Hard Guard 2 lapis (0 SFX pada brief `strict_keep_original` Live Audio & mode `Mute 0%`). |
| `v2.5` | 2026-12-06 | AhmadArifff & AI Architect | M25B (Pilar B) Talking-Head Retake/Mistake Cutter (Review-Gated `$0`), Audio Mix Loudness QA Meter BS.1770 (`v2.8.0-M25B`) & Remember Me 30 Hari: Detektor salah ucap/gagap/retake dwibahasa (`retake-detector.service.ts`) dengan daftar pengecualian penekanan retoris + checkbox konfirmasi user di Studio Campaign (`/api/media/:id/scan-retakes` & `/retake-cuts`) + pemecah segmen otomatis di EDL Director (bypass mutlak pada Live Audio), pengukuran pasca-render BS.1770 (`audio-qa-meter.service.ts`: Integrated LUFS, True Peak dBTP, LRA) di Clip Inspector, serta fitur **Ingat Saya (Remember Me 30 Hari)** + simpan email terakhir & toggle visibilitas sandi di `/login`. |
| `v2.6` | 2026-12-06 | AhmadArifff & AI Architect | M25C (Opsi A) In-App Interactive Guide (`/guide`), Per-Menu Guided Tour + Skip/Replay & Contextual Trouble Helper (`v2.9.0-M25C`, `$0` lokal): Menambahkan menu sidebar `/guide` 4 tab (Live Quick-Start Checklist read-only, 4 Workcase Playbooks, Direktori 13 Menu + peluncur tur, dan Pusat Solusi 16 kode error nyata backend), Welcome Modal user baru dengan tombol **Lewati (Skip)** setara & persisten di `localStorage` per `user.id`, tombol persisten **Panduan (?)** pada 3 tema di `StudioShell.vue`, Spotlight Tur interaktif dengan fallback mobile `390px` & navigasi keyboard, serta penangkap error non-intrusif di `useApi.ts` (`{ silent?: boolean }`) terhubung ke `TroubleHelperDrawer.vue`. |
