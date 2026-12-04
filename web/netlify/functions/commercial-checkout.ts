import { createCheckoutHandler, runtime, type Context } from '../lib/commerce.ts';
import { paymentRuntime } from '../lib/checkout-pro.ts';
import { publishedPolicyDigests } from '../../src/data/business.ts';

const payment = paymentRuntime(runtime.process?.env ?? {});

const policy = payment?.policies;
const checkout = async () => createCheckoutHandler(payment?.config, fetch, payment?.enabled, payment?.shipping, payment?.whatsapp,
  policy && { ...policy.set, publishedDigests: await publishedPolicyDigests(policy.documents, policy.business) });
const handler = checkout();
export default async (request: Request, context: Context) => (await handler)(request, context);
