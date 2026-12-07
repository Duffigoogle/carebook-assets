// Shows a rating such as ★★★★☆ 4.2 (18 reviews).
export default function Stars({ rating }) {
  if (!rating?.count) return <span className="muted small">No reviews yet</span>;
  const full = Math.round(rating.average);
  return (
    <span className="small" aria-label={`Rated ${rating.average} out of 5 from ${rating.count} reviews`}>
      <span className="stars" aria-hidden="true">{'★'.repeat(full)}{'☆'.repeat(5 - full)}</span>{' '}
      <strong>{rating.average.toFixed(1)}</strong>{' '}
      <span className="muted">({rating.count} review{rating.count === 1 ? '' : 's'})</span>
    </span>
  );
}
