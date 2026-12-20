export async function readJsonRecord(request: {
  json<T>(): Promise<T>;
}): Promise<Record<string, unknown> | null> {
  const body = await request.json<unknown>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  return body as Record<string, unknown>;
}
