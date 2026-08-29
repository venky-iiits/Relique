import cron from 'node-cron';
import { Auction } from '../models/Auction.js';
import * as auctionEngine from '../services/auctionEngine.service.js';
import * as notificationService from '../services/notification.service.js';

export function startAuctionJobs() {
  // Every minute: open scheduled auctions and close expired ones
  cron.schedule('* * * * *', async () => {
    try {
      const now = new Date();

      const toOpen = await Auction.find({ state: 'SCHEDULED', startTime: { $lte: now } });
      for (const auction of toOpen) {
        await auctionEngine.openAuction(auction._id);
        console.log(`Auction ${auction._id} opened`);
      }

      const toClose = await Auction.find({
        state: { $in: ['LIVE', 'EXTENDED'] },
        endTime: { $lte: now },
      });
      for (const auction of toClose) {
        await auctionEngine.closeAuction(auction._id);
        console.log(`Auction ${auction._id} closed`);
      }
    } catch (err) {
      console.error('Auction job error:', err.message);
    }
  });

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
        const watchlists = await Watchlist.find({ auctionIds: auction._id });
        for (const wl of watchlists) {
          await notificationService.createNotification({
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
