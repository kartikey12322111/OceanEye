import { fetchRedditPosts } from '../services/redditService';
import { Request, Response } from 'express';
export const getRedditPosts = async (req: Request, res: Response) => {
  try {
    const data = await fetchRedditPosts();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch Reddit posts' });
  }
};