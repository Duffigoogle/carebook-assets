import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    amount: { type: Number, required: true, min: 0 }, // in kobo, as Paystack expects
    reference: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['initialized', 'paid', 'needs_refund', 'refund_pending', 'refunded'],
      default: 'initialized',
    },
    paidAt: Date,
    refundedAt: Date,
  },
  { timestamps: true },
);

export default mongoose.model('Payment', paymentSchema);
