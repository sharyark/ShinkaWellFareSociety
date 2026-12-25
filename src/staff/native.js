import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';

// True inside the Shinka Staff Android app, false in a browser or the installed PWA.
export const isApp = Capacitor.isNativePlatform();

const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');
const LocalNotifications = registerPlugin('LocalNotifications');

// Android sends readings about every second; the server only needs one every 30 seconds.
const EVERY = 30000;

// Android throttles requests from a backgrounded web view after a few minutes, so readings
// go through native HTTP. The lease is the only credential: no cookie or origin is involved.
async function beacon(lease, reading) {
  const res = await CapacitorHttp.post({
    url: window.location.origin + '/api/staff',
    headers: { 'Content-Type': 'application/json' },
    data: { action: 'beacon', lease, lat: reading.latitude, lng: reading.longitude, accuracy: reading.accuracy },
  });
  if (res.status >= 400) throw Object.assign(new Error(res.data?.error || 'Update failed.'), { status: res.status });
  return res.data;
}

// Starts background location for one sharing lease. Returns a function that stops it.
// onSent(result, accuracy) runs after each accepted reading; onEnd(message) when sharing must stop.
export async function watchInBackground(lease, { onSent, onEnd }) {
  try {
    // Android 13+ hides the "sharing your location" notice without this permission.
    await LocalNotifications.requestPermissions();
  } catch {
    // Older Android versions need no permission.
  }
  let stopped = false;
  let sending = false;
  let last = 0;
  let id;
  const stop = () => {
    stopped = true;
    if (id) BackgroundGeolocation.removeWatcher({ id }).catch(() => {});
  };
  id = await BackgroundGeolocation.addWatcher(
    {
      backgroundTitle: 'Shinka Staff is sharing your location',
      backgroundMessage: 'Open the app and tap Stop sharing to turn it off.',
      requestPermissions: true,
      stale: false,
      distanceFilter: 0,
    },
    (reading, error) => {
      if (stopped) return;
      if (error) {
        stop();
        onEnd(
          error.code === 'NOT_AUTHORIZED'
            ? 'Location permission is off. Allow it for Shinka Staff in phone settings, then try again.'
            : error.message || 'Location unavailable.',
        );
        return;
      }
      if (!reading || sending || Date.now() - last < EVERY) return;
      sending = true;
      last = Date.now();
      beacon(lease, reading)
        .then((result) => !stopped && onSent(result, reading.accuracy))
        .catch((e) => {
          // Network drops are retried with the next reading; a refused lease ends sharing.
          if (e.status && !stopped) {
            stop();
            onEnd(e.status === 409 ? 'Sharing ended. Start sharing again when ready.' : e.message);
          }
        })
        .finally(() => {
          sending = false;
        });
    },
  );
  if (stopped) stop();
  return stop;
}
