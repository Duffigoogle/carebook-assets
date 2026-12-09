import Appointment, { ACTIVE_STATUSES } from '../models/Appointment.js';
import { generateSlots, isPast } from '../utils/time.js';

// Every slot the doctor offers on a date, each with a status:
//   open   - can be booked
//   held   - someone is paying for it right now (it may free up again)
//   booked - confirmed
//   past   - the time has gone
// Patients only ever see the status, never who booked a slot.
export async function slotSchedule(doctor, date) {
  const slots = generateSlots(doctor, date);
  if (!slots.length) return [];
  const taken = await Appointment.find({
    doctor: doctor._id,
    date,
    status: { $in: ACTIVE_STATUSES },
  }).select('time status');
  const byTime = new Map(taken.map((a) => [a.time, a.status]));

  return slots.map((time) => {
    const status = byTime.get(time);
    if (status === 'confirmed') return { time, status: 'booked' };
    if (status === 'pending_payment') return { time, status: 'held' };
    if (isPast(date, time)) return { time, status: 'past' };
    return { time, status: 'open' };
  });
}

// For many doctors at once: which of them still have an open slot on this date.
// One database query for all of them, instead of one per doctor.
export async function doctorsWithOpenSlots(doctors, date) {
  const candidates = doctors.filter((d) => generateSlots(d, date).length > 0);
  if (!candidates.length) return [];
  const taken = await Appointment.find({
    doctor: { $in: candidates.map((d) => d._id) },
    date,
    status: { $in: ACTIVE_STATUSES },
  }).select('doctor time');
  const takenKeys = new Set(taken.map((a) => `${a.doctor}|${a.time}`));
  return candidates.filter((d) =>
    generateSlots(d, date).some((t) => !takenKeys.has(`${d._id}|${t}`) && !isPast(date, t)),
  );
}
