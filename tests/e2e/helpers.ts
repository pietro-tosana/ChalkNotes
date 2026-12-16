// SPDX-License-Identifier: MPL-2.0
import type { Page } from '@playwright/test';

/** Opens the editor's tools row (markers, layers, background) if it is closed. */
export async function openTools(page: Page) {
  const toggle = page.getByRole('button', { name: 'Tools', exact: true });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}
