import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
  clearOfflineQueue,
} from '../services/offlineQueue';
import api from '../services/api';

vi.mock('../services/api', () => ({
  default: {
    request: vi.fn(),
  },
}));

describe('Offline Queue & Reconnection Sync', () => {
  const boardId = 'board-offline-1';

  beforeEach(() => {
    vi.clearAllMocks();
    clearOfflineQueue(boardId);
  });

  it('queues offline mutations and flushes them on reconnect, reporting conflicts', async () => {
    enqueueOfflineMutation(boardId, {
      method: 'patch',
      url: '/tasks/t1',
      data: { title: 'Offline Edit', expectedVersion: 1 },
    });
    enqueueOfflineMutation(boardId, {
      method: 'patch',
      url: '/tasks/t2/move',
      data: { status: 'done', position: 0, expectedVersion: 1 },
    });

    expect(getOfflineQueue(boardId)).toHaveLength(2);

    api.request
      .mockResolvedValueOnce({ data: { success: true } })
      .mockRejectedValueOnce({ response: { status: 409 } });

    const result = await flushOfflineQueue(boardId);

    expect(result.synced).toBe(1);
    expect(result.conflicts).toBe(1);
    expect(getOfflineQueue(boardId)).toHaveLength(0);
  });
});
