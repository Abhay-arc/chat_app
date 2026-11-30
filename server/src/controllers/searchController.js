import { store } from '../data/store.js';

export const searchMessages = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || !q.trim()) {
      return res.json({ success: true, messages: [] });
    }

    const messages = await store.searchMessages(req.user._id, q);
    res.json({
      success: true,
      query: q,
      messages,
    });
  } catch (error) {
    next(error);
  }
};
