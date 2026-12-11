/**
 * Validation for document metadata: allowed file types, file sizes and storage URLs.
 * Each function returns a value or throws an Error with a client-facing message.
 */

/** Allowed MIME types and the file extension used for each. */
export const DOCUMENT_MIME_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/dicom': 'dcm',
  'text/plain': 'txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

/** The short `fileType` labels the UI sends, mapped to MIME types. */
export const DOCUMENT_FILE_TYPES: Record<string, string> = {
  PDF: 'application/pdf',
  PNG: 'image/png',
  JPG: 'image/jpeg',
  JPEG: 'image/jpeg',
  WEBP: 'image/webp',
  DICOM: 'application/dicom',
  DCM: 'application/dicom',
  TXT: 'text/plain',
  DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export const MAX_DOCUMENT_SIZE = 15 * 1024 * 1024; // 15 MB
export const DEFAULT_DOCUMENT_SIZE = 1024 * 1024; // used when the client sends no size

/** Resolves and checks the MIME type; mimeType wins over fileType. Defaults to PDF. */
export function resolveDocumentMime(mimeType?: string, fileType?: string): string {
  if (mimeType !== undefined && mimeType !== null && mimeType !== '') {
    const mime = String(mimeType).trim().toLowerCase();
    if (!DOCUMENT_MIME_TYPES[mime]) {
      throw new Error(`mimeType '${mimeType}' is not allowed. Allowed: ${Object.keys(DOCUMENT_MIME_TYPES).join(', ')}`);
    }
    return mime;
  }
  if (fileType !== undefined && fileType !== null && fileType !== '') {
    const mime = DOCUMENT_FILE_TYPES[String(fileType).trim().toUpperCase()];
    if (!mime) {
      throw new Error(`fileType '${fileType}' is not allowed. Allowed: ${Object.keys(DOCUMENT_FILE_TYPES).join(', ')}`);
    }
    return mime;
  }
  return 'application/pdf';
}

const UNIT_BYTES: Record<string, number> = { B: 1, BYTES: 1, KB: 1024, MB: 1024 * 1024, GB: 1024 * 1024 * 1024 };

/**
 * Parses a size given as bytes (number or digit string) or as "1.4 MB" / "850 KB" / "12 B".
 * Anything that does not parse to a finite size between 1 byte and 15 MB is refused, so a
 * malformed value can never become NaN and slip past the limit.
 */
export function parseDocumentSize(input: unknown): number {
  if (input === undefined || input === null || input === '') return DEFAULT_DOCUMENT_SIZE;

  let bytes: number;
  if (typeof input === 'number') {
    bytes = input;
  } else if (typeof input === 'string') {
    const m = input.trim().match(/^(\d+(?:\.\d+)?)\s*(B|BYTES|KB|MB|GB)?$/i);
    if (!m) {
      throw new Error(`fileSize '${input}' is not a valid size; use bytes or a value like "1.4 MB"`);
    }
    bytes = parseFloat(m[1]) * UNIT_BYTES[(m[2] || 'B').toUpperCase()];
  } else {
    throw new Error('fileSize must be a number of bytes or a string like "1.4 MB"');
  }

  if (!Number.isFinite(bytes)) {
    throw new Error('fileSize must be a finite number');
  }
  bytes = Math.round(bytes);
  if (bytes <= 0) {
    throw new Error('Document size must be greater than 0 bytes');
  }
  if (bytes > MAX_DOCUMENT_SIZE) {
    throw new Error(`Document size exceeds maximum permitted limit of 15 MB (${bytes} bytes provided)`);
  }
  return bytes;
}

/** Hosts allowed for absolute https document URLs, from DOCUMENT_STORAGE_HOSTS (comma-separated). */
export function allowedStorageHosts(): string[] {
  return (process.env.DOCUMENT_STORAGE_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

const SAFE_UPLOAD_PATH = /^\/uploads\/documents\/[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * A document URL is either a file under /uploads/documents/ (no traversal, no query) or an
 * https URL on a configured storage host. javascript:, data:, protocol-relative and other
 * external links are refused, since the URL is rendered as a link to other users.
 */
export function validateDocumentUrl(url: string): string {
  const value = url.trim();
  if (value.startsWith('/')) {
    if (!SAFE_UPLOAD_PATH.test(value) || value.includes('..')) {
      throw new Error('fileUrl must be a file under /uploads/documents/ or an https URL on an approved storage host');
    }
    return value;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('fileUrl is not a valid URL');
  }
  const hosts = allowedStorageHosts();
  if (parsed.protocol !== 'https:' || !hosts.includes(parsed.hostname.toLowerCase()) || parsed.username || parsed.password) {
    throw new Error(
      hosts.length
        ? `fileUrl must use https on an approved storage host (${hosts.join(', ')})`
        : 'fileUrl must be a file under /uploads/documents/ (no external storage hosts are configured)',
    );
  }
  return parsed.toString();
}
