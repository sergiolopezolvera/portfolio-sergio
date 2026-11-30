# Datos del Observatorio de residuos

Los archivos de `public/observatorioderesiduosmx/data/` se generan a partir del bundle de la
app Shiny original (`App_RSU`, descargado de shinyapps.io). Los insumos crudos no se versionan
porque pesan más de 400 MB.

## Regenerar

Requiere Python 3 con `pyshp` y Node con `mapshaper` (`npm i -g mapshaper`).

```bash
D=ruta/al/bundle/data      # carpeta data/ del bundle de App_RSU
O=/tmp/obs_build

python3 scripts/observatorioderesiduosmx/prep_atributos.py "$D" "$O"

mapshaper -i "$O/infraestructura.csv" -points x=lon y=lat -proj init=wgs84 -o "$O/infra_pts.json" format=geojson

mapshaper -i "$D/00mun.shp" encoding=latin1 -proj wgs84 -simplify 5% weighted keep-shapes \
  -filter-fields CVEGEO,CVE_ENT,NOMGEO -rename-fields nombre=NOMGEO \
  -join "$O/municipios_atributos.csv" keys=CVEGEO,CVEGEO string-fields=CVEGEO \
  -join "$O/infra_pts.json" calc='inf_sdf=sum(tipo=="sdf"?1:0), inf_et=sum(tipo=="et"?1:0), inf_rec=sum(tipo=="rec"?1:0), inf_pt=sum(tipo=="pt"?1:0)' \
  -rename-layers municipios -o "$O/municipios.topojson" format=topojson quantization=100000

mapshaper -i "$D/00ent.shp" encoding=latin1 -proj wgs84 -simplify 3% weighted keep-shapes \
  -filter-fields CVE_ENT,NOMGEO -rename-fields nombre=NOMGEO \
  -join "$O/entidades_atributos.csv" keys=CVE_ENT,CVE_ENT string-fields=CVE_ENT \
  -rename-layers entidades -o "$O/entidades.topojson" format=topojson quantization=100000

# Clave del municipio para cada sitio (unión punto en polígono), usada en el perfil municipal
mapshaper -i "$D/00mun.shp" encoding=latin1 -proj wgs84 -filter-fields CVEGEO -o "$O/mun_wgs84.shp"
mapshaper -i "$O/infra_pts.json" -join "$O/mun_wgs84.shp" fields=CVEGEO \
  -filter-fields CVEGEO,tipo,nombre,municipio,entidad -o "$O/infraestructura.geojson" format=geojson precision=0.00001
```

Copia `municipios.topojson`, `entidades.topojson`, `infraestructura.geojson` y
`resumen_nacional.json` a `public/observatorioderesiduosmx/data/`.

## Fuentes y decisiones

- Separación y destino de la basura: Censo 2020, cuestionario ampliado (tabulados Vivienda 14 y 16), % de viviendas.
- Calidad del servicio: ENCIG 2023, por entidad.
- Ingresos: EFIPEM 2022, partida «Servicios de limpia y recolección de basura», unida por clave
  INEGI (en la app Shiny se unía por nombre y se perdían 26 municipios). Per cápita con POBTOT del Censo 2020.
- Infraestructura: CNGMD 2021. El conteo por municipio de la ficha es una unión espacial punto en polígono.
- Geometría: Marco Geoestadístico de INEGI (00mun, 00ent), simplificado al 5 % y 3 %.
