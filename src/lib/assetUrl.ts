export function resolveAssetUrl(rawSrc?: string): string {
  const trimmed = rawSrc?.trim() ?? '';
  if (!trimmed) return '';

  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;

  if (trimmed.startsWith('./')) {
    return `${normalizedBase}${trimmed.slice(2)}`;
  }

  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    return `${normalizedBase}${trimmed.slice(1)}`;
  }

  if (trimmed.startsWith('src/assets/') || trimmed.startsWith('assets/')) {
    return `${normalizedBase}${trimmed}`;
  }

  return trimmed;
}
