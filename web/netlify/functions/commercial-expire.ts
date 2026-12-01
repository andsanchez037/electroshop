import { configFrom, createExpiryHandler, runtime } from '../lib/commerce.ts';

export default (request: Request) =>
  createExpiryHandler(configFrom(runtime.process?.env ?? {}, false))(request);
