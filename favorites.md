# Implementing LocalStorage Favorites in Astro

This guide provides step-by-step instructions for adding a "Favorites" feature to an Astro project. It uses the browser's `localStorage` to persist favorited pages and Vanilla JavaScript to keep the site lightweight, avoiding the need for heavy client-side frameworks like React or Vue.

## Prerequisites
- An existing Astro project.
- Basic familiarity with Astro components and routing.

---

## Step 1: Create the Storage Utility

First, create a reusable utility file to handle reading, writing, and toggling favorites in `localStorage`.

**File:** `src/utils/favorites.ts`

```typescript
export interface FavoriteItem {
  url: string;
  title: string;
  image: string;
}

const STORAGE_KEY = 'astro_site_favorites';

export function getFavorites(): FavoriteItem[] {
  if (typeof window === 'undefined') return [];
  const data = localStorage.getItem(STORAGE_KEY);
  return data ? JSON.parse(data) : [];
}

export function saveFavorites(favorites: FavoriteItem[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites));
}

export function toggleFavorite(item: FavoriteItem): boolean {
  let favorites = getFavorites();
  const index = favorites.findIndex(f => f.url === item.url);
  
  if (index > -1) {
    favorites.splice(index, 1);
    saveFavorites(favorites);
    return false; // Removed
  } else {
    favorites.push(item);
    saveFavorites(favorites);
    return true; // Added
  }
}

export function isFavorite(url: string): boolean {
  return getFavorites().some(f => f.url === url);
}