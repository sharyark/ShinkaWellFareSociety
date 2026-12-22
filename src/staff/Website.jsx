import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FiArrowDown, FiArrowUp, FiExternalLink, FiImage, FiPlus, FiRotateCcw, FiSave, FiTrash2, FiUpload,
} from 'react-icons/fi';
import * as defaults from '../data/content';
import { ASSET_KEYS, ContentError, MONTHS, SECTIONS, clean } from '../data/schema';
import { imageUrl } from '../data/site';
import useContent from '../hooks/useContent';
import { ErrorText } from './common';

const PREVIEW = {
  contact: '/contact', ledgers: '/financial', accounts: '/donate', impact: '/', team: '/team', hero: '/',
  gallery: '/', services: '/service',
};

function blank(field) {
  if (field.type === 'object')
    return Object.fromEntries(
      Object.entries(field.fields).filter(([, f]) => !f.optional).map(([k, f]) => [k, blank(f)]),
    );
  if (field.type === 'list') return [];
  if (field.type === 'bool') return false;
  if (field.type === 'number' && field.label === 'Year') return new Date().getFullYear();
  if (field.type === 'select' && field.options === MONTHS) return MONTHS[new Date().getMonth()];
  return '';
}

function summary(item, index) {
  if (typeof item !== 'object' || !item) return `Item ${index + 1}`;
  if (item.en?.title) return item.en.title;
  if (item.month) return `${item.month} ${item.year}`;
  const text = Object.values(item).find(
    (v) => typeof v === 'string' && v.trim() && !/^(https?:|asset:|upload:)/.test(v),
  );
  return text || `Item ${index + 1}`;
}

// Shrinks a photo in the browser so uploads stay small on mobile data and in the database.
async function compress(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This photo format is not supported. Use a JPEG or PNG.');
  }
  for (const [size, quality] of [[1600, 0.82], [1200, 0.75], [900, 0.7]]) {
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const encode = (type) => new Promise((done) => canvas.toBlob(done, type, quality));
    let blob = await encode('image/webp');
    if (blob?.type !== 'image/webp') blob = await encode('image/jpeg');
    const data = await new Promise((done, failed) => {
      const reader = new FileReader();
      reader.onload = () => done(String(reader.result).split(',')[1]);
      reader.onerror = failed;
      reader.readAsDataURL(blob);
    });
    if (data.length < 1400000) return data;
  }
  throw new Error('This photo is too large. Try a smaller one.');
}

function ImageField({ field, value, onChange, upload }) {
  const input = useRef();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState('');
  const src = imageUrl(value);
  async function choose(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setProblem('');
    setWorking(true);
    try {
      const ref = await upload(await compress(file));
      if (ref) onChange(ref);
    } catch (error) {
      setProblem(error.message);
    } finally {
      setWorking(false);
    }
  }
  return (
    <div className="grid gap-1.5 text-sm font-medium text-slate-800">
      {field.label}
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-20 w-24 shrink-0 place-items-center overflow-hidden rounded-xl border bg-slate-100 text-slate-400">
          {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <FiImage />}
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <button type="button" className="s-light" disabled={working} onClick={() => input.current.click()}>
            <FiUpload /> {working ? 'Uploading…' : 'Upload photo'}
          </button>
          <select
            aria-label={'Built-in photo for ' + field.label}
            className="!w-auto"
            value={value?.startsWith('asset:') ? value : ''}
            onChange={(e) => e.target.value && onChange(e.target.value)}
          >
            <option value="">Built-in photos…</option>
            {ASSET_KEYS.map((k) => (
              <option key={k} value={'asset:' + k}>
                {k}
              </option>
            ))}
          </select>
          {field.optional && value && (
            <button type="button" className="text-sm text-red-800 underline" onClick={() => onChange(undefined)}>
              Remove
            </button>
          )}
        </div>
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={choose} />
      {problem && <span className="text-sm text-red-800">{problem}</span>}
    </div>
  );
}

function ListField({ field, value = [], onChange, upload, dir }) {
  const { of } = field;
  const [opened, setOpened] = useState(() => new Set());
  const set = (i, v) => onChange(value.map((x, j) => (j === i ? v : x)));
  const move = (i, by) => {
    const next = [...value];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  const add = () => {
    const index = field.newest ? 0 : value.length;
    onChange(field.newest ? [blank(of), ...value] : [...value, blank(of)]);
    setOpened(new Set([index]));
  };
  const remove = (i) => {
    if (of.type !== 'object' || window.confirm(`Remove “${summary(value[i], i)}”?`))
      onChange(value.filter((_, j) => j !== i));
  };
  const controls = (i) => (
    <span className="flex shrink-0 gap-1">
      <button type="button" className="s-icon !min-h-9" aria-label="Move up" disabled={!i} onClick={() => move(i, -1)}>
        <FiArrowUp />
      </button>
      <button
        type="button"
        className="s-icon !min-h-9"
        aria-label="Move down"
        disabled={i === value.length - 1}
        onClick={() => move(i, 1)}
      >
        <FiArrowDown />
      </button>
      <button type="button" className="s-icon !min-h-9 !text-red-800" aria-label="Remove" onClick={() => remove(i)}>
        <FiTrash2 />
      </button>
    </span>
  );
  return (
    <fieldset className="s-list">
      <legend>
        {field.label} <span className="font-normal text-slate-500">({value.length})</span>
      </legend>
      {value.map((item, i) =>
        of.type === 'object' ? (
          <details key={i} className="s-item" open={opened.has(i) || value.length === 1}>
            <summary>
              <span className="min-w-0 flex-1 truncate font-semibold text-slate-800">{summary(item, i)}</span>
              {controls(i)}
            </summary>
            <div className="border-t p-3 sm:p-4">
              <Field field={of} value={item} onChange={(v) => set(i, v)} upload={upload} dir={dir} bare />
            </div>
          </details>
        ) : (
          <div key={i} className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <Field field={{ ...of, label: `${of.label} ${i + 1}` }} value={item} onChange={(v) => set(i, v)} upload={upload} dir={dir} />
            </div>
            <span className="mt-6">{controls(i)}</span>
          </div>
        ),
      )}
      {value.length < field.max && (
        <button type="button" className="s-light w-fit" onClick={add}>
          <FiPlus /> Add {of.label.toLowerCase()}
        </button>
      )}
    </fieldset>
  );
}

// `bare` objects (a whole section or one list item) render without their own frame.
function Field({ field, value, onChange, upload, dir: inherited, bare }) {
  const dir = field.dir || inherited;
  if (field.type === 'object') {
    if (field.optional && value === undefined)
      return (
        <button type="button" className="s-light w-fit" onClick={() => onChange(blank(field))}>
          <FiPlus /> Add {field.label}
        </button>
      );
    const body = Object.entries(field.fields).map(([key, sub]) => (
      <Field
        key={key}
        field={sub}
        value={value?.[key]}
        upload={upload}
        dir={dir}
        onChange={(v) => {
          const next = { ...value };
          if (v === undefined) delete next[key];
          else next[key] = v;
          onChange(next);
        }}
      />
    ));
    if (bare) return <div className="s-form">{body}</div>;
    return (
      <fieldset className="s-list" dir={dir}>
        <legend className="flex w-full items-center justify-between gap-3">
          {field.label}
          {field.optional && (
            <button
              type="button"
              className="text-sm font-normal text-red-800 underline"
              onClick={() => window.confirm(`Remove the ${field.label}?`) && onChange(undefined)}
            >
              Remove
            </button>
          )}
        </legend>
        {body}
      </fieldset>
    );
  }
  if (field.type === 'list') return <ListField field={field} value={value} onChange={onChange} upload={upload} dir={dir} />;
  if (field.type === 'image') return <ImageField field={field} value={value} onChange={onChange} upload={upload} />;
  if (field.type === 'bool')
    return (
      <label className="!flex items-center gap-2 text-sm font-medium text-slate-800">
        <input type="checkbox" className="!w-5" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
        {field.label}
      </label>
    );
  const common = {
    value: value ?? '',
    dir,
    placeholder: field.placeholder,
    onChange: (e) => onChange(e.target.value),
  };
  return (
    <label className="grid gap-1.5 text-sm font-medium text-slate-800">
      <span>
        {field.label}
        {field.optional && <span className="font-normal text-slate-500"> (optional)</span>}
      </span>
      {field.type === 'select' ? (
        <select {...common}>
          {!value && <option value="">Choose…</option>}
          {field.options.map((o) => {
            const [v, label] = Array.isArray(o) ? o : [o, o];
            return (
              <option key={v} value={v}>
                {label}
              </option>
            );
          })}
        </select>
      ) : field.type === 'textarea' ? (
        <textarea {...common} rows={field.max > 300 ? 5 : 3} maxLength={field.max} />
      ) : (
        <span className="flex items-center gap-1">
          {field.prefix && <span className="text-slate-500">{field.prefix}</span>}
          <input
            {...common}
            type={field.type === 'number' ? 'number' : field.type === 'url' ? 'url' : 'text'}
            inputMode={field.type === 'number' ? 'numeric' : undefined}
            maxLength={field.max}
            min={field.min}
            max={field.type === 'number' ? field.max : undefined}
          />
        </span>
      )}
    </label>
  );
}

export default function Website({ run, busy, error, clearError, online }) {
  const { apply } = useContent();
  const [stored, setStored] = useState(null);
  const [key, setKey] = useState('ledgers');
  const [draft, setDraft] = useState();
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const section = SECTIONS[key];
  const entry = stored?.[key];

  const load = useCallback(async () => {
    const result = await run('siteLoad');
    if (result) {
      setStored(result.sections);
      setDirty(false);
    }
  }, [run]);
  useEffect(() => {
    load();
    // Load once when the tab opens; run changes identity on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (stored && !dirty) setDraft(structuredClone(stored[key]?.value ?? defaults[key]));
  }, [stored, key, dirty]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const reset = () => {
    setProblem('');
    setNotice('');
    clearError();
  };
  function pick(next) {
    if (next === key || (dirty && !window.confirm('Discard your unsaved changes?'))) return;
    reset();
    setDirty(false);
    setKey(next);
  }
  function change(value) {
    setDraft(value);
    setDirty(true);
    setNotice('');
  }
  async function upload(data) {
    const result = await run('imageUpload', { data });
    return result?.ref;
  }
  async function save() {
    reset();
    let value;
    try {
      value = clean(section.schema, draft);
    } catch (e) {
      if (e instanceof ContentError) return setProblem(e.message);
      throw e;
    }
    const result = await run('siteSave', { section: key, value, revision: entry?.revision ?? 0 });
    if (!result) return;
    setStored((s) => ({ ...s, [key]: result }));
    apply(key, result.value);
    setDirty(false);
    setNotice('Saved. Visitors see the change within about a minute.');
  }
  async function restore() {
    if (!window.confirm(`Replace “${section.label}” with the original website content? Your edits are lost.`)) return;
    reset();
    const result = await run('siteReset', { section: key, revision: entry?.revision ?? 0 });
    if (!result) return;
    setStored((s) => {
      const next = { ...s };
      delete next[key];
      return next;
    });
    apply(key, undefined);
    setDirty(false);
    setNotice('Restored the original content.');
  }

  return (
    <section className="grid items-start gap-5 lg:grid-cols-[230px_1fr]">
      <nav aria-label="Website sections" className="s-card grid gap-1 p-2">
        {Object.entries(SECTIONS).map(([k, s]) => (
          <button
            key={k}
            aria-current={k === key}
            className="s-section"
            onClick={() => pick(k)}
          >
            {s.label}
            {stored?.[k] && <span className="s-pill green shrink-0 whitespace-nowrap !px-2 !py-0.5">Edited</span>}
          </button>
        ))}
      </nav>
      <div className="s-card min-w-0 p-5 sm:p-6">
        <div className="s-row flex-wrap">
          <div>
            <h2 className="text-xl text-slate-900">{section.label}</h2>
            <p className="mt-1 text-sm">{section.hint}</p>
          </div>
          <a className="s-light" href={PREVIEW[key]} target="_blank" rel="noopener">
            <FiExternalLink /> View page
          </a>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          {!stored
            ? 'Loading…'
            : entry
              ? 'Last saved ' + new Date(entry.updated).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
              : 'Showing the original website content. Save to replace it.'}
        </p>
        {stored && draft !== undefined ? (
          <div className="mt-5">
            <Field field={section.schema} value={draft} onChange={change} upload={upload} bare />
          </div>
        ) : (
          !stored && !busy && (
            <button className="s-light mt-5" onClick={load}>
              Retry loading
            </button>
          )
        )}
        <div className="s-save">
          <ErrorText message={problem || error} />
          {notice && (
            <p role="status" className="text-sm font-medium text-brand-800">
              {notice}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button className="s-primary" disabled={!dirty || busy || !online} onClick={save}>
              <FiSave /> {busy && dirty ? 'Saving…' : 'Save changes'}
            </button>
            {dirty && (
              <button className="s-light" disabled={busy} onClick={() => { reset(); setDirty(false); }}>
                Discard
              </button>
            )}
            {entry && !dirty && (
              <button className="s-light" disabled={busy || !online} onClick={restore}>
                <FiRotateCcw /> Restore original
              </button>
            )}
            {error && /changed since/.test(error) && (
              <button className="s-light" disabled={busy} onClick={load}>
                Reload section
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
