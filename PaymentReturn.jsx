import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api.js';
import Icon from '../components/Icon.jsx';
import Avatar from '../components/Avatar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { CLINIC_TIMEZONE, VISIT_LABELS, addMinutes, formatDate, nairaFromKobo, timeRange } from '../labels.js';

// Builds a calendar file (.ics) that phones and email apps can add to a calendar.
function calendarFile(appointment, reference) {
  const { date, time, doctor, visitType } = appointment;
  const end = addMinutes(time, doctor?.slotMinutes || 30);
  const stamp = (d, t) => `${d.replaceAll('-', '')}T${t.replace(':', '')}00`;
  const place = visitType === 'video' ? 'Video call' : doctor?.address || '';
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CareBook//Course project//EN', 'BEGIN:VEVENT',
    `UID:${reference}@carebook`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;TZID=${CLINIC_TIMEZONE}:${stamp(date, time)}`,
    `DTEND;TZID=${CLINIC_TIMEZONE}:${stamp(date, end)}`,
    `SUMMARY:Appointment with Dr ${doctor?.name}`,
    `LOCATION:${place.replace(/,/g, '\\,')}`,
    `DESCRIPTION:CareBook booking ${reference}`,
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
}

function Result({ tone, icon, title, children }) {
  return (
    <div className="result card">
      <span className={`result-icon ${tone}`}><Icon name={icon} size={34} /></span>
      <h1>{title}</h1>
      {children}
    </div>
  );
}

// Paystack sends the patient here after checkout. The webhook may already have
// confirmed the booking. If not, this asks the server to check with Paystack.
export default function PaymentReturn() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const reference = params.get('reference') || params.get('trxref');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!reference) return setError('No payment reference was found.');
    apiFetch(`/payments/verify/${encodeURIComponent(reference)}`)
      .then(setResult)
      .catch((err) => setError(err.message));
  }, [reference]);

  if (error) {
    return (
      <Result tone="bad" icon="alert" title="We couldn't check this payment">
        <p className="muted">{error}</p>
        <Link className="btn" to="/patient/appointments">Go to my appointments</Link>
      </Result>
    );
  }
  if (!result) {
    return <Result tone="wait" icon="clock" title="Checking your payment..."><p className="muted">This takes a few seconds. Please don't close this page.</p></Result>;
  }

  const a = result.appointment;
  if (result.status === 'paid' && a) {
    return (
      <Result tone="good" icon="check" title="You're booked">
        <p className="muted">Payment verified. We've emailed your confirmation to {user.email}.</p>
        <div className="booking-details">
          <div className="booking-head">
            <Avatar name={a.doctor?.name} />
            <div className="grow"><strong>Dr {a.doctor?.name}</strong><span className="muted small">{a.doctor?.specialty}</span></div>
            <span className="pill-status green">Confirmed</span>
          </div>
          <ul>
            <li><Icon name="calendar" /> {formatDate(a.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</li>
            <li><Icon name="clock" /> {timeRange(a.time, a.doctor?.slotMinutes)} (Lagos time)</li>
            <li><Icon name={a.visitType === 'video' ? 'video' : 'pin'} /> {a.visitType === 'video' ? 'Video call. Your doctor sends the link before the visit.' : a.doctor?.address || VISIT_LABELS.in_person}</li>
            <li><Icon name="card" /> {nairaFromKobo(result.amount)} paid · Ref <code>{result.reference}</code></li>
          </ul>
        </div>
        <div className="result-actions">
          <a className="btn secondary" href={calendarFile(a, result.reference)} download="carebook-appointment.ics">
            <Icon name="calendar" size={16} /> Add to calendar
          </a>
          <Link className="btn" to="/patient/appointments">Go to my appointments</Link>
        </div>
      </Result>
    );
  }
  if (result.status === 'needs_refund') {
    return (
      <Result tone="warn" icon="refund" title="We received your payment, but the slot had ended">
        <p className="muted">Your booking hold ran out before the payment arrived, so the slot may have gone to someone else. Our team will refund {nairaFromKobo(result.amount)} to your original payment method.</p>
        <div className="result-actions">
          <Link className="btn secondary" to="/doctors">Book another time</Link>
          <Link className="btn" to="/patient">Back to my dashboard</Link>
        </div>
      </Result>
    );
  }
  return (
    <Result tone="bad" icon="x" title="Payment not completed">
      <p className="muted">Paystack hasn't confirmed a payment for this booking. If money did leave your account, the booking confirms itself as soon as Paystack tells us. Otherwise, you can try again from your appointments while the slot is still held.</p>
      <Link className="btn" to="/patient/appointments">Go to my appointments</Link>
    </Result>
  );
}
