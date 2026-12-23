// SPDX-License-Identifier: AGPL-3.0-only
import { Brighten } from 'konva/lib/filters/Brighten';
import { Contrast } from 'konva/lib/filters/Contrast';
import { Grayscale } from 'konva/lib/filters/Grayscale';

/**
 * Photo adjustments. Brighten (additive, -1..1) matches PhotoAdjustments.brightness;
 * Contrast takes -100..100 like the document. Imported one by one so the bundle
 * does not pull every Konva filter.
 */
const Filters = { Brighten, Contrast, Grayscale };
export default Filters;
