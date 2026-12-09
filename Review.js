import mongoose from 'mongoose';
import Doctor from './Doctor.js';

const reviewSchema = new mongoose.Schema(
  {
    // One review per appointment, so a patient can't review the same visit twice.
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true, unique: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: { validator: Number.isInteger, message: 'Rating must be a whole number from 1 to 5' },
    },
    comment: { type: String, default: '', trim: true, maxlength: 1000 },
  },
  { timestamps: true },
);

reviewSchema.index({ doctor: 1, createdAt: -1 });

// Recalculate a doctor's average from all their reviews, so it never drifts.
reviewSchema.statics.updateDoctorRating = async function updateDoctorRating(doctorId) {
  const reviews = await this.find({ doctor: doctorId }).select('rating').lean();
  const count = reviews.length;
  const total = reviews.reduce((sum, r) => sum + r.rating, 0);
  // Average to one decimal place, e.g. 4.6
  const rating = { average: count ? Math.round((total / count) * 10) / 10 : 0, count };
  await Doctor.updateOne({ _id: doctorId }, { rating });
  return rating;
};

export default mongoose.model('Review', reviewSchema);
