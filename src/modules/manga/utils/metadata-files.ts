function decodeXmlEntities(value: string): string {
  return value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)));
}

function xmlTag(xml: string, tag: string): string | undefined {
  const match = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(xml);
  if (!match) return undefined;
  const cleaned = decodeXmlEntities(match[1]!.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'))
    .replace(/<[^>]+>/g, '')
    .trim();
  return cleaned || undefined;
}

function splitTags(value: string | undefined): string[] {
  if (!value) return [];
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const raw of value.split(/[,，、;]/)) {
    const tag = raw.trim();
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    tags.push(tag.slice(0, 50));
    if (tags.length >= 100) break;
  }
  return tags;
}

export type ParsedComicInfo = {
  series?: string;
  title?: string;
  number?: number;
  summary?: string;
  tags: string[];
  authors: string[];
  publisher?: string;
  status?: string;
};

export function parseComicInfoXml(xml: string): ParsedComicInfo {
  const numberText = xmlTag(xml, 'Number');
  const parsedNumber =
    numberText && /^\d+(?:\.\d+)?$/.test(numberText) ? Number(numberText) : undefined;
  const writer = xmlTag(xml, 'Writer') ?? xmlTag(xml, 'Author');
  const authors = writer
    ? writer
        .split(/[,，、;]/)
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
  const tagsValue = xmlTag(xml, 'Tags') || xmlTag(xml, 'Genre');
  const statusValue = xmlTag(xml, 'Status')?.toLowerCase();
  const status =
    statusValue === 'completed' || statusValue === 'ended'
      ? 'completed'
      : statusValue === 'ongoing' || statusValue === 'continuing'
        ? 'ongoing'
        : undefined;
  return {
    ...(xmlTag(xml, 'Series') ? { series: xmlTag(xml, 'Series') } : {}),
    ...(xmlTag(xml, 'Title') ? { title: xmlTag(xml, 'Title') } : {}),
    ...(parsedNumber !== undefined && Number.isFinite(parsedNumber)
      ? { number: parsedNumber }
      : {}),
    ...(xmlTag(xml, 'Summary') ? { summary: xmlTag(xml, 'Summary') } : {}),
    tags: splitTags(tagsValue),
    authors,
    ...(xmlTag(xml, 'Publisher') ? { publisher: xmlTag(xml, 'Publisher') } : {}),
    ...(status ? { status } : {}),
  };
}

export type ParsedSeriesJson = {
  title?: string;
  description?: string;
  tags: string[];
  authors: string[];
  status?: string;
  publisher?: string;
};

export function parseSeriesJson(raw: string): ParsedSeriesJson | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const metadata = (parsed as Record<string, unknown>).metadata;
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
    const record = metadata as Record<string, unknown>;
    const title =
      typeof record.name === 'string' && record.name.trim() ? record.name.trim() : undefined;
    const descriptionValue =
      typeof record.description_text === 'string' && record.description_text.trim()
        ? record.description_text
        : typeof record.description_formatted === 'string'
          ? record.description_formatted
          : undefined;
    const tags = Array.isArray(record.tags)
      ? splitTags(record.tags.filter((tag): tag is string => typeof tag === 'string').join(','))
      : [];
    const rawAuthors = Array.isArray(record.authors)
      ? record.authors
      : Array.isArray(record.author)
        ? record.author
        : [];
    const authors: string[] = [];
    for (const author of rawAuthors) {
      if (typeof author === 'string' && author.trim()) authors.push(author.trim());
      else if (
        author &&
        typeof author === 'object' &&
        typeof (author as { name?: unknown }).name === 'string'
      ) {
        const name = (author as { name: string }).name.trim();
        if (name) authors.push(name);
      }
    }
    const statusValue = typeof record.status === 'string' ? record.status.toLowerCase() : '';
    const status =
      statusValue === 'ended' || statusValue === 'completed'
        ? 'completed'
        : statusValue === 'continuing' || statusValue === 'ongoing'
          ? 'ongoing'
          : undefined;
    return {
      ...(title ? { title } : {}),
      ...(descriptionValue ? { description: descriptionValue.trim().slice(0, 10000) } : {}),
      tags,
      authors,
      ...(status ? { status } : {}),
      ...(typeof record.publisher === 'string' && record.publisher.trim()
        ? { publisher: record.publisher.trim() }
        : {}),
    };
  } catch {
    return null;
  }
}
