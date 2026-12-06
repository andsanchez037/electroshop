import { runtime } from '../lib/commerce.ts';
import { catalogRefreshHandler } from '../lib/review-workers.ts';

export default catalogRefreshHandler(runtime.process?.env ?? {});
