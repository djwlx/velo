export type MangaComposedMetadata = {
  title: string;
  description: string;
  tags: string[];
  authors: string[];
  status: string;
  publisher: string;
};

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function composeSeriesJson(metadata: MangaComposedMetadata): string {
  const status =
    metadata.status === 'completed'
      ? 'Ended'
      : metadata.status === 'ongoing'
        ? 'Continuing'
        : undefined;
  const publisher = metadata.publisher.trim();
  const authors = metadata.authors.map((item) => item.trim()).filter(Boolean);
  const tags = metadata.tags.map((item) => item.trim()).filter(Boolean);
  return JSON.stringify(
    {
      version: '1.0.0',
      metadata: {
        type: 'comicSeries',
        name: metadata.title,
        description_text: metadata.description,
        description_formatted: metadata.description,
        ...(publisher ? { publisher } : {}),
        ...(authors.length ? { authors } : {}),
        tags,
        ...(status ? { status } : {}),
      },
    },
    null,
    2,
  );
}

export function composeComicInfo(
  metadata: MangaComposedMetadata,
  chapter: { title: string; index: number },
  pageCount: number,
): string {
  const authors = metadata.authors.map((item) => item.trim()).filter(Boolean);
  const writer = authors.join(', ');
  const publisher = metadata.publisher.trim();
  const tags = metadata.tags.map((item) => item.trim()).filter(Boolean);
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<ComicInfo>',
    `  <Series>${escapeXml(metadata.title)}</Series>`,
    `  <Title>${escapeXml(chapter.title || `第${chapter.index}话`)}</Title>`,
    `  <Number>${chapter.index}</Number>`,
    writer ? `  <Writer>${escapeXml(writer)}</Writer>` : '',
    metadata.description ? `  <Summary>${escapeXml(metadata.description)}</Summary>` : '',
    publisher ? `  <Publisher>${escapeXml(publisher)}</Publisher>` : '',
    tags.length ? `  <Genre>${escapeXml(tags.join(', '))}</Genre>` : '',
    tags.length ? `  <Tags>${escapeXml(tags.join(', '))}</Tags>` : '',
    `  <PageCount>${pageCount}</PageCount>`,
    '  <Manga>YesAndRightToLeft</Manga>',
    '  <LanguageISO>zh</LanguageISO>',
    '</ComicInfo>',
  ]
    .filter(Boolean)
    .join('\n');
}
