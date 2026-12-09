import mongoose from 'mongoose';

export const ACTIVE_STATUSES = ['pending_payment', 'confirmed'];

const appointmentSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // clinic-local date
    time: { type: String, required: true, match: /^\d{2}:\d{2}$/ }, // clinic-local time
    reason: { type: String, default: '', trim: true, maxlength: 500 },
    visitType: { type: String, enum: ['in_person', 'video'], default: 'in_person' },
    status: {
      type: String,
      enum: ['pending_payment', 'confirmed', 'completed', 'cancelled', 'expired'],
      default: 'pending_payment',
    },
    // select: false keeps private notes out of queries unless we ask for them.
    notes: { type: String, default: '', select: false },
    reminderSent: { type: Boolean, default: false },
    holdExpiresAt: { type: Date },
  },
  { timestamps: true },
);

// The database refuses a second active booking for the same doctor and slot.
// Unlike a check in JavaScript, this also holds when two requests arrive together.
// Partial indexes with $in need MongoDB 6.0 or newer (Atlas clusters qualify).
appointmentSchema.index(
  { doctor: 1, date: 1, time: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ACTIVE_STATUSES } } },
);

export default mongoose.model('Appointment', appointmentSchema);
