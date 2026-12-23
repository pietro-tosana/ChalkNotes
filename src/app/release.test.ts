// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { channelOf, deviceLines, feedbackMailto, feedbackPayload, releaseName } from './release';

const device = deviceLines('Beta 1', 'abc1234 · 2026-12-13 10:00 UTC', {
  userAgent: 'Mozilla/5.0 (iPhone)',
  screen: '390×844',
  language: 'it',
  installed: true,
  theme: 'dark',
});

describe('release', () => {
  it('names a beta version for people', () => {
    expect(releaseName('1.0.0-beta.1')).toBe('Beta 1');
    expect(releaseName('1.0.0-beta.12')).toBe('Beta 12');
    expect(releaseName('1.2.0')).toBe('1.2.0');
  });

  it('knows only the deployed channels', () => {
    expect(channelOf('beta')).toBe('beta');
    expect(channelOf('preview')).toBe('preview');
    expect(channelOf('')).toBe('local');
  });

  it('says which version and phone a message comes from', () => {
    expect(device).toContain('ChalkNotes Beta 1 (abc1234');
    expect(device).toContain('Mozilla/5.0 (iPhone)');
    expect(device).toContain('Home Screen app');
  });

  it('builds the form fields, with a reply address only when one was given', () => {
    const p = feedbackPayload('key-1', { kind: 'bug', message: '  The undo is lost\nafter a call ', from: 'Anna' }, 'Beta 1', device);
    expect(p.access_key).toBe('key-1');
    expect(p.subject).toBe('ChalkNotes Beta 1 · bug · Anna: The undo is lost');
    expect(p.message).toBe('The undo is lost\nafter a call');
    expect(p.device).toBe(device);
    expect(p.replyto).toBeUndefined();
    const q = feedbackPayload('key-1', { kind: 'idea', message: 'More rocks', from: ' anna@example.org ' }, 'Beta 1', device);
    expect(q.replyto).toBe('anna@example.org');
    expect(feedbackPayload('key-1', { kind: 'other', message: 'x', from: '' }, 'Beta 1', device).from).toBe('—');
  });

  it('falls back to an encoded mail', () => {
    const href = feedbackMailto('me@example.org', 'ChalkNotes feedback', 'Hi & bye\n');
    expect(href).toBe('mailto:me@example.org?subject=ChalkNotes%20feedback&body=Hi%20%26%20bye%0A');
  });
});
