import { Router, Request, Response, NextFunction } from 'express';
import {
  createHazardReport,
  getHazardReports,
  getNearbyReports,
  getHazardReportById,
  updateHazardReport,
  deleteHazardReport,
} from '../controllers/hazardController';
import { authenticate } from '../middleware/auth';
import { isAdmin } from '../middleware/isAdmin';
import { body, validationResult } from 'express-validator';
import { upload, handleUploadError } from '../middleware/upload';

const router = Router();

const validate = (req: Request, res: Response, next: NextFunction) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }
  next();
};

router.get('/', getHazardReports);
// Must be registered before '/:id' so 'nearby' isn't matched as an id.
router.get('/nearby', getNearbyReports);
router.get('/:id', getHazardReportById);

router.use(authenticate);

router.post(
  '/',
  upload.single('image'),
  handleUploadError,
  [
    body('type').isIn(['Oil Spill', 'Debris', 'Pollution', 'Other']).withMessage('Invalid hazard type'),
    body('location').optional().custom((value, { req }) => {
      const locationValue = value || req.body.location;
      if (!locationValue) {
        return true; 
      }
      if (typeof locationValue === 'string') {
        try {
          const parsed = JSON.parse(locationValue);
          if (typeof parsed.lat !== 'number' || typeof parsed.lng !== 'number') {
            throw new Error('Invalid location format');
          }
          if (parsed.lat < -90 || parsed.lat > 90 || parsed.lng < -180 || parsed.lng > 180) {
            throw new Error('Invalid location coordinates');
          }
        } catch (e: any) {
          return true;
        }
      } else if (locationValue && (typeof locationValue.lat !== 'number' || typeof locationValue.lng !== 'number')) {
        return true;
      }
      return true;
    }),
    body('severity').custom((value) => {
      const severity = typeof value === 'string' ? parseInt(value) : value;
      if (isNaN(severity) || severity < 1 || severity > 10) {
        throw new Error('Severity must be between 1 and 10');
      }
      return true;
    }),
    validate,
  ],
  createHazardReport
);

// Mutating an existing report (verify/edit/delete) is an admin-only moderation
// action. Regular users report new hazards via POST above; all report management
// is performed through the admin surface, so these require the admin role.
router.put('/:id', isAdmin, updateHazardReport);
router.delete('/:id', isAdmin, deleteHazardReport);

export default router;

