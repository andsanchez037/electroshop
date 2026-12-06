import { createMediaHandler, readMediaConfig } from '../lib/catalog-media.ts';

const runtime = globalThis as typeof globalThis & { process?: { env?: Record<string,string|undefined> } };
export default (request: Request) => createMediaHandler(readMediaConfig(runtime.process?.env ?? {}))(request);
