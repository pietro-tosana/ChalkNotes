// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Delivering a file to the user. On iOS/Android the share sheet (AirDrop, Files,
 * WhatsApp...) is the natural way out of a PWA; on a PC a plain download is.
 *
 * navigator.share must run inside the tap's user activation, so the file is
 * prepared beforehand and these functions are called directly from the tap handler.
 */

export function canShareFile(file: File): boolean {
  try {
    return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [file] });
  } catch {
    return false;
  }
}

/** Resolves false when the user closed the share sheet. */
export async function shareFile(file: File, title: string): Promise<boolean> {
  try {
    await navigator.share({ files: [file], title });
    return true;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return false;
    throw err;
  }
}

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  // Safari starts the download asynchronously: keep the URL alive for a while.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Opens the share sheet with a message and a link. Resolves false when the user closed it. */
export async function shareLink(url: string, text: string, title: string): Promise<boolean> {
  try {
    await navigator.share({ url, text, title });
    return true;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return false;
    throw err;
  }
}

/** Resolves false when the browser does not let the page copy (no HTTPS, permission refused). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
