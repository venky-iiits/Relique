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

  const checkAlerts = () => sendEndingAlerts().catch(err => console.error('Ending alerts failed', err.message));
  checkAlerts();
  cron.schedule('*/30 * * * * *', checkAlerts);

  console.log('Auction background jobs started');
}

export async function sendEndingAlerts() {
  const now = new Date();
  const ending = await Auction.find({
    state: { $in: ['LIVE', 'EXTENDED'] },
    endTime: { $lte: new Date(now.getTime() + 15 * 60000), $gt: now },
  }).populate('listingId', 'title');
  for (const auction of ending) await notificationService.notifyWatchers(auction, 'auction_ending');
}
