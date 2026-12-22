import { useState, useEffect, useMemo } from 'react';
import {
  FiMap,
  FiUsers,
  FiPlus,
  FiUserPlus,
  FiClipboard,
  FiClock,
  FiNavigation,
  FiSettings,
  FiRefreshCw,
  FiGlobe,
} from 'react-icons/fi';
import useContent from '../hooks/useContent';
import FieldMap from './FieldMap';
import Website from './Website';
import { Dialog, ErrorText, WorkItem } from './common';
import { openTask, time, values } from './api';

const tabs = [
  ['Field map', FiMap],
  ['Tasks', FiClipboard],
  ['Staff', FiUsers],
  ['Website', FiGlobe],
];
const labels = {
  create: 'Add staff',
  edit: 'Manage account',
  assign: 'Assign task',
  cancel: 'Cancel task',
  reset: 'Reset password',
  disable: 'Disable account',
  enable: 'Enable account',
  issued: 'Account credentials',
};

function Manage({ dialog, show, run, busy, error, employees }) {
  const { SERVICES } = useContent();
  const { mode, p, task } = dialog;
  async function submit(e) {
    const result = await run(mode, { employee: p?.id, task: task?.id, ...values(e) });
    if (result) show(result.temp ? { mode: 'issued', ...result } : null);
  }
  return (
    <Dialog
      title={labels[mode]}
      close={() => {
        if (!busy) show(null);
      }}
    >
      {mode === 'issued' ? (
        <div className="space-y-4">
          <p className="text-sm">
            Give these credentials privately to this employee. The temporary password is shown once and must
            be changed on sign-in.
          </p>
          <div className="rounded-xl bg-brand-50 p-4">
            <p className="s-kicker">Username</p>
            <p className="mb-3 font-semibold">{dialog.login}</p>
            <p className="s-kicker">Temporary password</p>
            <code className="select-all break-all">{dialog.temp}</code>
          </div>
          <button className="s-primary w-full" onClick={() => show(null)}>
            Done
          </button>
        </div>
      ) : (
        <form key={mode} className="s-form" onSubmit={submit}>
          {['create', 'edit'].includes(mode) && (
            <>
              <label>
                Full name
                <input name="name" required maxLength="80" defaultValue={p?.name} />
              </label>
              <label>
                Username
                <input
                  name="login"
                  required
                  minLength="3"
                  maxLength="40"
                  spellCheck="false"
                  autoCapitalize="none"
                  readOnly={!!p}
                  defaultValue={p?.login}
                />
              </label>
              <label>
                Service or team
                <input
                  name="team"
                  list="teams"
                  required
                  defaultValue={p?.team}
                  maxLength="80"
                  placeholder="Select or type a team"
                />
              </label>
              <datalist id="teams">
                {SERVICES.map((s) => (
                  <option key={s.slug} value={s.en.title} />
                ))}
              </datalist>
            </>
          )}
          {mode === 'assign' && (
            <>
              <label>
                Employee
                <select name="employee" required defaultValue="">
                  <option value="" disabled>
                    Select employee
                  </option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} · {e.login}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Task
                <input name="title" required maxLength="160" placeholder="e.g. Check water filter" />
              </label>
              <label>
                Work area
                <input name="place" required maxLength="120" placeholder="e.g. Main bazaar" />
              </label>
              <p className="text-xs">Keep patient and family details out of tasks.</p>
            </>
          )}
          {mode === 'cancel' && (
            <p>
              Cancel “{task.title}” for {p.name}?
            </p>
          )}
          {['disable', 'reset', 'enable'].includes(mode) && (
            <p>
              {labels[mode]} for {p.name} (@{p.login})?{' '}
              {mode !== 'enable' && 'This ends duty, stops sharing and signs them out.'}{' '}
              {mode === 'disable'
                ? 'Open tasks stay assigned.'
                : 'You will receive a new temporary password.'}
            </p>
          )}
          <ErrorText message={error} />
          <button
            disabled={busy}
            className={'s-primary ' + (['disable', 'cancel'].includes(mode) ? '!bg-red-800' : '')}
          >
            {mode === 'edit' ? 'Save changes' : labels[mode]}
          </button>
          {mode === 'edit' && (
            <div className="flex flex-wrap gap-2 border-t pt-4">
              {(p.enabled ? ['reset', 'disable'] : ['enable']).map((m) => (
                <button
                  key={m}
                  className="s-light"
                  disabled={busy}
                  type="button"
                  onClick={() => show({ mode: m, p })}
                >
                  {labels[m]}
                </button>
              ))}
            </div>
          )}
        </form>
      )}
    </Dialog>
  );
}

export default function Admin({ data, run, error, clearError, refresh, busy, online }) {
  const [tab, setTab] = useState('Field map');
  const [dialog, setDialog] = useState(null);
  const [filter, setFilter] = useState('Open');
  const [tick, setTick] = useState(Date.now);
  const { people, tasks } = data;
  const employees = useMemo(() => people.filter((p) => p.enabled), [people]);
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  useEffect(() => {
    const update = () => setTick(Date.now());
    const t = setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  // Use the server clock plus elapsed local time, including time spent asleep.
  const elapsed = Math.max(0, tick - data.started);
  const fresh = online && elapsed < 35000;
  const now = Date.parse(data.now) + elapsed;
  const live = (p) => fresh && p.started && p.lat != null && now - Date.parse(p.received) < 90000;
  // Preserve the layer array between polls until a marker expires.
  const liveIds = employees
    .filter(live)
    .map((p) => p.id)
    .join(',');
  const pins = useMemo(() => employees.filter((p) => liveIds.includes(p.id)), [employees, liveIds]);
  const stats = [
    ['Active staff', employees.length, FiUsers],
    ['On duty', employees.filter((p) => p.started).length, FiClock],
    ['Sharing GPS', pins.length, FiNavigation],
    ['Open tasks', tasks.filter(openTask).length, FiClipboard],
  ];
  const work = tasks.filter((t) => (filter === 'Open' ? openTask(t) : !openTask(t)));
  const show = (d) => {
    clearError();
    setDialog(d);
  };

  return (
    <>
      <div className="s-row s-title flex-wrap">
        <div>
          <p className="s-kicker">Admin workspace</p>
          <h1>Field overview</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="s-light" disabled={busy || !fresh} onClick={() => show({ mode: 'create' })}>
            <FiUserPlus />
            Add staff
          </button>
          <button
            className="s-primary"
            disabled={!employees.length || busy || !fresh}
            onClick={() => show({ mode: 'assign' })}
          >
            <FiPlus />
            Assign task
          </button>
        </div>
      </div>
      {!dialog && tab !== 'Website' && <ErrorText message={error} />}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([title, value, Icon]) => (
          <div className="s-card flex items-center gap-3 p-3 sm:gap-4 sm:p-5" key={title}>
            <span className={'s-tile ' + (title === 'Open tasks' ? '!bg-amber-50 !text-amber-700' : '')}>
              <Icon />
            </span>
            <div>
              <div className="text-xs font-medium sm:text-sm">{title}</div>
              <div className="text-2xl font-bold text-slate-900">{fresh ? value : '—'}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="s-row my-5 flex-wrap">
        <nav aria-label="Workspace" className="s-switch">
          {tabs.map(([name, Icon]) => (
            <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
              <Icon />
              {name}
            </button>
          ))}
        </nav>
        <button className="flex items-center gap-2 text-xs" onClick={refresh} aria-label="Refresh workspace">
          <FiRefreshCw />
          {fresh ? 'Updated ' + time(data.now) : 'Waiting for updates'}
        </button>
      </div>
      {tab === 'Website' && <Website {...{ run, busy, error, clearError, online }} />}
      {tab === 'Field map' && <FieldMap pins={pins} people={employees} tasks={tasks} online={fresh} />}
      {tab === 'Staff' && (
        <section>
          <h2 className="mb-4 text-xl">Staff accounts</h2>
          {!people.length && <p className="s-empty">Choose Add staff to create your first account.</p>}
          <ul className="grid gap-3 md:grid-cols-2">
            {people.map((p) => (
              <li className="s-card s-row p-4" key={p.id}>
                <div className="min-w-0">
                  <h3>{p.name}</h3>
                  <p className="my-1 text-sm">
                    @{p.login} · {p.team}
                  </p>
                  <span className={'s-pill ' + (p.enabled ? 'green' : '')}>
                    {!p.enabled ? 'Disabled' : p.started ? 'On duty' : 'Active'}
                  </span>
                </div>
                <button
                  className="s-light"
                  disabled={busy || !fresh}
                  onClick={() => show({ mode: 'edit', p })}
                >
                  <FiSettings />
                  Manage
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tab === 'Tasks' && (
        <section>
          <div className="s-row mb-4 flex-wrap">
            <h2 className="text-xl">Team tasks</h2>
            <div className="s-switch">
              {['Open', 'Closed · 30 days'].map((f) => (
                <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f}
                </button>
              ))}
            </div>
          </div>
          {!work.length && <p className="s-empty">No tasks in this view.</p>}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {work.map((t) => (
              <WorkItem key={t.id} task={t} name={byId[t.employee].name + ' · @' + byId[t.employee].login}>
                {openTask(t) && (
                  <button
                    disabled={busy || !fresh}
                    className="text-sm text-red-800 underline"
                    onClick={() => show({ mode: 'cancel', task: t, p: byId[t.employee] })}
                  >
                    Cancel task
                  </button>
                )}
              </WorkItem>
            ))}
          </ul>
        </section>
      )}
      {dialog && <Manage {...{ dialog, show, run, busy, error, employees }} />}
    </>
  );
}
