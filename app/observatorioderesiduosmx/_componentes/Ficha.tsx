"use client";

import { useEffect, useRef } from "react";
import { TEMAS, TIPOS_INFRA } from "../config";
import { formato, type Datos, type PropsInfra } from "./datos";
import styles from "../observatorio.module.css";

export type Seleccion =
  | { tipo: "municipio"; id: string }
  | { tipo: "entidad"; id: string }
  | { tipo: "infra"; props: PropsInfra };

type Props = {
  datos: Datos;
  seleccion: Seleccion;
  campoActivo: string | null;
  onCerrar: () => void;
  onPerfil: (cve: string) => void;
};

// Colores de la barra de destino: en azul lo que entra al servicio formal,
// en tonos cálidos lo que se resuelve por fuera de él.
export const COLOR_DESTINO: Record<string, string> = {
  elim_camion: "#2b6fa3",
  elim_contenedor: "#7fb0d4",
  elim_basurero: "#d9a85a",
  elim_entierran: "#a8661f",
  elim_queman: "#b23a2a",
  elim_tiran: "#5a3410",
};

const temaSeparacion = TEMAS.find((t) => t.id === "separacion")!;
const temaDestino = TEMAS.find((t) => t.id === "eliminacion")!;
const temaServicio = TEMAS.find((t) => t.id === "servicio")!;

function num(x: unknown): number | null {
  return typeof x === "number" && Number.isFinite(x) ? x : null;
}

function Barra({ valor, activa, nombre }: { valor: number | null; activa: boolean; nombre: string }) {
  return (
    <li className={styles.fila} data-activa={activa}>
      <span className={styles.filaNombre}>{nombre}</span>
      <span className={styles.filaValor}>{valor === null ? "Sin dato" : formato.pct(valor)}</span>
      <span className={styles.pista} aria-hidden="true">
        <span className={styles.relleno} style={{ width: `${Math.max(0, Math.min(100, valor ?? 0))}%` }} />
      </span>
    </li>
  );
}

export default function Ficha({ datos, seleccion, campoActivo, onCerrar, onPerfil }: Props) {
  const cerrar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar]);

  let contenido: React.ReactNode = null;
  let titulo = "";
  let subtitulo = "";

  if (seleccion.tipo === "infra") {
    const t = TIPOS_INFRA.find((x) => x.id === seleccion.props.tipo);
    titulo = seleccion.props.nombre || "Sitio sin nombre";
    subtitulo = `${seleccion.props.municipio}, ${seleccion.props.entidad}`;
    contenido = (
      <p className={styles.tipoInfra}>
        <span className={styles.punto} style={{ background: t?.color }} aria-hidden="true" />
        {t?.nombre}
      </p>
    );
  }

  if (seleccion.tipo === "entidad") {
    const f = datos.entidades.features.find((x) => x.properties.CVE_ENT === seleccion.id);
    if (!f) return null;
    titulo = f.properties.nombre;
    subtitulo = "Población urbana de 18 años y más";
    contenido = (
      <section className={styles.fichaBloque}>
        <h3 className={styles.fichaSubtitulo}>Calidad del servicio de recolección</h3>
        <ul className={styles.filas}>
          {temaServicio.variables.map((v) => (
            <Barra key={v.campo} nombre={v.nombre} valor={num(f.properties[v.campo])} activa={v.campo === campoActivo} />
          ))}
        </ul>
        <p className={styles.nota}>
          Promedio nacional: {temaServicio.variables.map((v) => formato.pct(datos.resumen.encig[v.campo])).join(", ")}, en el mismo orden.
        </p>
      </section>
    );
  }

  if (seleccion.tipo === "municipio") {
    const f = datos.municipios.features.find((x) => x.properties.CVEGEO === seleccion.id);
    if (!f) return null;
    const p = f.properties;
    const ent = datos.entidades.features.find((x) => x.properties.CVE_ENT === p.CVE_ENT);
    titulo = p.nombre;
    subtitulo = datos.nombreEntidad.get(p.CVE_ENT) ?? "";
    const pob = num(p.pob);
    const ingPc = num(p.ing_pc);
    const ingTotal = num(p.ing_total);
    const destinos = temaDestino.variables.map((v) => ({ ...v, valor: num(p[v.campo]) }));
    const hayCenso = destinos.some((d) => d.valor !== null);
    const infra = TIPOS_INFRA.map((t) => ({ ...t, n: Number(p[t.campo]) || 0 }));
    const totalInfra = infra.reduce((s, t) => s + t.n, 0);

    contenido = (
      <>
        {pob !== null && <p className={styles.poblacion}>{formato.entero(pob)} habitantes en 2020</p>}
        <button type="button" className={styles.botonPerfil} onClick={() => onPerfil(p.CVEGEO)}>
          Ver perfil completo
        </button>

        <section className={styles.fichaBloque}>
          <h3 className={styles.fichaSubtitulo}>Destino de la basura</h3>
          {hayCenso ? (
            <>
              <div className={styles.apilada} role="img" aria-label={destinos.map((d) => `${d.nombre}: ${d.valor === null ? "sin dato" : formato.pct(d.valor)}`).join("; ")}>
                {destinos.map((d) =>
                  d.valor ? (
                    <span key={d.campo} style={{ width: `${d.valor}%`, background: COLOR_DESTINO[d.campo] }} data-activa={d.campo === campoActivo} />
                  ) : null,
                )}
              </div>
              <ul className={styles.destinos}>
                {destinos.map((d) => (
                  <li key={d.campo} data-activa={d.campo === campoActivo}>
                    <span className={styles.punto} style={{ background: COLOR_DESTINO[d.campo] }} aria-hidden="true" />
                    <span>{d.nombre}</span>
                    <span className={styles.filaValor}>{d.valor === null ? "Sin dato" : formato.pct(d.valor)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className={styles.nota}>El censo no publicó datos para este municipio.</p>
          )}
        </section>

        {hayCenso && (
          <section className={styles.fichaBloque}>
            <h3 className={styles.fichaSubtitulo}>Separación en casa</h3>
            <ul className={styles.filas}>
              {temaSeparacion.variables.map((v) => (
                <Barra key={v.campo} nombre={v.nombre} valor={num(p[v.campo])} activa={v.campo === campoActivo} />
              ))}
            </ul>
          </section>
        )}

        <section className={styles.fichaBloque} data-activa={campoActivo === "ing_pc"}>
          <h3 className={styles.fichaSubtitulo}>Ingresos por limpia y recolección, 2022</h3>
          {ingTotal !== null ? (
            <p className={styles.cifras}>
              <span><strong>{ingPc !== null ? formato.pesos(ingPc) : "Sin dato"}</strong> por habitante</span>
              <span><strong>{formato.pesosEnteros(ingTotal)}</strong> en total</span>
            </p>
          ) : (
            <p className={styles.nota}>No reportó ingresos por este concepto.</p>
          )}
        </section>

        <section className={styles.fichaBloque}>
          <h3 className={styles.fichaSubtitulo}>Infraestructura reportada en 2021</h3>
          {totalInfra > 0 ? (
            <ul className={styles.destinos}>
              {infra.filter((t) => t.n > 0).map((t) => (
                <li key={t.id}>
                  <span className={styles.punto} style={{ background: t.color }} aria-hidden="true" />
                  <span>{t.nombre}</span>
                  <span className={styles.filaValor}>{t.n}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.nota}>El municipio no reportó sitios.</p>
          )}
        </section>

        {ent && (
          <section className={styles.fichaBloque}>
            <h3 className={styles.fichaSubtitulo}>Calidad del servicio en {ent.properties.nombre}</h3>
            <ul className={styles.filas}>
              {temaServicio.variables.map((v) => (
                <Barra key={v.campo} nombre={v.nombre} valor={num(ent.properties[v.campo])} activa={v.campo === campoActivo} />
              ))}
            </ul>
            <p className={styles.nota}>Dato estatal de la ENCIG 2023, solo áreas urbanas.</p>
          </section>
        )}
      </>
    );
  }

  return (
    <article className={styles.ficha} aria-labelledby="ficha-titulo">
      <header className={styles.fichaCabecera}>
        <div>
          <h2 id="ficha-titulo" className={styles.fichaTitulo}>{titulo}</h2>
          <p className={styles.fichaEntidad}>{subtitulo}</p>
        </div>
        <button ref={cerrar} type="button" className={styles.cerrar} onClick={onCerrar} aria-label="Cerrar ficha">
          ×
        </button>
      </header>
      <div className={styles.fichaCuerpo}>{contenido}</div>
    </article>
  );
}
