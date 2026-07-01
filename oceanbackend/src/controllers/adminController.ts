import { Request, Response } from 'express';
import HazardReport, { HAZARD_STATUSES, HazardStatus } from '../models/HazardReport';
import User from '../models/User';
import GovernmentAlert from '../models/GovernmentAlert';
import { io } from '../index';

export const getDashboardStats = async (req: Request, res: Response) => {
  try {
    const [
      totalReports,
      pendingReports,
      verifiedReports,
      investigatingReports,
      resolvedReports,
      totalUsers,
      activeUsers,
    ] = await Promise.all([
      HazardReport.countDocuments(),
      HazardReport.countDocuments({ verificationStatus: 'unverified' }),
      HazardReport.countDocuments({ verificationStatus: 'admin-verified' }),
      HazardReport.countDocuments({ status: 'Investigating' }),
      HazardReport.countDocuments({ status: 'Resolved' }),
      User.countDocuments(),
      User.countDocuments({ isActive: true }),
    ]);

    res.json({
      reports: {
        total: totalReports,
        pending: pendingReports,
        verified: verifiedReports,
        investigating: investigatingReports,
        resolved: resolvedReports,
      },
      users: {
        total: totalUsers,
        active: activeUsers,
      },
    });
  } catch (error) {
    console.error('Error getting dashboard stats:', error);
    res.status(500).json({ message: 'Failed to get dashboard stats' });
  }
};

export const getAllReports = async (req: Request, res: Response) => {
  try {
    const { status, type, page = 1, limit = 20 } = req.query;
    const query: any = {};

    if (status) query.verificationStatus = status;
    if (type) query.type = type;

    const reports = await HazardReport.find(query)
      .populate('reportedBy', 'name email')
      .populate('verifiedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip((Number(page) - 1) * Number(limit))
      .limit(Number(limit));

    const total = await HazardReport.countDocuments(query);

    res.json({
      reports,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error('Error getting reports:', error);
    res.status(500).json({ message: 'Failed to get reports' });
  }
};

export const verifyReport = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const adminId = (req as any).user._id;

    const report = await HazardReport.findByIdAndUpdate(
      id,
      {
        $set: {
          verified: true,
          verificationStatus: 'admin-verified',
          verifiedBy: adminId,
          verifiedAt: new Date(),
          status: 'Verified',
        },
        $push: {
          statusHistory: {
            status: 'Verified',
            note: 'Report verified by admin',
            changedBy: adminId,
            changedAt: new Date(),
          },
        },
      },
      { new: true }
    ).populate('reportedBy', 'name email');

    if (!report) {
      return res.status(404).json({ message: 'Report not found' });
    }

    io.emit('hazard-status-updated', { id: report._id, status: report.status });

    res.json({ message: 'Report verified successfully', report });
  } catch (error) {
    console.error('Error verifying report:', error);
    res.status(500).json({ message: 'Failed to verify report' });
  }
};

export const updateReportStatus = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, note } = req.body as { status: HazardStatus; note?: string };
    const adminId = (req as any).user._id;

    if (!HAZARD_STATUSES.includes(status)) {
      return res.status(400).json({
        message: `Invalid status. Must be one of: ${HAZARD_STATUSES.join(', ')}`,
      });
    }

    const report = await HazardReport.findById(id);
    if (!report) {
      return res.status(404).json({ message: 'Report not found' });
    }

    report.status = status;
    report.statusHistory.push({
      status,
      note: (note || '').trim(),
      changedBy: adminId,
      changedAt: new Date(),
    });

    // Keep the verification flags in sync when an admin marks a report Verified.
    if (status === 'Verified' && report.verificationStatus !== 'admin-verified') {
      report.verified = true;
      report.verificationStatus = 'admin-verified';
      report.verifiedBy = adminId;
      report.verifiedAt = new Date();
    }

    await report.save();
    await report.populate('reportedBy', 'name email');
    await report.populate('statusHistory.changedBy', 'name email');

    io.emit('hazard-status-updated', { id: report._id, status: report.status });

    res.json({ message: 'Report status updated successfully', report });
  } catch (error) {
    console.error('Error updating report status:', error);
    res.status(500).json({ message: 'Failed to update report status' });
  }
};

export const declineReport = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const adminId = (req as any).user._id;

    const report = await HazardReport.findById(id).populate('reportedBy', 'name email');

    if (!report) {
      return res.status(404).json({ message: 'Report not found' });
    }

    const reportedUser = report.reportedBy as any;
    const declineReason = reason || 'Report does not meet verification criteria';

    if (reportedUser && reportedUser.email) {
      try {
        const { sendEmail } = await import('../services/emailService');
        await sendEmail(
          reportedUser.email,
          'Hazard Report Declined - OceanGuard',
          `Dear ${reportedUser.name},\n\nYour hazard report has been reviewed and declined.\n\nReport Details:\nType: ${report.type}\nLocation: ${report.location.lat}, ${report.location.lng}\nSeverity: ${report.severity}/10\n\nReason for decline:\n${declineReason}\n\nIf you have any questions, please contact us.\n\nBest regards,\nOceanGuard Team`
        );
        console.log(`Decline notification sent to ${reportedUser.email}`);
      } catch (emailError) {
        console.error('Failed to send decline notification:', emailError);
      }
    }

    await HazardReport.findByIdAndDelete(id);

    res.json({ 
      message: 'Report declined and removed successfully',
      notificationSent: !!reportedUser?.email 
    });
  } catch (error) {
    console.error('Error declining report:', error);
    res.status(500).json({ message: 'Failed to decline report' });
  }
};

export const deleteReport = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const report = await HazardReport.findByIdAndDelete(id);

    if (!report) {
      return res.status(404).json({ message: 'Report not found' });
    }

    res.json({ message: 'Report deleted successfully' });
  } catch (error) {
    console.error('Error deleting report:', error);
    res.status(500).json({ message: 'Failed to delete report' });
  }
};

export const getAllUsers = async (req: Request, res: Response) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    const query: any = {};

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const users = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip((Number(page) - 1) * Number(limit))
      .limit(Number(limit));

    const total = await User.countDocuments(query);

    res.json({
      users,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error('Error getting users:', error);
    res.status(500).json({ message: 'Failed to get users' });
  }
};

export const updateUserRole = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const user = await User.findByIdAndUpdate(
      id,
      { role },
      { new: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ message: 'User role updated successfully', user });
  } catch (error) {
    console.error('Error updating user role:', error);
    res.status(500).json({ message: 'Failed to update user role' });
  }
};

export const toggleUserStatus = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.isActive = !user.isActive;
    await user.save();

    res.json({ 
      message: `User ${user.isActive ? 'activated' : 'suspended'} successfully`, 
      user 
    });
  } catch (error) {
    console.error('Error toggling user status:', error);
    res.status(500).json({ message: 'Failed to update user status' });
  }
};

export const deleteUser = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const user = await User.findByIdAndDelete(id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ message: 'Failed to delete user' });
  }
};

export const createAlert = async (req: Request, res: Response) => {
  try {
    const alertData = req.body;
    const newAlert = new GovernmentAlert(alertData);
    await newAlert.save();

    io.emit('government-alert-created', newAlert);

    res.status(201).json({ message: 'Alert created successfully', alert: newAlert });
  } catch (error) {
    console.error('Error creating alert:', error);
    res.status(500).json({ message: 'Failed to create alert' });
  }
};

export const deleteAlert = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const alert = await GovernmentAlert.findByIdAndDelete(id);

    if (!alert) {
      return res.status(404).json({ message: 'Alert not found' });
    }

    res.json({ message: 'Alert deleted successfully' });
  } catch (error) {
    console.error('Error deleting alert:', error);
    res.status(500).json({ message: 'Failed to delete alert' });
  }
};

