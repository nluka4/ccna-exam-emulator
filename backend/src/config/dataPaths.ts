import fs from 'fs';
import path from 'path';
import { env } from './env';

/**
 * Local application data layout (outside Git):
 *   <APP_DATA_DIR>/assets/<exam-slug>/<file>.png   imported question/answer images
 *   <APP_DATA_DIR>/assets/exhibits/<file>          approved spoiler-free exhibits
 *   <APP_DATA_DIR>/imports/<batchId>/...           archived source CSVs of each import
 *   <APP_DATA_DIR>/staging/<token>/...             extracted archives awaiting confirmation
 *   <APP_DATA_DIR>/uploads/                        temporary upload files
 */
export const dataPaths = {
  root: () => path.resolve(env.APP_DATA_DIR),
  assets: () => path.join(dataPaths.root(), 'assets'),
  imports: () => path.join(dataPaths.root(), 'imports'),
  staging: () => path.join(dataPaths.root(), 'staging'),
  uploads: () => path.join(dataPaths.root(), 'uploads'),
};

export function ensureDataDirs() {
  for (const dir of [dataPaths.assets(), dataPaths.imports(), dataPaths.staging(), dataPaths.uploads()]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * Resolves a stored asset path (always relative, forward slashes) to an absolute path
 * inside the assets directory. Returns null for anything that would escape it.
 */
export function resolveAssetPath(relativePath: string | null | undefined): string | null {
  if (!relativePath) return null;
  if (relativePath.includes('\0') || path.isAbsolute(relativePath) || /^[a-zA-Z]:/.test(relativePath)) return null;
  const base = dataPaths.assets();
  const resolved = path.resolve(base, relativePath);
  const relative = path.relative(base, resolved);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return resolved;
}
