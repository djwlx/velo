import { lstatSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface DataPaths {
  data: string;
  uploads: string;
  downloads: string;
  logs: string;
  database: string;
  migrations: string;
}

export function resolveDataPaths(): DataPaths {
  const data = path.join(process.cwd(), 'data');
  return {
    data,
    uploads: path.join(data, 'uploads'),
    downloads: path.join(data, 'downloads'),
    logs: path.join(data, 'logs'),
    database: path.join(data, 'index.db'),
    migrations: fileURLToPath(new URL('../../drizzle', import.meta.url)),
  };
}

export function ensureDataDirectories(paths: DataPaths): void {
  mkdirSync(paths.data, { recursive: true, mode: 0o700 });
  if (!lstatSync(paths.data).isDirectory()) {
    throw new Error('Server data directory must be a directory, without symbolic links.');
  }

  for (const directory of [paths.uploads, paths.downloads, paths.logs]) {
    if (!lstatSync(directory, { throwIfNoEntry: false })) {
      mkdirSync(directory, { recursive: true, mode: 0o700 });
    }
    if (!lstatSync(directory).isDirectory()) {
      throw new Error('Server data subdirectories must be directories, without symbolic links.');
    }
  }
}
