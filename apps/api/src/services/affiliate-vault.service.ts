import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  type AffiliateAssetRole,
  type AffiliateCategory,
  type AffiliateMarketplace,
  type AffiliateProductAsset,
  type AffiliateProductBrief,
  type CreateAffiliateProductInput,
  type CreateUgcTalentInput,
  type ServiceResult,
  type UgcReferenceClip,
  type UpdateAffiliateProductInput,
  type UpdateUgcTalentInput
} from '@clip/shared';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { resolveSafeStoragePath } from '../config/storage.js';
import {
  computeProductFinancials,
  parseAffiliateProductBrief,
  parseAffiliateProductDeterministic
} from './affiliate-product-parser.service.js';

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.mkv']);
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.ogg']);

const MAX_PRODUCT_ASSETS = 20;
const MAX_UGC_CLIPS = 8;

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function guessMimeByExt(ext: string): string {
  switch (ext.toLowerCase()) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.mp4':
      return 'video/mp4';
    case '.mov':
      return 'video/quicktime';
    case '.webm':
      return 'video/webm';
    case '.mkv':
      return 'video/x-matroska';
    case '.mp3':
      return 'audio/mpeg';
    case '.wav':
      return 'audio/wav';
    case '.m4a':
      return 'audio/mp4';
    case '.ogg':
      return 'audio/ogg';
    default:
      return 'application/octet-stream';
  }
}

interface QuickMediaProbe {
  ok: boolean;
  hasVideo: boolean;
  hasAudio: boolean;
  durationSec: number | null;
  width: number | null;
  height: number | null;
}

function probeLocalMedia(absPath: string): Promise<QuickMediaProbe> {
  return new Promise((resolve) => {
    const proc = spawn(
      env.FFPROBE_PATH,
      ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', absPath],
      { shell: false }
    );
    let stdout = '';
    const timer = setTimeout(() => {
      proc.kill();
      resolve({ ok: false, hasVideo: false, hasAudio: false, durationSec: null, width: null, height: null });
    }, 20000);

    proc.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });
    proc.on('error', () => {
      clearTimeout(timer);
      resolve({ ok: false, hasVideo: false, hasAudio: false, durationSec: null, width: null, height: null });
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 || !stdout.trim()) {
        resolve({ ok: false, hasVideo: false, hasAudio: false, durationSec: null, width: null, height: null });
        return;
      }
      try {
        const parsed = JSON.parse(stdout) as {
          format?: { duration?: string };
          streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
        };
        const streams = parsed.streams ?? [];
        const vStream = streams.find((s) => s.codec_type === 'video');
        const aStream = streams.find((s) => s.codec_type === 'audio');
        const durNum = parsed.format?.duration ? Number(parsed.format.duration) : NaN;
        resolve({
          ok: true,
          hasVideo: Boolean(vStream),
          hasAudio: Boolean(aStream),
          durationSec: Number.isFinite(durNum) ? Math.round(durNum * 100) / 100 : null,
          width: typeof vStream?.width === 'number' ? vStream.width : null,
          height: typeof vStream?.height === 'number' ? vStream.height : null
        });
      } catch {
        resolve({ ok: false, hasVideo: false, hasAudio: false, durationSec: null, width: null, height: null });
      }
    });
  });
}

function moveTempUploadToStorage(tempFilePath: string, targetRelativePath: string): number {
  const absTarget = resolveSafeStoragePath(targetRelativePath);
  fs.mkdirSync(path.dirname(absTarget), { recursive: true });
  try {
    fs.renameSync(tempFilePath, absTarget);
  } catch {
    fs.copyFileSync(tempFilePath, absTarget);
    fs.rmSync(tempFilePath, { force: true });
  }
  return fs.statSync(absTarget).size;
}

function safeUnlinkRelative(relativePath: string | null | undefined): void {
  if (!relativePath) return;
  try {
    const abs = resolveSafeStoragePath(relativePath);
    fs.rmSync(abs, { force: true });
  } catch {
    // Abaikan jika file sudah tidak ada
  }
}

function serializeProduct(row: {
  id: string;
  title: string;
  brandName: string | null;
  marketplace: string;
  category: string;
  priceIdr: number | null;
  promoPriceIdr: number | null;
  commissionPct: number | null;
  productUrl: string | null;
  rawDescription: string;
  parsedBriefJson: string | null;
  assetsJson: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  const assets = safeJsonParse<AffiliateProductAsset[]>(row.assetsJson, []);
  const parsedBrief = safeJsonParse<AffiliateProductBrief | null>(row.parsedBriefJson, null);
  const financials = computeProductFinancials({
    priceIdr: row.priceIdr,
    promoPriceIdr: row.promoPriceIdr,
    commissionPct: row.commissionPct
  });

  return {
    id: row.id,
    title: row.title,
    brandName: row.brandName ?? '',
    marketplace: row.marketplace as AffiliateMarketplace,
    category: row.category as AffiliateCategory,
    priceIdr: row.priceIdr,
    promoPriceIdr: row.promoPriceIdr,
    commissionPct: row.commissionPct,
    effectivePriceIdr: financials.effectivePriceIdr,
    discountPct: financials.discountPct,
    estimatedCommissionIdr: financials.estimatedCommissionIdr,
    productUrl: row.productUrl ?? '',
    rawDescription: row.rawDescription,
    parsedBrief,
    assets: assets.map((a) => ({
      ...a,
      previewUrl: `/api/affiliate/products/${row.id}/assets/${a.id}/file`
    })),
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function serializeUgcTalent(row: {
  id: string;
  name: string;
  personaStyle: string;
  poseFramingPreset: string;
  lightingPreset: string;
  faceImagePath: string | null;
  faceImageName: string | null;
  bodyImagePath: string | null;
  bodyImageName: string | null;
  referenceClipsJson: string;
  voiceProvider: string;
  voiceSamplePath: string | null;
  voiceSampleName: string | null;
  voiceSampleTranscript?: string | null;
  voiceStylePrompt?: string | null;
  consentConfirmed: boolean;
  consentNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  const clips = safeJsonParse<UgcReferenceClip[]>(row.referenceClipsJson, []);
  const hasFace = Boolean(row.faceImagePath);
  const hasBody = Boolean(row.bodyImagePath);
  const hasVoiceSample = Boolean(row.voiceSamplePath);
  const tier1RealUgcReady = row.consentConfirmed && clips.length > 0;
  const tier2Photo25dReady = row.consentConfirmed && (hasFace || hasBody);
  const tier3CloudAvatarReady = row.consentConfirmed && hasFace;
  const voiceCloneReady = row.consentConfirmed && hasVoiceSample;
  const hasPreviewClone = fs.existsSync(resolveSafeStoragePath(`affiliate/ugc/${row.id}/preview_clone.wav`));

  const summaryNote = tier1RealUgcReady
    ? 'Siap Tier 1 ($0 CPU Real UGC) & Tier 2 2.5D di M26D.'
    : tier2Photo25dReady
      ? 'Siap Tier 2 ($0 CPU 2.5D Photo UGC). Unggah 1 klip video reaksi Anda agar Tier 1 Real UGC juga siap.'
      : 'Unggah foto wajah/tubuh atau klip video pendek Anda untuk mengaktifkan generator UGC di M26D.';

  return {
    id: row.id,
    name: row.name,
    personaStyle: row.personaStyle,
    poseFramingPreset: row.poseFramingPreset,
    lightingPreset: row.lightingPreset,
    faceImage: row.faceImagePath
      ? {
          filename: row.faceImageName ?? 'face.jpg',
          previewUrl: `/api/affiliate/ugc-talents/${row.id}/assets/face_image/file`
        }
      : null,
    bodyImage: row.bodyImagePath
      ? {
          filename: row.bodyImageName ?? 'body.jpg',
          previewUrl: `/api/affiliate/ugc-talents/${row.id}/assets/body_image/file`
        }
      : null,
    voiceSample: row.voiceSamplePath
      ? {
          filename: row.voiceSampleName ?? 'voice.mp3',
          previewUrl: `/api/affiliate/ugc-talents/${row.id}/assets/voice_sample/file`
        }
      : null,
    referenceClips: clips.map((c) => ({
      ...c,
      previewUrl: `/api/affiliate/ugc-talents/${row.id}/assets/reference_clip/file?clipId=${encodeURIComponent(c.id)}`
    })),
    voiceProvider: row.voiceProvider,
    voiceSampleTranscript: row.voiceSampleTranscript ?? '',
    voiceStylePrompt: row.voiceStylePrompt ?? '',
    voiceCloneReady,
    voicePreviewUrl: hasPreviewClone ? `/api/affiliate/ugc-talents/${row.id}/voice-preview` : null,
    consentConfirmed: row.consentConfirmed,
    consentNote: row.consentNote ?? '',
    tierReadiness: {
      tier1RealUgcReady,
      tier2Photo25dReady,
      tier3CloudAvatarReady,
      voiceCloneReady,
      summaryNote
    },
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

export const affiliateVaultService = {
  // =========================================================================
  // AFFILIATE PRODUCT VAULT
  // =========================================================================
  async listProducts(
    userId: string,
    filters: { marketplace?: string; category?: string; status?: string; search?: string } = {}
  ): Promise<ServiceResult<ReturnType<typeof serializeProduct>[]>> {
    const rows = await prisma.affiliateProduct.findMany({
      where: {
        userId,
        ...(filters.marketplace && filters.marketplace !== 'all' ? { marketplace: filters.marketplace } : {}),
        ...(filters.category && filters.category !== 'all' ? { category: filters.category } : {}),
        ...(filters.status && filters.status !== 'all' ? { status: filters.status } : {})
      },
      orderBy: { updatedAt: 'desc' }
    });

    const q = (filters.search ?? '').trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (r) =>
            r.title.toLowerCase().includes(q) ||
            (r.brandName ?? '').toLowerCase().includes(q) ||
            r.rawDescription.toLowerCase().includes(q)
        )
      : rows;

    return { ok: true, data: filtered.map(serializeProduct) };
  },

  async getProduct(userId: string, productId: string): Promise<ServiceResult<ReturnType<typeof serializeProduct>>> {
    const row = await prisma.affiliateProduct.findFirst({
      where: { id: productId, userId }
    });
    if (!row) {
      return { ok: false, code: 'PRODUCT_NOT_FOUND', message: 'Produk affiliate tidak ditemukan.', statusCode: 404 };
    }
    return { ok: true, data: serializeProduct(row) };
  },

  async createProduct(
    userId: string,
    input: CreateAffiliateProductInput
  ): Promise<ServiceResult<ReturnType<typeof serializeProduct>>> {
    const parsedBrief = parseAffiliateProductDeterministic({
      title: input.title,
      brandName: input.brandName,
      marketplace: input.marketplace,
      category: input.category,
      priceIdr: input.priceIdr ?? null,
      promoPriceIdr: input.promoPriceIdr ?? null,
      commissionPct: input.commissionPct ?? null,
      rawDescription: input.rawDescription
    });

    const created = await prisma.affiliateProduct.create({
      data: {
        userId,
        title: input.title,
        brandName: input.brandName || null,
        marketplace: input.marketplace,
        category: input.category,
        priceIdr: input.priceIdr ?? null,
        promoPriceIdr: input.promoPriceIdr ?? null,
        commissionPct: input.commissionPct ?? null,
        productUrl: input.productUrl || null,
        rawDescription: input.rawDescription,
        parsedBriefJson: JSON.stringify(parsedBrief),
        status: input.status ?? 'draft'
      }
    });

    return { ok: true, data: serializeProduct(created) };
  },

  async updateProduct(
    userId: string,
    productId: string,
    input: UpdateAffiliateProductInput
  ): Promise<ServiceResult<ReturnType<typeof serializeProduct>>> {
    const existing = await prisma.affiliateProduct.findFirst({
      where: { id: productId, userId }
    });
    if (!existing) {
      return { ok: false, code: 'PRODUCT_NOT_FOUND', message: 'Produk affiliate tidak ditemukan.', statusCode: 404 };
    }

    const nextPrice = input.priceIdr !== undefined ? input.priceIdr : existing.priceIdr;
    const nextPromo = input.promoPriceIdr !== undefined ? input.promoPriceIdr : existing.promoPriceIdr;
    if (nextPrice != null && nextPromo != null && nextPromo > nextPrice) {
      return {
        ok: false,
        code: 'INVALID_PROMO_PRICE',
        message: 'Harga promo tidak boleh lebih tinggi daripada harga normal.',
        statusCode: 422
      };
    }

    const nextTitle = input.title ?? existing.title;
    const nextBrand = input.brandName !== undefined ? input.brandName : existing.brandName ?? '';
    const nextMarketplace = (input.marketplace ?? existing.marketplace) as AffiliateMarketplace;
    const nextCategory = (input.category ?? existing.category) as AffiliateCategory;
    const nextCommission = input.commissionPct !== undefined ? input.commissionPct : existing.commissionPct;
    const nextDesc = input.rawDescription ?? existing.rawDescription;

    const shouldReparse =
      input.title !== undefined ||
      input.brandName !== undefined ||
      input.marketplace !== undefined ||
      input.category !== undefined ||
      input.priceIdr !== undefined ||
      input.promoPriceIdr !== undefined ||
      input.commissionPct !== undefined ||
      input.rawDescription !== undefined;

    const reparsedJson = shouldReparse
      ? JSON.stringify(
          parseAffiliateProductDeterministic({
            title: nextTitle,
            brandName: nextBrand,
            marketplace: nextMarketplace,
            category: nextCategory,
            priceIdr: nextPrice,
            promoPriceIdr: nextPromo,
            commissionPct: nextCommission,
            rawDescription: nextDesc
          })
        )
      : existing.parsedBriefJson;

    const updated = await prisma.affiliateProduct.update({
      where: { id: existing.id },
      data: {
        title: nextTitle,
        brandName: nextBrand || null,
        marketplace: nextMarketplace,
        category: nextCategory,
        priceIdr: nextPrice,
        promoPriceIdr: nextPromo,
        commissionPct: nextCommission,
        ...(input.productUrl !== undefined ? { productUrl: input.productUrl || null } : {}),
        rawDescription: nextDesc,
        parsedBriefJson: reparsedJson,
        ...(input.status !== undefined ? { status: input.status } : {})
      }
    });

    return { ok: true, data: serializeProduct(updated) };
  },

  async parseProduct(
    userId: string,
    productId: string,
    useAi: boolean
  ): Promise<ServiceResult<{ product: ReturnType<typeof serializeProduct>; note: string }>> {
    const existing = await prisma.affiliateProduct.findFirst({
      where: { id: productId, userId }
    });
    if (!existing) {
      return { ok: false, code: 'PRODUCT_NOT_FOUND', message: 'Produk affiliate tidak ditemukan.', statusCode: 404 };
    }

    const parsed = await parseAffiliateProductBrief({
      userId,
      title: existing.title,
      brandName: existing.brandName,
      marketplace: existing.marketplace as AffiliateMarketplace,
      category: existing.category as AffiliateCategory,
      priceIdr: existing.priceIdr,
      promoPriceIdr: existing.promoPriceIdr,
      commissionPct: existing.commissionPct,
      rawDescription: existing.rawDescription,
      useAi
    });

    const updated = await prisma.affiliateProduct.update({
      where: { id: existing.id },
      data: { parsedBriefJson: JSON.stringify(parsed.brief) }
    });

    return {
      ok: true,
      data: {
        product: serializeProduct(updated),
        note: parsed.note
      }
    };
  },

  async uploadProductAsset(params: {
    userId: string;
    productId: string;
    role: AffiliateAssetRole;
    tempFilePath: string;
    originalFilename: string;
    mimeType?: string;
  }): Promise<ServiceResult<ReturnType<typeof serializeProduct>>> {
    try {
      const product = await prisma.affiliateProduct.findFirst({
        where: { id: params.productId, userId: params.userId }
      });
      if (!product) {
        return { ok: false, code: 'PRODUCT_NOT_FOUND', message: 'Produk affiliate tidak ditemukan.', statusCode: 404 };
      }

      const assets = safeJsonParse<AffiliateProductAsset[]>(product.assetsJson, []);
      if (assets.length >= MAX_PRODUCT_ASSETS) {
        return {
          ok: false,
          code: 'PRODUCT_ASSET_LIMIT_REACHED',
          message: `Batas maksimal ${MAX_PRODUCT_ASSETS} lampiran per produk tercapai. Hapus aset lama terlebih dahulu.`,
          statusCode: 400
        };
      }

      const ext = path.extname(params.originalFilename).toLowerCase();
      const isVideoRole = params.role === 'product_video';
      const allowedSet = isVideoRole ? VIDEO_EXTS : IMAGE_EXTS;

      if (!allowedSet.has(ext)) {
        return {
          ok: false,
          code: 'UNSUPPORTED_PRODUCT_ASSET_FORMAT',
          message: isVideoRole
            ? 'Lampiran video produk harus berformat .mp4, .mov, .webm, atau .mkv.'
            : 'Lampiran foto produk harus berformat .jpg, .jpeg, .png, atau .webp.',
          statusCode: 400
        };
      }

      let probe: QuickMediaProbe | null = null;
      if (isVideoRole) {
        probe = await probeLocalMedia(params.tempFilePath);
        if (!probe.ok || !probe.hasVideo) {
          return {
            ok: false,
            code: 'INVALID_MEDIA_FILE',
            message: 'File video produk rusak atau tidak memiliki aliran video valid.',
            statusCode: 400
          };
        }
      }

      const assetId = crypto.randomUUID();
      const relativePath = `affiliate/products/${product.id}/${assetId}${ext}`;
      const sizeBytes = moveTempUploadToStorage(params.tempFilePath, relativePath);

      const newAsset: AffiliateProductAsset = {
        id: assetId,
        role: params.role,
        originalFilename: params.originalFilename.slice(0, 180),
        relativePath,
        mimeType: params.mimeType || guessMimeByExt(ext),
        fileSizeBytes: sizeBytes,
        width: probe?.width ?? null,
        height: probe?.height ?? null,
        durationSec: probe?.durationSec ?? null,
        hasAudio: probe?.hasAudio ?? null,
        uploadedAt: new Date().toISOString()
      };

      const updated = await prisma.affiliateProduct.update({
        where: { id: product.id },
        data: {
          assetsJson: JSON.stringify([...assets, newAsset]),
          status: product.status === 'draft' ? 'ready' : product.status
        }
      });

      return { ok: true, data: serializeProduct(updated) };
    } finally {
      fs.rmSync(params.tempFilePath, { force: true });
    }
  },

  async removeProductAsset(
    userId: string,
    productId: string,
    assetId: string
  ): Promise<ServiceResult<ReturnType<typeof serializeProduct>>> {
    const product = await prisma.affiliateProduct.findFirst({
      where: { id: productId, userId }
    });
    if (!product) {
      return { ok: false, code: 'PRODUCT_NOT_FOUND', message: 'Produk affiliate tidak ditemukan.', statusCode: 404 };
    }

    const assets = safeJsonParse<AffiliateProductAsset[]>(product.assetsJson, []);
    const target = assets.find((a) => a.id === assetId);
    if (!target) {
      return { ok: false, code: 'ASSET_NOT_FOUND', message: 'Lampiran produk tidak ditemukan.', statusCode: 404 };
    }

    safeUnlinkRelative(target.relativePath);
    const updated = await prisma.affiliateProduct.update({
      where: { id: product.id },
      data: { assetsJson: JSON.stringify(assets.filter((a) => a.id !== assetId)) }
    });
    return { ok: true, data: serializeProduct(updated) };
  },

  async resolveProductAssetFile(
    userId: string,
    productId: string,
    assetId: string
  ): Promise<ServiceResult<{ absPath: string; mimeType: string; sizeBytes: number }>> {
    const product = await prisma.affiliateProduct.findFirst({
      where: { id: productId, userId }
    });
    if (!product) {
      return { ok: false, code: 'PRODUCT_NOT_FOUND', message: 'Produk affiliate tidak ditemukan.', statusCode: 404 };
    }

    const assets = safeJsonParse<AffiliateProductAsset[]>(product.assetsJson, []);
    const target = assets.find((a) => a.id === assetId);
    if (!target) {
      return { ok: false, code: 'ASSET_NOT_FOUND', message: 'Lampiran produk tidak ditemukan.', statusCode: 404 };
    }

    const absPath = resolveSafeStoragePath(target.relativePath);
    if (!fs.existsSync(absPath)) {
      return { ok: false, code: 'ASSET_FILE_MISSING', message: 'Berkas fisik lampiran tidak ditemukan di disk lokal.', statusCode: 404 };
    }

    return {
      ok: true,
      data: {
        absPath,
        mimeType: target.mimeType || guessMimeByExt(path.extname(absPath)),
        sizeBytes: fs.statSync(absPath).size
      }
    };
  },

  async deleteProduct(userId: string, productId: string): Promise<ServiceResult<{ deletedId: string }>> {
    const product = await prisma.affiliateProduct.findFirst({
      where: { id: productId, userId }
    });
    if (!product) {
      return { ok: false, code: 'PRODUCT_NOT_FOUND', message: 'Produk affiliate tidak ditemukan.', statusCode: 404 };
    }

    await prisma.affiliateProduct.delete({ where: { id: product.id } });
    try {
      fs.rmSync(resolveSafeStoragePath(`affiliate/products/${product.id}`), { recursive: true, force: true });
    } catch {
      // Abaikan jika folder belum ada
    }

    return { ok: true, data: { deletedId: product.id } };
  },

  // =========================================================================
  // UGC TALENT VAULT (WAJAH, TUBUH, KLIP & SUARA USER)
  // =========================================================================
  async listUgcTalents(userId: string): Promise<ServiceResult<ReturnType<typeof serializeUgcTalent>[]>> {
    const rows = await prisma.ugcTalentProfile.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' }
    });
    return { ok: true, data: rows.map(serializeUgcTalent) };
  },

  async createUgcTalent(
    userId: string,
    input: CreateUgcTalentInput
  ): Promise<ServiceResult<ReturnType<typeof serializeUgcTalent>>> {
    if (!input.consentConfirmed) {
      return {
        ok: false,
        code: 'UGC_CONSENT_REQUIRED',
        message: 'Anda wajib mencentang konfirmasi kepemilikan atau izin resmi wajah/tubuh sebelum membuat profil Talent UGC.',
        statusCode: 400
      };
    }

    const created = await prisma.ugcTalentProfile.create({
      data: {
        userId,
        name: input.name,
        personaStyle: input.personaStyle,
        poseFramingPreset: input.poseFramingPreset,
        lightingPreset: input.lightingPreset,
        voiceProvider: input.voiceProvider,
        voiceSampleTranscript: input.voiceSampleTranscript || null,
        voiceStylePrompt: input.voiceStylePrompt || null,
        consentConfirmed: true,
        consentNote: input.consentNote || 'Pemilik menyatakan aset wajah/tubuh adalah milik sendiri atau memiliki izin resmi.'
      }
    });

    return { ok: true, data: serializeUgcTalent(created) };
  },

  async updateUgcTalent(
    userId: string,
    talentId: string,
    input: UpdateUgcTalentInput
  ): Promise<ServiceResult<ReturnType<typeof serializeUgcTalent>>> {
    const existing = await prisma.ugcTalentProfile.findFirst({
      where: { id: talentId, userId }
    });
    if (!existing) {
      return { ok: false, code: 'UGC_TALENT_NOT_FOUND', message: 'Profil Talent UGC tidak ditemukan.', statusCode: 404 };
    }

    if (input.consentConfirmed === false) {
      return {
        ok: false,
        code: 'UGC_CONSENT_REQUIRED',
        message: 'Konfirmasi izin kepemilikan wajah/tubuh tidak dapat dinonaktifkan pada profil UGC aktif. Hapus profil bila tidak digunakan lagi.',
        statusCode: 400
      };
    }

    const updated = await prisma.ugcTalentProfile.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.personaStyle !== undefined ? { personaStyle: input.personaStyle } : {}),
        ...(input.poseFramingPreset !== undefined ? { poseFramingPreset: input.poseFramingPreset } : {}),
        ...(input.lightingPreset !== undefined ? { lightingPreset: input.lightingPreset } : {}),
        ...(input.voiceProvider !== undefined ? { voiceProvider: input.voiceProvider } : {}),
        ...(input.voiceSampleTranscript !== undefined
          ? { voiceSampleTranscript: input.voiceSampleTranscript || null }
          : {}),
        ...(input.voiceStylePrompt !== undefined ? { voiceStylePrompt: input.voiceStylePrompt || null } : {}),
        ...(input.consentNote !== undefined ? { consentNote: input.consentNote || null } : {})
      }
    });

    return { ok: true, data: serializeUgcTalent(updated) };
  },

  async uploadUgcAsset(params: {
    userId: string;
    talentId: string;
    slot: 'face_image' | 'body_image' | 'reference_clip' | 'voice_sample';
    tempFilePath: string;
    originalFilename: string;
    mimeType?: string;
    label?: string;
  }): Promise<ServiceResult<ReturnType<typeof serializeUgcTalent>>> {
    try {
      const talent = await prisma.ugcTalentProfile.findFirst({
        where: { id: params.talentId, userId: params.userId }
      });
      if (!talent) {
        return { ok: false, code: 'UGC_TALENT_NOT_FOUND', message: 'Profil Talent UGC tidak ditemukan.', statusCode: 404 };
      }
      if (!talent.consentConfirmed) {
        return {
          ok: false,
          code: 'UGC_CONSENT_REQUIRED',
          message: 'Konfirmasi kepemilikan wajah/tubuh wajib aktif sebelum mengunggah aset UGC.',
          statusCode: 400
        };
      }

      const ext = path.extname(params.originalFilename).toLowerCase();

      if (params.slot === 'face_image' || params.slot === 'body_image') {
        if (!IMAGE_EXTS.has(ext)) {
          return {
            ok: false,
            code: 'UNSUPPORTED_UGC_ASSET_FORMAT',
            message: 'Foto wajah atau tubuh harus berformat .jpg, .jpeg, .png, atau .webp.',
            statusCode: 400
          };
        }
        const relPath = `affiliate/ugc/${talent.id}/${params.slot}_${crypto.randomUUID()}${ext}`;
        moveTempUploadToStorage(params.tempFilePath, relPath);

        if (params.slot === 'face_image') {
          safeUnlinkRelative(talent.faceImagePath);
        } else {
          safeUnlinkRelative(talent.bodyImagePath);
        }

        const updated = await prisma.ugcTalentProfile.update({
          where: { id: talent.id },
          data:
            params.slot === 'face_image'
              ? { faceImagePath: relPath, faceImageName: params.originalFilename.slice(0, 180) }
              : { bodyImagePath: relPath, bodyImageName: params.originalFilename.slice(0, 180) }
        });
        return { ok: true, data: serializeUgcTalent(updated) };
      }

      if (params.slot === 'voice_sample') {
        if (!AUDIO_EXTS.has(ext)) {
          return {
            ok: false,
            code: 'UNSUPPORTED_UGC_ASSET_FORMAT',
            message: 'Sampel suara harus berformat .mp3, .wav, .m4a, atau .ogg.',
            statusCode: 400
          };
        }
        const probe = await probeLocalMedia(params.tempFilePath);
        if (!probe.ok || !probe.hasAudio) {
          return {
            ok: false,
            code: 'INVALID_MEDIA_FILE',
            message: 'Berkas suara rusak atau tidak memiliki trek audio valid.',
            statusCode: 400
          };
        }

        const relPath = `affiliate/ugc/${talent.id}/voice_${crypto.randomUUID()}${ext}`;
        moveTempUploadToStorage(params.tempFilePath, relPath);
        safeUnlinkRelative(talent.voiceSamplePath);
        safeUnlinkRelative(`affiliate/ugc/${talent.id}/preview_clone.wav`);

        const updated = await prisma.ugcTalentProfile.update({
          where: { id: talent.id },
          data: {
            voiceSamplePath: relPath,
            voiceSampleName: params.originalFilename.slice(0, 180)
          }
        });
        return { ok: true, data: serializeUgcTalent(updated) };
      }

      // reference_clip (video pendek talking-head/reaksi user untuk Tier 1 CPU Real UGC)
      if (!VIDEO_EXTS.has(ext)) {
        return {
          ok: false,
          code: 'UNSUPPORTED_UGC_ASSET_FORMAT',
          message: 'Klip video UGC harus berformat .mp4, .mov, .webm, atau .mkv.',
          statusCode: 400
        };
      }

      const clips = safeJsonParse<UgcReferenceClip[]>(talent.referenceClipsJson, []);
      if (clips.length >= MAX_UGC_CLIPS) {
        return {
          ok: false,
          code: 'UGC_CLIP_LIMIT_REACHED',
          message: `Batas maksimal ${MAX_UGC_CLIPS} klip referensi per profil UGC tercapai.`,
          statusCode: 400
        };
      }

      const probe = await probeLocalMedia(params.tempFilePath);
      if (!probe.ok || !probe.hasVideo) {
        return {
          ok: false,
          code: 'INVALID_MEDIA_FILE',
          message: 'File klip UGC rusak atau tidak memiliki aliran video valid.',
          statusCode: 400
        };
      }

      const clipId = crypto.randomUUID();
      const relPath = `affiliate/ugc/${talent.id}/clip_${clipId}${ext}`;
      const sizeBytes = moveTempUploadToStorage(params.tempFilePath, relPath);

      const newClip: UgcReferenceClip = {
        id: clipId,
        originalFilename: params.originalFilename.slice(0, 180),
        relativePath: relPath,
        mimeType: params.mimeType || guessMimeByExt(ext),
        fileSizeBytes: sizeBytes,
        durationSec: probe.durationSec,
        width: probe.width,
        height: probe.height,
        hasAudio: probe.hasAudio,
        label: (params.label || 'Klip Reaksi / Talking-Head').trim().slice(0, 100),
        uploadedAt: new Date().toISOString()
      };

      const updated = await prisma.ugcTalentProfile.update({
        where: { id: talent.id },
        data: { referenceClipsJson: JSON.stringify([...clips, newClip]) }
      });

      return { ok: true, data: serializeUgcTalent(updated) };
    } finally {
      fs.rmSync(params.tempFilePath, { force: true });
    }
  },

  async removeUgcAsset(
    userId: string,
    talentId: string,
    slot: 'face_image' | 'body_image' | 'reference_clip' | 'voice_sample',
    clipId?: string
  ): Promise<ServiceResult<ReturnType<typeof serializeUgcTalent>>> {
    const talent = await prisma.ugcTalentProfile.findFirst({
      where: { id: talentId, userId }
    });
    if (!talent) {
      return { ok: false, code: 'UGC_TALENT_NOT_FOUND', message: 'Profil Talent UGC tidak ditemukan.', statusCode: 404 };
    }

    if (slot === 'face_image') {
      safeUnlinkRelative(talent.faceImagePath);
      const updated = await prisma.ugcTalentProfile.update({
        where: { id: talent.id },
        data: { faceImagePath: null, faceImageName: null }
      });
      return { ok: true, data: serializeUgcTalent(updated) };
    }

    if (slot === 'body_image') {
      safeUnlinkRelative(talent.bodyImagePath);
      const updated = await prisma.ugcTalentProfile.update({
        where: { id: talent.id },
        data: { bodyImagePath: null, bodyImageName: null }
      });
      return { ok: true, data: serializeUgcTalent(updated) };
    }

    if (slot === 'voice_sample') {
      safeUnlinkRelative(talent.voiceSamplePath);
      safeUnlinkRelative(`affiliate/ugc/${talent.id}/preview_clone.wav`);
      const updated = await prisma.ugcTalentProfile.update({
        where: { id: talent.id },
        data: { voiceSamplePath: null, voiceSampleName: null, voiceSampleTranscript: null }
      });
      return { ok: true, data: serializeUgcTalent(updated) };
    }

    const clips = safeJsonParse<UgcReferenceClip[]>(talent.referenceClipsJson, []);
    const target = clips.find((c) => c.id === clipId);
    if (!target) {
      return { ok: false, code: 'ASSET_NOT_FOUND', message: 'Klip referensi UGC tidak ditemukan.', statusCode: 404 };
    }

    safeUnlinkRelative(target.relativePath);
    const updated = await prisma.ugcTalentProfile.update({
      where: { id: talent.id },
      data: { referenceClipsJson: JSON.stringify(clips.filter((c) => c.id !== clipId)) }
    });
    return { ok: true, data: serializeUgcTalent(updated) };
  },

  async resolveUgcAssetFile(
    userId: string,
    talentId: string,
    slot: 'face_image' | 'body_image' | 'reference_clip' | 'voice_sample',
    clipId?: string
  ): Promise<ServiceResult<{ absPath: string; mimeType: string; sizeBytes: number }>> {
    const talent = await prisma.ugcTalentProfile.findFirst({
      where: { id: talentId, userId }
    });
    if (!talent) {
      return { ok: false, code: 'UGC_TALENT_NOT_FOUND', message: 'Profil Talent UGC tidak ditemukan.', statusCode: 404 };
    }

    let relPath: string | null = null;
    let mimeType = '';
    if (slot === 'face_image') relPath = talent.faceImagePath;
    else if (slot === 'body_image') relPath = talent.bodyImagePath;
    else if (slot === 'voice_sample') relPath = talent.voiceSamplePath;
    else {
      const clips = safeJsonParse<UgcReferenceClip[]>(talent.referenceClipsJson, []);
      const found = clips.find((c) => c.id === clipId);
      relPath = found?.relativePath ?? null;
      mimeType = found?.mimeType ?? '';
    }

    if (!relPath) {
      return { ok: false, code: 'ASSET_NOT_FOUND', message: 'Aset UGC belum diunggah.', statusCode: 404 };
    }

    const absPath = resolveSafeStoragePath(relPath);
    if (!fs.existsSync(absPath)) {
      return { ok: false, code: 'ASSET_FILE_MISSING', message: 'Berkas fisik aset UGC tidak ditemukan di disk lokal.', statusCode: 404 };
    }

    return {
      ok: true,
      data: {
        absPath,
        mimeType: mimeType || guessMimeByExt(path.extname(absPath)),
        sizeBytes: fs.statSync(absPath).size
      }
    };
  },

  async deleteUgcTalent(userId: string, talentId: string): Promise<ServiceResult<{ deletedId: string }>> {
    const talent = await prisma.ugcTalentProfile.findFirst({
      where: { id: talentId, userId }
    });
    if (!talent) {
      return { ok: false, code: 'UGC_TALENT_NOT_FOUND', message: 'Profil Talent UGC tidak ditemukan.', statusCode: 404 };
    }

    await prisma.ugcTalentProfile.delete({ where: { id: talent.id } });
    try {
      fs.rmSync(resolveSafeStoragePath(`affiliate/ugc/${talent.id}`), { recursive: true, force: true });
    } catch {
      // Abaikan jika folder belum ada
    }

    return { ok: true, data: { deletedId: talent.id } };
  }
};
