import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';

const STORAGE_ROOT = path.resolve(process.cwd(), 'storage');
export const PDF_STORAGE_DIR = path.join(STORAGE_ROOT, 'pdfs');
export const RECEIPT_STORAGE_DIR = path.join(STORAGE_ROOT, 'receipts');
export const COVER_STORAGE_DIR = path.join(STORAGE_ROOT, 'covers');

export function ensureStorageDirs(): void {
  for (const dir of [STORAGE_ROOT, PDF_STORAGE_DIR, RECEIPT_STORAGE_DIR, COVER_STORAGE_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export function resolveSafeStoragePath(baseDir: string, storageKey: string): string {
  const cleanName = path.basename(storageKey);
  if (!cleanName || cleanName !== storageKey || cleanName.includes('..')) {
    throw new Error('Invalid file path');
  }
  const resolved = path.resolve(baseDir, cleanName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Path traversal blocked');
  }
  return resolved;
}

export interface SampleBookPdfSpec {
  title: string;
  author: string;
  publisher: string;
  publicationYear: number;
  category: string;
  language: string;
  pages: number;
  description: string;
}

export async function ensureSamplePdfOnDisk(
  storageKey: string,
  spec: SampleBookPdfSpec
): Promise<string> {
  ensureStorageDirs();
  const fullPath = resolveSafeStoragePath(PDF_STORAGE_DIR, storageKey);
  if (fs.existsSync(fullPath)) {
    return fullPath;
  }

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 64, bottom: 64, left: 64, right: 64 },
      info: {
        Title: spec.title,
        Author: spec.author,
        Subject: spec.category,
        Creator: 'Digital Books Library',
      },
    });

    const stream = fs.createWriteStream(fullPath);
    doc.pipe(stream);

    doc
      .fontSize(10)
      .fillColor('#0F5132')
      .text('DIGITAL BOOKS LIBRARY · SAMPLE EDITION', { align: 'left' });
    doc.moveDown(1.5);

    doc
      .fontSize(26)
      .fillColor('#1C1917')
      .text(spec.title, { align: 'left' });
    doc.moveDown(0.5);

    doc
      .fontSize(14)
      .fillColor('#57534E')
      .text(`By ${spec.author}`, { align: 'left' });
    doc.moveDown(1.5);

    doc
      .moveTo(64, doc.y)
      .lineTo(531, doc.y)
      .strokeColor('#E5E2DC')
      .lineWidth(1)
      .stroke();
    doc.moveDown(1.2);

    doc.fontSize(11).fillColor('#44403C');
    doc.text(`Publisher: ${spec.publisher}`);
    doc.text(`Publication Year: ${spec.publicationYear}`);
    doc.text(`Category: ${spec.category}`);
    doc.text(`Language: ${spec.language}`);
    doc.text(`Catalogued Length: ${spec.pages} pages`);
    doc.moveDown(1.5);

    doc.fontSize(13).fillColor('#1C1917').text('Synopsis');
    doc.moveDown(0.5);
    doc.fontSize(11).fillColor('#292524').text(spec.description, {
      lineGap: 5,
      align: 'left',
    });

    doc.addPage();
    doc.fontSize(15).fillColor('#1C1917').text('Chapter 1 — Foundations & Context');
    doc.moveDown(0.8);
    doc.fontSize(11).fillColor('#292524').text(
      `This protected PDF edition of "${spec.title}" is delivered exclusively through an active Digital Books Library membership. ` +
        `Every chapter in this volume explores the core frameworks, historical context, and practical methodologies documented by ${spec.author}.\n\n` +
        `Readers gain structured insights across ${spec.category}, supported by curated references and clear editorial organization. ` +
        `Please respect copyright and distribution terms: this sample edition is provided for demonstration and licensed member reading only.`,
      { lineGap: 6 }
    );

    doc.moveDown(2);
    doc
      .fontSize(9)
      .fillColor('#78716C')
      .text(
        'Licensed exclusively to active Digital Books Library subscribers (PKR 500/month). Unauthorized redistribution is prohibited.',
        { align: 'center' }
      );

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });

  return fullPath;
}
