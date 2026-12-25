export interface FavoriteItem {
  url: string;
  title: string;
  image?: string;
}

const STORAGE_KEY = 'asia-favorites';

export function getFavorites(): FavoriteItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveFavorites(favorites: FavoriteItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites));
  } catch {
    // Silently ignore if localStorage is unavailable (e.g., private browsing)
  }
}

export function toggleFavorite(item: FavoriteItem): {
  added: boolean;
  favorites: FavoriteItem[];
} {
  const favorites = getFavorites();
  const index = favorites.findIndex((f) => f.url === item.url);

  if (index > -1) {
    favorites.splice(index, 1);
  } else {
    favorites.push(item);
  }

  saveFavorites(favorites);
  return { added: index === -1, favorites };
}

export function isFavorite(url: string): boolean {
  return getFavorites().some((f) => f.url === url);
}

export function getFavoriteUrls(): string[] {
  return getFavorites().map((f) => f.url);
}

export function getFavoriteTitles(): { url: string; title: string }[] {
  return getFavorites().map((f) => ({ url: f.url, title: f.title }));
}