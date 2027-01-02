import { drafts, policyTextVersion } from './policy-drafts.ts';

export const policyNames = {
  privacidad: 'Aviso de privacidad', terminos: 'Términos y condiciones', envios: 'Envíos y entregas',
  devoluciones: 'Cambios y devoluciones', cancelaciones: 'Cancelaciones y reembolsos', garantias: 'Garantías', contacto: 'Contacto y atención al cliente',
} as const;
export type PolicyName = keyof typeof policyNames;
export const policyKeys = Object.keys(policyNames) as PolicyName[];
export const policyRoute = (key: PolicyName) => '/' + key + '/';
export interface PolicyDocument { version: string; sections: { heading: string; paragraphs: string[] }[] }
export interface BusinessProfile { legalName: string; address: string; rfc: string; supportEmail: string; supportPhone: string; supportHours?: string; privacyEmail: string;
  policies: Record<PolicyName, PolicyDocument> }
export interface PolicySet { versions: Record<PolicyName, string>; fixture: boolean; publishedDigests?: Record<PolicyName, string> }

export async function publishedPolicyDigests(documents: BusinessProfile['policies'], business?: BusinessProfile) {
  const entries = await Promise.all(policyKeys.map(async name => {
    const document = documents[name];
    const identity = business && (name === 'privacidad' || name === 'contacto' || name === 'terminos')
      ? { legalName: business.legalName, rfc: business.rfc, address: business.address,
        ...(name === 'privacidad' ? { privacyEmail: business.privacyEmail } : { supportEmail: business.supportEmail, supportPhone: business.supportPhone,
          ...(business.supportHours ? { supportHours: business.supportHours } : {}) }) }
      : undefined;
    const content = { name, title: policyNames[name], version: document.version,
      sections: document.sections.map(({ heading, paragraphs }) => ({ heading, paragraphs })), identity };
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(content)));
    return [name, [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')];
  }));
  return Object.fromEntries(entries) as Record<PolicyName, string>;
}
export type BusinessEnv = Readonly<Record<string, string | undefined>>;

const mail = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const version = /^[a-zA-Z0-9._-]{1,64}$/;
const text = (value: unknown, min: number, max: number): value is string => typeof value === 'string' && value.trim().length >= min && value.length <= max;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

export function trustedOrigin(value: string | undefined, mode: 'external' | 'local' = 'external') {
  try {
    const url = new URL(value ?? '');
    if (url.username || url.password || url.pathname !== '/' || url.hash || url.search) return;
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    if (mode === 'external' ? url.protocol === 'https:' && !local && !url.port : local && ['http:', 'https:'].includes(url.protocol)) return url.origin;
  } catch { return; }
}

export function businessProfile(env: BusinessEnv): BusinessProfile | undefined {
  if (env.BUSINESS_POLICIES_APPROVED !== 'true' || env.COMMERCE_POLICY_FIXTURE === 'true' || !env.BUSINESS_PROFILE_JSON) return;
  try {
    const entry: unknown = JSON.parse(env.BUSINESS_PROFILE_JSON);
    if (!object(entry) || !text(entry.legalName, 3, 150) || !text(entry.address, 10, 400) || !text(entry.rfc, 12, 13)
      || !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(entry.rfc)
      || !text(entry.supportEmail, 6, 254) || !mail.test(entry.supportEmail) || !text(entry.privacyEmail, 6, 254) || !mail.test(entry.privacyEmail)
      || !text(entry.supportPhone, 10, 18) || !/^\+?\d{10,15}$/.test(entry.supportPhone)
      || (entry.supportHours !== undefined && !text(entry.supportHours, 5, 150))) return;
    // Los textos completos exceden el límite de variables de las Functions: se usan los del repositorio si el titular aprobó esa versión.
    const documents = entry.policies === undefined && entry.policyVersion === policyTextVersion ? drafts : entry.policies;
    if (!object(documents)) return;
    if (!policyKeys.every(key => {
      const page = documents[key];
      return object(page) && typeof page.version === 'string' && version.test(page.version) && Array.isArray(page.sections)
        && page.sections.length >= 2 && page.sections.length <= 30 && page.sections.every((section: unknown) => object(section)
          && text(section.heading, 3, 150) && Array.isArray(section.paragraphs) && section.paragraphs.length >= 1
          && section.paragraphs.length <= 20 && section.paragraphs.every(paragraph => text(paragraph, 10, 6000)));
    })) return;
    return { legalName: entry.legalName, address: entry.address, rfc: entry.rfc, supportEmail: entry.supportEmail,
      supportPhone: entry.supportPhone, ...(entry.supportHours ? { supportHours: entry.supportHours } : {}), privacyEmail: entry.privacyEmail, policies: documents as unknown as BusinessProfile['policies'] };
  } catch { return; }
}

export function activePolicies(env: BusinessEnv, mode: 'local' | 'test' | 'live', origin: string): PolicySet | undefined {
  if (mode === 'local') {
    if (env.COMMERCE_POLICY_FIXTURE !== 'true' || trustedOrigin(origin, 'local') !== origin) return;
    return { versions: Object.fromEntries(policyKeys.map(key => [key, 'fixture-v1'])) as PolicySet['versions'], fixture: true };
  }
  const business = businessProfile(env);
  if (!business || trustedOrigin(env.PUBLIC_SITE_URL) !== origin || (mode === 'live'
    && (env.COMMERCE_DEPLOYMENT_CONTEXT !== 'production' || (env.CONTEXT && env.CONTEXT !== 'production')))) return;
  return { versions: Object.fromEntries(policyKeys.map(key => [key, business.policies[key].version])) as PolicySet['versions'], fixture: false };
}

export function buildEnvironment(values: BusinessEnv, processValues: BusinessEnv = {}): BusinessEnv {
  return { ...processValues, ...Object.fromEntries(Object.entries(values).filter(([, value]) => typeof value === 'string')) };
}

export function publicSite(env: BusinessEnv) {
  const origin = trustedOrigin(env.PUBLIC_SITE_URL);
  const name = text(env.PUBLIC_SITE_NAME, 3, 80) ? env.PUBLIC_SITE_NAME : 'Electro Shop';
  const business = businessProfile(env);
  return { origin, name, business, index: Boolean(origin && business && env.CONTEXT === 'production'
    && env.PUBLIC_INDEXING_ENABLED === 'true' && env.PUBLIC_CATALOG_MODE === 'supabase' && origin === trustedOrigin(env.APP_BASE_URL)) };
}
