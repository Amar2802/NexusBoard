import api from './api';

const STORAGE_PREFIX = 'nexusboard_offline_queue:';

export function getOfflineQueue(boardId) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${boardId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineMutation(boardId, mutation) {
  try {
    const current = getOfflineQueue(boardId);
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      ...mutation,
    };
    localStorage.setItem(`${STORAGE_PREFIX}${boardId}`, JSON.stringify([...current, entry]));
    return entry;
  } catch {
    return null;
  }
}

export function clearOfflineQueue(boardId) {
  try {
    localStorage.removeItem(`${STORAGE_PREFIX}${boardId}`);
  } catch {
    // Ignore storage errors
  }
}

export async function flushOfflineQueue(boardId) {
  const queue = getOfflineQueue(boardId);
  if (queue.length === 0) return { synced: 0, conflicts: 0 };

  let synced = 0;
  let conflicts = 0;
  const remaining = [];

  for (let i = 0; i < queue.length; i += 1) {
    const item = queue[i];
    try {
      await api.request({
        method: item.method,
        url: item.url,
        data: item.data,
      });
      synced += 1;
    } catch (err) {
      if (!err.response) {
        // Still offline: keep this and subsequent items queued
        remaining.push(...queue.slice(i));
        break;
      }
      if (err.response.status === 409) {
        conflicts += 1;
      }
    }
  }

  try {
    if (remaining.length > 0) {
      localStorage.setItem(`${STORAGE_PREFIX}${boardId}`, JSON.stringify(remaining));
    } else {
      localStorage.removeItem(`${STORAGE_PREFIX}${boardId}`);
    }
  } catch {
    // Ignore storage errors
  }

  return { synced, conflicts };
}
