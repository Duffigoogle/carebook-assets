import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';
import emptyCalendar from '../../assets/illustrations/empty-calendar.svg';
import { clinicNow, formatDate } from '../../labels.js';

// Building blocks shared by the three dashboards.

export function PageHead({ title, eyebrow = formatDate(clinicNow().date, { weekday: 'long', day: 'numeric', month: 'long' }), children }) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
      </div>
      {children && <div className="page-head-actions">{children}</div>}
    </div>
  );
}

export function StatGrid({ children }) {
  return <div className="stat-grid">{children}</div>;
}

// tone: "good" (green), "warn" (amber) or nothing (grey) for the small line under the number.
export function Stat({ label, value, note, tone, to }) {
  const body = (
    <>
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      {note && <p className={`stat-note ${tone || ''}`}>{note}</p>}
    </>
  );
  return to ? <Link to={to} className="card stat-card link">{body}</Link> : <div className="card stat-card">{body}</div>;
}

// A card with a title row; "action" is anything shown on the right of the title.
export function Panel({ title, action, children, className = '', flush = false }) {
  return (
    <section className={`card panel ${className}`}>
      {(title || action) && (
        <div className="panel-head">
          {title && <h2>{title}</h2>}
          {action}
        </div>
      )}
      <div className={flush ? 'panel-body flush' : 'panel-body'}>{children}</div>
    </section>
  );
}

export function PanelLink({ to, children }) {
  return <Link to={to} className="panel-link">{children} <Icon name="arrow" size={14} /></Link>;
}

const PILL_TONE = {
  confirmed: 'green', paid: 'green', open: 'green', approved: 'green',
  pending_payment: 'amber', needs_refund: 'amber', refund_pending: 'amber', pending: 'amber', held: 'amber',
  completed: 'blue', refunded: 'blue', in_progress: 'blue',
  cancelled: 'red', expired: 'red', rejected: 'red',
};
export function Pill({ status, children }) {
  return <span className={`pill-status ${PILL_TONE[status] || 'grey'}`}>{children}</span>;
}

export function Empty({ children, action }) {
  return (
    <div className="empty-state">
      <img src={emptyCalendar} alt="" width="96" height="84" />
      <p>{children}</p>
      {action}
    </div>
  );
}

// Upcoming / Past / Cancelled style switch.
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map(([key, text, count]) => (
        <button key={key} type="button" role="tab" aria-selected={value === key} className={value === key ? 'on' : ''} onClick={() => onChange(key)}>
          {text}{count !== undefined && <span className="seg-count">{count}</span>}
        </button>
      ))}
    </div>
  );
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return <p className="error" role="alert">{children}</p>;
}

// Simple bar chart: one bar per item, the last (current) one highlighted.
// rows: [{ label, value }], format: turns a value into the text on the bar.
export function BarChart({ rows, format = String, label }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <figure className="bar-chart" aria-label={label}>
      <div className="bars">
        {rows.map((r, i) => (
          <div className="bar-col" key={r.label}>
            <span className="bar-value">{r.value ? format(r.value) : ''}</span>
            <div className={`bar ${i === rows.length - 1 ? 'now' : ''}`} style={{ height: `${Math.max((r.value / max) * 100, r.value ? 4 : 1)}%` }} />
            <span className="bar-label">{r.label}</span>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">{rows.map((r) => `${r.label}: ${format(r.value)}`).join(', ')}</figcaption>
    </figure>
  );
}

// Horizontal bars for parts of a total, e.g. revenue by specialty.
export function ShareBars({ rows, format = String }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="share-bars">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="row between"><span>{r.label}</span><strong>{format(r.value)}</strong></div>
          <div className="share-track"><div className="share-fill" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

// A button that asks "Are you sure?" in place before doing something that
// can't be undone, such as cancelling a paid appointment.
export function ConfirmButton({ children, confirmText = 'Yes, cancel', keepText = 'Keep it', onConfirm, className = 'btn danger btn-sm' }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!asking) return <button type="button" className={className} onClick={() => setAsking(true)}>{children}</button>;
  return (
    <span className="confirm-inline">
      <button
        type="button"
        className="btn danger-solid btn-sm"
        disabled={busy}
        onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); setAsking(false); } }}
      >
        {busy ? 'Please wait...' : confirmText}
      </button>
      <button type="button" className="btn secondary btn-sm" onClick={() => setAsking(false)}>{keepText}</button>
    </span>
  );
}
