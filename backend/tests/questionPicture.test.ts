import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { cropRows, findHeaderEnd, findOptionMarkers, planExamPicture } from '../src/services/pictures/questionPicture';

type Rgb = [number, number, number];
const BLACK: Rgb = [0, 0, 0];
const GREY: Rgb = [85, 85, 85];
const GREEN: Rgb = [40, 167, 69];

function page(width: number, height: number): PNG {
  const png = new PNG({ width, height });
  png.data.fill(255);
  return png;
}

function fill(png: PNG, x0: number, y0: number, x1: number, y1: number, [r, g, b]: Rgb) {
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * png.width + x) * 4;
      png.data[i] = r;
      png.data[i + 1] = g;
      png.data[i + 2] = b;
      png.data[i + 3] = 255;
    }
  }
}

/** Hollow square outline, like a radio button or check box. */
function ring(png: PNG, x: number, y: number, size: number, colour: Rgb) {
  fill(png, x, y, x + size, y + 2, colour);
  fill(png, x, y + size - 2, x + size, y + size, colour);
  fill(png, x, y, x + 2, y + size, colour);
  fill(png, x + size - 2, y, x + size, y + size, colour);
}

/** A synthetic question page: header, question text, a topology, four choices, C highlighted. */
function questionPage(withHeader = true): { png: PNG; choicesTop: number } {
  const png = page(800, 700);
  if (withHeader) fill(png, 8, 6, 120, 40, BLACK); // "16/74 Nat overlaping"
  fill(png, 20, 90, 700, 108, GREY); // question text line 1
  fill(png, 20, 120, 500, 138, GREY); // question text line 2
  fill(png, 60, 170, 400, 260, [30, 120, 200]); // topology drawing
  fill(png, 20, 300, 600, 318, GREY); // "Which ... ? (Select the best answer.)"
  const choicesTop = 380;
  for (let n = 0; n < 4; n += 1) {
    const y = choicesTop + n * 70;
    ring(png, 40, y, 22, GREEN);
    fill(png, 90, y + 2, 400, y + 20, n === 2 ? GREEN : GREY); // the highlighted choice text is green
  }
  // Highlight box around choice C.
  const boxTop = choicesTop + 2 * 70 - 20;
  ring(png, 10, boxTop, 60, GREEN);
  fill(png, 10, boxTop, 780, boxTop + 2, GREEN);
  fill(png, 10, boxTop + 58, 780, boxTop + 60, GREEN);
  fill(png, 778, boxTop, 780, boxTop + 60, GREEN);
  return { png, choicesTop };
}

function countGreen(png: PNG): number {
  let count = 0;
  for (let i = 0; i < png.data.length; i += 4) {
    const r = png.data[i] ?? 0;
    const g = png.data[i + 1] ?? 0;
    const b = png.data[i + 2] ?? 0;
    if (g >= 100 && g - r >= 40 && g - b >= 15) count += 1;
  }
  return count;
}

describe('exam question pictures', () => {
  it('removes the "N/74 title" header, which can name the answer', () => {
    const { png } = questionPage();
    const end = findHeaderEnd(png);
    expect(end).toBe(90);
  });

  it('leaves pages without a header untouched at the top', () => {
    const { png } = questionPage(false);
    expect(findHeaderEnd(png)).toBeNull();
    expect(planExamPicture(png).top).toBe(0);
  });

  it('finds the choice markers in one column, ignoring green answer text', () => {
    const { png, choicesTop } = questionPage();
    const markers = findOptionMarkers(png, 90);
    expect(markers).toHaveLength(4);
    expect(markers[0]?.top).toBe(choicesTop);
  });

  it('keeps the question and topology but cuts every choice, including the highlighted one', () => {
    const { png, choicesTop } = questionPage();
    const plan = planExamPicture(png);
    expect(plan.headerRemoved).toBe(true);
    expect(plan.choicesRemoved).toBe(true);
    expect(plan.top).toBe(90);
    expect(plan.bottom).toBe(318);
    expect(plan.bottom).toBeLessThan(choicesTop);
    const cropped = cropRows(png, plan.top, plan.bottom);
    expect(countGreen(cropped)).toBe(0);
    expect(countGreen(png)).toBeGreaterThan(0);
  });
});
