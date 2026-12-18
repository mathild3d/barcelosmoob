import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, useMap } from 'react-leaflet';
import { Search, X, Bus, MapPin, Clock, Radio, Ticket, Info } from 'lucide-react';
import L from 'leaflet';
import './App.css';

const BARCELOS_CENTER = [41.5318, -8.6185];
const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const TRIP_SLOTS = ['next', 'next2', 'next3', 'next4'];

// Tarifário AITC 2026 (Escalões em km)
const AITC_2026_TIERS = [
  { km: '0-2', single: 1.25, half: 0.60, pack10: 11.05, pass: 28.30 },
  { km: '3-4', single: 1.70, half: 0.85, pack10: 15.45, pass: 28.30 },
  { km: '5-6', single: 2.25, half: 1.15, pack10: 20.45, pass: 40.35 },
  { km: '7-8', single: 2.50, half: 1.25, pack10: 22.70, pass: 40.35 },
  { km: '9-10', single: 2.65, half: 1.30, pack10: 23.75, pass: 50.90 },
  { km: '11-12', single: 2.75, half: 1.40, pack10: 24.85, pass: 50.90 },
  { km: '13-14', single: 2.90, half: 1.45, pack10: 25.95, pass: 62.90 },
  { km: '15-16', single: 3.05, half: 1.55, pack10: 27.60, pass: 62.90 },
  { km: '17-18', single: 3.30, half: 1.65, pack10: 29.80, pass: 73.25 },
  { km: '19-20', single: 3.50, half: 1.75, pack10: 31.50, pass: 73.25 },
  { km: '21-22', single: 3.80, half: 1.90, pack10: 34.25, pass: 83.85 },
  { km: '23-24', single: 4.00, half: 2.00, pack10: 35.90, pass: 83.85 },
  { km: '25-28', single: 4.25, half: 2.10, pack10: 38.20, pass: 94.40 },
  { km: '29-32', single: 4.50, half: 2.25, pack10: 40.30, pass: 102.25 },
  { km: '33-36', single: 4.80, half: 2.40, pack10: 43.10, pass: 111.25 },
  { km: '37-40', single: 5.10, half: 2.55, pack10: 45.85, pass: 116.30 },
  { km: '41-44', single: 5.15, half: 2.60, pack10: 46.40, pass: 120.90 },
  { km: '45-48', single: 5.30, half: 2.65, pack10: 47.50, pass: 125.75 },
  { km: '49-50', single: 5.45, half: 2.75, pack10: 49.15, pass: 129.50 },
  { km: '51-52', single: 5.90, half: 2.95, pack10: 53.10, pass: 129.50 },
  { km: '53-56', single: 6.25, half: 3.15, pack10: 56.35, pass: 129.50 },
  { km: '57-60', single: 6.50, half: 3.25, pack10: 58.55, pass: 129.50 },
  { km: '61-65', single: 6.75, half: 3.35, pack10: 60.75, pass: 131.75 },
  { km: '66-70', single: 6.85, half: 3.45, pack10: 61.85, pass: 131.75 },
  { km: '71-75', single: 7.00, half: 3.50, pack10: 62.95, pass: 131.75 },
  { km: '76-80', single: 7.25, half: 3.60, pack10: 65.15, pass: 131.75 },
  { km: '81-85', single: 7.50, half: 3.75, pack10: 67.40, pass: 131.75 },
  { km: '86-90', single: 7.60, half: 3.80, pack10: 68.50, pass: 131.75 },
  { km: '91-95', single: 7.75, half: 3.85, pack10: 69.60, pass: 131.75 },
  { km: '96-100', single: 7.85, half: 3.95, pack10: 70.70, pass: 131.75 },
  { km: '101-110', single: 8.00, half: 4.00, pack10: 71.80, pass: 131.75 },
  { km: '111-120', single: 8.55, half: 4.30, pack10: 77.05, pass: 131.75 },
  { km: '121-130', single: 8.80, half: 4.40, pack10: 79.25, pass: 131.75 },
];

const PASS_OPTIONS = [
  {
    id: 'urbano',
    name: 'Passe Urbano TUBA',
    scope: 'Linhas Urbanas (U)',
    priceType: 'fixed',
    fixedPrice: 15.0,
  },
  {
    id: 'municipal',
    name: 'Passe Municipal TUBA',
    scope: 'Todo o concelho (U + M)',
    priceType: 'fixed',
    fixedPrice: 25.0,
  },
  {
    id: 'aitc_normal',
    name: 'Passe Mensal AITC (Escalão km)',
    scope: 'Intermunicipal / Regional',
    priceType: 'tier',
    multiplier: 1,
  },
  {
    id: 'aitc_50',
    name: 'Passe Social Barcelos (-50%)',
    scope: 'Intermunicipal / Inter-regional (residência fiscal)',
    priceType: 'tier',
    multiplier: 0.5,
  },
  {
    id: 'gratuito_jovem_incapacidade',
    name: 'Passe Gratuito (0,00 €)',
    scope: 'Sub-18 / Sub-23 Estudante ou Incapacidade ≥ 60%',
    priceType: 'fixed',
    fixedPrice: 0.0,
  },
];

const TUTORIAL_STEPS = [
  {
    id: 'search-filter',
    title: 'Pesquisa e filtros de linha',
    text: 'Pesquisa pela paragem ou linha na barra, ou toca nos círculos coloridos para filtrar uma rota no mapa.',
    cardPos:
      'bottom-6 left-1/2 -translate-x-1/2 md:top-44 md:left-6 md:right-auto md:bottom-auto md:translate-x-0',
  },
  {
    id: 'fare-sim',
    title: 'Simulador de Tarifas',
    text: 'Aqui podes simular viagens diretas ou com transbordo, escolher escalões em km e comparar bilhetes avulso com passes mensais.',
    cardPos:
      'bottom-6 left-1/2 -translate-x-1/2 md:top-28 md:left-[414px] md:right-auto md:bottom-auto md:translate-x-0',
  },
  {
    id: 'stop-schedule',
    title: 'Paragens: Programado vs. GPS ativo',
    text: 'Ao abrir uma paragem vês os horários. "Programado" mostra o horário estático; "GPS ativo" indica sinal real do autocarro.',
    cardPos:
      'top-36 left-1/2 -translate-x-1/2 md:top-32 md:left-[404px] md:right-auto md:bottom-auto md:translate-x-0',
  },
  {
    id: 'location-btn',
    title: 'A tua localização',
    text: 'Carrega neste botão para centrar o mapa na tua posição atual.',
    cardPos:
      'bottom-6 left-4 md:bottom-6 md:right-20 md:left-auto',
  },
  {
    id: 'notice-btn',
    title: 'Avisos de paragens',
    text: 'Vê sempre este botão para avisos de paragens desativadas por obras ou desvios em papel.',
    cardPos:
      'bottom-20 left-4 md:bottom-20 md:right-20 md:left-auto',
  },
  {
    id: 'repeat-tutorial',
    title: 'Repetir tutorial',
    text: 'Podes voltar a abrir este guia em qualquer altura tocando neste ícone.',
    cardPos:
      'bottom-36 left-4 md:bottom-36 md:right-20 md:left-auto',
  },
];

function formatEur(val) {
  return `${val.toFixed(2).replace('.', ',')} €`;
}

function getActiveServiceIds(calendarData) {
  if (!calendarData) return new Set();
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const todayStr = `${yyyy}${mm}${dd}`;
  const dayKey = DAY_KEYS[now.getDay()];

  const active = new Set();
  (calendarData.calendar || []).forEach((row) => {
    if (row[dayKey] === '1' && todayStr >= row.start_date && todayStr <= row.end_date) {
      active.add(row.service_id);
    }
  });
  (calendarData.calendarDates || []).forEach((ex) => {
    if (ex.date === todayStr) {
      if (ex.exception_type === '1') active.add(ex.service_id);
      if (ex.exception_type === '2') active.delete(ex.service_id);
    }
  });
  return active;
}

function timeToMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

function normalizeStopKey(val) {
  return String(val ?? '').trim().toLowerCase();
}

function MapController({ selectedRoute, selectedStop, userLocation }) {
  const map = useMap();

  useEffect(() => {
    const allCoords = selectedRoute?.shapes?.length
      ? selectedRoute.shapes.flat()
      : selectedRoute?.shape || [];
    if (allCoords.length > 1) {
      const bounds = L.latLngBounds(allCoords);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    }
  }, [selectedRoute, map]);

  useEffect(() => {
    if (selectedStop) {
      map.flyTo([selectedStop.lat, selectedStop.lng], Math.max(map.getZoom(), 15), {
        duration: 0.6,
      });
    }
  }, [selectedStop, map]);

  useEffect(() => {
    if (userLocation) {
      map.flyTo(userLocation, 16, { duration: 0.8 });
    }
  }, [userLocation, map]);

  return null;
}

const StopsLayer = React.memo(function StopsLayer({
  stops,
  selectedRoute,
  selectedRouteStopSet,
  selectedStopId,
  onSelectStop,
}) {
  return stops.map((stop) => {
    const isStopOnSelectedRoute =
      !selectedRouteStopSet || selectedRouteStopSet.has(normalizeStopKey(stop.id));
    if (selectedRouteStopSet && !isStopOnSelectedRoute) return null;

    const isSelected = selectedStopId === stop.id;
    const isOutside = Boolean(stop.isExternal ?? stop.isRegional);
    const markerColor = selectedRoute
      ? selectedRoute.color
      : isOutside
      ? stop.color || '#f59e0b'
      : '#2563eb';

    return (
      <CircleMarker
        key={stop.id}
        center={[stop.lat, stop.lng]}
        radius={isSelected ? 12 : selectedRoute ? 9 : 8}
        pathOptions={{
          color: isSelected ? '#0f172a' : '#ffffff',
          weight: isSelected ? 3 : 2,
          fillColor: markerColor,
          fillOpacity: 0.95,
        }}
        eventHandlers={{
          click: () => onSelectStop(stop),
        }}
      />
    );
  });
});

function CustomIcon({ src, alt, darkMode, className = 'h-6 w-6' }) {
  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      className={`${className} ${
        darkMode ? 'mix-blend-screen' : 'mix-blend-multiply'
      } select-none object-contain`}
    />
  );
}

export default function App() {
  const [stops, setStops] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [schedules, setSchedules] = useState({});
  const [calendarData, setCalendarData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [selectedStop, setSelectedStop] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [showFareHelper, setShowFareHelper] = useState(false);

  const barRef = useRef(null);
  const fareModalRef = useRef(null);
  const stopDrawerRef = useRef(null);
  const locationBtnRef = useRef(null);
  const noticeBtnRef = useRef(null);
  const tutorialBtnRef = useRef(null);

  const [spotlightBox, setSpotlightBox] = useState(null);

  // Always show the welcome/info card when opening the app
  const [showIntro, setShowIntro] = useState(true);
  const [showNotice, setShowNotice] = useState(false);

  const dismissIntro = () => {
    try {
      localStorage.setItem('minhomoob-intro-seen', 'true');
    } catch {
      // Ignore storage restrictions
    }
    setShowIntro(false);
  };

  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('tuba-dark-mode');
      if (saved !== null) return saved === 'true';
    } catch {
      // Ignore storage restrictions
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    try {
      localStorage.setItem('tuba-dark-mode', String(darkMode));
    } catch {
      // Ignore storage restrictions
    }
  }, [darkMode]);

  // Fare Simulator Controls
  const [tripMode, setTripMode] = useState('direct');
  const [lineCategory, setLineCategory] = useState('u');
  const [selectedTierKm, setSelectedTierKm] = useState('0-2');
  const [secondLegTierKm, setSecondLegTierKm] = useState('0-2');
  const [hasPass, setHasPass] = useState(false);
  const [selectedPassId, setSelectedPassId] = useState('urbano');
  const [isHalfTicket, setIsHalfTicket] = useState(false);
  const [tripsPerMonth, setTripsPerMonth] = useState(22);

  const [liveArrivals, setLiveArrivals] = useState([]);
  const [liveStatus, setLiveStatus] = useState('idle');
  const [viewMode, setViewMode] = useState('live');

  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  const [tutorialStep, setTutorialStep] = useState(null);

  const applyTutorialStepState = useCallback(
    (stepIdx) => {
      const step = TUTORIAL_STEPS[stepIdx];
      if (!step) return;

      if (step.id === 'search-filter') {
        setShowFareHelper(false);
        setSelectedStop(null);
        setShowNotice(false);
      } else if (step.id === 'fare-sim') {
        setSelectedStop(null);
        setShowNotice(false);
        setShowFareHelper(true);
      } else if (step.id === 'stop-schedule') {
        setShowFareHelper(false);
        setShowNotice(false);
        if (!selectedStop && stops.length > 0) {
          const preferred =
            stops.find((s) => String(s.code) === '14014') || stops[0];
          setSelectedStop(preferred);
        }
        setViewMode('schedule');
      } else if (step.id === 'location-btn') {
        setShowFareHelper(false);
        setShowNotice(false);
      } else if (step.id === 'notice-btn') {
        setShowFareHelper(false);
        setShowNotice(true);
      } else if (step.id === 'repeat-tutorial') {
        setShowNotice(false);
        setShowFareHelper(false);
      }
    },
    [selectedStop, stops]
  );

  const goToTutorialStep = useCallback(
    (stepIdx) => {
      if (stepIdx < 0) return;
      if (stepIdx >= TUTORIAL_STEPS.length) {
        setTutorialStep(null);
        return;
      }
      applyTutorialStepState(stepIdx);
      setTutorialStep(stepIdx);
    },
    [applyTutorialStepState]
  );

  const startTutorial = () => {
    dismissIntro();
    goToTutorialStep(0);
  };

  const updateSpotlight = useCallback(() => {
    if (tutorialStep === null) {
      setSpotlightBox(null);
      return;
    }

    const step = TUTORIAL_STEPS[tutorialStep];
    const refMap = {
      'search-filter': barRef,
      'fare-sim': fareModalRef,
      'stop-schedule': stopDrawerRef,
      'location-btn': locationBtnRef,
      'notice-btn': noticeBtnRef,
      'repeat-tutorial': tutorialBtnRef,
    };

    const el = refMap[step.id]?.current;
    if (!el) {
      setSpotlightBox(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    const pad = 6;
    setSpotlightBox({
      top: Math.max(0, rect.top - pad),
      left: Math.max(0, rect.left - pad),
      width: rect.width + pad * 2,
      height: rect.height + pad * 2,
      right: Math.min(window.innerWidth, rect.right + pad),
      bottom: Math.min(window.innerHeight, rect.bottom + pad),
    });
  }, [tutorialStep]);

  useEffect(() => {
    if (tutorialStep === null) {
      setSpotlightBox(null);
      return;
    }
    const raf = requestAnimationFrame(updateSpotlight);
    const timer = setTimeout(updateSpotlight, 250);
    window.addEventListener('resize', updateSpotlight);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener('resize', updateSpotlight);
    };
  }, [tutorialStep, selectedStop, showFareHelper, showNotice, updateSpotlight]);

  useEffect(() => {
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  useEffect(() => {
    Promise.all([
      fetch('/data/stops.json').then((r) => r.json()),
      fetch('/data/routes.json').then((r) => r.json()),
      fetch('/data/schedules.json').then((r) => r.json()),
      fetch('/data/calendar.json').then((r) => r.json()),
    ])
      .then(([stopsRes, routesRes, schedulesRes, calendarRes]) => {
        setStops(stopsRes);
        const sortedRoutes = [...routesRes].sort((a, b) =>
          (a.shortName || a.id).localeCompare(b.shortName || b.id, undefined, { numeric: true })
        );
        setRoutes(sortedRoutes);
        setSchedules(schedulesRes);
        setCalendarData(calendarRes);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load GTFS JSON:', err);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const routeMap = useMemo(() => {
    const map = {};
    routes.forEach((r) => {
      map[r.id] = r;
      if (r.shortName) {
        map[r.shortName.toLowerCase()] = r;
      }
    });
    return map;
  }, [routes]);

  const activeServices = useMemo(() => getActiveServiceIds(calendarData), [calendarData]);

  const selectedRoute = selectedRouteId ? routeMap[selectedRouteId] : null;
  const selectedRouteStopSet = useMemo(
    () => (selectedRoute ? new Set(selectedRoute.stops.map(normalizeStopKey)) : null),
    [selectedRoute]
  );

  useEffect(() => {
    if (!selectedRoute?.shortName) return;
    const upper = selectedRoute.shortName.toUpperCase();
    if (upper.startsWith('U')) {
      setLineCategory('u');
      if (selectedPassId === 'aitc_normal' || selectedPassId === 'aitc_50') {
        setSelectedPassId('urbano');
      }
    } else {
      setLineCategory('m_aitc');
      if (selectedPassId === 'urbano') {
        setSelectedPassId('municipal');
      }
    }
  }, [selectedRoute, selectedPassId]);

  useEffect(() => {
    if (!selectedStop) {
      setLiveArrivals([]);
      setLiveStatus('idle');
      return;
    }

    let cancelled = false;
    setLiveStatus('loading');

    const fetchLiveStop = async () => {
      const candidates = Array.from(
        new Set([selectedStop.qmobId, selectedStop.qmobCodeId, selectedStop.code].filter(Boolean))
      );

      const mergedByKey = new Map();

      await Promise.all(
        candidates.map(async (idToTry) => {
          try {
            const res = await fetch(
              `https://services.qmob.pt/v3/busdata/stop?stop_id=${encodeURIComponent(idToTry)}`
            );
            if (!res.ok) return;
            const data = await res.json();
            if (cancelled) return;

            (data.services || []).forEach((svc) => {
              TRIP_SLOTS.forEach((slot) => {
                const trip = svc[slot];
                if (trip && typeof trip.arrival_ms === 'number') {
                  const effectiveMs =
                    typeof trip.arrival_delay_ms === 'number' &&
                    trip.arrival_delay_ms > trip.arrival_ms
                      ? trip.arrival_delay_ms
                      : trip.arrival_ms;

                  if (effectiveMs < -20000) return;

                  const rawMins = Math.round(effectiveMs / 60000);
                  const delayDiffMs = Math.max(0, effectiveMs - trip.arrival_ms);
                  const delayMins = Math.round(delayDiffMs / 60000);
                  const line = trip.line || svc.no;
                  const destination = trip.destination || trip.original_route_long_name || '';
                  const dedupeKey = trip.trip_id
                    ? `${trip.trip_id}-${line}`
                    : `${line}-${destination}-${Math.round(effectiveMs / 15000)}`;

                  const isLiveGps =
                    typeof trip.arrival_delay_ms === 'number' &&
                    trip.arrival_delay_ms !== trip.arrival_ms;

                  const existing = mergedByKey.get(dedupeKey);
                  if (!existing || (isLiveGps && !existing.isLiveGps)) {
                    mergedByKey.set(dedupeKey, {
                      serviceNo: svc.no,
                      agency: svc.agency,
                      line,
                      destination,
                      platform: trip.platform,
                      minutes: Math.max(0, rawMins),
                      rawArrivalMs: effectiveMs,
                      load: trip.load,
                      isLiveGps,
                      delayMins,
                      tripId: trip.trip_id || `${svc.no}-${slot}`,
                    });
                  }
                }
              });
            });
          } catch {
            // Ignore single candidate failure
          }
        })
      );

      if (cancelled) return;

      const items = Array.from(mergedByKey.values()).sort(
        (a, b) => a.rawArrivalMs - b.rawArrivalMs
      );

      if (items.length > 0) {
        setLiveArrivals(items);
        setLiveStatus('live');
      } else {
        setLiveArrivals([]);
        setLiveStatus('fallback');
      }
    };

    fetchLiveStop();
    const interval = setInterval(fetchLiveStop, 10000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [selectedStop]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { matchingRoutes: [], matchingStops: [] };

    const matchingRoutes = routes.filter(
      (r) =>
        r.shortName?.toLowerCase().includes(q) ||
        r.longName?.toLowerCase().includes(q)
    );
    const matchingStops = stops
      .filter(
        (s) =>
          s.name?.toLowerCase().includes(q) ||
          s.code?.toLowerCase().includes(q)
      )
      .slice(0, 6);

    return { matchingRoutes, matchingStops };
  }, [searchQuery, routes, stops]);

  const filteredLiveArrivals = useMemo(() => {
    if (!selectedRoute) return liveArrivals;
    return liveArrivals.filter(
      (item) => item.line.toLowerCase() === selectedRoute.shortName.toLowerCase()
    );
  }, [liveArrivals, selectedRoute]);

  const stopDepartures = useMemo(() => {
    if (!selectedStop) return { upcoming: [], allToday: [] };
    const rawList =
      schedules[selectedStop.id] ||
      schedules[selectedStop.code] ||
      [];

    let todayList = rawList.filter((item) => activeServices.has(item.s));
    if (todayList.length === 0) todayList = rawList;

    if (selectedRouteId) {
      todayList = todayList.filter((item) => item.r === selectedRouteId);
    }

    const enriched = todayList.map((item) => {
      const mins = timeToMinutes(item.t);
      return {
        ...item,
        route: routeMap[item.r],
        diff: mins - nowMinutes,
      };
    });

    const upcoming = enriched.filter((item) => item.diff >= -1).slice(0, 15);
    return { upcoming, allToday: enriched };
  }, [selectedStop, schedules, activeServices, selectedRouteId, routeMap, nowMinutes]);

  const stopRoutes = useMemo(() => {
    if (!selectedStop) return [];
    const targetKeys = new Set(
      [selectedStop.id, selectedStop.code, selectedStop.qmobId, selectedStop.qmobCodeId]
        .filter(Boolean)
        .map(normalizeStopKey)
    );

    const foundByShortName = new Map();

    routes.forEach((r) => {
      const matchesStop = (r.stops || []).some((sid) => targetKeys.has(normalizeStopKey(sid)));
      if (matchesStop) {
        foundByShortName.set((r.shortName || r.id).toLowerCase(), r);
      }
    });

    const rawSched = schedules[selectedStop.id] || schedules[selectedStop.code] || [];
    rawSched.forEach((item) => {
      const r = routeMap[item.r];
      if (r) {
        const key = (r.shortName || r.id).toLowerCase();
        if (!foundByShortName.has(key)) foundByShortName.set(key, r);
      }
    });

    liveArrivals.forEach((item) => {
      const key = (item.line || '').toLowerCase();
      if (!key || foundByShortName.has(key)) return;
      const known = routeMap[key];
      if (known) {
        foundByShortName.set(key, known);
      } else {
        foundByShortName.set(key, {
          id: `live-${item.line}`,
          shortName: item.line,
          longName: item.destination || item.line,
          color: item.agency === 'CAV' ? '#d97706' : '#2563eb',
          textColor: '#ffffff',
          stops: [],
          isExternalLive: true,
        });
      }
    });

    return Array.from(foundByShortName.values()).sort((a, b) =>
      (a.shortName || a.id).localeCompare(b.shortName || b.id, undefined, { numeric: true })
    );
  }, [selectedStop, routes, schedules, routeMap, liveArrivals]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setUserLocation([pos.coords.latitude, pos.coords.longitude]),
      (err) => console.warn('GPS permission denied or unavailable', err),
      { enableHighAccuracy: true }
    );
  };

  const fareCalc = useMemo(() => {
    const primaryTier =
      AITC_2026_TIERS.find((t) => t.km === selectedTierKm) || AITC_2026_TIERS[0];
    const secondaryTier =
      AITC_2026_TIERS.find((t) => t.km === secondLegTierKm) || AITC_2026_TIERS[0];

    const activePass =
      PASS_OPTIONS.find((p) => p.id === selectedPassId) || PASS_OPTIONS[0];

    const passMonthlyCost =
      activePass.priceType === 'fixed'
        ? activePass.fixedPrice
        : Number((primaryTier.pass * activePass.multiplier).toFixed(2));

    let leg1Single = 0;
    if (lineCategory === 'u') {
      leg1Single = 1.0;
    } else {
      leg1Single = isHalfTicket ? primaryTier.half : primaryTier.single;
    }

    let leg2Single = 0;
    if (tripMode === 'transfer') {
      if (lineCategory === 'u') {
        leg2Single = 1.0;
      } else {
        leg2Single = isHalfTicket ? secondaryTier.half : secondaryTier.single;
      }
    }

    const journeySingleCost = leg1Single + leg2Single;
    const monthlySingleCost = journeySingleCost * tripsPerMonth;

    return {
      primaryTier,
      secondaryTier,
      activePass,
      passMonthlyCost,
      journeySingleCost,
      monthlySingleCost,
    };
  }, [
    lineCategory,
    selectedTierKm,
    secondLegTierKm,
    tripMode,
    selectedPassId,
    isHalfTicket,
    tripsPerMonth,
  ]);

  if (loading) {
    return (
      <div
        className={`flex h-screen w-screen items-center justify-center transition-colors ${
          darkMode ? 'theme-dark bg-slate-950 text-slate-200' : 'bg-slate-50 text-slate-700'
        }`}
      >
        <div className="liquid-glass flex flex-col items-center gap-3 rounded-3xl px-8 py-6">
          <Bus className="h-8 w-8 animate-bounce text-blue-500" />
          <p className="text-sm font-semibold">A carregar rede TUBA Barcelos...</p>
        </div>
      </div>
    );
  }

  const activeTutorialStepObj =
    tutorialStep !== null ? TUTORIAL_STEPS[tutorialStep] : null;

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden font-sans transition-colors duration-300 ${
        darkMode ? 'theme-dark bg-slate-950' : 'bg-slate-100'
      }`}
    >
      {/* Top Floating Bar */}
      <div
        ref={barRef}
        className={`pointer-events-none fixed top-0 right-0 left-0 flex flex-col gap-2.5 p-3 sm:p-4 ${
          activeTutorialStepObj?.id === 'search-filter' ? 'z-[2050]' : 'z-[1000]'
        }`}
      >
        <div className="pointer-events-auto mx-auto flex w-full max-w-md items-center gap-2 md:mx-0 md:max-w-[400px]">
          {/* Liquid Glass Search Input */}
          <div className="liquid-glass flex flex-1 items-center gap-2 rounded-full px-4 py-2.5">
            <Search className="h-4 w-4 shrink-0 opacity-60" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Procurar paragem ou linha..."
              className="w-full bg-transparent text-sm placeholder-current/50 outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="rounded-full p-1 opacity-70 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Glossy Fares Button */}
          <button
            type="button"
            onClick={() => setShowFareHelper((v) => !v)}
            title="Tarifas e Passes TUBA / AITC"
            className={`skeuo-pill flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold ${
              showFareHelper ? 'candy-blue' : 'liquid-glass'
            }`}
          >
            <Ticket className="h-4 w-4" />
            <span className="hidden sm:inline">Tarifas</span>
          </button>

          {/* Night / Day Mode Toggle */}
          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            title={darkMode ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
            aria-label={darkMode ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
            className="liquid-glass-strong flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-md transition hover:scale-105"
          >
            <CustomIcon
              src={
                darkMode
                  ? `${import.meta.env.BASE_URL}icons/sun.png`
                  : `${import.meta.env.BASE_URL}icons/moon.png`
              }
              alt={darkMode ? 'Sol' : 'Lua'}
              darkMode={darkMode}
              className="h-6 w-6"
            />
          </button>
        </div>

        {/* Search Results Dropdown */}
        {searchQuery.trim() !== '' && (
          <div className="pointer-events-auto mx-auto w-full max-w-md md:mx-0 md:max-w-[400px]">
            <div className="liquid-glass-strong mt-0.5 max-h-64 overflow-y-auto rounded-3xl p-2">
              {searchResults.matchingRoutes.length === 0 &&
              searchResults.matchingStops.length === 0 ? (
                <p className="p-3 text-center text-xs opacity-60">
                  Sem resultados para "{searchQuery}"
                </p>
              ) : (
                <>
                  {searchResults.matchingRoutes.map((r) => (
                    <button
                      type="button"
                      key={r.id}
                      onClick={() => {
                        setSelectedRouteId(r.id);
                        setSearchQuery('');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left transition hover:bg-white/20"
                    >
                      <span
                        className={`skeuo-pill rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          r.isRegional7 ? 'candy-orange' : 'candy-blue'
                        }`}
                      >
                        {r.shortName}
                      </span>
                      <span className="truncate text-xs font-medium opacity-90">
                        {r.longName}
                      </span>
                    </button>
                  ))}
                  {searchResults.matchingStops.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => {
                        setSelectedStop(s);
                        setSearchQuery('');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left transition hover:bg-white/20"
                    >
                      <MapPin className="h-4 w-4 shrink-0 opacity-60" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold">{s.name}</p>
                        <p className="text-[10px] opacity-60">Código: {s.code}</p>
                      </div>
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        )}

        {/* Horizontal Glossy Route Pills */}
        <div className="glass-scroll pointer-events-auto mx-auto flex w-full max-w-2xl items-center gap-2 overflow-x-auto py-1 pb-2 md:mx-0 md:max-w-[520px]">
          {selectedRouteId && (
            <button
              type="button"
              onClick={() => setSelectedRouteId(null)}
              className="skeuo-pill flex shrink-0 items-center gap-1 rounded-full bg-slate-800 px-3.5 py-1.5 text-xs font-bold text-white"
            >
              <X className="h-3.5 w-3.5" /> Todas
            </button>
          )}
          {routes.map((route) => {
            const isSelected = route.id === selectedRouteId;
            const isOrange = route.isRegional7;
            const candyClass = isOrange ? 'candy-orange' : 'candy-blue';

            return (
              <button
                type="button"
                key={route.id}
                onClick={() => setSelectedRouteId(isSelected ? null : route.id)}
                style={{
                  borderColor: isSelected
                    ? 'rgba(255,255,255,0.65)'
                    : isOrange
                    ? '#f59e0b'
                    : '#2563eb',
                }}
                className={`skeuo-pill flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-extrabold ${
                  isSelected
                    ? candyClass
                    : darkMode
                    ? 'liquid-glass text-white'
                    : 'liquid-glass text-slate-800'
                }`}
              >
                <span
                  className={
                    !isSelected
                      ? isOrange
                        ? 'text-amber-500'
                        : darkMode
                        ? 'text-sky-400'
                        : 'text-blue-600'
                      : ''
                  }
                >
                  {route.shortName}
                </span>
                {isSelected && (
                  <span className="max-w-[140px] truncate font-medium opacity-95">
                    {route.longName}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {selectedRoute && (
          <div className="pointer-events-auto mx-auto flex w-full max-w-md justify-center md:mx-0 md:justify-start">
            <button
              type="button"
              onClick={() => setSelectedRouteId(null)}
              className="liquid-glass-strong skeuo-pill flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold"
            >
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  selectedRoute.isRegional7 ? 'candy-orange' : 'candy-blue'
                }`}
              >
                {selectedRoute.shortName}
              </span>
              <span className="max-w-[170px] truncate opacity-85">
                {selectedRoute.longName}
              </span>
              <span className="skeuo-well flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold">
                <X className="h-3 w-3" /> Fechar
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Liquid Glass Fare Helper Modal */}
      {showFareHelper && (
        <div
          ref={fareModalRef}
          className={`liquid-glass-strong fixed inset-x-0 top-20 mx-auto max-h-[82vh] w-[94%] max-w-md overflow-y-auto rounded-3xl p-4 md:inset-x-auto md:top-28 md:left-4 md:mx-0 md:w-[390px] ${
            activeTutorialStepObj?.id === 'fare-sim' ? 'z-[2050]' : 'z-[1002]'
          }`}
        >
          <div className="flex items-center justify-between border-b border-current/10 pb-3">
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-blue-500" />
              <h2 className="text-sm font-bold">
                Simulador Tarifário TUBA & AITC 2026
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowFareHelper(false)}
              className="skeuo-well rounded-full p-1.5 opacity-75 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-3 text-xs">
            <div className="skeuo-well grid grid-cols-2 gap-1 rounded-2xl p-1 font-bold">
              <button
                type="button"
                onClick={() => setTripMode('direct')}
                className={`rounded-xl py-1.5 transition ${
                  tripMode === 'direct' ? 'candy-blue skeuo-pill' : 'opacity-65 hover:opacity-100'
                }`}
              >
                Viagem direta
              </button>
              <button
                type="button"
                onClick={() => setTripMode('transfer')}
                className={`rounded-xl py-1.5 transition ${
                  tripMode === 'transfer' ? 'candy-blue skeuo-pill' : 'opacity-65 hover:opacity-100'
                }`}
              >
                Com transbordo
              </button>
            </div>

            <div className="skeuo-well grid grid-cols-2 gap-1 rounded-2xl p-1 font-bold">
              <button
                type="button"
                onClick={() => setLineCategory('u')}
                className={`rounded-xl py-1.5 transition ${
                  lineCategory === 'u' ? 'candy-blue skeuo-pill' : 'opacity-65 hover:opacity-100'
                }`}
              >
                Linhas U (1,00 €)
              </button>
              <button
                type="button"
                onClick={() => setLineCategory('m_aitc')}
                className={`rounded-xl py-1.5 transition ${
                  lineCategory === 'm_aitc' ? 'candy-blue skeuo-pill' : 'opacity-65 hover:opacity-100'
                }`}
              >
                Linhas M / AITC (km)
              </button>
            </div>

            {lineCategory === 'm_aitc' && (
              <div className="skeuo-well space-y-2 rounded-2xl p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold opacity-85">
                    {tripMode === 'transfer' ? 'Escalão 1.º autocarro:' : 'Escalão de distância:'}
                  </span>
                  <select
                    value={selectedTierKm}
                    onChange={(e) => setSelectedTierKm(e.target.value)}
                    className={`rounded-xl border border-white/20 px-2.5 py-1 font-mono text-xs font-bold outline-none ${
                      darkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'
                    }`}
                  >
                    {AITC_2026_TIERS.map((t) => (
                      <option key={t.km} value={t.km}>
                        {t.km} km ({formatEur(t.single)})
                      </option>
                    ))}
                  </select>
                </div>

                {tripMode === 'transfer' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold opacity-85">Escalão 2.º autocarro:</span>
                    <select
                      value={secondLegTierKm}
                      onChange={(e) => setSecondLegTierKm(e.target.value)}
                      className={`rounded-xl border border-white/20 px-2.5 py-1 font-mono text-xs font-bold outline-none ${
                        darkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'
                      }`}
                    >
                      {AITC_2026_TIERS.map((t) => (
                        <option key={t.km} value={t.km}>
                          {t.km} km ({formatEur(t.single)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {!hasPass && (
                  <label className="flex cursor-pointer items-center justify-between pt-1 text-[11px] opacity-80">
                    <span>Aplicar Meio Bilhete (redução)</span>
                    <input
                      type="checkbox"
                      checked={isHalfTicket}
                      onChange={(e) => setIsHalfTicket(e.target.checked)}
                      className="h-4 w-4 accent-blue-500"
                    />
                  </label>
                )}
              </div>
            )}

            <div className="skeuo-well rounded-2xl p-3">
              <div className="flex items-center justify-between">
                <span className="font-bold">Tens passe mensal?</span>
                <div className="skeuo-well flex rounded-xl p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setHasPass(false)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      !hasPass ? 'candy-blue skeuo-pill' : 'opacity-65'
                    }`}
                  >
                    Sem passe
                  </button>
                  <button
                    type="button"
                    onClick={() => setHasPass(true)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      hasPass ? 'candy-blue skeuo-pill' : 'opacity-65'
                    }`}
                  >
                    Tenho passe
                  </button>
                </div>
              </div>

              <div className="mt-2">
                <label className="block text-[11px] font-medium opacity-70">
                  {hasPass ? 'Passe ativo:' : 'Comparar com passe:'}
                </label>
                <select
                  value={selectedPassId}
                  onChange={(e) => setSelectedPassId(e.target.value)}
                  className={`mt-1 w-full rounded-xl border border-white/20 px-2.5 py-1.5 text-xs font-bold outline-none ${
                    darkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'
                  }`}
                >
                  {PASS_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.scope}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between font-semibold">
                <span>
                  {tripMode === 'transfer'
                    ? 'Trajetos (ida/volta) por mês:'
                    : 'Viagens por mês:'}
                </span>
                <span className="candy-blue skeuo-pill rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold">
                  {tripsPerMonth} {tripMode === 'transfer' ? 'trajetos' : 'viagens'}
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={80}
                step={2}
                value={tripsPerMonth}
                onChange={(e) => setTripsPerMonth(Number(e.target.value))}
                className="skeuo-slider mt-2"
              />
            </div>

            <div className="rounded-2xl bg-slate-900 p-3.5 text-white shadow-xl ring-1 ring-white/15">
              {hasPass ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">Custo por viagem com passe:</span>
                    <span className="font-mono text-sm font-extrabold text-emerald-400">
                      0,00 € (incluído)
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-300">
                    <span>Mensalidade ({fareCalc.activePass.name}):</span>
                    <span className="font-mono font-bold text-white">
                      {formatEur(fareCalc.passMonthlyCost)}/mês
                    </span>
                  </div>
                  {fareCalc.monthlySingleCost > fareCalc.passMonthlyCost && (
                    <p className="mt-1.5 text-[11px] font-semibold text-emerald-300">
                      Poupas {formatEur(fareCalc.monthlySingleCost - fareCalc.passMonthlyCost)} face a bilhetes avulso.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">
                      {tripMode === 'transfer'
                        ? 'Custo estimado por trajeto (2 autocarros):'
                        : 'Custo por viagem avulso:'}
                    </span>
                    <span className="font-mono text-sm font-extrabold text-amber-300">
                      {formatEur(fareCalc.journeySingleCost)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-300">
                    <span>Total mensal ({tripsPerMonth}x):</span>
                    <span className="font-mono font-bold text-white">
                      {formatEur(fareCalc.monthlySingleCost)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] font-semibold text-sky-300">
                    {fareCalc.monthlySingleCost > fareCalc.passMonthlyCost
                      ? `Compensa o ${fareCalc.activePass.name} (${formatEur(fareCalc.passMonthlyCost)}): poupas ${formatEur(fareCalc.monthlySingleCost - fareCalc.passMonthlyCost)}/mês.`
                      : `Bilhetes avulso compensam face ao ${fareCalc.activePass.name} (${formatEur(fareCalc.passMonthlyCost)}).`}
                  </p>
                </>
              )}
            </div>

            {tripMode === 'transfer' && (
              <p className="text-[10px] leading-relaxed opacity-65">
                Nota: No modo com transbordo sem passe, o valor soma os dois trajetos como estimativa; verifica condições de integração tarifária em{' '}
                <span className="font-semibold">tuba.barcelos.pt</span> ou{' '}
                <span className="font-semibold">aitc.cimcavado.pt</span>.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Map */}
      <MapContainer
        center={BARCELOS_CENTER}
        zoom={14}
        zoomControl={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapController
          selectedRoute={selectedRoute}
          selectedStop={selectedStop}
          userLocation={userLocation}
        />

        {selectedRoute &&
          (selectedRoute.shapes?.length
            ? selectedRoute.shapes
            : selectedRoute.shape
            ? [selectedRoute.shape]
            : []
          ).map((coords, idx) =>
            coords?.length > 1 ? (
              <React.Fragment key={`sel-${selectedRoute.id}-${idx}`}>
                <Polyline
                  positions={coords}
                  pathOptions={{
                    color: selectedRoute.color,
                    weight: 12,
                    opacity: darkMode ? 0.32 : 0.2,
                  }}
                />
                <Polyline
                  positions={coords}
                  pathOptions={{
                    color: selectedRoute.color,
                    weight: 5,
                    opacity: 0.95,
                  }}
                />
              </React.Fragment>
            ) : null
          )}

        {userLocation && (
          <CircleMarker
            center={userLocation}
            radius={9}
            pathOptions={{
              color: '#ffffff',
              weight: 3,
              fillColor: '#2563eb',
              fillOpacity: 1,
            }}
          />
        )}

        <StopsLayer
          stops={stops}
          selectedRoute={selectedRoute}
          selectedRouteStopSet={selectedRouteStopSet}
          selectedStopId={selectedStop?.id}
          onSelectStop={setSelectedStop}
        />
      </MapContainer>

      {/* Floating Action Stack: Tutorial, Notice, Location */}
      <div
        className={`fixed right-4 flex flex-col items-end gap-2.5 transition-all md:bottom-6 ${
          selectedStop ? 'bottom-[calc(54vh+1rem)]' : 'bottom-6'
        } ${
          ['location-btn', 'notice-btn', 'repeat-tutorial'].includes(
            activeTutorialStepObj?.id
          )
            ? 'z-[2050]'
            : 'z-[1000]'
        }`}
      >
        {showNotice && (
          <div className="liquid-glass-strong w-64 rounded-2xl p-3 text-xs shadow-xl ring-1 ring-rose-500/30">
            <div className="flex items-start justify-between gap-2">
              <p className="font-bold text-rose-500">Aviso de paragens</p>
              <button
                type="button"
                onClick={() => setShowNotice(false)}
                className="skeuo-well rounded-full p-1 opacity-75 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed opacity-85">
              Paragens temporariamente desativadas por obras ou desvios podem não aparecer nesta app, pois costumam ser comunicadas apenas em papel no local. Confirma sempre os avisos na paragem.
            </p>
          </div>
        )}

        {/* Tutorial (Graduation Cap) Button */}
        <button
          ref={tutorialBtnRef}
          type="button"
          onClick={startTutorial}
          title="Repetir tutorial"
          aria-label="Repetir tutorial"
          className={`liquid-glass-strong flex h-11 w-11 items-center justify-center rounded-2xl shadow-lg transition hover:scale-105 ${
            activeTutorialStepObj?.id === 'repeat-tutorial' ? 'ring-2 ring-sky-400' : ''
          }`}
        >
          <CustomIcon
            src={`${import.meta.env.BASE_URL}icons/tutorial-cap.png`}
            alt="Tutorial"
            darkMode={darkMode}
            className="h-7 w-7"
          />
        </button>

        {/* Warning Button */}
        <button
          ref={noticeBtnRef}
          type="button"
          onClick={() => setShowNotice((v) => !v)}
          title="Aviso sobre paragens desativadas"
          aria-label="Aviso sobre paragens desativadas"
          className={`liquid-glass skeuo-pill flex h-11 w-11 items-center justify-center rounded-full ring-1 ring-rose-500/40 transition hover:scale-105 ${
            activeTutorialStepObj?.id === 'notice-btn' ? 'ring-2 ring-sky-400' : ''
          }`}
        >
          <CustomIcon
            src={`${import.meta.env.BASE_URL}icons/warning.png`}
            alt="Avisos"
            darkMode={darkMode}
            className="h-6 w-6"
          />
        </button>

        {/* Locate Me Button */}
        <button
          ref={locationBtnRef}
          type="button"
          onClick={handleLocateMe}
          title="A minha localização"
          aria-label="A minha localização"
          className={`liquid-glass skeuo-pill flex h-12 w-12 items-center justify-center rounded-full transition-all ${
            activeTutorialStepObj?.id === 'location-btn' ? 'ring-2 ring-sky-400' : ''
          }`}
        >
          <CustomIcon
            src={`${import.meta.env.BASE_URL}icons/location-pin.png`}
            alt="Localização"
            darkMode={darkMode}
            className="h-7 w-7"
          />
        </button>
      </div>

      {/* Liquid Glass Stop Bottom Drawer */}
      {selectedStop && (
        <div
          ref={stopDrawerRef}
          className={`liquid-glass-strong fixed right-0 bottom-0 left-0 mx-auto flex max-h-[52vh] w-full max-w-xl flex-col rounded-t-3xl md:top-32 md:right-auto md:bottom-4 md:left-4 md:mx-0 md:max-h-none md:w-[380px] md:rounded-3xl ${
            activeTutorialStepObj?.id === 'stop-schedule' ? 'z-[2050]' : 'z-[1001]'
          }`}
        >
          <div className="flex items-start justify-between border-b border-current/10 p-4">
            <div className="min-w-0 pr-2">
              <div className="flex items-center gap-2">
                <span className="skeuo-well rounded-lg px-2 py-0.5 font-mono text-[11px] font-bold opacity-80">
                  #{selectedStop.code}
                </span>
                <h2 className="truncate text-base font-bold">
                  {selectedStop.name}
                </h2>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {stopRoutes.map((r) => (
                  <button
                    type="button"
                    key={r.id}
                    onClick={() => {
                      if (r.isExternalLive) return;
                      setSelectedRouteId(selectedRouteId === r.id ? null : r.id);
                    }}
                    className={`skeuo-pill rounded-full px-2.5 py-0.5 text-xs font-extrabold transition-opacity ${
                      r.isRegional7 ? 'candy-orange' : 'candy-blue'
                    } ${selectedRouteId && selectedRouteId !== r.id ? 'opacity-40' : ''} ${
                      r.isExternalLive ? 'cursor-default' : ''
                    }`}
                  >
                    {r.shortName}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedStop(null)}
              className="skeuo-well rounded-full p-1.5 opacity-75 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center justify-between border-b border-current/10 px-4 py-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              {liveStatus === 'live' &&
              viewMode === 'live' &&
              filteredLiveArrivals.some((a) => a.isLiveGps) ? (
                <>
                  <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-500" />
                  <span className="text-emerald-500">Tempo real QMob</span>
                </>
              ) : liveStatus === 'live' && viewMode === 'live' ? (
                <>
                  <Clock className="h-3.5 w-3.5 opacity-60" />
                  <span className="opacity-75">QMob · Programado</span>
                </>
              ) : (
                <>
                  <Clock className="h-3.5 w-3.5 opacity-60" />
                  <span className="opacity-75">Horário programado</span>
                </>
              )}
            </div>

            <div className="skeuo-well flex rounded-xl p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setViewMode('live')}
                className={`rounded-lg px-2.5 py-1 transition ${
                  viewMode === 'live' ? 'candy-blue skeuo-pill' : 'opacity-65'
                }`}
              >
                Próximos
              </button>
              <button
                type="button"
                onClick={() => setViewMode('schedule')}
                className={`rounded-lg px-2.5 py-1 transition ${
                  viewMode === 'schedule' ? 'candy-blue skeuo-pill' : 'opacity-65'
                }`}
              >
                Todo o dia
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {viewMode === 'live' && liveStatus === 'live' ? (
              filteredLiveArrivals.length === 0 ? (
                <p className="py-6 text-center text-sm opacity-60">
                  Sem autocarros ativos nos próximos minutos nesta paragem.
                </p>
              ) : (
                <div className="divide-y divide-current/10">
                  {filteredLiveArrivals.slice(0, 15).map((item, idx) => {
                    const isLiveGps = Boolean(item.isLiveGps);
                    const isHeavyDelay =
                      item.load === 'LATE' ||
                      item.load === 'HEAVY_DELAY' ||
                      item.delayMins >= 6;
                    const isSlightDelay =
                      !isHeavyDelay &&
                      (item.load === 'DELAYED' ||
                        item.load === 'SLIGHT_DELAY' ||
                        item.delayMins >= 2);

                    const isArriving =
                      item.rawArrivalMs >= -15000 && item.rawArrivalMs <= 45000;

                    const badgeStyle = !isLiveGps
                      ? 'skeuo-well opacity-80'
                      : isHeavyDelay
                      ? 'bg-rose-500/20 text-rose-400 ring-1 ring-rose-400/50'
                      : isSlightDelay
                      ? 'bg-amber-500/20 text-amber-400 ring-1 ring-amber-400/50'
                      : 'candy-emerald skeuo-pill';

                    return (
                      <div
                        key={`${item.tripId}-${idx}`}
                        className="flex items-center justify-between py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5 pr-2">
                          <span
                            className={`skeuo-pill w-12 shrink-0 rounded-full py-1 text-center text-xs font-extrabold ${
                              item.agency === 'CAV' ? 'candy-orange' : 'candy-blue'
                            }`}
                          >
                            {item.line}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">
                              {item.destination}
                            </p>
                            <div className="flex items-center gap-2 text-[11px] opacity-65">
                              {item.platform && (
                                <span className="font-semibold">
                                  Cais {item.platform}
                                </span>
                              )}
                              <span>{isLiveGps ? '• GPS ativo' : '• Programado'}</span>
                            </div>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${badgeStyle}`}
                        >
                          {isArriving ? 'A chegar' : `${item.minutes} min`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              (() => {
                const list =
                  viewMode === 'schedule'
                    ? stopDepartures.allToday
                    : stopDepartures.upcoming;
                if (list.length === 0) {
                  return (
                    <p className="py-6 text-center text-sm opacity-60">
                      Sem partidas previstas para hoje nesta paragem.
                    </p>
                  );
                }
                return (
                  <div className="divide-y divide-current/10">
                    {list.map((dep, idx) => (
                      <div
                        key={`${dep.r}-${dep.t}-${idx}`}
                        className="flex items-center justify-between py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3 pr-2">
                          <span
                            className={`skeuo-pill w-12 shrink-0 rounded-full py-1 text-center text-xs font-extrabold ${
                              dep.route?.isRegional7 ? 'candy-orange' : 'candy-blue'
                            }`}
                          >
                            {dep.route?.shortName || dep.r}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">
                              {dep.h || dep.route?.longName || 'Destino'}
                            </p>
                            <div className="flex items-center gap-2 text-[11px] opacity-65">
                              {dep.p && (
                                <span className="font-semibold">
                                  Cais {dep.p}
                                </span>
                              )}
                              <span>• Programado</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {dep.diff >= 0 && dep.diff <= 60 && (
                            <span className="skeuo-well rounded-full px-2 py-0.5 text-xs font-bold opacity-80">
                              {dep.diff === 0 ? 'Agora' : `${dep.diff} min`}
                            </span>
                          )}
                          <span className="font-mono text-sm font-bold opacity-85">
                            {dep.t}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* Subtle Bottom-Left Credit Watermark (clickable to reopen Intro) */}
      <button
        type="button"
        onClick={() => setShowIntro(true)}
        className={`liquid-glass fixed bottom-3 left-3 z-[999] flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium opacity-75 transition hover:opacity-100 ${
          selectedStop ? 'hidden md:flex' : 'flex'
        }`}
      >
        <Info className="h-3.5 w-3.5 text-blue-500" />
        <span>barcelosmoob · Matilde Silva (@mathild3d)</span>
      </button>

      {/* First-Visit Introductory Card */}
      {showIntro && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <div className="liquid-glass-strong relative w-full max-w-sm rounded-3xl p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="candy-blue skeuo-pill flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl">
                  <Bus className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-extrabold leading-tight">
                    Bem-vindo
                  </h2>
                  <p className="text-[11px] opacity-70">TUBA & Cávado Mobilidade</p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissIntro}
                aria-label="Fechar apresentação"
                className="skeuo-well relative z-10 cursor-pointer rounded-full p-1.5 opacity-80 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed opacity-85">
              O autocarro está a chegar. Descobre pelo mapa interativo do barcelosmoob todas as linhas urbanas e municipais de Barcelos (azul) e das 7 linhas intermunicipais que cruzam a cidade ao resto do Cávado (laranja). Todas as linhas urbanas e municipais constam informação em tempo real ao contrário das intermunicipais apenas programadas. Podes simular também o tarifário com base na AITC 2026. Este pequeno projeto não está associado ao município, TUBA ou Mobilidade do Cávado e do Ave.
            </p>

            <div className="skeuo-well mt-3 space-y-1.5 rounded-2xl p-3 text-[11px]">
              <p className="font-bold opacity-90">Fontes de dados</p>
              <ul className="list-inside list-disc space-y-0.5 opacity-75">
                <li>GTFS / Horários: TUBA Barcelos & Mov Cávado</li>
                <li>Tempo real: QMob</li>
                <li>Mapa: OpenStreetMap contributors</li>
                <li>Tarifário: AITC 2026 (CIM Cávado)</li>
              </ul>
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] opacity-75">
              <span>Criado por <strong>Matilde Silva</strong> (@mathild3d)</span>
              <span>barcelosmoob</span>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={dismissIntro}
                className="skeuo-well flex-1 rounded-2xl px-4 py-2.5 text-sm font-bold opacity-85 transition hover:opacity-100"
              >
                Vou explorar sozinho
              </button>
              <button
                type="button"
                onClick={startTutorial}
                className="candy-blue skeuo-pill flex-1 rounded-2xl px-4 py-2.5 text-sm font-extrabold"
              >
                Ensina-me
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Spotlight Backdrop */}
      {activeTutorialStepObj && (
        <>
          {spotlightBox ? (
            <div className="pointer-events-none fixed inset-0 z-[2010]">
              <div
                className="fixed top-0 right-0 left-0 bg-black/45"
                style={{ height: spotlightBox.top }}
              />
              <div
                className="fixed right-0 bottom-0 left-0 bg-black/45"
                style={{ top: spotlightBox.bottom }}
              />
              <div
                className="fixed left-0 bg-black/45"
                style={{
                  top: spotlightBox.top,
                  height: spotlightBox.height,
                  width: spotlightBox.left,
                }}
              />
              <div
                className="fixed right-0 bg-black/45"
                style={{
                  top: spotlightBox.top,
                  height: spotlightBox.height,
                  left: spotlightBox.right,
                }}
              />
              <div
                className="fixed rounded-3xl ring-2 ring-sky-400 shadow-[0_0_0_2px_rgba(56,189,248,0.25)] transition-all duration-200"
                style={{
                  top: spotlightBox.top,
                  left: spotlightBox.left,
                  width: spotlightBox.width,
                  height: spotlightBox.height,
                }}
              />
            </div>
          ) : (
            <div className="pointer-events-none fixed inset-0 z-[2010] bg-black/45" />
          )}

          {/* Tutorial Prompt Card */}
          <div
            className={`liquid-glass-strong fixed z-[2100] w-[calc(100vw-2rem)] max-w-xs rounded-3xl p-4 shadow-2xl ${activeTutorialStepObj.cardPos}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                  Passo {tutorialStep + 1} de {TUTORIAL_STEPS.length}
                </span>
                <h3 className="text-base font-bold">
                  {activeTutorialStepObj.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTutorialStep(null)}
                className="skeuo-well rounded-full p-1 opacity-75 hover:opacity-100"
                aria-label="Fechar tutorial"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-sm leading-relaxed opacity-85">
              {activeTutorialStepObj.text}
            </p>

            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => goToTutorialStep(tutorialStep - 1)}
                disabled={tutorialStep === 0}
                className="skeuo-well rounded-xl px-3 py-1.5 text-xs font-bold opacity-80 disabled:opacity-30"
              >
                Anterior
              </button>

              <div className="flex gap-1">
                {TUTORIAL_STEPS.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 w-1.5 rounded-full transition ${
                      i === tutorialStep ? 'bg-sky-400' : 'bg-white/25'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => goToTutorialStep(tutorialStep + 1)}
                className="candy-blue skeuo-pill rounded-xl px-3.5 py-1.5 text-xs font-extrabold"
              >
                {tutorialStep === TUTORIAL_STEPS.length - 1 ? 'Concluir' : 'Seguinte'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}