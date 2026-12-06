import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CapabilityCategory, CapabilityStatus } from '@clip/shared';

export interface IndexedDocModule {
  id: string;
  title: string;
  category: string;
  route: string;
  milestone: string;
  status: string;
  tags: string[];
  relPath: string;
}

export interface EngineCapabilitySpec {
  key: string;
  label: string;
  category: CapabilityCategory;
  status: CapabilityStatus;
  moduleRef: string | null;
  fact: string;
  plannedUpgrade?: string;
}

export interface SystemCapabilitySnapshot {
  systemVersion: string;
  docsIndexedCount: number;
  docsRootAvailable: boolean;
  docModules: IndexedDocModule[];
  engineSpecs: EngineCapabilitySpec[];
  loadedAt: string;
}

export const CURRENT_SYSTEM_VERSION = 'v2.14.0-M26E';

// Katalog fakta kemampuan engine aktual saat ini (diperbarui setiap milestone baru dirilis)
export const ENGINE_CAPABILITY_MANIFEST: EngineCapabilitySpec[] = [
  {
    key: 'platform_tiktok_youtube',
    label: 'Platform TikTok (9:16), Instagram Reels (9:16), YouTube Shorts (9:16), YouTube Long (16:9)',
    category: 'platform',
    status: 'supported',
    moduleRef: 'M6/M23B AI Video Generator',
    fact: 'Mendukung ekspor 9:16 & 16:9 H.264/AAC siap tayang TikTok, Instagram Reels, dan YouTube lengkap dengan Safe-Zone overlay 2026.'
  },
  {
    key: 'instagram_reels_target',
    label: 'Platform Target Khusus Instagram Reels',
    category: 'platform',
    status: 'supported',
    moduleRef: 'M23B Music & Reels Pack',
    fact: 'Instagram Reels 9:16 sudah tersedia penuh di PlatformTargetSchema, Brief Parser, Target Matrix Generator, Safe-Zone, Upload Playbook, dan Autopsi Performa.'
  },
  {
    key: 'strict_keep_live_audio_lock',
    label: 'Kunci Audio Live Asli 100% (Anti-Ducking, Anti-BGM, Anti-Pitch Shift)',
    category: 'audio',
    status: 'supported',
    moduleRef: 'M23B Strict Live Audio Lock + Originality Shield Mode Aman Musik',
    fact: 'Mode audioPolicy strict_keep_original mengunci originalVolume=1.0, muteOriginal=false, speed=1.0, Upload Playbook anti-BGM, dan Originality Shield Mode Aman Musik Live.'
  },
  {
    key: 'music_energy_peak_detector',
    label: 'Detektor Klimaks Musik, Harmoni & Sorakan Penonton (Audio Energy Peak)',
    category: 'audio',
    status: 'supported',
    moduleRef: 'M23B Media Probe Energy Peak Detector',
    fact: 'Media Probe memindai puncak energi audio 100% lokal via FFmpeg PCM RMS 8kHz mono untuk menemukan Top 5 detik klimaks musik agar AI Director langsung membuka pada momen terkuat.'
  },
  {
    key: 'lowercase_onscreen_text_bank',
    label: 'Aturan Huruf On-Screen Text (Lowercase/Preserve) & Bank Kalimat per Angle',
    category: 'subtitle',
    status: 'supported',
    moduleRef: 'M23B Brief Parser + ASS Clean Caption Builder',
    fact: 'Mendukung textCase lowercase/preserve/uppercase, gaya clean_caption tanpa kotak gelap tebal, serta ekstraksi otomatis bank kalimat per angle dari brief.'
  },
  {
    key: 'safe_emoji_ass_render',
    label: 'Penanganan Aman Emoji Warna pada Burn-In Teks FFmpeg Windows',
    category: 'subtitle',
    status: 'supported',
    moduleRef: 'M23B ASS Emoji Sanitizer',
    fact: 'Emoji warna disanitasi bersih saat burn-in ASS (bebas kotak kosong di Windows libass) sambil tetap menjaga emoji asli pada teks caption copy-paste di Upload Playbook.'
  },
  {
    key: 'single_min_duration_parser',
    label: 'Ekstraktor Durasi Minimum Tunggal ("8 seconds minimum")',
    category: 'workflow',
    status: 'supported',
    moduleRef: 'M23B Brief Parser',
    fact: 'Parser lokal dan AI menangkap pola durasi minimum tunggal ("8 seconds minimum", "at least 8 seconds", "minimal 8 detik") secara akurat.'
  },
  {
    key: 'brief_payout_qualification_gate',
    label: 'Gerbang Kelayakan Pencairan Payout & Tabel Minimum Engagement Rate',
    category: 'payout',
    status: 'supported',
    moduleRef: 'M23B Payout Qualification Gate di Tab Autopsi',
    fact: 'Tab Autopsi otomatis memverifikasi batas minimum views submit (misal >= 2.000 views), tabel minimum Engagement Rate per platform/tier view, dan checklist syarat bukti screen-record.'
  },
  {
    key: 'real_frame_cover_non_ai',
    label: 'Pemilih Cover Frame Asli Video (100% Non-AI, HD & YouTube 16:9)',
    category: 'visual',
    status: 'supported',
    moduleRef: 'M13/M21 Cover Selector & Downloader',
    fact: 'Seluruh kandidat cover dan unduhan HD/YT 16:9 diekstrak langsung dari frame asli video MP4 (100% bebas AI-generated cover).'
  },
  {
    key: 'anti_double_subtitle_guard',
    label: 'Deteksi 3 Lapis Subtitle Bawaan & Anti-Double Caption',
    category: 'subtitle',
    status: 'supported',
    moduleRef: 'M20 Precision Subtitle Sync & Embedded Detector',
    fact: 'Otomatis mendeteksi subtitle tertanam (ffprobe + Gemini Vision cached + saklar manual) dan melewati burn-in pada segmen bersubtitle bawaan.'
  },
  {
    key: 'multi_video_cinema_remix',
    label: 'Multi-Video Cinema Remix, Transisi xfade & Color Grading',
    category: 'visual',
    status: 'supported',
    moduleRef: 'M19 AI Multimodal Cinema Director',
    fact: 'Menggabungkan beberapa video mentah lintas adegan dengan transisi xfade/acrossfade, 5 preset color grading, dan gerak kamera zoompan.'
  },
  {
    key: 'post_upload_autopsy_and_memory',
    label: 'Autopsi Algoritma 4 Pilar, Originality Shield & Memori 70/30',
    category: 'payout',
    status: 'supported',
    moduleRef: 'M22 Algorithm Autopsy & Campaign Memory',
    fact: 'Mendukung Screenshot Analytics Pre-Fill, Import CSV YouTube Studio Bulk Upsert, Originality Shield dHash + -map_metadata -1, dan Rolling Playbook 70/30.'
  },
  {
    key: 'sound_only_semantic_music_studio',
    label: 'Deteksi Brief Sound-Only, Device Feasibility Advisor & Semantic Storyboard (/music-studio)',
    category: 'workflow',
    status: 'supported',
    moduleRef: 'M24A Semantic Music Video Studio',
    fact: 'Otomatis mendeteksi brief sound-only visual bebas & izin AI visual, memindai hardware nyata untuk Opsi A/B/C, mengekstrak BPM Beat Grid lokal, serta menyusun Storyboard Shot-Director & Hook/Caption Linter.'
  },
  {
    key: 'semantic_music_video_renderer',
    label: 'Renderer MP4 Otomatis Opsi A (CPU) & Opsi B (Still-to-Film 2.5D) di /music-studio',
    category: 'visual',
    status: 'supported',
    moduleRef: 'M24B Local CPU & Still-to-Film 2.5D Music Video Renderer',
    fact: 'Mendukung render MP4 1080x1920 30 FPS 100% lokal (Opsi A1 Code-Artistic Canvas, Opsi A2 Local B-Roll Beat-Sync, Opsi B Still-to-Film 2.5D half-res 540x960) dan otomatis menyatu ke Clip Campaign (Viral Score, Playbook, Originality Shield, Kalender/Excel, & Autopsi).'
  },
  {
    key: 'ai_visual_bridge_cost_and_gpu_guarded',
    label: 'Jembatan AI Visual Opsional (Gratis Pollinations / BYOK Cloud Image / ComfyUI CUDA Guard / Cloud Video Cost Gate)',
    category: 'visual',
    status: 'supported',
    moduleRef: 'M24C AI Visual Bridge & Cost/GPU/Payout Guard',
    fact: 'Mengisi keyframe Opsi B 2.5D otomatis (mode $0 Pollinations atau BYOK Gemini/OpenAI/fal.ai), jembatan ComfyUI lokal/LAN dengan Hardware Hard-Guard CUDA >= 8 GB + validator API Prompt JSON, serta Cloud Video dengan Mandatory Cost Approval Token & Payout Guard 403.'
  },
  {
    key: 'cloud_folder_direct_import',
    label: 'Sinkronisasi Langsung Folder Cloud (Dropbox / Google Drive / Frame.io)',
    category: 'ingestion',
    status: 'gap',
    moduleRef: null,
    fact: 'Studio lokal menerima upload file langsung hingga 2 GB via chunked upload, namun belum mendukung tarikan otomatis tautan folder Dropbox atau Google Drive.',
    plannedUpgrade: 'Tambahkan downloader tautan publik Dropbox/Google Drive opsional dengan pratinjau daftar file sebelum diunduh ke storage lokal.'
  },
  {
    key: 'ai_voiceover_dubbing_tts',
    label: 'AI Voiceover / Dubbing Narasi Otomatis (TTS + Auto-Ducking FFmpeg)',
    category: 'audio',
    status: 'supported',
    moduleRef: 'M24C Voiceover TTS (Windows Offline Gratis / Audio8 TTS / OpenAI TTS + FFmpeg Mixer)',
    fact: 'Mendukung sintesis narasi 100% gratis lokal (Windows Offline SAPI & server lokal/LAN audio8-tts chunking <= 150 karakter), BYOK OpenAI TTS, serta upload VO dengan normalisasi -14 LUFS dan auto-ducking lagu latar 25% di renderer FFmpeg (terkunci aman bila brief mewajibkan audio live asli).'
  },
  {
    key: 'smart_transition_sfx_engine',
    label: 'Smart Transition & Hook SFX Audio Engine ($0 CPU Procedural DSP + Opsional earshot CLI)',
    category: 'audio',
    status: 'supported',
    moduleRef: 'M25A Smart Transition & Hook SFX Engine',
    fact: 'Menghasilkan 6 efek suara transisi & hook stereo 48kHz gratis lokal (whoosh, riser, impact boom, hook pop, shutter, wood tick) dengan penempatan milidetik t - peak_s + limiter anti-clipping pada Clip Auto-Editor & /music-studio (otomatis terkunci mati untuk Live Audio & Mute 0%).'
  },
  {
    key: 'retake_mistake_cutter_and_audio_qa',
    label: 'Talking-Head Retake/Mistake Cutter (Review-Gated) & Audio Mix Loudness QA Meter (BS.1770)',
    category: 'audio',
    status: 'supported',
    moduleRef: 'M25B Retake Cutter & Audio Mix QA Meter',
    fact: 'Memindai salah ucap, gagap, dan retake dari transkrip kata secara review-gated ($0, dengan pengecualian penekanan retoris & bypass Live Audio) serta mengukur Integrated LUFS, True Peak (dBTP), dan LRA pasca-render via FFmpeg ebur128.'
  },
  {
    key: 'in_app_interactive_guide',
    label: 'Panduan Interaktif Dalam Aplikasi (/guide), Tur Per-Menu + Skip & Contextual Troubleshooter',
    category: 'workflow',
    status: 'supported',
    moduleRef: 'M25C In-App Interactive Guide & Contextual Troubleshooter',
    fact: 'Menyediakan menu /guide (Live Quick-Start Checklist, 4 Alur Workcase, direktori tur 13 rute, dan pencarian troubleshooting), Welcome Modal user baru dengan tombol Lewati/Skip persisten per akun, tombol Panduan (?) di seluruh 3 tema, serta Laci Solusi kontekstual yang terhubung ke kode error aktual backend ($0 lokal).'
  },
  {
    key: 'dual_workspace_suite_hub',
    label: 'Company Profile Suite (/), Context-Aware Login, Workspace Switcher 1-Klik & Tenggat Campaign',
    category: 'workflow',
    status: 'supported',
    moduleRef: 'M26A Dual-Workspace Suite Hub & Campaign Deadline',
    fact: 'Menyediakan halaman Company Profile publik/autentikasi (/), endpoint publik zero-PII /api/system/public-overview, login kontekstual (?workspace=clipper|affiliate), jembatan pindah workspace 1-klik di seluruh 3 tema, hub Affiliate jujur (/affiliate), serta input tenggat waktu campaign anti-geser timezone WIB.'
  },
  {
    key: 'interactive_drag_drop_calendar',
    label: 'Kalender Timeline Interaktif Drag & Drop Gaya Google Calendar (/calendar), Guard Deadline & Anti-Bentrok',
    category: 'workflow',
    status: 'supported',
    moduleRef: 'M26B Interactive Google-Calendar Drag & Drop Timeline',
    fact: 'Menyediakan grid Mingguan 7 Hari (Pagi/Siang/Malam) & Bulanan bergaya Google Calendar dengan Dock Siap Upload, Drag & Drop beranimasi FLIP/Spring, Toast Undo 5 detik, Garis & Guard Deadline Campaign, Auto-Schedule Before Deadline, deteksi bentrok jam < 2 jam, pin evaluasi H+1/H+3/H+7, Quick-Move mobile 390px, ekspor .ics, serta laporan Excel 3-sheet.'
  },
  {
    key: 'affiliate_product_and_ugc_vault',
    label: 'Brankas Produk Affiliate (TikTok Shop/Shopee/Tokopedia), Parser Anti-Overclaim & Brankas Talent UGC',
    category: 'workflow',
    status: 'supported',
    moduleRef: 'M26C Affiliate Product Vault & UGC Talent Vault',
    fact: 'Menyediakan penyimpanan produk + lampiran foto/video (FFprobe), kalkulator komisi transparan, parser informasi produk $0 + opt-in AI BYOK, Anti-Overclaim & Anti-Cross-Marketplace Guard, serta Brankas Talent UGC (foto wajah/tubuh, klip reaksi Tier 1, sampel suara) dengan Hard-Guard persetujuan kepemilikan lokal.'
  },
  {
    key: 'affiliate_video_generator_3tier',
    label: 'Generator Video Afiliasi 3-Tier (/affiliate/studio), Safe-Zone Keranjang Marketplace & Sprint 7 Hari',
    category: 'visual',
    status: 'supported',
    moduleRef: 'M26D Affiliate Video Generator 3-Tier & 7-Day Sprint',
    fact: 'Merender video afiliasi 1080x1920 30 FPS lokal $0 pada Tier 1 (Real UGC Split-Screen/PiP) & Tier 2 (Photo 2.5D hemat RAM 540x960) dengan ASS Safe-Zone di atas Keranjang Kuning/Oranye/Hijau, Smart SFX $0, TTS lokal, BS.1770 Audio QA, Tier 3 Hardware Guard, Pre-Flight Anti-Overclaim Guard, berbagi antrean render concurrency=1, dan Auto-Generate Sprint 7 Hari langsung ke Google Calendar.'
  },
  {
    key: 'virtual_team_audit_hub',
    label: 'Pusat Audit & Evaluasi Tim Virtual 4 Peran (/audit) untuk Clipper & Affiliate',
    category: 'payout',
    status: 'supported',
    moduleRef: 'M26E Virtual Team Audit Hub (4 Independent Roles)',
    fact: 'Mengevaluasi konten Clipper & Affiliate pada tahap Pre-Flight, H+1, H+3, H+7, H+14, hingga H+30 lewat 4 peran independen (Creative, Editor/QA, Growth, Revenue) secara deterministik $0 + opt-in AI BYOK, Early-Stage Guard anti-KILL prematur, vonis SCALE/ITERATE/KILL, dan 1-klik Auto-Feed Sprint 7 Hari berikutnya (70% Exploit / 30% Explore).'
  },
  {
    key: 'export_4k_60fps_preset',
    label: 'Preset Render Ultra-HD 4K / 60 FPS',
    category: 'visual',
    status: 'partial',
    moduleRef: 'M6 FFmpeg Renderer',
    fact: 'Renderer lokal saat ini dioptimalkan pada 1080x1920 / 1920x1080 30 FPS untuk kecepatan CPU laptop; opsi ekspor 4K atau 60 FPS belum dibuka di UI.',
    plannedUpgrade: 'Tambahkan opsi resolusi & 60 FPS opsional di pengaturan ekspor dengan estimasi beban CPU lokal.'
  }
];

let cachedSnapshot: SystemCapabilitySnapshot | null = null;

function resolveWorkspaceRoot(): string {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    process.cwd(),
    path.resolve(process.cwd(), '..', '..'),
    path.resolve(__dirname, '..', '..', '..', '..', '..'),
    path.resolve(__dirname, '..', '..', '..', '..')
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, '.agents', 'menu-docs', 'README.md'))) {
      return dir;
    }
  }
  return process.cwd();
}

function parseFrontmatterSimple(markdown: string): Record<string, string | string[]> {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const result: Record<string, string | string[]> = {};
  const lines = match[1].split(/\r?\n/);
  for (const line of lines) {
    const kv = line.match(/^([a-zA-Z0-9_]+):\s*(.+)$/);
    if (!kv) continue;
    const key = kv[1].trim();
    const rawVal = kv[2].trim();
    if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
      result[key] = rawVal
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean);
    } else {
      result[key] = rawVal.replace(/^["']|["']$/g, '');
    }
  }
  return result;
}

function indexMenuDocsFromWorkspace(rootDir: string): { available: boolean; modules: IndexedDocModule[] } {
  const readmePath = path.join(rootDir, '.agents', 'menu-docs', 'README.md');
  if (!fs.existsSync(readmePath)) {
    return { available: false, modules: [] };
  }

  const readmeContent = fs.readFileSync(readmePath, 'utf8');
  const modules: IndexedDocModule[] = [];
  const rowRegex = /^\|\s*\*\*\d+\*\*\s*\|\s*\*\*([^*]+)\*\*\s*\|\s*([^|]+)\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|\s*\[`([^`]+)`\]\([^)]+\)\s*\|$/gm;

  let m: RegExpExecArray | null;
  while ((m = rowRegex.exec(readmeContent)) !== null) {
    const category = m[1].trim();
    const titleFromTable = m[2].trim();
    const route = m[3].trim();
    const milestone = m[4].trim();
    const status = m[5].trim();
    const relPath = m[6].trim();

    const docAbsPath = path.join(rootDir, '.agents', 'menu-docs', relPath);
    let fm: Record<string, string | string[]> = {};
    if (fs.existsSync(docAbsPath)) {
      try {
        fm = parseFrontmatterSimple(fs.readFileSync(docAbsPath, 'utf8'));
      } catch {
        fm = {};
      }
    }

    const id =
      typeof fm.id === 'string' && fm.id.length > 0
        ? fm.id
        : path.basename(relPath, '.md');
    const tags = Array.isArray(fm.tags) ? fm.tags : [];

    modules.push({
      id,
      title: typeof fm.title === 'string' && fm.title.length > 0 ? fm.title : titleFromTable,
      category,
      route,
      milestone,
      status,
      tags,
      relPath
    });
  }

  return { available: true, modules };
}

export function loadSystemCapabilitySnapshot(forceReload = false): SystemCapabilitySnapshot {
  if (cachedSnapshot && !forceReload) {
    return cachedSnapshot;
  }

  const rootDir = resolveWorkspaceRoot();
  const indexed = indexMenuDocsFromWorkspace(rootDir);

  cachedSnapshot = {
    systemVersion: CURRENT_SYSTEM_VERSION,
    docsIndexedCount: indexed.modules.length,
    docsRootAvailable: indexed.available,
    docModules: indexed.modules,
    engineSpecs: ENGINE_CAPABILITY_MANIFEST,
    loadedAt: new Date().toISOString()
  };

  return cachedSnapshot;
}

export function getEngineSpecByKey(key: string): EngineCapabilitySpec | undefined {
  return ENGINE_CAPABILITY_MANIFEST.find((s) => s.key === key);
}
