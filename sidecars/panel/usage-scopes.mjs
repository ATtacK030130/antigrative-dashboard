// Shared usage bucket identifiers and scope predicates.
// Keeps desktop unauthenticated, authenticated account, and CLI buckets strictly separated.
import { createHash } from 'node:crypto';

export const HASH = /^[a-f0-9]{64}$/;
export const LOCAL_SCOPE = createHash('sha256').update('ag-pulse:local-unauthenticated').digest('hex');
export const CLI_SCOPE = createHash('sha256').update('ag-pulse:cli-local').digest('hex');

export function isSpecialBucket(scope) {
  return scope === LOCAL_SCOPE || scope === CLI_SCOPE;
}

export function isAuthBucket(scope) {
  return typeof scope === 'string' && HASH.test(scope) && scope !== LOCAL_SCOPE && scope !== CLI_SCOPE;
}
