import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';
import { naira, visitTypesText } from '../labels.js';

// One doctor in the "Find a doctor" list.
export default function DoctorCard({ doctor }) {
  return (
    <article className="card doctor-row">
      <Avatar name={doctor.name} size="lg" />
      <div className="doctor-row-main">
        <div className="doctor-row-top">
          <div>
            <h2><Link to={`/doctors/${doctor._id}`}>Dr {doctor.name}</Link></h2>
            <p className="muted small">{doctor.specialty}{doctor.yearsExperience > 0 && ` · ${doctor.yearsExperience} years' experience`}</p>
          </div>
          <div className="doctor-fee"><strong>{naira(doctor.fee)}</strong><span className="muted small">per consultation</span></div>
        </div>
        <p className="doctor-row-facts small">
          <span>
            {doctor.rating?.count
              ? <><span className="stars">★</span> <strong>{doctor.rating.average.toFixed(1)}</strong> <span className="muted">({doctor.rating.count} review{doctor.rating.count === 1 ? '' : 's'})</span></>
              : <span className="muted">No reviews yet</span>}
          </span>
          {doctor.location && <span className="muted"><Icon name="pin" size={14} /> {doctor.location}</span>}
          <span className="muted"><Icon name={doctor.visitTypes?.includes('video') ? 'video' : 'user'} size={14} /> {visitTypesText(doctor.visitTypes)}</span>
        </p>
        {doctor.bio && <p className="muted small doctor-bio">{doctor.bio}</p>}
        <div className="doctor-row-actions">
          <Link className="btn secondary btn-sm" to={`/doctors/${doctor._id}`}>View profile</Link>
          <Link className="btn btn-sm" to={`/doctors/${doctor._id}#book`}>Book</Link>
        </div>
      </div>
    </article>
  );
}
