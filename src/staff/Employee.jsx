import { useState } from 'react';
import { FiClock, FiMapPin, FiCheck, FiPlay, FiSquare, FiNavigation, FiClipboard } from 'react-icons/fi';
import { ErrorText, WorkItem } from './common';
import { time, openTask } from './api';
import useSharing from './useSharing';

export default function Employee({ data, refresh, run, busy, error, online }) {
  const person = data.people[0];
  const on = !!person.started;
  const gps = useSharing(person, refresh, online);
  const [recent, setRecent] = useState(false);
  const tasks = data.tasks.filter((t) => openTask(t) !== recent);
  return (
    <div className="mx-auto max-w-4xl">
      <div className="s-title">
        <p className="s-kicker">{person.team}</p>
        <h1>{person.name}</h1>
        <p className="text-sm">@{person.login}</p>
      </div>
      <ErrorText message={error} />
      <section className="grid items-start gap-4 md:grid-cols-2">
        <div className="s-card s-duty">
          <div className="s-row">
            <span className="inline-flex items-center gap-2">
              <FiClock /> My duty
            </span>
            <span className="text-xs">
              {new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
          </div>
          <h2 className="mt-4 text-2xl !text-white">{on ? 'On duty' : 'Off duty'}</h2>
          <p className="mt-1 text-sm text-brand-100">
            {on
              ? 'Started at ' + time(person.started) + ' · Ends after 12 hours'
              : 'Start duty to update your tasks.'}
          </p>
          <button
            className="s-primary mt-5 w-full !bg-gold-400 !text-brand-950"
            disabled={busy || !online}
            onClick={() => {
              if (on && gps.active) gps.stop();
              run(on ? 'clockOut' : 'clockIn');
            }}
          >
            {on ? <FiSquare /> : <FiPlay />}
            {on ? 'End duty' : 'Start duty'}
          </button>
        </div>
        <div className="s-card p-5 sm:p-6">
          <div className="s-row">
            <h2 className="flex items-center gap-2">
              <FiMapPin /> My location
            </h2>
            <span role="status" className={'s-pill ' + (gps.active ? 'green' : '')}>
              {gps.active
                ? gps.received
                  ? 'Sharing'
                  : 'Getting GPS…'
                : person.lease
                  ? 'Check sharing'
                  : 'Off'}
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed">
            {gps.background
              ? 'Optional. Only the admin sees your latest GPS position and accuracy. Sharing continues with the screen off until you tap Stop sharing or end duty. A notification shows while it is on.'
              : 'Optional. Only the admin sees your latest GPS position and accuracy. Hiding or closing the app stops updates. A pin expires after 90 seconds without an update.'}
          </p>
          <p lang="ur" dir="rtl" className="mt-2 text-sm text-brand-800">
            لوکیشن شیئر کرنا اختیاری ہے۔ صرف ایڈمن آپ کی موجودہ جگہ دیکھ سکتا ہے۔
          </p>
          {gps.message && (
            <p role="status" className="mt-2 text-sm font-medium text-amber-800">
              {gps.message}
            </p>
          )}
          {gps.received && (
            <p className="mt-2 text-sm text-brand-700">
              Sent {time(gps.received)} · ±{Math.round(gps.accuracy)} m
            </p>
          )}
          {!gps.active && person.lease && (
            <p className="mt-2 text-sm">A sharing session is still open. You can stop it here.</p>
          )}
          {gps.active || person.lease ? (
            <button
              className="s-light mt-4 w-full !text-red-800 !bg-red-50 !border-red-200"
              onClick={() => gps.stop('', person.lease)}
            >
              <FiSquare />
              Stop sharing
            </button>
          ) : (
            <button className="s-primary mt-4 w-full" disabled={!on || busy || !online} onClick={gps.start}>
              <FiNavigation />
              Share my location
            </button>
          )}
        </div>
      </section>
      <div className="s-row mb-4 mt-8 flex-wrap">
        <h2 className="text-xl">My tasks</h2>
        <div className="s-switch">
          <button aria-pressed={!recent} onClick={() => setRecent(false)}>
            Open ({data.tasks.filter(openTask).length})
          </button>
          <button aria-pressed={recent} onClick={() => setRecent(true)}>
            Closed · 30 days
          </button>
        </div>
      </div>
      {!tasks.length ? (
        <p className="s-empty">
          <FiClipboard />
          {recent ? 'No recently closed tasks.' : 'No open tasks. New assignments appear here.'}
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {tasks.map((t) => (
            <WorkItem key={t.id} task={t}>
              {openTask(t) && (
                <button
                  className="s-light w-full"
                  disabled={!on || busy || !online}
                  onClick={() =>
                    run('progress', {
                      task: t.id,
                      status: t.status === 'Assigned' ? 'In progress' : 'Completed',
                    })
                  }
                >
                  {t.status === 'Assigned' ? (
                    <>
                      <FiPlay />
                      Start task
                    </>
                  ) : (
                    <>
                      <FiCheck />
                      Mark complete
                    </>
                  )}
                </button>
              )}
            </WorkItem>
          ))}
        </ul>
      )}
    </div>
  );
}
