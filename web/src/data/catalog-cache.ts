// Copia temporal del catálogo público en esta pestaña. No contiene sesiones ni datos de entrega.
const CACHE_KEY = 'electroshop-catalog';
const maxAge = 5 * 60_000;
let refreshed = false;

const reloaded = () => typeof performance !== 'undefined'
  && (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';

export function readCatalogCache(origin: string): unknown[] | null {
  // Recargar la página pide datos nuevos la primera vez.
  if (typeof window === 'undefined' || (!refreshed && reloaded())) return null;
  const saved: unknown = JSON.parse(window.sessionStorage.getItem(CACHE_KEY) ?? 'null');
  if (typeof saved !== 'object' || saved === null) return null;
  const { origin: source, at, rows } = saved as Record<string, unknown>;
  const age = typeof at === 'number' ? Date.now() - at : -1;
  return source === origin && age >= 0 && age < maxAge && Array.isArray(rows) ? rows : null;
}
export function writeCatalogCache(origin: string, rows: readonly unknown[]) {
  if (typeof window === 'undefined') return;
  refreshed = reloaded();
  try { window.sessionStorage.setItem(CACHE_KEY, JSON.stringify({ origin, at: Date.now(), rows })); } catch { /* La tienda funciona sin caché. */ }
}
export function clearCatalogCache() {
  try { window.sessionStorage.removeItem(CACHE_KEY); } catch { /* Sin almacenamiento no hay nada que borrar. */ }
}
