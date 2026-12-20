export function parseTags(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

export function mergeTags(tags: string[], aiTags: string[]): string[] {
  const aiSet = new Set(aiTags);
  return [...tags.filter((tag) => !aiSet.has(tag)), ...aiTags];
}
