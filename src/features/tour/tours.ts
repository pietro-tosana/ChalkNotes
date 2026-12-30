// SPDX-License-Identifier: AGPL-3.0-only
import { COMMUNITY_ON } from '../../community/api';
import { t } from '../../i18n';
import type { TourName } from '../../store/onboarding';

/**
 * The short first-visit tours: a few steps per screen, each pointing at one control (the element
 * with `data-tour="<target>"`) or, without a target, a card in the middle of the screen. A step
 * whose control is not on screen (an empty library, no feedback address) is left out.
 */
export interface TourStep {
  target?: string;
  title: string;
  text: string;
}

export interface TourContext {
  /** The example projects are in the library (the welcome step mentions them). */
  examples?: boolean;
}

/** Read at call time: the strings follow the language. */
export function tourSteps(name: TourName, ctx: TourContext = {}): TourStep[] {
  const s = t.tour;
  switch (name) {
    case 'home':
      return [
        ctx.examples ? s.home.welcome : s.home.intro,
        { target: 'continue', ...s.home.continue },
        { target: 'add', ...s.home.add },
        { target: 'tabs', ...s.home.tabs },
      ];
    case 'projects':
      return [
        { target: 'projects-add', ...s.projects.add },
        { target: 'projects-search', ...s.projects.search },
        { target: 'project-card', ...s.projects.card },
        { target: 'project-more', ...s.projects.more },
      ];
    case 'explore':
      return COMMUNITY_ON
        ? [
            { target: 'explore-views', ...s.explore.community },
            { target: 'explore-map', ...s.explore.publicMap },
          ]
        : [
            { target: 'explore-map', ...s.explore.map },
            { target: 'explore-places', ...s.explore.places },
          ];
    case 'profile':
      return [
        { target: 'profile-card', ...s.profile.card },
        { target: 'profile-feedback', ...s.profile.feedback },
        { target: 'profile-settings', ...s.profile.settings },
        { target: 'profile-help', ...s.profile.help },
      ];
    case 'editor':
      return [
        { target: 'editor-limbs', ...s.editor.limbs },
        s.editor.edit,
        { target: 'editor-markers', ...s.editor.markers },
        { target: 'editor-line', ...s.editor.line },
        { target: 'editor-tools', ...s.editor.tools },
        { target: 'editor-view', ...s.editor.play },
        { target: 'editor-diary', ...s.editor.diary },
        { target: 'editor-share', ...s.editor.share },
      ];
    case 'journal':
      return [
        { target: 'journal-overview', ...s.journal.overview },
        { target: 'journal-log', ...s.journal.log },
        { target: 'journal-pages', ...s.journal.pages },
      ];
  }
}

/** The element a step points at, if it is on screen. */
export function tourTarget(step: TourStep): Element | null {
  if (!step.target || typeof document === 'undefined') return null;
  return document.querySelector(`[data-tour="${step.target}"]`);
}
