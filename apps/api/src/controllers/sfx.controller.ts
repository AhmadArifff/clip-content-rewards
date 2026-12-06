import fs from 'node:fs';
import { SfxPresetIdSchema, type ServiceResult } from '@clip/shared';
import type { Request, Response } from 'express';
import {
  SFX_CATALOG,
  SFX_PACK_DEFINITIONS,
  ensureSfxPresetWavFile,
  probeEarshotCli
} from '../services/media/sfx-engine.service.js';
import { sendServiceResult } from '../utils/http.js';

export const sfxController = {
  async getCatalog(_req: Request, res: Response) {
    const cliStatus = await probeEarshotCli(false);
    const result: ServiceResult<{
      engine: typeof cliStatus;
      packs: typeof SFX_PACK_DEFINITIONS;
      presets: typeof SFX_CATALOG;
    }> = {
      ok: true,
      data: {
        engine: cliStatus,
        packs: SFX_PACK_DEFINITIONS,
        presets: SFX_CATALOG
      }
    };
    sendServiceResult(res, result);
  },

  async previewPreset(req: Request, res: Response) {
    const parsed = SfxPresetIdSchema.safeParse(req.params.presetId);
    if (!parsed.success) {
      sendServiceResult(res, {
        ok: false,
        code: 'INVALID_SFX_PRESET',
        message: 'Preset efek suara tidak dikenali. Pilih salah satu preset SFX yang tersedia.',
        statusCode: 400
      });
      return;
    }

    const file = ensureSfxPresetWavFile(parsed.data);
    if (!fs.existsSync(file.absPath)) {
      sendServiceResult(res, {
        ok: false,
        code: 'SFX_FILE_MISSING',
        message: 'Berkas audio efek suara gagal disiapkan.',
        statusCode: 404
      });
      return;
    }

    const stat = fs.statSync(file.absPath);
    const fileSize = stat.size;
    const range = req.headers.range;

    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Accept-Ranges', 'bytes');

    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      if (match) {
        const start = Math.min(Number(match[1]), Math.max(0, fileSize - 1));
        const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
        res.setHeader('Content-Length', String(end - start + 1));
        fs.createReadStream(file.absPath, { start, end }).pipe(res);
        return;
      }
    }

    res.setHeader('Content-Length', String(fileSize));
    fs.createReadStream(file.absPath).pipe(res);
  }
};
