// Words, money and dates shown to people, in one place.

export const VISIT_LABELS = { in_person: 'In person', video: 'Video call' };

export const visitTypesText = (types = []) => types.map((t) => VISIT_LABELS[t] || t).join(' · ');

export const naira = (amount) => `₦${Number(amount).toLocaleString('en-NG')}`;
// Payments are stored in kobo (100 kobo = ₦1), as Paystack expects.
export const nairaFromKobo = (kobo) => naira((kobo || 0) / 100);

export const APPOINTMENT_STATUS = {
  pending_payment: 'Awaiting payment',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
};
export const PAYMENT_STATUS = {
  initialized: 'Started',
  paid: 'Paid',
  needs_refund: 'Needs refund',
  refund_pending: 'Refund pending',
  refunded: 'Refunded',
};

// ---------- Dates ----------
// Appointments are stored as clinic-local text, e.g. date "2026-11-09" and time "14:30".
// The clinic's time zone decides what "today" means, wherever the viewer is.
export const CLINIC_TIMEZONE = import.meta.env.VITE_CLINIC_TIMEZONE || 'Africa/Lagos';

// Today's date and the time now, at the clinic: { date: "2026-11-04", time: "20:55" }
export function clinicNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CLINIC_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type).value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

// A clinic date as a Date object at midnight UTC, so formatting never shifts the day.
const asDay = (date) => new Date(`${date}T00:00:00Z`);

export function addDays(date, days) {
  const d = asDay(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from, to) {
  return Math.round((asDay(to) - asDay(from)) / 86400000);
}

// "Mon, 9 Nov 2026" (or other styles: { weekday: 'long', ... })
export function formatDate(date, options = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!date) return '';
  return asDay(date).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });
}

// "14:30" -> "2:30 PM"
export function formatTime(time) {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

// "14:30" plus 30 minutes -> "15:00"
export function addMinutes(time, minutes) {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// "2:30 PM – 3:00 PM"
export const timeRange = (time, minutes = 30) => `${formatTime(time)} – ${formatTime(addMinutes(time, minutes))}`;

// "today", "tomorrow", "in 5 days", "yesterday", "3 days ago"
export function relativeDay(date) {
  const days = daysBetween(clinicNow().date, date);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

export function greeting() {
  const hour = Number(clinicNow().time.slice(0, 2));
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

// Is this appointment still ahead of us at the clinic?
export function isUpcoming({ date, time }) {
  const now = clinicNow();
  return date > now.date || (date === now.date && time > now.time);
}

// "2026-11" -> "Nov"
export const monthShort = (month) => formatDate(`${month}-01`, { month: 'short' });

// Monday to Sunday of the week a date falls in.
export function weekOf(date) {
  const day = asDay(date).getUTCDay(); // 0 = Sunday
  const monday = addDays(date, day === 0 ? -6 : 1 - day);
  return { start: monday, end: addDays(monday, 6) };
}
