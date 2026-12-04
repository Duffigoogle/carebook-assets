import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../api.js';

// Loads data when the page opens and whenever the url changes.
export function useFetch(url) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!url) return undefined;
    let ignore = false; // stops an old, slow response replacing a newer one
    setLoading(true);
    setError('');
    apiFetch(url)
      .then((result) => {
        if (!ignore) setData(result);
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [url, version]);

  const refetch = useCallback(() => setVersion((v) => v + 1), []);
  return { data, loading, error, refetch };
}
