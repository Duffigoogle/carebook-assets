import { Router } from 'express';
import {
  listDoctors, getDoctor, createDoctor, updateDoctor, deleteDoctor,
  getMyProfile,
  updateMyProfile, getSlots, getDoctorReviews,
} from '../controllers/doctorController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

// /me must come before /:id, or Express would treat "me" as an id.
router.get('/me', protect, authorize('doctor'), getMyProfile);
router.put('/me', protect, authorize('doctor'), updateMyProfile);
router.get('/:id/slots', getSlots);
router.get('/:id/reviews', getDoctorReviews);
router.get('/', listDoctors);
router.get('/:id', getDoctor);
router.post('/', protect, authorize('admin'), createDoctor);
router.put('/:id', protect, authorize('admin'), updateDoctor);
router.delete('/:id', protect, authorize('admin'), deleteDoctor);

export default router;
