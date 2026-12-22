import { useCallback, useEffect, useMemo, useState } from 'react';
import { ContentContext, merge } from '../hooks/useContent';
import { resolve } from '../data/site';

const KEY = 'sws-content';

function cached() {
  try {
    return JSON.parse(localStorage.getItem(KEY))?.sections || {};
  } catch {
    return {};
  }
}

// Renders at once with the last known (or built-in) content, then swaps in the latest edits.
export default function ContentProvider({ children }) {
  const [state, setState] = useState(() => ({ sections: cached(), loaded: false }));
  useEffect(() => {
    let active = true;
    fetch('/api/content')
      .then((r) => (r.ok && r.headers.get('Content-Type')?.includes('json') ? r.json() : Promise.reject()))
      .then(({ sections = {} }) => {
        if (!active) return;
        setState({ sections, loaded: true });
        try {
          localStorage.setItem(KEY, JSON.stringify({ sections }));
        } catch {
          // Private mode or full storage: fine without a cache.
        }
      })
      .catch(() => active && setState((s) => ({ ...s, loaded: true })));
    return () => {
      active = false;
    };
  }, []);
  // Lets the admin see a saved section right away instead of waiting for the cache to expire.
  const apply = useCallback((key, value) => {
    setState((s) => {
      const sections = { ...s.sections };
      if (value === undefined) delete sections[key];
      else sections[key] = value;
      return { ...s, sections };
    });
  }, []);
  const value = useMemo(
    () => ({ ...resolve(merge(state.sections)), loaded: state.loaded, apply }),
    [state, apply],
  );
  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}
