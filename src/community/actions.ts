// SPDX-License-Identifier: AGPL-3.0-only
import { cragOf } from '../catalog/place';
import { communityDb, type LocalProfile } from '../db/community';
import { projects } from '../db/projects';
import { requestPersistentStorage } from '../db/storage';
import { uiState } from '../db/uiState';
import { decodeBeta, encodeBeta } from '../features/io/betaLink';
import { activeBeta, getLayer } from '../model/edit';
import { newId } from '../model/id';
import type { Project } from '../model/types';
import { api, COMMUNITY_ON, CommunityError } from './api';
import { newDeviceKey } from './keys';
import { cleanCode, cleanUsername, newRecoveryCode, sha256, type MyBeta, type PublicBeta } from './protocol';

/** What the screens of the community do: server and device together, in the right order. */

export async function createProfile(username: string): Promise<LocalProfile> {
  const key = await newDeviceKey();
  const code = newRecoveryCode();
  const { username: name } = await api.signUp(cleanUsername(username), await sha256(code), key);
  return keep({ username: name, code, key });
}

export async function recoverProfile(username: string, typed: string): Promise<LocalProfile> {
  const key = await newDeviceKey();
  const code = cleanCode(typed);
  const { username: name } = await api.recover(cleanUsername(username), code, key);
  return keep({ username: name, code, key });
}

async function keep(profile: LocalProfile): Promise<LocalProfile> {
  await communityDb.setProfile(profile);
  void requestPersistentStorage();
  return profile;
}

export async function deleteProfile(profile: LocalProfile): Promise<void> {
  await api.deleteMe(profile.key).catch((err: unknown) => {
    // Already gone, from another phone: the same result.
    if (!(err instanceof CommunityError && err.code === 'no-profile')) throw err;
  });
  await communityDb.forget();
}

/** Where a published beta goes on the map: its crag in a catalog, or the point the climber placed. */
export type PublicSpot = { kind: 'crag'; name: string } | { kind: 'pin'; name: string; lat: number; lon: number };

export function spotOf(p: Project): PublicSpot | null {
  const loc = p.meta.location;
  const crag = cragOf(loc);
  if (crag?.lat !== undefined) return { kind: 'crag', name: crag.name };
  if (loc?.lat === undefined || loc.lon === undefined) return null;
  return { kind: 'pin', name: p.meta.crag ?? crag?.name ?? p.meta.area ?? p.meta.name, lat: loc.lat, lon: loc.lon };
}

/** The notes that would become public: on holds and markers of the layers on show. */
export function publicNotes(p: Project): number {
  const beta = activeBeta(p);
  const nodes = getLayer(beta, 'movement').visible ? beta.nodes : [];
  return [...nodes, ...beta.markers.filter((m) => getLayer(beta, m.layer).visible)].filter((i) => i.note?.trim()).length;
}

export const someLayerHidden = (p: Project) => activeBeta(p).layers.some((l) => !l.visible);

/** Publishes the project, or updates the public beta it already has. */
export async function publishProject(profile: LocalProfile, p: Project): Promise<MyBeta> {
  const spot = spotOf(p);
  if (!spot) throw new CommunityError('no-place');
  const payload = await encodeBeta(p);
  const id = (await communityDb.published())[p.id]?.id ?? newId();
  const beta = await api.publish(profile.key, id, payload, spot.kind === 'pin' ? { lat: spot.lat, lon: spot.lon } : undefined);
  await communityDb.setPublished(p.id, { id, payload });
  return beta;
}

export async function takeDown(profile: LocalProfile, betaId: string): Promise<void> {
  await api.remove(profile.key, betaId);
  await communityDb.dropPublished(betaId);
}

const savedKey = (id: string) => `community:${id}`;

/** The project this public beta was saved as on this device, if it is still there. */
export async function savedCopy(betaId: string): Promise<string | undefined> {
  const id = await uiState.getSavedBeta(savedKey(betaId));
  return id && (await projects.exists(id)) ? id : undefined;
}

/** A copy in the climber's own notebook, that keeps saying whose beta it is. */
export async function saveCopy(beta: PublicBeta): Promise<Project> {
  const { project } = await decodeBeta(beta.payload);
  const { place } = beta;
  const location = project.meta.location ?? { refs: [], lat: place.lat, lon: place.lon, coordsFrom: 'map' as const };
  const stored = await projects.importBundle(
    { project: { ...project, meta: { ...project.meta, location }, origin: { betaId: beta.id, author: beta.author, at: new Date().toISOString() } }, assets: {} },
    'replace',
  );
  await uiState.setSavedBeta(savedKey(beta.id), stored.id).catch(() => {});
  return stored;
}

/**
 * Whoever deletes the profile takes the username off the copies others saved, as soon as they open
 * the app online. A name made after the copy belongs to someone else.
 */
export async function forgetGoneAuthors(): Promise<void> {
  if (!COMMUNITY_ON) return;
  const names = await projects.authors();
  if (!names.length) return;
  const alive: Record<string, number> = {};
  for (let i = 0; i < names.length; i += 50) Object.assign(alive, await api.authors(names.slice(i, i + 50)));
  await projects.dropAuthors((author, at) => !(alive[author]! <= Date.parse(at)));
}
