import { Router } from 'express';
import { getRecentActivity } from '../controllers/activityController';

const router = Router();

// Public: recent reports + status changes.
router.get('/', getRecentActivity);

export default router;
