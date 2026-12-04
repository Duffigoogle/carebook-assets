import { useFetch } from '../hooks/useFetch.js';

const STATUS_TEXT = { held: 'Being held', booked: 'Booked', past: 'Passed' };

// Shows every slot for the day. Only open ones can be chosen; held and booked
// ones are greyed out so patients can see how busy the doctor is.
export default function SlotPicker({ doctorId, date, value, onChange }) {
  const { data, loading, error } = useFetch(date ? `/doctors/${doctorId}/slots?date=${date}` : null);

  if (!date) return <p className="muted small">Choose a date to see open times.</p>;
  if (loading) return <p className="muted small">Finding open times...</p>;
  if (error) return <p className="error">{error}</p>;
  if (data?.away) return <p className="muted small">The doctor is away on this date. Try another day.</p>;
  if (!data?.schedule.length) return <p className="muted small">The doctor doesn't work on this day. Try another day.</p>;

  return (
    <>
      <div className="slots">
        {data.schedule.map(({ time, status }) => (
          <button
            type="button"
            key={time}
            className={`slot ${status} ${value === time ? 'selected' : ''}`}
            disabled={status !== 'open'}
            aria-pressed={value === time}
            title={STATUS_TEXT[status]}
            onClick={() => onChange(time)}
          >
            {time}
            {status !== 'open' && <span className="sr-only"> ({STATUS_TEXT[status]})</span>}
          </button>
        ))}
      </div>
      {!data.slots.length && (
        <p className="muted small">
          {data.schedule.every((s) => s.status === 'past')
            ? 'All the times on this date have passed. Try another day.'
            : 'Every slot on this date is taken. Try another day.'}
        </p>
      )}
      <p className="legend small muted">
        <span><i className="key open" /> Open</span>
        <span><i className="key held" /> Being held (may free up)</span>
        <span><i className="key booked" /> Booked</span>
      </p>
    </>
  );
}
