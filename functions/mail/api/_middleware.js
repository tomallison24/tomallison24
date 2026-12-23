// Locks /mail/api/ (the senders' logos) to signed-in family (server/auth.js): it fetches from
// other sites, so it isn't for just anyone to use. Runs after functions/_middleware.js.
import { lock } from '../../../server/auth.js';
export const onRequest = lock;
