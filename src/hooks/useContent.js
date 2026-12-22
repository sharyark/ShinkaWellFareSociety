import { createContext, useContext } from 'react';
import * as defaults from '../data/content';
import { SECTIONS, clean } from '../data/schema';
import { resolve } from '../data/site';

// Stored sections replace the built-in ones; anything missing or invalid keeps the default.
export function merge(stored = {}) {
  const out = {};
  for (const [key, { schema }] of Object.entries(SECTIONS)) {
    out[key] = defaults[key];
    if (stored[key] !== undefined) {
      try {
        out[key] = clean(schema, stored[key]);
      } catch {
        // Keep the default.
      }
    }
  }
  return out;
}

export const ContentContext = createContext({ ...resolve(merge()), loaded: true, apply() {} });

export default function useContent() {
  return useContext(ContentContext);
}
