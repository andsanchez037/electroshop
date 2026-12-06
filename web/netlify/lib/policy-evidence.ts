import { activePolicies, businessProfile, policyKeys, publishedPolicyDigests, type BusinessProfile, type PolicyDocument, type PolicySet } from '../../src/data/business.ts';
import { drafts } from '../../src/data/policy-drafts.ts';
import { Failure, hex, record, type Config, type Env, type Json } from './commerce.ts';

export interface PolicyRuntime { set: PolicySet; documents: Record<keyof PolicySet['versions'], PolicyDocument>; business?: BusinessProfile }

export function policyRuntime(env: Env, config: Config): PolicyRuntime | undefined {
  const set = activePolicies(env, config.mode, config.origin);
  if (!set) return;
  const business = set.fixture ? undefined : businessProfile(env);
  const documents = set.fixture ? drafts : business?.policies;
  if (documents) return { set, documents, business };
}

export async function policyEvidence(runtime: PolicyRuntime, input: Json) {
  if (!input.policy) throw new Failure(409, 'policies_required');
  const consent = record(input.policy);
  const versions = record(consent.versions);
  const publishedDigests = await publishedPolicyDigests(runtime.documents, runtime.business);
  const accepted = consent.publishedDigests ? record(consent.publishedDigests) : {};
  if (consent.terms !== true || consent.privacy !== true || !policyKeys.every(name => versions[name] === runtime.set.versions[name]
    && (runtime.set.fixture || accepted[name] === publishedDigests[name]))) {
    throw new Failure(409, 'policies_required');
  }
  const encoder = new TextEncoder();
  const digests = Object.fromEntries(await Promise.all(policyKeys.map(async name => {
    const { version, sections } = runtime.documents[name];
    const document = JSON.stringify({ version, sections: sections.map(({ heading, paragraphs }) => ({ heading, paragraphs })) });
    return [name, hex(await crypto.subtle.digest('SHA-256', encoder.encode(document)))];
  })));
  return { ...runtime.set, digests, published_digests: publishedDigests, terms: true, privacy: true, marketing: consent.marketing === true };
}
