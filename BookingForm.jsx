import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import SlotPicker from './SlotPicker.jsx';
import Icon from './Icon.jsx';
import { VISIT_LABELS, addDays, clinicNow, formatDate, formatTime, naira } from '../labels.js';

// The next days the doctor works, from their weekly availability (looking up to 3 weeks ahead).
function workingDays(doctor, count = 6) {
  const blocks = doctor.availability || [];
  const now = clinicNow();
  const result = [];
  for (let i = 0; i < 21 && result.length < count; i += 1) {
    const date = addDays(now.date, i);
    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    const todays = blocks.filter((b) => b.dayOfWeek === day);
    // Leave today out once the doctor's last hours have ended.
    const over = i === 0 && todays.every((b) => b.end <= now.time);
    if (todays.length && !over) result.push(date);
  }
  return result;
}

export default function BookingForm({ doctor }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const days = workingDays(doctor);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');
  const [visitType, setVisitType] = useState(doctor.visitTypes?.[0] || 'in_person');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const header = (
    <div className="book-head">
      <h2>Book an appointment</h2>
      <div className="doctor-fee"><strong>{naira(doctor.fee)}</strong><span className="muted small">{doctor.slotMinutes}-minute consultation</span></div>
    </div>
  );

  if (!user || user.role !== 'patient') {
    return (
      <div className="card booking-card" id="book">
        {header}
        {!user ? (
          <>
            <p className="muted">Log in or create a patient account to choose a time.</p>
            <button type="button" className="btn btn-block" onClick={() => navigate('/login', { state: { from: `/doctors/${doctor._id}` } })}>Log in to book</button>
          </>
        ) : <p className="muted">Only patient accounts can book appointments.</p>}
      </div>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!time) return setError('Please choose a time.');
    setSaving(true);
    setError('');
    try {
      const { appointment } = await apiFetch('/appointments', {
        method: 'POST',
        body: { doctorId: doctor._id, date, time, reason, visitType },
      });
      // The slot is now held. Send the patient to Paystack's secure checkout.
      const { authorizationUrl } = await apiFetch('/payments/initialize', {
        method: 'POST',
        body: { appointmentId: appointment._id },
      });
      window.location.assign(authorizationUrl);
    } catch (err) {
      setError(err.message);
      setTime('');
      setSaving(false);
    }
  }

  const pickDate = (value) => { setDate(value); setTime(''); };
  const otherDate = date && !days.includes(date);

  return (
    <form className="card booking-card" id="book" onSubmit={handleSubmit}>
      {header}
      {doctor.visitTypes?.length > 1 && (
        <div className="segmented full" role="radiogroup" aria-label="Visit type">
          {doctor.visitTypes.map((type) => (
            <button type="button" role="radio" key={type} aria-checked={visitType === type} className={visitType === type ? 'on' : ''} onClick={() => setVisitType(type)}>
              <Icon name={type === 'video' ? 'video' : 'user'} size={16} /> {VISIT_LABELS[type]}
            </button>
          ))}
        </div>
      )}
      {doctor.visitTypes?.length === 1 && <p className="small muted">{VISIT_LABELS[visitType]} only</p>}

      <div className="row between day-head">
        <strong className="small">Choose a day</strong>
        <span className="small muted">Times in Lagos time</span>
      </div>
      {days.length > 0 ? (
        <div className="day-chips" role="group" aria-label="Day">
          {days.map((d) => (
            <button type="button" key={d} className={date === d ? 'on' : ''} aria-pressed={date === d} onClick={() => pickDate(d)}>
              <span>{formatDate(d, { weekday: 'short' })}</span>
              <strong>{formatDate(d, { day: 'numeric' })}</strong>
              <span>{formatDate(d, { month: 'short' })}</span>
            </button>
          ))}
        </div>
      ) : <p className="muted small">This doctor hasn't set their working hours yet.</p>}
      <label className="field other-date">
        <span className="small">Or pick another date</span>
        <input type="date" min={clinicNow().date} value={otherDate ? date : ''} onChange={(e) => pickDate(e.target.value)} />
      </label>

      <div className="field">
        <strong className="small">Choose a time</strong>
        <SlotPicker doctorId={doctor._id} date={date} value={time} onChange={setTime} />
      </div>
      <label className="field">Reason for visit (optional)
        <textarea rows="3" maxLength="500" value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {date && time && (
        <p className="booking-summary small">
          <span>{formatDate(date)} · {formatTime(time)} · {VISIT_LABELS[visitType]}</span>
          <strong>{naira(doctor.fee)}</strong>
        </p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn btn-block btn-lg" disabled={saving || !time}>
        {saving ? 'Please wait...' : <>Continue to payment <Icon name="arrow" size={16} /></>}
      </button>
      <p className="small muted center">We hold the slot for you while you pay on Paystack.</p>
    </form>
  );
}
