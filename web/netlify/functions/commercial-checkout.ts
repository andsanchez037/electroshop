import { createCheckoutHandler, runtime, type Context } from '../lib/commerce.ts';
import { paymentRuntime } from '../lib/checkout-pro.ts';

const payment = paymentRuntime(runtime.process?.env ?? {});
const checkout = createCheckoutHandler(payment?.config, fetch, payment?.enabled, payment?.shipping, payment?.whatsapp, payment?.policies?.set);
export default (request: Request, context: Context) => checkout(request, context);
