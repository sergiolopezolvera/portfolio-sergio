import type { Metadata } from "next";
import Observatorio from "./_componentes/Observatorio";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.sergiolopezolvera.com"),
  title: "Observatorio de la gestión de residuos sólidos en México",
  description:
    "Mapas por municipio sobre cómo separan y desechan su basura los hogares, la calidad del servicio de recolección, los ingresos municipales por limpia y la infraestructura de residuos en México. Datos de INEGI.",
  openGraph: {
    title: "Observatorio de la gestión de residuos sólidos en México",
    description:
      "Consulta por municipio la separación y el destino de la basura en los hogares, los ingresos por limpia y la infraestructura de residuos. Datos de INEGI.",
    locale: "es_MX",
    type: "website",
    url: "/observatorioderesiduosmx",
    images: [
      {
        url: "/observatorioderesiduosmx/og.png",
        width: 1200,
        height: 630,
        alt: "Mapa de México por municipio con el porcentaje de viviendas que queman su basura",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/observatorioderesiduosmx/og.png"],
  },
};

function texto(v: string | string[] | undefined) {
  return typeof v === "string" ? v : undefined;
}

// La vista (tema, variable, entidad, municipio) viaja en la URL para poder compartirla.
export default async function Page(props: PageProps<"/observatorioderesiduosmx">) {
  const sp = await props.searchParams;
  return (
    <Observatorio
      inicial={{ tema: texto(sp.tema), variable: texto(sp.var), entidad: texto(sp.ent), municipio: texto(sp.mun) }}
    />
  );
}
