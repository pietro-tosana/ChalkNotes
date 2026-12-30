// SPDX-License-Identifier: AGPL-3.0-only
import type { DeviceKey } from '../community/keys';
import { newId } from '../model/id';
import type { ID } from '../model/types';
import { db as defaultDb, type ChalkNotesDB } from './database';

/**
 * What this device keeps of the community, in `uiState`: the profile with its key, and which
 * project was published as which public beta. Never part of a project or of the export.
 */
export interface LocalProfile {
  username: string;
  /** Without dashes; shown again in Profile. */
  code: string;
  key: DeviceKey;
}

/** A project's public beta: its id, and the data published last (another one now = changes to publish). */
export interface PublishedLink {
  id: ID;
  payload: string;
}

const PROFILE = 'community:profile';
const PUBLISHED = 'community:published';
const REPORTER = 'community:reporter';

export function communityRepo(db: ChalkNotesDB = defaultDb) {
  const published = async (): Promise<Record<ID, PublishedLink>> =>
    ((await db.uiState.get(PUBLISHED))?.value as Record<ID, PublishedLink> | undefined) ?? {};
  return {
    async getProfile(): Promise<LocalProfile | null> {
      return ((await db.uiState.get(PROFILE))?.value as LocalProfile | undefined) ?? null;
    },
    async setProfile(profile: LocalProfile): Promise<void> {
      await db.uiState.put({ key: PROFILE, value: profile });
    },
    /** The profile was deleted: nothing of it stays here, the projects do. */
    async forget(): Promise<void> {
      await db.uiState.bulkDelete([PROFILE, PUBLISHED]);
    },
    published,
    async setPublished(projectId: ID, link: PublishedLink | null): Promise<void> {
      await db.transaction('rw', db.uiState, async () => {
        const { [projectId]: _old, ...rest } = await published();
        await db.uiState.put({ key: PUBLISHED, value: link ? { ...rest, [projectId]: link } : rest });
      });
    },
    /** The public beta was taken down: its project is no longer published. */
    async dropPublished(betaId: ID): Promise<void> {
      const found = Object.entries(await published()).find(([, l]) => l.id === betaId);
      if (found) await this.setPublished(found[0], null);
    },
    /** Tells two people who report apart; the server only sees it hashed with the beta. */
    async reporterId(): Promise<string> {
      const known = (await db.uiState.get(REPORTER))?.value;
      if (typeof known === 'string') return known;
      const id = newId();
      await db.uiState.put({ key: REPORTER, value: id });
      return id;
    },
  };
}

export const communityDb = communityRepo();
