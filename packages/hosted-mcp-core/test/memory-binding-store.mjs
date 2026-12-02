/** Test-only binding storage. A production adapter must provide durable,
 * appropriately consistent storage; this map is intentionally process-local. */
export function createMemoryBindingStore() {
  const entries = new Map();
  return {
    async get(key) { return entries.get(key) ?? null; },
    async put(key, value) { entries.set(key, value); },
    async delete(key) { entries.delete(key); },
  };
}
