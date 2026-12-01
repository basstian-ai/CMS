export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const actual = new URL(origin),
      target = new URL(req.url);
    if (actual.origin === target.origin) return true;
    const local = new Set(["localhost", "127.0.0.1", "[::1]"]);
    if (
      process.env.NODE_ENV !== "production" &&
      local.has(actual.hostname) &&
      local.has(target.hostname)
    )
      return actual.protocol === target.protocol && actual.port === target.port;
    return false;
  } catch {
    return false;
  }
}
