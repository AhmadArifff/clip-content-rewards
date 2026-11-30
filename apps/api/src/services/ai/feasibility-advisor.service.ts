import { z } from 'zod';
import {
  DeviceFeasibilityReportSchema,
  type BriefAiVisualPolicy,
  type DeviceFeasibilityReport,
  type DeviceHardwareProfile,
  type EngineOptionFeasibility,
  type FeasibilityVerdict,
  type MusicEngineOptionKey
} from '@clip/shared';
import { generateStructuredJsonWithByok, getActiveKeyForRole } from './llm-json.adapter.js';

const AiFeasibilityEnrichmentSchema = z.object({
  executiveSummary: z.string().min(10).max(580),
  optionAdvice: z.object({
    option_a_cpu: z.string().max(580).optional().default(''),
    option_b_still2film: z.string().max(580).optional().default(''),
    option_c1_local_gpu: z.string().max(580).optional().default(''),
    option_c2_cloud_video: z.string().max(580).optional().default('')
  })
});

function verdictLabelFor(verdict: FeasibilityVerdict): string {
  if (verdict === 'recommended') return 'Direkomendasikan';
  if (verdict === 'possible_with_caution') return 'Bisa Dengan Catatan';
  return 'Tidak Disarankan (Cloud Only)';
}

function estimateCpuSpeedFactor(hardware: DeviceHardwareProfile): number {
  if (hardware.cpuLogicalCores >= 12) return 0.7;
  if (hardware.cpuLogicalCores >= 8) return 1.0;
  if (hardware.cpuLogicalCores >= 4) return 1.35;
  return 1.9;
}

export function evaluateDeviceFeasibilityDeterministic(
  hardware: DeviceHardwareProfile,
  aiVisualPolicy: BriefAiVisualPolicy = 'allowed'
): DeviceFeasibilityReport {
  const speed = estimateCpuSpeedFactor(hardware);
  const ramTotal = hardware.ramTotalGB;
  const ramFree = hardware.ramFreeGB;
  const isTightRam = ramTotal <= 9 || ramFree < 2.2;
  const hasDiskOk = hardware.diskFreeGB >= 5;
  const isNoAiBrief = aiVisualPolicy === 'forbidden_no_ai';

  // --- OPSI A: 100% Gratis Lokal CPU (Code-Artistic & Semantic Stock/B-Roll) ---
  const optAVerdict: FeasibilityVerdict =
    !hardware.ffmpegAvailable || !hasDiskOk
      ? 'possible_with_caution'
      : hardware.cpuLogicalCores >= 4 && ramTotal >= 6
        ? 'recommended'
        : 'possible_with_caution';

  const optAMinSec = Math.round(15 * speed);
  const optAMaxSec = Math.round(45 * speed);
  const optionA: EngineOptionFeasibility = {
    optionKey: 'option_a_cpu',
    selectableTier: 'option_a_cpu',
    title: 'Opsi A: 100% Gratis Lokal CPU (Code-Artistic & B-Roll Beat-Sync)',
    shortBadge: '$0 / Video - CPU Lokal',
    verdict: optAVerdict,
    verdictLabel: verdictLabelFor(optAVerdict),
    availabilityStage: 'renderer_m24b',
    costSummary: '$0 per video (100% gratis lokal, tanpa biaya API video/gambar berbayar).',
    minimumRequirements: 'CPU >= 4 thread, RAM >= 6 GB, Disk bebas >= 5 GB, FFmpeg lokal aktif (tanpa butuh GPU NVIDIA).',
    hardwareImpact:
      `Pada perangkat Anda (${hardware.cpuModel}, ${hardware.cpuLogicalCores} thread, RAM ${ramTotal} GB dengan ${ramFree} GB bebas), ` +
      'beban CPU berkisar 60-85% sesaat saat encode H.264, puncak RAM 450-700 MB, dan disk sementara 40-80 MB per klip (otomatis dibersihkan).',
    renderEta: `Estimasi ~${optAMinSec}-${optAMaxSec} detik per video 15-20 detik 1080x1920 30 FPS (antrean concurrency 1).`,
    resultQuality:
      'Visual sangat tajam 1080x1920, potongan 100% terkunci ketukan beat lagu, skor Originalitas tinggi, dan 100% aman untuk brief yang melarang visual AI.',
    recommendedSettings: [
      'Gunakan preset 1080x1920 30 FPS dengan antrean render 1 klip sekaligus (concurrency 1).',
      isNoAiBrief
        ? 'Mode Brief Larangan AI aktif: Opsi A adalah jalur teraman untuk kelayakan payout.'
        : 'Padukan 4-6 klip B-Roll lokal/stock atau efek atmosfer warna sinkron beat.'
    ],
    knownPitfalls: [
      {
        risk: 'Ketukan visual meleset (beat drift) pada lagu bertempo cepat.',
        mitigation: 'Timeline shot dikunci langsung ke grid 60/BPM dengan normalisasi FPS konstan di FFmpeg.'
      },
      {
        risk: 'Emoji pada teks lirik menjadi kotak kosong saat burn-in di Windows.',
        mitigation: 'Pipeline menggunakan sanitizeAssBurnInText() otomatis sambil menjaga emoji asli di caption copy-paste.'
      },
      {
        risk: 'RAM bebas menipis jika banyak tab browser terbuka bersamaan.',
        mitigation: 'Worker render dikunci concurrency 1 dan melepas file temp segera setelah klip selesai.'
      }
    ],
    blockedByBriefPolicy: false,
    policyBlockReason: '',
    aiDetailedAdvice: ''
  };

  // --- OPSI B: Hybrid Still-to-Film 2.5D (Gambar Keyframe + Kamera 2.5D Lokal) ---
  const optBBaseVerdict: FeasibilityVerdict =
    !hardware.ffmpegAvailable || hardware.diskFreeGB < 5
      ? 'possible_with_caution'
      : hardware.cpuLogicalCores >= 4 && ramTotal >= 6.5
        ? 'recommended'
        : 'possible_with_caution';
  const optBVerdict: FeasibilityVerdict = isNoAiBrief ? 'possible_with_caution' : optBBaseVerdict;

  const optBMinSec = Math.round(35 * speed);
  const optBMaxSec = Math.round(70 * speed);
  const optionB: EngineOptionFeasibility = {
    optionKey: 'option_b_still2film',
    selectableTier: 'option_b_still2film',
    title: 'Opsi B: Hybrid Still-to-Film 2.5D (Keyframe + Kamera Sinematik)',
    shortBadge: 'Sinematik - Ramah RAM 8 GB',
    verdict: optBVerdict,
    verdictLabel: verdictLabelFor(optBVerdict),
    availabilityStage: 'renderer_m24b',
    costSummary:
      'Sangat hemat ($0 jika unggah gambar/foto sendiri, atau ~$0.00-$0.15/video untuk 4-6 keyframe via BYOK Cloud Image).',
    minimumRequirements: 'CPU >= 4 thread, RAM >= 8 GB, Disk bebas >= 5 GB (0% VRAM lokal bila keyframe dari cloud atau unggahan).',
    hardwareImpact:
      `Pada RAM ${ramTotal} GB (${ramFree} GB bebas saat ini) dan ${hardware.cpuLogicalCores} thread, ` +
      (isTightRam
        ? 'filter zoompan 1080p mentah rawan memakan >1.8 GB RAM. Mesin otomatis menerapkan render gerak setengah resolusi 540x960 lalu upscale cepat agar puncak RAM tertahan di ~650-900 MB.'
        : 'perangkat sangat lega menjalankan gerak kamera 2.5D parallax & transisi xfade tanpa hambatan memori.'),
    renderEta: `Estimasi ~${optBMinSec}-${optBMaxSec} detik total (10-20s siapkan 4-6 keyframe + ${Math.round(25 * speed)}-${Math.round(50 * speed)}s render kamera 2.5D lokal).`,
    resultQuality:
      'Tampilan sangat sinematik layaknya MV atau trailer film dengan konsistensi suasana tinggi antar shot dan gerakan kamera terarah (push-in, tilt, pedestal) tepat di ketukan beat.',
    recommendedSettings: [
      isTightRam
        ? 'Batasi 4-5 keyframe per video & aktifkan mode 540x960 half-res zoompan (otomatis aktif pada RAM <= 8 GB).'
        : 'Dapat menggunakan 5-7 keyframe per video dengan transisi xfade halus antar bagian lagu.',
      isNoAiBrief
        ? 'Brief melarang visual AI: gunakan HANYA foto/gambar unggahan asli non-AI pada Opsi B, atau pilih Opsi A.'
        : 'Simpan cache keyframe per shot agar revisi timing tidak perlu generate ulang gambar.'
    ],
    knownPitfalls: [
      {
        risk: 'Lonjakan RAM saat animasi kamera zoompan 1080x1920 penuh di laptop 8 GB.',
        mitigation: 'Engine memproses gerak kamera di skala setengah resolusi 540x960 lalu upscale SIMD bilinear (terbukti aman sejak M19).'
      },
      {
        risk: 'Rasio gambar tidak seragam membuat pinggiran hitam atau subjek terpotong.',
        mitigation: 'Setiap keyframe dipaksa ke kanvas vertikal 9:16 dengan framing fokus tengah/atas sebelum efek kamera berjalan.'
      },
      {
        risk: 'Rate-limit penyedia BYOK Image di tengah batch shot.',
        mitigation: 'Cache keyframe per shot membuat retry hanya mengulang shot yang gagal tanpa membuang kredit shot yang sudah jadi.'
      }
    ],
    blockedByBriefPolicy: isNoAiBrief,
    policyBlockReason: isNoAiBrief
      ? 'Brief campaign ini melarang gambar/visual hasil AI. Opsi B hanya boleh memakai foto/ilustrasi unggahan non-AI, atau beralih ke Opsi A.'
      : '',
    aiDetailedAdvice: ''
  };

  // --- OPSI C1: ComfyUI AI Video GPU Lokal (:8188) ---
  const meetsLocalGpuSpec =
    hardware.isCudaCapable && hardware.gpuVramMB >= 8192 && ramTotal >= 15 && hardware.diskFreeGB >= 40;
  let optC1Verdict: FeasibilityVerdict = 'not_recommended_cloud_only';
  if (!isNoAiBrief && meetsLocalGpuSpec) {
    optC1Verdict = hardware.comfyUiReachable ? 'recommended' : 'possible_with_caution';
  }

  const gpuGapReasons: string[] = [];
  if (!hardware.isCudaCapable) {
    gpuGapReasons.push(`GPU terdeteksi "${hardware.gpuName}" (non-CUDA NVIDIA)`);
  }
  if (hardware.gpuVramMB < 8192) {
    gpuGapReasons.push(`VRAM ${hardware.gpuVramMB} MB (syarat minimal 8.192 MB / 8 GB)`);
  }
  if (ramTotal < 15) {
    gpuGapReasons.push(`RAM sistem ${ramTotal} GB (syarat minimal 16 GB)`);
  }
  if (hardware.diskFreeGB < 40) {
    gpuGapReasons.push(`Disk bebas ${hardware.diskFreeGB} GB (syarat minimal 40 GB untuk model)`);
  }

  const optionC1: EngineOptionFeasibility = {
    optionKey: 'option_c1_local_gpu',
    selectableTier: 'option_c_ai_video',
    title: 'Opsi C1: AI Video GPU Lokal (ComfyUI :8188)',
    shortBadge: meetsLocalGpuSpec ? 'GPU CUDA Siap' : 'Non-CUDA - Terkunci Aman',
    verdict: optC1Verdict,
    verdictLabel: verdictLabelFor(optC1Verdict),
    availabilityStage: 'bridge_m24c',
    costSummary: '$0 biaya API cloud (biaya listrik GPU lokal + butuh ruang model 20-40 GB).',
    minimumRequirements: 'GPU NVIDIA CUDA VRAM >= 8-12 GB (RTX 3060 12GB / 4070+), RAM sistem >= 16-32 GB, Disk bebas >= 40 GB, server ComfyUI aktif di :8188.',
    hardwareImpact: meetsLocalGpuSpec
      ? `GPU CUDA "${hardware.gpuName}" (${hardware.gpuVramMB} MB VRAM) memenuhi syarat. Beban GPU akan mencapai 95-100% dengan suhu tinggi selama inferensi difusi.`
      : `TIDAK LAYAK DI PERANGKAT INI: ${gpuGapReasons.join('; ')}. Memaksa menjalankan model video lokal akan memicu crash kehabisan memori (CUDA/System OOM), Windows macet, atau waktu render >45 menit per klip 5 detik.`,
    renderEta: meetsLocalGpuSpec
      ? 'Estimasi ~2-6 menit per video 15-20 detik (tergantung model Wan2.1/LTX-Video & jumlah langkah sampling).'
      : 'Tidak layak dihitung secara lokal (>45 menit pada CPU-only / gagal OOM). Gunakan Opsi B atau Opsi C2 Cloud.',
    resultQuality:
      'Gerakan subjek dan aksi paling hidup tanpa batas stok, namun membutuhkan konsistensi seed/karakter antar shot dan wajib mematuhi larangan AI pada brief.',
    recommendedSettings: meetsLocalGpuSpec
      ? [
          hardware.comfyUiReachable
            ? 'Server ComfyUI lokal :8188 terdeteksi AKTIF.'
            : 'Jalankan server ComfyUI lokal di http://127.0.0.1:8188 terlebih dahulu.',
          'Gunakan model terkuantisasi FP8/GGUF agar VRAM tetap stabil di bawah batas.'
        ]
      : [
          'Sistem memasang Hardware Hard-Guard untuk mencegah laptop crash/hang.',
          'Pilih Opsi B (Still-to-Film 2.5D) untuk kualitas sinematik ramah RAM 8 GB, atau Opsi C2 (Cloud BYOK) jika tetap butuh full AI video.'
        ],
    knownPitfalls: [
      {
        risk: 'Crash CUDA Out-of-Memory atau Windows freeze pada perangkat non-CUDA / RAM 8 GB.',
        mitigation: 'Hardware Hard-Guard otomatis mengunci eksekusi C1 lokal dan mengalihkan ke Opsi B atau C2 Cloud.'
      },
      {
        risk: 'Karakter atau pencahayaan berubah-ubah antar shot 5 detik.',
        mitigation: 'Storyboard Shot-Director mengunci deskripsi karakter, lensa, dan palet warna seragam untuk seluruh shot.'
      }
    ],
    blockedByBriefPolicy: isNoAiBrief,
    policyBlockReason: isNoAiBrief
      ? 'Diblokir oleh aturan brief: Campaign ini melarang konten visual generasi AI.'
      : '',
    aiDetailedAdvice: ''
  };

  // --- OPSI C2: Cloud BYOK AI Video API ---
  const optC2Verdict: FeasibilityVerdict = isNoAiBrief ? 'not_recommended_cloud_only' : 'possible_with_caution';
  const optionC2: EngineOptionFeasibility = {
    optionKey: 'option_c2_cloud_video',
    selectableTier: 'option_c_ai_video',
    title: 'Opsi C2: Cloud BYOK AI Video API (Render di Server Cloud)',
    shortBadge: 'Berbayar API - Ringan di Laptop',
    verdict: optC2Verdict,
    verdictLabel: isNoAiBrief ? 'Diblokir Aturan Brief' : verdictLabelFor(optC2Verdict),
    availabilityStage: 'bridge_m24c',
    costSummary: 'Berbayar ke penyedia BYOK Anda (~$0.40 - $2.50+ per video 15-20 detik, wajib persetujuan estimasi biaya).',
    minimumRequirements: 'CPU >= 4 thread, RAM >= 8 GB cukup (komputasi GPU 100% di server cloud), koneksi internet stabil & saldo BYOK aktif.',
    hardwareImpact:
      `Sangat ringan bagi laptop Anda (${hardware.cpuModel}, RAM ${ramTotal} GB): laptop hanya mengunduh klip MP4 jadi lalu menjahitnya ke beat lagu lewat FFmpeg (~250-400 MB RAM).`,
    renderEta: 'Estimasi ~1-3 menit per video 15-20 detik (menunggu antrean render server cloud + ~15 detik stitching FFmpeg lokal).',
    resultQuality:
      'Kualitas gerak karakter & efek sinematik tertinggi tanpa perlu upgrade PC, namun membutuhkan kurasi prompt ketat agar ritme cocok dengan mood lagu.',
    recommendedSettings: [
      'Gunakan Mandatory Cost Preview Gate sebelum memicu panggilan API berbayar (hadir di Pilar M24C).',
      'Kombinasikan 2 shot kunci via Cloud Video + sisa shot via Opsi B Still-to-Film untuk menghemat biaya hingga 60%.'
    ],
    knownPitfalls: [
      {
        risk: 'Tagihan saldo API membengkak bila mengulang render satu video berkali-kali.',
        mitigation: 'Pilar M24C mewajibkan tampilan estimasi biaya per shot dan menyimpan receipt/cache setiap klip yang sudah terbayar.'
      },
      {
        risk: 'Pelanggaran brief "No AI visuals" yang berujung gagal payout.',
        mitigation: 'Payout Guard otomatis memblokir Opsi C2 ketika brief mendeteksi aiVisualPolicy = forbidden_no_ai.'
      }
    ],
    blockedByBriefPolicy: isNoAiBrief,
    policyBlockReason: isNoAiBrief
      ? 'Diblokir oleh Payout Guard: brief campaign melarang penggunaan video/visual hasil AI.'
      : '',
    aiDetailedAdvice: ''
  };

  const recommendedDefaultOption: MusicEngineOptionKey = isNoAiBrief
    ? 'option_a_cpu'
    : optAVerdict === 'recommended'
      ? 'option_a_cpu'
      : 'option_b_still2film';

  const executiveSummary = isNoAiBrief
    ? `Perangkat Anda (${hardware.cpuModel}, RAM ${ramTotal} GB, ${hardware.gpuName}) paling optimal memakai Opsi A (CPU 100% Gratis) karena brief ini melarang visual AI. Opsi C1 GPU Lokal dikunci otomatis karena VRAM ${hardware.gpuVramMB} MB belum memenuhi syarat CUDA 8 GB.`
    : meetsLocalGpuSpec
      ? `Perangkat Anda (${hardware.cpuModel}, RAM ${ramTotal} GB, ${hardware.gpuName} ${hardware.gpuVramMB} MB VRAM) mampu menjalankan seluruh Opsi A, B, maupun C. Untuk kecepatan harian tercepat, mulai dari Opsi A atau Opsi B.`
      : `Perangkat Anda (${hardware.cpuModel}, ${hardware.cpuLogicalCores} thread, RAM ${ramTotal} GB, GPU ${hardware.gpuName} ${hardware.gpuVramMB} MB VRAM, Disk bebas ${hardware.diskFreeGB} GB) sangat cocok untuk Opsi A (100% Gratis CPU) dan Opsi B (Still-to-Film 2.5D mode hemat RAM). Opsi C1 GPU Lokal dikunci aman agar laptop tidak crash; gunakan Opsi C2 Cloud hanya bila membutuhkan full AI video berbayar.`;

  return DeviceFeasibilityReportSchema.parse({
    hardware,
    aiVisualPolicy,
    recommendedDefaultOption,
    executiveSummary,
    options: [optionA, optionB, optionC1, optionC2],
    aiEnhanced: false,
    aiProviderLabel: null,
    generatedAt: new Date().toISOString()
  });
}

export async function evaluateDeviceFeasibilityWithOptionalAi(params: {
  userId: string;
  hardware: DeviceHardwareProfile;
  aiVisualPolicy?: BriefAiVisualPolicy;
  useAiDeepExplanation?: boolean;
}): Promise<DeviceFeasibilityReport> {
  const aiVisualPolicy = params.aiVisualPolicy ?? 'allowed';
  const baseReport = evaluateDeviceFeasibilityDeterministic(params.hardware, aiVisualPolicy);

  if (!params.useAiDeepExplanation) {
    return baseReport;
  }

  const brainKey = await getActiveKeyForRole(params.userId, 'brain');
  if (!brainKey) {
    return baseReport;
  }

  const systemPrompt =
    'Anda adalah Insinyur Video & Hardware Advisor untuk aplikasi lokal Clip Content Rewards. ' +
    'Anda menerima spesifikasi perangkat NYATA pengguna dan keputusan kelayakan deterministik untuk 4 opsi (option_a_cpu, option_b_still2film, option_c1_local_gpu, option_c2_cloud_video). ' +
    'ATURAN KERAS: (1) JANGAN pernah mengubah atau membantah status verdict atau membolehkan GPU lokal pada perangkat non-CUDA/VRAM < 8 GB. ' +
    '(2) Berikan penjelasan konkret dalam Bahasa Indonesia human-friendly: dampak nyata ke laptop user, estimasi waktu, ekspektasi hasil, dan tips mencegah bug/lag. ' +
    '(3) DILARANG memakai tanda em-dash. ' +
    'Kembalikan HANYA JSON murni: { "executiveSummary": string, "optionAdvice": { "option_a_cpu": string, "option_b_still2film": string, "option_c1_local_gpu": string, "option_c2_cloud_video": string } }.';

  const userPrompt = JSON.stringify({
    hardware: params.hardware,
    aiVisualPolicy,
    deterministicVerdicts: baseReport.options.map((o) => ({
      optionKey: o.optionKey,
      verdict: o.verdict,
      blockedByBriefPolicy: o.blockedByBriefPolicy,
      renderEta: o.renderEta
    }))
  });

  try {
    const aiResp = await generateStructuredJsonWithByok({
      key: brainKey,
      systemPrompt,
      userPrompt,
      maxOutputTokens: 900
    });
    const parsed = AiFeasibilityEnrichmentSchema.parse(aiResp.json);
    const cleanText = (s: string) => s.replace(/\u2014/g, '-').trim();

    const enrichedOptions = baseReport.options.map((opt) => ({
      ...opt,
      // Verdict & blockedByBriefPolicy tetap 100% terkunci pada hasil deterministik anti-halusinasi
      aiDetailedAdvice: cleanText(parsed.optionAdvice[opt.optionKey] ?? '')
    }));

    return DeviceFeasibilityReportSchema.parse({
      ...baseReport,
      executiveSummary: cleanText(parsed.executiveSummary) || baseReport.executiveSummary,
      options: enrichedOptions,
      aiEnhanced: true,
      aiProviderLabel: `${brainKey.provider.toUpperCase()} (${aiResp.usedModel})`,
      generatedAt: new Date().toISOString()
    });
  } catch {
    return baseReport;
  }
}
