import { runtime } from '../lib/commerce.ts';
import { recoveryRuntime, trackingRecoveryHandler } from '../lib/tracking-recovery.ts';

export default trackingRecoveryHandler(recoveryRuntime(runtime.process?.env ?? {}));
