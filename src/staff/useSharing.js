import { useEffect, useRef, useState, useCallback } from 'react';
import { request } from './api';

// Each run gets a server lease. Late callbacks from an ended run cannot publish.
export default function useSharing(person, refresh, online) {
  const uid = person.id;
  const current = useRef(null);
  const [state, setState] = useState({});
  const stop = useCallback(
    (message = '', remoteLease) => {
      const run = current.current;
      current.current = null;
      clearTimeout(run?.timer);
      setState({ message });
      const lease = run?.lease || remoteLease;
      if (lease) {
        request('stop', uid, { lease }, true)
          .then(() => {
            if (!document.hidden) refresh();
          })
          .catch(() => {
            if (!current.current)
              setState({
                message: 'Stopped here. If the network is down the last pin expires within 90 seconds.',
              });
          });
      }
    },
    [uid, refresh],
  );

  useEffect(() => {
    const pause = () => {
      if (current.current) stop('Sharing stopped. Keep the app open and start sharing again when ready.');
    };
    const visibility = () => {
      if (document.hidden) pause();
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', pause);
    window.addEventListener('offline', pause);
    return () => {
      pause();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('offline', pause);
    };
  }, [stop]);
  useEffect(() => {
    if (current.current && (!person.started || !online)) stop('Sharing stopped.');
  }, [person.started, online, stop]);

  async function start() {
    if (current.current || document.hidden || !online) return;
    if (!window.isSecureContext || !navigator.geolocation) {
      setState({ message: 'GPS needs a supported browser and a secure HTTPS connection.' });
      return;
    }
    const run = {};
    current.current = run;
    const active = () => current.current === run && !document.hidden;
    setState({ active: true });
    async function locate() {
      if (!active()) return;
      try {
        const point = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            maximumAge: 0,
            timeout: 20000,
          }),
        );
        if (!active()) return;
        if (Date.now() - point.timestamp > 30000) throw new Error('GPS reading too old. Try again outdoors.');
        const { latitude: lat, longitude: lng, accuracy } = point.coords;
        const result = await request('point', uid, { lease: run.lease, lat, lng, accuracy });
        if (!active()) return;
        setState({ active: true, received: result.received, accuracy });
        run.timer = setTimeout(locate, 15000);
      } catch (e) {
        if (active())
          stop(
            e.code === 1
              ? 'Permission denied. Allow precise location in browser settings, then try again.'
              : e.code === 2 || e.code === 3
                ? 'No GPS fix. Turn on location and try again outdoors.'
                : e.message,
          );
      }
    }
    try {
      const { lease } = await request('share', uid, { consent: true });
      if (!active()) {
        await request('stop', uid, { lease }, true);
        return;
      }
      run.lease = lease;
      locate();
    } catch (e) {
      if (active()) stop(e.message);
    }
  }
  return { ...state, start, stop };
}
