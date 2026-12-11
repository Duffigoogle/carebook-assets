import crypto from 'node:crypto';
import Payment from '../models/Payment.js';
import Appointment from '../models/Appointment.js';
import Doctor from '../models/Doctor.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { clinicTimeZone, lastMonths } from '../utils/time.js';
import { sendEmail } from '../utils/sendEmail.js';
import {
  initializeTransaction, verifyTransaction, refundTransaction, isValidSignature,
} from '../services/paystack.js';

// POST /api/payments/initialize (patient)
export async function initializePayment(req, res) {
  const appointment = await Appointment.findOne({
    _id: req.body.appointmentId,
    patient: req.user._id,
  }).populate('doctor', 'fee name');
  if (!appointment) throw new ApiError(404, 'Appointment not found');
  if (appointment.status !== 'pending_payment' || appointment.holdExpiresAt <= new Date()) {
    throw new ApiError(400, 'This booking is no longer waiting for payment');
  }

  // The price comes from our database. Anything sent by the browser can be changed.
  const amount = Math.round(appointment.doctor.fee * 100);
  const reference = `cb_${appointment._id}_${crypto.randomBytes(4).toString('hex')}`;
  await Payment.create({
    appointment: appointment._id,
    patient: req.user._id,
    doctor: appointment.doctor._id,
    amount,
    reference,
  });

  const data = await initializeTransaction({
    email: req.user.email,
    amount,
    reference,
    callbackUrl: `${process.env.CLIENT_URL}/payment/return`,
    metadata: { appointmentId: String(appointment._id) },
  });
  res.status(201).json({ authorizationUrl: data.authorization_url, reference });
}

// Used by both the webhook and the return page. Safe to run any number of times.
async function fulfilPayment(reference) {
  const payment = await Payment.findOne({ reference });
  if (!payment) return null;
  if (payment.status !== 'initialized') return payment;

  // Ask Paystack directly, rather than trusting what we were told.
  const verified = await verifyTransaction(reference);
  if (verified.status !== 'success') return payment;
  if (verified.amount !== payment.amount || verified.currency !== 'NGN') {
    console.error(`Payment ${reference} does not match the expected amount or currency`);
    return payment;
  }

  // Only one caller can win this update, even if two webhooks arrive together.
  const claimed = await Payment.findOneAndUpdate(
    { _id: payment._id, status: 'initialized' },
    { status: 'paid', paidAt: new Date() },
    { returnDocument: 'after' },
  );
  if (!claimed) return Payment.findById(payment._id);

  const appointment = await Appointment.findOneAndUpdate(
    { _id: claimed.appointment, status: 'pending_payment' },
    { status: 'confirmed', $unset: { holdExpiresAt: 1 } },
    { returnDocument: 'after' },
  ).populate('doctor', 'name');

  if (!appointment) {
    // The money arrived after the hold ended or the booking was cancelled.
    claimed.status = 'needs_refund';
    await claimed.save();
    return claimed;
  }

  const patient = await User.findById(claimed.patient);
  await sendEmail({
    to: patient.email,
    subject: 'Your appointment is confirmed',
    text: `Payment received: NGN ${(claimed.amount / 100).toLocaleString('en-NG')}\nDoctor: Dr ${appointment.doctor.name}\nDate: ${appointment.date} at ${appointment.time}\nReference: ${claimed.reference}`,
  }).catch((err) => console.error('Receipt email failed:', err.message));
  return claimed;
}

// POST /api/payments/webhook (called by Paystack, not by our users)
export async function handleWebhook(req, res) {
  if (!isValidSignature(req.body, req.headers['x-paystack-signature'])) {
    throw new ApiError(401, 'Invalid signature');
  }
  const event = JSON.parse(req.body.toString('utf8'));
  if (event.event === 'charge.success') {
    await fulfilPayment(event.data.reference);
  }
  // Any 2xx tells Paystack to stop retrying. An error above makes it try again.
  res.sendStatus(200);
}

// GET /api/payments/verify/:reference (the page the patient returns to)
export async function verifyPayment(req, res) {
  const existing = await Payment.findOne({ reference: req.params.reference, patient: req.user._id });
  if (!existing) throw new ApiError(404, 'Payment not found');
  const payment = await fulfilPayment(existing.reference);
  // Details for the confirmation page. Only this patient's own booking is returned.
  const appointment = await Appointment.findById(payment.appointment)
    .select('date time visitType status reason')
    .populate('doctor', 'name specialty address location slotMinutes');
  res.json({
    status: payment.status,
    reference: payment.reference,
    amount: payment.amount,
    paidAt: payment.paidAt,
    appointment,
  });
}

// GET /api/payments/mine (patient's payment history)
export async function myPayments(req, res) {
  const payments = await Payment.find({ patient: req.user._id, status: { $ne: 'initialized' } })
    .sort('-createdAt')
    .populate('appointment', 'date time status')
    .populate('doctor', 'name specialty');
  res.json({ payments });
}

const EARNED = ['paid'];

// Paid totals for each clinic-local month, e.g. { "2026-11": { total, count } }.
// $dateToString turns paidAt into "YYYY-MM" in the clinic's time zone, so a
// payment just after midnight in Lagos counts in the right month.
async function totalsByMonth(match) {
  const rows = await Payment.aggregate([
    { $match: { ...match, status: { $in: EARNED } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$paidAt', timezone: clinicTimeZone() } },
        total: { $sum: '$amount' },
        count: { $sum: 1 },
      },
    },
  ]);
  return Object.fromEntries(rows.map((r) => [r._id, { total: r.total, count: r.count }]));
}

// Turns the months above into a list, filling in months with no payments.
const monthRows = (totals, months) => months.map((month) => ({ month, total: 0, count: 0, ...totals[month] }));
const addUp = (rows) => rows.reduce((sum, r) => ({ total: sum.total + r.total, count: sum.count + r.count }), { total: 0, count: 0 });

// GET /api/payments/earnings (a doctor's own earnings)
export async function myEarnings(req, res) {
  const doctor = await Doctor.findOne({ user: req.user._id }).select('_id');
  if (!doctor) throw new ApiError(404, 'Doctor profile not found');
  const totals = await totalsByMonth({ doctor: doctor._id });
  // The last six months, oldest first, for the earnings chart. Amounts are in kobo.
  const byMonth = monthRows(totals, lastMonths(6));
  res.json({
    ...addUp(Object.values(totals)),
    thisMonth: byMonth[byMonth.length - 1],
    byMonth,
  });
}

// GET /api/payments (admin: every completed transaction)
export async function allPayments(req, res) {
  const payments = await Payment.find({ status: { $ne: 'initialized' } })
    .sort('-createdAt')
    .limit(200)
    .populate('patient', 'name email')
    .populate('doctor', 'name')
    .populate('appointment', 'date time status');
  res.json({ payments });
}

// GET /api/payments/report (admin: revenue overall, by doctor, by specialty and by month)
// All amounts are in kobo.
export async function revenueReport(req, res) {
  // One row per doctor: add up their paid payments, then look up the doctor's
  // name and specialty from the doctors collection.
  const byDoctor = await Payment.aggregate([
    { $match: { status: { $in: EARNED } } },
    { $group: { _id: '$doctor', total: { $sum: '$amount' }, count: { $sum: 1 } } },
    { $lookup: { from: 'doctors', localField: '_id', foreignField: '_id', as: 'doctor' } },
    { $unwind: '$doctor' },
    { $project: { _id: 0, doctorId: '$_id', name: '$doctor.name', specialty: '$doctor.specialty', total: 1, count: 1 } },
    { $sort: { total: -1 } },
  ]);

  // Specialties: add up the doctor rows we already have.
  const specialties = new Map();
  for (const row of byDoctor) {
    const group = specialties.get(row.specialty) || { specialty: row.specialty, total: 0, count: 0 };
    group.total += row.total;
    group.count += row.count;
    specialties.set(row.specialty, group);
  }
  const bySpecialty = [...specialties.values()].sort((a, b) => b.total - a.total);

  const [lastMonth, thisMonth] = monthRows(await totalsByMonth({}), lastMonths(2));
  const refundable = await Payment.countDocuments({ status: 'needs_refund' });
  res.json({ ...addUp(byDoctor), refundable, byDoctor, bySpecialty, thisMonth, lastMonth });
}

// POST /api/payments/:id/refund (admin)
export async function refundPayment(req, res) {
  // Claim the payment first, so a double click can't refund it twice.
  const before = await Payment.findOneAndUpdate(
    { _id: req.params.id, status: { $in: ['paid', 'needs_refund'] } },
    { status: 'refund_pending' },
  );
  if (!before) throw new ApiError(400, 'This payment cannot be refunded');

  try {
    await refundTransaction(before.reference);
  } catch (err) {
    await Payment.updateOne({ _id: before._id }, { status: before.status });
    throw err;
  }
  const payment = await Payment.findByIdAndUpdate(
    before._id,
    { status: 'refunded', refundedAt: new Date() },
    { returnDocument: 'after' },
  );
  // A refunded booking must not stay active.
  await Appointment.updateOne(
    { _id: payment.appointment, status: 'confirmed' },
    { status: 'cancelled' },
  );
  res.json({ payment });
}
