// Locks /money/api/ to signed-in family members (server/auth.js), once accounts
// are switched on; the route itself then lets in only Money's reader and those
// the reader shares it with. Runs after functions/_middleware.js.
// Only the monthly report's schedule comes in with no session: the route checks its own key.
import { lock } from '../../../server/auth.js';
export const onRequest = ctx => /^\/money\/api\/schedule\/(begin|send)$/.test(new URL(ctx.request.url).pathname) ? ctx.next() : lock(ctx);
