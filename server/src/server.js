import http from 'http';
import { Server } from 'socket.io';
import app from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { registerAuctionSockets, startCountdownBroadcast } from './sockets/auction.socket.js';
import { startAuctionJobs } from './jobs/auctionJobs.js';

async function start() {
  await connectDB();

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: env.clientUrl, credentials: true },
  });

  registerAuctionSockets(io);
  startCountdownBroadcast(io);
  startAuctionJobs();

  server.listen(env.port, () => {
    console.log(`Relique server running on port ${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
