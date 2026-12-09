// All appointment dates and times are clinic-local strings like 2027-01-15 and 09:30.
export const clinicTimeZone = () => process.env.CLINIC_TIMEZONE || 'Africa/Lagos';
const zone = clinicTimeZone;

export function clinicNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone(),
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type).value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

// The clinic-local month of a moment in time, e.g. "2026-11".
export function clinicMonth(when = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone(), year: 'numeric', month: '2-digit' }).formatToParts(when);
  return `${parts.find((p) => p.type === 'year').value}-${parts.find((p) => p.type === 'month').value}`;
}

// The last n clinic-local months, oldest first, e.g. ["2026-06", ..., "2026-11"].
export function lastMonths(n, when = new Date()) {
  const [y, m] = clinicMonth(when).split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

export function isValidDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}

export function isPast(date, time) {
  const now = clinicNow();
  return date < now.date || (date === now.date && time <= now.time);
}

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const toHHMM = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

// The time-off entry covering this date, if the doctor is away.
export function timeOffOn(doctor, date) {
  return (doctor.timeOff || []).find((t) => t.start <= date && date <= t.end) || null;
}

// The doctor's slots for a date, based on their weekly availability and time off.
export function generateSlots(doctor, date) {
  if (timeOffOn(doctor, date)) return [];
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const slots = [];
  for (const block of doctor.availability.filter((b) => b.dayOfWeek === day)) {
    for (let m = toMinutes(block.start); m + doctor.slotMinutes <= toMinutes(block.end); m += doctor.slotMinutes) {
      slots.push(toHHMM(m));
    }
  }
  return slots;
}

// The date one day after a clinic-local date.
export function nextDate(date) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
