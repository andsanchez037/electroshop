import { configFrom, runtime, type Context } from '../lib/commerce.ts';
import { paymentRuntime } from '../lib/checkout-pro.ts';
import { createCommercialAdminHandler } from '../lib/commercial-admin.ts';

export default (request: Request, context: Context) => {
  const env = runtime.process?.env ?? {};
  return createCommercialAdminHandler(configFrom(env, false), paymentRuntime(env))(request, context);
};
