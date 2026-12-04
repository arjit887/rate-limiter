const redis = require('redis');

class RateLimiter {
  constructor(maxRequests = 5, windowSeconds = 1) {
    this.maxRequests = maxRequests;      // 5 requests
    this.windowSeconds = windowSeconds;   // per 1 second
    this.redisClient = redis.createClient();
    this.redisClient.connect(); // Connect to Redis
  }

  async checkLimit(userId) {
    try {
      const key = `rate_limit:${userId}`;

      // Atomically increment the counter for this user.
      // If the key doesn't exist yet, Redis creates it with value 1.
      const currentCount = await this.redisClient.incr(key);

      if (currentCount === 1) {
        // This is the first request in a new window — set expiry.
        // (Only set TTL on the first increment, so it doesn't get reset every request.)
        await this.redisClient.expire(key, this.windowSeconds);
      }

      // Get remaining TTL to report an accurate reset time
      const ttl = await this.redisClient.ttl(key);

      if (currentCount <= this.maxRequests) {
        return {
          allowed: true,
          remaining: this.maxRequests - currentCount,
          reset: ttl > 0 ? ttl : this.windowSeconds
        };
      } else {
        return {
          allowed: false,
          remaining: 0,
          reset: ttl > 0 ? ttl : this.windowSeconds
        };
      }
    } catch (error) {
      console.error('Rate limiter error:', error);
      // If Redis fails, allow request (fail-open)
      return { allowed: true, remaining: Infinity, reset: this.windowSeconds };
    }
  }
}

module.exports = RateLimiter;