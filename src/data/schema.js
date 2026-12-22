// Shapes of the website content the admin can edit. Plain data with no imports, so the
// browser editor and the server validator share one definition.

export const ASSET_KEYS = [
  'ambulance', 'water', 'cleanliness', 'food', 'study', 'burial', 'sweepAlley', 'sweepShutters',
  'streetLight', 'cameraSign', 'groupEvent', 'officeAward', 'awardOne', 'awardTwo', 'officeVisit',
  'dilnawaz', 'shabir', 'saeed', 'saad', 'akhter',
];

export const ICONS = [
  ['ambulance', 'Ambulance'], ['water', 'Water tap'], ['broom', 'Broom'], ['food', 'Food'],
  ['education', 'Graduation cap'], ['prayer', 'Praying hands'], ['shield', 'Shield'], ['meat', 'Meat'],
  ['ring', 'Ring'], ['heart', 'Heart'], ['hands', 'Helping hands'], ['home', 'Home'], ['medical', 'Medical kit'],
  ['tree', 'Tree'], ['book', 'Book'], ['users', 'People'], ['mosque', 'Mosque'], ['drop', 'Water drop'],
  ['light', 'Light bulb'], ['bus', 'Bus'],
];

// Full class strings so Tailwind keeps them in the build.
export const ACCENTS = [
  ['from-rose-500 to-red-600', 'Red'], ['from-sky-500 to-cyan-600', 'Sky blue'],
  ['from-emerald-500 to-green-600', 'Green'], ['from-amber-500 to-orange-600', 'Orange'],
  ['from-indigo-500 to-violet-600', 'Violet'], ['from-slate-500 to-slate-700', 'Grey'],
  ['from-blue-600 to-indigo-700', 'Blue'], ['from-teal-500 to-emerald-700', 'Teal'],
  ['from-pink-500 to-rose-600', 'Pink'],
];

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Paths used by fixed pages, so a service cannot take them over.
export const RESERVED = [
  'about', 'mission', 'history', 'team', 'service', 'financial', 'contact', 'donate', 'joinus', 'staff',
  'home', 'abulance', 'ourprogram', 'api', 'assets', 'sitemap', 'robots', 'favicon',
];

const UUID = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
export const UPLOAD = new RegExp('^upload:(' + UUID + ')$');

const text = (label, max, more = {}) => ({ type: 'text', label, max, ...more });
const area = (label, max, more = {}) => ({ type: 'textarea', label, max, ...more });
const list = (label, of, more = {}) => ({ type: 'list', label, of, ...more });
const object = (label, fields, more = {}) => ({ type: 'object', label, fields, ...more });
const image = (label, more = {}) => ({ type: 'image', label, ...more });
const url = (label, more = {}) => ({ type: 'url', label, max: 500, ...more });

const language = (label, dir, optional) =>
  object(label, {
    title: text('Title', 80, { dir }),
    sections: list(
      'Sections',
      object('Section', {
        heading: text('Heading', 80, { optional: true, dir }),
        paragraphs: list('Paragraphs', area('Paragraph', 2000, { dir }), { min: 1, max: 12 }),
      }),
      { min: 1, max: 8 },
    ),
  }, { optional, dir });

export const SECTIONS = {
  contact: {
    label: 'Contact details',
    hint: 'Shown in the header, footer, Contact and Donate pages. Turn on WhatsApp for the number people should message.',
    schema: object('Contact details', {
      phones: list(
        'Phone numbers',
        object('Phone', {
          label: text('Label', 40),
          number: text('Number', 20, { pattern: '^\\+?[0-9][0-9 -]{6,18}$', message: 'Use digits, spaces or dashes, e.g. 0300-1234567.' }),
          whatsapp: { type: 'bool', label: 'On WhatsApp' },
        }),
        { min: 1, max: 4 },
      ),
      email: text('Email', 120, { pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$', message: 'Enter a valid email address.' }),
      facebook: url('Facebook page'),
      youtube: url('YouTube channel', { optional: true }),
      location: text('Location', 80),
    }),
  },
  ledgers: {
    label: 'Monthly accounts',
    hint: 'Each month links to the published income and expenditure report, for example a Facebook photo.',
    schema: list(
      'Monthly reports',
      object('Report', {
        year: { type: 'number', label: 'Year', min: 2019, max: 2100, integer: true },
        month: { type: 'select', label: 'Month', options: MONTHS },
        url: url('Report link'),
      }),
      { max: 600, newest: true },
    ),
  },
  accounts: {
    label: 'Donation accounts',
    hint: 'Bank, JazzCash or EasyPaisa details listed on the Donate page. Leave empty to hide the list.',
    schema: list(
      'Accounts',
      object('Account', {
        method: text('Method', 40, { placeholder: 'e.g. Bank transfer, JazzCash' }),
        title: text('Account title', 80),
        number: text('Account number or IBAN', 60),
        note: text('Note', 120, { optional: true, placeholder: 'Bank name, branch' }),
      }),
      { max: 12 },
    ),
  },
  impact: {
    label: 'Impact numbers',
    hint: 'Counters shown on the home page.',
    schema: list(
      'Counters',
      object('Counter', {
        value: { type: 'number', label: 'Number', min: 0, max: 100000000, integer: true },
        suffix: text('After the number', 4, { optional: true, placeholder: 'e.g. +' }),
        label: text('Label', 40),
      }),
      { max: 8 },
    ),
  },
  team: {
    label: 'Team',
    hint: 'Leadership shown on the Our Team page. Portraits look best in a 4:5 shape.',
    schema: list(
      'Members',
      object('Member', { name: text('Name', 60), title: text('Role', 80), photo: image('Portrait') }),
      { max: 40 },
    ),
  },
  hero: {
    label: 'Home slideshow',
    hint: 'Large photos rotating at the top of the home page.',
    schema: list('Slides', object('Slide', { image: image('Photo'), caption: text('Caption', 100) }), { min: 1, max: 8 }),
  },
  gallery: {
    label: 'Home gallery',
    hint: 'Photos in the home page gallery. Wide photos take two columns.',
    schema: list(
      'Photos',
      object('Photo', {
        image: image('Photo'),
        alt: text('Description', 120),
        wide: { type: 'bool', label: 'Wide' },
      }),
      { max: 24 },
    ),
  },
  services: {
    label: 'Services',
    hint: 'Each service gets its own page at its web address. Urdu text is optional.',
    schema: list(
      'Services',
      object('Service', {
        slug: text('Web address', 40, {
          pattern: '^[a-z0-9][a-z0-9-]{1,39}$',
          message: 'Use 2–40 lowercase letters, digits or hyphens.',
          not: RESERVED,
          prefix: '/',
        }),
        icon: { type: 'select', label: 'Icon', options: ICONS },
        accent: { type: 'select', label: 'Colour', options: ACCENTS },
        image: image('Main photo', { optional: true }),
        gallery: list('More photos', image('Photo'), { max: 6 }),
        short: area('Short description', 200),
        stats: list(
          'Key figures',
          object('Figure', {
            value: text('Figure', 20),
            label: text('Label', 60),
            labelUr: text('Urdu label', 60, { optional: true, dir: 'rtl' }),
          }),
          { max: 4 },
        ),
        en: language('English text', 'ltr', false),
        ur: language('Urdu text', 'rtl', true),
      }),
      { min: 1, max: 30, unique: 'slug' },
    ),
  },
};

export class ContentError extends Error {}

const fail = (path, message) => {
  throw new ContentError((path.length ? path.join(' › ') + ': ' : '') + message);
};

function empty(value) {
  return value === undefined || value === null || (typeof value === 'string' && !value.trim());
}

// Returns a cleaned copy of value, or throws ContentError naming the field.
export function clean(field, value, path = []) {
  const here = path;
  if (field.type === 'bool') return value === true;
  if (empty(value) || (field.type === 'object' && field.optional && value === false)) {
    if (field.optional) return undefined;
    if (field.type !== 'list') fail(here, 'Required.');
  }
  switch (field.type) {
    case 'text':
    case 'textarea':
    case 'url': {
      if (typeof value !== 'string') fail(here, 'Must be text.');
      const v = value.trim();
      if (v.length > field.max) fail(here, `Use at most ${field.max} characters.`);
      if (field.pattern && !new RegExp(field.pattern).test(v)) fail(here, field.message || 'Invalid format.');
      if (field.not?.includes(v)) fail(here, `“${v}” is used by another page.`);
      if (field.type === 'url') {
        let parsed;
        try {
          parsed = new URL(v);
        } catch {
          fail(here, 'Enter a full link starting with https://');
        }
        if (parsed.protocol !== 'https:') fail(here, 'Links must start with https://');
      }
      return v;
    }
    case 'number': {
      const n = typeof value === 'string' && value.trim() ? Number(value) : value;
      if (typeof n !== 'number' || !Number.isFinite(n)) fail(here, 'Enter a number.');
      if (field.integer && !Number.isInteger(n)) fail(here, 'Use a whole number.');
      if (n < field.min || n > field.max) fail(here, `Use a number from ${field.min} to ${field.max}.`);
      return n;
    }
    case 'select': {
      const values = field.options.map((o) => (Array.isArray(o) ? o[0] : o));
      if (!values.includes(value)) fail(here, 'Choose an option.');
      return value;
    }
    case 'image': {
      if (typeof value !== 'string') fail(here, 'Choose a photo.');
      const asset = /^asset:([A-Za-z0-9]+)$/.exec(value);
      if (!(asset && ASSET_KEYS.includes(asset[1])) && !UPLOAD.test(value)) fail(here, 'Choose a photo.');
      return value;
    }
    case 'list': {
      const items = value ?? [];
      if (!Array.isArray(items)) fail(path, 'Must be a list.');
      const min = field.min || 0;
      if (items.length < min) fail(path, `Add at least ${min}.`);
      if (items.length > field.max) fail(path, `Use at most ${field.max}.`);
      const out = items.map((item, i) => clean(field.of, item, [...path, `${field.of.label} ${i + 1}`]));
      if (field.unique) {
        const seen = new Set();
        out.forEach((item, i) => {
          if (seen.has(item[field.unique]))
            fail([...path, `${field.of.label} ${i + 1}`], `${field.of.fields[field.unique].label} is already used.`);
          seen.add(item[field.unique]);
        });
      }
      return out;
    }
    case 'object': {
      if (typeof value !== 'object' || Array.isArray(value)) fail(path, 'Invalid entry.');
      const out = {};
      for (const [key, sub] of Object.entries(field.fields)) {
        const v = clean(sub, value[key], [...path, sub.label]);
        if (v !== undefined && !(sub.type === 'bool' && !v)) out[key] = v;
      }
      return out;
    }
    default:
      fail(path, 'Unknown field.');
  }
}

// Every uploaded image id referenced by a content value.
export function uploads(value) {
  return [...JSON.stringify(value ?? null).matchAll(new RegExp('upload:(' + UUID + ')', 'g'))].map((m) => m[1]);
}
