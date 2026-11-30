# Manifest Adopsi Skill Proyek (`clip-content-rewards`)

Proyek ini mengaudit seluruh **80 paket skill global user** (`79` paket di `C:\Users\ASUS\.gemini\config\skills\` mencakup `78` root `SKILL.md` + paket `_jutsu`, ditambah `1` unik `motion-design` di `C:\Users\ASUS\.agents\skills\`, total **138 file `SKILL.md` unik** termasuk 56 sub-skill internal), ditambah **1 local domain skill** khusus proyek ini ([edl-video-renderer/SKILL.md](./edl-video-renderer/SKILL.md)).

---

## 1. Local Project Skill (Khusus `clip-content-rewards`)

| Skill Lokal | Lokasi | Fungsi Utama |
| :--- | :--- | :--- |
| **`edl-video-renderer`** | [.agents/skills/edl-video-renderer/SKILL.md](./edl-video-renderer/SKILL.md) | Resep teknis FFmpeg 8.1.2 `spawn` anti-injection, konversi EDL JSON -> filter_complex, audio mute/ducking/loudnorm, ASS Safe-Zone captions, dan FFprobe verification. |

---

## 2. Daftar 34 Global Core Skills Teradopsi (MVP v1.0 + V2 Production)

| Kelompok | Nama Skill | Sumber Global | Tahap Penggunaan Utama |
| :--- | :--- | :--- | :--- |
| **Governance & Planning (5)** | `pm`, `goal-tracker`, `tech-critic`, `agentic-ai`, `graphify` | `~/.gemini/config/skills/` | `M1`-`M24` & Review Gate setiap pilar |
| **Video Auto-Editing, Directing & QA (9)** | `herk-edit-kit`, `hyperframes`, `motionmaxxing`, `showtime`, `hypit`, **`ffmpeg-skill`**, **`shot-director`**, **`rea-video`**, **`motion-video-production`** | `~/.gemini/config/skills/` | `M5`-`M24`: pipeline FFmpeg deterministik, kamera sinematik 22 moves, forensik referensi `VIDEO.md`, & QA multi-gate |
| **Platform Growth, Reels & Audio TTS (2)** | **`instagram-agent`** (13 sub-modul), **`audio8-tts`** | `~/.gemini/config/skills/` | `M23B`-`M24`: hook score Reels, beat sheet, lint caption 125-karakter & batas 5 hashtag, post-mortem `ig-audit`, & opsi narasi TTS |
| **Engineering & UI Studio (7)** | `backend`, `frontend`, `shadcn-ui`, `untitled-ui`, `design-dna`, `paint`, `motion` | `~/.gemini/config/skills/` | `M3`-`M24` (Express TS, Nuxt 3/Vue 3, Pinia, Vue Query, 3 tema Studio) |
| **Anti-Slop & Defensive Security (8)** | `antislop`, `antislop-ui`, `antislop-copywriting`, `antislop-human`, `antislop-layoutmobile`, `antislop-code`, **`unslop`**, **`defensive-security-review`** | `~/.gemini/config/skills/` | Mandatory Delivery Gate 4-Blok, pemolesan UI, & audit keamanan BYOK AES-256-GCM |
| **Verification, Context & E2E (3)** | `qa`, `playwright`, **`clipy`** | `~/.gemini/config/skills/` | Unit, Integration, Media Probe, E2E, & analisis rekaman layar/video AREC |

---

## 3. Skill Khusus Ekspansi `/music-studio` (3-Tier Semantic Music Video Engine - M24)

Diaktifkan bertahap berdasarkan hasil **Device Readiness Profiler & AI Feasibility Advisor** serta kebijakan brief (`visualSourceMode: sound_only_free_visual` & `aiVisualPolicy`):

| Jalur Engine | Syarat Hardware & Biaya | Skill Terkait | Peran Teknis di `/music-studio` |
| :--- | :--- | :--- | :--- |
| **Opsi A - 100% Gratis CPU Lokal (`M24A`-`M24B`)** | CPU 4+ core, RAM >= 8 GB, **tanpa GPU khusus**, **\$0/video** | `reelmimic` (9 sub-modul: `music-to-video`, `painted-animation`, `anime-cel`, `pixel-art`, `paper-cutout`), `code-animation-prompts`, `brief2mp4`, `pixelfx`, `hyperframes`, `shot-director`, `ffmpeg-skill` | Beat-synced kinetic lyrics, animasi 2D artistik berbasis kode, & perakit klip *Free Stock / B-Roll Lokal* selaras genre + lirik |
| **Opsi B - Hybrid *Still-to-Film* 2.5D (`M24B`-`M24C`)** | CPU 4+ core, RAM >= 8 GB + **BYOK Cloud Image** (atau gambar unggahan sendiri), biaya rendah | `still-to-film`, `shot-director`, `video-shotcraft`, `remocn`, `openmotion`, `motlab`, `motlab-assets` | Menghasilkan/menerima 4-6 keyframe sinematik lalu menganimasikan gerak kamera 2.5D (dolly/parallax/zoompan) terkunci ketukan beat |
| **Opsi C - Full AI Video / Local GPU (`M24C` Opsional)** | **Sub-C1 Lokal:** GPU NVIDIA CUDA VRAM >= 8-12 GB & RAM >= 16-32 GB (`ComfyUI :8188`).<br>**Sub-C2 Cloud:** Laptop CPU 8 GB cukup (inferensi penuh di server BYOK berbayar) | `comfyui`, `make-an-anime`, `mocha`, `posewear`, `audio8-tts` | Generasi shot video AI/anime penuh dari nol (dengan estimasi biaya, cek hardware ketat, & blokir otomatis bila brief melarang AI visual) |

---

## 4. Skill Pendukung V2 Lainnya (On-Demand)

- **Diagram, Dokumen & Ekspor:** `stack-diagram`, `archify`, `excel-export`, `webbrain`, `ml-vision`.
- **UI Polish & Interaksi Tambahan:** `playwright-skill`, `motion-design-skill`, `motion-design`, `21st-dev`, `magic-ui`, `react-bits`, `animate-ui`, `cast`, `animejs`, `_jutsu` (15 sub-modul).

## 5. Skill Di Luar Domain Inti (Excluded / Khusus Eksperimen Terpisah)

- `3d-configurator-simulator`, `diorama`, `teardown`, `ohmygame-studio`, 10 modul `threejs-*`, `habblaud`, `logo-design`, `edge0`.
