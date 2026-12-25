import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { FiMaximize, FiNavigation, FiMapPin, FiX, FiSearch } from 'react-icons/fi';
import { time } from './api';
import { spread } from './spread';

// Marker width plus its ring, in screen pixels.
const GAP = 46;

// Name labels point away from the group's centre so they never cover a neighbouring marker.
function labelSide({ x, y, cx, cy }) {
  const dx = x - cx;
  const dy = y - cy;
  if (Math.hypot(dx, dy) < 1) return { direction: 'top', offset: [0, -20] };
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? { direction: 'right', offset: [20, 0] } : { direction: 'left', offset: [-20, 0] };
  return dy > 0 ? { direction: 'bottom', offset: [0, 20] } : { direction: 'top', offset: [0, -20] };
}

function fit(map, pins) {
  if (pins.length)
    map.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])), { padding: [50, 64], maxZoom: 16 });
}

function MapView({ pins, selected, select }) {
  const container = useRef();
  const map = useRef();
  const markers = useRef();
  const fitted = useRef(false);
  const [tilesFailed, setTilesFailed] = useState(false);
  useEffect(() => {
    const view = L.map(container.current, { scrollWheelZoom: false }).setView([33.9445, 72.53], 15);
    map.current = view;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    })
      .on('tileerror', () => setTilesFailed(true))
      .on('tileload', () => setTilesFailed(false))
      .addTo(view);
    markers.current = L.layerGroup().addTo(view);
    const resize = new ResizeObserver(() => view.invalidateSize());
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      view.remove();
      fitted.current = false;
    };
  }, []);
  // Members of the group whose pins are fanned out, e.g. 'id1,id2'. Pins sit on their real
  // spots until a stacked group is hovered (or tapped on a phone), then fan out around it.
  const expanded = useRef(null);
  useEffect(() => {
    const view = map.current;
    const layer = markers.current;
    let area = null; // centre and reach of the open group, in layer pixels
    const open = (key) => {
      if (expanded.current === key) return;
      expanded.current = key;
      draw();
    };
    const draw = () => {
      layer.clearLayers();
      area = null;
      const real = pins.map((p) => view.latLngToLayerPoint([p.lat, p.lng]));
      const shown = spread(real, GAP);
      const members = new Map();
      shown.forEach((s, i) => members.set(s.group, [...(members.get(s.group) || []), pins[i].id]));
      const keyOf = (i) => {
        const ids = members.get(shown[i].group);
        return ids.length > 1 ? [...ids].sort().join(',') : null;
      };
      // Zooming can split or merge groups; forget an open group that no longer exists.
      if (!pins.some((_, i) => keyOf(i) === expanded.current)) expanded.current = null;
      pins.forEach((p, i) => {
        const key = keyOf(i);
        const fanned = key !== null && key === expanded.current;
        const at = [p.lat, p.lng];
        const pos = fanned ? view.layerPointToLatLng(L.point(shown[i].x, shown[i].y)) : at;
        const active = selected?.id === p.id;
        if (fanned) {
          const reach = Math.hypot(shown[i].x - shown[i].cx, shown[i].y - shown[i].cy) + GAP * 1.5;
          area = { x: shown[i].cx, y: shown[i].cy, reach: Math.max(area?.reach || 0, reach) };
        }
        if (active)
          L.circle(at, {
            radius: p.accuracy,
            color: '#047857',
            weight: 1,
            interactive: false,
            fillOpacity: 0.15,
          }).addTo(layer);
        if (fanned) {
          L.polyline([at, pos], { color: '#065f46', weight: 2, opacity: 0.7, interactive: false }).addTo(layer);
          L.circleMarker(at, {
            radius: 4,
            color: '#fff',
            weight: 2,
            fillColor: '#065f46',
            fillOpacity: 1,
            interactive: false,
          }).addTo(layer);
        }
        const node = document.createElement('span');
        node.className = 's-marker' + (active ? ' selected' : '');
        node.textContent = p.name.trim().slice(0, 1).toUpperCase();
        const label = document.createElement('span');
        label.textContent = p.name;
        L.marker(pos, {
          title: p.name,
          zIndexOffset: active || fanned ? 1000 : 0,
          icon: L.divIcon({ className: '', html: node, iconSize: [36, 36], iconAnchor: [18, 18] }),
        })
          .on('mouseover', () => key && open(key))
          // On a phone the first tap opens a stacked group; a tap on a fanned pin selects it.
          .on('click', () => (key && !fanned ? open(key) : select(p.id)))
          .bindTooltip(
            label,
            fanned
              ? { permanent: true, className: 's-label', ...labelSide(shown[i]) }
              : { permanent: active, direction: 'top', offset: [0, -20] },
          )
          .addTo(layer);
      });
    };
    // A fanned group closes when the pointer moves well away, leaves the map, or the map is tapped.
    const away = (e) => {
      if (area && Math.hypot(e.layerPoint.x - area.x, e.layerPoint.y - area.y) > area.reach) open(null);
    };
    const close = () => area && open(null);
    if (!fitted.current) fit(view, pins);
    fitted.current = pins.length > 0;
    draw();
    view.on('zoomend', draw);
    view.on('mousemove', away);
    view.on('mouseout click', close);
    return () => {
      view.off('zoomend', draw);
      view.off('mousemove', away);
      view.off('mouseout click', close);
    };
  }, [pins, selected, select]);
  const { lat, lng, id } = selected || {};
  useEffect(() => {
    if (id) map.current.setView([lat, lng], Math.max(16, map.current.getZoom()));
  }, [lat, lng, id]);
  return (
    <div className="relative isolate">
      <div ref={container} aria-label="Staff location map" className="h-[380px] bg-slate-100 lg:h-[490px]" />
      <button
        className="s-light absolute right-3 top-3 z-[500] shadow-md"
        disabled={!pins.length}
        onClick={() => {
          select(null);
          fit(map.current, pins);
        }}
      >
        <FiMaximize />
        Fit team
      </button>
      {tilesFailed && (
        <p className="absolute left-3 top-24 z-[500] rounded-lg bg-white p-3 text-sm shadow">
          Street map unavailable. Check connection.
        </p>
      )}
      {selected && (
        <div className="absolute bottom-8 left-3 z-[500] max-w-[90%] rounded-xl bg-white p-4 shadow-lg">
          <div className="s-row">
            <h3>{selected.name}</h3>
            <button aria-label="Clear selection" onClick={() => select(null)}>
              <FiX />
            </button>
          </div>
          <p className="mt-1 text-sm">
            {selected.team} · ±{Math.round(selected.accuracy)} m
          </p>
          <p className="mt-1 text-xs">
            Updated {time(selected.received)} · {selected.lat.toFixed(5)}, {selected.lng.toFixed(5)}
          </p>
        </div>
      )}
    </div>
  );
}

export default function FieldMap({ pins, people, tasks, online }) {
  const [selection, select] = useState(null);
  const [query, search] = useState('');
  const selected = pins.find((p) => p.id === selection);
  const visible = people
    .filter((p) => (p.name + ' ' + p.team + ' ' + p.login).toLowerCase().includes(query.toLowerCase()))
    .sort(
      (a, b) =>
        Number(pins.includes(b)) - Number(pins.includes(a)) || Number(!!b.started) - Number(!!a.started),
    );
  return (
    <section className="s-card overflow-hidden">
      <div className="s-row flex-wrap border-b px-5 py-4">
        <h2 className="flex items-center gap-2 text-lg">
          <FiMapPin className="text-brand-700" />
          Staff locations
        </h2>
        <p className="text-xs">
          {!online
            ? 'Updates paused'
            : pins.length
              ? 'Select a name or pin for GPS accuracy.'
              : 'No shared locations right now.'}
        </p>
      </div>
      <div className="grid lg:grid-cols-[1fr_340px]">
        <MapView {...{ pins, selected, select }} />
        <div className="flex flex-col border-l lg:h-[490px]">
          <label className="relative m-4">
            <FiSearch className="absolute left-3 top-3.5 text-slate-500" />
            <input
              aria-label="Search team"
              placeholder="Search name or team"
              className="!pl-9"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="space-y-2 overflow-y-auto px-4 pb-4">
            {!visible.length && (
              <p className="s-empty">{people.length ? 'No matches.' : 'Add staff to see your team here.'}</p>
            )}
            {visible.map((p) => {
              const live = pins.includes(p);
              const job = tasks.find((t) => t.employee === p.id && t.status === 'In progress');
              return (
                <button
                  key={p.id}
                  className={'s-person ' + (selected?.id === p.id ? 'chosen' : '')}
                  disabled={!live}
                  onClick={() => {
                    select(p.id);
                    if (innerWidth < 1024) document.querySelector('.leaflet-container')?.scrollIntoView();
                  }}
                >
                  <span className={'s-avatar ' + (live ? 'green' : '')}>{p.name.slice(0, 1)}</span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-slate-900">{p.name}</strong>
                    <span className="mt-1 block text-xs">
                      {p.team}
                      {job ? ' · ' + job.title : ''}
                    </span>
                    <span
                      className={
                        'mt-2 block text-xs font-semibold ' +
                        (live ? 'text-brand-700' : p.started ? 'text-amber-800' : '')
                      }
                    >
                      {!online
                        ? 'Awaiting update'
                        : live
                          ? 'Sharing · ' + time(p.received)
                          : p.started
                            ? 'On duty · No GPS'
                            : 'Off duty'}
                    </span>
                  </span>
                  {live && <FiNavigation className="text-brand-700" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <p className="border-t bg-slate-50 px-5 py-3 text-xs">
        Only recent, voluntarily shared positions appear. Pins expire after 90 seconds. GPS readings are
        approximate.
      </p>
    </section>
  );
}
