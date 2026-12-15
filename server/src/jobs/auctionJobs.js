import cron from 'node-cron';
import { Auction } from '../models/Auction.js';
import * as auctionEngine from '../services/auctionEngine.service.js';
import * as notificationService from '../services/notification.service.js';

export async function runAuctionCycle() {
  const now = new Date();
  const due = await Auction.find({ $or: [
    { syncPending: true },
    { 'pendingBid._id': { $exists: true } },
    { state: 'SCHEDULED', startTime: { $lte: now } },
    { state: { $in: ['LIVE', 'EXTENDED'] }, endTime: { $lte: now } },
  ] });
  for (const auction of due) {
    try {
      if (auction.pendingBid) await auctionEngine.persistBid(auction);
      if (auction.syncPending) await auctionEngine.syncAuction(auction);
      if (auction.endTime <= now) await auctionEngine.closeAuction(auction.id);
      else if (auction.state === 'SCHEDULED' && auction.startTime <= now) await auctionEngine.openAuction(auction.id);
    } catch (err) {
      console.error('Auction transition failed', auction.id, err.message);
    }
  }
}

export function startAuctionJobs() {
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try { await runAuctionCycle(); }
    catch (err) { console.error('Auction job error:', err.message); }
    finally { running = false; }
  }
  tick();
  cron.schedule('* * * * * *', tick);

  // Every 5 minutes: ending soon notifications
  cron.schedule('*/5 * * * *', async () => {
    try {
      const soon = new Date(Date.now() + 15 * 60 * 1000);
      const endingSoon = await Auction.find({
        state: { $in: ['LIVE', 'EXTENDED'] },
        endTime: { $lte: soon, $gt: new Date() },
      }).populate('listingId', 'title');

      for (const auction of endingSoon) {
        const { Watchlist } = await import('../models/Watchlist.js');
        const watchlists = await Watchlist.find({ $or: [{ auctionIds: auction._id }, { listingIds: auction.listingId?._id }] });
        for (const wl of watchlists) {
          await notificationService.notifyOnce({
            userId: wl.userId,
            type: 'auction_ending',
            title: 'Auction ending soon',
            message: `"${auction.listingId?.title}" ends in less than 15 minutes.`,
            payload: { auctionId: auction._id },
          });
        }
      }
    } catch (err) {
      console.error('Ending soon job error:', err.message);
    }
  });

  console.log('Auction background jobs started');
}
