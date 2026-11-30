import express from 'express';
import { authenticate } from '../middlewares/auth.js';
import { callSignals } from '../data/callSignals.js';

const router = express.Router();

router.use(authenticate);

// Push a 1-on-1 call signaling event for a target user (works across serverless regions)
router.post('/signal', async (req, res, next) => {
  try {
    const { signalId, type, targetUserId, data } = req.body;
    if (!signalId || !type || !targetUserId) {
      return res.status(400).json({
        success: false,
        message: 'signalId, type, and targetUserId are required',
      });
    }

    await callSignals.pushSignal(targetUserId, {
      signalId,
      type,
      fromUserId: req.user._id,
      fromUserName: req.user.name,
      fromAvatar: req.user.avatarUrl || '',
      data: data || {},
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Poll pending call signaling events addressed to the authenticated user
router.get('/signals', async (req, res, next) => {
  try {
    const etag = typeof req.query.etag === 'string' ? req.query.etag : '';
    const result = await callSignals.getSignals(req.user._id, etag);
    res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
