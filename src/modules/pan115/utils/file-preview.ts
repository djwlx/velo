import { lookup } from 'mime-types';

const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'bmp',
  'svg',
  'avif',
  'heic',
  'ico',
  'tiff',
]);

const AUDIO_EXTENSIONS = new Set(['mp3', 'flac', 'wav', 'aac', 'ogg', 'm4a', 'wma', 'ape', 'opus']);

const TEXT_EXTENSIONS = new Set([
  'txt',
  'text',
  'log',
  'md',
  'markdown',
  'rst',
  'csv',
  'tsv',
  'json',
  'jsonl',
  'ndjson',
  'xml',
  'yaml',
  'yml',
  'toml',
  'ini',
  'conf',
  'cfg',
  'properties',
  'env',
  'html',
  'htm',
  'css',
  'scss',
  'sass',
  'less',
  'js',
  'mjs',
  'cjs',
  'jsx',
  'tsx',
  'vue',
  'svelte',
  'py',
  'pyw',
  'java',
  'kt',
  'kts',
  'go',
  'rs',
  'c',
  'h',
  'cc',
  'cpp',
  'cxx',
  'hpp',
  'cs',
  'php',
  'rb',
  'swift',
  'dart',
  'lua',
  'pl',
  'r',
  'scala',
  'sh',
  'bash',
  'zsh',
  'fish',
  'bat',
  'cmd',
  'ps1',
  'sql',
  'graphql',
  'gql',
  'srt',
  'vtt',
  'ass',
  'ssa',
  'diff',
  'patch',
]);

const PREVIEW_CONTENT_TYPES = new Set([...IMAGE_EXTENSIONS, ...AUDIO_EXTENSIONS]);

/**
 * 返回浏览器可直接内联预览时应使用的 Content-Type；
 * 无法预览的文件返回 undefined，由调用方按下载处理。
 * 文本和代码类文件统一按纯文本返回，避免 HTML/SVG 等主动内容在本站源下执行脚本。
 */
export function getBrowserPreviewContentType(fileName: string): string | undefined {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (TEXT_EXTENSIONS.has(extension)) return 'text/plain; charset=utf-8';
  if (extension === 'pdf' || PREVIEW_CONTENT_TYPES.has(extension)) {
    return lookup(fileName) || undefined;
  }
  return undefined;
}
