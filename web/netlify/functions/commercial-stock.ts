import { configFrom, createStockHandler, runtime, type Context } from '../lib/commerce.ts';

export default (request: Request, context: Context) =>
  createStockHandler(configFrom(runtime.process?.env ?? {}))(request, context);
