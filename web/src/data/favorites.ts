import { useEffect, useSyncExternalStore } from 'react';

// Solo guarda los SKU que la persona marca, en su propio navegador.
export const FAVORITES_KEY = 'electroshop-favorites';
const empty: readonly string[] = [];
const limit = 200;
let snapshot = empty;
let memoryOnly = false;
const listeners = new Set<() => void>();

function sync() {
  if (memoryOnly) return;
  let next = empty;
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(FAVORITES_KEY) ?? '[]');
    if (Array.isArray(value)) next = [...new Set(value.filter((sku): sku is string => typeof sku === 'string' && /^[A-Z0-9][A-Z0-9-]{0,49}$/.test(sku)))].slice(0, limit);
  } catch { next = snapshot; }
  if (next.join() === snapshot.join()) return;
  snapshot = next;
  listeners.forEach(listener => listener());
}
export function toggleFavorite(sku: string) {
  sync();
  snapshot = snapshot.includes(sku) ? snapshot.filter(item => item !== sku) : [...snapshot, sku].slice(-limit);
  try {
    if (snapshot.length) window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(snapshot));
    else window.localStorage.removeItem(FAVORITES_KEY);
  } catch { memoryOnly = true; }
  listeners.forEach(listener => listener());
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
let listening = false;
export function useFavorites() {
  const favorites = useSyncExternalStore(subscribe, () => snapshot, () => empty);
  useEffect(() => {
    if (!listening) {
      listening = true;
      window.addEventListener('storage', event => { if (event.key === FAVORITES_KEY || event.key === null) sync(); });
      window.addEventListener('pageshow', sync);
    }
    sync();
  }, []);
  return favorites;
}
