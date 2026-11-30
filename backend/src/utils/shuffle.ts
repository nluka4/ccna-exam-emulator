/** Fisher–Yates shuffle; `random` can be injected for deterministic tests. */
export function shuffle<T>(values: readonly T[], random: () => number = Math.random): T[] {
  const copy = [...values];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = copy[index];
    const target = copy[swapIndex];
    if (current === undefined || target === undefined) continue;
    copy[index] = target;
    copy[swapIndex] = current;
  }
  return copy;
}

export function optionLabel(index: number): string {
  let n = index;
  let label = '';
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}
