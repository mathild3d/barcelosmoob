const fs = require('fs');
const path = require('path');

function parseCSV(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/\r/g, '').trim();
  const lines = raw.split('\n');
  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = [];
    let current = '', inQuotes = false;
    for (let ch of line) {
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === ',' && !inQuotes) {
        values.push(current.trim());
        current = '';
      } else current += ch;
    }
    values.push(current.trim());
    const obj = {};
    headers.forEach((h, i) => (obj[h] = values[i] ?? ''));
    return obj;
  });
}

const gtfsDir = path.join(__dirname, 'gtfs');
const outDir = path.join(__dirname, 'public', 'data');
fs.mkdirSync(outDir, { recursive: true });

const routes = parseCSV(path.join(gtfsDir, 'routes.txt'));
const stops = parseCSV(path.join(gtfsDir, 'stops.txt'));
const trips = parseCSV(path.join(gtfsDir, 'trips.txt'));
const stopTimes = parseCSV(path.join(gtfsDir, 'stop_times.txt'));
const shapes = parseCSV(path.join(gtfsDir, 'shapes.txt'));
const calendar = parseCSV(path.join(gtfsDir, 'calendar.txt'));
const calendarDates = parseCSV(path.join(gtfsDir, 'calendar_dates.txt'));

// The 7 Mov Cávado routes (agency_id === '79')
const REGIONAL_7_SHORT_NAMES = new Set(['111', '112', '115', '212', '213', '214', '215']);

// Keep all TUBA urban/municipal routes (agency_id === '76') + the 7 regional routes
const keptRoutes = routes.filter(
  (r) => r.agency_id === '76' || REGIONAL_7_SHORT_NAMES.has(String(r.route_short_name).trim())
);
const keptRouteIds = new Set(keptRoutes.map((r) => r.route_id));
const regional7RouteIds = new Set(
  keptRoutes
    .filter((r) => REGIONAL_7_SHORT_NAMES.has(String(r.route_short_name).trim()))
    .map((r) => r.route_id)
);

// 1. Group shapes
const shapeMap = {};
shapes.forEach((s) => {
  if (!shapeMap[s.shape_id]) shapeMap[s.shape_id] = [];
  shapeMap[s.shape_id].push({
    seq: Number(s.shape_pt_sequence),
    lat: Number(Number(s.shape_pt_lat).toFixed(5)),
    lng: Number(Number(s.shape_pt_lon).toFixed(5)),
  });
});
Object.keys(shapeMap).forEach((id) => {
  shapeMap[id].sort((a, b) => a.seq - b.seq);
  shapeMap[id] = shapeMap[id]
    .filter((_, idx, arr) => idx === 0 || idx === arr.length - 1 || idx % 2 === 0)
    .map((p) => [p.lat, p.lng]);
});

// 2. Map trips -> kept routes (and collect shapes per direction so outbound + return both render)
const tripToRoute = {};
const routeShapesByDir = {}; // { [routeId]: { '0': [...], '1': [...] } }
const tripService = {};
const tripHeadsign = {};

trips.forEach((t) => {
  if (!keptRouteIds.has(t.route_id)) return;
  tripToRoute[t.trip_id] = t.route_id;
  tripService[t.trip_id] = t.service_id;
  tripHeadsign[t.trip_id] = t.trip_headsign || '';

  if (t.shape_id && shapeMap[t.shape_id]) {
    if (!routeShapesByDir[t.route_id]) routeShapesByDir[t.route_id] = {};
    const dir = t.direction_id || '0';
    // Keep the longest shape for each direction (covers full line rather than short-turn branches)
    if (
      !routeShapesByDir[t.route_id][dir] ||
      shapeMap[t.shape_id].length > routeShapesByDir[t.route_id][dir].length
    ) {
      routeShapesByDir[t.route_id][dir] = shapeMap[t.shape_id];
    }
  }
});

// Map raw stop_id -> canonical station/stop id (collapse platforms like bcl_570_4 into bcl_570)
const rawStopMap = {};
stops.forEach((s) => {
  rawStopMap[s.stop_id] = s;
});

function getCanonicalId(stopId) {
  const s = rawStopMap[stopId];
  return s && s.parent_station ? s.parent_station : stopId;
}

function isBarcelosStop(stopObj, canonId) {
  return (
    String(canonId).toLowerCase().startsWith('bcl_') ||
    String(stopObj?.zone_id || '').toUpperCase().startsWith('BCL_')
  );
}

// 3. Build stop schedules & route-stop associations using canonical IDs
const stopSchedules = {};
const routeStops = {};
const activeCanonicalStops = new Set();
const regional7CanonicalStops = new Set();

stopTimes.forEach((st) => {
  const routeId = tripToRoute[st.trip_id];
  if (!routeId) return;

  const rawStop = rawStopMap[st.stop_id];
  const canonId = getCanonicalId(st.stop_id);
  activeCanonicalStops.add(canonId);

  if (regional7RouteIds.has(routeId)) {
    regional7CanonicalStops.add(canonId);
  }

  if (!routeStops[routeId]) routeStops[routeId] = new Set();
  routeStops[routeId].add(canonId);

  if (!stopSchedules[canonId]) stopSchedules[canonId] = [];
  stopSchedules[canonId].push({
    r: routeId,
    t: st.departure_time.slice(0, 5),
    s: tripService[st.trip_id],
    h: tripHeadsign[st.trip_id],
    p: rawStop?.platform_code || '',
  });
});

// 4. Filter stops:
//    - Inside Barcelos: keep ALL active stops (urban U, municipal M, and the 7 regional routes)
//    - Outside Barcelos: keep ONLY stops served by the 7 regional routes
const seenCanon = new Set();
const cleanStops = [];
const validStopIds = new Set();

stops.forEach((s) => {
  const canonId = getCanonicalId(s.stop_id);
  if (!activeCanonicalStops.has(canonId) || seenCanon.has(canonId)) return;

  const inBarcelos = isBarcelosStop(s, canonId);
  const servedBy7Routes = regional7CanonicalStops.has(canonId);

  if (!inBarcelos && !servedBy7Routes) return;

  seenCanon.add(canonId);
  validStopIds.add(canonId);

  const cleanName = s.parent_station
    ? s.stop_name.replace(/\s*-\s*Cais\s*\d+$/i, '').trim()
    : s.stop_name;

  cleanStops.push({
    id: canonId,
    municipality: inBarcelos ? 'Barcelos' : canonId.split('_')[0].toUpperCase(),
    isExternal: !inBarcelos,
    // QMob uses BAR prefix for Barcelos stops; external Mov Cávado stops use raw IDs/codes
    qmobId: inBarcelos ? `BAR${canonId}` : canonId,
    qmobCodeId: s.stop_code ? (inBarcelos ? `BAR${s.stop_code}` : s.stop_code) : null,
    code: s.parent_station ? canonId.toUpperCase() : s.stop_code || s.stop_id,
    name: cleanName,
    lat: Number(s.stop_lat),
    lng: Number(s.stop_lon),
  });
});

// Trim schedules to only the valid stops and sort chronologically
Object.keys(stopSchedules).forEach((canonId) => {
  if (!validStopIds.has(canonId)) {
    delete stopSchedules[canonId];
  } else {
    stopSchedules[canonId].sort((a, b) => a.t.localeCompare(b.t));
  }
});

const cleanRoutes = keptRoutes.map((r) => {
  const dirs = routeShapesByDir[r.route_id] || {};
  const shapeList = Object.values(dirs);
  const isReg7 = regional7RouteIds.has(r.route_id);
  return {
    id: r.route_id,
    shortName: r.route_short_name,
    longName: r.route_long_name,
    isRegional7: isReg7,
    color: isReg7 ? '#f59e0b' : (r.route_color ? `#${r.route_color}` : '#0066cc'),
    textColor: r.route_text_color ? `#${r.route_text_color}` : '#ffffff',
    stops: Array.from(routeStops[r.route_id] || []).filter((id) => validStopIds.has(id)),
    shape: shapeList[0] || [],
    shapes: shapeList,
  };
});

fs.writeFileSync(path.join(outDir, 'stops.json'), JSON.stringify(cleanStops));
fs.writeFileSync(path.join(outDir, 'routes.json'), JSON.stringify(cleanRoutes));
fs.writeFileSync(path.join(outDir, 'schedules.json'), JSON.stringify(stopSchedules));
fs.writeFileSync(path.join(outDir, 'calendar.json'), JSON.stringify({ calendar, calendarDates }));

const externalCount = cleanStops.filter((s) => s.isExternal).length;
console.log(
  `Done! Exported ${cleanStops.length} stops (${cleanStops.length - externalCount} in Barcelos + ${externalCount} external on the 7 routes) and ${cleanRoutes.length} routes.`
);