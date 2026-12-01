import { configFrom, createCheckoutHandler, runtime, type Context } from '../lib/commerce.ts';

export default (request: Request, context: Context) =>
  createCheckoutHandler(configFrom(runtime.process?.env ?? {}))(request, context);
