// SPDX-License-Identifier: AGPL-3.0-only
import { HEADERS, KEY_ALGORITHM, keyIdOf, SIGN_ALGORITHM, signedText, toBase64Url } from './protocol';

/** The key pair of this device. The private half cannot be read, not even by the app: it only signs. */
export interface DeviceKey {
  id: string;
  publicKey: string;
  privateKey: CryptoKey;
}

export async function newDeviceKey(): Promise<DeviceKey> {
  const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, false, ['sign', 'verify']);
  const publicKey = toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  return { id: await keyIdOf(publicKey), publicKey, privateKey: pair.privateKey };
}

/** The headers that say who sends this request. `path` includes the query. */
export async function signedHeaders(key: DeviceKey, method: string, path: string, body = '', now = Date.now()): Promise<Record<string, string>> {
  const time = String(now);
  const signature = await crypto.subtle.sign(SIGN_ALGORITHM, key.privateKey, await signedText(method, path, time, body));
  return { [HEADERS.key]: key.id, [HEADERS.time]: time, [HEADERS.signature]: toBase64Url(new Uint8Array(signature)) };
}
