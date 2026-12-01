import { runtime } from '../lib/commerce.ts';
import { createWebhookHandler, paymentRuntime } from '../lib/checkout-pro.ts';

export default (request: Request) =>
  createWebhookHandler(paymentRuntime(runtime.process?.env ?? {}))(request);
