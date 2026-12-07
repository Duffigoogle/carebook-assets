import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import DoctorCard from '../components/DoctorCard.jsx';
import Icon from '../components/Icon.jsx';

const EMPTY_FILTERS = {
  specialty: '', location: '', visitType: '', minFee: '', maxFee: '', minRating: '', availableToday: false, sort: 'name',
};

// Waits until typing pauses, so we don't call the API on every keystroke.
function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export default function Doctors() {
  // The home page search links here with ?q=, ?location=, ?specialty= or ?availableOn=today.
  const [searchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [filters, setFilters] = useState(() => ({
    ...EMPTY_FILTERS,
    specialty: searchParams.get('specialty') || '',
    location: searchParams.get('location') || '',
    availableToday: searchParams.get('availableOn') === 'today',
  }));
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false); // phones only
  const search = useDebounced(q);
  const minFee = useDebounced(filters.minFee);
  const maxFee = useDebounced(filters.maxFee);

  // Any change to the search or filters starts again from page 1.
  useEffect(() => setPage(1), [search, minFee, maxFee]);
  const setFilter = (name, value) => {
    setFilters({ ...filters, [name]: value });
    setPage(1);
  };
  const update = (e) => setFilter(e.target.name, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
  const clear = () => { setQ(''); setFilters(EMPTY_FILTERS); setPage(1); };

  const params = new URLSearchParams({ page, sort: filters.sort });
  if (search) params.set('q', search);
  for (const key of ['specialty', 'location', 'visitType', 'minRating']) {
    if (filters[key]) params.set(key, filters[key]);
  }
  if (minFee) params.set('minFee', minFee);
  if (maxFee) params.set('maxFee', maxFee);
  if (filters.availableToday) params.set('availableOn', 'today');
  const { data, loading, error } = useFetch(`/doctors?${params}`);
  const activeFilters = ['visitType', 'minFee', 'maxFee', 'minRating', 'availableToday'].filter((k) => filters[k]).length;

  return (
    <>
      <div className="list-head">
        <h1>Find a doctor</h1>
        {data && <p className="muted">{data.total} approved doctor{data.total === 1 ? '' : 's'}{filters.specialty && ` in ${filters.specialty}`}</p>}
      </div>

      <div className="search-row">
        <label className="search-box">
          <Icon name="search" />
          <span className="sr-only">Search by doctor's name</span>
          <input value={q} placeholder="Search by doctor's name, e.g. Okafor" onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="search-box narrow">
          <Icon name="pin" />
          <span className="sr-only">Location</span>
          <select name="location" value={filters.location} onChange={update}>
            <option value="">All locations</option>
            {data?.locations.map((l) => <option key={l}>{l}</option>)}
          </select>
        </label>
        <button type="button" className="btn secondary filters-toggle" aria-expanded={showFilters} aria-controls="filter-panel"
          onClick={() => setShowFilters(!showFilters)}>
          {showFilters ? 'Hide filters' : `Filters${activeFilters ? ` (${activeFilters})` : ''}`}
        </button>
      </div>

      <div className="chip-row" role="group" aria-label="Specialty">
        {['', ...(data?.specialties || [])].map((s) => (
          <button key={s || 'all'} type="button" className={`chip-btn ${filters.specialty === s ? 'on' : ''}`} aria-pressed={filters.specialty === s}
            onClick={() => setFilter('specialty', s)}>
            {s || 'All specialties'}
          </button>
        ))}
      </div>

      <div className="list-layout">
        <aside id="filter-panel" className={`card filter-panel ${showFilters ? 'open' : ''}`} aria-label="Filters">
          <h2>Filters</h2>
          <fieldset>
            <legend>Consultation fee (₦)</legend>
            <div className="two-col tight">
              <label><span className="sr-only">Minimum fee</span><input name="minFee" type="number" min="0" step="500" placeholder="Min" value={filters.minFee} onChange={update} /></label>
              <label><span className="sr-only">Maximum fee</span><input name="maxFee" type="number" min="0" step="500" placeholder="Max" value={filters.maxFee} onChange={update} /></label>
            </div>
          </fieldset>
          <fieldset>
            <legend>Availability</legend>
            <label className="check"><input name="availableToday" type="checkbox" checked={filters.availableToday} onChange={update} />Has an open slot today</label>
          </fieldset>
          <fieldset>
            <legend>Visit type</legend>
            {[['', 'Any'], ['in_person', 'In person'], ['video', 'Video call']].map(([value, label]) => (
              <label className="check" key={label}><input type="radio" name="visitType" value={value} checked={filters.visitType === value} onChange={update} />{label}</label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Rating</legend>
            {[['', 'Any rating'], ['4.5', '4.5 and above'], ['4', '4 and above'], ['3', '3 and above']].map(([value, label]) => (
              <label className="check" key={label}><input type="radio" name="minRating" value={value} checked={filters.minRating === value} onChange={update} />{label}</label>
            ))}
          </fieldset>
          <button type="button" className="link-btn small" onClick={clear}>Clear all</button>
        </aside>

        <section aria-label="Doctors" aria-busy={loading}>
          <div className="results-bar small">
            <span className="muted">{data ? `Showing ${data.doctors.length} of ${data.total}` : 'Loading...'}</span>
            <label className="sort">Sort by
              <select name="sort" value={filters.sort} onChange={update}>
                <option value="name">Name</option>
                <option value="rating">Highest rated</option>
                <option value="fee">Lowest fee</option>
                <option value="-fee">Highest fee</option>
              </select>
            </label>
          </div>
          {error && <p className="error">{error}</p>}
          {data && data.doctors.length === 0 && (
            <div className="card empty-state">
              <p>No doctors match your search.</p>
              <button type="button" className="btn secondary" onClick={clear}>Clear filters</button>
            </div>
          )}
          <div className="doctor-list">
            {data?.doctors.map((doctor) => <DoctorCard key={doctor._id} doctor={doctor} />)}
          </div>
          {data && data.pages > 1 && (
            <nav className="pager" aria-label="Pages">
              <button type="button" className="btn secondary btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Previous</button>
              {Array.from({ length: data.pages }, (_, i) => i + 1).map((n) => (
                <button type="button" key={n} className={`btn btn-sm ${n === page ? '' : 'secondary'}`} aria-current={n === page ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>
              ))}
              <button type="button" className="btn secondary btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next ›</button>
            </nav>
          )}
        </section>
      </div>
    </>
  );
}
