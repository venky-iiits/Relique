import { AuditLog } from '../models/AuditLog.js';

export const auditLog = (action, entityType, getEntityId = (req) => req.params.id) =>
  async (req, res, next) => {
    res.on('finish', async () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        try {
          await AuditLog.create({
            actorId: req.user?._id,
            action,
            entityType,
            entityId: getEntityId(req),
            metadata: {
              body: action === 'bid.place' ? { proxy: Boolean(req.body.proxy) } : req.method !== 'GET' ? req.body : undefined,
              params: req.params,
              query: req.query,
            },
            ip: req.ip,
            userAgent: req.get('user-agent'),
          });
        } catch (err) {
          console.error('Audit log failed:', err.message);
        }
      }
    });
    next();
  };
