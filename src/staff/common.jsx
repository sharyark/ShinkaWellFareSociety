import { useEffect, useRef } from 'react';
import { FiX, FiMapPin } from 'react-icons/fi';

export function Dialog({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="s-dialog"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="s-row mb-5">
        <h2 className="text-xl">{title}</h2>
        <button className="s-icon" aria-label="Close" onClick={close}>
          <FiX />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function ErrorText({ message }) {
  return message ? (
    <p role="alert" className="my-3 rounded-xl bg-red-50 p-3 text-sm text-red-900">
      {message}
    </p>
  ) : null;
}

export function WorkItem({ task, name, children }) {
  return (
    <li className="s-card space-y-3 p-5">
      <div className="s-row flex-wrap">
        <span
          className={
            's-pill ' + (task.status === 'Completed' ? 'green' : task.status === 'In progress' ? 'amber' : '')
          }
        >
          {task.status}
        </span>
        <span className="text-xs text-slate-500">
          {new Date(task.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
        </span>
      </div>
      <h3>{task.title}</h3>
      <div className="flex items-start gap-2 text-sm">
        <FiMapPin className="mt-1" />
        {task.place}
      </div>
      {name && <p className="text-sm font-semibold">{name}</p>}
      {children}
    </li>
  );
}
