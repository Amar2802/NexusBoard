import http from 'http';
import env from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { initSocketIO } from './sockets/index.js';

async function startServer() {
  await connectDB(env.MONGODB_URI);

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketIO(httpServer);

  httpServer.listen(env.PORT, () => {
    console.warn(`Server listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async () => {
    httpServer.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
