import { toggleFavorite, useFavorites } from '../data/favorites';

export default function FavoriteButton({ sku, name, labelled = false }: { sku: string; name: string; labelled?: boolean }) {
  const saved = useFavorites().includes(sku);
  return <button type="button" className={labelled ? 'button secondary favorite-button' : 'favorite-toggle'} aria-pressed={saved}
    aria-label={`Favorito: ${name}`} onClick={() => toggleFavorite(sku)}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 20.5 4.2 12.6a5 5 0 0 1 7.1-7l.7.7.7-.7a5 5 0 0 1 7.1 7Z" strokeLinejoin="round" /></svg>
    {labelled && <span>Favorito</span>}
  </button>;
}
