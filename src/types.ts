export type Item = {
  id: string;
  name: string;
  category: string;
  color: string;
  colorHex: string;
  seasons: string[];
  brand: string;
  size: string;
  notes: string;
  image: Blob; // PNG con sfondo trasparente, ritagliato
  w: number;
  h: number;
  createdAt: number;
};

export type Layer = {
  key: string;
  itemId: string;
  x: number; // centro, in unità logiche della tela (600 x 800)
  y: number;
  w: number;
  h: number;
  rotation: number;
  flip: boolean;
  mesh?: number[]; // punti di controllo della piegatura (vedi warp.ts)
};

export type Base = 'photo' | 'mannequin';

export type Pose = {
  armL: number; armR: number;     // apertura del braccio, gradi dalla verticale
  elbowL: number; elbowR: number; // piega del gomito verso il corpo, gradi
  legs: number;                   // apertura delle gambe, gradi
};

export type Outfit = {
  id: string;
  name: string;
  occasion: string;
  base: Base;
  layers: Layer[];
  pose?: Pose;
  preview: Blob;
  createdAt: number;
  updatedAt: number;
};

export type Measurements = {
  height: number;
  shoulders: number;
  bust: number;
  waist: number;
  hips: number;
  inseam: number;
};

export type Settings = {
  categories: string[];
  occasions: string[];
  measurements: Measurements;
  base: Base;
  pose?: Pose;
  photo?: Blob;
};

export const SEASONS = ['Primavera', 'Estate', 'Autunno', 'Inverno'];

export const DEFAULT_SETTINGS: Settings = {
  categories: [
    'Maglie e top',
    'Camicie',
    'Felpe e maglioni',
    'Pantaloni',
    'Gonne',
    'Vestiti',
    'Giacche e cappotti',
    'Scarpe',
    'Borse',
    'Accessori',
  ],
  occasions: ['Tutti i giorni', 'Lavoro', 'Sera', 'Sport', 'Viaggio', 'Cerimonia'],
  measurements: { height: 168, shoulders: 40, bust: 90, waist: 72, hips: 96, inseam: 78 },
  base: 'mannequin',
};

export const STAGE_W = 600;
export const STAGE_H = 800;
