import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import env from '../config/env.js';
import User from '../models/User.js';
import Board from '../models/Board.js';
import Workspace from '../models/Workspace.js';
import { setIO } from './emitter.js';

const boardPresence = new Map();

function getRoomUsers(boardId) {
  const roomMap = boardPresence.get(boardId);
  if (!roomMap) return [];
  const uniqueUsers = new Map();
  for (const user of roomMap.values()) {
    uniqueUsers.set(user._id.toString(), {
      _id: user._id.toString(),
      name: user.name,
      avatarColor: user.avatarColor,
    });
  }
  return Array.from(uniqueUsers.values());
}

function addSocketToBoardPresence(boardId, socketId, user) {
  if (!boardPresence.has(boardId)) {
    boardPresence.set(boardId, new Map());
  }
  boardPresence.get(boardId).set(socketId, user);
}

function removeSocketFromBoardPresence(io, boardId, socketId) {
  const roomMap = boardPresence.get(boardId);
  if (!roomMap) return;
  if (roomMap.delete(socketId)) {
    if (roomMap.size === 0) {
      boardPresence.delete(boardId);
    }
    io.to(`board:${boardId}`).emit('board:presence', {
      boardId,
      users: getRoomUsers(boardId),
    });
  }
}

export function initSocketIO(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 25000,
  });

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : null);

      if (!token) {
        return next(new Error('UNAUTHORIZED: Authentication token required'));
      }

      const decoded = jwt.verify(token, env.JWT_SECRET);
      const user = await User.findById(decoded.sub).select('_id name email avatarColor');
      if (!user) {
        return next(new Error('UNAUTHORIZED: User not found'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('UNAUTHORIZED: Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    socket.joinedBoards = new Set();

    socket.on('board:join', async (boardId, callback) => {
      try {
        if (!boardId || !mongoose.Types.ObjectId.isValid(boardId)) {
          if (typeof callback === 'function') {
            callback({ ok: false, error: 'Invalid board ID' });
          }
          return;
        }

        const board = await Board.findById(boardId).select('_id workspace').lean();
        if (!board) {
          if (typeof callback === 'function') {
            callback({ ok: false, error: 'Board not found' });
          }
          return;
        }

        const workspace = await Workspace.findById(board.workspace);
        if (!workspace || !workspace.isMember(socket.user._id)) {
          if (typeof callback === 'function') {
            callback({ ok: false, error: 'Forbidden: Not a workspace member' });
          }
          return;
        }

        const idStr = board._id.toString();
        const room = `board:${idStr}`;
        await socket.join(room);
        socket.joinedBoards.add(idStr);

        addSocketToBoardPresence(idStr, socket.id, socket.user);
        const users = getRoomUsers(idStr);
        io.to(room).emit('board:presence', { boardId: idStr, users });

        if (typeof callback === 'function') {
          callback({ ok: true, room, users });
        }
      } catch {
        if (typeof callback === 'function') {
          callback({ ok: false, error: 'Failed to join board room' });
        }
      }
    });

    socket.on('board:leave', async (boardId, callback) => {
      if (boardId && mongoose.Types.ObjectId.isValid(boardId)) {
        const idStr = boardId.toString();
        await socket.leave(`board:${idStr}`);
        socket.joinedBoards.delete(idStr);
        removeSocketFromBoardPresence(io, idStr, socket.id);
      }
      if (typeof callback === 'function') {
        callback({ ok: true });
      }
    });

    socket.on('task:typing', ({ boardId, taskId, isTyping }) => {
      if (!boardId || !taskId) return;
      const idStr = boardId.toString();
      if (!socket.joinedBoards.has(idStr)) return;
      socket.to(`board:${idStr}`).emit('task:typing', {
        taskId,
        user: {
          _id: socket.user._id.toString(),
          name: socket.user.name,
        },
        isTyping: Boolean(isTyping),
      });
    });

    socket.on('disconnect', () => {
      for (const boardId of socket.joinedBoards) {
        removeSocketFromBoardPresence(io, boardId, socket.id);
      }
      socket.joinedBoards.clear();
    });
  });

  setIO(io);
  return io;
}
