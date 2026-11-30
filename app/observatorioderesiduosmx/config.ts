// Temas, variables y fuentes del Observatorio. Los campos coinciden con los
// atributos que genera scripts/observatorioderesiduosmx/prep_atributos.py.

export const BASE = "/observatorioderesiduosmx";
export const ESTILO_MAPA = "https://tiles.openfreemap.org/styles/positron";

export type Escala = "municipio" | "entidad" | "puntos";

export type Variable = {
  campo: string;
  nombre: string;
};

export type Tema = {
  id: string;
  nombre: string;
  pregunta: string;
  escala: Escala;
  unidad: string;
  // Rampa secuencial de 5 clases, de menor a mayor.
  rampa: string[];
  variables: Variable[];
  fuente: { nombre: string; url: string };
  notas: string[];
};

export const TEMAS: Tema[] = [
  {
    id: "separacion",
    nombre: "Separación en casa",
    pregunta: "¿Qué tanto separan sus residuos los hogares?",
    escala: "municipio",
    unidad: "% de viviendas",
    rampa: ["#e6f2e4", "#b5dbb2", "#74bd7f", "#2f8f5b", "#0d5c3d"],
    variables: [
      { campo: "sep_organica", nombre: "Separan orgánicos e inorgánicos" },
      { campo: "sep_vender", nombre: "Separan cartón, latas o plástico para vender, regalar o reutilizar" },
      { campo: "sep_animales", nombre: "Separan desperdicios para alimentar animales" },
      { campo: "sep_plantas", nombre: "Separan desperdicios para echarlos a las plantas" },
    ],
    fuente: {
      nombre: "Censo de Población y Vivienda 2020, cuestionario ampliado (INEGI)",
      url: "https://www.inegi.org.mx/programas/ccpv/2020/",
    },
    notas: [
      "Estimaciones por muestra: en municipios pequeños el margen de error es amplio.",
    ],
  },
  {
    id: "eliminacion",
    nombre: "Destino de la basura",
    pregunta: "¿Qué hacen los hogares con su basura?",
    escala: "municipio",
    unidad: "% de viviendas",
    rampa: ["#f6ecd9", "#e8c88f", "#d39a4c", "#a8661f", "#6b3b0f"],
    variables: [
      { campo: "elim_camion", nombre: "Se la dan al camión o carrito" },
      { campo: "elim_contenedor", nombre: "La dejan en un contenedor o depósito" },
      { campo: "elim_queman", nombre: "La queman" },
      { campo: "elim_entierran", nombre: "La entierran" },
      { campo: "elim_basurero", nombre: "La llevan al basurero público" },
      { campo: "elim_tiran", nombre: "La tiran en la calle, un baldío, una barranca o un río" },
    ],
    fuente: {
      nombre: "Censo de Población y Vivienda 2020, cuestionario ampliado (INEGI)",
      url: "https://www.inegi.org.mx/programas/ccpv/2020/",
    },
    notas: [
      "Estimaciones por muestra: en municipios pequeños el margen de error es amplio.",
    ],
  },
  {
    id: "servicio",
    nombre: "Calidad del servicio",
    pregunta: "¿Cómo califica la población urbana la recolección?",
    escala: "entidad",
    unidad: "% de la población",
    rampa: ["#e3edf5", "#a9c9e0", "#5f9cc6", "#2b6fa3", "#123f66"],
    variables: [
      { campo: "encig_oportuno", nombre: "La recolección es oportuna" },
      { campo: "encig_sinpropina", nombre: "No les piden cuotas ni propinas" },
      { campo: "encig_separacion", nombre: "Les piden separar la basura" },
      { campo: "encig_satisfecha", nombre: "Están satisfechos o muy satisfechos con el servicio" },
    ],
    fuente: {
      nombre: "Encuesta Nacional de Calidad e Impacto Gubernamental 2023 (INEGI)",
      url: "https://www.inegi.org.mx/programas/encig/2023/",
    },
    notas: [
      "Representativa de la población de 18 años y más en áreas urbanas de 100 mil habitantes y más. Solo hay datos por entidad.",
    ],
  },
  {
    id: "ingresos",
    nombre: "Ingresos municipales",
    pregunta: "¿Cuánto cobran los municipios por limpia y recolección?",
    escala: "municipio",
    unidad: "pesos por habitante",
    rampa: ["#ece8f4", "#c4b8de", "#9581c2", "#6a4f9e", "#3f2a6b"],
    variables: [
      { campo: "ing_pc", nombre: "Ingreso por servicios de limpia y recolección por habitante" },
    ],
    fuente: {
      nombre: "Finanzas Públicas Estatales y Municipales 2022 (INEGI); población del Censo 2020",
      url: "https://www.inegi.org.mx/programas/finanzas/",
    },
    notas: [
      "Solo se colorean los municipios que reportaron ingresos en la partida «Servicios de limpia y recolección de basura».",
    ],
  },
  {
    id: "infraestructura",
    nombre: "Infraestructura",
    pregunta: "¿Dónde está la infraestructura para manejar residuos?",
    escala: "puntos",
    unidad: "sitios",
    rampa: [],
    variables: [],
    fuente: {
      nombre: "Información geoespacial sobre la gestión municipal de los residuos sólidos urbanos 2021 (INEGI)",
      url: "https://www.inegi.org.mx/app/biblioteca/ficha.html?upc=889463858577",
    },
    notas: [
      "Información reportada por las autoridades municipales, sin auditoría: úsala como referencia, no como inventario exacto.",
    ],
  },
];

export type TipoInfra = { id: string; nombre: string; color: string; campo: string };

export const TIPOS_INFRA: TipoInfra[] = [
  { id: "sdf", nombre: "Sitio de disposición final", color: "#b23a2a", campo: "inf_sdf" },
  { id: "et", nombre: "Estación de transferencia", color: "#1e5c8a", campo: "inf_et" },
  { id: "pt", nombre: "Planta de tratamiento", color: "#2f8f5b", campo: "inf_pt" },
  { id: "rec", nombre: "Prestador del servicio de recolección", color: "#c98a1a", campo: "inf_rec" },
];

export function temaPorId(id: string | null | undefined): Tema {
  return TEMAS.find((t) => t.id === id) ?? TEMAS[0];
}
