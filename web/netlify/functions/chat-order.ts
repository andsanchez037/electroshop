import { runtime, type Context } from '../lib/commerce.ts';
import { chatOrderHandler, chatOrderRuntime } from '../lib/chat-order.ts';

export default (request: Request, context: Context) => chatOrderHandler(chatOrderRuntime(runtime.process?.env ?? {}))(request, context);
