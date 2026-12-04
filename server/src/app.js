import express from 'express';
import { errorMiddleware } from './middleware/error.middleware.js';
import authRoutes from './routes/auth.routes.js';
import campaignRoutes from './routes/campaign.routes.js';
import applicationRoutes from './routes/application.routes.js';
import interviewerRoutes from './routes/interviewer.routes.js';
import roomRoutes from './routes/room.routes.js';
import scheduleRoutes from './routes/schedule.routes.js';
import assessmentRoutes from './routes/assessment.routes.js';
import resultRoutes from './routes/result.routes.js';
import notificationRoutes from './routes/notification.routes.js';

const app = express();

// Unique request id for server-side log correlation (never sent to clients).
app.use((req, res, next) => {
  req.id = `req_${Math.random().toString(36).slice(2, 11)}`;
  next();
});

app.use(express.json({ limit: '1mb' }));

// Health check.
app.get('/health', (_req, res) => {
  res.status(200).json({ success: true, message: 'ClubFlow API is running' });
});

// API routes.
app.use('/api/auth', authRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/interviewers', interviewerRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/campaigns', scheduleRoutes);
app.use('/api/interviews', assessmentRoutes);
app.use('/api/applications', resultRoutes);
app.use('/api/notifications', notificationRoutes);

// 404 for unknown API paths.
app.use('/api', (_req, res) => {
  res.status(404).json({
    success: false,
    message: 'No endpoint matches this method and path',
    error: { code: 'NOT_FOUND' },
  });
});

// Centralized error handler (last).
app.use(errorMiddleware);

export default app;
