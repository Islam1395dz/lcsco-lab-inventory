import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Boxes,
  ChevronRight,
  FlaskConical,
  Info,
  Map as MapIcon,
  MapPin,
  MousePointerClick,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useInventoryContext } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  ChemicalContainer,
  ContainerStatus,
  Product,
} from '../types/inventory';
import { extractPhysicalLocationFields } from '../utils/formatters';
import {
  FLOOR_PLAN_DOORS,
  FLOOR_PLAN_ROOMS,
  FLOOR_PLAN_WALLS,
  FLOOR_PLAN_ZONES,
  FloorPlanDoor,
  FloorPlanRoom,
  FloorPlanRoomKind,
  FloorPlanZone,
  FloorPlanZoneCode,
} from '../data/floorPlanData';
import {
  Badge,
  Button,
  ContainerStatusBadge,
  EmptyState,
  PageHeader,
} from './DesignSystem';

interface FloorPlanViewProps {
  onSelectContainer: (containerId: string) => void;
  initialRoom?: string;
  initialCabinet?: string;
  highlightContainerId?: string;
}

interface EnrichedContainer {
  container: ChemicalContainer;
  product?: Product;
  fields: ReturnType<typeof extractPhysicalLocationFields>;
}

interface ReagentGroup {
  key: string;
  cabinet: string;
  shelf: string;
  side: 'Left' | 'Right';
  items: EnrichedContainer[];
}

type StatusFilter = 'ALL' | 'ATTENTION' | 'VERIFY';

const ROOM_FILLS: Record<FloorPlanRoomKind, string> = {
  office: '#EAF0F7',
  laboratory: '#FBEFDF',
  storage: '#F4F0E3',
  corridor: '#F4F6F9',
};

const ATTENTION_STATUSES = new Set<ContainerStatus>([
  ContainerStatus.LOW_STOCK,
  ContainerStatus.NEARLY_EMPTY,
]);

const VERIFY_STATUSES = new Set<ContainerStatus>([
  ContainerStatus.NEEDS_IDENTIFICATION,
  ContainerStatus.QUARANTINED,
  ContainerStatus.DISPOSAL_REQUIRED,
  ContainerStatus.EXPIRED,
]);

const normalizeField = (value: string) =>
  (value || '').toUpperCase().replace(/\s+/g, ' ').trim();

const findZoneForFields = (fields: {
  room: string;
  cabinet: string;
}): FloorPlanZone | undefined => {
  const normalized = {
    room: normalizeField(fields.room),
    cabinet: normalizeField(fields.cabinet),
  };
  return FLOOR_PLAN_ZONES.find((zone) => zone.match(normalized));
};

const formatQuantity = (value: number, unit: string, isFr: boolean) => {
  if (!Number.isFinite(value)) return `— ${unit}`;
  const formatted = value.toLocaleString(isFr ? 'fr-FR' : 'en-GB', {
    maximumFractionDigits: 2,
  });
  return `${formatted} ${unit}`;
};

const getDoorGeometry = (door: FloorPlanDoor) => {
  const { orientation, x, y, size, direction } = door;

  if (orientation === 'vertical') {
    const horizontal = direction === 'left' ? -size : size;
    return {
      cut: `M ${x} ${y} L ${x} ${y + size}`,
      leaf: `M ${x} ${y} L ${x + horizontal} ${y}`,
      swing: `M ${x + horizontal} ${y} C ${x + horizontal} ${
        y + size * 0.55
      } ${x + horizontal * 0.45} ${y + size} ${x} ${y + size}`,
    };
  }

  const vertical = direction === 'up' ? -size : size;
  return {
    cut: `M ${x} ${y} L ${x + size} ${y}`,
    leaf: `M ${x} ${y} L ${x} ${y + vertical}`,
    swing: `M ${x} ${y + vertical} C ${x + size * 0.55} ${
      y + vertical
    } ${x + size} ${y + vertical * 0.45} ${x + size} ${y}`,
  };
};

const LegendSwatch: React.FC<{ color: string; label: string; border?: boolean }> = ({
  color,
  label,
  border = false,
}) => (
  <span className="inline-flex items-center gap-1.5">
    <span
      className={`h-2.5 w-2.5 rounded-[3px] ${border ? 'border border-slate-300' : ''}`}
      style={{ backgroundColor: color }}
    />
    {label}
  </span>
);

const MiniStat: React.FC<{
  label: string;
  value: number | string;
  valueClassName?: string;
}> = ({ label, value, valueClassName = 'text-white' }) => (
  <div className="rounded-lg border border-white/10 bg-white/[0.07] px-2.5 py-2">
    <div className="text-[9px] font-medium uppercase tracking-[0.12em] text-slate-400">
      {label}
    </div>
    <div className={`mt-0.5 font-mono text-base font-semibold ${valueClassName}`}>
      {value}
    </div>
  </div>
);

/**
 * Interactive 2D floor plan.
 *
 * The plan itself is a faithful SVG redraw of `LCSCO_Floor_Plan_2D.pdf`.
 * Every C-01 … C-09 marker is wired to the physical cabinets found in the
 * live inventory, so selecting a storage point immediately shows the reagents
 * stored in that cabinet. C-09 represents the Magasin main store.
 */
export const FloorPlanView: React.FC<FloorPlanViewProps> = ({
  onSelectContainer,
  initialRoom,
  initialCabinet,
  highlightContainerId,
}) => {
  const { containers, products } = useInventoryContext();
  const { language, tr } = useLanguage();
  const isFr = language === 'fr';

  const [selectedCode, setSelectedCode] = useState<FloorPlanZoneCode>('C-06');
  const [hoveredCode, setHoveredCode] = useState<FloorPlanZoneCode | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [shortcutHighlightCode, setShortcutHighlightCode] =
    useState<FloorPlanZoneCode | null>(null);
  const [shortcutUnmatched, setShortcutUnmatched] = useState(false);
  const panelRef = useRef<HTMLElement | null>(null);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((product) => map.set(product.productId, product));
    return map;
  }, [products]);

  const shortcutContainer = useMemo(
    () =>
      highlightContainerId
        ? containers.find((container) => container.containerId === highlightContainerId)
        : undefined,
    [containers, highlightContainerId]
  );
  const shortcutProduct = shortcutContainer
    ? productMap.get(shortcutContainer.productId)
    : undefined;
  const shortcutFields = shortcutContainer
    ? extractPhysicalLocationFields(shortcutContainer.location)
    : null;
  const shortcutZone = shortcutHighlightCode
    ? FLOOR_PLAN_ZONES.find((zone) => zone.code === shortcutHighlightCode)
    : undefined;

  useEffect(() => {
    if (!initialRoom && !initialCabinet && !highlightContainerId) {
      setShortcutHighlightCode(null);
      setShortcutUnmatched(false);
      return;
    }
    const zone = findZoneForFields({
      room: initialRoom || '',
      cabinet: initialCabinet || '',
    });
    if (!zone) {
      setShortcutHighlightCode(null);
      setShortcutUnmatched(true);
      return;
    }

    setShortcutUnmatched(false);
    setSelectedCode(zone.code);
    setSearchQuery('');
    setStatusFilter('ALL');
    setShortcutHighlightCode(zone.code);

    const highlightTimer = window.setTimeout(
      () => setShortcutHighlightCode(null),
      5000
    );
    const scrollTimer = window.setTimeout(() => {
      document
        .getElementById('lcsco-floor-plan-svg')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);

    return () => {
      window.clearTimeout(highlightTimer);
      window.clearTimeout(scrollTimer);
    };
  }, [initialRoom, initialCabinet, highlightContainerId]);

  const zoneCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    FLOOR_PLAN_ZONES.forEach((zone) => {
      counts[zone.code] = 0;
    });

    containers.forEach((container) => {
      const fields = extractPhysicalLocationFields(container.location);
      const zone = findZoneForFields(fields);
      if (zone) counts[zone.code] = (counts[zone.code] || 0) + 1;
    });

    return counts;
  }, [containers]);

  const totalMapped = useMemo(
    () =>
      FLOOR_PLAN_ZONES.reduce((total, zone) => total + (zoneCounts[zone.code] || 0), 0),
    [zoneCounts]
  );

  const selectedZone =
    FLOOR_PLAN_ZONES.find((zone) => zone.code === selectedCode) ?? FLOOR_PLAN_ZONES[5];

  const hoveredZone = hoveredCode
    ? FLOOR_PLAN_ZONES.find((zone) => zone.code === hoveredCode)
    : undefined;

  const zoneContainers = useMemo<EnrichedContainer[]>(() => {
    return containers
      .filter((container) => {
        const fields = extractPhysicalLocationFields(container.location);
        return selectedZone.match({
          room: normalizeField(fields.room),
          cabinet: normalizeField(fields.cabinet),
        });
      })
      .map((container) => {
        const fields = extractPhysicalLocationFields(container.location);
        return {
          container,
          product: productMap.get(container.productId),
          fields,
        };
      });
  }, [containers, productMap, selectedZone]);

  const attentionCount = zoneContainers.filter(({ container }) =>
    ATTENTION_STATUSES.has(container.status)
  ).length;

  const verifyCount = zoneContainers.filter(({ container }) =>
    VERIFY_STATUSES.has(container.status)
  ).length;

  const classCount = new Set(
    zoneContainers
      .map(
        ({ container, product }) =>
          container.chemicalClassification || product?.chemicalClassification
      )
      .filter(Boolean)
  ).size;

  const filteredContainers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return zoneContainers.filter(({ container, product, fields }) => {
      if (statusFilter === 'ATTENTION' && !ATTENTION_STATUSES.has(container.status)) {
        return false;
      }
      if (statusFilter === 'VERIFY' && !VERIFY_STATUSES.has(container.status)) {
        return false;
      }

      if (!query) return true;

      return (
        (product?.chemicalName || '').toLowerCase().includes(query) ||
        (product?.casNumber || '').toLowerCase().includes(query) ||
        (product?.formula || '').toLowerCase().includes(query) ||
        container.containerId.toLowerCase().includes(query) ||
        (container.chemicalClassification || '').toLowerCase().includes(query) ||
        fields.cabinet.toLowerCase().includes(query) ||
        fields.shelf.toLowerCase().includes(query) ||
        fields.code.toLowerCase().includes(query)
      );
    });
  }, [zoneContainers, searchQuery, statusFilter]);

  const groups = useMemo<ReagentGroup[]>(() => {
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    const map = new Map<string, ReagentGroup>();

    filteredContainers.forEach((item) => {
      const key = `${item.fields.cabinet}__${item.fields.shelf}__${item.fields.side}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(key, {
          key,
          cabinet: item.fields.cabinet,
          shelf: item.fields.shelf,
          side: item.fields.side,
          items: [item],
        });
      }
    });

    return Array.from(map.values())
      .sort(
        (a, b) =>
          collator.compare(a.cabinet, b.cabinet) ||
          collator.compare(a.shelf, b.shelf) ||
          collator.compare(a.side, b.side)
      )
      .map((group) => ({
        ...group,
        items: group.items.sort((a, b) =>
          collator.compare(a.fields.position, b.fields.position)
        ),
      }));
  }, [filteredContainers]);

  const selectZone = (code: FloorPlanZoneCode) => {
    setSelectedCode(code);
    setShortcutHighlightCode(null);
    setShortcutUnmatched(false);
    setSearchQuery('');
    setStatusFilter('ALL');

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 1023px)').matches
    ) {
      window.setTimeout(() => {
        panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  };

  const resetView = () => {
    setSelectedCode('C-06');
    setShortcutHighlightCode(null);
    setShortcutUnmatched(false);
    setSearchQuery('');
    setStatusFilter('ALL');
    setHoveredCode(null);
  };

  const exteriorPath =
    FLOOR_PLAN_WALLS.exterior
      .map(
        ([x, y], index) => `${index === 0 ? 'M' : 'L'} ${x} ${y}`
      )
      .join(' ') + ' Z';

  const interiorPath = FLOOR_PLAN_WALLS.interior
    .map(([x1, y1, x2, y2]) => `M ${x1} ${y1} L ${x2} ${y2}`)
    .join(' ');

  const selectedRoomHighlight = selectedZone.highlight;

  return (
    <div className="space-y-5">
      <PageHeader
        title={tr('2D Floor Plan', 'Plan 2D')}
        subtitle={tr(
          'Explore the laboratory by storage point. Select a cabinet marker or a room to see the reagents stored there.',
          'Explorez le laboratoire par point de stockage. Sélectionnez une armoire ou une salle pour voir les réactifs qui y sont rangés.'
        )}
        badge={
          <Badge variant="teal">
            {totalMapped.toLocaleString(isFr ? 'fr-FR' : 'en-GB')}{' '}
            {tr('reagents mapped', 'réactifs cartographiés')}
          </Badge>
        }
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={resetView}
          >
            {tr('Reset view', 'Réinitialiser')}
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        {/* ---------------------------------------------------------------- */}
        {/* Plan + storage index                                             */}
        {/* ---------------------------------------------------------------- */}
        <div className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <MapIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {tr('Interactive building plan', 'Plan interactif du bâtiment')}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {tr(
                      'Left wing · Central corridor · Right wing',
                      'Aile gauche · Couloir central · Aile droite'
                    )}
                  </p>
                </div>
              </div>
              <span className="hidden items-center gap-1.5 text-[10px] font-medium text-slate-400 sm:inline-flex">
                <MousePointerClick className="h-3.5 w-3.5" />
                {tr('Click to explore', 'Cliquez pour explorer')}
              </span>
            </div>

            {shortcutContainer && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-emerald-200 bg-emerald-50 px-4 py-2 text-[10px] text-emerald-900 sm:px-5">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <FlaskConical className="h-3.5 w-3.5" />
                  {shortcutProduct?.chemicalName || shortcutContainer.productId}
                </span>
                <span className="font-mono">{shortcutContainer.containerId}</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {shortcutFields?.room} · {shortcutFields?.cabinet} · {shortcutFields?.code}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectContainer(shortcutContainer.containerId)}
                  className="ml-auto font-semibold underline underline-offset-2 hover:text-emerald-700 cursor-pointer"
                >
                  {tr('Open reagent', 'Ouvrir le réactif')}
                </button>
              </div>
            )}

            {shortcutUnmatched && (
              <div className="flex items-start gap-2 border-t border-amber-200 bg-amber-50 px-4 py-2 text-[10px] text-amber-800 sm:px-5">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {tr(
                    'This reagent location could not be matched to a cabinet on the 2D plan. Check the room and cabinet in the reagent record.',
                    'L’emplacement de ce réactif ne correspond à aucune armoire du plan 2D. Vérifiez la salle et l’armoire dans la fiche du réactif.'
                  )}
                </span>
              </div>
            )}

            <div className="bg-[#F8FAFC] p-3 sm:p-4">
              <svg
                id="lcsco-floor-plan-svg"
                viewBox="36 82 716 958"
                className="h-auto w-full select-none"
                role="group"
                aria-labelledby="lcsco-floor-plan-title lcsco-floor-plan-desc"
              >
                <title id="lcsco-floor-plan-title">
                  {tr('LCSCO interactive 2D floor plan', 'Plan 2D interactif du LCSCO')}
                </title>
                <desc id="lcsco-floor-plan-desc">
                  {tr(
                    'Select storage markers C-01 to C-09, including the Magasin, to list the reagents stored in each physical location.',
                    'Sélectionnez les points de stockage C-01 à C-09, y compris le magasin, pour afficher les réactifs rangés à chaque emplacement.'
                  )}
                </desc>

                <defs>
                  <filter
                    id="lcsco-marker-shadow"
                    x="-40%"
                    y="-40%"
                    width="180%"
                    height="180%"
                  >
                    <feDropShadow
                      dx="0"
                      dy="1.4"
                      stdDeviation="1.8"
                      floodColor="#0f172a"
                      floodOpacity="0.18"
                    />
                  </filter>
                  <linearGradient id="lcsco-plan-bg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="100%" stopColor="#F8FAFC" />
                  </linearGradient>
                </defs>

                <rect
                  x="36"
                  y="82"
                  width="716"
                  height="958"
                  rx="10"
                  fill="url(#lcsco-plan-bg)"
                />

                {/* Wing captions */}
                <text
                  x="176.25"
                  y="100"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="700"
                  letterSpacing="1.5"
                  fill="#64748b"
                  pointerEvents="none"
                >
                  {tr('LEFT WING', 'AILE GAUCHE')}
                </text>
                <text
                  x="345"
                  y="100"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="700"
                  letterSpacing="1.5"
                  fill="#64748b"
                  pointerEvents="none"
                >
                  {tr('CENTRAL CORRIDOR', 'COULOIR CENTRAL')}
                </text>
                <text
                  x="517.5"
                  y="100"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="700"
                  letterSpacing="1.5"
                  fill="#64748b"
                  pointerEvents="none"
                >
                  {tr('RIGHT WING', 'AILE DROITE')}
                </text>

                {/* Room fills */}
                {FLOOR_PLAN_ROOMS.map((room) => (
                  <rect
                    key={`fill-${room.key}`}
                    x={room.x}
                    y={room.y}
                    width={room.width}
                    height={room.height}
                    fill={ROOM_FILLS[room.kind]}
                  />
                ))}

                {/* Selected / hovered storage area */}
                {selectedRoomHighlight && (
                  <rect
                    x={selectedRoomHighlight.x}
                    y={selectedRoomHighlight.y}
                    width={selectedRoomHighlight.width}
                    height={selectedRoomHighlight.height}
                    rx={3}
                    fill={selectedZone.accent}
                    fillOpacity={0.14}
                    stroke={selectedZone.accent}
                    strokeOpacity={0.42}
                    strokeWidth={1.6}
                    pointerEvents="none"
                  />
                )}
                {shortcutZone?.highlight && (
                  <rect
                    x={shortcutZone.highlight.x - 4}
                    y={shortcutZone.highlight.y - 4}
                    width={shortcutZone.highlight.width + 8}
                    height={shortcutZone.highlight.height + 8}
                    rx={6}
                    fill="none"
                    stroke="#16a34a"
                    strokeWidth={3}
                    strokeDasharray="7 4"
                    className="animate-pulse"
                    pointerEvents="none"
                  />
                )}
                {hoveredZone &&
                  hoveredZone.code !== selectedZone.code &&
                  hoveredZone.highlight && (
                    <rect
                      x={hoveredZone.highlight.x}
                      y={hoveredZone.highlight.y}
                      width={hoveredZone.highlight.width}
                      height={hoveredZone.highlight.height}
                      rx={3}
                      fill={hoveredZone.accent}
                      fillOpacity={0.07}
                      pointerEvents="none"
                    />
                  )}

                {/* Clickable room overlays */}
                {FLOOR_PLAN_ROOMS.filter((room) => room.zoneCode).map((room) => {
                  const zone = FLOOR_PLAN_ZONES.find(
                    (candidate) => candidate.code === room.zoneCode
                  );
                  if (!zone) return null;
                  return (
                    <rect
                      key={`click-${room.key}`}
                      x={room.x}
                      y={room.y}
                      width={room.width}
                      height={room.height}
                      fill="transparent"
                      pointerEvents="all"
                      className="cursor-pointer"
                      onClick={() => selectZone(zone.code)}
                      onMouseEnter={() => setHoveredCode(zone.code)}
                      onMouseLeave={() => setHoveredCode(null)}
                      aria-hidden="true"
                    />
                  );
                })}

                {/* Clickable corridor segments for C-06 / C-07 / C-08 */}
                {FLOOR_PLAN_ZONES.filter(
                  (zone) =>
                    !FLOOR_PLAN_ROOMS.some((room) => room.zoneCode === zone.code)
                ).map((zone) => (
                  <rect
                    key={`click-${zone.code}`}
                    x={zone.highlight.x}
                    y={zone.highlight.y}
                    width={zone.highlight.width}
                    height={zone.highlight.height}
                    fill="transparent"
                    pointerEvents="all"
                    className="cursor-pointer"
                    onClick={() => selectZone(zone.code)}
                    onMouseEnter={() => setHoveredCode(zone.code)}
                    onMouseLeave={() => setHoveredCode(null)}
                    aria-hidden="true"
                  />
                ))}

                {/* Walls */}
                <path
                  d={exteriorPath}
                  fill="none"
                  stroke="#30343B"
                  strokeWidth={5.6}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  pointerEvents="none"
                />
                <path
                  d={interiorPath}
                  fill="none"
                  stroke="#50565F"
                  strokeWidth={3.1}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  pointerEvents="none"
                />

                {/* Door openings, leaves and 90° swing arcs */}
                {FLOOR_PLAN_DOORS.map((door, index) => {
                  const geometry = getDoorGeometry(door);
                  return (
                    <g key={`door-${index}`} pointerEvents="none">
                      <path
                        d={geometry.cut}
                        stroke="#FFFFFF"
                        strokeWidth={6.4}
                        strokeLinecap="butt"
                      />
                      <path
                        d={geometry.leaf}
                        stroke="#64748b"
                        strokeWidth={1.5}
                        strokeLinecap="round"
                      />
                      <path
                        d={geometry.swing}
                        fill="none"
                        stroke="#94a3b8"
                        strokeWidth={1.1}
                        strokeLinecap="round"
                        opacity={0.95}
                      />
                    </g>
                  );
                })}

                {/* Room labels */}
                {FLOOR_PLAN_ROOMS.filter((room) => room.kind !== 'corridor').map(
                  (room: FloorPlanRoom) => {
                    const x = room.labelX ?? room.x + room.width / 2;
                    const y = room.labelY ?? room.y + room.height / 2;
                    const isLab = room.kind === 'laboratory';
                    return (
                      <text
                        key={`label-${room.key}`}
                        x={x}
                        y={y}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={isLab ? 11.8 : 10.6}
                        fontWeight={isLab ? 700 : 500}
                        fill={room.kind === 'storage' ? '#4b5563' : '#334155'}
                        fontFamily="'Plus Jakarta Sans', sans-serif"
                        letterSpacing={isLab ? '0.2' : '0'}
                        pointerEvents="none"
                      >
                        {isFr ? room.labelFr : room.labelEn}
                      </text>
                    );
                  }
                )}

                {/* Central corridor caption */}
                <g
                  fill="#8b99ab"
                  fontSize="8.8"
                  fontFamily="'Plus Jakarta Sans', sans-serif"
                  fontWeight={700}
                  letterSpacing="4"
                  pointerEvents="none"
                >
                  <text transform="translate(344 648) rotate(-90)">
                    {isFr ? 'COULOIR' : 'CORRIDOR'}
                  </text>
                  <text transform="translate(344 568) rotate(-90)">
                    CENTRAL
                  </text>
                </g>

                {/* Interactive cabinet markers */}
                {FLOOR_PLAN_ZONES.map((zone) => {
                  const isSelected = zone.code === selectedZone.code;
                  const isHovered = zone.code === hoveredCode;
                  const count = zoneCounts[zone.code] || 0;
                  const markerWidth = 46;
                  const markerHeight = 21;

                  return (
                    <g
                      key={zone.code}
                      transform={`translate(${zone.marker.x} ${zone.marker.y})`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`${zone.code} — ${zone.cabinet}, ${count} ${
                        isFr ? 'réactifs' : 'reagents'
                      }`}
                      className="cursor-pointer outline-none"
                      onClick={() => selectZone(zone.code)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          selectZone(zone.code);
                        }
                      }}
                      onMouseEnter={() => setHoveredCode(zone.code)}
                      onMouseLeave={() => setHoveredCode(null)}
                      onFocus={() => setHoveredCode(zone.code)}
                      onBlur={() => setHoveredCode(null)}
                    >
                      <title>
                        {`${zone.code} — ${zone.cabinet} · ${count} ${
                          isFr ? 'réactifs' : 'reagents'
                        }`}
                      </title>

                      {isSelected && (
                        <rect
                          x={-markerWidth / 2 - 4.5}
                          y={-markerHeight / 2 - 4.5}
                          width={markerWidth + 9}
                          height={markerHeight + 9}
                          rx={10}
                          fill={zone.accent}
                          opacity={0.18}
                        />
                      )}

                      <rect
                        x={-markerWidth / 2}
                        y={-markerHeight / 2}
                        width={markerWidth}
                        height={markerHeight}
                        rx={6.5}
                        fill={isSelected ? zone.accent : '#FFFFFF'}
                        stroke={zone.accent}
                        strokeWidth={isSelected ? 1.4 : isHovered ? 1.8 : 1.1}
                        filter="url(#lcsco-marker-shadow)"
                      />
                      <circle
                        cx={-17.5}
                        cy={0}
                        r={2.6}
                        fill={isSelected ? '#FFFFFF' : zone.accent}
                      />
                      <text
                        x={-10.5}
                        y={4}
                        fontSize="10.5"
                        fontWeight={700}
                        fill={isSelected ? '#FFFFFF' : zone.accent}
                        fontFamily="'IBM Plex Mono', monospace"
                      >
                        {zone.code}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200 bg-slate-50/60 px-4 py-2.5 text-[10px] text-slate-500 sm:px-5">
              <LegendSwatch color={ROOM_FILLS.laboratory} label={tr('Laboratory', 'Laboratoire')} border />
              <LegendSwatch color={ROOM_FILLS.office} label={tr('Office', 'Bureau')} border />
              <LegendSwatch color={ROOM_FILLS.storage} label={tr('Storage', 'Stockage')} border />
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-4 rounded-[3px] border border-slate-700 bg-white" />
                {tr('Cabinet marker', 'Marqueur d’armoire')}
              </span>
              <span className="ml-auto hidden font-mono text-[9px] text-slate-400 sm:inline">
                {tr('C-01 → C-09', 'C-01 → C-09')}
              </span>
            </div>
          </section>

          {/* Storage index */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {tr('Storage points', 'Points de stockage')}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {tr(
                    'Storage points C-01 to C-09, mapped to live inventory',
                    'Points de stockage C-01 à C-09, associés à l’inventaire'
                  )}
                </p>
              </div>
              <Badge variant="neutral">{FLOOR_PLAN_ZONES.length}</Badge>
            </div>

            <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4 sm:p-4 lg:grid-cols-2">
              {FLOOR_PLAN_ZONES.map((zone) => {
                const isSelected = zone.code === selectedZone.code;
                const count = zoneCounts[zone.code] || 0;
                return (
                  <button
                    key={zone.code}
                    type="button"
                    onClick={() => selectZone(zone.code)}
                    onMouseEnter={() => setHoveredCode(zone.code)}
                    onMouseLeave={() => setHoveredCode(null)}
                    className={`group rounded-xl border p-2.5 text-left transition-all ${
                      isSelected
                        ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-800 hover:-translate-y-px hover:border-slate-300 hover:bg-slate-50 hover:shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{
                            backgroundColor: isSelected ? '#ffffff' : zone.accent,
                          }}
                        />
                        <span className="font-mono text-[10px] font-bold">
                          {zone.code}
                        </span>
                      </span>
                      <span
                        className={`font-mono text-[10px] ${
                          isSelected ? 'text-white/70' : 'text-slate-400'
                        }`}
                      >
                        {count}
                      </span>
                    </div>
                    <div className="mt-1.5 truncate text-[11px] font-semibold leading-tight">
                      {zone.cabinet}
                    </div>
                    <div
                      className={`mt-0.5 truncate text-[10px] ${
                        isSelected ? 'text-white/60' : 'text-slate-500'
                      }`}
                    >
                      {isFr ? zone.roomFr : zone.roomEn}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 border-t border-slate-200 bg-slate-50/60 px-4 py-2.5 text-[10px] text-slate-500 sm:px-5">
              <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>
                {tr(
                  'C-09 covers the Magasin main store, including its shelves, cartons and bulk stock.',
                  'C-09 couvre le magasin principal, incluant les rayons, les cartons et le stock en vrac.'
                )}
              </span>
            </div>
          </section>
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* Selected storage detail panel                                    */}
        {/* ---------------------------------------------------------------- */}
        <section
          ref={panelRef}
          className="flex scroll-mt-24 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:sticky lg:top-24 lg:max-h-[calc(100vh-7.5rem)] lg:self-start"
        >
          <div className="relative shrink-0 overflow-hidden bg-slate-900 px-4 py-5 text-white sm:px-5">
            <div
              aria-hidden="true"
              className="absolute -right-8 -top-10 h-40 w-40 rounded-full opacity-25 blur-2xl"
              style={{ backgroundColor: selectedZone.accent }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-[0.06]"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)',
                backgroundSize: '16px 16px',
              }}
            />

            <div className="relative">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide">
                      {selectedZone.code}
                    </span>
                    <span
                      className="rounded-full border px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em]"
                      style={{
                        backgroundColor: `${selectedZone.accent}2e`,
                        borderColor: `${selectedZone.accent}66`,
                        color: '#ffffff',
                      }}
                    >
                      {isFr
                        ? selectedZone.storageClassFr
                        : selectedZone.storageClassEn}
                    </span>
                  </div>

                  <h2 className="mt-2.5 text-lg font-semibold leading-tight">
                    {selectedZone.cabinet}
                  </h2>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-300">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span>{isFr ? selectedZone.roomFr : selectedZone.roomEn}</span>
                  </div>
                  <p className="mt-1 max-w-md text-[11px] leading-relaxed text-slate-400">
                    {isFr
                      ? selectedZone.descriptionFr
                      : selectedZone.descriptionEn}
                  </p>
                </div>

                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10">
                  <Boxes className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <MiniStat
                  label={tr('Reagents', 'Réactifs')}
                  value={zoneContainers.length}
                />
                <MiniStat
                  label={tr('Classes', 'Classes')}
                  value={classCount}
                />
                <MiniStat
                  label={tr('Attention', 'À surveiller')}
                  value={attentionCount + verifyCount}
                  valueClassName={
                    attentionCount + verifyCount > 0 ? 'text-amber-300' : 'text-white'
                  }
                />
              </div>
            </div>
          </div>

          <div className="shrink-0 space-y-2.5 border-b border-slate-200 bg-white px-4 py-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={tr(
                  'Search this cabinet by name, CAS, ID…',
                  'Rechercher dans cette armoire (nom, CAS, ID…)'
                )}
                aria-label={tr('Search this cabinet', 'Rechercher dans cette armoire')}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-9 text-xs text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/10"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={tr('Clear search', 'Effacer la recherche')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: 'ALL' as StatusFilter,
                      label: tr('All', 'Tous'),
                      count: zoneContainers.length,
                    },
                    {
                      id: 'ATTENTION' as StatusFilter,
                      label: tr('Low / critical', 'Faible / critique'),
                      count: attentionCount,
                    },
                    {
                      id: 'VERIFY' as StatusFilter,
                      label: tr('Needs review', 'À vérifier'),
                      count: verifyCount,
                    },
                  ] as const
                ).map((filter) => {
                  const isActive = statusFilter === filter.id;
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setStatusFilter(filter.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium transition-colors ${
                        isActive
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span>{filter.label}</span>
                      <span
                        className={`font-mono text-[9px] ${
                          isActive ? 'text-white/60' : 'text-slate-400'
                        }`}
                      >
                        {filter.count}
                      </span>
                    </button>
                  );
                })}
              </div>
              <span className="shrink-0 font-mono text-[10px] text-slate-400">
                {filteredContainers.length}/{zoneContainers.length}
              </span>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-4 px-4 py-4 lg:overflow-y-auto">
            {filteredContainers.length === 0 ? (
              <EmptyState
                icon={<FlaskConical className="h-8 w-8" />}
                title={tr('No reagents found', 'Aucun réactif trouvé')}
                description={
                  zoneContainers.length === 0
                    ? tr(
                        'No inventory containers are currently registered for this storage point.',
                        'Aucun contenant n’est actuellement enregistré pour ce point de stockage.'
                      )
                    : tr(
                        'Try a different search or status filter.',
                        'Essayez une autre recherche ou un autre filtre de statut.'
                      )
                }
                action={
                  (searchQuery || statusFilter !== 'ALL') && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSearchQuery('');
                        setStatusFilter('ALL');
                      }}
                    >
                      {tr('Clear filters', 'Effacer les filtres')}
                    </Button>
                  )
                }
              />
            ) : (
              groups.map((group) => (
                <section key={group.key} aria-label={`${group.cabinet} ${group.shelf}`}>
                  <div className="z-10 -mx-1 mb-2 flex items-center justify-between gap-2 bg-white/95 px-1 py-1 backdrop-blur lg:sticky lg:top-0">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-5 w-1 shrink-0 rounded-full"
                        style={{ backgroundColor: selectedZone.accent }}
                      />
                      <span className="truncate font-mono text-[10px] font-bold uppercase tracking-wide text-slate-700">
                        {group.cabinet} · {isFr ? 'Niveau' : 'Level'} {group.shelf} ·{' '}
                        {group.side === 'Left'
                          ? isFr
                            ? 'Gauche'
                            : 'Left'
                          : isFr
                          ? 'Droit'
                          : 'Right'}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[9px] font-semibold text-slate-500">
                      {group.items.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {group.items.map(({ container, product, fields }) => (
                      <button
                        key={container.containerId}
                        type="button"
                        onClick={() => onSelectContainer(container.containerId)}
                        className="group flex flex-col rounded-lg border border-slate-200 bg-white p-2.5 text-left transition-all hover:-translate-y-px hover:border-slate-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-[11px] font-semibold text-slate-900 transition-colors group-hover:text-emerald-700">
                              {product?.chemicalName || container.productId}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1 overflow-hidden text-[9.5px] font-mono text-slate-400">
                              <span className="truncate">
                                {product?.casNumber || '—'}
                              </span>
                              {product?.formula && product.formula !== '—' && (
                                <>
                                  <span>·</span>
                                  <span className="truncate">{product.formula}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[9.5px] text-slate-500">
                            {container.containerId} · P{fields.position}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] font-semibold text-slate-800">
                            {formatQuantity(container.currentQuantity, container.unit, isFr)}
                          </span>
                        </div>

                        <div className="mt-1.5 flex items-center justify-between gap-1.5 border-t border-slate-100 pt-1.5">
                          <ContainerStatusBadge status={container.status} isFr={isFr} />
                          <span className="max-w-[48%] truncate text-right text-[9px] uppercase tracking-wide text-slate-400">
                            {container.chemicalClassification ||
                              product?.chemicalClassification ||
                              tr('Unclassified', 'Non classé')}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 text-[10px] text-slate-500">
            <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              {tr(
                'Select a reagent to open its full record, movements and SDS.',
                'Sélectionnez un réactif pour ouvrir sa fiche complète, ses mouvements et sa FDS.'
              )}
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};
