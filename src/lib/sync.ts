import type { CloudStudyData, StudySet } from '../types';
import { hydrateSet } from './storage';

export function emptyCloudData(): CloudStudyData {
  return { sets: [], tombstones: {} };
}

export function normalizeCloudData(raw: unknown): CloudStudyData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyCloudData();
  const obj = raw as Record<string, unknown>;
  const sets: StudySet[] = [];
  const seen = new Set<string>();
  if (Array.isArray(obj.sets)) {
    for (const item of obj.sets) {
      const set = hydrateSet(item);
      if (set && !seen.has(set.id)) {
        seen.add(set.id);
        sets.push(set);
      }
    }
  }
  const tombstones: Record<string, number> = {};
  if (obj.tombstones && typeof obj.tombstones === 'object' && !Array.isArray(obj.tombstones)) {
    for (const [id, value] of Object.entries(obj.tombstones as Record<string, unknown>)) {
      if (id && typeof value === 'number' && Number.isFinite(value) && value > 0) tombstones[id] = value;
    }
  }
  return { sets, tombstones };
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) out[key] = stableValue(v);
    }
    return out;
  }
  return value;
}

/** JSON stringify with sorted object keys, used for stable comparisons. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(stableValue(value));
}

function compareSets(a: StudySet, b: StudySet): number {
  return b.updatedAt - a.updatedAt || a.id.localeCompare(b.id);
}

function chooseNewer(existing: StudySet, incoming: StudySet): StudySet {
  if (incoming.updatedAt > existing.updatedAt) return incoming;
  if (incoming.updatedAt < existing.updatedAt) return existing;
  // Same millisecond on two devices: pick the same winner regardless of argument order.
  return stableStringify(incoming) >= stableStringify(existing) ? incoming : existing;
}

export function canonicalizeCloudData(data: CloudStudyData): CloudStudyData {
  const sets = [...data.sets].sort(compareSets);
  const entries = Object.entries(data.tombstones)
    .filter(([, value]) => Number.isFinite(value) && value > 0)
    .sort(([a], [b]) => a.localeCompare(b));
  return { sets, tombstones: Object.fromEntries(entries) };
}

export function cloudDataEqual(a: CloudStudyData, b: CloudStudyData): boolean {
  return stableStringify(canonicalizeCloudData(a)) === stableStringify(canonicalizeCloudData(b));
}

const MAX_TOMBSTONES = 400;

/**
 * Last-write-wins merge for study sets plus deletion tombstones.
 * A set modified after its deletion timestamp is treated as intentionally resurrected.
 */
export function mergeCloudData(local: CloudStudyData, cloud: CloudStudyData): CloudStudyData {
  const tombstoneMap = new Map<string, number>();
  for (const source of [cloud.tombstones, local.tombstones]) {
    for (const [id, ts] of Object.entries(source)) {
      if (!id || !Number.isFinite(ts) || ts <= 0) continue;
      tombstoneMap.set(id, Math.max(tombstoneMap.get(id) ?? 0, ts));
    }
  }

  const setMap = new Map<string, StudySet>();
  for (const set of [...cloud.sets, ...local.sets]) {
    const prev = setMap.get(set.id);
    setMap.set(set.id, prev ? chooseNewer(prev, set) : set);
  }

  const sets: StudySet[] = [];
  for (const set of setMap.values()) {
    const deletedAt = tombstoneMap.get(set.id);
    if (deletedAt === undefined) {
      sets.push(set);
    } else if (set.updatedAt > deletedAt) {
      // Edited after deletion on another device: keep the set and drop the stale tombstone.
      tombstoneMap.delete(set.id);
      sets.push(set);
    }
    // Otherwise the tombstone wins and the set stays deleted.
  }

  const tombstones = Object.fromEntries(
    Array.from(tombstoneMap.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, MAX_TOMBSTONES)
      .sort(([a], [b]) => a.localeCompare(b))
  );

  sets.sort(compareSets);
  return { sets, tombstones };
}

export function isEmptyStudySet(set: StudySet): boolean {
  return !set.sources.length && !set.questions.length && !set.notes.length;
}
