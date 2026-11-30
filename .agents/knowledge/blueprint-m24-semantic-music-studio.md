# Blueprint Arsitektur M24: Semantic Music Video Studio (`/music-studio`) & Hardware-Aware AI Feasibility Advisor

> **Status:** `BLUEPRINT_APPROVED_FOR_PLANNING` | **Tanggal:** `2026-11-30` | **Pola Eksekusi:** Bertahap Per-Pilar (`M24A` -> `M24B` -> `M24C`) dengan Approval Gate di setiap akhir pilar.

---

## 1. Latar Belakang & Pintu Masuk Tunggal (*Single Door Entry*)

Di ekosistem *Content Rewards* (TikTok, Instagram Reels, YouTube Shorts), brief campaign musik terbagi menjadi **2 jenis fundamental**:

1. **Mode Clipping Footage Resmi (`visualSourceMode: 'approved_footage_only'`)** - sudah ditangani penuh di `/campaigns/:id/studio` (`M5`-`M23B`). Brief menyediakan folder video wajib (contoh: *Mumford & Sons x Chris Stapleton Live CMA*) dan melarang video di luar folder tersebut.
2. **Mode Sound-Only / Visual Bebas (`visualSourceMode: 'sound_only_free_visual'`)** - brief **hanya mewajibkan lagu/sound resmi**, sedangkan visual dibebaskan agar kreator membuat video sinematik, *aesthetic*, *storytelling*, *lyric-mood*, atau animasi yang selaras dengan **genre, lirik, dan emosi lagu**.

### Alur Pengalihan Cerdas dari Menu Campaign
```text
Menu Campaign (/campaigns -> /campaigns/:id/studio)
  -> Upload / Paste Brief (.pdf/.docx/.doc/teks)
  -> Brief Parser + Brief Capability Guard otomatis mendeteksi:
     1) visualSourceMode: 'approved_footage_only' | 'sound_only_free_visual'
     2) aiVisualPolicy: 'allowed' | 'forbidden_no_ai'
  -> Jika 'approved_footage_only': lanjut biasa di Studio Clipping (/campaigns/:id/studio)
  -> Jika 'sound_only_free_visual':
     Tampil Banner & Tombol 1-Klik "Buka di Semantic Music Video Studio (/music-studio?campaignId=...)"
  -> Output MP4 final dari /music-studio tetap tersimpan sebagai Clip milik Campaign asal
     (otomatis mewarisi Viral Score, Upload Playbook, Dewan Kritikus, Originality Shield, Kalender/Excel, & Autopsi/Payout Gate!)
```

---

## 2. Hardware-Aware Device Readiness Profiler & AI Feasibility Advisor

Sebelum pengguna memilih **Opsi A**, **Opsi B**, atau **Opsi C** di `/music-studio`, sistem WAJIB menjalankan **Device Readiness Profiler** lokal (read-only) untuk membaca spesifikasi nyata perangkat pengguna:
- **CPU:** Model, jumlah core fisik & thread logis (`os.cpus()` / CIM).
- **RAM:** Total RAM & RAM bebas aktual saat ini (`os.totalmem()`, `os.freemem()`).
- **GPU & VRAM:** Deteksi GPU terpasang & VRAM (`nvidia-smi` untuk CUDA NVIDIA, fallback `Win32_VideoController` / AMD / Intel iGPU).
- **Disk Bebas:** Kapasitas tersisa pada drive direktori `storage/`.
- **Hardware Encoder & Service Lokal:** Ketersediaan encoder FFmpeg (`h264_nvenc`, `h264_amf`, `h264_qsv`, `libx264`) dan apakah server `ComfyUI` lokal (`http://127.0.0.1:8188`) aktif.

Data telemetri nyata tersebut kemudian dibandingkan oleh **AI Feasibility Advisor** (plus aturan deterministik anti-halusinasi bila offline) terhadap tabel syarat minimum 3 opsi untuk menghasilkan **Laporan Kelayakan Perangkat 5 Dimensi**:
1. **Verdict Kelayakan:** `RECOMMENDED` (Hijau), `POSSIBLE_WITH_CAUTION` (Kuning), atau `NOT_RECOMMENDED_CLOUD_ONLY` (Merah - cegah crash/hang!).
2. **Dampak ke Perangkat (*Hardware Impact*):** Estimasi puncak penggunaan RAM, beban CPU/GPU, suhu, dan ruang temp disk.
3. **Estimasi Lama Produksi (*Render ETA*):** Hitungan realistis per video 15-30 detik sesuai jumlah core/VRAM perangkat.
4. **Ekspektasi Hasil (*Result Quality & Originality*):** Penjelasan jujur soal estetika sinematik, presisi sinkronisasi ketukan beat, risiko duplikat, dan kepatuhan brief (`aiVisualPolicy`).
5. **Potensi Bug Lapangan & Solusi Mitigasi Otomatis (*Known Pitfalls & Auto-Mitigations*):** Daftar risiko nyata (OOM, thermal throttle, rate-limit API, drift beat, emoji tofu) beserta langkah pencegahan otomatis yang sudah dipasang di engine.

### Baseline Profil Perangkat Pemilik Proyek Saat Ini (Terverifikasi `2026-11-30`)
- **CPU:** AMD Ryzen 3 7320U (4 Cores / 8 Threads)
- **RAM:** 8 GB total (`7.28 GB` usable, `~0.8-2.0 GB` bebas saat IDE + browser aktif)
- **GPU:** Integrated AMD Radeon Graphics (`512 MB` VRAM, non-CUDA / tanpa `nvidia-smi`)
- **Disk Bebas:** `~268 GB` (sangat lega)
- **Keputusan Otomatis untuk Perangkat Ini:**
  - **Opsi A (CPU 100% Gratis):** `RECOMMENDED` (Optimal & paling stabil).
  - **Opsi B (Hybrid Still-to-Film 2.5D via Cloud Image + FFmpeg Lokal):** `RECOMMENDED` (Dengan batas 4-6 keyframe per klip & concurrency `1` agar RAM 8 GB tetap aman).
  - **Opsi C1 (ComfyUI Lokal GPU):** `NOT_RECOMMENDED_CLOUD_ONLY` (VRAM 512 MB & RAM 8 GB tidak memenuhi syarat minimal CUDA 8-12 GB VRAM; dialihkan aman ke Opsi B atau Opsi C2 Cloud API).
  - **Opsi C2 (Cloud BYOK AI Video API):** `POSSIBLE_WITH_CAUTION` (Berjalan di server cloud, laptop hanya mengunduh & menggabungkan MP4; perlu konfirmasi estimasi biaya berbayar per detik).

---

## 3. Matriks Perbandingan Mendalam 3 Opsi Engine (`/music-studio`)

| Dimensi Evaluasi | Opsi A: 100% Gratis Lokal CPU (`M24A`-`M24B`) | Opsi B: Hybrid *Still-to-Film* 2.5D (`M24B`-`M24C`) | Opsi C: Full AI Video / Local GPU (`M24C` Opsional) |
| :--- | :--- | :--- | :--- |
| **Cara Kerja Visual** | (1) **Code-Artistic & Kinetic Lyric Canvas** (gaya `reelmimic`/`code-animation-prompts`: cat air, *anime-cel*, *pixel-art*, hujan/neon, tipografi lirik sinkron beat), **dan/atau** (2) **Semantic Stock & B-Roll Assembler** (Pexels/Pixabay gratis \$0 atau folder B-Roll lokal dipotong tepat di beat + Cinema Color Grade). | Generate 4-6 gambar sinematik/anime per lagu (lewat **BYOK Cloud Image** seperti Gemini Image/fal.ai atau unggah gambar sendiri), lalu mesin lokal (**`still-to-film` + `shot-director` + FFmpeg**) menganimasikan kamera 2.5D (*dolly/push-in/parallax*), efek atmosfer, transisi `xfade`, & lirik kinetik tepat di ketukan beat. | **Sub-C1 (ComfyUI Lokal `:8188`):** Model Wan2.1/Flux/LTX-Video berjalan di GPU lokal.<br>**Sub-C2 (Cloud BYOK Video):** API berbayar (fal.ai / Seedance / Veo / `make-an-anime`) merender tiap shot 5 detik lalu dijahit FFmpeg lokal ke beat lagu. |
| **Syarat Minimum Hardware** | CPU >= 4 core, RAM >= 8 GB, GPU terintegrasi cukup, Disk >= 5 GB bebas. | CPU >= 4 core, RAM >= 8 GB, koneksi internet untuk BYOK Image (0% VRAM lokal jika via Cloud Image). | **Lokal (C1):** GPU NVIDIA CUDA VRAM >= 8-12 GB, RAM >= 16-32 GB, Disk >= 40 GB bebas (model checkpoint).<br>**Cloud (C2):** CPU 4 core + RAM 8 GB cukup. |
| **Biaya Operasional** | **\$0 / video (100% Gratis)** | **Sangat Rendah / Gratis Tier** (4-6 gambar ~\$0.00 - \$0.15/video; 10x-20x lebih murah dari AI Video penuh) | **C1 Lokal:** \$0 API (listrik GPU).<br>**C2 Cloud:** Berbayar tinggi (~\$0.40 - \$2.50+ per video 15-30s tergantung provider). |
| **Dampak ke Perangkat (Impact)** | Beban CPU 60-85% singkat saat render; puncak RAM ~450-700 MB; disk temp ~40-80 MB per klip (dibersihkan otomatis). | Beban CPU 70-90% saat `zoompan`/parallax 2.5D; puncak RAM ~600-950 MB; wajib batasi 4-6 keyframe pada laptop 8 GB RAM. | **C1 Lokal pada RAM 8 GB / non-CUDA:** Crash OOM / hang sistem!<br>**C1 pada RTX 12GB+:** GPU 95-100%, suhu tinggi.<br>**C2 Cloud:** Beban laptop sangat ringan (~300 MB RAM untuk unduh + jahit FFmpeg). |
| **Estimasi Lama Proses (ETA 1 Klip 15-20s)** | **~15 - 35 detik** (Stock/B-Roll Beat-Sync) atau **~25 - 50 detik** (Code-Artistic render). | **~10 - 25 detik** (generasi 4-6 gambar cloud) + **~25 - 50 detik** (render kamera 2.5D & audio lokal) = total **~40 - 75 detik**. | **C1 Lokal RTX 12GB:** ~2 - 6 menit.<br>**C1 pada CPU-only:** > 45 menit (tidak layak).<br>**C2 Cloud API:** ~1 - 3 menit (antrean render cloud + stitching lokal). |
| **Kualitas Hasil (*Result*)** | Sangat tajam (1080x1920), 100% beat-synced, skor Originalitas tinggi (anti-duplikat), sangat aman untuk brief *"No AI Visuals"*. Visual *aesthetic* & atmosferik. | Sangat sinematik seperti MV/trailer film, konsistensi karakter & mood tinggi antar shot, gerak kamera terasa nyata (*shot-director*), cocok untuk hampir semua genre musik (folk, pop, rap, lo-fi, anime mood). | Gerakan subjek/karakter paling hidup (aksi penuh, ekspresi, efek dinamis anime/film), tetapi berisiko inkonsistensi antar-shot dan wajib mematuhi `aiVisualPolicy` brief. |
| **Bug Lapangan Utama & Solusi Mitigasi Otomatis** | 1. **Drift ketukan beat:** Mitigasi via perhitungan timeline presisi `computeEdlSegmentTimeline` + normalisasi FPS konstan.<br>2. **Stock footage kurang relevan:** Mitigasi via *Query Fallback* 3 lapis & pratinjau pilih-ganti klip sebelum render.<br>3. **Emoji lirik jadi kotak di Windows:** Mitigasi via `sanitizeAssBurnInText()`. | 1. **RAM 8 GB habis saat `zoompan` 1080p:** Mitigasi via render gerak setengah resolusi `540x960` lalu upscale SIMD bilinear (pola terverifikasi M19) + batas maks 6 keyframe.<br>2. **Gambar buram / beda rasio:** Mitigasi via paksa aspek 9:16 + upscale lanczos.<br>3. **Rate-limit API gambar:** Mitigasi via pacer & cache keyframe per shot (retry hanya shot gagal). | 1. **CUDA OOM / GPU tidak ada (C1):** Mitigasi via **Hardware Hard-Guard** yang mengunci C1 dan menawarkan otomatis C2 Cloud atau Opsi B.<br>2. **Tagihan API membengkak (C2):** Mitigasi via **Mandatory Cost Preview & Approval Gate** sebelum 1 sen pun dibelanjakan.<br>3. **Brief melarang AI Visual:** Mitigasi via **Payout Guard** (`aiVisualPolicy === 'forbidden_no_ai'`) yang memblokir Opsi B-AI & C. |

---

## 4. Sumber Audio & Mode Ekspor Suara di `/music-studio`

Mendukung 2 skenario lapangan *Song Seeding*:
1. **Upload Audio / Video Lagu (`.mp3`, `.wav`, `.m4a`, `.mp4`):**
   - Ekstraksi **BPM & Beat Grid** lokal (FFmpeg PCM onset/envelope + `detectAudioEnergyPeaks`), **Struktur Bagian Lagu** (*Intro -> Verse -> Build-Up -> Drop/Chorus -> Outro*), serta **Transkrip Lirik Ber-Timestamp** (Groq Whisper / Gemini Audio gratis).
2. **Mode Link Official Sound + Input Lirik & BPM Manual:**
   - Saat brief hanya memberi tautan sound TikTok/Reels tanpa file MP3, kreator cukup menempel lirik + perkiraan BPM/durasi -> studio merender video **Mute 0%** dengan ketukan visual presisi + panduan detik tempel *Official Sound* di aplikasi.
3. **Saklar Ekspor Suara Final:** `Sertakan Audio Lagu (100% Original, Speed 1.0x)` vs `Mute 0% Siap Tempel Official Sound Platform`.

---

## 5. Visual Planning Gate (ASCII Wireframe `/music-studio`)

```text
+------------------------------------------------------------------------------+
| SEMANTIC MUSIC VIDEO STUDIO (/music-studio)       [Campaign Terhubung: ...v] |
| Mode Brief: Sound-Only (Visual Bebas) | Izin AI Visual: Diizinkan / Dilarang |
+------------------------------------------------------------------------------+
| [PANEL 1: PROFIL PERANGKAT & ADVISOR KELAYAKAN AI]       [Pindai Ulang Spec] |
| CPU: Ryzen 3 (4C/8T) | RAM: 8 GB | GPU: AMD iGPU 512MB | Disk: 268 GB Bebas  |
| +-----------------------+ +-----------------------+ +----------------------+ |
| | OPSI A (CPU Gratis)   | | OPSI B (Still->Film)  | | OPSI C (AI Video)    | |
| | [DIREKOMENDASIKAN]    | | [DIREKOMENDASIKAN*]   | | [LOKAL: NON-CUDA]    | |
| | $0 | ~20-40s | Aman   | | Cloud Img + 2.5D Lok  | | Cloud Only (Berbayar)| |
| | [Lihat Detail Impact] | | [Lihat Detail Impact] | | [Lihat Detail Impact]| |
| +-----------------------+ +-----------------------+ +----------------------+ |
+------------------------------------------------------------------------------+
| [PANEL 2: AUDIO, BEAT GRID & SEMANTIC STORYBOARD]                            |
| Audio: [Upload .mp3/.wav/.mp4] ATAU [Mode Official Sound: Tempel Lirik+BPM]  |
| Analisis: Genre: Indie Folk Rock | Mood: Anthemic | BPM: 118 | 5 Beat Peaks  |
| [Buat Storyboard Sinematik (Shot-Director + Instagram-Agent Hook)]           |
+------------------------------------------------------------------------------+
| Shot #1 (0.0-3.2s | Chorus Drop) | Kamera: Push-In | Lirik: "..."            |
| Tema Visual: Golden hour crowd silhouette | Sumber: [Canvas/Stock/Img/AI]    |
| Shot #2 (3.2-7.0s | Harmony)     | Kamera: Pull-Out| Lirik: "..."            |
| ...                                                                          |
| Output Audio: (o) Audio Lagu 100%  ( ) Mute 0% (Tempel Official Sound)       |
| [Render Video Sinematik -> Simpan ke Campaign Clip + Skor Viral & Playbook]  |
+------------------------------------------------------------------------------+
```

---

## 6. Rencana Pembangunan Bertahap Per-Pilar (`Phased Pillar Workflow`)

Setiap pilar wajib melewati: **Review Task + Izin User -> Implementasi -> Testing + Self-Audit Edge-Case & Fix -> Laporan Before vs After -> Approval User -> Push GitHub -> Lanjut Pilar Berikutnya**:

1. **Pilar A (`M24A`) - Detektor Brief Sound-Only, Device Readiness Profiler & AI Feasibility Advisor + Fondasi Menu `/music-studio`:**
   - Tambah `visualSourceMode` (`approved_footage_only` | `sound_only_free_visual`) & `aiVisualPolicy` (`allowed` | `forbidden_no_ai`) di Brief Parser & Guard + banner pengalihan 1-klik dari Studio Campaign ke `/music-studio`.
   - Bangun `device-profiler.service.ts` + `feasibility-advisor.service.ts` (telemetri CPU/RAM/GPU/Disk/FFmpeg + laporan detail 5 dimensi untuk Opsi A, B, C).
   - Bangun `music-semantic-analyzer.service.ts` (BPM Beat Grid + Struktur Lagu + Lirik + Mood/Genre + Storyboard berbasis `shot-director` & Hook/Caption berbasis `instagram-agent`).
   - Halaman menu baru `/music-studio` (3 tema Switchable) menampilkan Profiler Perangkat, Analisis Feasibility Opsi A/B/C, dan Editor Storyboard Semantik.
2. **Pilar B (`M24B`) - Renderer Sinematik 100% Gratis (Opsi A) + Mesin Kamera *Still-to-Film* 2.5D Lokal (Opsi B):**
   - Implementasi **Opsi A:** *Code-Artistic / Kinetic Lyric Renderer* (gaya warna/partikel/tipografi sinkron beat) + *Semantic Stock / Local B-Roll Beat-Synced Assembler* (Pexels/Pixabay gratis opsional + folder B-Roll lokal).
   - Implementasi **Opsi B (Mesin Lokal):** *Still-to-Film 2.5D Camera Engine* (`zoompan` half-res anti-OOM + `shot-director` camera moves + transisi `xfade` terkunci ketukan beat) menerima gambar unggahan user maupun BYOK Cloud Image.
   - Integrasi penuh hasil render MP4 ke tabel `GenerationBatch` & `Clip` milik Campaign asal (otomatis mendapat Viral Score, Upload Playbook, Dewan Kritikus, Originality Shield, Kalender/Excel, & Autopsi/Payout Gate!).
3. **Pilar C (`M24C`) - Jembatan Opsional AI Visual Generator (Opsi B-Cloud Image & Opsi C ComfyUI Lokal / BYOK Video + `audio8-tts`):**
   - Adapter BYOK Cloud Image (Gemini Image / OpenAI / fal.ai) untuk mengisi keyframe Opsi B otomatis dari storyboard.
   - Adapter opsional **ComfyUI Lokal (`:8188`)** (hanya terbuka bila Hardware Profiler memverifikasi CUDA VRAM >= 8 GB + server aktif) & **BYOK Cloud Video** (Seedance / Veo / fal.ai) dengan **Mandatory Cost Estimate Gate** + guard keras `aiVisualPolicy`.
   - Opsi tambahan narasi **TTS (`audio8-tts`)** untuk menutup celah `ai_voiceover_dubbing_tts` di `/capabilities`.
