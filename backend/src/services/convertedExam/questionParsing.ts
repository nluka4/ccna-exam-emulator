/**
 * Pure parsers for the converted exam CSV format:
 *   options:        "A. text || B. text"  or  "ITEMS: a | b || TARGETS: x | y"
 *   correct_answer: "C", "A, D", "UNKNOWN", or "target -> item || target -> item"
 * Nothing here guesses: if data cannot be interpreted exactly, an issue is reported
 * and the question is kept for manual review instead of being scored.
 */

export interface ChoiceOption {
  label: string;
  text: string;
}

export interface ChoiceParseResult {
  options: ChoiceOption[];
  issues: string[];
}

export interface AnswerParseResult {
  known: boolean;
  labels: string[];
  issues: string[];
}

export type DragDropMode = 'TARGET' | 'CATEGORY';

export interface DragDropSpec {
  /**
   * TARGET: every target receives at most one item (items may be reused).
   * CATEGORY: every item is placed into at most one target (targets hold groups).
   */
  mode: DragDropMode;
  items: Array<{ id: string; text: string }>;
  targets: Array<{ id: string; text: string }>;
  key: DragDropPair[];
  answerKnown: boolean;
  validated: boolean;
  issues: string[];
}

export interface DragDropPair {
  targetId: string;
  itemId: string;
}

/** Converts the literal two-character sequence "\n" into a real line break. */
/**
 * Repairs the two digit misreadings the PDF text layer makes over and over: the digit 0
 * read as "@" ("Area @", "line vty @ 15", "Wait 4@", "Fa@/1") and as "e" in interface
 * names ("Fae/4", "Gie/1"). An "@" between two letters (an e-mail address or a password
 * such as "eX$1mM@x") is left alone. Only characters are swapped; words never change.
 */
export function repairOcrDigits(value: string): string {
  return value
    .replace(/@/g, (match, offset: number, whole: string) => (/[A-Za-z]/.test(whole[offset - 1] ?? '') && /[A-Za-z]/.test(whole[offset + 1] ?? '') ? match : '0'))
    .replace(/\b(Fa|Gi|Te|Se|Eth|Serial|Ethernet|FastEthernet|GigabitEthernet)e(?=\/\d)/g, '$10');
}

/**
 * Repairs words the text layer misreads in ways that have only one possible meaning in a
 * networking text: l, I and 1 swapped ("Ildp", "vian", "APls", "Fal/1", "Switchl#"), IOS read
 * as "|OS" or "10S", device names in the wrong case ("RouterC" as "Routerc") and a space lost
 * after "a", "It" or "Type". Readings that lose information ("Typed" can be Type 0, 5, 8 or 9)
 * cannot be repaired here and need the page picture.
 */
export function repairOcrWords(value: string): string {
  return value
    .replace(/\b[I1]{1,2}ldp\b/g, 'lldp')
    .replace(/\bvian(?=\b|s\b)/g, 'vlan')
    .replace(/\bIname\b/g, 'lname')
    .replace(/\bAPl(s?)\b/g, 'API$1')
    .replace(/\|OS\b|\bI0S\b/g, 'IOS')
    .replace(/(\bCisco )1[0O]S\b/g, '$1IOS')
    .replace(/\|Pv(?=[46]\b)/g, 'IPv')
    .replace(/\bOS!(?= [Ll]ayer| model)/g, 'OSI')
    .replace(/\b(Router|Switch)[li!](?![A-Za-z])/g, '$11')
    .replace(/\b(Router|Switch|Host)([a-e])\b/g, (_match, device: string, letter: string) => device + letter.toUpperCase())
    .replace(/\b(Fa|Gi|Te|Se)l(?=\/\d)/g, '$11')
    .replace(/\b([Ii])tis\b/g, '$1t is')
    .replace(/\b([Oo]n|[Ii]n)a\b/g, '$1 a')
    .replace(/\ba(directly|recursive|fully|floating|manually)\b/g, 'a $1')
    .replace(/\b([Aa])(T[13])\b/g, '$1 $2')
    .replace(/\bType([0-9])\b/g, 'Type $1');
}

/** Every repair that is safe to apply without looking at the page. */
export function repairOcrText(value: string): string {
  return repairOcrWords(repairOcrDigits(value));
}

export function decodeLiteralLineBreaks(value: string): string {
  return value.replace(/\r\n/g, '\n').replace(/\\r\\n|\\n/g, '\n');
}

export function normalizeForMatch(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[‘’‛′�]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseChoiceOptions(raw: string): ChoiceParseResult {
  const issues: string[] = [];
  const text = raw.trim();
  if (!text) return { options: [], issues: ['no answer options were provided'] };

  const parts = text.split(/\s*\|\|\s*/).map((part) => part.trim()).filter(Boolean);
  const options: ChoiceOption[] = [];
  const seen = new Set<string>();
  parts.forEach((part, index) => {
    const match = /^([A-Z])\s*[.)]\s*([\s\S]+)$/.exec(part);
    if (!match || !match[1] || !match[2]) {
      issues.push(`option ${index + 1} has no "A." style label: "${part.slice(0, 60)}"`);
      return;
    }
    const label = match[1];
    if (seen.has(label)) {
      issues.push(`option label ${label} appears more than once`);
      return;
    }
    seen.add(label);
    // "_ text", "._ text", ". text": the PDF reader turned the radio button into a mark.
    options.push({ label, text: decodeLiteralLineBreaks(match[2].trim()).replace(/^(?:\.?_+|[.,;:])\s+/, '') });
  });

  const expected = options.map((_, index) => String.fromCharCode(65 + index));
  if (options.length > 0 && options.some((option, index) => option.label !== expected[index])) {
    issues.push(`option labels are not consecutive (${options.map((option) => option.label).join(', ')})`);
  }
  if (options.length < 2) issues.push('fewer than two answer options could be parsed');
  return { options, issues: [...new Set(issues)] };
}

export function parseChoiceAnswer(raw: string): AnswerParseResult {
  const text = raw.trim();
  if (!text || /^unknown$/i.test(text)) return { known: false, labels: [], issues: [] };
  const tokens = text.split(/[\s,;/]+|\band\b/i).map((token) => token.trim()).filter(Boolean);
  const issues: string[] = [];
  const labels: string[] = [];
  for (const token of tokens) {
    if (!/^[A-Za-z]$/.test(token)) {
      issues.push(`answer key token "${token}" is not a single option letter`);
      continue;
    }
    const label = token.toUpperCase();
    if (!labels.includes(label)) labels.push(label);
  }
  if (labels.length === 0 && issues.length === 0) issues.push('answer key is empty');
  return { known: true, labels, issues };
}

/** Reads "(Select 2 choices.)" / "Choose three" style instructions. */
export function requiredChoiceCount(questionText: string): number | null {
  const words: Record<string, number> = { two: 2, three: 3, four: 4, five: 5 };
  const match = /\b(?:select|choose)\s+(\d|two|three|four|five)\b/i.exec(questionText);
  if (!match || !match[1]) return null;
  const value = match[1].toLowerCase();
  return words[value] ?? Number(value);
}

/** Validates a parsed choice key against the parsed options and the declared type. */
export function validateChoiceKey(params: {
  questionType: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE';
  questionText: string;
  options: ChoiceOption[];
  answer: AnswerParseResult;
}): string[] {
  const { questionType, options, answer } = params;
  if (!answer.known) return [];
  const issues = [...answer.issues];
  const labels = new Set(options.map((option) => option.label));
  const missing = answer.labels.filter((label) => !labels.has(label));
  if (missing.length > 0) issues.push(`answer key references missing option(s): ${missing.join(', ')}`);
  if (questionType === 'SINGLE_CHOICE' && answer.labels.length !== 1) {
    issues.push(`single-choice key must contain exactly one answer (found ${answer.labels.length})`);
  }
  if (questionType === 'MULTIPLE_CHOICE' && answer.labels.length < 2) {
    issues.push(`multiple-choice key must contain at least two answers (found ${answer.labels.length})`);
  }
  const required = requiredChoiceCount(params.questionText);
  if (questionType === 'MULTIPLE_CHOICE' && required !== null && answer.labels.length !== required) {
    issues.push(`question asks for ${required} choices but the key has ${answer.labels.length}`);
  }
  return issues;
}

function splitList(value: string): string[] {
  return value.split(/\s*\|\s*/).map((part) => part.trim()).filter(Boolean);
}

export function parseDragDrop(optionsRaw: string, answerRaw: string): DragDropSpec {
  const issues: string[] = [];
  const match = /^\s*ITEMS\s*:\s*([\s\S]*?)\s*\|\|\s*TARGETS\s*:\s*([\s\S]*)$/i.exec(optionsRaw);
  if (!match) {
    return {
      mode: 'TARGET', items: [], targets: [], key: [], answerKnown: false, validated: false,
      issues: ['options are not in "ITEMS: ... || TARGETS: ..." format'],
    };
  }
  const itemTexts = splitList(match[1] ?? '');
  const targetTexts = splitList(match[2] ?? '');
  const items = itemTexts.map((text, index) => ({ id: `i${index + 1}`, text }));
  const targets = targetTexts.map((text, index) => ({ id: `t${index + 1}`, text }));
  if (items.length === 0) issues.push('no drag items were parsed');
  if (targets.length === 0) issues.push('no drop targets were parsed');

  const duplicates = (values: string[]) => values.filter((value, index) => values.findIndex((other) => normalizeForMatch(other) === normalizeForMatch(value)) !== index);
  const duplicateItems = duplicates(itemTexts);
  const duplicateTargets = duplicates(targetTexts);
  if (duplicateItems.length > 0) issues.push(`duplicate item text: ${duplicateItems.join(', ')}`);
  if (duplicateTargets.length > 0) issues.push(`duplicate target text: ${duplicateTargets.join(', ')}`);

  const answerText = answerRaw.trim();
  if (!answerText || /^unknown$/i.test(answerText)) {
    return { mode: 'TARGET', items, targets, key: [], answerKnown: false, validated: false, issues };
  }

  const rawPairs = answerText.split(/\s*\|\|\s*/).map((pair) => pair.trim()).filter(Boolean);
  const parsedPairs: Array<[string, string]> = [];
  for (const pair of rawPairs) {
    const arrow = pair.indexOf('->');
    if (arrow < 0) {
      issues.push(`answer pair has no "->": "${pair.slice(0, 60)}"`);
      continue;
    }
    parsedPairs.push([pair.slice(0, arrow).trim(), pair.slice(arrow + 2).trim()]);
  }

  const findTarget = (text: string) => targets.find((target) => normalizeForMatch(target.text) === normalizeForMatch(text));
  const findItem = (text: string) => items.find((item) => normalizeForMatch(item.text) === normalizeForMatch(text));

  const resolve = (swap: boolean) => {
    const key: DragDropPair[] = [];
    const unmatched: string[] = [];
    for (const [left, right] of parsedPairs) {
      const target = findTarget(swap ? right : left);
      const item = findItem(swap ? left : right);
      if (!target || !item) unmatched.push(`${left} -> ${right}`);
      else key.push({ targetId: target.id, itemId: item.id });
    }
    return { key, unmatched };
  };

  let { key, unmatched } = resolve(false);
  if (unmatched.length > 0) {
    const swapped = resolve(true);
    if (swapped.unmatched.length === 0) ({ key, unmatched } = swapped);
  }
  if (unmatched.length > 0) {
    issues.push(`answer pairs do not match the listed items/targets: ${unmatched.slice(0, 3).join(' || ')}${unmatched.length > 3 ? ' …' : ''}`);
  }

  const uniqueKey = key.filter((pair, index) => key.findIndex((other) => other.targetId === pair.targetId && other.itemId === pair.itemId) === index);
  if (uniqueKey.length !== key.length) issues.push('answer key repeats the same pair');

  const targetUse = new Map<string, number>();
  const itemUse = new Map<string, number>();
  for (const pair of uniqueKey) {
    targetUse.set(pair.targetId, (targetUse.get(pair.targetId) ?? 0) + 1);
    itemUse.set(pair.itemId, (itemUse.get(pair.itemId) ?? 0) + 1);
  }
  const mode: DragDropMode = [...targetUse.values()].some((count) => count > 1) ? 'CATEGORY' : 'TARGET';
  if (mode === 'CATEGORY') {
    const reused = [...itemUse.entries()].filter(([, count]) => count > 1).map(([id]) => items.find((item) => item.id === id)?.text ?? id);
    if (reused.length > 0) issues.push(`an item is placed in more than one category: ${reused.join(', ')}`);
  } else {
    const unkeyed = targets.filter((target) => !targetUse.has(target.id)).map((target) => target.text);
    if (unkeyed.length > 0 && parsedPairs.length > 0) issues.push(`target(s) without a keyed item: ${unkeyed.slice(0, 3).join(', ')}`);
  }
  if (uniqueKey.length === 0) issues.push('answer key is empty');

  return {
    mode,
    items,
    targets,
    key: uniqueKey,
    answerKnown: true,
    validated: issues.length === 0,
    issues,
  };
}

/** Exact-match scoring for a drag-and-drop response (unanswered or partial = incorrect). */
export function scoreDragDrop(key: DragDropPair[], response: DragDropPair[] | null | undefined): boolean {
  if (!response || response.length === 0 || key.length === 0) return false;
  const encode = (pair: DragDropPair) => `${pair.targetId}\u0000${pair.itemId}`;
  const keySet = new Set(key.map(encode));
  const responseSet = new Set(response.map(encode));
  if (responseSet.size !== response.length || responseSet.size !== keySet.size) return false;
  return [...responseSet].every((value) => keySet.has(value));
}

/** Validates the structural shape of a submitted drag-and-drop response for a spec. */
export function validateDragDropResponse(spec: Pick<DragDropSpec, 'mode' | 'items' | 'targets'>, response: DragDropPair[]): string | null {
  const targetIds = new Set(spec.targets.map((target) => target.id));
  const itemIds = new Set(spec.items.map((item) => item.id));
  const seenTargets = new Set<string>();
  const seenItems = new Set<string>();
  const seenPairs = new Set<string>();
  for (const pair of response) {
    if (!targetIds.has(pair.targetId)) return `unknown target ${pair.targetId}`;
    if (!itemIds.has(pair.itemId)) return `unknown item ${pair.itemId}`;
    const encoded = `${pair.targetId}:${pair.itemId}`;
    if (seenPairs.has(encoded)) return 'duplicate pair';
    seenPairs.add(encoded);
    if (spec.mode === 'TARGET') {
      if (seenTargets.has(pair.targetId)) return `target ${pair.targetId} can hold only one item`;
      seenTargets.add(pair.targetId);
    } else {
      if (seenItems.has(pair.itemId)) return `item ${pair.itemId} can be placed only once`;
      seenItems.add(pair.itemId);
    }
  }
  return null;
}

/**
 * True when the question refers to an exhibit/topology that only exists as an image,
 * e.g. "Refer to the exhibit", "the network shown above", "the OSPF network above".
 */
export function detectsExhibit(questionText: string): boolean {
  return [
    /\[exhibit|\bexhibit\b/i,
    /\bshown (?:above|below)\b/i,
    /\b(?:network|topology|diagram|graphic|figure|image|table)\s+(?:shown\s+)?(?:above|below)\b/i,
    /\bin the (?:topology|diagram|graphic|figure)\b/i,
    /\bfollowing (?:topology|diagram|graphic|figure|network diagram)\b/i,
  ].some((pattern) => pattern.test(questionText));
}
