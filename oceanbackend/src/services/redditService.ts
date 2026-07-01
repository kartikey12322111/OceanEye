import axios from 'axios';
import Parser from 'rss-parser';
import { withRetry, StaleCache } from '../utils/retry';

export interface RedditPost {
  title: string;
  text: string;
  author: string;
  subreddit: string;
  score: number;
  num_comments: number;
  created_utc: number;
  permalink: string;
  url: string;
}

const CLIENT_ID = process.env.REDDIT_CLIENT_ID;
const CLIENT_SECRET = process.env.REDDIT_CLIENT_SECRET;

const USER_AGENT =
  process.env.REDDIT_USER_AGENT ||
  'web:oceanguard:v1.0.0 (by /u/oceanguard_app)';

const SUBREDDITS = [
  'environment',
  'ocean',
  'marinebiology',
  'climatechange',
  'pollution',
  'collapse',
];

// 🔥 FIX 1: reduce load
const SUBREDDIT_LIMIT = 2;

// 🔥 FIX 2: global throttle (prevents RSS + OAuth bursts)
let lastFetchTime = 0;
const MIN_INTERVAL = 60 * 1000; // 1 min gap

const postCache = new StaleCache<RedditPost[]>(10 * 60 * 1000);
const CACHE_KEY = 'reddit:posts';

let cachedToken: { token: string; expiresAt: number } | null = null;

/* ---------------- OAuth TOKEN ---------------- */

async function getAppToken(): Promise<string | null> {
  if (!CLIENT_ID || !CLIENT_SECRET) return null;

  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken.token;
  }

  try {
    const res = await withRetry(
      () =>
        axios.post(
          'https://www.reddit.com/api/v1/access_token',
          new URLSearchParams({ grant_type: 'client_credentials' }).toString(),
          {
            auth: { username: CLIENT_ID, password: CLIENT_SECRET },
            headers: {
              'User-Agent': USER_AGENT,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            timeout: 8000,
          }
        ),
      { label: 'Reddit OAuth token', retries: 2 }
    );

    const token = res.data?.access_token;
    const expiresIn = res.data?.expires_in ?? 3600;

    if (!token) return null;

    cachedToken = {
      token,
      expiresAt: Date.now() + (expiresIn - 60) * 1000,
    };

    return token;
  } catch (err: any) {
    console.error('Reddit OAuth token error:', err?.message || err);
    return null;
  }
}

/* ---------------- MAP POST ---------------- */

function mapListingChild(child: any): RedditPost | null {
  const post = child?.data;
  if (!post?.title) return null;

  return {
    title: post.title,
    text: post.selftext || post.title,
    author: post.author ?? '',
    subreddit: post.subreddit ?? '',
    score: typeof post.score === 'number' ? post.score : 0,
    num_comments: typeof post.num_comments === 'number' ? post.num_comments : 0,
    created_utc: post.created_utc ?? Math.floor(Date.now() / 1000),
    permalink: post.permalink
      ? `https://reddit.com${post.permalink}`
      : '',
    url: post.url ?? '',
  };
}

/* ---------------- OAUTH FETCH ---------------- */

async function fetchViaOAuth(token: string): Promise<RedditPost[]> {
  const all: RedditPost[] = [];

  for (const sub of SUBREDDITS.slice(0, SUBREDDIT_LIMIT)) {
    try {
      const res = await withRetry(
        () =>
          axios.get(`https://oauth.reddit.com/r/${sub}/hot`, {
            params: { limit: 25 },
            headers: {
              Authorization: `Bearer ${token}`,
              'User-Agent': USER_AGENT,
            },
            timeout: 8000,
          }),
        { label: `Reddit OAuth r/${sub}`, retries: 2 }
      );

      const children = res.data?.data?.children ?? [];

      for (const child of children) {
        const mapped = mapListingChild(child);
        if (mapped) all.push(mapped);
      }

      // 🔥 FIX 3: increase delay to avoid 429
      await new Promise((r) => setTimeout(r, 1200));
    } catch (err: any) {
      console.error(
        `OAuth fetch failed r/${sub}:`,
        err?.message || err
      );
    }
  }

  return all;
}

/* ---------------- RSS FALLBACK ---------------- */

async function fetchViaRSS(): Promise<RedditPost[]> {
  const parser = new Parser({
    timeout: 10000,
    headers: { 'User-Agent': USER_AGENT },
  });

  const all: RedditPost[] = [];

  for (const sub of SUBREDDITS.slice(0, SUBREDDIT_LIMIT)) {
    try {
      const feed = await parser.parseURL(
        `https://www.reddit.com/r/${sub}/hot/.rss`
      );

      for (const item of feed.items as any[]) {
        if (!item.title) continue;

        const rawText =
          item.contentSnippet || item.content || item.title || '';

        all.push({
          title: item.title,
          text: rawText.replace(/<[^>]*>/g, '').trim(),
          author: (item.author || item.creator || '').replace(/^\/u\//, ''),
          subreddit: sub,
          score: 0,
          num_comments: 0,
          created_utc: item.isoDate
            ? Math.floor(new Date(item.isoDate).getTime() / 1000)
            : Math.floor(Date.now() / 1000),
          permalink: item.link ?? '',
          url: item.link ?? '',
        });
      }

      // 🔥 FIX 4: prevent RSS spam too
      await new Promise((r) => setTimeout(r, 1500));
    } catch (err: any) {
      console.error(
        `RSS fetch failed r/${sub}:`,
        err?.message || err
      );
    }
  }

  return all;
}

/* ---------------- MAIN FUNCTION ---------------- */

export async function fetchRedditPosts(): Promise<RedditPost[]> {
  // CACHE FIRST (VERY IMPORTANT)
  const fresh = postCache.getFresh(CACHE_KEY);
  if (fresh) return fresh;

  // 🔥 FIX 5: global throttle
  const now = Date.now();
  if (now - lastFetchTime < MIN_INTERVAL) {
    return postCache.getStale(CACHE_KEY) ?? [];
  }
  lastFetchTime = now;

  let posts: RedditPost[] = [];

  try {
    const token = await getAppToken();

    if (token) {
      posts = await fetchViaOAuth(token);
    }

    if (posts.length === 0) {
      posts = await fetchViaRSS();
    }
  } catch (err: any) {
    console.error('Reddit fetch error:', err?.message || err);
  }

  if (posts.length > 0) {
    const sorted = posts
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);

    postCache.set(CACHE_KEY, sorted);
    return sorted;
  }

  // fallback
  return postCache.getStale(CACHE_KEY) ?? [];
}