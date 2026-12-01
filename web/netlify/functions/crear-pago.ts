import { runtime, type Context } from '../lib/commerce.ts';
import { createPaymentHandler, paymentRuntime } from '../lib/checkout-pro.ts';

export default (request: Request, context: Context) =>
  createPaymentHandler(paymentRuntime(runtime.process?.env ?? {}))(request, context);
