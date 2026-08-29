import { body } from 'express-validator';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ProvenanceRecord } from '../models/ProvenanceRecord.js';
import { AppError } from '../utils/AppError.js';

export const getProvenance = asyncHandler(async (req, res) => {
  const record = await ProvenanceRecord.findOne({ listingId: req.params.listingId })
    .populate('events.documentRefs');
  res.json({ success: true, record: record || { events: [] } });
});

export const upsertProvenance = asyncHandler(async (req, res) => {
  const { events, summary } = req.body;
  const record = await ProvenanceRecord.findOneAndUpdate(
    { listingId: req.params.listingId },
    { events, summary, createdBy: req.user._id },
    { upsert: true, new: true }
  );
  res.json({ success: true, record });
});

export const addProvenanceEvent = asyncHandler(async (req, res) => {
  const record = await ProvenanceRecord.findOneAndUpdate(
    { listingId: req.params.listingId },
    { $push: { events: req.body }, $setOnInsert: { createdBy: req.user._id } },
    { upsert: true, new: true }
  );
  res.json({ success: true, record });
});

export const provenanceValidation = [
  body('date').isISO8601(),
  body('owner').notEmpty(),
];
