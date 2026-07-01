import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import HazardReport from '../models/HazardReport';
import User from '../models/User';
import { getUserContribution } from '../controllers/contributionController';

const router = Router();

// All routes require authentication
router.use(authenticate);

// Get current user's profile
router.get('/profile', async (req: AuthRequest, res: Response) => {
  try {
    const user: any = req.user;
    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }

    // Get user's reports
    const userReports = await HazardReport.find({ reportedBy: user._id })
      .sort({ createdAt: -1 })
      .limit(50);

    const stats = {
      totalReports: userReports.length,
      verifiedReports: userReports.filter(r => r.verified).length,
      avgSeverity: userReports.length > 0
        ? userReports.reduce((sum, r) => sum + r.severity, 0) / userReports.length
        : 0,
    };

    // Contribution points, badges and all-time rank (computed across ALL of the
    // user's reports, so it stays accurate even past the 50-report display cap).
    const contribution = await getUserContribution(user._id);

    res.status(200).json({
      message: 'Profile retrieved successfully',
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone,
        location: user.location,
        createdAt: user.createdAt,
        preferences: user.preferences || { emailAlerts: true, browserAlerts: true, proximityRadiusKm: 10 },
      },
      reports: userReports,
      stats,
      contribution,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error retrieving profile' });
  }
});

// Update current user's profile
router.put('/profile', async (req: AuthRequest, res: Response) => {
  try {
    const user = req.user;
    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }

    const { name, email, phone, location } = req.body;

    // Update fields if provided
    const updates: any = {};
    if (name !== undefined) updates.name = name;
    if (email !== undefined) {
      // Validate email format
      const emailRegex = /^\S+@\S+\.\S+$/;
      if (!emailRegex.test(email)) {
        res.status(400).json({ message: 'Invalid email format' });
        return;
      }
      updates.email = email;
    }
    if (phone !== undefined) {
      // Allow empty string to clear phone
      if (phone === '') {
        updates.phone = undefined;
      } else {
        updates.phone = phone;
      }
    }
    if (location !== undefined) {
      // Validate location format (GeoJSON Point)
      if (location && location.coordinates && Array.isArray(location.coordinates)) {
        if (location.coordinates.length !== 2) {
          res.status(400).json({ message: 'Invalid location format. Expected [lng, lat]' });
          return;
        }
        const [lng, lat] = location.coordinates;
        if (typeof lng !== 'number' || typeof lat !== 'number') {
          res.status(400).json({ message: 'Location coordinates must be numbers' });
          return;
        }
        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
          res.status(400).json({ message: 'Invalid latitude or longitude values' });
          return;
        }
        updates.location = {
          type: 'Point',
          coordinates: [lng, lat]
        };
      } else if (location === null || location === '') {
        // Allow clearing location
        updates.location = undefined;
      }
    }

    // Update user
    const updatedUser: any = await User.findByIdAndUpdate(
      user._id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!updatedUser) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    res.status(200).json({
      message: 'Profile updated successfully',
      user: {
        id: updatedUser._id.toString(),
        name: updatedUser.name,
        email: updatedUser.email,
        phone: updatedUser.phone,
        location: updatedUser.location,
        createdAt: updatedUser.createdAt,
      }
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error updating profile' });
  }
});

// Get current user's bookmarked reports
router.get('/bookmarks', async (req: AuthRequest, res: Response) => {
  try {
    const user: any = req.user;
    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }

    const populated: any = await User.findById(user._id).populate({
      path: 'bookmarks',
      populate: { path: 'reportedBy', select: 'name email' },
    });

    // Filter out any bookmarks whose report was since deleted.
    const bookmarks = (populated?.bookmarks || []).filter(Boolean);

    res.status(200).json({
      bookmarks,
      ids: bookmarks.map((b: any) => b._id.toString()),
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error retrieving bookmarks' });
  }
});

// Bookmark a hazard report
router.post('/bookmarks/:reportId', async (req: AuthRequest, res: Response) => {
  try {
    const user: any = req.user;
    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }

    const { reportId } = req.params;
    const report = await HazardReport.findById(reportId);
    if (!report) {
      res.status(404).json({ message: 'Hazard report not found' });
      return;
    }

    await User.findByIdAndUpdate(user._id, { $addToSet: { bookmarks: report._id } });
    res.status(200).json({ message: 'Bookmark added', reportId });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error adding bookmark' });
  }
});

// Remove a bookmark
router.delete('/bookmarks/:reportId', async (req: AuthRequest, res: Response) => {
  try {
    const user: any = req.user;
    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }

    const { reportId } = req.params;
    await User.findByIdAndUpdate(user._id, { $pull: { bookmarks: reportId } });
    res.status(200).json({ message: 'Bookmark removed', reportId });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error removing bookmark' });
  }
});

// Update notification / alert preferences
router.put('/settings', async (req: AuthRequest, res: Response) => {
  try {
    const user = req.user;
    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }
    const { emailAlerts, browserAlerts, proximityRadiusKm } = req.body;
    const updates: any = {};
    if (typeof emailAlerts === 'boolean') updates['preferences.emailAlerts'] = emailAlerts;
    if (typeof browserAlerts === 'boolean') updates['preferences.browserAlerts'] = browserAlerts;
    if (typeof proximityRadiusKm === 'number' && !isNaN(proximityRadiusKm)) {
      updates['preferences.proximityRadiusKm'] = Math.max(1, Math.min(500, Math.round(proximityRadiusKm)));
    }

    const updated: any = await User.findByIdAndUpdate(user._id, { $set: updates }, { new: true });
    res.status(200).json({
      message: 'Settings updated successfully',
      preferences: updated?.preferences || { emailAlerts: true, browserAlerts: true, proximityRadiusKm: 10 },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error updating settings' });
  }
});

// Change password (requires the current password)
router.put('/password', async (req: AuthRequest, res: Response) => {
  try {
    const authUser = req.user;
    if (!authUser) {
      res.status(401).json({ message: 'User not found' });
      return;
    }
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      res.status(400).json({ message: 'Current and new password are required' });
      return;
    }
    // Mirror the signup password policy.
    const pattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{6,}$/;
    if (!pattern.test(newPassword)) {
      res.status(400).json({ message: 'Password must contain at least 1 uppercase, 1 lowercase, 1 number, and 1 special character' });
      return;
    }

    // req.user was loaded without the password — re-fetch with it.
    const user: any = await User.findById(authUser._id).select('+password');
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    const valid = await user.comparePassword(currentPassword);
    if (!valid) {
      res.status(401).json({ message: 'Current password is incorrect' });
      return;
    }

    user.password = newPassword; // pre-save hook hashes it
    await user.save();
    res.status(200).json({ message: 'Password updated successfully' });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error updating password' });
  }
});

export default router;

