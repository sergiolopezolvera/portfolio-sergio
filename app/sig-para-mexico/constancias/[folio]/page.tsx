import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CONTACTO, SESIONES } from "../../config";
import { CONSTANCIAS } from "../folios";
import styles from "../../seminario.module.css";
import v from "../constancias.module.css";

// Una página por folio, generada al compilar. Un folio que no está en la
// lista da 404, así que una constancia alterada o inventada no se verifica.
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(CONSTANCIAS).map((folio) => ({ folio }));
}

export const metadata: Metadata = {
  title: "Verificación de constancia · Seminario SIG para México",
  robots: { index: false, follow: false },
};

export default async function VerificarConstancia({
  params,
}: {
  params: Promise<{ folio: string }>;
}) {
  const { folio } = await params;
  const constancia = CONSTANCIAS[folio];
  if (!constancia) notFound();

  const sesiones = SESIONES.filter((s) => (constancia.sesiones as string[]).includes(s.id));
  const horas = sesiones.length * 2;

  return (
    <main className={styles.seccion}>
      <p className={styles.antetitulo}>Seminario SIG para México · Verificación</p>
      <h1 className={styles.tituloPagina}>Constancia de asistencia</h1>
      <section className={v.tarjeta}>
        <p className={v.estado}>Válida</p>
        <p className={v.etiqueta}>Folio {folio} · emitida por el CIESAS Golfo a nombre de</p>
        <p className={v.nombre}>{constancia.nombre}</p>
        <p className={v.parrafo}>
          Asistió a {sesiones.length === 3 ? "las 3 sesiones" : `${sesiones.length} de las 3 sesiones`}{" "}
          del seminario virtual SIG para México, realizado del 30 de noviembre al 2 de diciembre
          de 2026, con una duración de {horas} horas:
        </p>
        <ul className={v.lista}>
          {sesiones.map((s) => (
            <li key={s.id}>
              {s.fecha}: {s.tema}
            </li>
          ))}
        </ul>
      </section>
      <p className={v.ayuda}>
        Si los datos no coinciden con la constancia que tienes en tus manos, escribe a{" "}
        <a href={`mailto:${CONTACTO}`} className={styles.enlace}>
          {CONTACTO}
        </a>
        .
      </p>
    </main>
  );
}
