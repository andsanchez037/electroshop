import { createCheckoutHandler, runtime, type Context } from '../lib/commerce.ts';
import { paymentRuntime } from '../lib/checkout-pro.ts';

export default (request: Request, context: Context) => {
  const payment = paymentRuntime(runtime.process?.env ?? {});
  return createCheckoutHandler(payment?.config, fetch, payment?.enabled)(request, context);
};
