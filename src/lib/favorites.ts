export const FAVORITES_STORAGE_KEY = 'bazaar_favorites_v1';

export function parseFavoritesList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        if (trimmed && !seen.has(trimmed)) {
          seen.add(trimmed);
          out.push(trimmed);
        }
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function loadFavoritesFromStorage(): string[] {
  try {
    return parseFavoritesList(window.localStorage.getItem(FAVORITES_STORAGE_KEY));
  } catch (err) {
    console.error('Failed to read favorites from localStorage:', err);
    return [];
  }
}

export function saveFavoritesToStorage(ids: string[]): void {
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(ids));
  } catch (err) {
    console.error('Failed to save favorites to localStorage:', err);
  }
}

export function toggleFavoriteId(
  current: string[],
  productId: string
): { next: string[]; added: boolean } {
  const id = productId.trim();
  if (!id) return { next: current, added: false };
  if (current.includes(id)) {
    return {
      next: current.filter((item) => item !== id),
      added: false,
    };
  }
  return {
    next: [id, ...current],
    added: true,
  };
}
