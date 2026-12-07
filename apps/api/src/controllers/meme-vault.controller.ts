import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { MemeClipCategorySchema } from '@clip/shared';
import { memeVaultService } from '../services/meme-vault.service.js';
import { sendServiceResult } from '../utils/http.js';

export const memeVaultController = {
  async list(req: Request, res: Response) {
    const result = await memeVaultService.listForUser(req.user!.sub);
    sendServiceResult(res, result);
  },

  async upload(req: Request, res: Response) {
    const file = req.file;
    if (!file) {
      return res.status(400).json({
        success: false,
        data: null,
        error: {
          code: 'FILE_REQUIRED',
          message: 'Pilih berkas video meme (.mp4, .mov, atau .webm) terlebih dahulu.'
        }
      });
    }

    const parsedCategory = MemeClipCategorySchema.safeParse(req.body?.category ?? 'shock');
    const category = parsedCategory.success ? parsedCategory.data : 'shock';
    const title = typeof req.body?.title === 'string' ? req.body.title : '';

    const result = await memeVaultService.uploadClip({
      userId: req.user!.sub,
      title,
      category,
      tempFilePath: file.path,
      originalFilename: file.originalname || 'meme-clip.mp4',
      fileSizeBytes: file.size || 0
    });
    sendServiceResult(res, result, 201);
  },

  async stream(req: Request, res: Response) {
    const id = String(req.params.id || '');
    const result = await memeVaultService.getStreamFileForUser(req.user!.sub, id);
    if (!result.ok) {
      return sendServiceResult(res, result);
    }

    const { absPath } = result.data;
    const stat = fs.statSync(absPath);
    const totalSize = stat.size;
    const ext = path.extname(absPath).toLowerCase();
    const contentType = ext === '.webm' ? 'video/webm' : ext === '.mov' ? 'video/quicktime' : 'video/mp4';

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = Math.max(0, parseInt(parts[0], 10) || 0);
      const end = parts[1] ? Math.min(totalSize - 1, parseInt(parts[1], 10)) : totalSize - 1;
      if (start >= totalSize || end < start) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`);
        return res.end();
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${totalSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType
      });
      return fs.createReadStream(absPath, { start, end }).pipe(res);
    }

    res.writeHead(200, {
      'Content-Length': totalSize,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes'
    });
    return fs.createReadStream(absPath).pipe(res);
  },

  async remove(req: Request, res: Response) {
    const id = String(req.params.id || '');
    const result = await memeVaultService.deleteClip(req.user!.sub, id);
    sendServiceResult(res, result);
  }
};
