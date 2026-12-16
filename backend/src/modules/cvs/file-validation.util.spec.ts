import { BadRequestException } from '@nestjs/common';
import { MAX_CV_SIZE_BYTES, validateCvBuffer } from './file-validation.util';

describe('validateCvBuffer (Magic Bytes Security)', () => {
  it('accepts valid PDF magic bytes (%PDF-) and builds UUID key', () => {
    const pdfBuf = Buffer.from('%PDF-1.4\nSample Resume');
    const res = validateCvBuffer(pdfBuf, 'user-1');
    expect(res.detectedMime).toBe('application/pdf');
    expect(res.extension).toBe('pdf');
    expect(res.storageKey).toMatch(/^cvs\/user-1\/.+\.pdf$/);
  });

  it('accepts valid DOCX ZIP magic bytes (PK\\x03\\x04)', () => {
    const docxBuf = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const res = validateCvBuffer(docxBuf, 'user-2');
    expect(res.extension).toBe('docx');
    expect(res.detectedMime).toContain('wordprocessingml');
  });

  it('rejects spoofed files whose content does not match PDF or DOCX magic bytes', () => {
    const fakePdf = Buffer.from('<script>alert(1)</script>');
    expect(() => validateCvBuffer(fakePdf, 'user-1')).toThrow(BadRequestException);
    expect(() => validateCvBuffer(undefined, 'user-1')).toThrow(BadRequestException);
    expect(() => validateCvBuffer(Buffer.alloc(MAX_CV_SIZE_BYTES + 1, 0x25), 'user-1')).toThrow(
      BadRequestException,
    );
  });
});
