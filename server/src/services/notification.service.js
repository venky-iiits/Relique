import { Notification } from '../models/Notification.js';

export async function createNotification({ userId, type, title, message, payload }) {
  return Notification.create({ userId, type, title, message, payload });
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

export function notifyOnce(data) {
  const eventKey = `${data.type}:${data.payload.bidId ?? data.payload.auctionId}:${data.userId}`;
  return Notification.updateOne({ eventKey }, { $setOnInsert: data }, { upsert: true });
}
