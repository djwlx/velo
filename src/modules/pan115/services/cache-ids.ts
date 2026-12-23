const MAX_CID_COUNT = 100;
const CID_PATTERN = /^\d{1,64}$/;

export type CacheIdsRequest = {
  cids: string[];
  delayMs: number;
};

export type CacheDirectory = {
  cid: string;
  name: string;
};

export type CacheDirectoriesRequest = {
  directories: CacheDirectory[];
  delayMs: number;
};

function parseDelayMs(value: unknown): number | undefined {
  const delayMs = value ?? 500;
  if (typeof delayMs !== 'number' || !Number.isInteger(delayMs) || delayMs < 0 || delayMs > 5000) {
    return undefined;
  }
  return delayMs;
}

export function parseCacheIdsRequest(body: unknown): CacheIdsRequest | undefined {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined;

  const payload = body as { cid?: unknown; delayMs?: unknown };
  const rawCids = Array.isArray(payload.cid) ? payload.cid : [payload.cid];
  const validCids = rawCids.filter(
    (cid): cid is string => typeof cid === 'string' && CID_PATTERN.test(cid.trim()),
  );
  if (
    rawCids.length === 0 ||
    rawCids.length > MAX_CID_COUNT ||
    validCids.length !== rawCids.length
  ) {
    return undefined;
  }
  const cids = [...new Set(validCids.map((cid) => cid.trim()))];
  const delayMs = parseDelayMs(payload.delayMs);
  if (delayMs === undefined) return undefined;

  return { cids, delayMs };
}

export function parseCacheDirectoriesRequest(body: unknown): CacheDirectoriesRequest | undefined {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined;

  const payload = body as { directories?: unknown; cid?: unknown; delayMs?: unknown };
  const delayMs = parseDelayMs(payload.delayMs);
  if (delayMs === undefined) return undefined;

  if (payload.directories !== undefined) {
    if (!Array.isArray(payload.directories)) return undefined;
    if (payload.directories.length === 0 || payload.directories.length > MAX_CID_COUNT) {
      return undefined;
    }
    const directories = new Map<string, string>();
    for (const item of payload.directories) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return undefined;
      const record = item as { cid?: unknown; name?: unknown };
      if (typeof record.cid !== 'string' || !CID_PATTERN.test(record.cid.trim())) {
        return undefined;
      }
      if (record.name !== undefined && typeof record.name !== 'string') return undefined;
      const cid = record.cid.trim();
      const name = (record.name ?? '').trim().slice(0, 255);
      const existingName = directories.get(cid);
      if (existingName === undefined || (!existingName && name)) {
        directories.set(cid, name);
      }
    }
    return {
      directories: [...directories.entries()].map(([cid, name]) => ({ cid, name })),
      delayMs,
    };
  }

  const legacy = parseCacheIdsRequest(body);
  if (!legacy) return undefined;
  return {
    directories: legacy.cids.map((cid) => ({ cid, name: '' })),
    delayMs: legacy.delayMs,
  };
}
