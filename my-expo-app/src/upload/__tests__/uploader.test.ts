import { normalizeMime, planParts, sniffMimeFromBytes, validateFile } from '@/upload/uploader';

const MB = 1024 * 1024;

describe('uploader planning', () => {
  it('splits a file into 8 MB parts with a short last part', () => {
    const parts = planParts(20 * MB, 8 * MB);
    expect(parts).toEqual([
      { partNumber: 1, start: 0, end: 8 * MB },
      { partNumber: 2, start: 8 * MB, end: 16 * MB },
      { partNumber: 3, start: 16 * MB, end: 20 * MB },
    ]);
  });

  it('mirrors the API media policy', () => {
    const limit = { mimeTypes: ['video/mp4'], maxBytes: 100 * MB, maxDurationSeconds: 90 };
    expect(validateFile({ mimeType: 'video/mp4', size: 10 * MB }, limit)).toBeNull();
    expect(validateFile({ mimeType: 'image/gif', size: 10 }, limit)).toMatch(/not allowed/);
    expect(validateFile({ mimeType: 'video/mp4', size: 200 * MB }, limit)).toMatch(/too large/);
    expect(validateFile({ mimeType: 'video/mp4', size: 10, durationMs: 120_000 }, limit)).toMatch(
      /too long/
    );
    expect(validateFile({ mimeType: 'video/mp4', size: 0 }, limit)).toMatch(/empty/);
  });

  it('normalizes mobile MIME aliases and sniffs image magic bytes', () => {
    expect(normalizeMime('image/jpg')).toBe('image/jpeg');
    expect(normalizeMime('IMAGE/JPEG; charset=utf-8')).toBe('image/jpeg');
    expect(sniffMimeFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(
      sniffMimeFromBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ).toBe('image/png');
    expect(
      sniffMimeFromBytes(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])
      )
    ).toBe('image/webp');
    expect(sniffMimeFromBytes(new Uint8Array([0x00, 0x01, 0x02]))).toBeNull();
  });
});
