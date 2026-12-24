// SPDX-License-Identifier: AGPL-3.0-only
import { newId } from './id';
import type { Project } from './types';

/**
 * A copy of the project with fresh IDs for the project, its betas, nodes and markers.
 * Used when an imported file has the same project ID as one already on the device
 * and the user keeps both. The photo reference is left as is: the caller stores the
 * image under its own new ID.
 */
export function cloneWithNewIds(project: Project, name = project.meta.name): Project {
  const betaIds = new Map<string, string>();
  const nodeIds = new Map<string, string>();
  const betas = project.betas.map((b) => {
    const id = newId();
    betaIds.set(b.id, id);
    return {
      ...b,
      id,
      layers: b.layers.map((l) => ({ ...l })),
      nodes: b.nodes.map((n) => {
        const nid = newId();
        nodeIds.set(n.id, nid);
        return { ...n, id: nid, pos: { ...n.pos } };
      }),
      markers: b.markers.map((m) => ({ ...m, id: newId(), pos: { ...m.pos } })),
    };
  });
  return {
    ...project,
    id: newId(),
    meta: { ...project.meta, name },
    background: structuredClone(project.background),
    betas,
    activeBetaId: betaIds.get(project.activeBetaId) ?? betas[0]!.id,
    // Attempts keep pointing at the copied beta and holds.
    sessions: project.sessions.map((s) => ({
      ...s,
      id: newId(),
      ...(s.voiceNotes ? { voiceNotes: s.voiceNotes.map((v) => ({ ...v, id: newId() })) } : {}),
      attempts: s.attempts.map((a) => {
        const node = a.fellAtNodeId && nodeIds.get(a.fellAtNodeId);
        const { fellAtNodeId: _old, ...rest } = a;
        return { ...rest, id: newId(), betaId: betaIds.get(a.betaId) ?? a.betaId, ...(node ? { fellAtNodeId: node } : {}) };
      }),
    })),
  };
}
