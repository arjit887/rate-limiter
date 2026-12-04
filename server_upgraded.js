const express = require('express');
const path = require('path');
const RateLimiter = require('./rateLimiter');

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Create rate limiter: 5 requests per 1 second
const rateLimiter = new RateLimiter(5, 1);

// Store request history (in-memory, for demo)
const requestHistory = {};

// ═══════════════════════════════════════════════════════════════════════════
// SERVE STATIC FILES (HTML, CSS, JavaScript)
// ═══════════════════════════════════════════════════════════════════════════

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ═══════════════════════════════════════════════════════════════════════════
// API ENDPOINTS FOR FRONTEND
// ═══════════════════════════════════════════════════════════════════════════

/**
 * POST /api/test-request
 * Test the rate limiter with a user ID
 * 
 * Request body:
 * {
 *   "userId": "user123"
 * }
 * 
 * Response:
 * {
 *   "allowed": true/false,
 *   "remaining": 4,
 *   "reset": 1,
 *   "message": "Request allowed",
 *   "timestamp": "2025-06-15T10:30:00.123Z"
 * }
 */
app.post('/api/test-request', async (req, res) => {
  try {
    const { userId } = req.body;
    
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    // Check rate limit
    const result = await rateLimiter.checkLimit(userId);

    // Initialize history for this user if needed
    if (!requestHistory[userId]) {
      requestHistory[userId] = [];
    }

    // Add to history
    const requestRecord = {
      timestamp: new Date().toISOString(),
      allowed: result.allowed,
      remaining: result.remaining,
      reset: result.reset
    };
    requestHistory[userId].push(requestRecord);

    // Keep only last 20 requests
    if (requestHistory[userId].length > 20) {
      requestHistory[userId].shift();
    }

    // Log
    const status = result.allowed ? '✅ ALLOWED' : '❌ BLOCKED';
    console.log(`${status} - ${userId} - Remaining: ${result.remaining}`);

    // Return response
    res.json({
      allowed: result.allowed,
      remaining: result.remaining,
      reset: result.reset,
      message: result.allowed 
        ? `✅ Request allowed! (${result.remaining} remaining)`
        : `❌ Rate limit exceeded. Retry in ${result.reset}s`,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/status/:userId
 * Get rate limit status for a user
 */
app.get('/api/status/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const result = await rateLimiter.checkLimit(userId);

    res.json({
      userId,
      maxRequests: 5,
      window: '1 second',
      remaining: result.remaining,
      resetIn: result.reset,
      status: result.allowed ? 'OK' : 'RATE_LIMITED',
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/history/:userId
 * Get request history for a user
 */
app.get('/api/history/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const history = requestHistory[userId] || [];

    res.json({
      userId,
      history,
      count: history.length
    });

  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/reset/:userId
 * Reset rate limit for a user (admin endpoint)
 */
app.post('/api/reset/:userId', (req, res) => {
  try {
    const { userId } = req.params;

    // Clear history for this user
    if (requestHistory[userId]) {
      delete requestHistory[userId];
    }

    console.log(`🔄 Reset rate limit for ${userId}`);

    res.json({
      message: `Rate limit reset for ${userId}`,
      userId,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/stats
 * Get overall statistics
 */
app.get('/api/stats', (req, res) => {
  try {
    const totalRequests = Object.values(requestHistory).reduce((sum, arr) => sum + arr.length, 0);
    const totalUsers = Object.keys(requestHistory).length;
    const allowedRequests = Object.values(requestHistory).flat().filter(r => r.allowed).length;
    const blockedRequests = totalRequests - allowedRequests;

    res.json({
      totalRequests,
      totalUsers,
      allowedRequests,
      blockedRequests,
      blockRate: totalRequests > 0 ? ((blockedRequests / totalRequests) * 100).toFixed(2) + '%' : '0%',
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ORIGINAL ENDPOINTS (Keep for compatibility)
// ═══════════════════════════════════════════════════════════════════════════

// Middleware: Apply rate limiting to all requests to /api/data
app.use('/api/data', async (req, res, next) => {
  const userId = req.get('user-id') || req.ip;
  const result = await rateLimiter.checkLimit(userId);

  res.set('X-RateLimit-Limit', '5');
  res.set('X-RateLimit-Remaining', result.remaining);
  res.set('X-RateLimit-Reset', result.reset);

  if (!result.allowed) {
    return res.status(429).json({
      error: 'Too Many Requests',
      message: 'Rate limit exceeded. You have made too many requests.',
      retryAfter: result.reset,
      limit: 5,
      window: '1 second'
    });
  }

  console.log(`✅ Request allowed for ${userId} - Remaining: ${result.remaining}`);
  next();
});

app.get('/api/data', (req, res) => {
  res.json({
    message: 'Success!',
    timestamp: new Date().toISOString(),
    data: [6, 2, 3, 4, 5]
  });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK' });
});

// ═══════════════════════════════════════════════════════════════════════════
// START SERVER
// ═══════════════════════════════════════════════════════════════════════════

app.listen(PORT, () => {
  console.log('\n');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║         Rate Limiter Service - UPGRADED VERSION            ║');
  console.log('╠════════════════════════════════════════════════════════════╣');
  console.log(`║ 🚀 Server running on: http://localhost:${PORT}                    ║`);
  console.log('║ 📊 Web Dashboard: http://localhost:3000                   ║');
  console.log('║ ⚙️  Rate Limit: 5 requests per second                    ║');
  console.log('║                                                            ║');
  console.log('║ 📚 API Endpoints:                                          ║');
  console.log('║    POST   /api/test-request    - Test rate limiter       ║');
  console.log('║    GET    /api/status/:userId  - Get user status         ║');
  console.log('║    GET    /api/history/:userId - Get request history     ║');
  console.log('║    GET    /api/stats           - Get overall stats       ║');
  console.log('║    POST   /api/reset/:userId   - Reset user limit        ║');
  console.log('║                                                            ║');
  console.log('║ 🧪 Test: Open http://localhost:3000 in browser           ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('\n');
});
