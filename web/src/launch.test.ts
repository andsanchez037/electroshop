// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { activePolicies, policyKeys, publishedPolicyDigests, publicSite, trustedOrigin } from './data/business';
import { drafts, policyTextVersion } from './data/policy-drafts';
import { configFrom, createCheckoutHandler } from '../netlify/lib/commerce';
import { createPaymentHandler } from '../netlify/lib/checkout-pro';
import { policyEvidence, policyRuntime } from '../netlify/lib/policy-evidence';
import { launchReadiness, retentionDays } from '../netlify/lib/launch-readiness';

const origin = 'https://shop.example.invalid';
const profile = { legalName: 'Prueba sintética', rfc: 'ABC010101AA1', address: 'Domicilio de prueba sintético', supportEmail: 'help@example.invalid',
  supportPhone: '+525555550123', privacyEmail: 'privacy@example.invalid',
  policies: Object.fromEntries(policyKeys.map(name => [name, { version: 'v1', sections: [
    { heading: 'Datos de prueba', paragraphs: ['Texto sintético para el caso local.'] }, { heading: 'Condiciones de prueba', paragraphs: ['Versión sintética para la prueba local.'] },
  ] }])) };
const external = { PUBLIC_SITE_URL: origin, APP_BASE_URL: origin, PUBLIC_CATALOG_MODE: 'supabase', PUBLIC_INDEXING_ENABLED: 'true',
  BUSINESS_PROFILE_JSON: JSON.stringify(profile), BUSINESS_POLICIES_APPROVED: 'true', CONTEXT: 'production', COMMERCE_DEPLOYMENT_CONTEXT: 'production',
  COMMERCIAL_CHECKOUT_ENABLED: 'true', COMMERCIAL_CHECKOUT_MODE: 'live', COMMERCE_LIVE_CONFIRMED: 'true', COMMERCE_SUPABASE_URL: 'https://db.example.invalid',
  COMMERCE_SUPABASE_PUBLISHABLE_KEY: 'public-test-fixture', COMMERCE_SUPABASE_SERVER_KEY: 'server-test-fixture', COMMERCE_PICKUP_ENABLED: 'true',
  COMMERCE_TAX_MODE: 'included', COMMERCE_RATE_SECRET: 'synthetic-rate-fixture-value-only' };

describe('launch safeguards', () => {
  it('accepts only a trusted configured origin and disables indexing for previews and incomplete policy sets', () => {
    expect(trustedOrigin('https://user@shop.example.invalid')).toBeUndefined();
    expect(trustedOrigin('https://shop.example.invalid/order?next=/')).toBeUndefined();
    expect(trustedOrigin('http://127.0.0.1:4321')).toBeUndefined();
    expect(publicSite(external).index).toBe(true);
    expect(publicSite({ ...external, CONTEXT: 'deploy-preview' }).index).toBe(false);
    expect(publicSite({ ...external, BUSINESS_PROFILE_JSON: '{}' }).index).toBe(false);
  });

  it('publishes repository policies only for the exact version approved by the owner', async () => {
    const owner = (fields: object) => ({ ...external, BUSINESS_PROFILE_JSON: JSON.stringify({ ...profile, policies: undefined, ...fields }) });
    const approved = owner({ policyVersion: policyTextVersion, supportHours: 'Lunes a viernes, 10:00 a 18:00' });
    expect(approved.BUSINESS_PROFILE_JSON.length).toBeLessThan(1000);
    const business = publicSite(approved).business!;
    expect(business.policies).toEqual(drafts);
    expect(business.supportHours).toBe('Lunes a viernes, 10:00 a 18:00');
    expect(activePolicies(approved, 'live', origin)?.versions.privacidad).toBe(policyTextVersion);
    const digests = await publishedPolicyDigests(business.policies, business);
    const moved = await publishedPolicyDigests(business.policies, { ...business, supportHours: 'Sábados, 10:00 a 14:00' });
    expect(moved.contacto).not.toBe(digests.contacto);
    expect(moved.privacidad).toBe(digests.privacidad);
    expect(publicSite(owner({})).business).toBeUndefined();
    expect(publicSite(owner({ policyVersion: 'otra' })).business).toBeUndefined();
    expect(publicSite(owner({ policyVersion: policyTextVersion, supportHours: 1 })).business).toBeUndefined();
    expect(publicSite({ ...approved, BUSINESS_POLICIES_APPROVED: 'false' }).business).toBeUndefined();
    expect(JSON.stringify(drafts)).not.toMatch(/versión aprobada/);
  });

  it('keeps live checkout disabled when policy, context or business identity is missing', async () => {
    const config = configFrom(external)!;
    expect(activePolicies({ ...external, COMMERCE_DEPLOYMENT_CONTEXT: '' }, 'live', origin)).toBeUndefined();
    expect(activePolicies({ ...external, COMMERCE_POLICY_FIXTURE: 'true' }, 'live', origin)).toBeUndefined();
    expect(activePolicies({ ...external, BUSINESS_POLICIES_APPROVED: 'false' }, 'live', origin)).toBeUndefined();
    const fetcher = vi.fn<typeof fetch>();
    const probe = await createCheckoutHandler(config, fetcher)(new Request(origin));
    expect((await probe.json()).enabled).toBe(false);
    const payment = await createPaymentHandler({ config, enabled: true, webhookSecret: 'fixture',
      provider: { name: 'mercadopago', create: vi.fn(), payment: vi.fn(), recover: vi.fn(), redirect: vi.fn() } }, fetcher)(new Request(origin, { method: 'POST' }));
    expect(payment.status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('requires the exact displayed versions and produces document hashes without default marketing opt-in', async () => {
    const configured = configFrom(external)!;
    const policy = policyRuntime(external, configured)!;
    await expect(policyEvidence(policy, { policy: { privacy: true, terms: true,
      versions: { ...policy.set.versions, privacidad: 'v0' } } })).rejects.toThrow('policies_required');
    const publishedDigests = await publishedPolicyDigests(policy.documents, policy.business);
    const acceptance = { privacy: true, terms: true, versions: policy.set.versions, publishedDigests };
    await expect(policyEvidence(policy, { policy: { ...acceptance, publishedDigests: undefined } })).rejects.toThrow('policies_required');
    const changed = policyRuntime({ ...external, BUSINESS_PROFILE_JSON: JSON.stringify({ ...profile, privacyEmail: 'new@example.invalid' }) }, configured)!;
    await expect(policyEvidence(changed, { policy: acceptance })).rejects.toThrow('policies_required');
    const result = await policyEvidence(policy, { policy: acceptance });
    expect(result.marketing).toBe(false);
    expect(result.fixture).toBe(false);
    expect(result.digests.privacidad).toMatch(/^[a-f0-9]{64}$/);
    expect(result.published_digests).toEqual(publishedDigests);
  });

  it('reports server configuration without credentials and keeps retention opt-in', () => {
    const env = { ...external, PRIVACY_CONTACT_RETENTION_DAYS: '0' };
    expect(retentionDays(env)).toBeNull();
    const result = launchReadiness({ verified: 2, photos: 1, prices: 2, inventory: 2, local: {}, external: {} }, env, configFrom(env)!, undefined, undefined);
    expect(result.checks).toContainEqual({ key: 'photos', configured: false, local: false, external: false, count: 1 });
    expect(result.retentionConfigured).toBe(false);
    expect(JSON.stringify(result)).not.toContain(env.COMMERCE_SUPABASE_SERVER_KEY);
  });
});
