import { activePolicies, businessProfile, policyKeys, type PolicyDocument, type PolicySet } from '../../src/data/business.ts';
import { drafts } from '../../src/data/policy-drafts.ts';
import { Failure, hex, record, type Config, type Env, type Json } from './commerce.ts';

export interface PolicyRuntime { set: PolicySet; documents: Record<keyof PolicySet['versions'], PolicyDocument> }

export function policyRuntime(env: Env, config: Config): PolicyRuntime | undefined {
  const set = activePolicies(env, config.mode, config.origin);
  if (!set) return;
  const documents = set.fixture ? drafts : businessProfile(env)?.policies;
  if (documents) return { set, documents };
}

export async function policyEvidence(runtime: PolicyRuntime, input: Json) {
  if (!input.policy) throw new Failure(409, 'policies_required');
  const consent = record(input.policy);
  const versions = record(consent.versions);
  if (consent.terms !== true || consent.privacy !== true || !policyKeys.every(name => versions[name] === runtime.set.versions[name])) {
    throw new Failure(409, 'policies_required');
  }
  const encoder = new TextEncoder();
  const digests = Object.fromEntries(await Promise.all(policyKeys.map(async name =>
    [name, hex(await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(runtime.documents[name]))))])));
  return { ...runtime.set, digests, terms: true, privacy: true, marketing: consent.marketing === true };
}
