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

export const CURRENT_SYSTEM_VERSION = 'v2.3.0-M23A';

// Katalog fakta kemampuan engine aktual saat ini (diperbarui setiap milestone baru dirilis)
export const ENGINE_CAPABILITY_MANIFEST: EngineCapabilitySpec[] = [
  {
    key: 'platform_tiktok_youtube',
    label: 'Platform TikTok (9:16), YouTube Shorts (9:16), YouTube Long (16:9)',
    category: 'platform',
    status: 'supported',
    moduleRef: 'M6 AI Video Generator',
    fact: 'Mendukung ekspor 9:16 & 16:9 H.264/AAC siap tayang TikTok dan YouTube lengkap dengan Safe-Zone overlay 2026.'
  },
  {
    key: 'instagram_reels_target',
    label: 'Platform Target Khusus Instagram Reels',
    category: 'platform',
    status: 'gap',
    moduleRef: null,
    fact: 'PlatformTargetSchema dan Target Matrix Generator saat ini baru mencakup tiktok, youtube_shorts, dan youtube_long; instagram_reels belum tersedia di generator & playbook.',
    plannedUpgrade: 'Tambahkan instagram_reels pada PlatformTargetSchema, Brief Parser, Target Matrix Generator, dan template Upload Playbook (M23B).'
  },
  {
    key: 'strict_keep_live_audio_lock',
    label: 'Kunci Audio Live Asli 100% (Anti-Ducking, Anti-BGM, Anti-Pitch Shift)',
    category: 'audio',
    status: 'partial',
    moduleRef: 'M5 Media Probe + M6 Audio Pipeline + M22 Originality Shield',
    fact: 'Mode original_normalized sudah ada, namun Media Probe masih menyarankan ducking_20 untuk musik keras (> -12 dB), AI Director masih bebas mengubah speed (menggeser nada), dan Originality Shield masih menyarankan Ducking 15% + speed 1.08x.',
    plannedUpgrade: 'Tambahkan mode audioPolicy strict_keep_original yang mengunci originalVolume=1.0, muteOriginal=false, speed=1.0, serta Mode Aman Musik pada Originality Shield (M23B).'
  },
  {
    key: 'music_energy_peak_detector',
    label: 'Detektor Klimaks Musik, Harmoni & Sorakan Penonton (Audio Energy Peak)',
    category: 'audio',
    status: 'gap',
    moduleRef: null,
    fact: 'Media Probe saat ini baru mendeteksi jeda hening (silencedetect) dan transkrip bicara (Whisper STT); belum ada detektor puncak energi RMS/loudness per detik untuk menemukan momen musikal terkuat.',
    plannedUpgrade: 'Tambahkan pemindai puncak energi audio FFmpeg (windowed RMS/astats per detik) agar AI Director otomatis membuka klip pada momen harmoni/chorus terkuat (M23B).'
  },
  {
    key: 'lowercase_onscreen_text_bank',
    label: 'Aturan Huruf On-Screen Text (Lowercase/Preserve) & Bank Kalimat per Angle',
    category: 'subtitle',
    status: 'partial',
    moduleRef: 'M6/M20 ASS Subtitle & Hook Banner Builder',
    fact: 'HookBanner saat ini meng-hardcode huruf kapital penuh (.toUpperCase()) dan BriefRulebook belum menyimpan bank kalimat on-screen text terstruktur per angle.',
    plannedUpgrade: 'Dukung opsi textCase (lowercase/preserve/uppercase) di ASS builder serta field angleTextBank pada BriefRulebook & AI Director (M23B).'
  },
  {
    key: 'safe_emoji_ass_render',
    label: 'Penanganan Aman Emoji Warna pada Burn-In Teks FFmpeg Windows',
    category: 'subtitle',
    status: 'partial',
    moduleRef: 'M20 ASS Subtitle Builder',
    fact: 'Filter libass Windows dengan font standar Segoe UI berisiko merender emoji warna (seperti 😭/☠️) menjadi kotak kosong jika tidak disanitasi atau diganti fallback aman.',
    plannedUpgrade: 'Tambahkan sanitasi emoji aman khusus burn-in ASS sambil tetap mempertahankan emoji asli pada caption copy-paste di Upload Playbook (M23B).'
  },
  {
    key: 'single_min_duration_parser',
    label: 'Ekstraktor Durasi Minimum Tunggal ("8 seconds minimum")',
    category: 'workflow',
    status: 'partial',
    moduleRef: 'M5 Brief Parser',
    fact: 'Ekstraktor heuristik lokal saat ini memprioritaskan pola rentang durasi (misal 15-60 detik); kalimat durasi minimum tunggal seperti "8 seconds minimum" dapat jatuh ke default 15 detik bila AI offline.',
    plannedUpgrade: 'Perluas regex parser lokal agar menangkap pola "at least N seconds", "N seconds minimum", dan "minimal N detik" secara presisi (M23B).'
  },
  {
    key: 'brief_payout_qualification_gate',
    label: 'Gerbang Kelayakan Pencairan Payout & Tabel Minimum Engagement Rate',
    category: 'payout',
    status: 'gap',
    moduleRef: null,
    fact: 'Tab Autopsi M22 saat ini menilai performa viral generik, belum memvalidasi ambang batas view wajib submit (misal >= 2.000 views), tabel minimum engagement rate per platform/tier view, dan checklist syarat halaman/bukti rekaman layar.',
    plannedUpgrade: 'Tambahkan blok payoutQualification pada BriefRulebook dan kartu Status Lolos/Belum Lolos Pencairan otomatis di Tab Autopsi M22 (M23B).'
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
    label: 'AI Voiceover / Dubbing Narasi Otomatis (TTS)',
    category: 'audio',
    status: 'gap',
    moduleRef: null,
    fact: 'Role kunci TTS sudah disiapkan di brankas BYOK, namun pipeline render FFmpeg saat ini belum mencampur track narasi TTS otomatis ke dalam EDL.',
    plannedUpgrade: 'Tambahkan modul sintesis narasi TTS lokal/BYOK dengan auto-ducking audio latar di pipeline EDL.'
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
