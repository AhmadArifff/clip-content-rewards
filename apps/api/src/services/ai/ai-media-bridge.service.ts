import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  AiMediaCostEstimateSchema,
  MusicGenerationReceiptSchema,
  MusicShotAssetSchema,
  type AiMediaBridgeMode,
  type AiMediaCostEstimate,
  type AiMediaProviderChoice,
  type AiSupplementaryVisualMode,
  type BriefAiVisualPolicy,
  type EstimateAiMediaInput,
  type GenerateAiMediaInput,
  type MusicGenerationReceipt,
  type MusicShotAsset,
  type MusicStoryboard,
  type MusicStoryboardShot
} from '@clip/shared';
import { env } from '../../config/env.js';
import { resolveSafeStoragePath } from '../../config/storage.js';
import { apiKeyRepository } from '../../repositories/api-key.repository.js';
import { decryptSecret, sanitizeSecretFromText } from '../../utils/crypto.js';
import { probeDeviceHardwareProfile } from '../device-profiler.service.js';
import { probeVisualAssetMetadata } from '../media/music-video-renderer.service.js';

export interface ValidatedLocalEndpoint {
  ok: true;
  normalizedUrl: string;
  isLocalhost: boolean;
}

export interface InvalidLocalEndpoint {
  ok: false;
  reason: string;
}

export interface ComfyWorkflowValidationResult {
  valid: boolean;
  format: 'api_prompt_graph' | 'canvas_ui_json' | 'invalid_json';
  nodeCount: number;
  hasTextPromptNode: boolean;
  message: string;
}

const COST_TOKEN_TTL_MS = 10 * 60 * 1000;
const MAX_PROJECT_VISUAL_ASSETS = 24;

// Validasi ketat kecocokan kombinasi mode generator dengan penyedia agar estimasi harga & eksekusi selalu sinkron
export function validateModeProviderCombo(
  mode: AiMediaBridgeMode,
  provider: AiMediaProviderChoice
): { ok: true } | { ok: false; message: string } {
  if (mode === 'option_b_cloud_image') {
    if (provider === 'pollinations_free' || provider === 'gemini' || provider === 'openai' || provider === 'fal') {
      return { ok: true };
    }
    return {
      ok: false,
      message: 'Mode Opsi B (Keyframe 9:16) hanya mendukung penyedia Pollinations Gratis, Gemini Image, OpenAI Image, atau fal.ai Flux.'
    };
  }
  if (mode === 'option_c1_comfyui_local') {
    if (provider === 'comfyui_local') return { ok: true };
    return {
      ok: false,
      message: 'Mode Opsi C1 (ComfyUI Lokal/LAN) wajib menggunakan penyedia comfyui_local.'
    };
  }
  if (mode === 'option_c2_cloud_video') {
    if (provider === 'fal') return { ok: true };
    return {
      ok: false,
      message: 'Mode Opsi C2 (Cloud AI Video 5s) saat ini hanya mendukung penyedia fal.ai BYOK.'
    };
  }
  return { ok: false, message: 'Kombinasi mode dan penyedia AI visual tidak dikenali.' };
}

// Validasi URL lokal/LAN anti-SSRF untuk ComfyUI (:8188) dan Audio8 TTS (:8010/:8080/:8024)
export function validateLocalOrLanEndpointUrl(
  rawUrl: string
): ValidatedLocalEndpoint | InvalidLocalEndpoint {
  const trimmed = String(rawUrl ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { ok: false, reason: 'Alamat URL server lokal/LAN tidak boleh kosong.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Format URL tidak valid. Gunakan format seperti http://127.0.0.1:8188.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Hanya protokol http:// atau https:// yang diizinkan.' };
  }

  const host = parsed.hostname.toLowerCase();
  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  const isPrivateLan =
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host);

  if (!isLocalhost && !isPrivateLan) {
    return {
      ok: false,
      reason:
        'Demi keamanan (anti-SSRF), endpoint ComfyUI/Audio8 hanya boleh mengarah ke localhost (127.0.0.1) atau IP LAN privat (192.168.x.x / 10.x.x.x).'
    };
  }

  return {
    ok: true,
    normalizedUrl: `${parsed.protocol}//${parsed.host}`,
    isLocalhost
  };
}

// Validasi format API Prompt Graph ComfyUI vs Canvas UI JSON (nodes/links)
export function validateComfyUiWorkflowJson(rawJson: string): ComfyWorkflowValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      valid: false,
      format: 'invalid_json',
      nodeCount: 0,
      hasTextPromptNode: false,
      message: 'Teks bukan format JSON yang valid. Periksa kembali tanda kurung dan koma.'
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      format: 'invalid_json',
      nodeCount: 0,
      hasTextPromptNode: false,
      message: 'Workflow ComfyUI harus berupa objek JSON.'
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (Array.isArray(obj.nodes) && Array.isArray(obj.links)) {
    return {
      valid: false,
      format: 'canvas_ui_json',
      nodeCount: obj.nodes.length,
      hasTextPromptNode: false,
      message:
        'JSON ini adalah format Canvas UI ComfyUI (nodes/links), bukan API Format. Aktifkan Dev Mode di ComfyUI lalu klik "Save (API Format)" sebelum menempelkannya.'
    };
  }

  const entries = Object.entries(obj);
  const validNodes = entries.filter(([, val]) => {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
    const node = val as Record<string, unknown>;
    return typeof node.class_type === 'string' && typeof node.inputs === 'object' && node.inputs !== null;
  });

  if (validNodes.length === 0) {
    return {
      valid: false,
      format: 'invalid_json',
      nodeCount: 0,
      hasTextPromptNode: false,
      message: 'Tidak ditemukan node API ComfyUI valid (wajib memiliki class_type dan inputs).'
    };
  }

  const hasTextPromptNode = validNodes.some(([, val]) => {
    const node = val as { class_type: string; inputs: Record<string, unknown> };
    return (
      /CLIPTextEncode|Prompt|String/i.test(node.class_type) &&
      typeof node.inputs.text === 'string'
    );
  });

  return {
    valid: true,
    format: 'api_prompt_graph',
    nodeCount: validNodes.length,
    hasTextPromptNode,
    message: hasTextPromptNode
      ? `API Prompt Graph valid (${validNodes.length} node, node teks prompt terdeteksi siap diinjeksi otomatis dari Storyboard).`
      : `API Prompt Graph valid (${validNodes.length} node). Catatan: tidak ada node CLIPTextEncode.inputs.text; workflow akan dijalankan apa adanya.`
  };
}

export function computeShotPromptHash(shot: MusicStoryboardShot): string {
  const canonical = `${shot.visualSubjectPrompt}|${shot.environmentAndLighting}|${shot.moodColorPalette}`;
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

function buildShotImagePrompt(shot: MusicStoryboardShot, storyboard: MusicStoryboard): string {
  return [
    shot.visualSubjectPrompt,
    shot.environmentAndLighting,
    `Mood: ${storyboard.mood}, Genre: ${storyboard.genre}`,
    `Color palette: ${shot.moodColorPalette}`,
    `Vertical 9:16 cinematic frame, ${shot.cameraLensAndFraming}, no text, no watermark, ultra clean photography`
  ]
    .filter(Boolean)
    .join('. ')
    .slice(0, 900);
}

function resolvePricingSpec(mode: AiMediaBridgeMode, provider: AiMediaProviderChoice): {
  modelLabel: string;
  perShotCostUsd: number;
  isFreeMode: boolean;
  currencyNote: string;
} {
  if (mode === 'option_c1_comfyui_local' || provider === 'comfyui_local') {
    return {
      modelLabel: 'ComfyUI Lokal / LAN (:8188)',
      perShotCostUsd: 0,
      isFreeMode: true,
      currencyNote: '$0.00 biaya API (berjalan pada GPU ComfyUI lokal/LAN Anda).'
    };
  }

  if (mode === 'option_c2_cloud_video') {
    return {
      modelLabel: 'fal.ai Cloud Video 5s (Wan2.1 / Kling / Seedance)',
      perShotCostUsd: 0.35,
      isFreeMode: false,
      currencyNote: 'Estimasi berbayar BYOK ~$0.35/shot 5 detik (diperlukan saldo fal.ai & persetujuan biaya eksplisit).'
    };
  }

  if (provider === 'pollinations_free') {
    return {
      modelLabel: 'Pollinations Free 9:16 Keyframe ($0 Tanpa API Key)',
      perShotCostUsd: 0,
      isFreeMode: true,
      currencyNote: '$0.00 (100% Gratis tanpa kartu kredit & tanpa API key; cocok untuk mengisi keyframe Opsi B 2.5D).'
    };
  }

  if (provider === 'gemini') {
    return {
      modelLabel: 'Google Gemini Image (Free Tier / BYOK)',
      perShotCostUsd: 0.02,
      isFreeMode: false,
      currencyNote: 'Gratis pada kuota Gemini Free Tier yang mendukung gambar, atau estimasi maks ~$0.02/shot pada akun berbayar.'
    };
  }

  if (provider === 'openai') {
    return {
      modelLabel: 'OpenAI Image (gpt-image-1 / dall-e-3)',
      perShotCostUsd: 0.04,
      isFreeMode: false,
      currencyNote: 'Estimasi berbayar BYOK ~$0.04/shot (membutuhkan kunci OpenAI aktif di Brankas API).'
    };
  }

  return {
    modelLabel: 'fal.ai Flux Schnell 9:16 Keyframe',
    perShotCostUsd: 0.015,
    isFreeMode: false,
    currencyNote: 'Estimasi hemat BYOK ~$0.015/shot (~$0.075 untuk 5 keyframe Still-to-Film 2.5D).'
  };
}

function signCostTokenPayload(payloadStr: string): string {
  return crypto.createHmac('sha256', env.JWT_SECRET).update(payloadStr).digest('hex').slice(0, 32);
}

export function issueCostApprovalToken(params: {
  userId: string;
  projectId: string;
  mode: AiMediaBridgeMode;
  provider: AiMediaProviderChoice;
  shotIndices: number[];
  totalEstimatedCostUsd: number;
}): { token: string; expiresAt: string } {
  const expMs = Date.now() + COST_TOKEN_TTL_MS;
  const sorted = [...params.shotIndices].sort((a, b) => a - b).join(',');
  const canonical = `${params.userId}|${params.projectId}|${params.mode}|${params.provider}|${sorted}|${params.totalEstimatedCostUsd.toFixed(4)}|${expMs}`;
  const sig = signCostTokenPayload(canonical);
  return {
    token: `${expMs}.${sig}`,
    expiresAt: new Date(expMs).toISOString()
  };
}

export function verifyCostApprovalToken(params: {
  token: string;
  userId: string;
  projectId: string;
  mode: AiMediaBridgeMode;
  provider: AiMediaProviderChoice;
  shotIndices: number[];
  totalEstimatedCostUsd: number;
}): { valid: boolean; reason: string } {
  const parts = String(params.token ?? '').split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Token persetujuan biaya tidak valid. Hitung ulang estimasi biaya terlebih dahulu.' };
  }
  const expMs = Number(parts[0]);
  const sig = parts[1];
  if (!Number.isFinite(expMs) || expMs < Date.now()) {
    return { valid: false, reason: 'Token persetujuan biaya sudah kedaluwarsa (>10 menit). Klik Hitung Estimasi Biaya lagi.' };
  }
  const sorted = [...params.shotIndices].sort((a, b) => a - b).join(',');
  const canonical = `${params.userId}|${params.projectId}|${params.mode}|${params.provider}|${sorted}|${params.totalEstimatedCostUsd.toFixed(4)}|${expMs}`;
  const expected = signCostTokenPayload(canonical);
  if (sig !== expected) {
    return { valid: false, reason: 'Pilihan shot/provider berubah sejak estimasi terakhir. Hitung ulang estimasi biaya sebelum generate.' };
  }
  return { valid: true, reason: '' };
}

async function resolveByokKeyForProvider(
  userId: string,
  provider: 'gemini' | 'openai' | 'fal' | 'comfyui_local'
): Promise<{ rawKey: string; defaultModel: string } | null> {
  const keys = await apiKeyRepository.listRawActiveByUser(userId);
  const preferredRoles = provider === 'comfyui_local' ? ['video', 'image', 'brain'] : ['image', 'video', 'brain'];
  for (const role of preferredRoles) {
    const match = keys.find((k) => k.provider === provider && k.role === role);
    if (match) {
      return {
        rawKey: decryptSecret({
          encryptedKey: match.encryptedKey,
          iv: match.iv,
          authTag: match.authTag
        }),
        defaultModel: match.defaultModel
      };
    }
  }
  const fallback = keys.find((k) => k.provider === provider);
  if (!fallback) return null;
  return {
    rawKey: decryptSecret({
      encryptedKey: fallback.encryptedKey,
      iv: fallback.iv,
      authTag: fallback.authTag
    }),
    defaultModel: fallback.defaultModel
  };
}

export async function estimateAiMediaGeneration(params: {
  userId: string;
  projectId: string;
  aiVisualPolicy: BriefAiVisualPolicy;
  storyboard: MusicStoryboard;
  existingAssets: MusicShotAsset[];
  existingReceipts: MusicGenerationReceipt[];
  input: EstimateAiMediaInput;
}): Promise<AiMediaCostEstimate> {
  const { userId, projectId, aiVisualPolicy, storyboard, existingAssets, existingReceipts, input } = params;
  const pricing = resolvePricingSpec(input.mode, input.provider);

  const validShotMap = new Map(storyboard.shots.map((s) => [s.shotIndex, s]));
  const requestedShots = Array.from(new Set(input.shotIndices))
    .filter((idx) => validShotMap.has(idx))
    .sort((a, b) => a - b);

  const shotsToGenerate: number[] = [];
  const shotsSkippedCached: number[] = [];

  for (const idx of requestedShots) {
    const shot = validShotMap.get(idx)!;
    const hash = computeShotPromptHash(shot);
    const cachedReceipt = existingReceipts.find(
      (r) => r.shotIndex === idx && r.mode === input.mode && r.promptHash === hash
    );
    const assetStillLive = cachedReceipt
      ? existingAssets.some((a) => {
          if (a.id !== cachedReceipt.assetId) return false;
          try {
            return fs.existsSync(resolveSafeStoragePath(a.filePath));
          } catch {
            return false;
          }
        })
      : false;

    if (!input.forceRegenerate && cachedReceipt && assetStillLive) {
      shotsSkippedCached.push(idx);
    } else {
      shotsToGenerate.push(idx);
    }
  }

  let policyBlocked = false;
  let policyBlockReason = '';
  if (aiVisualPolicy === 'forbidden_no_ai') {
    policyBlocked = true;
    policyBlockReason =
      'Payout Guard Aktif: Brief campaign ini melarang visual/gambar/video hasil AI. Gunakan Opsi A (Canvas/B-Roll lokal) atau unggah foto non-AI.';
  }

  let hardwareBlocked = false;
  let hardwareBlockReason = '';
  if (input.mode === 'option_c1_comfyui_local' || input.provider === 'comfyui_local') {
    const storedComfy = await resolveByokKeyForProvider(userId, 'comfyui_local');
    const candidateUrl = input.comfyEndpointUrl?.trim() || storedComfy?.rawKey || 'http://127.0.0.1:8188';
    const urlCheck = validateLocalOrLanEndpointUrl(candidateUrl);
    if (!urlCheck.ok) {
      hardwareBlocked = true;
      hardwareBlockReason = urlCheck.reason;
    } else if (urlCheck.isLocalhost) {
      const hw = await probeDeviceHardwareProfile({ forceRefresh: false });
      if (!hw.isCudaCapable || hw.gpuVramMB < 8192) {
        hardwareBlocked = true;
        hardwareBlockReason =
          `Hardware Hard-Guard: GPU lokal Anda "${hw.gpuName}" (${hw.gpuVramMB} MB VRAM, non-CUDA) belum memenuhi syarat minimal ComfyUI Lokal (NVIDIA CUDA >= 8.192 MB VRAM). ` +
          'Gunakan Opsi B (Gratis Pollinations / Cloud Image + 2.5D lokal) atau arahkan ke IP server ComfyUI LAN ber-GPU.';
      }
    }

    if (!hardwareBlocked && input.comfyWorkflowJson?.trim()) {
      const wfCheck = validateComfyUiWorkflowJson(input.comfyWorkflowJson);
      if (!wfCheck.valid) {
        hardwareBlocked = true;
        hardwareBlockReason = wfCheck.message;
      }
    }
  }

  const totalEstimatedCostUsd = Math.round(shotsToGenerate.length * pricing.perShotCostUsd * 10000) / 10000;
  let costApprovalToken: string | null = null;
  let expiresAt: string | null = null;

  if (!policyBlocked && !hardwareBlocked) {
    const issued = issueCostApprovalToken({
      userId,
      projectId,
      mode: input.mode,
      provider: input.provider,
      shotIndices: requestedShots,
      totalEstimatedCostUsd
    });
    costApprovalToken = issued.token;
    expiresAt = issued.expiresAt;
  }

  return AiMediaCostEstimateSchema.parse({
    projectId,
    mode: input.mode,
    provider: input.provider,
    modelLabel: pricing.modelLabel,
    shotsToGenerate,
    shotsSkippedCached,
    perShotCostUsd: pricing.perShotCostUsd,
    totalEstimatedCostUsd,
    isFreeMode: pricing.isFreeMode,
    currencyNote: pricing.currencyNote,
    hardwareBlocked,
    hardwareBlockReason,
    policyBlocked,
    policyBlockReason,
    costApprovalToken,
    expiresAt
  });
}

async function generateShotViaPollinationsFree(prompt: string, seed: number): Promise<{ buffer: Buffer; ext: string; mime: string }> {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=768&height=1344&nologo=true&seed=${seed}`;
  const resp = await fetch(url, {
    method: 'GET',
    signal: AbortSignal.timeout(45000)
  });
  if (!resp.ok) {
    throw new Error(`Layanan Pollinations gratis sementara sibuk (HTTP ${resp.status}). Coba ulang beberapa detik lagi.`);
  }
  const contentType = resp.headers.get('content-type') || 'image/jpeg';
  const arr = await resp.arrayBuffer();
  const buffer = Buffer.from(arr);
  if (buffer.length < 2000) {
    throw new Error('Gambar dari layanan gratis terlalu kecil atau tidak valid.');
  }
  const ext = contentType.includes('png') ? '.png' : contentType.includes('webp') ? '.webp' : '.jpg';
  return { buffer, ext, mime: contentType.split(';')[0] };
}

async function generateShotViaGeminiImage(
  rawApiKey: string,
  model: string,
  prompt: string
): Promise<{ buffer: Buffer; ext: string; mime: string }> {
  const targetModel = /image|imagen/i.test(model) ? model : 'gemini-2.0-flash-exp-image-generation';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(rawApiKey)}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['IMAGE', 'TEXT'] }
    }),
    signal: AbortSignal.timeout(55000)
  });
  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    throw new Error(sanitizeSecretFromText(`Gemini Image gagal (${resp.status}): ${errBody.slice(0, 180)}`, [rawApiKey]));
  }
  const json = (await resp.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
    }>;
  };
  const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) {
    throw new Error('Gemini tidak mengembalikan data gambar. Pastikan model gambar aktif pada kunci Gemini Anda.');
  }
  const mime = part.inlineData.mimeType || 'image/png';
  const ext = mime.includes('jpeg') || mime.includes('jpg') ? '.jpg' : '.png';
  return { buffer: Buffer.from(part.inlineData.data, 'base64'), ext, mime };
}

async function generateShotViaOpenAiImage(
  rawApiKey: string,
  model: string,
  prompt: string
): Promise<{ buffer: Buffer; ext: string; mime: string }> {
  const targetModel = /image|dall-e/i.test(model) ? model : 'gpt-image-1';
  const resp = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${rawApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: targetModel,
      prompt,
      size: targetModel === 'dall-e-3' ? '1024x1792' : '1024x1536',
      response_format: 'b64_json'
    }),
    signal: AbortSignal.timeout(60000)
  });
  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    throw new Error(sanitizeSecretFromText(`OpenAI Image gagal (${resp.status}): ${errBody.slice(0, 180)}`, [rawApiKey]));
  }
  const json = (await resp.json()) as { data?: Array<{ b64_json?: string }> };
  const b64 = json.data?.[0]?.b64_json;
  if (!b64) {
    throw new Error('OpenAI Image tidak mengembalikan gambar b64_json.');
  }
  return { buffer: Buffer.from(b64, 'base64'), ext: '.png', mime: 'image/png' };
}

async function generateShotViaFal(
  rawApiKey: string,
  mode: AiMediaBridgeMode,
  model: string,
  prompt: string
): Promise<{ buffer: Buffer; ext: string; mime: string; kind: 'image' | 'video' }> {
  const isVideo = mode === 'option_c2_cloud_video';
  const endpointModel = model && model.includes('/')
    ? model
    : isVideo
      ? 'fal-ai/wan-t2v'
      : 'fal-ai/flux/schnell';

  const resp = await fetch(`https://fal.run/${endpointModel}`, {
    method: 'POST',
    headers: {
      Authorization: `Key ${rawApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      isVideo
        ? { prompt, aspect_ratio: '9:16' }
        : { prompt, image_size: 'portrait_16_9', num_images: 1 }
    ),
    signal: AbortSignal.timeout(isVideo ? 180000 : 60000)
  });
  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    throw new Error(sanitizeSecretFromText(`fal.ai gagal (${resp.status}): ${errBody.slice(0, 180)}`, [rawApiKey]));
  }
  const json = (await resp.json()) as {
    images?: Array<{ url?: string; content_type?: string }>;
    video?: { url?: string; content_type?: string };
  };
  const mediaUrl = isVideo ? json.video?.url : json.images?.[0]?.url;
  if (!mediaUrl) {
    throw new Error('fal.ai tidak mengembalikan URL hasil media.');
  }
  const dl = await fetch(mediaUrl, { signal: AbortSignal.timeout(60000) });
  if (!dl.ok) {
    throw new Error(`Gagal mengunduh media hasil fal.ai (HTTP ${dl.status}).`);
  }
  const buffer = Buffer.from(await dl.arrayBuffer());
  if (isVideo) {
    return { buffer, ext: '.mp4', mime: 'video/mp4', kind: 'video' };
  }
  const mime = json.images?.[0]?.content_type || 'image/jpeg';
  const ext = mime.includes('png') ? '.png' : '.jpg';
  return { buffer, ext, mime, kind: 'image' };
}

async function generateShotViaComfyUi(params: {
  endpointUrl: string;
  workflowJsonText?: string;
  prompt: string;
}): Promise<{ buffer: Buffer; ext: string; mime: string; kind: 'image' | 'video' }> {
  let graph: Record<string, { class_type: string; inputs: Record<string, unknown> }>;
  if (params.workflowJsonText?.trim()) {
    const check = validateComfyUiWorkflowJson(params.workflowJsonText);
    if (!check.valid) {
      throw new Error(check.message);
    }
    graph = JSON.parse(params.workflowJsonText) as Record<
      string,
      { class_type: string; inputs: Record<string, unknown> }
    >;
    // Suntikkan prompt storyboard ke node positif CLIPTextEncode pertama
    for (const node of Object.values(graph)) {
      if (/CLIPTextEncode/i.test(node.class_type) && typeof node.inputs?.text === 'string') {
        node.inputs.text = params.prompt;
        break;
      }
    }
  } else {
    throw new Error(
      'Tempel JSON workflow ComfyUI (API Format) terlebih dahulu untuk menjalankan generator ComfyUI.'
    );
  }

  const submitRes = await fetch(`${params.endpointUrl}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: graph }),
    signal: AbortSignal.timeout(15000)
  });
  if (!submitRes.ok) {
    throw new Error(`Server ComfyUI menolak job (HTTP ${submitRes.status}). Pastikan server :8188 aktif.`);
  }
  const submitJson = (await submitRes.json()) as { prompt_id?: string };
  const promptId = submitJson.prompt_id;
  if (!promptId) {
    throw new Error('Server ComfyUI tidak mengembalikan prompt_id.');
  }

  // Poll /history/<promptId> maks 60 detik
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const histRes = await fetch(`${params.endpointUrl}/history/${encodeURIComponent(promptId)}`, {
      signal: AbortSignal.timeout(8000)
    });
    if (histRes.ok) {
      const hist = (await histRes.json()) as Record<
        string,
        {
          outputs?: Record<
            string,
            {
              images?: Array<{ filename: string; subfolder?: string; type?: string }>;
              gifs?: Array<{ filename: string; subfolder?: string; type?: string }>;
            }
          >;
        }
      >;
      const entry = hist[promptId];
      if (entry?.outputs) {
        for (const out of Object.values(entry.outputs)) {
          const mediaItem = out.gifs?.[0] ?? out.images?.[0];
          if (mediaItem?.filename) {
            const viewUrl =
              `${params.endpointUrl}/view?filename=${encodeURIComponent(mediaItem.filename)}` +
              `&subfolder=${encodeURIComponent(mediaItem.subfolder ?? '')}` +
              `&type=${encodeURIComponent(mediaItem.type ?? 'output')}`;
            const fileRes = await fetch(viewUrl, { signal: AbortSignal.timeout(20000) });
            if (!fileRes.ok) throw new Error('Gagal mengambil file output dari ComfyUI /view.');
            const buffer = Buffer.from(await fileRes.arrayBuffer());
            const ext = path.extname(mediaItem.filename).toLowerCase() || '.png';
            const isVid = ext === '.mp4' || ext === '.webm';
            return {
              buffer,
              ext,
              mime: isVid ? 'video/mp4' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png',
              kind: isVid ? 'video' : 'image'
            };
          }
        }
      }
    }
    await new Promise((r) => setTimeout(r, 1200));
  }

  throw new Error('Timeout menunggu hasil inferensi ComfyUI (>60 detik).');
}

export async function executeAiMediaGeneration(params: {
  userId: string;
  projectId: string;
  aiVisualPolicy: BriefAiVisualPolicy;
  storyboard: MusicStoryboard;
  existingAssets: MusicShotAsset[];
  existingReceipts: MusicGenerationReceipt[];
  input: GenerateAiMediaInput;
}): Promise<{
  ok: true;
  updatedAssets: MusicShotAsset[];
  updatedReceipts: MusicGenerationReceipt[];
  generatedShotIndices: number[];
  skippedCachedShotIndices: number[];
  failedShots: Array<{ shotIndex: number; reason: string }>;
} | {
  ok: false;
  code: string;
  message: string;
  statusCode: number;
}> {
  const comboCheck = validateModeProviderCombo(params.input.mode, params.input.provider);
  if (!comboCheck.ok) {
    return {
      ok: false,
      code: 'INVALID_MODE_PROVIDER_COMBO',
      message: comboCheck.message,
      statusCode: 400
    };
  }

  const estimate = await estimateAiMediaGeneration({
    userId: params.userId,
    projectId: params.projectId,
    aiVisualPolicy: params.aiVisualPolicy,
    storyboard: params.storyboard,
    existingAssets: params.existingAssets,
    existingReceipts: params.existingReceipts,
    input: {
      mode: params.input.mode,
      provider: params.input.provider,
      shotIndices: params.input.shotIndices,
      forceRegenerate: params.input.forceRegenerate,
      comfyEndpointUrl: params.input.comfyEndpointUrl,
      comfyWorkflowJson: params.input.comfyWorkflowJson
    }
  });

  if (estimate.policyBlocked) {
    return {
      ok: false,
      code: 'AI_VISUAL_FORBIDDEN_BY_BRIEF',
      message: estimate.policyBlockReason,
      statusCode: 403
    };
  }

  if (estimate.hardwareBlocked) {
    return {
      ok: false,
      code: 'LOCAL_GPU_INSUFFICIENT',
      message: estimate.hardwareBlockReason,
      statusCode: 400
    };
  }

  if (!params.input.confirmCostApproval) {
    return {
      ok: false,
      code: 'COST_APPROVAL_REQUIRED',
      message: 'Centang persetujuan estimasi biaya terlebih dahulu sebelum memicu generator AI.',
      statusCode: 400
    };
  }

  const requestedSorted = Array.from(
    new Set(params.input.shotIndices.filter((i) => params.storyboard.shots.some((s) => s.shotIndex === i)))
  ).sort((a, b) => a - b);

  const tokenCheck = verifyCostApprovalToken({
    token: params.input.costApprovalToken,
    userId: params.userId,
    projectId: params.projectId,
    mode: params.input.mode,
    provider: params.input.provider,
    shotIndices: requestedSorted,
    totalEstimatedCostUsd: estimate.totalEstimatedCostUsd
  });
  if (!tokenCheck.valid) {
    return {
      ok: false,
      code: 'COST_APPROVAL_INVALID',
      message: tokenCheck.reason,
      statusCode: 400
    };
  }

  // Siapkan kredensial BYOK bila provider bukan pollinations_free
  let byokKey: { rawKey: string; defaultModel: string } | null = null;
  if (params.input.provider !== 'pollinations_free') {
    byokKey = await resolveByokKeyForProvider(params.userId, params.input.provider);
    if (!byokKey && params.input.provider !== 'comfyui_local') {
      return {
        ok: false,
        code: 'BYOK_KEY_REQUIRED',
        message: `Belum ada kunci API aktif untuk penyedia "${params.input.provider}" di menu Brankas API. Tambahkan kunci terlebih dahulu atau pilih mode Gratis ($0) Pollinations.`,
        statusCode: 400
      };
    }
  }

  const nextAssets = [...params.existingAssets];
  const nextReceipts = [...params.existingReceipts];
  const generatedShotIndices: number[] = [];
  const failedShots: Array<{ shotIndex: number; reason: string }> = [];

  for (const shotIndex of estimate.shotsToGenerate) {
    const shot = params.storyboard.shots.find((s) => s.shotIndex === shotIndex);
    if (!shot) continue;

    const fullPrompt = buildShotImagePrompt(shot, params.storyboard);
    const promptHash = computeShotPromptHash(shot);

    try {
      let result: { buffer: Buffer; ext: string; mime: string; kind: 'image' | 'video' };
      if (params.input.provider === 'pollinations_free') {
        const img = await generateShotViaPollinationsFree(fullPrompt, 1000 + shotIndex * 77);
        result = { ...img, kind: 'image' };
      } else if (params.input.provider === 'gemini') {
        const img = await generateShotViaGeminiImage(byokKey!.rawKey, byokKey!.defaultModel, fullPrompt);
        result = { ...img, kind: 'image' };
      } else if (params.input.provider === 'openai') {
        const img = await generateShotViaOpenAiImage(byokKey!.rawKey, byokKey!.defaultModel, fullPrompt);
        result = { ...img, kind: 'image' };
      } else if (params.input.provider === 'fal') {
        result = await generateShotViaFal(
          byokKey!.rawKey,
          params.input.mode,
          byokKey!.defaultModel,
          fullPrompt
        );
      } else {
        const rawUrl = params.input.comfyEndpointUrl?.trim() || byokKey?.rawKey || 'http://127.0.0.1:8188';
        const urlCheck = validateLocalOrLanEndpointUrl(rawUrl);
        if (!urlCheck.ok) throw new Error(urlCheck.reason);
        result = await generateShotViaComfyUi({
          endpointUrl: urlCheck.normalizedUrl,
          workflowJsonText: params.input.comfyWorkflowJson,
          prompt: fullPrompt
        });
      }

      const assetId = `msa_${crypto.randomBytes(6).toString('hex')}`;
      const safeRelPath = `music-studio/${params.projectId}/assets/${assetId}${result.ext}`;
      const absPath = resolveSafeStoragePath(safeRelPath);
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, result.buffer);

      const probed = await probeVisualAssetMetadata(safeRelPath);
      if (!probed) {
        if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
        throw new Error('Output media dari generator tidak valid saat diverifikasi FFprobe.');
      }

      // Lepas slot shotIndex pada aset lama agar aset baru langsung terpasang ke shot tersebut
      for (let i = 0; i < nextAssets.length; i += 1) {
        if (nextAssets[i].assignedShotIndex === shotIndex) {
          nextAssets[i] = { ...nextAssets[i], assignedShotIndex: null };
        }
      }

      // Jaga batas maksimal 24 aset per proyek dengan memangkas aset tak terpasang paling lama
      while (nextAssets.length >= MAX_PROJECT_VISUAL_ASSETS) {
        const pruneIdx = nextAssets.findIndex((a) => a.assignedShotIndex === null);
        const dropIdx = pruneIdx >= 0 ? pruneIdx : 0;
        const [dropped] = nextAssets.splice(dropIdx, 1);
        if (dropped) {
          try {
            const droppedAbs = resolveSafeStoragePath(dropped.filePath);
            if (fs.existsSync(droppedAbs)) fs.unlinkSync(droppedAbs);
          } catch {
            // Abaikan kegagalan hapus berkas lama
          }
          for (let r = nextReceipts.length - 1; r >= 0; r -= 1) {
            if (nextReceipts[r].assetId === dropped.id) {
              nextReceipts.splice(r, 1);
            }
          }
        }
      }

      nextAssets.push(
        MusicShotAssetSchema.parse({
          id: assetId,
          kind: result.kind,
          originalName: `shot-${shotIndex}-${params.input.provider}${result.ext}`,
          filePath: safeRelPath,
          mimeType: result.mime,
          sizeBytes: result.buffer.length,
          width: probed.width,
          height: probed.height,
          durationSec: result.kind === 'video' ? probed.durationSec : null,
          assignedShotIndex: shotIndex,
          uploadedAt: new Date().toISOString()
        })
      );

      const receipt = MusicGenerationReceiptSchema.parse({
        shotIndex,
        mode: params.input.mode,
        provider: params.input.provider,
        model: byokKey?.defaultModel || estimate.modelLabel,
        promptHash,
        assetId,
        estimatedCostUsd: estimate.perShotCostUsd,
        createdAt: new Date().toISOString()
      });

      const existingIdx = nextReceipts.findIndex(
        (r) => r.shotIndex === shotIndex && r.mode === params.input.mode
      );
      if (existingIdx >= 0) {
        nextReceipts[existingIdx] = receipt;
      } else {
        nextReceipts.push(receipt);
      }

      generatedShotIndices.push(shotIndex);
    } catch (err) {
      failedShots.push({
        shotIndex,
        reason: err instanceof Error ? err.message : 'Gagal membuat aset visual shot ini.'
      });
    }
  }

  return {
    ok: true,
    updatedAssets: nextAssets,
    updatedReceipts: nextReceipts,
    generatedShotIndices,
    skippedCachedShotIndices: estimate.shotsSkippedCached,
    failedShots
  };
}

function sanitizePromoHex(hex: string | null | undefined, fallback: string): string {
  const clean = typeof hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex : fallback;
  return `0x${clean.slice(1).toUpperCase()}`;
}

function renderLocalPromoVisualPng(params: {
  outAbsPath: string;
  primaryColorHex?: string | null;
  accentColorHex?: string | null;
  neutralBgHex?: string | null;
}): Promise<void> {
  const bg = sanitizePromoHex(params.neutralBgHex, '#0F172A');
  const primary = sanitizePromoHex(params.primaryColorHex, '#06B6D4');
  const accent = sanitizePromoHex(params.accentColorHex, '#A855F7');

  const vf = [
    `drawbox=x=0:y=0:w=iw:h=ih:color=${bg}@1.0:t=fill`,
    `drawbox=x=56:y=220:w=iw-112:h=ih-440:color=${primary}@0.22:t=fill`,
    `drawbox=x=56:y=220:w=iw-112:h=16:color=${primary}@0.96:t=fill`,
    `drawbox=x=56:y=ih-236:w=iw-112:h=16:color=${accent}@0.96:t=fill`,
    `drawbox=x=120:y=360:w=iw-240:h=ih-720:color=${accent}@0.18:t=fill`
  ].join(',');

  return new Promise((resolve, reject) => {
    const proc = spawn(
      env.FFMPEG_PATH,
      [
        '-y',
        '-f', 'lavfi',
        '-i', `color=c=${bg}:s=720x1280:d=0.1`,
        '-vf', vf,
        '-frames:v', '1',
        params.outAbsPath
      ],
      { shell: false }
    );
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Local promo card FFmpeg gagal (${code}): ${stderr.slice(-200)}`));
    });
  });
}

// Generator visual promo pelengkap 9:16 untuk M29C (Pollinations $0 / BYOK Image -> fallback pasti ke Kartu Grafis Promo Lokal $0)
export async function generateSupplementaryPromoImage(params: {
  userId: string;
  batchId: string;
  insertId: string;
  mode: Exclude<AiSupplementaryVisualMode, 'off'>;
  prompt: string;
  primaryColorHex?: string | null;
  accentColorHex?: string | null;
  neutralBgHex?: string | null;
}): Promise<{
  filePath: string;
  providerUsed: 'pollinations_free' | 'gemini_image' | 'openai_image' | 'local_promo_card';
}> {
  const safeId = params.insertId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'aivis';
  const relDir = `renders/${params.batchId}/ai-inserts`;
  const absDir = resolveSafeStoragePath(relDir);
  fs.mkdirSync(absDir, { recursive: true });

  const seed = Math.abs(
    Array.from(`${params.batchId}:${safeId}`).reduce((acc, ch) => ((acc * 31) ^ ch.charCodeAt(0)) | 0, 7)
  ) % 999999;

  if (params.mode === 'byok_image') {
    const geminiKey = await resolveByokKeyForProvider(params.userId, 'gemini');
    if (geminiKey) {
      try {
        const res = await generateShotViaGeminiImage(geminiKey.rawKey, geminiKey.defaultModel, params.prompt);
        const relPath = `${relDir}/${safeId}${res.ext}`;
        fs.writeFileSync(resolveSafeStoragePath(relPath), res.buffer);
        return { filePath: relPath, providerUsed: 'gemini_image' };
      } catch {
        // Lanjut ke OpenAI / Pollinations / Lokal
      }
    }
    const openaiKey = await resolveByokKeyForProvider(params.userId, 'openai');
    if (openaiKey) {
      try {
        const res = await generateShotViaOpenAiImage(openaiKey.rawKey, openaiKey.defaultModel, params.prompt);
        const relPath = `${relDir}/${safeId}${res.ext}`;
        fs.writeFileSync(resolveSafeStoragePath(relPath), res.buffer);
        return { filePath: relPath, providerUsed: 'openai_image' };
      } catch {
        // Lanjut ke Pollinations / Lokal
      }
    }
  }

  if (params.mode === 'pollinations_free' || params.mode === 'byok_image') {
    try {
      const res = await generateShotViaPollinationsFree(params.prompt, seed);
      const relPath = `${relDir}/${safeId}${res.ext}`;
      fs.writeFileSync(resolveSafeStoragePath(relPath), res.buffer);
      return { filePath: relPath, providerUsed: 'pollinations_free' };
    } catch {
      // Fallback pasti ke kartu promo lokal $0 agar render batch tidak pernah gagal saat layanan luar sibuk
    }
  }

  const localRel = `${relDir}/${safeId}.png`;
  const localAbs = resolveSafeStoragePath(localRel);
  await renderLocalPromoVisualPng({
    outAbsPath: localAbs,
    primaryColorHex: params.primaryColorHex,
    accentColorHex: params.accentColorHex,
    neutralBgHex: params.neutralBgHex
  });
  return { filePath: localRel, providerUsed: 'local_promo_card' };
}
