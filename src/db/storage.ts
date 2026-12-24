// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Asks the browser not to evict our data under storage pressure. Safari may still
 * clear data of sites that are not installed after 7 days without use: installing
 * the PWA and exporting JSON backups is the real safety net.
 */
export async function requestPersistentStorage(): Promise<boolean | undefined> {
  if (!navigator.storage?.persist) return undefined;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return undefined;
  }
}
