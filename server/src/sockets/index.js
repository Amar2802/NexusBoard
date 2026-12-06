import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import env from '../config/env.js';
import User from '../models/User.js';
import Board from '../models/Board.js';
import Workspace from '../models/Workspace.js';
import { setIO } from './emitter.js';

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

        const room = `board:${board._id.toString()}`;
        await socket.join(room);

        if (typeof callback === 'function') {
          callback({ ok: true, room });
        }
      } catch {
        if (typeof callback === 'function') {
          callback({ ok: false, error: 'Failed to join board room' });
        }
      }
    });

    socket.on('board:leave', async (boardId, callback) => {
      if (boardId && mongoose.Types.ObjectId.isValid(boardId)) {
        await socket.leave(`board:${boardId}`);
      }
      if (typeof callback === 'function') {
        callback({ ok: true });
      }
    });

    socket.on('disconnect', () => {});
  });

  setIO(io);
  return io;
}
