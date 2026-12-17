import { createClient } from 'redis';

const memoryCache = new Map();
const MAX_MEMORY_ENTRIES = 5000;
const redisUrl = process.env.REDIS_URL;

const rawClient = redisUrl
  ? createClient({
      url: redisUrl,
      socket: { connectTimeout: 2000, reconnectStrategy: false },
    })
  : null;

if (rawClient) {
  rawClient.on('error', (err) => console.warn('Redis warning:', err.message));
}

function pruneMemoryCacheIfNeeded() {
  if (memoryCache.size < MAX_MEMORY_ENTRIES) return;
  const now = Date.now();
  for (const [k, entry] of memoryCache.entries()) {
    if (now > entry.expiresAt) {
      memoryCache.delete(k);
    }
  }
  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
}

export const redis = {
  get isOpen() {
    return Boolean(rawClient?.isOpen);
  },
  async ping() {
    if (rawClient?.isOpen) return rawClient.ping();
    return 'PONG_MEM';
  },
  async get(key) {
    if (rawClient?.isOpen) return rawClient.get(key);
    const entry = memoryCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      memoryCache.delete(key);
      return null;
    }
    return entry.value;
  },
  async setEx(key, ttlSec, value) {
    if (rawClient?.isOpen) return rawClient.setEx(key, ttlSec, value);
    pruneMemoryCacheIfNeeded();
    memoryCache.set(key, { value, expiresAt: Date.now() + ttlSec * 1000 });
  },
  async incrWithExpire(key, ttlSec) {
    if (rawClient?.isOpen) {
      const count = await rawClient.incr(key);
      if (count === 1) {
        await rawClient.expire(key, ttlSec);
      }
      return count;
    }

    pruneMemoryCacheIfNeeded();
    const now = Date.now();
    const entry = memoryCache.get(key);
    if (!entry || now > entry.expiresAt) {
      memoryCache.set(key, { value: '1', expiresAt: now + ttlSec * 1000 });
      return 1;
    }
    const nextCount = Number(entry.value || 0) + 1;
    entry.value = String(nextCount);
    return nextCount;
  },
};

export async function connectRedis() {
  if (!rawClient) return;
  try {
    if (!rawClient.isOpen) await rawClient.connect();
  } catch (err) {
    console.warn('Redis unavailable, falling back to memory cache:', err.message);
  }
}
