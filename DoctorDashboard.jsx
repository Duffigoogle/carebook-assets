import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../api.js';
import { useFetch } from '../../hooks/useFetch.js';
import Avatar from '../../components/Avatar.jsx';
import Icon from '../../components/Icon.jsx';
import Stars from '../../components/Stars.jsx';
import {
  PageHead, StatGrid, Stat, Panel, PanelLink, Pill, Empty, Segmented, ErrorNote, ConfirmButton, BarChart,
} from '../../components/dashboard/parts.jsx';
import {
  APPOINTMENT_STATUS, VISIT_LABELS, addDays, clinicNow, formatDate, formatTime, isUpcoming, monthShort,
  naira, nairaFromKobo, relativeDay, visitTypesText, weekOf,
} from '../../labels.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ACTIVE = ['pending_payment', 'confirmed', 'completed'];

// Short "₦345k" labels for the chart.
const nairaShort = (kobo) => {
  const n = kobo / 100;
  return n >= 1000000 ? `₦${(n / 1000000).toFixed(1)}M` : n >= 1000 ? `₦${Math.round(n / 1000)}k` : naira(n);
};

// Shown at the top of every doctor page until an admin approves the profile.
function ApprovalNotice({ doctor }) {
  if (!doctor || doctor.approved) return null;
  if (doctor.rejection?.at) {
    return (
      <p className="notice bad">
        <Icon name="alert" /> <span><strong>Your application was not approved.</strong> Reason: {doctor.rejection.reason} Update your details,
        then contact the CareBook team to be reviewed again.</span>
      </p>
    );
  }
  return (
    <p className="notice warn">
      <Icon name="clock" /> Your profile is waiting for an admin to check your MDCN licence. Patients can't find you until it's approved.
    </p>
  );
}

// Loads what every doctor page needs.
function useDoctorData() {
  const profile = useFetch('/doctors/me');
  const appts = useFetch('/appointments');
  return { profile, doctor: profile.data?.doctor, appts, appointments: appts.data?.appointments || [] };
}

function NotesForm({ appointment, onSaved, onClose }) {
  const [notes, setNotes] = useState(appointment.notes || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function save(event) {
    event.preventDefault();
    if (!notes.trim()) return setError('Write a short note for the patient first.');
    setSaving(true);
    try {
      await apiFetch(`/appointments/${appointment._id}/notes`, { method: 'PATCH', body: { notes } });
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <form className="inline-panel" onSubmit={save}>
      <label className="field">Visit notes for {appointment.patient?.name} (only you and the patient can read these)
        <textarea rows="4" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <div className="row">
        <button className="btn" disabled={saving}>{saving ? 'Saving...' : appointment.status === 'completed' ? 'Update notes' : 'Save notes and mark completed'}</button>
        <button type="button" className="btn secondary" onClick={onClose}>Close</button>
      </div>
    </form>
  );
}

// Actions for one appointment, plus the notes form when it's open.
function useAppointmentActions(onChanged) {
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');
  async function cancel(id) {
    setError('');
    try {
      await apiFetch(`/appointments/${id}/cancel`, { method: 'PATCH' });
    } catch (err) {
      setError(err.message);
    }
    onChanged();
  }
  return { open, setOpen, error, cancel };
}

function AppointmentActions({ a, actions }) {
  const { open, setOpen, cancel } = actions;
  return (
    <>
      {a.status === 'confirmed' && (
        <>
          <button type="button" className="btn btn-sm" aria-expanded={open === a._id} onClick={() => setOpen(open === a._id ? null : a._id)}>Add notes</button>
          {isUpcoming(a) && <ConfirmButton onConfirm={() => cancel(a._id)}>Cancel</ConfirmButton>}
        </>
      )}
      {a.status === 'completed' && (
        <button type="button" className="btn secondary btn-sm" aria-expanded={open === a._id} onClick={() => setOpen(open === a._id ? null : a._id)}>
          {a.notes ? 'Edit notes' : 'Add notes'}
        </button>
      )}
    </>
  );
}

// ---------- /doctor ----------

function DayTimeline({ doctor, appointments, onChanged }) {
  const today = clinicNow().date;
  const [date, setDate] = useState(today);
  const slots = useFetch(doctor?.approved ? `/doctors/${doctor._id}/slots?date=${date}` : null);
  const actions = useAppointmentActions(() => { onChanged(); slots.refetch(); });

  // One row per time: every slot the doctor offers, plus any booking at another time.
  const onDay = appointments.filter((a) => a.date === date && ACTIVE.includes(a.status));
  const times = [...new Set([...(slots.data?.schedule || []).map((s) => s.time), ...onDay.map((a) => a.time)])].sort();
  const slotStatus = Object.fromEntries((slots.data?.schedule || []).map((s) => [s.time, s.status]));
  const label = date === today ? 'Today' : `${formatDate(date, { weekday: 'long' })}`;

  return (
    <Panel
      title={`${label}, ${formatDate(date, { day: 'numeric', month: 'long' })}`}
      action={(
        <div className="row day-nav">
          <button type="button" className="btn secondary btn-sm icon-btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Icon name="chevronLeft" /></button>
          <button type="button" className="btn secondary btn-sm" disabled={date === today} onClick={() => setDate(today)}>Today</button>
          <button type="button" className="btn secondary btn-sm icon-btn" aria-label="Next day" onClick={() => setDate(addDays(date, 1))}><Icon name="chevronRight" /></button>
        </div>
      )}
    >
      <ErrorNote>{actions.error || slots.error}</ErrorNote>
      {slots.data?.away && <p className="notice">You've marked this day as time off, so no slots are offered.</p>}
      {!doctor.approved && times.length === 0 && (
        <Empty>Your schedule appears here once an admin approves your profile.</Empty>
      )}
      {doctor.approved && !slots.data?.away && times.length === 0 && (
        <Empty action={<Link className="btn secondary" to="/doctor/profile#availability">Edit availability</Link>}>
          You don't work on {formatDate(date, { weekday: 'long' })}s. Add hours to start taking bookings.
        </Empty>
      )}
      <ol className="timeline">
        {times.map((time) => {
          const a = onDay.find((x) => x.time === time);
          const state = a ? a.status : slotStatus[time];
          return (
            <Fragment key={time}>
              <li className={`tl-row ${a ? 'booked' : 'free'} ${state}`}>
                <span className="tl-time">{formatTime(time)}</span>
                <span className="tl-bar" aria-hidden="true" />
                {a ? (
                  <>
                    <Avatar name={a.patient?.name} size="sm" />
                    <span className="tl-who">
                      <strong>{a.patient?.name}</strong>
                      <span className="muted small">{a.reason || 'No reason given'} · {VISIT_LABELS[a.visitType] || 'In person'}</span>
                    </span>
                    <Pill status={a.status}>{APPOINTMENT_STATUS[a.status]}</Pill>
                    <span className="tl-actions"><AppointmentActions a={a} actions={actions} /></span>
                  </>
                ) : (
                  <>
                    <span className="avatar avatar-sm empty" aria-hidden="true"><Icon name="plus" size={14} /></span>
                    <span className="tl-who"><strong className="muted">{state === 'past' ? 'Not booked' : 'Open slot'}</strong></span>
                    <Pill status={state === 'past' ? 'grey' : 'open'}>{state === 'past' ? 'Passed' : 'Available'}</Pill>
                    <span className="tl-actions" />
                  </>
                )}
              </li>
              {a && actions.open === a._id && (
                <li className="tl-expand">
                  <NotesForm appointment={a} onClose={() => actions.setOpen(null)} onSaved={() => { actions.setOpen(null); onChanged(); }} />
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </Panel>
  );
}

export function DoctorOverview() {
  const { doctor, appts, appointments, profile } = useDoctorData();
  const earnings = useFetch('/payments/earnings');
  const today = clinicNow().date;
  const week = weekOf(today);
  const todays = appointments.filter((a) => a.date === today && ACTIVE.includes(a.status));
  const thisWeek = appointments.filter((a) => a.date >= week.start && a.date <= week.end && ['confirmed', 'completed'].includes(a.status));
  const done = todays.filter((a) => a.status === 'completed').length;

  return (
    <>
      <PageHead title="Today's schedule">
        <Link className="btn secondary" to="/doctor/profile#availability"><Icon name="clock" size={16} /> Edit availability</Link>
        <Link className="btn" to="/doctor/schedule"><Icon name="calendar" size={16} /> Full schedule</Link>
      </PageHead>
      <ApprovalNotice doctor={doctor} />
      <ErrorNote>{appts.error || profile.error}</ErrorNote>

      <StatGrid>
        <Stat label="Appointments today" value={todays.length} note={todays.length ? `${done} completed · ${todays.length - done} to go` : 'None booked yet'} />
        <Stat label="This week" value={thisWeek.length} note={`${formatDate(week.start, { day: 'numeric', month: 'short' })} – ${formatDate(week.end, { day: 'numeric', month: 'short' })}`} />
        <Stat label="Earnings this month" value={nairaFromKobo(earnings.data?.thisMonth?.total)} note={`${earnings.data?.thisMonth?.count || 0} paid consultations`} tone="good" to="/doctor/earnings" />
        <Stat label="Rating" value={doctor?.rating?.count ? doctor.rating.average.toFixed(1) : '–'} note={doctor?.rating?.count ? `From ${doctor.rating.count} review${doctor.rating.count === 1 ? '' : 's'}` : 'No reviews yet'} />
      </StatGrid>

      <div className="split wide-left">
        {doctor && <DayTimeline doctor={doctor} appointments={appointments} onChanged={appts.refetch} />}
        <div className="stack">
          <Panel title="Earnings" action={<span className="muted small">Last 6 months</span>}>
            {earnings.data && (
              <>
                <p className="big-number">{nairaFromKobo(earnings.data.byMonth.reduce((s, m) => s + m.total, 0))}</p>
                <BarChart label="Earnings by month" format={nairaShort}
                  rows={earnings.data.byMonth.map((m) => ({ label: monthShort(m.month), value: m.total }))} />
                <p className="muted small">Paid consultations only</p>
              </>
            )}
          </Panel>
          {doctor && (
            <Panel title="Consultation settings" action={<PanelLink to="/doctor/profile">Edit</PanelLink>}>
              <dl className="kv">
                <dt>Fee</dt><dd>{naira(doctor.fee)}</dd>
                <dt>Slot length</dt><dd>{doctor.slotMinutes} minutes</dd>
                <dt>Visit types</dt><dd>{visitTypesText(doctor.visitTypes)}</dd>
                <dt>Location</dt><dd>{doctor.location || 'Not set'}</dd>
                <dt>Rating</dt><dd><Stars rating={doctor.rating} /></dd>
              </dl>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

// ---------- /doctor/schedule ----------

export function DoctorSchedule() {
  const { doctor, appts, appointments } = useDoctorData();
  const [tab, setTab] = useState('upcoming');
  const actions = useAppointmentActions(appts.refetch);
  const groups = {
    upcoming: appointments.filter((a) => ['pending_payment', 'confirmed'].includes(a.status) && isUpcoming(a))
      .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)),
    past: appointments.filter((a) => a.status === 'completed' || (a.status === 'confirmed' && !isUpcoming(a))),
    cancelled: appointments.filter((a) => ['cancelled', 'expired'].includes(a.status)),
  };
  const shown = groups[tab];
  const needNotes = groups.past.filter((a) => a.status === 'confirmed').length;

  return (
    <>
      <PageHead title="Schedule" />
      <ApprovalNotice doctor={doctor} />
      {needNotes > 0 && <p className="notice warn"><Icon name="note" /> {needNotes} past visit{needNotes === 1 ? ' needs' : 's need'} notes. Adding notes marks the visit completed.</p>}
      <ErrorNote>{appts.error || actions.error}</ErrorNote>
      <Panel
        action={(
          <Segmented label="Show appointments" value={tab} onChange={setTab}
            options={[['upcoming', 'Upcoming', groups.upcoming.length], ['past', 'Past', groups.past.length], ['cancelled', 'Cancelled', groups.cancelled.length]]} />
        )}
        flush
      >
        {appts.data && shown.length === 0 && <Empty>No appointments here yet.</Empty>}
        {shown.length > 0 && (
          <table className="data-table stack-on-phone">
            <thead><tr><th>Patient</th><th>Date and time</th><th>Visit</th><th>Reason</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {shown.map((a) => (
                <Fragment key={a._id}>
                  <tr>
                    <td data-label="Patient"><div className="person"><Avatar name={a.patient?.name} size="sm" /><strong>{a.patient?.name}</strong></div></td>
                    <td data-label="Date and time">{formatDate(a.date)}<span className="muted small">{formatTime(a.time)} · {relativeDay(a.date)}</span></td>
                    <td data-label="Visit">{VISIT_LABELS[a.visitType] || 'In person'}</td>
                    <td data-label="Reason">{a.reason || <span className="muted">—</span>}</td>
                    <td data-label="Status"><Pill status={a.status}>{APPOINTMENT_STATUS[a.status]}</Pill></td>
                    <td className="actions"><AppointmentActions a={a} actions={actions} /></td>
                  </tr>
                  {actions.open === a._id && (
                    <tr className="expand-row"><td colSpan="6">
                      <NotesForm appointment={a} onClose={() => actions.setOpen(null)} onSaved={() => { actions.setOpen(null); appts.refetch(); }} />
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}

// ---------- /doctor/profile ----------

export function DoctorProfilePage() {
  const { doctor, profile } = useDoctorData();
  // Jump to the availability section when the link asks for it.
  useEffect(() => {
    if (doctor && window.location.hash === '#availability') document.getElementById('availability')?.scrollIntoView();
  }, [doctor]);
  return (
    <>
      <PageHead title="Profile & availability">
        {doctor?.approved && <Link className="btn secondary" to={`/doctors/${doctor._id}`}>See my public profile</Link>}
      </PageHead>
      <ApprovalNotice doctor={doctor} />
      <ErrorNote>{profile.error}</ErrorNote>
      {doctor && <ProfileEditor doctor={doctor} onSaved={profile.refetch} />}
    </>
  );
}

// ---------- /doctor/earnings ----------

export function DoctorEarnings() {
  const { data, error } = useFetch('/payments/earnings');
  const months = data?.byMonth || [];
  return (
    <>
      <PageHead title="Earnings" />
      <ErrorNote>{error}</ErrorNote>
      {data && (
        <>
          <StatGrid>
            <Stat label="This month" value={nairaFromKobo(data.thisMonth.total)} note={`${data.thisMonth.count} paid consultations`} tone="good" />
            <Stat label="All time" value={nairaFromKobo(data.total)} note={`${data.count} paid consultations`} />
            <Stat label="Average per consultation" value={data.count ? nairaFromKobo(data.total / data.count) : '–'} note="Before any refunds" />
          </StatGrid>
          <Panel title="Last 6 months">
            <BarChart label="Earnings by month" format={nairaShort} rows={months.map((m) => ({ label: monthShort(m.month), value: m.total }))} />
          </Panel>
          <Panel title="By month" flush>
            <table className="data-table stack-on-phone">
              <thead><tr><th>Month</th><th>Paid consultations</th><th>Earnings</th></tr></thead>
              <tbody>
                {[...months].reverse().map((m) => (
                  <tr key={m.month}>
                    <td data-label="Month">{formatDate(`${m.month}-01`, { month: 'long', year: 'numeric' })}</td>
                    <td data-label="Paid consultations">{m.count}</td>
                    <td data-label="Earnings"><strong>{nairaFromKobo(m.total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <p className="muted small">Only payments verified with Paystack count. Refunded payments are taken off.</p>
        </>
      )}
    </>
  );
}

// ---------- The profile editor (used on /doctor/profile) ----------

function ProfileEditor({ doctor, onSaved }) {
  const [form, setForm] = useState(() => toForm(doctor));
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => setForm(toForm(doctor)), [doctor]);

  const set = (field, value) => setForm({ ...form, [field]: value });
  const update = (e) => set(e.target.name, e.target.value);
  // Change one item in a list field, e.g. one availability block.
  const changeItem = (list, index, field, value) =>
    set(list, form[list].map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  const removeItem = (list, index) => set(list, form[list].filter((_, i) => i !== index));
  const toggleVisitType = (type) =>
    set('visitTypes', form.visitTypes.includes(type) ? form.visitTypes.filter((t) => t !== type) : [...form.visitTypes, type]);

  async function save(event) {
    event.preventDefault();
    setMessage('');
    setError('');
    if (form.availability.some((b) => b.start >= b.end)) return setError('Each time block must end after it starts.');
    if (form.timeOff.some((t) => !t.start || !t.end || t.start > t.end)) return setError('Each time off must have a start and an end date, in order.');
    if (!form.visitTypes.length) return setError('Choose at least one visit type.');
    try {
      await apiFetch('/doctors/me', {
        method: 'PUT',
        body: {
          fee: Number(form.fee),
          slotMinutes: Number(form.slotMinutes),
          yearsExperience: Number(form.yearsExperience),
          location: form.location,
          address: form.address,
          bio: form.bio,
          // One qualification per line.
          qualifications: form.qualifications.split('\n').map((q) => q.trim()).filter(Boolean),
          visitTypes: form.visitTypes,
          availability: form.availability,
          timeOff: form.timeOff,
        },
      });
      setMessage('Saved.');
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="card panel-pad" onSubmit={save}>
      <h3>About you</h3>
      <p className="small muted">MDCN licence number: <strong>{doctor.mdcnNumber || 'not set'}</strong> (ask an admin to change it)</p>
      <div className="two-col">
        <label className="field">Location (area and city)
          <input name="location" placeholder="Ikeja, Lagos" value={form.location} onChange={update} />
        </label>
        <label className="field">Years of experience
          <input name="yearsExperience" type="number" min="0" max="70" value={form.yearsExperience} onChange={update} />
        </label>
      </div>
      <label className="field">Clinic address
        <input name="address" placeholder="14 Allen Avenue, Ikeja, Lagos" value={form.address} onChange={update} />
      </label>
      <label className="field">Qualifications (one per line)
        <textarea name="qualifications" rows="3" placeholder={'MBBS (Lagos)\nFMCGP'} value={form.qualifications} onChange={update} />
      </label>
      <label className="field">About you
        <textarea name="bio" rows="3" value={form.bio} onChange={update} />
      </label>

      <h3 className="section">Fee and visits</h3>
      <div className="two-col">
        <label className="field">Consultation fee (₦)
          <input name="fee" type="number" min="0" value={form.fee} onChange={update} />
        </label>
        <label className="field">Slot length
          <select name="slotMinutes" value={form.slotMinutes} onChange={update}>
            {[15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}
          </select>
        </label>
      </div>
      <fieldset className="field choice">
        <legend>Visit types I offer</legend>
        {Object.entries(VISIT_LABELS).map(([type, label]) => (
          <label key={type} className="inline">
            <input type="checkbox" checked={form.visitTypes.includes(type)} onChange={() => toggleVisitType(type)} />
            {label}
          </label>
        ))}
      </fieldset>

      <h3 className="section" id="availability">Weekly availability</h3>
      {form.availability.map((block, i) => (
        <div className="day-row" key={i}>
          <label>Day
            <select value={block.dayOfWeek} onChange={(e) => changeItem('availability', i, 'dayOfWeek', Number(e.target.value))}>
              {DAYS.map((d, n) => <option key={d} value={n}>{d}</option>)}
            </select>
          </label>
          <label>From<input type="time" value={block.start} onChange={(e) => changeItem('availability', i, 'start', e.target.value)} /></label>
          <label>To<input type="time" value={block.end} onChange={(e) => changeItem('availability', i, 'end', e.target.value)} /></label>
          <button type="button" className="btn danger" onClick={() => removeItem('availability', i)}>Remove</button>
        </div>
      ))}
      <button
        type="button"
        className="btn secondary"
        onClick={() => set('availability', [...form.availability, { dayOfWeek: 1, start: '09:00', end: '13:00' }])}
      >
        Add a time block
      </button>

      <h3 className="section">Time off</h3>
      <p className="small muted">Patients can't book you on these dates. Bookings you already have stay in place.</p>
      {form.timeOff.length === 0 && <p className="small muted">No time off planned.</p>}
      {form.timeOff.map((t, i) => (
        <div className="day-row" key={i}>
          <label>From<input type="date" value={t.start} onChange={(e) => changeItem('timeOff', i, 'start', e.target.value)} /></label>
          <label>To<input type="date" value={t.end} min={t.start} onChange={(e) => changeItem('timeOff', i, 'end', e.target.value)} /></label>
          <label>Reason (only you see this)<input value={t.reason} maxLength="100" onChange={(e) => changeItem('timeOff', i, 'reason', e.target.value)} /></label>
          <button type="button" className="btn danger" onClick={() => removeItem('timeOff', i)}>Remove</button>
        </div>
      ))}
      <div className="row">
        <button
          type="button"
          className="btn secondary"
          onClick={() => set('timeOff', [...form.timeOff, { start: '', end: '', reason: '' }])}
        >
          Add time off
        </button>
        <button className="btn">Save profile</button>
      </div>
      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}
    </form>
  );
}

// The editor keeps qualifications as text, one per line, and copies the lists.
function toForm(doctor) {
  return {
    fee: doctor.fee,
    slotMinutes: doctor.slotMinutes,
    yearsExperience: doctor.yearsExperience ?? 0,
    location: doctor.location || '',
    address: doctor.address || '',
    bio: doctor.bio || '',
    qualifications: (doctor.qualifications || []).join('\n'),
    visitTypes: [...(doctor.visitTypes || ['in_person'])],
    availability: [...doctor.availability],
    timeOff: (doctor.timeOff || []).map((t) => ({ reason: '', ...t })),
  };
}

