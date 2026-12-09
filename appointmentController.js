import Appointment from '../models/Appointment.js';
import Doctor from '../models/Doctor.js';
import Review from '../models/Review.js';
import { ApiError } from '../utils/ApiError.js';
import { generateSlots, isPast, isValidDate } from '../utils/time.js';
import { expireHolds } from '../jobs/index.js';

// Throws unless this slot is really one the doctor offers and is still ahead.
function assertBookable(doctor, date, time) {
  if (!isValidDate(date)) throw new ApiError(400, 'Use a date in the format YYYY-MM-DD');
  if (!generateSlots(doctor, date).includes(time)) throw new ApiError(400, 'The doctor is not available at that time');
  if (isPast(date, time)) throw new ApiError(400, 'That time has already passed');
}

// Role check says what kind of user this is. Ownership check says it's THEIR record.
async function isOwner(appointment, user) {
  if (user.role === 'patient') return String(appointment.patient) === String(user._id);
  if (user.role === 'doctor') {
    const doctor = await Doctor.findOne({ user: user._id }).select('_id');
    return Boolean(doctor) && String(appointment.doctor) === String(doctor._id);
  }
  return false;
}

async function findOwnedOr404(id, user, { withNotes = false } = {}) {
  const query = Appointment.findById(id);
  if (withNotes) query.select('+notes');
  const appointment = await query;
  // 404, not 403, so outsiders can't discover which appointment ids exist.
  if (!appointment || !(await isOwner(appointment, user))) throw new ApiError(404, 'Appointment not found');
  return appointment;
}

const slotTakenError = (err) => {
  if (err.code === 11000) return new ApiError(409, 'Sorry, that slot has just been taken. Please choose another');
  return err;
};

// POST /api/appointments (patients only)
export async function createAppointment(req, res) {
  const { doctorId, date, time, reason } = req.body;
  const visitType = req.body.visitType || 'in_person';
  const doctor = await Doctor.findOne({ _id: doctorId, approved: true });
  if (!doctor) throw new ApiError(404, 'Doctor not found');
  if (!doctor.visitTypes.includes(visitType)) {
    throw new ApiError(400, visitType === 'video' ? 'This doctor does not offer video visits' : 'This doctor does not offer in-person visits');
  }
  assertBookable(doctor, date, time);
  await expireHolds();
  const minutes = Number(process.env.HOLD_MINUTES) || 15;

  try {
    const appointment = await Appointment.create({
      patient: req.user._id,
      doctor: doctor._id,
      date,
      time,
      reason,
      visitType,
      status: 'pending_payment',
      holdExpiresAt: new Date(Date.now() + minutes * 60 * 1000),
    });
    res.status(201).json({ appointment });
  } catch (err) {
    throw slotTakenError(err);
  }
}

// GET /api/appointments (each role gets a different view)
export async function listAppointments(req, res) {
  let query;
  if (req.user.role === 'patient') {
    query = Appointment.find({ patient: req.user._id }).select('+notes');
  } else if (req.user.role === 'doctor') {
    const doctor = await Doctor.findOne({ user: req.user._id }).select('_id');
    query = Appointment.find({ doctor: doctor?._id }).select('+notes');
  } else {
    query = Appointment.find(); // admins see every booking, but never the notes
  }
  const appointments = await query
    .sort({ date: -1, time: -1 })
    .populate('patient', 'name email')
    .populate('doctor', 'name specialty fee location address slotMinutes');

  // Tell patients which of their visits they have already reviewed.
  if (req.user.role === 'patient') {
    const reviewed = await Review.find({ patient: req.user._id }).select('appointment');
    const ids = new Set(reviewed.map((r) => String(r.appointment)));
    return res.json({
      appointments: appointments.map((a) => ({ ...a.toObject(), reviewed: ids.has(String(a._id)) })),
    });
  }
  res.json({ appointments });
}

// PATCH /api/appointments/:id/cancel
export async function cancelAppointment(req, res) {
  const appointment =
    req.user.role === 'admin'
      ? await Appointment.findById(req.params.id)
      : await findOwnedOr404(req.params.id, req.user);
  if (!appointment) throw new ApiError(404, 'Appointment not found');

  if (!['pending_payment', 'confirmed'].includes(appointment.status)) {
    throw new ApiError(400, `A ${appointment.status} appointment can't be cancelled`);
  }
  appointment.status = 'cancelled';
  await appointment.save();
  res.json({ appointment });
}

// PATCH /api/appointments/:id/reschedule (the patient who booked it)
export async function rescheduleAppointment(req, res) {
  if (req.user.role !== 'patient') throw new ApiError(403, 'Only the patient can reschedule');
  const appointment = await findOwnedOr404(req.params.id, req.user);
  if (appointment.status !== 'confirmed') throw new ApiError(400, 'Only confirmed appointments can be rescheduled');

  const doctor = await Doctor.findById(appointment.doctor);
  const { date, time } = req.body;
  assertBookable(doctor, date, time);
  appointment.date = date;
  appointment.time = time;
  appointment.reminderSent = false;
  try {
    await appointment.save();
  } catch (err) {
    throw slotTakenError(err);
  }
  res.json({ appointment });
}

// PATCH /api/appointments/:id/notes (the doctor for this appointment)
export async function addVisitNotes(req, res) {
  const appointment = await findOwnedOr404(req.params.id, req.user, { withNotes: true });
  if (appointment.status !== 'confirmed' && appointment.status !== 'completed') {
    throw new ApiError(400, 'Notes can only be added to a confirmed or completed appointment');
  }
  if (typeof req.body.notes !== 'string') throw new ApiError(400, 'Notes are required');
  appointment.notes = req.body.notes;
  appointment.status = 'completed';
  await appointment.save();
  res.json({ appointment });
}

// POST /api/appointments/:id/review (the patient, after a completed visit)
export async function reviewAppointment(req, res) {
  const appointment = await findOwnedOr404(req.params.id, req.user);
  if (appointment.status !== 'completed') throw new ApiError(400, 'You can review a visit once it is completed');

  const rating = Number(req.body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new ApiError(400, 'Rating must be a whole number from 1 to 5');
  }
  const comment = typeof req.body.comment === 'string' ? req.body.comment : '';

  let review;
  try {
    review = await Review.create({
      appointment: appointment._id,
      patient: req.user._id,
      doctor: appointment.doctor,
      rating,
      comment,
    });
  } catch (err) {
    if (err.code === 11000) throw new ApiError(409, 'You have already reviewed this visit');
    throw err;
  }
  const doctorRating = await Review.updateDoctorRating(appointment.doctor);
  res.status(201).json({ review, doctorRating });
}
