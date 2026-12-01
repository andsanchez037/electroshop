export type CatalogStatus = 'reference' | 'verified';
export interface Specification { label: string; value: string }
export interface CatalogMedia {
  id: string; position: number; cloud_name: string; public_id: string; asset_id: string;
  resource_type: 'image'; version: number; format: 'jpg' | 'png' | 'webp';
  width: number; height: number; bytes: number; alt_text: string;
}

export const maxMedia = 6;
export const maxImageBytes = 4 * 1024 * 1024;
export const imageTypes = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;
export const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
export const cloudPattern = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const assetIdPattern = /^[a-zA-Z0-9_-]{16,100}$/;

export function validMetadata(row: Record<string, unknown>): boolean {
  const integer = (value: unknown, max: number) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= max;
  return row.resource_type === 'image' && typeof row.asset_id === 'string' && assetIdPattern.test(row.asset_id)
    && Object.values(imageTypes).some(format => row.format === format) && integer(row.version, 999999999999)
    && integer(row.width, 6000) && integer(row.height, 6000) && Number(row.width) * Number(row.height) <= 24000000
    && integer(row.bytes, maxImageBytes);
}

export function parseMedia(input: unknown): CatalogMedia[] {
  if (!Array.isArray(input) || input.length > maxMedia) throw new Error('Fotografías no válidas.');
  return input.map(value => {
    const row = value as Record<string, unknown> | null;
    if (!row || !validMetadata(row) || typeof row.id !== 'string' || !uuid.test(row.id) || typeof row.cloud_name !== 'string' || !cloudPattern.test(row.cloud_name)
      || typeof row.public_id !== 'string' || !/^electroshop\/(development|staging|production)\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(row.public_id)
      || !row.public_id.endsWith('/' + row.id) || !Number.isInteger(row.position) || Number(row.position) < 0 || Number(row.position) >= maxMedia
      || typeof row.alt_text !== 'string' || [...row.alt_text.trim()].length < 1 || [...row.alt_text].length > 180) throw new Error('Fotografía no válida.');
    return row as unknown as CatalogMedia;
  }).sort((a, b) => a.position - b.position);
}

export function parseSpecifications(input: unknown): Specification[] {
  if (!Array.isArray(input) || input.length > 24) throw new Error('Usa hasta 24 especificaciones.');
  const names = new Set<string>();
  return [...input].sort((a, b) => Number(a?.position ?? 0) - Number(b?.position ?? 0)).map(item => {
    const label = typeof item?.label === 'string' ? item.label.trim() : '';
    const value = typeof item?.value === 'string' ? item.value.trim() : '';
    if (!label || [...label].length > 80 || !value || [...value].length > 300) throw new Error('Completa cada especificación (80 caracteres de nombre y 300 de valor como máximo).');
    const key = label.toLocaleLowerCase('es-MX');
    if (names.has(key)) throw new Error('Los nombres de especificación deben ser únicos.');
    names.add(key);
    return { label, value };
  });
}

export function deliveryAsset(media: CatalogMedia) {
  const base = `https://res.cloudinary.com/${media.cloud_name}/image/upload`;
  const url = (width: number) => `${base}/c_limit,w_${width},f_auto,q_auto/v${media.version}/${media.public_id}.${media.format}`;
  const candidates = new Map<number,number>();
  for (const transformation of [240,480,768,1080,1440]) {
    const actual = Math.min(transformation,media.width);
    if (!candidates.has(actual)) candidates.set(actual,transformation);
  }
  return { src:url(768), srcSet:[...candidates].map(([width,transformation])=>`${url(transformation)} ${width}w`).join(', '),
    enlarged:url(1440), alt:media.alt_text,width:media.width,height:media.height };
}
