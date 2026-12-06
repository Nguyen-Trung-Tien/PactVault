import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../../common/exceptions/app.exception';
import type { EnvConfig } from '../../../config/env.schema';
import {
  isAllowedEvidenceMimeType,
  MAX_EVIDENCE_SIZE_BYTES,
  PRESIGN_TTL_SECONDS,
} from '../domain/checkin-rules';
import type {
  CreatePresignedUploadInput,
  IStoragePort,
  PresignedUploadResult,
  ReadUploadedObjectResult,
  SaveUploadedObjectInput,
  SaveUploadedObjectResult,
} from '../domain/storage.port';

interface SignedTokenPayload {
  storageKey: string;
  mimeType: string;
  maxSizeBytes: number;
  userId: string;
  exp: number;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

@Injectable()
export class LocalSignedStorageAdapter implements IStoragePort {
  private readonly uploadsRoot: string;
  private readonly hmacSecret: string;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    this.uploadsRoot = resolve(process.cwd(), 'uploads');
    this.hmacSecret = this.configService.get('STORAGE_HMAC_SECRET', { infer: true });
  }

  createPresignedUpload(input: CreatePresignedUploadInput): Promise<PresignedUploadResult> {
    if (!isAllowedEvidenceMimeType(input.mimeType)) {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'UNSUPPORTED_MIME_TYPE',
        mimeType: input.mimeType,
      });
    }

    if (input.sizeBytes <= 0 || input.sizeBytes > MAX_EVIDENCE_SIZE_BYTES) {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'FILE_TOO_LARGE',
        maxSizeBytes: MAX_EVIDENCE_SIZE_BYTES,
        sizeBytes: input.sizeBytes,
      });
    }

    const ext = MIME_TO_EXT[input.mimeType] ?? extname(input.mimeType) ?? '.bin';
    const storageKey = `checkins/${input.checkinId}/${randomUUID()}${ext}`;
    const expMs = Date.now() + PRESIGN_TTL_SECONDS * 1000;

    const payload: SignedTokenPayload = {
      storageKey,
      mimeType: input.mimeType,
      maxSizeBytes: MAX_EVIDENCE_SIZE_BYTES,
      userId: input.userId,
      exp: expMs,
    };

    const token = this.signPayload(payload);

    return Promise.resolve({
      uploadUrl: `/api/v1/uploads/local/${token}`,
      storageKey,
      expiresAt: new Date(expMs).toISOString(),
    });
  }

  async saveUploadedObject(input: SaveUploadedObjectInput): Promise<SaveUploadedObjectResult> {
    const payload = this.verifyToken(input.token);

    if (Date.now() > payload.exp) {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'UPLOAD_TOKEN_EXPIRED',
      });
    }

    const normalizedContentType = input.contentType.split(';')[0]?.trim().toLowerCase() ?? '';
    if (
      !isAllowedEvidenceMimeType(normalizedContentType) ||
      normalizedContentType !== payload.mimeType
    ) {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'MIME_TYPE_MISMATCH',
        expected: payload.mimeType,
        received: normalizedContentType,
      });
    }

    if (input.body.length === 0 || input.body.length > payload.maxSizeBytes) {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'FILE_SIZE_INVALID',
        maxSizeBytes: payload.maxSizeBytes,
        sizeBytes: input.body.length,
      });
    }

    const targetPath = this.resolveSafePath(payload.storageKey);
    await mkdir(dirname(targetPath), { recursive: true });
    await writeFile(targetPath, input.body);

    return {
      storageKey: payload.storageKey,
      sizeBytes: input.body.length,
      mimeType: payload.mimeType,
    };
  }

  async exists(storageKey: string): Promise<boolean> {
    try {
      const targetPath = this.resolveSafePath(storageKey);
      await access(targetPath);
      return true;
    } catch {
      return false;
    }
  }

  async readObject(storageKey: string): Promise<ReadUploadedObjectResult> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      const body = await readFile(targetPath);
      const ext = extname(targetPath).toLowerCase();
      const mimeType =
        ext === '.png'
          ? 'image/png'
          : ext === '.webp'
            ? 'image/webp'
            : ext === '.pdf'
              ? 'application/pdf'
              : 'image/jpeg';
      return { body, mimeType };
    } catch {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'EvidenceFile',
        storageKey,
      });
    }
  }

  private signPayload(payload: SignedTokenPayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = createHmac('sha256', this.hmacSecret).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  private verifyToken(token: string): SignedTokenPayload {
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'INVALID_UPLOAD_TOKEN',
      });
    }

    const [encoded, providedSig] = parts;
    if (!encoded || !providedSig) {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'INVALID_UPLOAD_TOKEN',
      });
    }

    const expectedSig = createHmac('sha256', this.hmacSecret).update(encoded).digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'INVALID_UPLOAD_SIGNATURE',
      });
    }

    try {
      const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedTokenPayload;
      if (!parsed.storageKey || !parsed.mimeType || !parsed.exp) {
        throw new Error('Malformed payload');
      }
      return parsed;
    } catch {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'INVALID_UPLOAD_TOKEN',
      });
    }
  }

  private resolveSafePath(storageKey: string): string {
    const normalized = storageKey.replace(/\\/g, '/').replace(/^\/+/, '');
    const resolved = resolve(this.uploadsRoot, normalized);
    if (!resolved.startsWith(`${this.uploadsRoot}${sep}`)) {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'INVALID_STORAGE_KEY',
      });
    }
    return resolved;
  }
}
