import { runtime } from '../lib/commerce.ts';
import { shippingTrackingHandler } from '../lib/review-workers.ts';

export default shippingTrackingHandler(runtime.process?.env ?? {});
