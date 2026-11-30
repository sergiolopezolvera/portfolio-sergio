"use client";

import { useMemo, useState } from "react";
import { TEMAS, TIPOS_INFRA } from "../config";
import { formato, type Datos } from "./datos";
import { COLOR_DESTINO } from "./Ficha";
import styles from "../observatorio.module.css";

type Props = {
  datos: Datos;
  cve: string | null;
  buscador: React.ReactNode;
};

const temaSeparacion = TEMAS.find((t) => t.id === "separacion")!;
const temaDestino = TEMAS.find((t) => t.id === "eliminacion")!;
const temaServicio = TEMAS.find((t) => t.id === "servicio")!;
const CAMPOS_MUNICIPALES = [...temaDestino.variables, ...temaSeparacion.variables].map((v) => v.campo).concat("ing_pc");

function num(x: unknown): number | null {
  return typeof x === "number" && Number.isFinite(x) ? x : null;
}

function mediana(v: number[]): number | null {
  if (v.length === 0) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

type Estadisticas = {
  nacional: Map<string, number[]>;
  porEntidad: Map<string, Map<string, number[]>>;
};

function calcular(datos: Datos): Estadisticas {
  const nacional = new Map<string, number[]>();
  const porEntidad = new Map<string, Map<string, number[]>>();
  for (const campo of CAMPOS_MUNICIPALES) nacional.set(campo, []);
  for (const f of datos.municipios.features) {
    const ent = f.properties.CVE_ENT;
    if (!porEntidad.has(ent)) porEntidad.set(ent, new Map(CAMPOS_MUNICIPALES.map((c) => [c, []])));
    for (const campo of CAMPOS_MUNICIPALES) {
      const x = num(f.properties[campo]);
      if (x === null) continue;
      nacional.get(campo)!.push(x);
      porEntidad.get(ent)!.get(campo)!.push(x);
    }
  }
  const ordenar = (m: Map<string, number[]>) => m.forEach((v) => v.sort((a, b) => a - b));
  ordenar(nacional);
  porEntidad.forEach(ordenar);
  return { nacional, porEntidad };
}

function percentil(ordenados: number[], x: number) {
  let menores = 0;
  for (const v of ordenados) if (v < x) menores++;
  return Math.round((menores / ordenados.length) * 100);
}

/** Punto del municipio sobre una línea, con las medianas estatal y nacional como marcas. */
function Comparacion({
  nombre,
  valor,
  estado,
  pais,
  max,
  fmt,
  color,
  etiquetaPais = "Mediana nacional",
}: {
  etiquetaPais?: string;
  nombre: string;
  valor: number | null;
  estado: number | null;
  pais: number | null;
  max: number;
  fmt: (x: number) => string;
  color?: string;
}) {
  const pos = (x: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
  return (
    <li className={styles.comparacion}>
      <div className={styles.comparacionCabeza}>
        <span className={styles.filaNombre}>
          {color && <span className={styles.punto} style={{ background: color }} aria-hidden="true" />}
          {nombre}
        </span>
        <span className={styles.comparacionValor}>{valor === null ? "Sin dato" : fmt(valor)}</span>
      </div>
      <div className={styles.linea} aria-hidden="true">
        {pais !== null && <span className={styles.marcaPais} style={{ left: pos(pais) }} />}
        {estado !== null && <span className={styles.marcaEstado} style={{ left: pos(estado) }} />}
        {valor !== null && <span className={styles.marcaMunicipio} style={{ left: pos(valor) }} />}
      </div>
      <p className={styles.comparacionPie}>
        {estado !== null && <>Mediana estatal {fmt(estado)}. </>}
        {pais !== null && <>{etiquetaPais} {fmt(pais)}.</>}
      </p>
    </li>
  );
}

function ClaveComparacion({ conEstado = true, punto = "Este municipio" }: { conEstado?: boolean; punto?: string }) {
  return (
    <p className={styles.clave}>
      <span><span className={styles.claveMunicipio} aria-hidden="true" /> {punto}</span>
      {conEstado && <span><span className={styles.claveEstado} aria-hidden="true" /> Mediana estatal</span>}
      <span><span className={styles.clavePais} aria-hidden="true" /> {conEstado ? "Mediana nacional" : "Nacional"}</span>
    </p>
  );
}

export default function Perfil({ datos, cve, buscador }: Props) {
  const stats = useMemo(() => calcular(datos), [datos]);
  const [copiado, setCopiado] = useState(false);

  const f = cve ? datos.municipios.features.find((x) => x.properties.CVEGEO === cve) : undefined;

  if (!f) {
    return (
      <div className={styles.perfil}>
        <h2 className={styles.pregunta}>Perfil municipal</h2>
        <p className={styles.perfilIntro}>
          Todos los indicadores de un municipio en una sola vista, comparados con la mediana de su estado y la del país.
        </p>
        {buscador}
        <p className={styles.nota}>También puedes hacer clic en cualquier municipio del mapa.</p>
      </div>
    );
  }

  const p = f.properties;
  const nombreEnt = datos.nombreEntidad.get(p.CVE_ENT) ?? "";
  const ent = datos.entidades.features.find((x) => x.properties.CVE_ENT === p.CVE_ENT);
  const delEstado = stats.porEntidad.get(p.CVE_ENT);
  const med = (campo: string) => ({
    estado: mediana(delEstado?.get(campo) ?? []),
    pais: mediana(stats.nacional.get(campo) ?? []),
  });
  const destinos = temaDestino.variables.map((v) => ({ ...v, valor: num(p[v.campo]) }));
  const hayCenso = destinos.some((d) => d.valor !== null);
  const pob = num(p.pob);
  const ingPc = num(p.ing_pc);
  const ingTotal = num(p.ing_total);
  const ingresos = stats.nacional.get("ing_pc") ?? [];
  // La escala de ingresos se corta en el percentil 95 para que los extremos no aplasten al resto.
  const maxIngreso = ingresos.length ? ingresos[Math.floor(ingresos.length * 0.95)] : 1;
  const sitios = datos.infraestructura.features.filter((x) => x.properties.CVEGEO === p.CVEGEO);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };

  return (
    <article className={styles.perfil} aria-labelledby="perfil-titulo">
      <div className={styles.perfilBuscar}>{buscador}</div>

      <header className={styles.perfilCabecera}>
        <p className={styles.soloImpresion}>
          Observatorio de la gestión de residuos sólidos en México
          <br />
          sergiolopezolvera.com/observatorioderesiduosmx
        </p>
        <p className={styles.perfilEntidad}>{nombreEnt}</p>
        <h2 id="perfil-titulo" className={styles.perfilTitulo}>{p.nombre}</h2>
        <p className={styles.perfilDatos}>
          {pob !== null && <span>{formato.entero(pob)} habitantes en 2020</span>}
          <span>Clave INEGI {p.CVEGEO}</span>
        </p>
        <div className={styles.perfilAcciones}>
          <button type="button" className={styles.boton} onClick={() => window.print()}>Imprimir perfil</button>
          <button type="button" className={styles.boton} onClick={copiar}>{copiado ? "Enlace copiado" : "Copiar enlace"}</button>
        </div>
      </header>

      <section className={styles.perfilSeccion}>
        <h3 className={styles.perfilSubtitulo}>Destino de la basura</h3>
        <p className={styles.perfilFuente}>% de viviendas, Censo 2020</p>
        {hayCenso ? (
          <>
            <div className={styles.apilada} role="img" aria-label={destinos.map((d) => `${d.nombre}: ${d.valor === null ? "sin dato" : formato.pct(d.valor)}`).join("; ")}>
              {destinos.map((d) => (d.valor ? <span key={d.campo} style={{ width: `${d.valor}%`, background: COLOR_DESTINO[d.campo] }} /> : null))}
            </div>
            <ClaveComparacion />
            <ul className={styles.comparaciones}>
              {destinos.map((d) => (
                <Comparacion key={d.campo} nombre={d.nombre} valor={d.valor} {...med(d.campo)} max={100} fmt={formato.pct} color={COLOR_DESTINO[d.campo]} />
              ))}
            </ul>
          </>
        ) : (
          <p className={styles.nota}>El censo no publicó datos para este municipio.</p>
        )}
      </section>

      {hayCenso && (
        <section className={styles.perfilSeccion}>
          <h3 className={styles.perfilSubtitulo}>Separación en casa</h3>
          <p className={styles.perfilFuente}>% de viviendas, Censo 2020</p>
          <ul className={styles.comparaciones}>
            {temaSeparacion.variables.map((v) => (
              <Comparacion key={v.campo} nombre={v.nombre} valor={num(p[v.campo])} {...med(v.campo)} max={100} fmt={formato.pct} />
            ))}
          </ul>
          <p className={styles.nota}>Estimaciones por muestra: en municipios pequeños el margen de error es amplio.</p>
        </section>
      )}

      <section className={styles.perfilSeccion}>
        <h3 className={styles.perfilSubtitulo}>Ingresos por limpia y recolección</h3>
        <p className={styles.perfilFuente}>Finanzas Públicas Municipales 2022</p>
        {ingTotal !== null ? (
          <>
            <p className={styles.cifras}>
              <span><strong>{formato.pesosEnteros(ingTotal)}</strong> en el año</span>
              {ingPc !== null && <span><strong>{formato.pesos(ingPc)}</strong> por habitante</span>}
            </p>
            {ingPc !== null && (
              <ul className={styles.comparaciones}>
                <Comparacion nombre="Por habitante, frente a los municipios que reportan" valor={ingPc} {...med("ing_pc")} max={maxIngreso} fmt={formato.pesos} />
              </ul>
            )}
            {ingPc !== null && (
              <p className={styles.nota}>
                Cobra más por habitante que el {percentil(ingresos, ingPc)} % de los {formato.entero(ingresos.length)} municipios que reportaron este ingreso.
              </p>
            )}
          </>
        ) : (
          <p className={styles.nota}>
            No reportó ingresos por servicios de limpia y recolección. Solo {formato.entero(ingresos.length)} de los 2,475 municipios lo hicieron.
          </p>
        )}
      </section>

      <section className={styles.perfilSeccion}>
        <h3 className={styles.perfilSubtitulo}>Infraestructura reportada</h3>
        <p className={styles.perfilFuente}>Censo Nacional de Gobiernos Municipales 2021</p>
        {sitios.length > 0 ? (
          <div className={styles.sitios}>
            {TIPOS_INFRA.map((t) => {
              const deTipo = sitios.filter((s) => s.properties.tipo === t.id);
              if (deTipo.length === 0) return null;
              return (
                <div key={t.id}>
                  <h4 className={styles.sitiosTipo}>
                    <span className={styles.punto} style={{ background: t.color }} aria-hidden="true" />
                    {t.nombre}
                    <span className={styles.cifra}>{deTipo.length}</span>
                  </h4>
                  <ul>
                    {deTipo.map((s, i) => <li key={i}>{s.properties.nombre || "Sin nombre"}</li>)}
                  </ul>
                </div>
              );
            })}
          </div>
        ) : (
          <p className={styles.nota}>El municipio no reportó sitios.</p>
        )}
      </section>

      {ent && (
        <section className={styles.perfilSeccion}>
          <h3 className={styles.perfilSubtitulo}>Calidad del servicio en {nombreEnt}</h3>
          <p className={styles.perfilFuente}>% de la población urbana de 18 años y más, ENCIG 2023. Dato estatal.</p>
          <ClaveComparacion conEstado={false} punto={nombreEnt} />
          <ul className={styles.comparaciones}>
            {temaServicio.variables.map((v) => (
              <Comparacion
                key={v.campo}
                nombre={v.nombre}
                valor={num(ent.properties[v.campo])}
                estado={null}
                pais={datos.resumen.encig[v.campo] ?? null}
                max={100}
                fmt={formato.pct}
                etiquetaPais="Nacional"
              />
            ))}
          </ul>
        </section>
      )}

      <footer className={styles.perfilPie}>
        Fuentes: INEGI. Censo de Población y Vivienda 2020 (cuestionario ampliado), Estadística de Finanzas Públicas
        Estatales y Municipales 2022, Censo Nacional de Gobiernos Municipales y Demarcaciones Territoriales 2021 y
        Encuesta Nacional de Calidad e Impacto Gubernamental 2023. Las medianas se calculan sobre los municipios con dato.
      </footer>
    </article>
  );
}
