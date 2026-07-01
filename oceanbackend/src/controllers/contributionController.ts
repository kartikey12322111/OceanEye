import { Request, Response } from 'express';
import mongoose from 'mongoose';
import HazardReport from '../models/HazardReport';

/**
 * Contribution scoring.
 *
 * Points reward *genuine, acknowledged* contribution rather than raw activity:
 * a base for filing a report, a bonus once authorities verify it, and a further
 * bonus once it is resolved. This keeps the leaderboard from being gamed by
 * spamming low-value reports — impact (verification/resolution) is what pays.
 */
export const POINTS = { base: 10, verified: 15, resolved: 15 } as const;

// Aggregation expression: contribution points for a single report document.
const reportPointsExpr: Record<string, unknown> = {
  $add: [
    POINTS.base,
    { $cond: ['$verified', POINTS.verified, 0] },
    { $cond: [{ $eq: ['$status', 'Resolved'] }, POINTS.resolved, 0] },
  ],
};

export interface ContributionStats {
  points: number;
  totalReports: number;
  verifiedReports: number;
  resolvedReports: number;
  /** Reports an authority acted on (verified OR resolved) — the "acknowledgement". */
  acknowledgedReports: number;
}

interface BadgeDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  earned: (s: ContributionStats) => boolean;
}

// Milestones tied to real outcomes, not vanity metrics.
const BADGE_DEFS: BadgeDef[] = [
  { id: 'first-report', name: 'First Report', description: 'Submitted your first hazard report', icon: '🌊', earned: s => s.totalReports >= 1 },
  { id: 'reporter', name: 'Reporter', description: 'Submitted 10 hazard reports', icon: '📣', earned: s => s.totalReports >= 10 },
  { id: 'sentinel', name: 'Sentinel', description: 'Submitted 25 hazard reports', icon: '🛰️', earned: s => s.totalReports >= 25 },
  { id: 'verified-voice', name: 'Verified Voice', description: 'Had a report verified by authorities', icon: '✅', earned: s => s.verifiedReports >= 1 },
  { id: 'first-responder', name: 'First Responder', description: 'Had a report resolved', icon: '🚑', earned: s => s.resolvedReports >= 1 },
  { id: 'guardian', name: 'Guardian', description: 'Earned 50 contribution points', icon: '🛡️', earned: s => s.points >= 50 },
  { id: 'protector', name: 'Protector', description: 'Earned 150 contribution points', icon: '🏆', earned: s => s.points >= 150 },
];

export const badgesWithStatus = (stats: ContributionStats) =>
  BADGE_DEFS.map(b => ({ id: b.id, name: b.name, description: b.description, icon: b.icon, earned: b.earned(stats) }));

const monthStart = (): Date => {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
};

export interface LeaderboardEntry {
  userId: string;
  name: string;
  points: number;
  reports: number;
  verified: number;
  resolved: number;
  acknowledged: number;
}

/**
 * Contribution totals for every user with >=1 report in the period, sorted by
 * points desc. Anonymous/deleted-author reports are excluded ($ne null + the
 * users $lookup/$unwind drops missing authors).
 */
export async function aggregateContributions(period: 'all' | 'month' = 'all'): Promise<LeaderboardEntry[]> {
  const match: Record<string, unknown> = { reportedBy: { $ne: null } };
  if (period === 'month') match.createdAt = { $gte: monthStart() };

  return HazardReport.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$reportedBy',
        reports: { $sum: 1 },
        verified: { $sum: { $cond: ['$verified', 1, 0] } },
        resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
        acknowledged: { $sum: { $cond: [{ $or: ['$verified', { $eq: ['$status', 'Resolved'] }] }, 1, 0] } },
        points: { $sum: reportPointsExpr },
      },
    },
    { $sort: { points: -1, reports: -1, _id: 1 } },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    { $unwind: '$user' },
    {
      $project: {
        _id: 0,
        userId: { $toString: '$_id' },
        name: '$user.name',
        points: 1,
        reports: 1,
        verified: 1,
        resolved: 1,
        acknowledged: 1,
      },
    },
  ]);
}

/** A single user's contribution stats, badges and all-time rank. */
export async function getUserContribution(userId: string | mongoose.Types.ObjectId) {
  const id = String(userId);
  const ranked = await aggregateContributions('all');
  const index = ranked.findIndex(e => e.userId === id);
  const entry = index >= 0 ? ranked[index] : null;

  const stats: ContributionStats = {
    points: entry?.points || 0,
    totalReports: entry?.reports || 0,
    verifiedReports: entry?.verified || 0,
    resolvedReports: entry?.resolved || 0,
    acknowledgedReports: entry?.acknowledged || 0,
  };

  return {
    ...stats,
    rank: index >= 0 ? index + 1 : null,
    totalContributors: ranked.length,
    badges: badgesWithStatus(stats),
  };
}

// GET /api/contributions/leaderboard?period=all|month&limit=20  (public)
export const getLeaderboard = async (req: Request, res: Response): Promise<void> => {
  try {
    const period = req.query.period === 'month' ? 'month' : 'all';
    const limit = Math.min(parseInt(String(req.query.limit), 10) || 20, 100);

    const ranked = await aggregateContributions(period);
    const entries = ranked.slice(0, limit).map((e, i) => ({ rank: i + 1, ...e }));

    res.status(200).json({
      period,
      totalContributors: ranked.length,
      pointsRules: POINTS,
      data: entries,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error building leaderboard' });
  }
};
