import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';

export const MAX_CV_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ValidatedCvFile {
  detectedMime: 'application/pdf' | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  extension: 'pdf' | 'docx';
  storageKey: string;
}

/**
 * Validates uploaded CV files using real Magic Bytes (never trusts client filename/MIME alone)
 * and builds an isolated UUID storage key preventing path traversal attacks.
 */
export function validateCvBuffer(
  buffer: Buffer | undefined,
  userId: string,
): ValidatedCvFile {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestException({
      code: 'CV_FILE_REQUIRED',
      message: 'Vui lòng chọn tệp CV (PDF hoặc DOCX).',
    });
  }

  if (buffer.length > MAX_CV_SIZE_BYTES) {
    throw new BadRequestException({
      code: 'CV_FILE_TOO_LARGE',
      message: 'Kích thước tệp CV vượt quá giới hạn 5MB.',
    });
  }

  // PDF magic bytes: "%PDF-" (25 50 44 46 2D)
  const isPdf =
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d;

  // DOCX (ZIP archive) magic bytes: "PK\x03\x04" (50 4B 03 04)
  const isDocx =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;

  if (!isPdf && !isDocx) {
    throw new BadRequestException({
      code: 'CV_INVALID_FILE_TYPE',
      message: 'Chỉ hỗ trợ tệp PDF hoặc DOCX hợp lệ (đã kiểm tra magic bytes).',
    });
  }

  const extension = isPdf ? 'pdf' : 'docx';
  const detectedMime = isPdf
    ? 'application/pdf'
    : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  return {
    detectedMime,
    extension,
    storageKey: `cvs/${userId}/${randomUUID()}.${extension}`,
  };
}
