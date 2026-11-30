import fs from 'fs';
import path from 'path';
import { PNG } from 'pngjs';
import { resolveAssetPath } from '../../config/dataPaths';

/**
 * Question pictures from the converted exams are the original question pages, and two
 * parts of them can give the answer away:
 *  - the bold black "N/74 <title>" header: the title is often the topic of the correct
 *    answer (for example "Nat overlaping" above a question whose answer is "NAT overlapping");
 *  - the answer choices: many pages show the correct choice in a green box with bold text.
 * Exams therefore show the page without its header and without its choices (the choices are
 * rendered as answer buttons instead). What remains is the question text, topology, command
 * output and tables, exactly as in the source.
 */

const INK_LUMINANCE = 200; // anything darker than light grey separators counts as content
const BLACK_LUMINANCE = 25; // the header is pure black; question text is grey
const SEARCH_ROWS = 160; // the header always sits near the top of the page
const MIN_HEADER_HEIGHT = 20;
const MAX_HEADER_HEIGHT = 60;
const MIN_BLACK_PIXELS = 40;
const MAX_HEADER_LEFT = 30; // the header starts at the left page edge
const BLOCK_GAP = 4; // blank rows that separate two blocks of content

interface Pixel {
  r: number;
  g: number;
  b: number;
  a: number;
}

function pixel(png: PNG, x: number, y: number): Pixel {
  const i = (y * png.width + x) * 4;
  return { r: png.data.readUInt8(i), g: png.data.readUInt8(i + 1), b: png.data.readUInt8(i + 2), a: png.data.readUInt8(i + 3) };
}

function luminance({ r, g, b }: Pixel): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

interface RowStats {
  ink: number;
  black: number;
  firstInkX: number;
}

function rowStats(png: PNG, y: number): RowStats {
  let ink = 0;
  let black = 0;
  let firstInkX = -1;
  for (let x = 0; x < png.width; x += 1) {
    const p = pixel(png, x, y);
    if (p.a < 128) continue;
    const value = luminance(p);
    if (value < INK_LUMINANCE) {
      ink += 1;
      if (firstInkX < 0) firstInkX = x;
      if (value < BLACK_LUMINANCE) black += 1;
    }
  }
  return { ink, black, firstInkX };
}

/**
 * Returns the first content row below the "N/74 title" header, or null when the picture has
 * no such header (a few pages start directly with the question).
 */
export function findHeaderEnd(png: PNG): number | null {
  const limit = Math.min(png.height, SEARCH_ROWS + MAX_HEADER_HEIGHT);
  const stats: RowStats[] = [];
  for (let y = 0; y < limit; y += 1) stats.push(rowStats(png, y));
  const inkAt = (y: number) => stats[y]?.ink ?? 0;

  let y = 0;
  while (y < Math.min(limit, SEARCH_ROWS)) {
    while (y < limit && inkAt(y) === 0) y += 1;
    if (y >= Math.min(limit, SEARCH_ROWS)) return null;
    const start = y;
    let blank = 0;
    let black = 0;
    let left = Number.POSITIVE_INFINITY;
    while (y < limit) {
      const row = stats[y];
      if (!row || row.ink === 0) {
        blank += 1;
        if (blank >= BLOCK_GAP) break;
      } else {
        blank = 0;
        black += row.black;
        left = Math.min(left, row.firstInkX);
      }
      y += 1;
    }
    const end = y - blank + 1;
    const height = end - start;
    if (height >= MIN_HEADER_HEIGHT && height <= MAX_HEADER_HEIGHT && black >= MIN_BLACK_PIXELS && left <= MAX_HEADER_LEFT) {
      let below = end;
      while (below < png.height && rowStats(png, below).ink === 0) below += 1;
      return below < png.height ? below : null;
    }
  }
  return null;
}

/** A copy of rows [top, bottom) with a white margin above and below. */
export function cropRows(png: PNG, top: number, bottom: number, margin = 12): PNG {
  const rowsKept = Math.max(0, bottom - top);
  const cropped = new PNG({ width: png.width, height: rowsKept + margin * 2 });
  cropped.data.fill(255);
  png.data.copy(cropped.data, margin * png.width * 4, top * png.width * 4, bottom * png.width * 4);
  return cropped;
}

export interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const MARKER_ZONE = 260; // radio buttons and check boxes sit at the left of each choice
const MARKER_MIN = 14;
const MARKER_MAX = 40;
const NEIGHBOURS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function isGreen(png: PNG, x: number, y: number): boolean {
  const { r, g, b, a } = pixel(png, x, y);
  // Loose enough for the anti-aliased edge of a thin ring; grey text has r ≈ g ≈ b.
  return a > 128 && g >= 100 && g - r >= 12 && g - b >= 8;
}

/**
 * Finds the green radio buttons / check boxes in front of the answer choices: roughly
 * square green outlines stacked in one column at the far left of the page.
 */
export function findOptionMarkers(png: PNG, fromRow = 0): Box[] {
  const zone = Math.min(png.width, MARKER_ZONE);
  const seen = new Uint8Array(zone * png.height);
  const boxes: Box[] = [];
  for (let y = fromRow; y < png.height; y += 1) {
    for (let x = 0; x < zone; x += 1) {
      const index = y * zone + x;
      if (seen[index] || !isGreen(png, x, y)) continue;
      const box: Box = { top: y, bottom: y, left: x, right: x };
      const stack = [index];
      seen[index] = 1;
      while (stack.length > 0) {
        const current = stack.pop() as number;
        const cx = current % zone;
        const cy = (current - cx) / zone;
        box.top = Math.min(box.top, cy);
        box.bottom = Math.max(box.bottom, cy);
        box.left = Math.min(box.left, cx);
        box.right = Math.max(box.right, cx);
        for (const [dx, dy] of NEIGHBOURS) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < fromRow || nx >= zone || ny >= png.height) continue;
          const next = ny * zone + nx;
          if (seen[next] || !isGreen(png, nx, ny)) continue;
          seen[next] = 1;
          stack.push(next);
        }
      }
      const width = box.right - box.left + 1;
      const height = box.bottom - box.top + 1;
      if (width >= MARKER_MIN && width <= MARKER_MAX && height >= MARKER_MIN && height <= MARKER_MAX && Math.abs(width - height) <= 5) {
        boxes.push(box);
      }
    }
  }
  // Choices share one column at the far left. Green bold letters of a highlighted choice
  // can also line up, but they sit to the right of the markers.
  const columns = new Map<number, Box[]>();
  for (const box of boxes) {
    const center = (box.left + box.right) / 2;
    const key = [...columns.keys()].find((existing) => Math.abs(existing - center) <= 8) ?? center;
    columns.set(key, [...(columns.get(key) ?? []), box]);
  }
  const leftmost = [...columns.entries()].filter(([, column]) => column.length >= 2).sort((a, b) => a[0] - b[0])[0];
  const sorted = (leftmost?.[1] ?? []).sort((a, b) => a.top - b.top);
  return sorted.filter((box, index) => index === 0 || box.top - (sorted[index - 1]?.top ?? 0) >= 30);
}

function isNearWhiteRow(png: PNG, y: number): boolean {
  for (let x = 0; x < png.width; x += 1) {
    const { r, g, b, a } = pixel(png, x, y);
    if (a > 128 && (r < 235 || g < 235 || b < 235)) return false;
  }
  return true;
}

const CHOICES_GAP = 28; // blank rows between the question and its first choice (line gaps are smaller)

/**
 * Row where the answer choices begin. The marker of a multi-line choice is centred on its
 * text, and a highlight box can surround the first choice (its side borders make every row
 * inside non-white), so the cut goes to the first wide blank gap above the first marker.
 */
export function findChoicesStart(png: PNG, markers: Box[], top = 0): number | null {
  const first = markers[0];
  if (!first) return null;
  let run = 0;
  for (let y = first.top - 1; y >= top; y -= 1) {
    if (!isNearWhiteRow(png, y)) {
      run = 0;
      continue;
    }
    run += 1;
    if (run >= CHOICES_GAP) return y + run;
  }
  return first.top;
}

function lastContentRow(png: PNG, bottom: number, top: number): number {
  let y = bottom;
  while (y > top && isNearWhiteRow(png, y - 1)) y -= 1;
  return y;
}

export interface ExamPicturePlan {
  top: number;
  bottom: number;
  headerRemoved: boolean;
  choicesRemoved: boolean;
  markers: number;
}

/** Decides which rows of a question page an exam may show (see the module comment). */
export function planExamPicture(png: PNG): ExamPicturePlan {
  const headerEnd = findHeaderEnd(png);
  const top = headerEnd ?? 0;
  const markers = findOptionMarkers(png, top);
  const choicesStart = findChoicesStart(png, markers, top);
  const bottom = lastContentRow(png, choicesStart ?? png.height, top);
  return { top, bottom, headerRemoved: headerEnd !== null, choicesRemoved: choicesStart !== null, markers: markers.length };
}

/** Bump when the cropping rules change so cached pictures are rebuilt. */
const PICTURE_VERSION = 2;

/** Path of the exam-ready version of a stored question picture. */
export function cleanPicturePath(questionImagePath: string): string {
  const extension = path.extname(questionImagePath);
  return `${questionImagePath.slice(0, questionImagePath.length - extension.length)}.exam-v${PICTURE_VERSION}.png`;
}

/**
 * Builds (once) and returns the absolute path of the exam-ready picture: the original
 * question page without its header and without its answer choices. Returns null when no
 * safe picture can be made (unreadable file or not a PNG), so callers fall back to text.
 */
export function ensureCleanPicture(questionImagePath: string | null | undefined): string | null {
  const original = resolveAssetPath(questionImagePath);
  if (!original || !questionImagePath || !fs.existsSync(original)) return null;
  if (path.extname(original).toLowerCase() !== '.png') return null;

  const target = resolveAssetPath(cleanPicturePath(questionImagePath));
  if (!target) return null;
  if (fs.existsSync(target)) return target;

  let png: PNG;
  try {
    png = PNG.sync.read(fs.readFileSync(original));
  } catch {
    return null;
  }
  const plan = planExamPicture(png);
  const output = PNG.sync.write(cropRows(png, plan.top, plan.bottom));
  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temporary, output);
  fs.renameSync(temporary, target);
  return target;
}
