import { Controller, HttpCode, HttpStatus, Param, Put, Req } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../../common/decorators/public.decorator';
import { AppException } from '../../../common/exceptions/app.exception';
import { CheckinsService } from '../application/use-cases/checkins.service';
import { MAX_EVIDENCE_SIZE_BYTES } from '../domain/checkin-rules';

@ApiTags('Uploads')
@Controller('uploads')
export class UploadsController {
  constructor(private readonly checkinsService: CheckinsService) {}

  @Put('local/:token')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiConsumes('application/octet-stream', 'image/png', 'image/jpeg', 'image/webp', 'application/pdf')
  @ApiBody({
    schema: {
      type: 'string',
      format: 'binary',
    },
  })
  @ApiOperation({ summary: 'Upload raw binary evidence to local signed storage (max 5MB)' })
  async uploadLocal(@Param('token') token: string, @Req() req: Request) {
    const contentType = req.headers['content-type'] ?? '';
    const body = await this.readRawBody(req, MAX_EVIDENCE_SIZE_BYTES);
    return this.checkinsService.uploadLocal(token, contentType, body);
  }

  private readRawBody(req: Request, maxBytes: number): Promise<Buffer> {
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > maxBytes) {
        throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
          reason: 'FILE_TOO_LARGE',
          maxSizeBytes: maxBytes,
        });
      }
      return Promise.resolve(req.body);
    }

    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      let aborted = false;

      req.on('data', (chunk: Buffer) => {
        if (aborted) {
          return;
        }
        totalBytes += chunk.length;
        if (totalBytes > maxBytes) {
          aborted = true;
          reject(
            new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
              reason: 'FILE_TOO_LARGE',
              maxSizeBytes: maxBytes,
            }),
          );
          return;
        }
        chunks.push(chunk);
      });

      req.on('end', () => {
        if (!aborted) {
          resolve(Buffer.concat(chunks));
        }
      });

      req.on('error', (err) => {
        if (!aborted) {
          reject(err);
        }
      });
    });
  }
}
