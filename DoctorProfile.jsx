import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import BookingForm from '../components/BookingForm.jsx';
import Stars from '../components/Stars.jsx';
import Avatar from '../components/Avatar.jsx';
import Icon from '../components/Icon.jsx';
import { visitTypesText } from '../labels.js';

function Reviews({ doctorId }) {
  const [page, setPage] = useState(1);
  const { data, loading, error } = useFetch(`/doctors/${doctorId}/reviews?page=${page}`);

  if (error) return <p className="error">{error}</p>;
  if (loading && !data) return <p className="muted">Loading reviews...</p>;
  if (!data.total) return <p className="muted">No reviews yet. Patients can review a doctor after a completed visit.</p>;

  return (
    <>
      {data.reviews.map((r) => (
        <article className="review" key={r._id}>
          <Avatar name={r.patientName} size="sm" />
          <div>
            <div className="row">
              <strong>{r.patientName}</strong>
              <span className="stars" aria-label={`${r.rating} out of 5`}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
              <span className="small muted">{new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </div>
            {r.comment && <p className="small">{r.comment}</p>}
          </div>
        </article>
      ))}
      {data.pages > 1 && (
        <div className="row">
          <button className="btn secondary btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</button>
          <span className="small">Page {data.page} of {data.pages}</span>
          <button className="btn secondary btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Older</button>
        </div>
      )}
    </>
  );
}

export default function DoctorProfile() {
  const { id } = useParams();
  const { hash } = useLocation();
  const { data, loading, error } = useFetch(`/doctors/${id}`);

  // "Book" on the doctor list links to #book: scroll to the booking form.
  useEffect(() => {
    if (data && hash === '#book') document.getElementById('book')?.scrollIntoView({ behavior: 'smooth' });
  }, [data, hash]);

  if (loading) return <p>Loading profile...</p>;
  if (error) return <p className="error">{error}</p>;
  const { doctor } = data;

  return (
    <>
      <Link to="/doctors" className="back-link"><Icon name="back" size={16} /> All doctors</Link>
      <div className="profile-layout">
        <div className="stack">
          <section className="card profile-head">
            <Avatar name={doctor.name} size="lg" />
            <div>
              <div className="row">
                <h1>Dr {doctor.name}</h1>
                <span className="pill-status green">Approved</span>
              </div>
              <p className="muted">{doctor.specialty}{doctor.qualifications?.length > 0 && ` · ${doctor.qualifications.join(', ')}`}</p>
              <p className="profile-facts small">
                <Stars rating={doctor.rating} />
                {doctor.location && <span><Icon name="pin" size={15} /> {doctor.location}</span>}
                {doctor.yearsExperience > 0 && <span><Icon name="steth" size={15} /> {doctor.yearsExperience} years' experience</span>}
              </p>
            </div>
          </section>

          <section className="card panel-pad">
            <h2 className="h-sm">About</h2>
            <p>{doctor.bio || 'This doctor has not added a description yet.'}</p>
            <dl className="kv left">
              <dt>Visits</dt><dd>{visitTypesText(doctor.visitTypes)}</dd>
              {doctor.address && <><dt>Clinic address</dt><dd>{doctor.address}</dd></>}
              <dt>Consultation</dt><dd>{doctor.slotMinutes} minutes</dd>
            </dl>
          </section>

          <section className="card panel-pad">
            <div className="row between">
              <h2 className="h-sm">Patient reviews</h2>
              {doctor.rating?.count > 0 && <span className="small muted">{doctor.rating.count} review{doctor.rating.count === 1 ? '' : 's'}</span>}
            </div>
            <Reviews doctorId={doctor._id} />
          </section>
        </div>
        <BookingForm doctor={doctor} />
      </div>
    </>
  );
}
