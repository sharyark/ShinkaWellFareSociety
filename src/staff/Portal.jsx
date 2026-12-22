import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { FiDownload, FiLock, FiLogOut, FiKey, FiArrowRight, FiShield, FiArrowLeft } from 'react-icons/fi';
import Logo from '../components/Logo';
import usePageMeta from '../hooks/usePageMeta';
import { galleryImages } from '../data/site';
import Employee from './Employee';
import { ErrorText, Dialog } from './common';
import { values, request } from './api';
import './staff.css';

const Admin = lazy(() => import('./Admin'));

function Password({ run, busy, error }) {
  function change(e) {
    const fields = values(e);
    const confirm = e.currentTarget.elements.confirm;
    if (fields.next !== fields.confirm) {
      confirm.setCustomValidity('Passwords do not match.');
      confirm.reportValidity();
      return;
    }
    run('password', { next: fields.next, current: fields.current });
  }
  return (
    <form
      className="s-form"
      onSubmit={change}
      onInput={(e) => e.currentTarget.elements.confirm.setCustomValidity('')}
    >
      <label>
        Current or temporary password
        <input name="current" required maxLength="128" type="password" autoComplete="current-password" />
      </label>
      <label>
        New password
        <input
          name="next"
          required
          type="password"
          autoComplete="new-password"
          minLength="12"
          maxLength="128"
          placeholder="At least 12 characters"
        />
      </label>
      <label>
        Confirm new password
        <input name="confirm" required type="password" autoComplete="new-password" />
      </label>
      <ErrorText message={error} />
      <button className="s-primary" disabled={busy}>
        Save password
      </button>
    </form>
  );
}

function Login({ run, busy, error }) {
  return (
    <section className="s-login">
      <div
        style={{
          backgroundImage:
            'linear-gradient(12deg,#022c22 2%,#022c220c 87%), url(' + galleryImages.streetLight + ')',
        }}
        className="s-photo"
      >
        <div>
          <span className="s-kicker !text-amber-300">Field operations</span>
          <div className="mt-3 text-4xl font-semibold leading-tight">
            Serving Shinka,
            <br />
            together.
          </div>
        </div>
      </div>
      <div className="px-6 py-10 sm:p-12">
        <span className="s-tile">
          <FiLock />
        </span>
        <h1 className="mt-5">Staff sign in</h1>
        <p className="mt-2 text-sm">Use the account issued by the society.</p>
        <form onSubmit={(e) => run('login', values(e))} className="s-form mt-7">
          <label>
            Username
            <input
              name="login"
              required
              autoComplete="username"
              autoCapitalize="none"
              maxLength="40"
              spellCheck="false"
            />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" maxLength="128" required />
          </label>
          <ErrorText message={error} />
          <button className="s-primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
            <FiArrowRight />
          </button>
        </form>
        <p className="mt-6 text-sm">Forgot your password? Ask the office for a reset.</p>
        <div className="mt-6 flex items-start gap-2 border-t pt-5 text-sm text-brand-800">
          <FiShield className="mt-0.5" />
          Location stays off until you choose to share it on duty.
        </div>
      </div>
    </section>
  );
}

export default function Portal() {
  usePageMeta('Staff portal', 'Private workspace for Shinka Welfare Society staff.');
  const [data, setData] = useState();
  const [err, setErr] = useState('');
  const [syncError, setSyncError] = useState('');
  const [modal, setModal] = useState('');
  const [busy, setBusy] = useState(false);
  const [install, setInstall] = useState(null);
  const version = useRef(null);
  const current = useRef(null);
  const role = useRef(null);
  const u = data?.user;

  const reset = useCallback((message = '') => {
    version.current = null;
    current.current = null;
    setData({ user: null });
    setErr(message);
    setModal('');
    setSyncError('');
  }, []);

  const refresh = useCallback(async () => {
    const v = (version.current = Symbol());
    try {
      const started = Date.now();
      const snapshot = await request('dashboard', current.current);
      if (v !== version.current) return;
      if (current.current && !snapshot.user) {
        reset('Sign in again.');
        return;
      }
      current.current = snapshot.user?.id ?? null;
      role.current = snapshot.user?.role ?? null;
      setData({ ...snapshot, started });
      setSyncError('');
    } catch (e) {
      if (v !== version.current) return;
      if (e.status === 401) reset(e.message);
      else setSyncError(e.message);
    }
  }, [reset]);

  useEffect(() => {
    let active = true,
      timer;
    // Staff phones refresh less often to stay within the hosting plan's monthly request allowance.
    const delay = () => (role.current === 'admin' ? 15000 : 45000);
    const poll = async () => {
      if (!document.hidden && current.current !== null) await refresh();
      if (active) timer = setTimeout(poll, delay());
    };
    const visible = () => {
      if (!document.hidden) refresh();
    };
    const offline = () => {
      version.current = null;
      setSyncError('Offline. Live updates are unavailable.');
    };
    refresh().then(() => {
      if (active) timer = setTimeout(poll, delay());
    });
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', visible);
    window.addEventListener('offline', offline);
    return () => {
      active = false;
      version.current = null;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', visible);
      window.removeEventListener('offline', offline);
    };
  }, [refresh]);

  useEffect(() => {
    const prompt = (e) => {
      e.preventDefault();
      setInstall(e);
    };
    window.addEventListener('beforeinstallprompt', prompt);
    const manifest = document.createElement('link');
    manifest.rel = 'manifest';
    manifest.href = '/staff.webmanifest';
    document.head.appendChild(manifest);
    if ('serviceWorker' in navigator)
      navigator.serviceWorker.register('/staff-sw.js', { scope: '/staff' }).catch(() => {});
    return () => {
      manifest.remove();
      window.removeEventListener('beforeinstallprompt', prompt);
    };
  }, []);

  async function run(action, fields) {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const result = await request(action, u?.id, fields);
      if (action === 'logout') {
        reset();
        return;
      }
      if (action === 'login' || action === 'password') {
        version.current = null;
        current.current = result.user.id;
        setModal('');
        setData({ user: result.user });
      }
      await refresh();
      return result;
    } catch (e) {
      if (e.status === 401) reset(e.message);
      else setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  const props = { data, refresh, run, busy, error: err, clearError: () => setErr(''), online: !syncError };
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return (
    <div className="staff">
      <header className="border-b bg-white">
        <div className="s-row container-x py-3">
          <a href="/" aria-label="Back to society website" className="flex items-center gap-2">
            <Logo className="h-10 w-10" />
            <span className="font-bold leading-tight text-brand-950">
              Shinka<span className="hidden sm:inline"> Welfare Society</span>
              <span className="s-kicker block !text-[10px]">Staff portal</span>
            </span>
          </a>
          <div className="flex items-center gap-1 sm:gap-3">
            {!standalone && (
              <button
                className="s-bar"
                aria-label="Install app"
                onClick={() => {
                  if (install) {
                    install.prompt();
                    setInstall(null);
                  } else setModal('install');
                }}
              >
                <FiDownload />
                <span className={u ? 'hidden sm:inline' : ''}>Install app</span>
              </button>
            )}
            {u && !u.temporary && (
              <button
                className="s-bar"
                onClick={() => {
                  setErr('');
                  setModal('password');
                }}
                aria-label="Change password"
              >
                <FiKey />
                <span className="hidden sm:inline">Password</span>
              </button>
            )}
            {u && (
              <button className="s-bar" disabled={busy} onClick={() => run('logout')} aria-label="Sign out">
                <FiLogOut />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="container-x pb-14">
        {syncError && (
          <div role="alert" className="s-row my-4 rounded-xl bg-amber-100 p-4 text-sm">
            {syncError}
            <button className="underline" onClick={refresh}>
              Retry
            </button>
          </div>
        )}
        {!data || (u && !u.temporary && !data.people) ? (
          <p className="py-10">Connecting to staff portal…</p>
        ) : !u ? (
          <>
            <Login {...props} />
            <a className="mx-auto mt-6 flex w-fit items-center gap-2 text-sm" href="/">
              <FiArrowLeft /> Society website
            </a>
          </>
        ) : u.temporary ? (
          <div className="s-card mx-auto mt-10 max-w-md p-7">
            <h1>Set your password</h1>
            <p className="mb-6 mt-2 text-sm">
              Replace the temporary password for {u.login} to open your workspace.
            </p>
            <Password {...props} />
          </div>
        ) : u.role === 'admin' ? (
          <Suspense fallback={<p>Opening admin workspace…</p>}>
            <Admin key={u.id} {...props} />
          </Suspense>
        ) : (
          <Employee key={u.id} {...props} />
        )}
      </main>
      {modal && (
        <Dialog
          title={modal === 'install' ? 'Install Shinka Staff' : 'Change password'}
          close={() => setModal('')}
        >
          {modal === 'install' ? (
            <div className="space-y-4 text-sm leading-relaxed">
              <p>
                On Android, open this page in Chrome. Open the menu and choose Install app or Add to Home
                screen.
              </p>
              <p>On iPhone, open this page in Safari. In Share, choose Add to Home Screen.</p>
              <p>Work updates require internet access.</p>
            </div>
          ) : (
            <Password {...props} />
          )}
        </Dialog>
      )}
    </div>
  );
}
