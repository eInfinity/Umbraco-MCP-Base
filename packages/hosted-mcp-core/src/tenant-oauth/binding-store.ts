/**
 * Per-tenant client-id binding store (hosting-neutral).
 *
 * Two records per registration, both written at /at/<alias>/register:
 *
 *   at:<alias>:client:<client_id>   forward index — "is this client allowed at this tenant?"
 *   client:<client_id>:tenant       reverse index — "which tenant is this client registered for?"
 *
 * Both indexes are checked at /at/<alias>/authorize, /at/<alias>/token,
 * and root /authorize, so a partially written binding fails closed.
 *
 * Both are load-bearing for security — without the reverse index, an attacker
 * who registered a client_id at /at/A/register could authorise for tenant B
 * via root /authorize?resource=${origin}/at/B&client_id=<their A client>.
 */

/** Storage for tenant DCR bindings. Both indexes must be read consistently
 * for authorization; writes are ordered forward then reverse, and failures
 * must fail closed. KV-style storage offers no atomic two-key transaction. */
export interface ClientBindingStorage {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

const FORWARD_PREFIX = "at:";
const REVERSE_PREFIX = "client:";

function forwardKey(alias: string, clientId: string): string {
  return `${FORWARD_PREFIX}${alias}:client:${clientId}`;
}

function reverseKey(clientId: string): string {
  return `${REVERSE_PREFIX}${clientId}:tenant`;
}

interface ForwardRecord {
  createdAt: number;
}

/**
 * Write the binding pair. KV doesn't expose multi-key transactions — we write
 * forward then reverse. If the second write fails, the forward record is
 * orphaned but unusable until both indexes become visible.
 */
export async function putClientBinding(
  kv: ClientBindingStorage,
  alias: string,
  clientId: string
): Promise<void> {
  const record: ForwardRecord = { createdAt: Date.now() };
  await kv.put(forwardKey(alias, clientId), JSON.stringify(record));
  await kv.put(reverseKey(clientId), alias);
}

/**
 * Does this client have a complete binding for this specific tenant?
 */
export async function hasClientBinding(
  kv: ClientBindingStorage,
  alias: string,
  clientId: string
): Promise<boolean> {
  const [forward, reverse] = await Promise.all([
    kv.get(forwardKey(alias, clientId)),
    kv.get(reverseKey(clientId)),
  ]);
  return forward !== null && reverse === alias;
}

/**
 * Reverse lookup — which tenant did this client register for?
 * Returns null when the client_id was never bound (e.g. registered at root
 * `/register` without siteRouting, or a fabricated client_id).
 */
export async function getClientTenant(
  kv: ClientBindingStorage,
  clientId: string
): Promise<string | null> {
  const alias = await kv.get(reverseKey(clientId));
  return alias && await kv.get(forwardKey(alias, clientId)) !== null ? alias : null;
}

/**
 * Delete both forward and reverse keys. Looks up the alias via reverse first
 * so the forward key path is exact. No-op when the client is not bound.
 */
export async function revokeClient(
  kv: ClientBindingStorage,
  clientId: string
): Promise<void> {
  const alias = await kv.get(reverseKey(clientId));
  if (!alias) return;
  await kv.delete(forwardKey(alias, clientId));
  await kv.delete(reverseKey(clientId));
}
