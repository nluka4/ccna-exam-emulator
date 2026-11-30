import fs from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import yauzl from 'yauzl';

export interface ZipLimits {
  maxEntries: number;
  maxFileBytes: number;
  maxTotalBytes: number;
  allowedExtensions: string[];
}

export const DEFAULT_ZIP_LIMITS: ZipLimits = {
  maxEntries: 10_000,
  maxFileBytes: 64 * 1024 * 1024,
  maxTotalBytes: 4 * 1024 * 1024 * 1024,
  allowedExtensions: ['.csv', '.png', '.jpg', '.jpeg', '.gif', '.webp'],
};

export interface ExtractionResult {
  /** Extracted files as normalized forward-slash paths relative to the destination. */
  files: string[];
  skipped: Array<{ path: string; reason: string }>;
  totalBytes: number;
}

export class UnsafeArchiveError extends Error {}

/** Returns a safe relative path for a ZIP entry name, or null if it must be rejected. */
export function sanitizeEntryName(name: string): string | null {
  if (!name || name.includes('\0') || name.includes('\\')) return null;
  if (name.startsWith('/') || /^[a-zA-Z]:/.test(name)) return null;
  const segments = name.split('/');
  if (segments.some((segment) => segment === '..')) return null;
  const cleaned = segments.filter((segment) => segment !== '' && segment !== '.');
  if (cleaned.length === 0) return null;
  return cleaned.join('/');
}

function isSymlink(entry: yauzl.Entry): boolean {
  const unixMode = (entry.externalFileAttributes >>> 16) & 0o170000;
  return unixMode === 0o120000;
}

function openZip(zipPath: string): Promise<yauzl.ZipFile> {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true, autoClose: true, validateEntrySizes: true, decodeStrings: true }, (error, zipFile) => {
      if (error || !zipFile) reject(new UnsafeArchiveError(`The archive could not be read: ${error?.message ?? 'unknown error'}`));
      else resolve(zipFile);
    });
  });
}

function openEntryStream(zipFile: yauzl.ZipFile, entry: yauzl.Entry): Promise<NodeJS.ReadableStream> {
  return new Promise((resolve, reject) => {
    zipFile.openReadStream(entry, (error, stream) => {
      if (error || !stream) reject(error ?? new Error('Entry stream unavailable'));
      else resolve(stream);
    });
  });
}

/**
 * Streams a ZIP archive to disk. Rejects the whole archive on path traversal, absolute
 * paths, symlinks, or size/entry-count limits; skips unsupported file types and OS junk.
 */
export async function extractZipSafely(zipPath: string, destination: string, limits: ZipLimits = DEFAULT_ZIP_LIMITS): Promise<ExtractionResult> {
  const zipFile = await openZip(zipPath);
  const root = path.resolve(destination);
  fs.mkdirSync(root, { recursive: true });
  const result: ExtractionResult = { files: [], skipped: [], totalBytes: 0 };
  const seen = new Set<string>();
  let entryCount = 0;

  return new Promise<ExtractionResult>((resolve, reject) => {
    let settled = false;
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      zipFile.close();
      reject(error instanceof UnsafeArchiveError ? error : new UnsafeArchiveError(error instanceof Error ? error.message : String(error)));
    };

    zipFile.on('error', fail);
    zipFile.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(result);
    });
    zipFile.on('entry', (entry: yauzl.Entry) => {
      void (async () => {
        entryCount += 1;
        if (entryCount > limits.maxEntries) throw new UnsafeArchiveError(`The archive has more than ${limits.maxEntries} entries`);
        const safeName = sanitizeEntryName(entry.fileName);
        if (!safeName) throw new UnsafeArchiveError(`Unsafe path in archive: "${entry.fileName}"`);
        if (isSymlink(entry)) throw new UnsafeArchiveError(`Symbolic links are not allowed in the archive: "${entry.fileName}"`);

        if (entry.fileName.endsWith('/')) return;
        if (safeName.split('/').some((segment) => segment === '__MACOSX' || segment.startsWith('._')) || /(^|\/)(Thumbs\.db|\.DS_Store)$/i.test(safeName)) {
          result.skipped.push({ path: safeName, reason: 'operating-system metadata' });
          return;
        }
        const extension = path.extname(safeName).toLowerCase();
        if (!limits.allowedExtensions.includes(extension)) {
          result.skipped.push({ path: safeName, reason: `unsupported file type ${extension || '(none)'}` });
          return;
        }
        if (entry.uncompressedSize > limits.maxFileBytes) throw new UnsafeArchiveError(`"${safeName}" exceeds the per-file size limit`);
        result.totalBytes += entry.uncompressedSize;
        if (result.totalBytes > limits.maxTotalBytes) throw new UnsafeArchiveError('The archive exceeds the total extracted size limit');
        const key = safeName.toLowerCase();
        if (seen.has(key)) throw new UnsafeArchiveError(`Duplicate path in archive: "${safeName}"`);
        seen.add(key);

        const target = path.resolve(root, ...safeName.split('/'));
        const relative = path.relative(root, target);
        if (relative.startsWith('..') || path.isAbsolute(relative)) throw new UnsafeArchiveError(`Unsafe path in archive: "${entry.fileName}"`);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        const stream = await openEntryStream(zipFile, entry);
        await pipeline(stream, fs.createWriteStream(target, { flags: 'wx' }));
        result.files.push(safeName);
      })().then(() => {
        if (!settled) zipFile.readEntry();
      }, fail);
    });
    zipFile.readEntry();
  });
}
