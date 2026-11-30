"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ExpressionSpecification,
  Map as MapaML,
  MapLayerMouseEvent,
  StyleSpecification,
} from "maplibre-gl";
import { BASE, ESTILO_MAPA, TEMAS, TIPOS_INFRA, temaPorId, type Tema } from "../config";
import { cargarDatos, formato, normalizar, quintiles, valoresDe, type Bbox, type Datos } from "./datos";
import Ficha, { type Seleccion } from "./Ficha";
import Perfil from "./Perfil";
import styles from "../observatorio.module.css";

const MEXICO: Bbox = [-118.4, 14.5, -86.7, 32.7];
const SIN_DATO = "#dcdfd8";

const ESTILO_RESPALDO: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "fondo", type: "background", paint: { "background-color": "#eef1ec" } }],
};

type Hover = { x: number; y: number; titulo: string; detalle: string } | null;

export type VistaInicial = {
  tema?: string;
  variable?: string;
  entidad?: string;
  municipio?: string;
};

function formatearValor(tema: Tema, x: number) {
  return tema.id === "ingresos" ? formato.pesos(x) : formato.pct(x);
}

const fmtCorte = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
function formatearCorte(tema: Tema, x: number) {
  return tema.id === "ingresos" ? formato.pesos(x) : fmtCorte.format(x);
}

type Modo = "mapa" | "perfil";

function expresionColor(campo: string, cortes: number[], rampa: string[], sinDato: string): ExpressionSpecification {
  return [
    "case",
    ["==", ["typeof", ["get", campo]], "number"],
    ["step", ["get", campo], rampa[0], cortes[0], rampa[1], cortes[1], rampa[2], cortes[2], rampa[3], cortes[3], rampa[4]],
    sinDato,
  ];
}

async function estiloBase(): Promise<StyleSpecification | string> {
  // Si el mapa base no responde, el observatorio sigue funcionando sobre un fondo liso.
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch(ESTILO_MAPA, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as StyleSpecification;
  } catch {
    return ESTILO_RESPALDO;
  }
}

export default function Observatorio({ inicial }: { inicial: VistaInicial }) {
  const contenedor = useRef<HTMLDivElement>(null);
  const encuadreHecho = useRef(false);
  const mapaRef = useRef<MapaML | null>(null);
  const [mapaListo, setMapaListo] = useState(false);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modo, setModo] = useState<Modo>(() => (inicial.tema === "perfil" ? "perfil" : "mapa"));
  const [temaId, setTemaId] = useState(() => temaPorId(inicial.tema).id);
  const [campo, setCampo] = useState(() => {
    const t = temaPorId(inicial.tema);
    return (t.variables.find((v) => v.campo === inicial.variable) ?? t.variables[0])?.campo ?? "";
  });
  const [entidad, setEntidad] = useState(inicial.entidad ?? "");
  const [seleccion, setSeleccion] = useState<Seleccion | null>(() =>
    inicial.municipio ? { tipo: "municipio", id: inicial.municipio } : null,
  );
  const [tiposInfra, setTiposInfra] = useState<string[]>(TIPOS_INFRA.map((t) => t.id));
  const [hover, setHover] = useState<Hover>(null);
  const [busqueda, setBusqueda] = useState("");
  // null: sin decidir. En celular se muestra cerrado; en escritorio el panel siempre está visible.
  const [panelAbierto, setPanelAbierto] = useState<boolean | null>(() => (inicial.tema === "perfil" ? true : null));

  const tema = temaPorId(temaId);
  const variable = tema.variables.find((v) => v.campo === campo) ?? tema.variables[0];

  // Referencias para los manejadores de eventos del mapa (evitan cierres obsoletos).
  const estadoRef = useRef({ tema, variable, datos, modo });
  useEffect(() => {
    estadoRef.current = { tema, variable, datos, modo };
  }, [tema, variable, datos, modo]);

  // ── Estado en la URL, para compartir una vista ─────────────
  useEffect(() => {
    const p = new URLSearchParams();
    p.set("tema", modo === "perfil" ? "perfil" : tema.id);
    if (variable && modo === "mapa") p.set("var", variable.campo);
    if (entidad && modo === "mapa") p.set("ent", entidad);
    if (seleccion?.tipo === "municipio") p.set("mun", seleccion.id);
    window.history.replaceState(null, "", `${window.location.pathname}?${p.toString()}`);
  }, [modo, tema.id, variable, entidad, seleccion]);

  // ── Datos ───────────────────────────────────────────────────
  useEffect(() => {
    cargarDatos().then(setDatos).catch((e: Error) => setError(e.message));
  }, []);

  // ── Mapa ────────────────────────────────────────────────────
  useEffect(() => {
    let cancelado = false;
    let mapa: MapaML | null = null;
    (async () => {
      const [maplibre, estilo] = await Promise.all([import("maplibre-gl"), estiloBase()]);
      if (cancelado || !contenedor.current) return;
      maplibre.setWorkerUrl(`${BASE}/maplibre-gl-worker.mjs`);
      mapa = new maplibre.Map({
        container: contenedor.current,
        style: estilo,
        bounds: MEXICO,
        fitBoundsOptions: { padding: 24 },
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        minZoom: 2,
        maxZoom: 13,
      });
      mapa.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      mapa.addControl(new maplibre.ScaleControl({ unit: "metric" }), "bottom-right");
      mapa.touchZoomRotate.disableRotation();
      mapa.on("load", () => {
        if (!cancelado) {
          mapaRef.current = mapa;
          setMapaListo(true);
        }
      });
    })().catch((e: Error) => setError(e.message));
    return () => {
      cancelado = true;
      mapa?.remove();
      mapaRef.current = null;
    };
  }, []);

  // ── Capas (una sola vez, cuando hay mapa y datos) ───────────
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapaListo || !mapa || !datos || mapa.getSource("municipios")) return;

    // Etiquetas del mapa base en español y sin el nombre del país, que tapaba los datos.
    for (const capa of mapa.getStyle().layers) {
      if (capa.type !== "symbol") continue;
      if ("source-layer" in capa && capa["source-layer"] === "place" && /country/i.test(capa.id)) {
        mapa.setLayoutProperty(capa.id, "visibility", "none");
        continue;
      }
      const texto = mapa.getLayoutProperty(capa.id, "text-field");
      if (texto && /name/.test(JSON.stringify(texto))) {
        mapa.setLayoutProperty(capa.id, "text-field", ["coalesce", ["get", "name:es"], ["get", "name"]]);
      }
    }

    const primeraEtiqueta = mapa.getStyle().layers.find((l) => l.type === "symbol")?.id;
    const antes = primeraEtiqueta;

    mapa.addSource("municipios", { type: "geojson", data: datos.municipios, promoteId: "CVEGEO" });
    mapa.addSource("entidades", { type: "geojson", data: datos.entidades, promoteId: "CVE_ENT" });
    mapa.addSource("infra", { type: "geojson", data: datos.infraestructura });

    const opacidad: ExpressionSpecification = ["case", ["boolean", ["feature-state", "hover"], false], 1, 0.82];

    mapa.addLayer({ id: "mun-relleno", type: "fill", source: "municipios", paint: { "fill-color": SIN_DATO, "fill-opacity": opacidad } }, antes);
    mapa.addLayer({ id: "ent-relleno", type: "fill", source: "entidades", layout: { visibility: "none" }, paint: { "fill-color": SIN_DATO, "fill-opacity": opacidad } }, antes);
    mapa.addLayer({
      id: "ent-velo",
      type: "fill",
      source: "entidades",
      layout: { visibility: "none" },
      paint: { "fill-color": "#f4f6f3", "fill-opacity": 0.78 },
    }, antes);
    mapa.addLayer({
      id: "mun-borde",
      type: "line",
      source: "municipios",
      paint: {
        "line-color": "#1d2733",
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 3, 0.08, 7, 0.3],
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.2, 8, 0.8],
      },
    }, antes);
    mapa.addLayer({
      id: "ent-borde",
      type: "line",
      source: "entidades",
      paint: { "line-color": "#1d2733", "line-opacity": 0.55, "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 8, 1.6] },
    }, antes);
    mapa.addLayer({
      id: "mun-seleccion",
      type: "line",
      source: "municipios",
      filter: ["==", ["get", "CVEGEO"], ""],
      paint: { "line-color": "#1d2733", "line-width": 3 },
    });
    mapa.addLayer({
      id: "ent-seleccion",
      type: "line",
      source: "entidades",
      filter: ["==", ["get", "CVE_ENT"], ""],
      paint: { "line-color": "#1d2733", "line-width": 3 },
    });
    mapa.addLayer({
      id: "infra-puntos",
      type: "circle",
      source: "infra",
      layout: { visibility: "none" },
      paint: {
        "circle-color": ["match", ["get", "tipo"], ...TIPOS_INFRA.flatMap((t) => [t.id, t.color]), "#666"] as unknown as ExpressionSpecification,
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 2.2, 7, 4, 11, 7],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 3, 0.4, 8, 1.2],
        "circle-opacity": 0.92,
      },
    });

    // Hover
    let hoverId: { source: string; id: string | number } | null = null;
    const limpiarHover = () => {
      if (hoverId) mapa.setFeatureState(hoverId, { hover: false });
      hoverId = null;
      setHover(null);
      mapa.getCanvas().style.cursor = "";
    };
    const alMover = (fuente: "municipios" | "entidades") => (e: MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f || f.id === undefined) return limpiarHover();
      if (hoverId?.id !== f.id) {
        if (hoverId) mapa.setFeatureState(hoverId, { hover: false });
        hoverId = { source: fuente, id: f.id };
        mapa.setFeatureState(hoverId, { hover: true });
      }
      mapa.getCanvas().style.cursor = "pointer";
      const { tema: t, variable: v, datos: d, modo: m } = estadoRef.current;
      const p = f.properties as Record<string, unknown>;
      const nombre = String(p.nombre ?? "");
      const titulo = fuente === "municipios" ? `${nombre}, ${d?.nombreEntidad.get(String(p.CVE_ENT)) ?? ""}` : nombre;
      let detalle = "";
      if (m === "perfil") {
        detalle = "Clic para ver su perfil";
      } else if (t.escala === "puntos") {
        const n = TIPOS_INFRA.reduce((s, ti) => s + (Number(p[ti.campo]) || 0), 0);
        detalle = n === 1 ? "1 sitio reportado" : `${n} sitios reportados`;
      } else if (v) {
        const x = p[v.campo];
        detalle = typeof x === "number" ? formatearValor(t, x) : t.id === "ingresos" ? "No reportó ingresos" : "Sin dato";
      }
      setHover({ x: e.point.x, y: e.point.y, titulo, detalle });
    };
    mapa.on("mousemove", "mun-relleno", alMover("municipios"));
    mapa.on("mousemove", "ent-relleno", alMover("entidades"));
    mapa.on("mouseleave", "mun-relleno", limpiarHover);
    mapa.on("mouseleave", "ent-relleno", limpiarHover);

    mapa.on("mouseenter", "infra-puntos", () => (mapa.getCanvas().style.cursor = "pointer"));
    mapa.on("mouseleave", "infra-puntos", () => (mapa.getCanvas().style.cursor = ""));

    // Clic: el punto de infraestructura tiene prioridad sobre el polígono de abajo.
    mapa.on("click", (e) => {
      const capas = ["infra-puntos", "mun-relleno", "ent-relleno"].filter(
        (id) => mapa.getLayoutProperty(id, "visibility") !== "none",
      );
      const f = mapa.queryRenderedFeatures(e.point, { layers: capas })[0];
      if (!f) return setSeleccion(null);
      const p = f.properties as Record<string, string>;
      if (f.layer.id === "infra-puntos") setSeleccion({ tipo: "infra", props: { tipo: p.tipo, nombre: p.nombre, municipio: p.municipio, entidad: p.entidad } });
      else if (f.layer.id === "mun-relleno") {
        setSeleccion({ tipo: "municipio", id: p.CVEGEO });
        if (estadoRef.current.modo === "perfil") setPanelAbierto(true);
      }
      else setSeleccion({ tipo: "entidad", id: p.CVE_ENT });
    });

  }, [mapaListo, datos]);

  // ── Simbología según tema y variable ───────────────────────
  const cortes = useMemo(() => {
    if (!datos || !variable) return null;
    const features = tema.escala === "entidad" ? datos.entidades.features : datos.municipios.features;
    return quintiles(valoresDe(features, variable.campo));
  }, [datos, tema.escala, variable]);

  const clases = useMemo(() => {
    if (!datos || !variable || !cortes) return null;
    const features = tema.escala === "entidad" ? datos.entidades.features : datos.municipios.features;
    const conteo = [0, 0, 0, 0, 0];
    let sinDato = 0;
    let min = Infinity;
    let max = -Infinity;
    for (const f of features) {
      const x = f.properties[variable.campo];
      if (typeof x !== "number") {
        sinDato++;
        continue;
      }
      min = Math.min(min, x);
      max = Math.max(max, x);
      let k = 0;
      while (k < 4 && x >= cortes[k]) k++;
      conteo[k]++;
    }
    const limites = [min, ...cortes, max];
    return { conteo, sinDato, limites };
  }, [datos, variable, cortes, tema.escala]);

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !mapa.getLayer("mun-relleno")) return;
    if (modo === "perfil") {
      mapa.setLayoutProperty("ent-relleno", "visibility", "none");
      mapa.setLayoutProperty("infra-puntos", "visibility", "none");
      mapa.setLayoutProperty("mun-relleno", "visibility", "visible");
      mapa.setLayoutProperty("mun-borde", "visibility", "visible");
      mapa.setPaintProperty("mun-relleno", "fill-color", "#dfe5dc");
      return;
    }
    const esPuntos = tema.escala === "puntos";
    const esEntidad = tema.escala === "entidad";
    mapa.setLayoutProperty("ent-relleno", "visibility", esEntidad ? "visible" : "none");
    mapa.setLayoutProperty("mun-relleno", "visibility", esEntidad ? "none" : "visible");
    mapa.setLayoutProperty("infra-puntos", "visibility", esPuntos ? "visible" : "none");
    mapa.setLayoutProperty("mun-borde", "visibility", esEntidad ? "none" : "visible");
    if (esPuntos) {
      mapa.setPaintProperty("mun-relleno", "fill-color", "rgba(0,0,0,0)");
    } else if (variable && cortes) {
      const capa = esEntidad ? "ent-relleno" : "mun-relleno";
      const sinDato = tema.id === "ingresos" ? "#e9ebe6" : SIN_DATO;
      mapa.setPaintProperty(capa, "fill-color", expresionColor(variable.campo, cortes, tema.rampa, sinDato));
    }
  }, [mapaListo, datos, modo, tema, variable, cortes]);

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !datos || !mapa.getLayer("infra-puntos")) return;
    const porTipo: ExpressionSpecification = ["in", ["get", "tipo"], ["literal", tiposInfra]];
    const nombre = entidad ? datos.nombreEntidad.get(entidad) : undefined;
    mapa.setFilter("infra-puntos", nombre ? ["all", porTipo, ["==", ["get", "entidad"], nombre]] : porTipo);
  }, [mapaListo, datos, tiposInfra, entidad]);

  // ── Entidad: velo sobre el resto del país y encuadre ───────
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !datos || !mapa.getLayer("ent-velo")) return;
    mapa.setLayoutProperty("ent-velo", "visibility", entidad ? "visible" : "none");
    mapa.setFilter("ent-velo", ["!=", ["get", "CVE_ENT"], entidad]);
    // En la primera carga, si la URL trae un municipio, se encuadra ese municipio.
    const munInicial = !encuadreHecho.current && inicial.municipio ? datos.bboxMunicipio.get(inicial.municipio) : undefined;
    encuadreHecho.current = true;
    if (munInicial) {
      mapa.fitBounds(munInicial, { padding: rellenoMapa(inicial.tema !== "perfil"), maxZoom: 9, duration: 0 });
      return;
    }
    const b = entidad ? datos.bboxEntidad.get(entidad) : MEXICO;
    if (b) mapa.fitBounds(b, { padding: rellenoMapa(), duration: 900 });
  }, [mapaListo, datos, entidad, inicial.municipio, inicial.tema]);

  // ── Selección: contorno en el mapa ──────────────────────────
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !mapa.getLayer("mun-seleccion")) return;
    mapa.setFilter("mun-seleccion", ["==", ["get", "CVEGEO"], seleccion?.tipo === "municipio" ? seleccion.id : ""]);
    mapa.setFilter("ent-seleccion", ["==", ["get", "CVE_ENT"], seleccion?.tipo === "entidad" ? seleccion.id : ""]);
  }, [mapaListo, datos, seleccion]);

  const irAMunicipio = useCallback(
    (cve: string) => {
      const b = datos?.bboxMunicipio.get(cve);
      if (b && mapaRef.current) mapaRef.current.fitBounds(b, { padding: rellenoMapa(modo === "mapa"), maxZoom: 9, duration: 900 });
      setSeleccion({ tipo: "municipio", id: cve });
      setBusqueda("");
    },
    [datos, modo],
  );

  const abrirPerfil = useCallback((cve: string) => {
    setModo("perfil");
    setSeleccion({ tipo: "municipio", id: cve });
    setPanelAbierto(true);
  }, []);

  const resultados = useMemo(() => {
    const q = normalizar(busqueda);
    if (!datos || q.length < 2) return [];
    const out: { cve: string; nombre: string; entidad: string }[] = [];
    for (const f of datos.municipios.features) {
      if (normalizar(f.properties.nombre).includes(q)) {
        out.push({ cve: f.properties.CVEGEO, nombre: f.properties.nombre, entidad: datos.nombreEntidad.get(f.properties.CVE_ENT) ?? "" });
        if (out.length >= 8) break;
      }
    }
    return out;
  }, [busqueda, datos]);

  const cambiarTema = (t: Tema) => {
    setModo("mapa");
    setTemaId(t.id);
    setCampo(t.variables[0]?.campo ?? "");
    if (t.escala !== "entidad" && seleccion?.tipo === "entidad") setSeleccion(null);
    if (t.escala !== "puntos" && seleccion?.tipo === "infra") setSeleccion(null);
  };

  const entidadesOrdenadas = useMemo(
    () => (datos ? [...datos.nombreEntidad.entries()].sort((a, b) => a[1].localeCompare(b[1], "es")) : []),
    [datos],
  );

  const conteoInfra = useMemo(() => {
    const c: Record<string, number> = {};
    datos?.infraestructura.features.forEach((f) => {
      if (entidad && datos.nombreEntidad.get(entidad) !== f.properties.entidad) return;
      c[f.properties.tipo] = (c[f.properties.tipo] ?? 0) + 1;
    });
    return c;
  }, [datos, entidad]);

  const buscador = (
    <div className={styles.bloqueBuscar}>
    <label className={styles.etiqueta} htmlFor="buscar">Buscar municipio</label>
    <div className={styles.buscador}>
      <input
        id="buscar"
        className={styles.campo}
        type="search"
        autoComplete="off"
        placeholder="Por ejemplo, Xalapa"
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && resultados[0]) irAMunicipio(resultados[0].cve);
        }}
      />
      {resultados.length > 0 && (
        <ul className={styles.resultados} role="listbox" aria-label="Municipios encontrados">
          {resultados.map((r) => (
            <li key={r.cve}>
              <button type="button" onClick={() => irAMunicipio(r.cve)}>
                {r.nombre}
                <span>{r.entidad}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {busqueda.length >= 2 && resultados.length === 0 && datos && (
        <p className={styles.vacio}>Ningún municipio coincide con «{busqueda}».</p>
      )}
    </div>
    </div>
  );

  return (
    <div className={styles.app} data-tema={modo === "perfil" ? "perfil" : tema.id} data-modo={modo}>
      <header className={styles.navbar}>
        <h1 className={styles.marca}>
          <span className={styles.marcaLarga}>Observatorio de la gestión de residuos sólidos en México</span>
          <span className={styles.marcaCorta} aria-hidden="true">Observatorio de residuos</span>
        </h1>
        <nav className={styles.pestanas} aria-label="Temas">
          {TEMAS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={styles.pestana}
              data-tema={t.id}
              aria-pressed={modo === "mapa" && t.id === tema.id}
              onClick={() => cambiarTema(t)}
            >
              <span className={styles.temaMuestra} aria-hidden="true" />
              {t.nombre}
            </button>
          ))}
          <button
            type="button"
            className={`${styles.pestana} ${styles.pestanaPerfil}`}
            data-tema="perfil"
            aria-pressed={modo === "perfil"}
            onClick={() => {
              setModo("perfil");
              setPanelAbierto(true);
            }}
          >
            <span className={styles.iconoPerfil} aria-hidden="true" />
            Perfil municipal
          </button>
        </nav>
      </header>

      <aside className={styles.panel} data-abierto={panelAbierto === true}>
        <button
          type="button"
          className={styles.asa}
          onClick={() => setPanelAbierto((a) => !a)}
          aria-expanded={panelAbierto === true}
          aria-controls="panel-contenido"
        >
          <span className={styles.asaBarra} aria-hidden="true" />
          {panelAbierto ? "Ocultar" : modo === "perfil" ? "Perfil municipal" : variable?.nombre ?? "Tipos de sitio"}
        </button>

        <div id="panel-contenido" className={styles.panelContenido}>
          {modo === "perfil" ? (
            datos ? (
              <Perfil datos={datos} cve={seleccion?.tipo === "municipio" ? seleccion.id : null} buscador={buscador} />
            ) : (
              <p className={styles.nota}>Cargando datos…</p>
            )
          ) : (
          <>
          <section className={styles.bloque} aria-labelledby="pregunta">
            <h2 id="pregunta" className={styles.pregunta}>{tema.pregunta}</h2>

            {tema.variables.length > 1 && (
              <fieldset className={styles.variables}>
                <legend className={styles.oculto}>Variable</legend>
                {tema.variables.map((v) => (
                  <label key={v.campo} className={styles.variable}>
                    <input
                      type="radio"
                      name="variable"
                      value={v.campo}
                      checked={v.campo === variable?.campo}
                      onChange={() => setCampo(v.campo)}
                    />
                    <span>{v.nombre}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {tema.variables.length === 1 && <p className={styles.variableUnica}>{tema.variables[0].nombre}</p>}

            {tema.escala === "puntos" && (
              <fieldset className={styles.variables}>
                <legend className={styles.oculto}>Tipos de infraestructura</legend>
                {TIPOS_INFRA.map((t) => (
                  <label key={t.id} className={styles.variable}>
                    <input
                      type="checkbox"
                      checked={tiposInfra.includes(t.id)}
                      onChange={(e) =>
                        setTiposInfra((prev) => (e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id)))
                      }
                    />
                    <span className={styles.punto} style={{ background: t.color }} aria-hidden="true" />
                    <span className={styles.infraNombre}>{t.nombre}</span>
                    <span className={styles.cifra}>{formato.entero(conteoInfra[t.id] ?? 0)}</span>
                  </label>
                ))}
              </fieldset>
            )}

          </section>

          <section className={styles.bloque}>
            <label className={styles.etiqueta} htmlFor="entidad">Entidad</label>
            <select id="entidad" className={styles.campo} value={entidad} onChange={(e) => setEntidad(e.target.value)}>
              <option value="">Todo el país</option>
              {entidadesOrdenadas.map(([cve, nombre]) => (
                <option key={cve} value={cve}>{nombre}</option>
              ))}
            </select>

            {buscador}
          </section>

          <footer className={styles.fuente}>
            <p>
              Fuente:{" "}
              <a href={tema.fuente.url} target="_blank" rel="noopener noreferrer">{tema.fuente.nombre}</a>.
            </p>
            {tema.notas.map((n) => <p key={n}>{n}</p>)}
            <p className={styles.credito}>
              Desarrollado por <Link href="/">Sergio López Olvera</Link>.
            </p>
          </footer>
          </>
          )}
        </div>
      </aside>

      <main className={styles.mapaZona}>
        <div ref={contenedor} className={styles.mapa} role="region" aria-label={`Mapa: ${tema.nombre}`} />
        {!datos && !error && <p className={styles.estado}>Cargando datos de 2,475 municipios…</p>}
        {error && (
          <p className={styles.estado} role="alert">
            No se pudieron cargar los datos ({error}). Recarga la página para intentarlo de nuevo.
          </p>
        )}
        {hover && (
          <div className={styles.tooltip} style={{ transform: `translate(${hover.x + 14}px, ${hover.y + 14}px)` }} aria-hidden="true">
            <strong>{hover.titulo}</strong>
            <span>{hover.detalle}</span>
          </div>
        )}
        {datos && modo === "mapa" && (
          <div className={styles.leyendaMapa}>
            <p className={styles.leyendaVariable}>{variable?.nombre ?? "Infraestructura reportada"}</p>
            {tema.escala !== "puntos" && clases ? (
              <>
                <p className={styles.leyendaUnidad}>
                  {tema.unidad}, quintiles {tema.escala === "entidad" ? "entre entidades" : "nacionales"}
                </p>
                <div className={styles.rampa} aria-hidden="true">
                  {tema.rampa.map((c) => <span key={c} style={{ background: c }} />)}
                </div>
                <div className={styles.cortes}>
                  {clases.limites.map((l, i) => (
                    <span key={i} style={{ left: `${i * 20}%` }} data-extremo={i === 0 ? "inicio" : i === 5 ? "fin" : undefined}>
                      {formatearCorte(tema, l)}
                    </span>
                  ))}
                </div>
                {clases.sinDato > 0 && (
                  <p className={styles.leyendaSinDato}>
                    <span style={{ background: tema.id === "ingresos" ? "#e9ebe6" : SIN_DATO }} aria-hidden="true" />
                    {tema.id === "ingresos" ? "No reportó ingresos" : "Sin dato"}: {formato.entero(clases.sinDato)} municipios
                  </p>
                )}
              </>
            ) : (
              <ul className={styles.leyendaPuntos}>
                {TIPOS_INFRA.filter((t) => tiposInfra.includes(t.id)).map((t) => (
                  <li key={t.id}>
                    <span className={styles.punto} style={{ background: t.color }} aria-hidden="true" />
                    {t.nombre}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {datos && seleccion && modo === "mapa" && (
          <Ficha
            datos={datos}
            seleccion={seleccion}
            campoActivo={tema.escala === "puntos" ? null : variable?.campo ?? null}
            onCerrar={() => setSeleccion(null)}
            onPerfil={abrirPerfil}
          />
        )}
      </main>
    </div>
  );
}

// Margen para encuadrar sin que la ficha (a la derecha, o abajo en celular) tape el área.
function rellenoMapa(conFicha = false) {
  if (typeof window === "undefined") return 40;
  if (window.matchMedia("(max-width: 760px)").matches) {
    return { top: 30, bottom: conFicha ? Math.round(window.innerHeight * 0.62) : 90, left: 20, right: 20 };
  }
  return { top: 40, bottom: 40, left: 40, right: conFicha ? 420 : 60 };
}
