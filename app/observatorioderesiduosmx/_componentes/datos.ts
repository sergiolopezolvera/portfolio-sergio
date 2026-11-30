import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, FeatureCollection, Geometry, Point, Position } from "geojson";
import { BASE } from "../config";

export type Bbox = [number, number, number, number];

export type PropsMunicipio = {
  CVEGEO: string;
  CVE_ENT: string;
  nombre: string;
  pob?: number | null;
  ing_total?: number | null;
  [campo: string]: string | number | null | undefined;
};

export type PropsEntidad = {
  CVE_ENT: string;
  nombre: string;
  [campo: string]: string | number | null | undefined;
};

export type PropsInfra = {
  CVEGEO?: string;
  tipo: string;
  nombre: string;
  municipio: string;
  entidad: string;
};

export type Resumen = {
  pob_nacional: number;
  encig: Record<string, number>;
  ing_total_reportado: number;
  ing_pc_municipios_que_reportan: number;
  municipios_con_ingreso: number;
};

export type Datos = {
  municipios: FeatureCollection<Geometry, PropsMunicipio>;
  entidades: FeatureCollection<Geometry, PropsEntidad>;
  infraestructura: FeatureCollection<Point, PropsInfra>;
  resumen: Resumen;
  bboxMunicipio: Map<string, Bbox>;
  bboxEntidad: Map<string, Bbox>;
  nombreEntidad: Map<string, string>;
};

async function json<T>(ruta: string): Promise<T> {
  const r = await fetch(`${BASE}/data/${ruta}`);
  if (!r.ok) throw new Error(`No se pudo cargar ${ruta} (${r.status})`);
  return r.json() as Promise<T>;
}

function extender(b: Bbox, p: Position) {
  if (p[0] < b[0]) b[0] = p[0];
  if (p[1] < b[1]) b[1] = p[1];
  if (p[0] > b[2]) b[2] = p[0];
  if (p[1] > b[3]) b[3] = p[1];
}

export function bboxDe(g: Geometry): Bbox {
  const b: Bbox = [Infinity, Infinity, -Infinity, -Infinity];
  const recorrer = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === "number") extender(b, c as Position);
    else if (Array.isArray(c)) c.forEach(recorrer);
  };
  if ("coordinates" in g) recorrer(g.coordinates);
  return b;
}

export async function cargarDatos(): Promise<Datos> {
  const [topoMun, topoEnt, infraestructura, resumen] = await Promise.all([
    json<Topology<{ municipios: GeometryCollection<PropsMunicipio> }>>("municipios.topojson"),
    json<Topology<{ entidades: GeometryCollection<PropsEntidad> }>>("entidades.topojson"),
    json<FeatureCollection<Point, PropsInfra>>("infraestructura.geojson"),
    json<Resumen>("resumen_nacional.json"),
  ]);

  const municipios = feature(topoMun, topoMun.objects.municipios) as FeatureCollection<Geometry, PropsMunicipio>;
  const entidades = feature(topoEnt, topoEnt.objects.entidades) as FeatureCollection<Geometry, PropsEntidad>;

  const bboxMunicipio = new Map<string, Bbox>();
  municipios.features.forEach((f) => bboxMunicipio.set(f.properties.CVEGEO, bboxDe(f.geometry)));
  const bboxEntidad = new Map<string, Bbox>();
  const nombreEntidad = new Map<string, string>();
  entidades.features.forEach((f) => {
    bboxEntidad.set(f.properties.CVE_ENT, bboxDe(f.geometry));
    nombreEntidad.set(f.properties.CVE_ENT, f.properties.nombre);
  });

  return { municipios, entidades, infraestructura, resumen, bboxMunicipio, bboxEntidad, nombreEntidad };
}

/** Cortes por quintiles (4 umbrales) sobre los valores no nulos. */
export function quintiles(valores: number[]): number[] {
  const v = valores.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return [0, 0, 0, 0];
  const q = (p: number) => {
    const i = (v.length - 1) * p;
    const lo = Math.floor(i);
    const hi = Math.ceil(i);
    return v[lo] + (v[hi] - v[lo]) * (i - lo);
  };
  const cortes = [0.2, 0.4, 0.6, 0.8].map(q);
  // Evita umbrales repetidos (p. ej. muchas viviendas en 0 %) para que la
  // expresión `step` de MapLibre reciba valores estrictamente crecientes.
  for (let i = 1; i < cortes.length; i++) {
    if (cortes[i] <= cortes[i - 1]) cortes[i] = cortes[i - 1] + 1e-6;
  }
  return cortes;
}

export function valoresDe<P extends Record<string, unknown>>(features: Feature<Geometry, P>[], campo: string): number[] {
  const out: number[] = [];
  for (const f of features) {
    const x = f.properties[campo];
    if (typeof x === "number") out.push(x);
  }
  return out;
}

export function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

const fmtPct = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const fmtPesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 2, minimumFractionDigits: 2 });
const fmtPesosEnteros = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
const fmtEntero = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });

export const formato = {
  pct: (x: number) => `${fmtPct.format(x)} %`,
  pesos: (x: number) => fmtPesos.format(x),
  pesosEnteros: (x: number) => fmtPesosEnteros.format(x),
  entero: (x: number) => fmtEntero.format(x),
};
