/**
 * Resolve a public static asset path against Vite's configured `BASE_URL`,
 * supporting root domain deployment (`/`), relative builds (`./`), and subpath hosting (`/xmas/`).
 */
export function resolvePublicUrl(rawPath: string): string {
  if (!rawPath) return rawPath;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(rawPath)) {
    return rawPath;
  }
  const baseRaw = import.meta.env.BASE_URL || './';
  const base = baseRaw.endsWith('/') ? baseRaw : `${baseRaw}/`;
  const clean = rawPath.replace(/^(?:\.\/)+/, '').replace(/^\/+/, '');
  return `${base}${clean}`;
}
