import { Watchlist } from '../models/Watchlist.js';
import { Notification } from '../models/Notification.js';

let io;
export function setNotificationSocket(server) {
  io = server;
}

function refreshInbox(userId, type) {
  io?.to(`user:${userId}`).emit('notification:new', { type });
}

export async function createNotification({ userId, type, title, message, payload }) {
  const saved = await Notification.create({ userId, type, title, message, payload });
  refreshInbox(userId, type);
  return saved;
}

export async function getUserNotifications(userId, { unreadOnly = false, limit = 50 } = {}) {
  const filter = { userId };
  if (unreadOnly) filter.read = false;
  return Notification.find(filter).sort({ createdAt: -1 }).limit(limit);
}

export async function markAsRead(notificationId, userId) {
  return Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { read: true },
    { new: true }
  );
}

export async function markAllAsRead(userId) {
  return Notification.updateMany({ userId, read: false }, { read: true });
}

export async function getUnreadCount(userId) {
  return Notification.countDocuments({ userId, read: false });
}

export async function notifyOnce(data) {
  const eventKey = `${data.type}:${data.payload.bidId ?? data.payload.auctionId}:${data.userId}`;
  const result = await Notification.updateOne({ eventKey }, { $setOnInsert: { ...data, createdAt: new Date(), updatedAt: new Date() } }, { upsert: true, timestamps: false });
  if (result.upsertedCount) refreshInbox(data.userId, data.type);
  return result;
}

export async function notifyWatchers(auction, type) {
  if (!auction.listingId?._id) return;
  const watchers = await Watchlist.find({ $or: [
    { auctionIds: auction._id }, { listingIds: auction.listingId._id },
  ] }).select('userId');
  const opening = type === 'auction_open';
  for (const { userId } of watchers) {
    await notifyOnce({
      userId, type, title: opening ? 'Bidding is open' : 'Auction ending soon',
      message: opening ? `Bidding is open for “${auction.listingId.title}”.` :
        `“${auction.listingId.title}” has 15 minutes or less remaining. Check the room for the latest deadline.`,
      payload: { auctionId: auction._id, listingId: auction.listingId._id },
    });
  }
}
