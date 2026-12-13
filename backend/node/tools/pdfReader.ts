import crypto from 'node:crypto';
import { extractText, getDocumentProxy } from 'unpdf';

export interface StoredDocument {
  id: string;
  filename: string;
  sizeBytes: number;
  pageCount: number;
  wordCount: number;
  charCount: number;
  text: string;
  preview: string;
  uploadedAt: string;
}

class DocumentStore {
  private docs = new Map<string, StoredDocument>();
  private latestDocId: string | null = null;

  save(doc: StoredDocument): StoredDocument {
    this.docs.set(doc.id, doc);
    this.latestDocId = doc.id;
    return doc;
  }

  get(docId?: string): StoredDocument | null {
    if (docId && this.docs.has(docId)) {
      return this.docs.get(docId) ?? null;
    }
    if (this.latestDocId && this.docs.has(this.latestDocId)) {
      return this.docs.get(this.latestDocId) ?? null;
    }
    return null;
  }

  list(): Array<Omit<StoredDocument, 'text'>> {
    return Array.from(this.docs.values())
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
      .map(({ text: _text, ...meta }) => meta);
  }

  delete(docId: string): boolean {
    const deleted = this.docs.delete(docId);
    if (this.latestDocId === docId) {
      const remaining = this.list();
      this.latestDocId = remaining.length > 0 ? remaining[0].id : null;
    }
    return deleted;
  }
}

export const documentStore = new DocumentStore();

export async function extractAndStorePdf(
  buffer: Buffer,
  filename: string,
): Promise<StoredDocument> {
  if (!buffer || buffer.length === 0) {
    throw new Error('The uploaded file is empty.');
  }

  // Validate PDF magic signature (%PDF-)
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    throw new Error('Invalid PDF file. Please upload a valid .pdf document.');
  }

  let totalPages = 0;
  let extractedText = '';

  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const result = await extractText(pdf, { mergePages: true });
    totalPages = result.totalPages ?? 0;
    extractedText = (Array.isArray(result.text) ? result.text.join('\n\n') : result.text) ?? '';
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to parse PDF file.';
    throw new Error(`Failed to extract text from PDF: ${msg}`);
  }

  const normalizedText = extractedText
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalizedText || normalizedText.length < 10) {
    throw new Error(
      'No readable text was found in this PDF. Scanned image-only PDFs without embedded text cannot be processed directly.',
    );
  }

  const words = normalizedText.split(/\s+/).filter(Boolean);
  const preview =
    normalizedText.length > 520
      ? `${normalizedText.slice(0, 520).trimEnd()}...`
      : normalizedText;

  const doc: StoredDocument = {
    id: crypto.randomUUID(),
    filename,
    sizeBytes: buffer.length,
    pageCount: Math.max(1, totalPages),
    wordCount: words.length,
    charCount: normalizedText.length,
    text: normalizedText,
    preview,
    uploadedAt: new Date().toISOString(),
  };

  return documentStore.save(doc);
}
