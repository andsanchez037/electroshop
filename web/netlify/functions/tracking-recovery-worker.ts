import { runtime } from '../lib/commerce.ts';
import { recoveryRuntime, trackingRecoveryWorker } from '../lib/tracking-recovery.ts';

export default trackingRecoveryWorker(recoveryRuntime(runtime.process?.env ?? {}));
