const VIDEO_EXTENSIONS = new Set([
  'mp4',
  'mkv',
  'avi',
  'mov',
  'wmv',
  'flv',
  'webm',
  'm4v',
  'rmvb',
  'mpeg',
  'mpg',
  'ts',
  'ogv',
  'ogg',
]);

export const isVideoFileName = (name: string): boolean =>
  VIDEO_EXTENSIONS.has(name.split('.').pop()?.toLowerCase() ?? '');
