import { Router } from 'express';
import { getLeaderboard } from '../controllers/contributionController';

const router = Router();

// Public: anyone can see who is contributing most to ocean safety.
router.get('/leaderboard', getLeaderboard);

export default router;
