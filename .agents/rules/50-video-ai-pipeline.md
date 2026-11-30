# 50 - Video Pipeline (FFmpeg + EDL JSON) & AI Director Standards

## 1. Prinsip Deterministik: AI Merancang EDL, FFmpeg Mengeksekusi
- AI (BYOK LLM) **tidak** menulis string perintah shell FFmpeg secara bebas (rawan halusinasi syntax & celah keamanan).
- AI menghasilkan **EDL JSON (Edit Decision List)** atau **EDL Patch JSON** terstruktur sesuai skema **Zod**.
- Layer `FfmpegCommandBuilder` menerjemahkan EDL JSON tervalidasi menjadi array argumen `spawn('ffmpeg', args, { shell: false })`.

## 2. Validasi Batas Timestamp & Media Integrity
- Sebelum render dimulai, setiap segmen `[startSec, endSec]` dalam EDL wajib divalidasi:
  - `0 <= startSec < endSec <= actualDurationSec` (diambil dari `ffprobe`),
  - Total durasi akhir patuh terhadap rentang durasi wajib pada Brief Rulebook (atau memberi flag `brief_compliance: WARN/FAIL` yang transparan).
- Output standar upload TikTok & YouTube:
  - Codec Video: `libx264`, pixel format `yuv420p`, `-movflags +faststart` (agar langsung bisa diputar cepat di HP/browser), resolusi `1080x1920` (9:16) atau `1920x1080` (16:9), FPS konstan `30` (atau ikut sumber jika 60fps).
  - Codec Audio: `aac` 192kbps 48kHz stereo (atau audio track diam valid jika `muteOriginal: true` agar tidak ditolak oleh beberapa parser platform).

## 3. Resep Audio Lapangan (Wajib Mendukung Skenario Content Rewards)
- **Original Normal (`originalVolume: 1.0`, `muteOriginal: false`):** Terapkan `loudnorm=I=-14:TP=-1.5:LRA=11` agar volume setara standar TikTok/YouTube.
- **Original Ducking (`originalVolume: 0.15 - 0.30`):** Kecilkan volume asli secara mulus agar siap ditumpuk *Trending Sound* langsung di aplikasi TikTok/YouTube.
- **Mute Original Total (`muteOriginal: true` / `originalVolume: 0`):** Hapus/bisukan audio asli (ganti track hening valid) dan otomatis perbarui instruksi audio di Upload Playbook agar kreator tahu video ini disiapkan 100% untuk sound platform.

## 4. Safe-Zone Subtitle & Hook Banner (Kalibrasi HP 2026)
- Gunakan koordinat safe-zone terukur untuk frame `1080x1920`:
  - **TikTok Safe-Zone:** Hindari `9%-10%` atas (tab `Teman | Mengikuti | Saran` + Search), `20%` kanan (avatar+, like, comment, bookmark, share, sound disc -> `MarginR >= 215px`), dan `29%-30%` bawah (efek, kreator, caption 2 baris, audio ticker -> `MarginV >= 560px`, default `verticalOffsetPct = 66%`).
  - **YouTube Shorts Safe-Zone:** Hindari `9%` pojok kanan atas (`Search` + `...`), `18%-20%` kanan (`MarginR >= 195px`), dan `22%-23%` bawah (`Avatar + @Handle + Subscribe` + judul -> `MarginV >= 440px`, default `verticalOffsetPct = 72%`).
  - **CTA Overlay (`CtaOverlay`):** Posisikan rapi tepat di tepi bawah zona aman (`565px` TikTok / `455px` YT Shorts) agar tidak menutupi wajah/mulut pembicara maupun bertabrakan dengan metadata platform.
- Setiap kali user mengubah gaya atau memperbaiki typo subtitle lewat *Inline Subtitle Editor*, file `.ass` & `.srt` diperbarui lalu dirender ulang tanpa mengubah potongan video kecuali diminta.

## 5. Ketahanan Queue, Estimasi Token & Hygiene Storage (Zero Silent Auto-Delete)
- Sebelum mengeksekusi batch generate, tampilkan estimasi jumlah token input/output agar user dapat mengontrol biaya API BYOK.
- Terapkan Free-Tier RPM Pacer, retry `429/503`, Gemini Model Waterfall (`pro -> flash -> flash-lite`), dan izinkan **Partial Batch Retry** (ulang 1 clip yang gagal saja).
- **Zero Silent Auto-Delete Policy (`M18`):** Sistem **dilarang** menghapus video hasil generate atau video mentah secara diam-diam di background. Pembersihan selalu didahului peringatan retensi (`14/30 hari` tanpa interaksi/jadwal atau melewati kuota disk), pratinjau Dry-Run MB, opsi **Arsip Ringan** (hapus MP4 saja, pertahankan Skor/Playbook/Kalender/Excel), opsi **Pin/Snooze**, proteksi kunci HTTP `409` bila ada `render_jobs` aktif, serta audit log ke `storage_cleanup_logs`.

## 6. Multi-Video Director, Anti-Cut Speech Boundary & Kunci Bahasa Target Negara
- **Multi-Video Utilization:** Jika campaign memiliki >1 `raw_video`, `render-queue.worker.ts` wajib meneruskan SELURUH `rawVideos[]` (beserta transkrip, durasi, dan silence masing-masing) ke `planMultiVariantEdls()` agar variasi terdistribusi lintas semua video mentah (termasuk `auto_face_track` per `mediaAssetId`).
- **Anti-Mid-Sentence Cutoff (`snapSegmentToSpeechBoundary`):** Setiap segmen (baik dari AI maupun heuristik) wajib diselaraskan ke batas akhir kalimat (tanda baca `.!?` atau jeda bicara `>= 0.38s`) dan mengikuti `clipEndingMode`: `complete_story` (tuntas sampai akhir kalimat / penuh bila muat batas brief), `full_source` (utuh 0 hingga durasi penuh), atau `part_series` (berurutan Part 1 -> Part 2 lengkap dengan CTA teaser).
- **Target-Country Content Language Lock (`resolveContentLanguage`):** Seluruh teks yang terbaca audiens & algoritma platform (`angleTitle`, `hookBanner.text`, `ctaText`, `titleOptions`, `captionDescription`, `hashtags`, `pinnedComments`) WAJIB 100% mengikuti bahasa target negara (Bahasa Inggris untuk `US`/`UK`/`AU`/`CA`/`SG`/`GLOBAL`, bebas teks & hashtag Indonesia seperti `#tiktokindonesia`), sementara catatan evaluasi internal studio tetap berbahasa Indonesia human-friendly untuk kreator.

## 7. Multimodal Cinema Remix Engine & FFmpeg Cinema VFX (`M19` - 100% Gratis)
- **Zero Thinking-Token Truncation:** Untuk model `gemini-2.5-flash*`, kirim `thinkingConfig: { thinkingBudget: 0 }` (dengan auto-retry tanpa field itu bila model baru seperti `gemini-3.5-flash` mengembalikan `400`) serta waterfall otomatis ke `gemini-2.5-flash -> gemini-2.5-flash-lite` bila model mengembalikan `404`/`429`.
- **Vision Storyboard Indexing:** Sebelum menyusun EDL `cinema_remix`, ekstrak contact-sheet `3x2` lokal per video (`vision-storyboard.service.ts`) lalu hapus file temp segera setelah dibaca base64 agar Gemini Vision benar-benar melihat adegan visual semua video mentah.
- **True Cross-Video Remix & VFX:** Mode default `cinema_remix` menggabungkan segmen lintas video (`>= 2` `mediaAssetId` dalam 1 klip) dengan normalisasi timebase `fps=30,format=yuv420p,setsar=1,settb=AVTB` agar `xfade` + `acrossfade` stabil di FFmpeg 8.1.2, dilengkapi 5 preset Cinema Color Grading, per-segment Speed Ramp (`0.6x-1.6x`), `zoompan d=1` camera motion, serta pelaporan transparan `edl.directorMode` & `edl.directorNote` (tanpa fallback diam-diam).

## 8. Precision Subtitle Sync & Smart Anti-Double-Caption (`M20` - 100% Gratis)
- **Single-Formula Timeline Math (`computeEdlSegmentTimeline`):** `ass-subtitle.builder.ts` dan `edl-renderer.service.ts` WAJIB berbagi rumus kompensasi `speed` (`(endSec - startSec) / speed`) dan overlap transisi `xfade` (`td`) agar timestamp `.ass`/`.srt` selalu 100% sinkron hingga akhir video tanpa drift atau timestamp terbalik.
- **Anti-Hallucination & Segment/Silence Isolation:** Saring seluruh token tanda baca murni Whisper (`"."`, `"..."`, `"[Music]"`) di `stt.adapter.ts` & `ass-subtitle.builder.ts`, dan WAJIB pecah pengelompokan cue saat berpindah `segIndex` atau melintasi jeda hening `>= 0.65s` agar subtitle tidak pernah ditarik mundur muncul lebih awal di detik `0:00`.
- **Deteksi 3 Lapis Subtitle Bawaan (Anti-Double Subtitle):** (1) Deteksi trek `subtitle` lunak di `media-probe.service.ts`; (2) Pemindaian 1x ter-cache permanen via Gemini Vision pada contact-sheet `3x2` di `embedded-caption-detector.service.ts`; (3) Saklar manual override per video mentah (`PATCH /api/media/:mediaId/embedded-subtitle`) + opsi `captionOverlapMode` (`auto_skip_embedded` default). Segmen yang berasal dari video bersubtitle bawaan otomatis dilewati saat burn-in ASS, sementara segmen dari video bersih tetap mendapat subtitle sinkron.
- **Clean Viewer-Facing Hook Banner:** Dilarang menyisipkan tag demografi atau kode negara dalam kurung seperti `(Young Creators & Professionals)` atau `(US)` pada teks layar `hookBanner.text`.

## 9. Multi-Persona Critic Council & Anti-Hallucination Re-Editor (`M21` - 100% Gratis)
- **Grounded Critic Injection (`critic-council.service.ts`):** Dewan Kritikus (9 peran: `general_audience`, `target_matrix`, `roger_ebert`, `cinema_poetica`, `pauline_kael`, `shandy_gasella`, `cine_crib`, `tony_zhou`, `mark_kermode`; kombinasi 1-3 peran per sesi) WAJIB diberi *Engine Capability Manifest* dan fakta EDL aktual (beserta contact-sheet visual bila Gemini Vision aktif). Dilarang menyarankan aksi di luar kemampuan FFmpeg EDL v1.1 dan dilarang menghasilkan frase AI slop maupun em-dash.
- **Anti-Hallucination Patch Verifier (`verifyAndDiffEdlPatch`):** Sebelum `renderEdlToMp4()` dieksekusi pada `POST /regenerate` (serta pada `POST /preview-patch`), seluruh `segmentsPatch` wajib diverifikasi terhadap `availableSources[]` aktual (memulihkan `mediaAssetId` fiktif dan clamp `endSec <= durationSec`), dikunci bahasanya sesuai negara target, dihitung diff nyatanya (`appliedChanges[]`), dan ditolak dengan HTTP `422 PATCH_NO_EFFECTIVE_CHANGE` jika patch tidak menghasilkan perubahan efektif (Zero Silent No-Op Guard).
- **HD & YouTube 16:9 Cover Export:** Unduhan kandidat cover tidak boleh memakai preview `320px`; endpoint `?download=1&format=hd|yt16x9` mengekstrak langsung dari `video.mp4` (`-q:v 2`) dalam resolusi Full HD asli atau Thumbnail YouTube `1280x720` (`fit-blur-bg` 16:9).

## 10. Originality Shield, Post-Upload Autopsy & 70/30 Campaign Memory (`M22` - 100% Gratis)
- **Pre-Upload Anti-Duplicate Shield (`originality-shield.service.ts`):** Setiap render FFmpeg wajib menyertakan `-map_metadata -1` untuk menghapus jejak metadata sumber lama. Namun perlindungan utama harus mengukur 64-bit Visual dHash/pixel delta terhadap raw video, transformasi struktur edit, dan transformasi sidik jari audio. Keluaran bersifat **soft advisory** (skor + rekomendasi 1-klik ke Edit Prompt), **dilarang keras** menjadi hard-block yang melarang ekspor.
- **Screenshot Pre-Fill Confirmation & Bulk CSV Upsert (`performance-autopsy.service.ts`):** Ekstraksi Gemini Vision dari screenshot analytics hanya mengisi form (*pre-fill*, tidak auto-save) agar user memverifikasi angka dalam 2 detik sebelum menyimpan. Import CSV YouTube Studio wajib melakukan **Bulk Upsert** berdasarkan `(campaignId, platform, externalVideoId)` tanpa duplikasi sampel.
- **Rolling Campaign Playbook 70/30 (`campaign-memory.service.ts`):** Hanya ringkasan terdistilasi (maks 3 Winning Hooks, 3 Retention Killers, 3 Active Guardrails) yang disuntikkan ke AI Director (~200 token). Aturan baru hanya naik status menjadi `strong_rule` / `activeGuardrails` jika konsisten di `>= 3` video (`collecting` <3 -> hipotesis ringan, `emerging` 3-4, `proven` >=5), dengan rasio wajib **70% Eksploitasi / 30% Eksplorasi** agar variasi tidak cepat jenuh.

## 11. Brief Musik Live Performance, Energy Peak Detector & Payout Qualification Gate (M23B)
- **Strict Keep Original Audio Lock (`audioPolicy: 'strict_keep_original'`):** Ketika brief mewajibkan audio live asli tanpa musik tambahan, `edl-director.service.ts`, `edl-patcher.service.ts`, `viral-evaluator.service.ts`, `performance-autopsy.service.ts`, dan `originality-shield.service.ts` (Mode Aman Musik Live) WAJIB mengunci `originalVolume = 1.0`, `muteOriginal = false`, `speed = 1.0` (anti pitch-shift), serta melarang rekomendasi ducking/trending sound yang dapat menggugurkan payout.
- **Musical Energy Peak Detector (`media-probe.service.ts`):** Analisis puncak energi audio lokal 100% gratis lewat FFmpeg PCM `s16le` 8kHz mono (`detectAudioEnergyPeaks`) mencari Top 5 momen klimaks lagu/harmoni/sorakan terpisah agar AI Director membuka variasi klip pada momen musikal terkuat meski tanpa dialog bicara.
- **ASS Flexible Text Case & Safe Emoji Burn-In (`ass-subtitle.builder.ts`):** Hormati `hookBanner.textCase` (`lowercase` / `preserve` / `uppercase`) + gaya `HookClean` tanpa kotak hitam tebal, dan bersihkan karakter emoji warna (`\p{Extended_Pictographic}`) saat burn-in ASS agar bebas kotak kosong (*tofu*) di Windows `libass` sambil tetap menjaga emoji asli pada caption Upload Playbook.
- **Payout Qualification Gate (`performance-autopsy.service.ts`):** Validasi otomatis `views >= minViewsToSubmit` dan **Standard Engagement Rate** (`(likes + comments + shares + saves) / views * 100`) terhadap tabel tier platform (`tiktok`, `instagram_reels`, `youtube_shorts`) dari brief.

## 12. Semantic Music Video Studio (`/music-studio`), 3-Opsi Engine & Hardware Feasibility Guard (M24)
- **Single-Door Brief Classification:** Setiap brief musik tetap diunggah melalui menu Campaign (`/campaigns/:id/studio`). Brief Parser wajib mendeteksi `visualSourceMode` (`approved_footage_only` -> tetap di Studio Clipping vs `sound_only_free_visual` -> arahkan 1-klik ke `/music-studio`) dan `aiVisualPolicy` (`allowed` vs `forbidden_no_ai`).
- **Hardware-Aware Device Profiler & AI Feasibility Advisor (WAJIB Sebelum Memilih Opsi B / C):** Sebelum mengaktifkan Opsi A (CPU 100% Gratis), Opsi B (Hybrid Still-to-Film 2.5D), atau Opsi C (GPU Lokal ComfyUI / Cloud BYOK AI Video), backend wajib membaca spesifikasi nyata perangkat (CPU, RAM total & bebas, GPU & VRAM via `nvidia-smi`/CIM, disk bebas, hardware encoder, status ComfyUI `:8188`) dan menyajikan laporan detail 5 dimensi: Kelayakan, Dampak Hardware, Estimasi Lama Render, Ekspektasi Hasil, serta Daftar Potensi Bug & Solusi Mitigasi.
- **Hard Guard Anti-Crash & Anti-Payout Rejection:**
  - Jika perangkat tidak memiliki GPU NVIDIA CUDA VRAM >= 8 GB atau RAM < 16 GB, **Sub-Opsi C1 (ComfyUI Lokal)** WAJIB ditandai `NOT_RECOMMENDED_CLOUD_ONLY` agar laptop tidak crash/OOM, dan diarahkan ke Opsi A, Opsi B (Cloud Image + 2.5D Lokal), atau Opsi C2 (Cloud BYOK dengan konfirmasi estimasi biaya).
  - Jika brief memiliki `aiVisualPolicy === 'forbidden_no_ai'`, generator gambar/video AI pada Opsi B & C WAJIB diblokir dan dialihkan ke visual bebas AI (Opsi A Code-Artistic / Free Stock / B-Roll Lokal).
- **Integrasi Penuh ke Pipa Campaign:** Video final hasil `/music-studio` wajib disimpan sebagai `Clip` di dalam Campaign asal sehingga otomatis mendapat Viral Score, Upload Playbook (`instagram-agent`), Dewan Kritikus (`M21`), Originality Shield (`M22`), Kalender/Excel (`M14`), dan Autopsi/Payout Gate (`M22`/`M23B`).
- **Blueprint Lengkap:** Lihat [.agents/knowledge/blueprint-m24-semantic-music-studio.md](../knowledge/blueprint-m24-semantic-music-studio.md).
