import { Request, Response } from 'express';
import HazardReport from '../models/HazardReport';

/**
 * Recent activity feed: a merged, time-ordered stream of new hazard reports and
 * status changes (verifications, investigations, resolutions). Gives users and
 * officials an at-a-glance "what's happening" view without trawling the map.
 */
export const getRecentActivity = async (req: Request, res: Response): Promise<void> => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit), 10) || 25, 100);

    // Newly filed reports.
    const reports = await HazardReport.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('reportedBy', 'name')
      .lean();

    const created = reports.map((r: any) => ({
      kind: 'reported' as const,
      at: r.createdAt,
      reportId: String(r._id),
      reportType: r.type,
      severity: r.severity,
      status: r.status,
      by: (r.reportedBy && r.reportedBy.name) || 'A contributor',
    }));

    // Status changes — exclude the seed "Report submitted" entry so we don't
    // double-count a report's creation as both a "reported" and "status" event.
    const changes = await HazardReport.aggregate([
      { $unwind: '$statusHistory' },
      { $match: { 'statusHistory.note': { $ne: 'Report submitted' } } },
      { $sort: { 'statusHistory.changedAt': -1 } },
      { $limit: limit },
      {
        $project: {
          _id: 0,
          kind: { $literal: 'status' },
          at: '$statusHistory.changedAt',
          reportId: { $toString: '$_id' },
          reportType: '$type',
          severity: '$severity',
          status: '$statusHistory.status',
          note: '$statusHistory.note',
        },
      },
    ]);

    const events = [...created, ...changes]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, limit);

    res.status(200).json({ data: events });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error retrieving activity' });
  }
};
