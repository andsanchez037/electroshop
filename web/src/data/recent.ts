import { useEffect, useState } from 'react';

// Últimas fichas abiertas. Solo SKU, solo en este navegador y con botón para borrar.
export const RECENT_KEY = 'electroshop-recent';
function read(): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((sku): sku is string => typeof sku === 'string' && /^[A-Z0-9][A-Z0-9-]{0,49}$/.test(sku)).slice(0, 9) : [];
  } catch { return []; }
}
export function useRecent(current?: string) {
  const [recent, setRecent] = useState<readonly string[]>([]);
  useEffect(() => {
    if (!current) return;
    const others = read().filter(sku => sku !== current);
    setRecent(others);
    try { window.localStorage.setItem(RECENT_KEY, JSON.stringify([current, ...others].slice(0, 9))); } catch { /* La ficha funciona sin historial. */ }
  }, [current]);
  return { recent, clear: () => { setRecent([]); try { window.localStorage.removeItem(RECENT_KEY); } catch { /* Sin almacenamiento no hay nada que borrar. */ } } };
}
