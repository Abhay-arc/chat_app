import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';

export const setupRedisAdapter = async (io) => {
  const redisUrl = (process.env.REDIS_URL || process.env.KV_URL || '').trim();

  if (!redisUrl) {
    console.log('[Redis] REDIS_URL not configured. Using standard Socket.io in-memory adapter.');
    console.log('[Redis] For horizontal scaling across multiple instances, set REDIS_URL=redis://... in server/.env');
    return false;
  }

  try {
    const maskedUrl = redisUrl.replace(/\/\/([^@]+)@/, '//****@');
    console.log(`[Redis] Connecting pub/sub clients to Redis at: ${maskedUrl}...`);
    const pubClient = createClient({ url: redisUrl });
    const subClient = pubClient.duplicate();

    pubClient.on('error', (err) => console.error('[Redis Pub Client Error]', err));
    subClient.on('error', (err) => console.error('[Redis Sub Client Error]', err));

    await Promise.all([pubClient.connect(), subClient.connect()]);

    io.adapter(createAdapter(pubClient, subClient));
    console.log('[Redis] Socket.io Redis Adapter enabled! Multi-instance horizontal scaling ready. 🚀');
    return true;
  } catch (err) {
    console.warn(`[Redis] Failed to connect to Redis (${err.message}). Defaulting to standard memory adapter.`);
    return false;
  }
};
