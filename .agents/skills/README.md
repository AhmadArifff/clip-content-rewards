# Manifest Adopsi Skill Proyek (`clip-content-rewards`)

Proyek ini mengaudit seluruh **86 paket skill global user** (`85` paket di `C:\Users\ASUS\.gemini\config\skills\` mencakup `84` root `SKILL.md` + paket `_jutsu`, ditambah `1` unik `motion-design` di `C:\Users\ASUS\.agents\skills\`, total **147 file `SKILL.md`** termasuk sub-skill internal), ditambah **1 local domain skill** khusus proyek ini ([edl-video-renderer/SKILL.md](./edl-video-renderer/SKILL.md)).

---

## 1. Local Project Skill (Khusus `clip-content-rewards`)

| Skill Lokal | Lokasi | Fungsi Utama |
| :--- | :--- | :--- |
| **`edl-video-renderer`** | [.agents/skills/edl-video-renderer/SKILL.md](./edl-video-renderer/SKILL.md) | Resep teknis FFmpeg 8.1.2 `spawn` anti-injection, konversi EDL JSON -> filter_complex, audio mute/ducking/loudnorm, SFX `t - peak_s` mixing, ASS Safe-Zone captions, dan FFprobe verification. |

---

## 2. Daftar 36 Global Core Skills Teradopsi (MVP v1.0 + V2 Production)

| Kelompok | Nama Skill | Sumber Global | Tahap Penggunaan Utama |
| :--- | :--- | :--- | :--- |
| **Governance & Planning (5)** | `pm`, `goal-tracker`, `tech-critic`, `agentic-ai`, `graphify` | `~/.gemini/config/skills/` | `M1`-`M27` & Review Gate setiap pilar |
| **Video Auto-Editing, Directing, SFX & QA (10)** | `herk-edit-kit`, `hyperframes`, `motionmaxxing`, `showtime`, `hypit`, `ffmpeg-skill`, `shot-director`, `rea-video`, `motion-video-production`, **`earshot`** | `~/.gemini/config/skills/` | `M5`-`M27`: pipeline FFmpeg deterministik, kamera sinematik 22 moves, Auto-SFX/foley `t - peak_s` CPU-only (MIT+CC0), forensik referensi `VIDEO.md`, & QA multi-gate |
| **Platform Growth, Reels & Audio TTS (2)** | `instagram-agent` (13 sub-modul), `audio8-tts` | `~/.gemini/config/skills/` | `M23B`-`M25`: hook score Reels, beat sheet, lint caption 125-karakter & batas 5 hashtag, post-mortem `ig-audit`, & narasi TTS |
| **Engineering, Database & UI Studio (8)** | `backend`, **`database-architect`**, `frontend`, `shadcn-ui`, `untitled-ui`, `design-dna`, `paint`, `motion` | `~/.gemini/config/skills/` | `M3`-`M27`: Express TS, SQLite WAL tuning / Composite Index / Postgres readiness (`sql_audit.py`), Nuxt 3/Vue 3, Pinia, Vue Query, 3 tema Studio |
| **Anti-Slop & Defensive Security (8)** | `antislop`, `antislop-ui`, `antislop-copywriting`, `antislop-human`, `antislop-layoutmobile`, `antislop-code`, `unslop`, `defensive-security-review` | `~/.gemini/config/skills/` | Mandatory Delivery Gate 4-Blok, pemolesan UI, & audit keamanan BYOK AES-256-GCM |
| **Verification, Context & E2E (3)** | `qa`, `playwright`, `clipy` | `~/.gemini/config/skills/` | Unit, Integration, Media Probe, E2E, & analisis rekaman layar/video AREC |

---

## 3. Skill Khusus Ekspansi `/music-studio` (3-Tier Semantic Music Video Engine - M24 & M27)

Diaktifkan bertahap berdasarkan hasil **Device Readiness Profiler & AI Feasibility Advisor** serta kebijakan brief (`visualSourceMode: sound_only_free_visual` & `aiVisualPolicy`):

| Jalur Engine | Syarat Hardware & Biaya | Skill Terkait | Peran Teknis di `/music-studio` |
| :--- | :--- | :--- | :--- |
| **Opsi A - 100% Gratis CPU Lokal (`M24A`-`M24B`, `M25`, `M27`)** | CPU 4+ core, RAM >= 8 GB, **tanpa GPU khusus**, **\$0/video** | `reelmimic` (9 sub-modul: `music-to-video`, `painted-animation`, `anime-cel`, `pixel-art`, `paper-cutout`), `code-animation-prompts`, **`lemo-opuscar`** *(izin produksi konten komersial, non-SaaS bundling)*, **`earshot`**, `brief2mp4`, `pixelfx`, `hyperframes`, `shot-director`, `ffmpeg-skill` | Beat-synced kinetic lyrics, preset 99 gaya film kode artistik, Auto-SFX transisi CPU-only, & perakit klip *Free Stock / B-Roll Lokal* selaras genre + lirik |
| **Opsi B - Hybrid *Still-to-Film* 2.5D (`M24B`-`M24C`)** | CPU 4+ core, RAM >= 8 GB + **Gratis Pollinations / BYOK Cloud Image** (atau gambar unggahan sendiri), biaya rendah | `still-to-film`, `shot-director`, `video-shotcraft`, `remocn`, `openmotion`, `motlab`, `motlab-assets` | Menghasilkan/menerima 4-6 keyframe sinematik lalu menganimasikan gerak kamera 2.5D (dolly/parallax/zoompan) terkunci ketukan beat |
| **Opsi C - Full AI Video / Local GPU / Pro 48kHz TTS (`M24C`, `M27` Opsional)** | **Sub-C1 Lokal:** GPU NVIDIA CUDA VRAM >= 8-12 GB & RAM >= 16-32 GB (`ComfyUI :8188` / `VoxCPM2`).<br>**Sub-C2 Cloud/LAN Bridge:** Laptop CPU 8 GB cukup (inferensi di server GPU LAN/BYOK) | `comfyui`, `make-an-anime`, `mocha`, `posewear`, `audio8-tts`, **`voxcpm`** *(Apache-2.0, 48kHz 30 bahasa incl. ID 1.08% WER & Voice Design)* | Generasi shot video AI/anime penuh dari nol (dengan estimasi biaya, cek hardware ketat, & Payout Guard) + opsi narasi suara 48kHz Bahasa Indonesia natural |

---

## 4. Skill Pendukung V2 & Scale-Up Cloud (On-Demand)

- **Cloud Scale-Up & Multi-Device (Masa Depan):** **`supabase`** (Storage Buckets TUS resumable, Auth/SSR, Postgres RLS, Realtime bila suatu saat migrasi dari lokal SQLite ke tim/cloud).
- **Diagram, Dokumen & Ekspor:** `stack-diagram`, `archify`, `excel-export`, `webbrain`, `ml-vision`.
- **UI Polish & Interaksi Tambahan:** `playwright-skill`, `motion-design-skill`, `motion-design`, `21st-dev`, `magic-ui`, `react-bits`, `animate-ui`, `cast`, `animejs`, `_jutsu` (15 sub-modul).

## 5. Skill Global Personal & Di Luar Domain Inti

- **Global Personal Mentor (Tetap di Level Global, Bukan Pipeline Aplikasi):** **`cognitive-mentor`** (4-Pillar Reasoning, Learning Vault global, panduan VPS/Docker/Cloudflare Tunnel bila studio lokal ingin diakses jarak jauh).
- **Excluded / Eksperimen Terpisah:** `3d-configurator-simulator`, `diorama`, `teardown`, `ohmygame-studio`, 10 modul `threejs-*`, `habblaud`, `logo-design`, `edge0`.
