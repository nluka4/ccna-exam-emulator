import fs from 'fs';
import path from 'path';
import { Response } from 'express';
import { NotFoundError } from '../types/api';

const CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

/**
 * Streams a stored image. Access is decided per request (an attempt may complete or a
 * question may enter an exam), so responses are never cached.
 */
export function sendImageFile(res: Response, absolutePath: string) {
  const contentType = CONTENT_TYPES[path.extname(absolutePath).toLowerCase()];
  if (!contentType || !fs.existsSync(absolutePath)) throw new NotFoundError('The image file is missing from the application data directory');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  fs.createReadStream(absolutePath).pipe(res);
}

/** Detects a supported image format from its first bytes; returns the file extension. */
export function sniffImageExtension(buffer: Buffer): string | null {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
  if (buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'))) return '.gif';
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return '.webp';
  return null;
}
