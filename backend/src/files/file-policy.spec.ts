import { BadRequestException } from '@nestjs/common';
import { assertImportFile, assertUpload } from './file-policy';

function dataUrl(mime: string, bytes: Buffer) {
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

const png = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00,
]);
const pdf = Buffer.from('%PDF-1.4\n%test\n');
const exe = Buffer.from([0x4d, 0x5a, 0x90, 0x00]);

beforeAll(() => {
  process.env.NODE_ENV = 'test';
  delete process.env.CLAMAV_HOST;
});

describe('upload checks', () => {
  it('accepts a PNG whose bytes match the declared type', async () => {
    await expect(
      assertUpload({
        kind: 'photo',
        fileName: 'logo.png',
        dataUrl: dataUrl('image/png', png),
        maxSizeMB: 1,
      }),
    ).resolves.toBeUndefined();
  });

  it('rejects an executable renamed to a photo', async () => {
    await expect(
      assertUpload({
        kind: 'photo',
        fileName: 'logo.png',
        dataUrl: dataUrl('image/png', exe),
        maxSizeMB: 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a double extension even when the bytes are a PDF', async () => {
    await expect(
      assertUpload({
        kind: 'document',
        fileName: 'policy.pdf.exe',
        dataUrl: dataUrl('application/pdf', pdf),
        maxSizeMB: 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a PDF declaration whose bytes are HTML', async () => {
    await expect(
      assertUpload({
        kind: 'document',
        fileName: 'note.pdf',
        dataUrl: dataUrl(
          'application/pdf',
          Buffer.from('<html><script>1</script>'),
        ),
        maxSizeMB: 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a spreadsheet that is not a real xlsx file', async () => {
    await expect(
      assertImportFile({
        fileName: 'staff.xlsx',
        bytes: Buffer.from('name,email\n'),
        maxSizeMB: 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts a plain CSV import', async () => {
    await expect(
      assertImportFile({
        fileName: 'staff.csv',
        bytes: Buffer.from('name,email\nAda,ada@scot.lk\n'),
        maxSizeMB: 1,
      }),
    ).resolves.toBeUndefined();
  });
});
