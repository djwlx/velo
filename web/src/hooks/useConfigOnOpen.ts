import { useEffect, useState } from 'react';

export function useConfigOnOpen<T>(
  load: () => Promise<{ data: { values: Partial<T> } }>,
  open: boolean
) {
  const [values, setValues] = useState<Partial<T> | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!open) {
      setValues(null);
      setLoadFailed(false);
      setLoading(false);
      return;
    }

    let active = true;
    setValues(null);
    setLoadFailed(false);
    setLoading(true);

    load()
      .then((response) => {
        if (active) setValues(response.data.values);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [load, open]);

  return { values, loading, loadFailed };
}
