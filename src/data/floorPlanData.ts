/**
 * Interactive 2D floor-plan metadata for the LCSCO building.
 *
 * Coordinates mirror the official `LCSCO_Floor_Plan_2D.pdf` drawing (PDF points)
 * so the rendered SVG keeps the same architectural proportions as the printed
 * plan. Each storage marker is linked to one or more physical cabinets in the
 * inventory through the `match` predicate below.
 */

export type FloorPlanRoomKind = 'office' | 'laboratory' | 'storage' | 'corridor';

export interface FloorPlanRoom {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: FloorPlanRoomKind;
  labelEn: string;
  labelFr: string;
  /** Absolute label anchor. Falls back to the room centre when omitted. */
  labelX?: number;
  labelY?: number;
  zoneCode?: FloorPlanZoneCode;
}

export type FloorPlanZoneCode =
  | 'C-01'
  | 'C-02'
  | 'C-03'
  | 'C-04'
  | 'C-05'
  | 'C-06'
  | 'C-07'
  | 'C-08'
  | 'C-09';

export interface FloorPlanZoneMatchFields {
  room: string;
  cabinet: string;
}

export interface FloorPlanZone {
  code: FloorPlanZoneCode;
  cabinet: string;
  roomEn: string;
  roomFr: string;
  nameEn: string;
  nameFr: string;
  descriptionEn: string;
  descriptionFr: string;
  storageClassEn: string;
  storageClassFr: string;
  accent: string;
  /** Marker centre in PDF coordinates. */
  marker: { x: number; y: number };
  /** The room / corridor segment highlighted when this zone is selected. */
  highlight: { x: number; y: number; width: number; height: number };
  match: (fields: FloorPlanZoneMatchFields) => boolean;
}

const has = (value: string, needles: string[]) =>
  needles.some((needle) => value.includes(needle));

/**
 * Cabinet mapping provided by the laboratory team:
 * C-01 Room 309 | C-02 Catalyst Lab | C-03 Lab 1 | C-04 Lab 2
 * C-05 Organic Synthesis Lab | C-06 CAB 3 | C-07 CAB 2 | C-08 CAB 1
 */
export const FLOOR_PLAN_ZONES: FloorPlanZone[] = [
  {
    code: 'C-01',
    cabinet: 'Armoire 2 (R309)',
    roomEn: 'Room 309',
    roomFr: 'Salle 309',
    nameEn: 'Room 309 Cabinet',
    nameFr: 'Armoire de la salle 309',
    descriptionEn: 'Cabinet located inside Room 309.',
    descriptionFr: 'Armoire située à l’intérieur de la salle 309.',
    storageClassEn: 'General storage',
    storageClassFr: 'Stockage général',
    accent: '#2563eb',
    marker: { x: 176.25, y: 186 },
    highlight: { x: 52.5, y: 111, width: 247.5, height: 85.5 },
    match: ({ room, cabinet }) =>
      has(room, ['R309']) || has(cabinet, ['ARMOIRE 2']),
  },
  {
    code: 'C-02',
    cabinet: 'Cabinet – Room 305',
    roomEn: 'Room 305 – Catalyst Lab',
    roomFr: 'Salle 305 – Laboratoire de catalyse',
    nameEn: 'Catalyst Laboratory Cabinet',
    nameFr: 'Armoire du laboratoire de catalyse',
    descriptionEn: 'Cabinet located inside the Catalyst Laboratory.',
    descriptionFr: 'Armoire située à l’intérieur du laboratoire de catalyse.',
    storageClassEn: 'General synthesis cabinet',
    storageClassFr: 'Armoire de synthèse générale',
    accent: '#0f766e',
    marker: { x: 255.75, y: 410.2 },
    highlight: { x: 52.5, y: 399, width: 247.5, height: 162 },
    match: ({ room }) => has(room, ['R305']),
  },
  {
    code: 'C-03',
    cabinet: 'Cabinet – Room 303',
    roomEn: 'Room 303 – Laboratory 1',
    roomFr: 'Salle 303 – Laboratoire 1',
    nameEn: 'Laboratory 1 Cabinet',
    nameFr: 'Armoire du laboratoire 1',
    descriptionEn: 'Cabinet located inside Laboratory 1.',
    descriptionFr: 'Armoire située à l’intérieur du laboratoire 1.',
    storageClassEn: 'General synthesis cabinet',
    storageClassFr: 'Armoire de synthèse générale',
    accent: '#0f766e',
    marker: { x: 495.75, y: 589.5 },
    highlight: { x: 390, y: 441, width: 240, height: 159 },
    match: ({ room }) => has(room, ['R303']),
  },
  {
    code: 'C-04',
    cabinet: 'Armoire C (R302)',
    roomEn: 'Room 302 – Laboratory 2',
    roomFr: 'Salle 302 – Laboratoire 2',
    nameEn: 'Laboratory 2 Cabinet',
    nameFr: 'Armoire du laboratoire 2',
    descriptionEn: 'Cabinet located inside Laboratory 2.',
    descriptionFr: 'Armoire située à l’intérieur du laboratoire 2.',
    storageClassEn: 'Flammable solvent',
    storageClassFr: 'Solvant inflammable',
    accent: '#d97706',
    marker: { x: 416.25, y: 840 },
    highlight: { x: 390, y: 685.5, width: 240, height: 165 },
    match: ({ room, cabinet }) => has(room, ['R302']) || has(cabinet, ['ARMOIRE C']),
  },
  {
    code: 'C-05',
    cabinet: 'CAB 4',
    roomEn: 'Organic Chemistry Synthesis Laboratory',
    roomFr: 'Laboratoire de synthèse organique',
    nameEn: 'Synthesis Laboratory Cabinet',
    nameFr: 'Armoire du laboratoire de synthèse',
    descriptionEn: 'Cabinet located inside the Organic Chemistry Synthesis Laboratory.',
    descriptionFr:
      'Armoire située à l’intérieur du laboratoire de synthèse de chimie organique.',
    storageClassEn: 'General synthesis cabinet',
    storageClassFr: 'Armoire de synthèse générale',
    accent: '#b45309',
    marker: { x: 269.25, y: 772.5 },
    highlight: { x: 52.5, y: 561, width: 247.5, height: 222 },
    match: ({ room, cabinet }) =>
      cabinet === 'CAB 4' || has(room, ['SYNTHESIS']),
  },
  {
    code: 'C-06',
    cabinet: 'CAB 3',
    roomEn: 'Hallway',
    roomFr: 'Couloir',
    nameEn: 'Amines Storage Cabinet',
    nameFr: 'Armoire de stockage des amines',
    descriptionEn: 'Amine storage cabinet in the central hallway.',
    descriptionFr: 'Armoire de stockage des amines dans le couloir central.',
    storageClassEn: 'Corrosive base',
    storageClassFr: 'Base corrosive',
    accent: '#be123c',
    marker: { x: 320, y: 881.25 },
    highlight: { x: 300, y: 855, width: 90, height: 53 },
    match: ({ cabinet }) => cabinet === 'CAB 3',
  },
  {
    code: 'C-07',
    cabinet: 'CAB 2',
    roomEn: 'Hallway',
    roomFr: 'Couloir',
    nameEn: 'Esters, Aldehydes, Ketones, Alcohols & Acids',
    nameFr: 'Esters, aldéhydes, cétones, alcools et acides',
    descriptionEn:
      'Cabinet for esters, aldehydes, ketones, alcohols and acids in the central hallway.',
    descriptionFr:
      'Armoire pour esters, aldéhydes, cétones, alcools et acides dans le couloir central.',
    storageClassEn: 'Flammable solvent',
    storageClassFr: 'Solvant inflammable',
    accent: '#d97706',
    marker: { x: 320, y: 917.25 },
    highlight: { x: 300, y: 891, width: 90, height: 53 },
    match: ({ cabinet }) => cabinet === 'CAB 2',
  },
  {
    code: 'C-08',
    cabinet: 'CAB 1',
    roomEn: 'Hallway',
    roomFr: 'Couloir',
    nameEn: 'Salts Storage Cabinet',
    nameFr: 'Armoire de stockage des sels',
    descriptionEn: 'Salt storage cabinet in the central hallway.',
    descriptionFr: 'Armoire de stockage des sels dans le couloir central.',
    storageClassEn: 'General storage',
    storageClassFr: 'Stockage général',
    accent: '#475569',
    marker: { x: 320, y: 953.25 },
    highlight: { x: 300, y: 927, width: 90, height: 53 },
    match: ({ cabinet }) => cabinet === 'CAB 1',
  },
  {
    code: 'C-09',
    cabinet: 'Magasin',
    roomEn: 'Magasin – Main Store',
    roomFr: 'Magasin – Réserve principale',
    nameEn: 'Magasin Storage',
    nameFr: 'Stockage du magasin',
    descriptionEn:
      'Main store and bulk storage area, including shelves, cartons and solvent stock.',
    descriptionFr:
      'Réserve principale et stockage en vrac, incluant rayons, cartons et stock de solvants.',
    storageClassEn: 'General storage',
    storageClassFr: 'Stockage général',
    accent: '#7c3aed',
    marker: { x: 476.25, y: 228 },
    highlight: { x: 390, y: 168, width: 345, height: 84 },
    match: ({ room }) => has(room, ['MAGASIN']),
  },
];

/**
 * Room footprints from the official architectural plan, in PDF points.
 * `zoneCode` makes the entire room clickable, not just the small marker.
 */
export const FLOOR_PLAN_ROOMS: FloorPlanRoom[] = [
  {
    key: 'room-309',
    x: 52.5,
    y: 111,
    width: 247.5,
    height: 85.5,
    kind: 'office',
    labelEn: 'Room',
    labelFr: 'Salle',
    labelX: 176.25,
    labelY: 149,
    zoneCode: 'C-01',
  },
  {
    key: 'spectroscopy',
    x: 52.5,
    y: 196.5,
    width: 247.5,
    height: 120,
    kind: 'office',
    labelEn: 'Spectroscopy room',
    labelFr: 'Salle de spectroscopie',
    labelX: 176.25,
    labelY: 257,
  },
  {
    key: 'phd-left-top',
    x: 52.5,
    y: 316.5,
    width: 247.5,
    height: 82.5,
    kind: 'office',
    labelEn: 'PhD students room',
    labelFr: 'Bureau des doctorants',
    labelX: 176.25,
    labelY: 358,
  },
  {
    key: 'catalyst',
    x: 52.5,
    y: 399,
    width: 247.5,
    height: 162,
    kind: 'laboratory',
    labelEn: 'Catalyst lab',
    labelFr: 'Laboratoire de catalyse',
    labelX: 176.25,
    labelY: 484,
    zoneCode: 'C-02',
  },
  {
    key: 'organic-synthesis',
    x: 52.5,
    y: 561,
    width: 247.5,
    height: 222,
    kind: 'laboratory',
    labelEn: 'Organic synthesis LAB',
    labelFr: 'Laboratoire de synthèse organique',
    labelX: 176.25,
    labelY: 672,
    zoneCode: 'C-05',
  },
  {
    key: 'phd-left-bottom',
    x: 52.5,
    y: 783,
    width: 247.5,
    height: 130.5,
    kind: 'office',
    labelEn: 'PhD student room',
    labelFr: 'Bureau doctorant',
    labelX: 176.25,
    labelY: 856,
  },
  {
    key: 'professors',
    x: 52.5,
    y: 913.5,
    width: 247.5,
    height: 112.5,
    kind: 'office',
    labelEn: 'Professors room',
    labelFr: 'Bureau des professeurs',
    labelX: 176.25,
    labelY: 973,
  },
  {
    key: 'corridor',
    x: 300,
    y: 111,
    width: 90,
    height: 915,
    kind: 'corridor',
    labelEn: 'Central corridor',
    labelFr: 'Couloir central',
  },
  {
    key: 'magasin-1',
    x: 390,
    y: 168,
    width: 172.5,
    height: 84,
    kind: 'storage',
    labelEn: 'Magasin',
    labelFr: 'Magasin',
    labelX: 476.25,
    labelY: 212,
    zoneCode: 'C-09',
  },
  {
    key: 'magasin-2',
    x: 562.5,
    y: 168,
    width: 172.5,
    height: 84,
    kind: 'storage',
    labelEn: 'Magasin',
    labelFr: 'Magasin',
    labelX: 648.75,
    labelY: 212,
    zoneCode: 'C-09',
  },
  {
    key: 'secretary',
    x: 390,
    y: 252,
    width: 131.2,
    height: 84,
    kind: 'office',
    labelEn: 'Secretary room',
    labelFr: 'Secrétariat',
    labelX: 456,
    labelY: 293,
  },
  {
    key: 'director',
    x: 390,
    y: 357,
    width: 240,
    height: 84,
    kind: 'office',
    labelEn: 'Director room',
    labelFr: 'Bureau du directeur',
    labelX: 510,
    labelY: 401,
  },
  {
    key: 'lab-1',
    x: 390,
    y: 441,
    width: 240,
    height: 159,
    kind: 'laboratory',
    labelEn: 'LAB 1',
    labelFr: 'LABO 1',
    labelX: 510,
    labelY: 523,
    zoneCode: 'C-03',
  },
  {
    key: 'hplc',
    x: 390,
    y: 600,
    width: 240,
    height: 85.5,
    kind: 'laboratory',
    labelEn: 'HPLC room',
    labelFr: 'Salle HPLC',
    labelX: 510,
    labelY: 649,
  },
  {
    key: 'lab-2',
    x: 390,
    y: 685.5,
    width: 240,
    height: 165,
    kind: 'laboratory',
    labelEn: 'LAB 2',
    labelFr: 'LABO 2',
    labelX: 510,
    labelY: 770,
    zoneCode: 'C-04',
  },
  {
    key: 'phd-right',
    x: 390,
    y: 850.5,
    width: 240,
    height: 85.5,
    kind: 'office',
    labelEn: 'PhD student room',
    labelFr: 'Bureau doctorant',
    labelX: 510,
    labelY: 899,
  },
  {
    key: 'kitchen',
    x: 390,
    y: 936,
    width: 240,
    height: 90,
    kind: 'storage',
    labelEn: 'Kitchen',
    labelFr: 'Cuisine',
    labelX: 510,
    labelY: 983,
  },
];

/** Wall segments in PDF coordinates, matching the architectural drawing. */
export const FLOOR_PLAN_WALLS = {
  exterior: [
    [52.5, 111],
    [390, 111],
    [390, 168],
    [735, 168],
    [735, 252],
    [521.2, 252],
    [521.2, 336],
    [390, 336],
    [390, 357],
    [630, 357],
    [630, 1026],
    [52.5, 1026],
  ],
  interior: [
    [300, 111, 300, 1026],
    [52.5, 196.5, 300, 196.5],
    [52.5, 316.5, 300, 316.5],
    [52.5, 399, 300, 399],
    [52.5, 561, 300, 561],
    [52.5, 783, 300, 783],
    [52.5, 913.5, 300, 913.5],
    [390, 168, 390, 336],
    [390, 357, 390, 1026],
    [390, 252, 521.2, 252],
    [562.5, 168, 562.5, 252],
    [390, 441, 630, 441],
    [390, 600, 630, 600],
    [390, 685.5, 630, 685.5],
    [390, 850.5, 630, 850.5],
    [390, 936, 630, 936],
  ],
} as const;

export interface FloorPlanDoor {
  orientation: 'vertical' | 'horizontal';
  x: number;
  y: number;
  size: number;
  direction: 'left' | 'right' | 'up' | 'down';
}

/** Door openings, door leaves and 90° swing arcs. */
export const FLOOR_PLAN_DOORS: FloorPlanDoor[] = [
  { orientation: 'vertical', x: 300, y: 131.2, size: 33, direction: 'left' },
  { orientation: 'vertical', x: 300, y: 234, size: 33, direction: 'left' },
  { orientation: 'vertical', x: 300, y: 341.2, size: 33, direction: 'left' },
  { orientation: 'vertical', x: 300, y: 825, size: 33, direction: 'left' },
  { orientation: 'vertical', x: 390, y: 124.5, size: 33, direction: 'right' },
  { orientation: 'vertical', x: 390, y: 192, size: 33, direction: 'right' },
  { orientation: 'vertical', x: 390, y: 381, size: 33, direction: 'right' },
  { orientation: 'vertical', x: 390, y: 466.5, size: 33, direction: 'right' },
  { orientation: 'vertical', x: 390, y: 880.5, size: 33, direction: 'right' },
  { orientation: 'horizontal', x: 174, y: 399, size: 33, direction: 'down' },
  { orientation: 'horizontal', x: 201, y: 783, size: 33, direction: 'down' },
  { orientation: 'horizontal', x: 201, y: 913.5, size: 33, direction: 'down' },
  { orientation: 'horizontal', x: 423.8, y: 336, size: 33, direction: 'up' },
  { orientation: 'horizontal', x: 436.5, y: 600, size: 33, direction: 'down' },
  { orientation: 'horizontal', x: 456, y: 850.5, size: 33, direction: 'down' },
  { orientation: 'horizontal', x: 390, y: 964.5, size: 33, direction: 'down' },
];
