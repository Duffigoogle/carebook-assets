import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import SlotPicker from '../../components/SlotPicker.jsx';
import Avatar from '../../components/Avatar.jsx';
import Icon from '../../components/Icon.jsx';
import {
  PageHead, StatGrid, Stat, Panel, PanelLink, Pill, Empty, Segmented, ErrorNote, ConfirmButton,
} from '../../components/dashboard/parts.jsx';
import {
  APPOINTMENT_STATUS, PAYMENT_STATUS, VISIT_LABELS, clinicNow, formatDate, formatTime, greeting,
  isUpcoming, nairaFromKobo, relativeDay, timeRange,
} from '../../labels.js';

// ---------- Shared pieces ----------

// Sorts by date and time; newest first unless ascending is true.
const byWhen = (ascending) => (a, b) => {
  const order = `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
  return ascending ? order : -order;
};

// Groups the patient's appointments for the tabs and the overview.
function groupAppointments(appointments = []) {
  return {
    upcoming: appointments.filter((a) => ['pending_payment', 'confirmed'].includes(a.status) && isUpcoming(a)).sort(byWhen(true)),
    past: appointments.filter((a) => a.status === 'completed' || (a.status === 'confirmed' && !isUpcoming(a))).sort(byWhen(false)),
    cancelled: appointments.filter((a) => ['cancelled', 'expired'].includes(a.status)).sort(byWhen(false)),
  };
}

function Reschedule({ appointment, onDone, onClose }) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [error, setError] = useState('');

  async function save() {
    setError('');
    try {
      await apiFetch(`/appointments/${appointment._id}/reschedule`, { method: 'PATCH', body: { date, time } });
      onDone();
    } catch (err) {
      setError(err.message);
      setTime('');
    }
  }

  return (
    <div className="inline-panel">
      <h3>Choose a new time with Dr {appointment.doctor?.name}</h3>
      <label className="field" style={{ maxWidth: 260 }}>New date
        <input type="date" min={clinicNow().date} value={date} onChange={(e) => { setDate(e.target.value); setTime(''); }} />
      </label>
      <SlotPicker doctorId={appointment.doctor._id} date={date} value={time} onChange={setTime} />
      <ErrorNote>{error}</ErrorNote>
      <div className="row">
        <button type="button" className="btn" disabled={!time} onClick={save}>Save new time</button>
        <button type="button" className="btn secondary" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

function ReviewForm({ appointment, onDone, onClose }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function save(event) {
    event.preventDefault();
    if (!rating) return setError('Choose a rating from 1 to 5 stars.');
    setSaving(true);
    setError('');
    try {
      await apiFetch(`/appointments/${appointment._id}/review`, { method: 'POST', body: { rating, comment } });
      onDone();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <form className="inline-panel" onSubmit={save}>
      <fieldset className="field choice">
        <legend>How was your visit with Dr {appointment.doctor?.name}?</legend>
        <div className="star-input">
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} className={n <= rating ? 'on' : ''} aria-label={`${n} star${n === 1 ? '' : 's'}`}
              aria-pressed={n === rating} onClick={() => setRating(n)}>★</button>
          ))}
        </div>
      </fieldset>
      <label className="field">Comment (optional, shown on the doctor's profile with your first name)
        <textarea rows="2" maxLength="1000" value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <div className="row">
        <button className="btn" disabled={saving}>{saving ? 'Sending...' : 'Post review'}</button>
        <button type="button" className="btn secondary" onClick={onClose}>Close</button>
      </div>
    </form>
  );
}

// The table of appointments, with the actions each status allows.
function AppointmentTable({ appointments, onChanged, emptyText }) {
  const [open, setOpen] = useState(null); // { id, panel: 'reschedule' | 'review' }
  const [error, setError] = useState('');

  async function run(fn) {
    setError('');
    try {
      await fn();
      onChanged();
    } catch (err) {
      setError(err.message);
      onChanged();
    }
  }
  const cancel = (id) => run(() => apiFetch(`/appointments/${id}/cancel`, { method: 'PATCH' }));
  const pay = (id) => run(async () => {
    const { authorizationUrl } = await apiFetch('/payments/initialize', { method: 'POST', body: { appointmentId: id } });
    window.location.assign(authorizationUrl); // Paystack's secure checkout
  });
  const toggle = (id, panel) => setOpen(open?.id === id && open.panel === panel ? null : { id, panel });

  if (!appointments.length) return <Empty action={<Link className="btn" to="/doctors">Find a doctor</Link>}>{emptyText}</Empty>;

  return (
    <>
      <ErrorNote>{error}</ErrorNote>
      <table className="data-table stack-on-phone">
        <thead><tr><th>Doctor</th><th>Date and time</th><th>Visit</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {appointments.map((a) => (
            <Fragment key={a._id}>
              <tr>
                <td data-label="Doctor">
                  <div className="person">
                    <Avatar name={a.doctor?.name} size="sm" />
                    <div><strong>Dr {a.doctor?.name}</strong><span className="muted small">{a.doctor?.specialty}</span></div>
                  </div>
                </td>
                <td data-label="Date and time">
                  {formatDate(a.date)}
                  <span className="muted small">{timeRange(a.time, a.doctor?.slotMinutes)}</span>
                </td>
                <td data-label="Visit">
                  {VISIT_LABELS[a.visitType] || 'In person'}
                  {a.visitType !== 'video' && a.doctor?.address && <span className="muted small">{a.doctor.address}</span>}
                </td>
                <td data-label="Status">
                  <Pill status={a.status}>{APPOINTMENT_STATUS[a.status]}</Pill>
                  {a.status === 'pending_payment' && a.holdExpiresAt && (
                    <span className="muted small">Held until {new Date(a.holdExpiresAt).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })}</span>
                  )}
                </td>
                <td className="actions">
                  {a.status === 'pending_payment' && (
                    <>
                      <button type="button" className="btn btn-sm" onClick={() => pay(a._id)}>Complete payment</button>
                      <ConfirmButton onConfirm={() => cancel(a._id)}>Cancel</ConfirmButton>
                    </>
                  )}
                  {a.status === 'confirmed' && isUpcoming(a) && (
                    <>
                      <button type="button" className="btn secondary btn-sm" aria-expanded={open?.id === a._id && open.panel === 'reschedule'}
                        onClick={() => toggle(a._id, 'reschedule')}>Reschedule</button>
                      <ConfirmButton onConfirm={() => cancel(a._id)}>Cancel</ConfirmButton>
                    </>
                  )}
                  {a.status === 'completed' && (a.reviewed
                    ? <span className="muted small">Reviewed</span>
                    : <button type="button" className="btn secondary btn-sm" onClick={() => toggle(a._id, 'review')}>Rate this visit</button>)}
                  {a.status === 'completed' && a.notes && <Link className="btn ghost btn-sm" to="/patient/notes">Notes</Link>}
                </td>
              </tr>
              {open?.id === a._id && (
                <tr className="expand-row">
                  <td colSpan="5">
                    {open.panel === 'reschedule' && (
                      <Reschedule appointment={a} onClose={() => setOpen(null)} onDone={() => { setOpen(null); onChanged(); }} />
                    )}
                    {open.panel === 'review' && (
                      <ReviewForm appointment={a} onClose={() => setOpen(null)} onDone={() => { setOpen(null); onChanged(); }} />
                    )}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </>
  );
}

function PaymentsTable({ payments }) {
  if (!payments.length) return <p className="muted panel-empty">No payments yet.</p>;
  return (
    <table className="data-table stack-on-phone">
      <thead><tr><th>Doctor</th><th>Appointment</th><th>Amount</th><th>Status</th><th>Receipt</th></tr></thead>
      <tbody>
        {payments.map((p) => (
          <tr key={p._id}>
            <td data-label="Doctor"><strong>Dr {p.doctor?.name}</strong><span className="muted small">{p.doctor?.specialty}</span></td>
            <td data-label="Appointment">{formatDate(p.appointment?.date)}<span className="muted small">{formatTime(p.appointment?.time)}</span></td>
            <td data-label="Amount"><strong>{nairaFromKobo(p.amount)}</strong></td>
            <td data-label="Status"><Pill status={p.status}>{PAYMENT_STATUS[p.status]}</Pill></td>
            <td data-label="Receipt"><Link to={`/receipts/${p._id}`}>View receipt</Link></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------- Pages ----------

// /patient
export function PatientOverview() {
  const { user } = useAuth();
  const appts = useFetch('/appointments');
  const history = useFetch('/payments/mine');
  const groups = groupAppointments(appts.data?.appointments);
  const payments = history.data?.payments || [];
  const next = groups.upcoming.find((a) => a.status === 'confirmed');
  const held = groups.upcoming.filter((a) => a.status === 'pending_payment');
  const notes = groups.past.filter((a) => a.notes).slice(0, 3);
  const totalPaid = payments.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0);
  const refresh = () => { appts.refetch(); history.refetch(); };

  return (
    <>
      <PageHead title={`${greeting()}, ${user.firstName || user.name}`}>
        <Link className="btn" to="/doctors"><Icon name="plus" size={16} /> Book appointment</Link>
      </PageHead>
      <ErrorNote>{appts.error}</ErrorNote>

      {next && (
        <section className="next-banner" aria-label="Your next appointment">
          <div className="date-block"><span>{formatDate(next.date, { month: 'short' })}</span><strong>{formatDate(next.date, { day: 'numeric' })}</strong></div>
          <div className="next-text">
            <p className="eyebrow light">Next appointment · {relativeDay(next.date)}</p>
            <h2>Dr {next.doctor?.name} · {next.doctor?.specialty}</h2>
            <p>{timeRange(next.time, next.doctor?.slotMinutes)} · {next.visitType === 'video' ? 'Video call' : next.doctor?.address || 'In person'}</p>
          </div>
          <Link className="btn light" to="/patient/appointments">Manage</Link>
        </section>
      )}
      {held.length > 0 && (
        <p className="notice warn">
          <Icon name="clock" /> You have {held.length} slot{held.length === 1 ? '' : 's'} held while you pay. Complete payment before the hold ends, or the slot is released.
        </p>
      )}

      <StatGrid>
        <Stat label="Upcoming" value={groups.upcoming.length} note={next ? `Next: ${relativeDay(next.date)}, ${formatTime(next.time)}` : 'Nothing booked yet'} />
        <Stat label="Completed visits" value={groups.past.filter((a) => a.status === 'completed').length} note="With visit notes from your doctor" />
        <Stat label="Total paid" value={nairaFromKobo(totalPaid)} note={`Across ${payments.filter((p) => p.status === 'paid').length} payments`} />
      </StatGrid>

      <Panel title="Upcoming appointments" action={<PanelLink to="/patient/appointments">All appointments</PanelLink>} flush>
        {appts.data && (
          <AppointmentTable appointments={groups.upcoming.slice(0, 5)} onChanged={refresh} emptyText="You have no upcoming appointments." />
        )}
        {!appts.data && !appts.error && <p className="muted panel-empty">Loading...</p>}
      </Panel>

      <div className="split">
        <Panel title="Recent visit notes" action={<PanelLink to="/patient/notes">View all</PanelLink>}>
          {notes.length === 0 && <p className="muted">Notes from your doctors appear here after each visit.</p>}
          {notes.map((a) => (
            <article className="note-item" key={a._id}>
              <div className="row between"><strong>Dr {a.doctor?.name}</strong><span className="muted small">{formatDate(a.date)}</span></div>
              <p>{a.notes}</p>
            </article>
          ))}
        </Panel>
        <Panel title="Payments" action={<PanelLink to="/patient/payments">History</PanelLink>}>
          {payments.length === 0 && <p className="muted">No payments yet.</p>}
          {payments.slice(0, 4).map((p) => (
            <div className="list-row" key={p._id}>
              <div><strong>Dr {p.doctor?.name}</strong><span className="muted small">{formatDate(p.appointment?.date, { day: 'numeric', month: 'short' })}</span></div>
              <strong>{nairaFromKobo(p.amount)}</strong>
              <Pill status={p.status}>{PAYMENT_STATUS[p.status]}</Pill>
            </div>
          ))}
        </Panel>
      </div>
    </>
  );
}

// /patient/appointments
export function PatientAppointments() {
  const { data, error, refetch } = useFetch('/appointments');
  const [tab, setTab] = useState('upcoming');
  const groups = groupAppointments(data?.appointments);
  const EMPTY = {
    upcoming: 'You have no upcoming appointments.',
    past: 'Your completed visits will appear here.',
    cancelled: 'No cancelled or expired bookings.',
  };

  return (
    <>
      <PageHead title="My appointments">
        <Link className="btn" to="/doctors"><Icon name="plus" size={16} /> Book appointment</Link>
      </PageHead>
      <ErrorNote>{error}</ErrorNote>
      <Panel
        title={null}
        action={(
          <Segmented label="Show appointments" value={tab} onChange={setTab}
            options={[['upcoming', 'Upcoming', groups.upcoming.length], ['past', 'Past', groups.past.length], ['cancelled', 'Cancelled', groups.cancelled.length]]} />
        )}
        flush
      >
        {data ? <AppointmentTable appointments={groups[tab]} onChanged={refetch} emptyText={EMPTY[tab]} /> : <p className="muted panel-empty">Loading...</p>}
      </Panel>
    </>
  );
}

// /patient/notes
export function PatientNotes() {
  const { data, error } = useFetch('/appointments');
  const withNotes = (data?.appointments || []).filter((a) => a.notes).sort(byWhen(false));
  return (
    <>
      <PageHead title="Visit notes" />
      <p className="muted lead-sm">What your doctors wrote after each visit. Only you and the doctor you saw can read these.</p>
      <ErrorNote>{error}</ErrorNote>
      {data && withNotes.length === 0 && <Panel><Empty>No visit notes yet. Your doctor adds them after a visit.</Empty></Panel>}
      <div className="stack">
        {withNotes.map((a) => (
          <Panel key={a._id}>
            <div className="person">
              <Avatar name={a.doctor?.name} />
              <div>
                <strong>Dr {a.doctor?.name}</strong>
                <span className="muted small">{a.doctor?.specialty} · {formatDate(a.date)} at {formatTime(a.time)} · {VISIT_LABELS[a.visitType] || 'In person'}</span>
              </div>
            </div>
            <p className="note-body">{a.notes}</p>
          </Panel>
        ))}
      </div>
    </>
  );
}

// /patient/payments
export function PatientPayments() {
  const { data, error } = useFetch('/payments/mine');
  const payments = data?.payments || [];
  const paid = payments.filter((p) => p.status === 'paid');
  return (
    <>
      <PageHead title="Payments" />
      <ErrorNote>{error}</ErrorNote>
      <StatGrid>
        <Stat label="Total paid" value={nairaFromKobo(paid.reduce((s, p) => s + p.amount, 0))} note={`${paid.length} payment${paid.length === 1 ? '' : 's'}`} />
        <Stat label="Refunded" value={nairaFromKobo(payments.filter((p) => p.status === 'refunded').reduce((s, p) => s + p.amount, 0))} note="Back to your original payment method" />
      </StatGrid>
      <Panel title="Payment history" flush>
        {data ? <PaymentsTable payments={payments} /> : <p className="muted panel-empty">Loading...</p>}
      </Panel>
    </>
  );
}
