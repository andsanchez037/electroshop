import { configFrom, runtime, type Context } from '../lib/commerce.ts';
import { paymentRuntime } from '../lib/checkout-pro.ts';
import { createCommercialAdminHandler } from '../lib/commercial-admin.ts';
import { shippingRuntime } from '../lib/shipping.ts';

const env = runtime.process?.env ?? {};
const config = configFrom(env, false);
const administer = createCommercialAdminHandler(config, paymentRuntime(env), fetch, shippingRuntime(env, config?.mode), env);
export default (request: Request, context: Context) => administer(request, context);
