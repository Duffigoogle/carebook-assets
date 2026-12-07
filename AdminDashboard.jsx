import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { apiFetch } from '../../api.js';
import { useFetch } from '../../hooks/useFetch.js';
import Avatar from '../../components/Avatar.jsx';
import Stars from '../../components/Stars.jsx';
import {
  PageHead, StatGrid, Stat, Panel, PanelLink, Pill, Empty, Segmented, ErrorNote, ConfirmButton, ShareBars,
} from '../../components/dashboard/parts.jsx';
import {
  APPOINTMENT_STATUS, PAYMENT_STATUS, VISIT_LABELS, formatDate, formatTime, naira, nairaFromKobo,
} from '../../labels.js';

// Runs an admin action, shows any error, then reloads the data and the menu counts.
function useAction(afterSuccess) {
  const { refreshMenu } = useOutletContext() || {};
  const [error, setError] = useState('');
  async function run(path, method, body) {
    setError('');
    try {
      await apiFetch(path, { method, body });
    } catch (err) {
      setError(err.message);
    }
    afterSuccess();
    refreshMenu?.();
  }
  return { run, error };
}

const appliedOn = (d) => new Date(d.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

// Approve, or reject with a reason the doctor will see.
function DecisionButtons({ doctor, run }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  if (rejecting) {
    return (
      <form className="reject-form" onSubmit={(e) => { e.preventDefault(); run(`/admin/doctors/${doctor._id}/reject`, 'PATCH', { reason }); }}>
        <label className="sr-only" htmlFor={`reason-${doctor._id}`}>Reason for rejecting</label>
        <input id={`reason-${doctor._id}`} required maxLength="300" placeholder="Reason, e.g. licence not on the MDCN register"
          value={reason} onChange={(e) => setReason(e.target.value)} />
        <button className="btn danger-solid btn-sm">Reject</button>
        <button type="button" className="btn secondary btn-sm" onClick={() => setRejecting(false)}>Back</button>
      </form>
    );
  }
  return (
    <span className="row nowrap">
      <button type="button" className="btn secondary btn-sm" onClick={() => setRejecting(true)}>Reject</button>
      <button type="button" className="btn btn-sm" onClick={() => run(`/admin/doctors/${doctor._id}/approve`, 'PATCH', { approved: true })}>Approve</button>
    </span>
  );
}

function PendingTable({ doctors, run, compact }) {
  if (!doctors.length) return <p className="muted panel-empty">Nobody is waiting for approval.</p>;
  return (
    <table className="data-table stack-on-phone">
      <thead><tr><th>Doctor</th>{!compact && <th>Specialty</th>}<th>MDCN licence</th>{!compact && <th>Details</th>}{!compact && <th>Applied</th>}<th><span className="sr-only">Decision</span></th></tr></thead>
      <tbody>
        {doctors.map((d) => (
          <tr key={d._id}>
            <td data-label="Doctor">
              <div className="person"><Avatar name={d.name} size="sm" />
                <div><strong>Dr {d.name}</strong><span className="muted small">{compact ? `${d.specialty} · applied ${appliedOn(d)}` : d.user?.email}</span></div></div>
            </td>
            {!compact && <td data-label="Specialty">{d.specialty}</td>}
            <td data-label="MDCN licence"><code>{d.mdcnNumber || 'Not given'}</code></td>
            {!compact && (
              <td data-label="Details">
                {[d.location, d.yearsExperience > 0 && `${d.yearsExperience} years`].filter(Boolean).join(' · ') || '—'}
                {d.qualifications?.length > 0 && <span className="muted small">{d.qualifications.join(', ')}</span>}
                {d.user?.phone && <span className="muted small">{d.user.phone}</span>}
              </td>
            )}
            {!compact && <td data-label="Applied">{appliedOn(d)}</td>}
            <td className="actions"><DecisionButtons doctor={d} run={run} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------- /admin ----------

export function AdminOverview() {
  const stats = useFetch('/admin/stats');
  const report = useFetch('/payments/report');
  const pending = useFetch('/admin/doctors?status=pending');
  const payments = useFetch('/payments');
  const reload = () => { stats.refetch(); report.refetch(); pending.refetch(); payments.refetch(); };
  const { run, error } = useAction(reload);

  const s = stats.data;
  const r = report.data;
  const change = r && r.lastMonth.total
    ? `${r.thisMonth.total >= r.lastMonth.total ? '+' : ''}${Math.round(((r.thisMonth.total - r.lastMonth.total) / r.lastMonth.total) * 100)}% on last month`
    : 'No revenue last month to compare';
  const toRefund = (payments.data?.payments || []).filter((p) => p.status === 'needs_refund');

  return (
    <>
      <PageHead title="Admin overview">
        <Link className="btn secondary" to="/admin/payments">Revenue report</Link>
      </PageHead>
      <ErrorNote>{error || stats.error}</ErrorNote>

      <StatGrid>
        <Stat label="Revenue this month" value={nairaFromKobo(r?.thisMonth.total)} note={change} tone="good" to="/admin/payments" />
        <Stat label="Visits this month" value={s?.visitsThisMonth ?? '–'} note={`${s?.upcoming ?? 0} confirmed bookings to come`} to="/admin/appointments" />
        <Stat label="Active doctors" value={s?.activeDoctors ?? '–'} note={s?.pendingDoctors ? `${s.pendingDoctors} awaiting approval` : 'No one waiting'} tone={s?.pendingDoctors ? 'warn' : ''} to="/admin/doctors" />
        <Stat label="Patients" value={s?.patients ?? '–'} note="Active accounts" to="/admin/users" />
      </StatGrid>

      <div className="split wide-left">
        <Panel title="Doctors awaiting approval" action={<PanelLink to="/admin/doctors">View all</PanelLink>} flush>
          {pending.data && <PendingTable doctors={pending.data.doctors.slice(0, 5)} run={run} compact />}
        </Panel>
        <Panel title="Revenue by specialty" action={<span className="muted small">All time</span>}>
          {r?.bySpecialty.length
            ? <ShareBars format={nairaFromKobo} rows={r.bySpecialty.map((x) => ({ label: x.specialty, value: x.total }))} />
            : <p className="muted">No paid bookings yet.</p>}
        </Panel>
      </div>

      <div className="split">
        <Panel title="Payments needing a refund" action={toRefund.length > 0 && <Pill status="needs_refund">{toRefund.length} open</Pill>}>
          {toRefund.length === 0 && <p className="muted">Nothing to refund. Payments that arrive after a slot's hold ends show up here.</p>}
          {toRefund.slice(0, 4).map((p) => (
            <div className="list-row" key={p._id}>
              <Avatar name={p.patient?.name} size="sm" />
              <div className="grow"><strong>{p.patient?.name}</strong><span className="muted small">Dr {p.doctor?.name} · {formatDate(p.appointment?.date, { day: 'numeric', month: 'short' })}</span></div>
              <strong>{nairaFromKobo(p.amount)}</strong>
              <ConfirmButton className="btn secondary btn-sm" confirmText="Yes, refund" keepText="Not now" onConfirm={() => run(`/payments/${p._id}/refund`, 'POST')}>Refund</ConfirmButton>
            </div>
          ))}
        </Panel>
        <Panel title="Recent payments" action={<span className="muted small">Verified with Paystack</span>}>
          {(payments.data?.payments || []).length === 0 && <p className="muted">No payments yet.</p>}
          {(payments.data?.payments || []).slice(0, 5).map((p) => (
            <div className="list-row" key={p._id}>
              <div className="grow"><code className="small ref" title={p.reference}>{p.reference}</code><span className="muted small">{p.patient?.name} → Dr {p.doctor?.name}</span></div>
              <strong>{nairaFromKobo(p.amount)}</strong>
              <Pill status={p.status}>{PAYMENT_STATUS[p.status]}</Pill>
            </div>
          ))}
        </Panel>
      </div>
    </>
  );
}

// ---------- /admin/doctors ----------

export function AdminDoctors() {
  const [tab, setTab] = useState('pending');
  const pending = useFetch('/admin/doctors?status=pending');
  const rejected = useFetch('/admin/doctors?status=rejected');
  const approved = useFetch('/admin/doctors?status=approved');
  const { run, error } = useAction(() => { pending.refetch(); rejected.refetch(); approved.refetch(); });
  const count = (f) => f.data?.doctors.length;

  return (
    <>
      <PageHead title="Doctor approvals" />
      <p className="muted lead-sm">Check each MDCN licence number on the Medical and Dental Council of Nigeria register before approving. Rejected doctors see your reason on their dashboard.</p>
      <ErrorNote>{error}</ErrorNote>
      <Panel
        action={<Segmented label="Show doctors" value={tab} onChange={setTab}
          options={[['pending', 'Waiting', count(pending)], ['approved', 'Approved', count(approved)], ['rejected', 'Rejected', count(rejected)]]} />}
        flush
      >
        {tab === 'pending' && pending.data && <PendingTable doctors={pending.data.doctors} run={run} />}
        {tab === 'approved' && approved.data && (
          <table className="data-table stack-on-phone">
            <thead><tr><th>Doctor</th><th>Specialty</th><th>Location</th><th>Fee</th><th>Rating</th><th>MDCN licence</th></tr></thead>
            <tbody>
              {approved.data.doctors.map((d) => (
                <tr key={d._id}>
                  <td data-label="Doctor"><div className="person"><Avatar name={d.name} size="sm" /><Link to={`/doctors/${d._id}`}><strong>Dr {d.name}</strong></Link></div></td>
                  <td data-label="Specialty">{d.specialty}</td>
                  <td data-label="Location">{d.location || '—'}</td>
                  <td data-label="Fee">{naira(d.fee)}</td>
                  <td data-label="Rating"><Stars rating={d.rating} /></td>
                  <td data-label="MDCN licence"><code>{d.mdcnNumber || '—'}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tab === 'rejected' && rejected.data && (
          rejected.data.doctors.length === 0 ? <p className="muted panel-empty">No rejected applications.</p> : (
            <table className="data-table stack-on-phone">
              <thead><tr><th>Doctor</th><th>MDCN licence</th><th>Reason</th><th>Rejected</th><th><span className="sr-only">Decision</span></th></tr></thead>
              <tbody>
                {rejected.data.doctors.map((d) => (
                  <tr key={d._id}>
                    <td data-label="Doctor"><strong>Dr {d.name}</strong><span className="muted small">{d.specialty}</span></td>
                    <td data-label="MDCN licence"><code>{d.mdcnNumber || '—'}</code></td>
                    <td data-label="Reason">{d.rejection?.reason}</td>
                    <td data-label="Rejected">{new Date(d.rejection?.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</td>
                    <td className="actions">
                      <button type="button" className="btn secondary btn-sm" onClick={() => run(`/admin/doctors/${d._id}/approve`, 'PATCH', { approved: true })}>Approve after all</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}
      </Panel>
    </>
  );
}

// ---------- /admin/users ----------

export function AdminUsers() {
  const { data, refetch } = useFetch('/admin/users');
  const { run, error } = useAction(refetch);
  const [role, setRole] = useState('all');
  const users = (data?.users || []).filter((u) => role === 'all' || u.role === role);
  const count = (r) => data?.users.filter((u) => r === 'all' || u.role === r).length;

  return (
    <>
      <PageHead title="Users" />
      <ErrorNote>{error}</ErrorNote>
      <Panel
        action={<Segmented label="Show users" value={role} onChange={setRole}
          options={[['all', 'All', count('all')], ['patient', 'Patients', count('patient')], ['doctor', 'Doctors', count('doctor')], ['admin', 'Admins', count('admin')]]} />}
        flush
      >
        <table className="data-table stack-on-phone">
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Joined</th><th>Account</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u._id} className={u.active ? '' : 'inactive'}>
                <td data-label="Name"><div className="person"><Avatar name={u.name} size="sm" /><strong>{u.name}</strong></div></td>
                <td data-label="Email">{u.email}</td>
                <td data-label="Phone">{u.phone || '—'}</td>
                <td data-label="Role" className="capitalize">{u.role}</td>
                <td data-label="Joined">{new Date(u.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                <td data-label="Account">
                  {u.active
                    ? <ConfirmButton className="btn danger btn-sm" confirmText="Yes, deactivate" keepText="Keep" onConfirm={() => run(`/admin/users/${u._id}/active`, 'PATCH', { active: false })}>Deactivate</ConfirmButton>
                    : <button type="button" className="btn secondary btn-sm" onClick={() => run(`/admin/users/${u._id}/active`, 'PATCH', { active: true })}>Reactivate</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </>
  );
}

// ---------- /admin/appointments ----------

export function AdminAppointments() {
  const { data, refetch } = useFetch('/appointments');
  const { run, error } = useAction(refetch);
  const [status, setStatus] = useState('confirmed');
  const all = data?.appointments || [];
  const shown = all.filter((a) => status === 'all' || a.status === status);
  const count = (s) => all.filter((a) => s === 'all' || a.status === s).length;

  return (
    <>
      <PageHead title="Appointments" />
      <p className="muted lead-sm">Visit notes are private between the doctor and patient, so they aren't shown here.</p>
      <ErrorNote>{error}</ErrorNote>
      <Panel
        action={<Segmented label="Show appointments" value={status} onChange={setStatus}
          options={[['confirmed', 'Confirmed', count('confirmed')], ['pending_payment', 'Awaiting payment', count('pending_payment')], ['completed', 'Completed', count('completed')], ['all', 'All', count('all')]]} />}
        flush
      >
        {data && shown.length === 0 && <Empty>No appointments with this status.</Empty>}
        {shown.length > 0 && (
          <table className="data-table stack-on-phone">
            <thead><tr><th>Patient</th><th>Doctor</th><th>Date and time</th><th>Visit</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a._id}>
                  <td data-label="Patient"><strong>{a.patient?.name}</strong></td>
                  <td data-label="Doctor">Dr {a.doctor?.name}<span className="muted small">{a.doctor?.specialty}</span></td>
                  <td data-label="Date and time">{formatDate(a.date)}<span className="muted small">{formatTime(a.time)}</span></td>
                  <td data-label="Visit">{VISIT_LABELS[a.visitType] || 'In person'}</td>
                  <td data-label="Status"><Pill status={a.status}>{APPOINTMENT_STATUS[a.status]}</Pill></td>
                  <td className="actions">
                    {['pending_payment', 'confirmed'].includes(a.status) && (
                      <ConfirmButton onConfirm={() => run(`/appointments/${a._id}/cancel`, 'PATCH')}>Cancel</ConfirmButton>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}

// ---------- /admin/payments ----------

export function AdminPayments() {
  const payments = useFetch('/payments');
  const report = useFetch('/payments/report');
  const { run, error } = useAction(() => { payments.refetch(); report.refetch(); });
  const r = report.data;

  return (
    <>
      <PageHead title="Payments & refunds" />
      <ErrorNote>{error}</ErrorNote>
      {r && (
        <StatGrid>
          <Stat label="Total revenue" value={nairaFromKobo(r.total)} note={`${r.count} paid appointments`} tone="good" />
          <Stat label="This month" value={nairaFromKobo(r.thisMonth.total)} note={`${r.thisMonth.count} paid · last month ${nairaFromKobo(r.lastMonth.total)}`} />
          <Stat label="Waiting for refund" value={r.refundable} note="Paid after the slot's hold ended" tone={r.refundable ? 'warn' : ''} />
        </StatGrid>
      )}
      <div className="split">
        <Panel title="Revenue by doctor" flush>
          {r && r.byDoctor.length === 0 && <p className="muted panel-empty">No paid bookings yet.</p>}
          {r?.byDoctor.length > 0 && (
            <table className="data-table stack-on-phone">
              <thead><tr><th>Doctor</th><th>Paid appointments</th><th>Earnings</th></tr></thead>
              <tbody>
                {r.byDoctor.map((row) => (
                  <tr key={row.doctorId}><td data-label="Doctor">Dr {row.name}</td><td data-label="Paid appointments">{row.count}</td><td data-label="Earnings"><strong>{nairaFromKobo(row.total)}</strong></td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel title="Revenue by specialty">
          {r?.bySpecialty.length
            ? <ShareBars format={nairaFromKobo} rows={r.bySpecialty.map((x) => ({ label: x.specialty, value: x.total }))} />
            : <p className="muted">No paid bookings yet.</p>}
        </Panel>
      </div>
      <Panel title="Transactions" flush>
        {payments.data?.payments.length === 0 && <p className="muted panel-empty">No transactions yet.</p>}
        {payments.data?.payments.length > 0 && (
          <table className="data-table stack-on-phone">
            <thead><tr><th>Reference</th><th>Patient</th><th>Doctor</th><th>Amount</th><th>Booking</th><th>Payment</th><th><span className="sr-only">Action</span></th></tr></thead>
            <tbody>
              {payments.data.payments.map((p) => (
                <tr key={p._id}>
                  <td data-label="Reference"><code className="small ref" title={p.reference}>{p.reference}</code></td>
                  <td data-label="Patient">{p.patient?.name}</td>
                  <td data-label="Doctor">Dr {p.doctor?.name}</td>
                  <td data-label="Amount"><strong>{nairaFromKobo(p.amount)}</strong></td>
                  <td data-label="Booking">{APPOINTMENT_STATUS[p.appointment?.status] || '—'}</td>
                  <td data-label="Payment"><Pill status={p.status}>{PAYMENT_STATUS[p.status]}</Pill></td>
                  <td className="actions">
                    {['paid', 'needs_refund'].includes(p.status) && (
                      <ConfirmButton className="btn danger btn-sm" confirmText="Yes, refund" keepText="Not now" onConfirm={() => run(`/payments/${p._id}/refund`, 'POST')}>Refund</ConfirmButton>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}
