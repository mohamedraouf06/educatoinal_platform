import "dotenv/config";
import { Redis } from "@upstash/redis";
import { LRUCache } from "lru-cache";

const l1 = new LRUCache({ max: 500, ttl: 5 * 1000 });

const UPSTASH_REDIS_REST_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_REDIS_REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

const redis =
  UPSTASH_REDIS_REST_URL && UPSTASH_REDIS_REST_TOKEN
    ? new Redis({ url: UPSTASH_REDIS_REST_URL, token: UPSTASH_REDIS_REST_TOKEN })
    : null;

export async function cacheGet(key) {
  const l1Value = l1.get(key);
  if (l1Value !== undefined) return l1Value;

  if (!redis) return null;
  try {
    const value = await redis.get(key);
    if (value !== null && value !== undefined) {
      l1.set(key, value);
      return value;
    }
    return null;
  } catch (err) {
    console.warn("⚠️ Redis get failed, falling back to DB:", err.message);
    return null;
  }
}

export async function cacheSet(key, value, ttlSeconds = 60) {
  l1.set(key, value);

  if (!redis) return;
  try {
    await redis.set(key, value, { ex: ttlSeconds });
  } catch (err) {
    console.warn("⚠️ Redis set failed (non-fatal):", err.message);
  }
}

export async function cacheDelPattern(pattern) {
  const regex = new RegExp("^" + pattern.split("*").map(escapeRegex).join(".*") + "$");
  for (const key of l1.keys()) {
    if (regex.test(key)) l1.delete(key);
  }

  if (!redis) return;
  try {
    let cursor = "0";
    const allKeys = [];
    do {
      const [nextCursor, keys] = await redis.scan(cursor, { match: pattern, count: 100 });
      cursor = nextCursor;
      allKeys.push(...keys);
    } while (cursor !== "0");

    if (allKeys.length) await redis.del(...allKeys);
  } catch (err) {
    console.warn("⚠️ Redis invalidation failed (non-fatal):", err.message);
  }
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default redis;
