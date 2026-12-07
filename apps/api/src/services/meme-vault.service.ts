import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { MemeClipAssetDto, MemeClipCategory, ServiceResult } from '@clip/shared';
import { prisma } from '../config/prisma.js';
import { resolveSafeStoragePath } from '../config/storage.js';
import { probeMediaAsset } from './media/media-probe.service.js';

function ok<T>(data: T): ServiceResult<T> {
  return { ok: true, data };
}

function fail<T = never>(code: string, message: string, statusCode = 400): ServiceResult<T> {
  return { ok: false, code, message, statusCode };
}

const MAX_MEME_CLIP_DURATION_SEC = 12.0;
const MIN_MEME_CLIP_DURATION_SEC = 0.3;

export interface MemeClipRawRecord {
  id: string;
  title: string;
  category: MemeClipCategory;
  filePath: string;
  originalFilename: string;
  durationSec: number;
  width: number;
  height: number;
  hasAudio: boolean;
  fileSizeBytes: number;
}

function toDto(row: {
  id: string;
  title: string;
  category: string;
  originalFilename: string;
  durationSec: number;
  width: number;
  height: number;
  hasAudio: boolean;
  fileSizeBytes: number;
  createdAt: Date;
}): MemeClipAssetDto {
  return {
    id: row.id,
    title: row.title,
    category: (row.category as MemeClipCategory) || 'shock',
    originalFilename: row.originalFilename,
    durationSec: Math.round(row.durationSec * 100) / 100,
    width: row.width,
    height: row.height,
    hasAudio: row.hasAudio,
    fileSizeBytes: row.fileSizeBytes,
    createdAt: row.createdAt.toISOString()
  };
}

export const memeVaultService = {
  async listForUser(userId: string): Promise<ServiceResult<MemeClipAssetDto[]>> {
    const rows = await prisma.memeClipAsset.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
    return ok(rows.map(toDto));
  },

  async findManyRawForUser(userId: string, ids: string[]): Promise<MemeClipRawRecord[]> {
    if (!ids.length) return [];
    const rows = await prisma.memeClipAsset.findMany({
      where: { userId, id: { in: ids } }
    });
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      category: (r.category as MemeClipCategory) || 'shock',
      filePath: r.filePath,
      originalFilename: r.originalFilename,
      durationSec: r.durationSec,
      width: r.width,
      height: r.height,
      hasAudio: r.hasAudio,
      fileSizeBytes: r.fileSizeBytes
    }));
  },

  async getStreamFileForUser(
    userId: string,
    id: string
  ): Promise<ServiceResult<{ absPath: string; originalFilename: string }>> {
    const row = await prisma.memeClipAsset.findFirst({ where: { id, userId } });
    if (!row) {
      return fail('MEME_CLIP_NOT_FOUND', 'Klip meme tidak ditemukan di brankas Anda.', 404);
    }
    const absPath = resolveSafeStoragePath(row.filePath);
    if (!fs.existsSync(absPath)) {
      return fail('MEME_FILE_MISSING', 'Berkas video meme sudah tidak tersedia di penyimpanan lokal.', 404);
    }
    return ok({ absPath, originalFilename: row.originalFilename });
  },

  async uploadClip(params: {
    userId: string;
    title: string;
    category: MemeClipCategory;
    tempFilePath: string;
    originalFilename: string;
    fileSizeBytes: number;
  }): Promise<ServiceResult<MemeClipAssetDto>> {
    const safeTemp = params.tempFilePath;
    const ext = path.extname(params.originalFilename).toLowerCase();
    const allowedExts = ['.mp4', '.mov', '.webm', '.mkv'];
    const finalExt = allowedExts.includes(ext) ? ext : '.mp4';

    const fileId = crypto.randomUUID().slice(0, 12);
    const relPath = `meme-vault/${params.userId}/${fileId}${finalExt}`;
    const destAbs = resolveSafeStoragePath(relPath);

    try {
      fs.mkdirSync(path.dirname(destAbs), { recursive: true });
      fs.copyFileSync(safeTemp, destAbs);
      try {
        fs.unlinkSync(safeTemp);
      } catch {
        // Abaikan jika temp sudah terhapus
      }

      const probe = await probeMediaAsset(relPath, 'raw_video');
      const durationSec = probe.durationSec ?? 0;

      if (!Number.isFinite(durationSec) || durationSec < MIN_MEME_CLIP_DURATION_SEC) {
        fs.rmSync(destAbs, { force: true });
        return fail('MEME_CLIP_INVALID', 'Berkas video meme tidak valid atau terlalu pendek (< 0.3 detik).', 400);
      }
      if (durationSec > MAX_MEME_CLIP_DURATION_SEC) {
        fs.rmSync(destAbs, { force: true });
        return fail(
          'MEME_CLIP_TOO_LONG',
          `Durasi klip meme (${durationSec.toFixed(1)} detik) terlalu panjang. Maksimal ${MAX_MEME_CLIP_DURATION_SEC} detik agar ritme video tetap padat.`,
          400
        );
      }

      const cleanTitle = params.title.trim().slice(0, 80) || params.originalFilename.replace(/\.[^.]+$/, '').slice(0, 80);
      const created = await prisma.memeClipAsset.create({
        data: {
          userId: params.userId,
          title: cleanTitle,
          category: params.category,
          filePath: relPath,
          originalFilename: params.originalFilename.slice(0, 140),
          durationSec: Math.round(durationSec * 100) / 100,
          width: probe.width ?? 0,
          height: probe.height ?? 0,
          hasAudio: probe.hasAudio,
          fileSizeBytes: params.fileSizeBytes
        }
      });

      return ok(toDto(created));
    } catch (err) {
      if (fs.existsSync(destAbs)) fs.rmSync(destAbs, { force: true });
      if (fs.existsSync(safeTemp)) {
        try {
          fs.unlinkSync(safeTemp);
        } catch {
          // Abaikan
        }
      }
      const msg = err instanceof Error ? err.message : 'Gagal memproses video meme.';
      return fail('MEME_UPLOAD_FAILED', `Gagal menyimpan klip meme: ${msg}`, 400);
    }
  },

  async deleteClip(userId: string, id: string): Promise<ServiceResult<{ deletedId: string }>> {
    const row = await prisma.memeClipAsset.findFirst({ where: { id, userId } });
    if (!row) {
      return fail('MEME_CLIP_NOT_FOUND', 'Klip meme tidak ditemukan.', 404);
    }
    await prisma.memeClipAsset.delete({ where: { id: row.id } });
    try {
      const absPath = resolveSafeStoragePath(row.filePath);
      if (fs.existsSync(absPath)) fs.rmSync(absPath, { force: true });
    } catch {
      // Abaikan jika berkas sudah terhapus
    }
    return ok({ deletedId: row.id });
  }
};
