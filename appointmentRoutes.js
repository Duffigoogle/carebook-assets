import { Router } from 'express';
import {
  createAppointment, listAppointments, cancelAppointment, rescheduleAppointment, addVisitNotes, reviewAppointment,
} from '../controllers/appointmentController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.post('/', authorize('patient'), createAppointment);
router.get('/', listAppointments);
router.patch('/:id/cancel', cancelAppointment);
router.patch('/:id/reschedule', authorize('patient'), rescheduleAppointment);
router.patch('/:id/notes', authorize('doctor'), addVisitNotes);
router.post('/:id/review', authorize('patient'), reviewAppointment);

export default router;
