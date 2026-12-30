function normalizeDigits(value: string): string {
  return value.replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0));
}

export function normalizeChapterTitle(value: string): string {
  return normalizeDigits(value)
    .toLowerCase()
    .replace(/\.(?:cbz|zip)$/i, '')
    .replace(/[\s_.:：·【】[\]()（）-]/g, '')
    .trim();
}

export function extractChapterNumber(value: string): string | undefined {
  const text = normalizeDigits(value).normalize('NFKC');
  const patterns = [
    /第\s*([0-9]+(?:\.[0-9]+)?)\s*(?:话|話|回|卷|集|章|冊|册)/i,
    /(?:chapter|ch\.?|episode|ep\.?|话|話|#)\s*[._-]?\s*([0-9]+(?:\.[0-9]+)?)/i,
    /^\s*([0-9]+(?:\.[0-9]+)?)\s*(?:话|話|回|卷|集|章)?\s*$/i,
    /[-_ ]([0-9]{1,4}(?:\.[0-9]+)?)\s*$/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (!match) continue;
    const parsed = Number(match[1]);
    if (!Number.isFinite(parsed)) continue;
    return String(parsed);
  }
  return undefined;
}

export function buildChapterMatchKeys(values: readonly (string | undefined | null)[]): Set<string> {
  const keys = new Set<string>();
  for (const value of values) {
    if (!value) continue;
    const number = extractChapterNumber(value);
    if (number) keys.add(`n:${number}`);
    const title = normalizeChapterTitle(value);
    if (title) keys.add(`t:${title}`);
  }
  return keys;
}

export function matchesChapterKeys(
  keys: ReadonlySet<string>,
  values: readonly (string | undefined | null)[],
): boolean {
  const candidate = buildChapterMatchKeys(values);
  for (const key of candidate) {
    if (keys.has(key)) return true;
  }
  return false;
}
