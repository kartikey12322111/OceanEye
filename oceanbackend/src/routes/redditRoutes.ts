import { Router } from 'express';
import { getRedditPosts } from '../controllers/redditController';

const router = Router();

router.get('/', getRedditPosts);

export default router;