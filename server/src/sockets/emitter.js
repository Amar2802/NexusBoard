import crypto from 'crypto';

let ioInstance = null;

export function setIO(io) {
  ioInstance = io;
}

export function getIO() {
  return ioInstance;
}

export function emitBoardEvent(boardId, eventName, payload) {
  if (!ioInstance || !boardId) return;
  ioInstance.to(`board:${boardId.toString()}`).emit(eventName, {
    eventId: crypto.randomUUID(),
    emittedAt: new Date().toISOString(),
    ...payload,
  });
}

export function emitUserEvent(userId, eventName, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId.toString()}`).emit(eventName, {
    eventId: crypto.randomUUID(),
    emittedAt: new Date().toISOString(),
    ...payload,
  });
}
