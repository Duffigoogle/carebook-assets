import cron from 'node-cron';
import Appointment from '../models/Appointment.js';
import { sendEmail } from '../utils/sendEmail.js';
import { clinicNow, nextDate } from '../utils/time.js';

// Release slots whose payment window has passed.
export async function expireHolds() {
  const result = await Appointment.updateMany(
    { status: 'pending_payment', holdExpiresAt: { $lte: new Date() } },
    { status: 'expired' },
  );
  return result.modifiedCount;
}

// Email patients about tomorrow's appointments, once each.
export async function sendReminders() {
  const tomorrow = nextDate(clinicNow().date);
  const appointments = await Appointment.find({ date: tomorrow, status: 'confirmed', reminderSent: false })
    .populate('patient', 'name email')
    .populate('doctor', 'name');
  for (const a of appointments) {
    await sendEmail({
      to: a.patient.email,
      subject: 'Your appointment is tomorrow',
      text: `Hello ${a.patient.name}, you will see Dr ${a.doctor.name} on ${a.date} at ${a.time}.`,
    });
    a.reminderSent = true;
    await a.save();
  }
  return appointments.length;
}

export function startJobs() {
  cron.schedule('* * * * *', () => expireHolds().catch(console.error));
  cron.schedule('0 * * * *', () => sendReminders().catch(console.error));
}
