import type { ReactNode } from "react";
import localFont from "next/font/local";
import styles from "./observatorio.module.css";

const archivo = localFont({
  src: "../../node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  display: "swap",
});

const sourceSerif = localFont({
  src: "../../node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-opsz-normal.woff2",
  variable: "--font-serif",
  weight: "200 900",
  display: "swap",
});

export default function ObservatorioLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${styles.raiz} ${archivo.variable} ${sourceSerif.variable}`} lang="es">
      {children}
    </div>
  );
}
