import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { env } from './config/env';
import { connectDatabase } from './config/database';
import { withRetry } from './utils/retry';
import {
  helmetMiddleware,
  corsOptions,
  mongoSanitizeMiddleware,
  apiRateLimiter,
  authRateLimiter,
  cacheControl,
} from './middleware/security';
import { sanitizeBody } from './middleware/sanitize';
import authRoutes from './routes/authRoutes';
import hazardRoutes from './routes/hazardRoutes';
import newsRoutes from './routes/newsRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import userRoutes from './routes/userRoutes';
import socialMediaRoutes from './routes/socialMediaRoutes';
import governmentAlertsRoutes from './routes/governmentAlertsRoutes';
import adminRoutes from './routes/adminRoutes';
import contributionRoutes from './routes/contributionRoutes';
import activityRoutes from './routes/activityRoutes';
import redditRoutes from './routes/redditRoutes';



const app: Application = express();
const httpServer = createServer(app);

// Behind Railway/other proxies, trust the proxy so rate-limiting and secure
// cookies see the real client IP / protocol.
app.set('trust proxy', 1);

export const io = new Server(httpServer, {
  cors: {
    origin: env.allowedOrigins.length > 0 ? env.allowedOrigins : (env.isProduction ? false : '*'),
    methods: ['GET', 'POST'],
    credentials: true
  }
});

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
  });
});

const PORT = env.port;

app.use(helmetMiddleware);
app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(mongoSanitizeMiddleware);
// Strip hostile HTML/script from incoming string fields (stored-XSS defense).
app.use(sanitizeBody);

// Apply a generous global rate limit to the whole API surface.
app.use('/api', apiRateLimiter);

app.use('/uploads', express.static('uploads'));

// Stricter limiter on the authentication routes specifically.
app.use('/api/auth', authRateLimiter, authRoutes);
app.use('/api/hazards', hazardRoutes);
app.use('/api/news', cacheControl(60), newsRoutes);
app.use('/api/analytics', cacheControl(60), analyticsRoutes);
app.use('/api/user', userRoutes);
app.use('/api/social-media', socialMediaRoutes);
app.use('/api/government', cacheControl(120), governmentAlertsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/contributions', contributionRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/reddit', redditRoutes);

app.get('/api/health', (req: Request, res: Response) => {
  res.status(200).json({ message: 'OceanGuard API is running', status: 'healthy' });
});

app.get('/api/geocode/reverse', async (req: Request, res: Response) => {
  try {
    const { lat, lon } = req.query;

    if (!lat || !lon) {
      return res.status(400).json({ error: 'Missing lat or lon parameter' });
    }

    const data = await withRetry(
      async () => {
        // AbortController gives the fetch a hard 8s timeout.
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10&addressdetails=1`,
            {
              headers: {
                'User-Agent': 'OceanGuard/1.0 (https://oceanguard.app)',
                'Accept': 'application/json',
              },
              signal: controller.signal,
            }
          );

          if (!response.ok) {
            const err: any = new Error('Geocoding service error');
            err.response = { status: response.status };
            throw err;
          }

          return await response.json();
        } finally {
          clearTimeout(timeout);
        }
      },
      { label: 'Nominatim geocode', retries: 2, shouldRetry: () => true }
    );

    res.json(data);
  } catch (error) {
    console.error('Geocoding error:', error);
    res.status(502).json({ error: 'Failed to fetch location data' });
  }
});

app.use((req: Request, res: Response) => {
  res.status(404).json({ message: 'Route not found' });
});

app.use((err: any, req: Request, res: Response, next: any) => {
  // CORS rejections surface here: respond 403 rather than a generic 500.
  if (typeof err?.message === 'string' && err.message.startsWith('CORS:')) {
    return res.status(403).json({ message: 'Origin not allowed' });
  }
  console.error(err.stack || err);
  // Never leak internal error details to clients in production.
  res.status(err.status || 500).json({
    message: 'Something went wrong!',
    ...(env.isProduction ? {} : { error: err.message }),
  });
});

const startServer = async () => {
  try {
    await connectDatabase();
    httpServer.listen(PORT, () => {
      console.log("Server is running on ", PORT);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

