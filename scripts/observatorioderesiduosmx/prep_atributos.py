"""Prepara los atributos del Observatorio de residuos a partir del bundle de la app Shiny (App_RSU).

Uso: python3 prep_atributos.py <carpeta_data_del_bundle> <carpeta_salida>

Genera:
  municipios_atributos.csv  -> Censo 2020 (separación y eliminación) + EFIPEM 2022 (ingresos por limpia) por CVEGEO
  entidades_atributos.csv   -> ENCIG 2023 por CVE_ENT
  infraestructura.csv       -> puntos CNGMD 2021 (lon, lat, tipo, nombre, municipio, entidad)
  resumen_nacional.json     -> valores nacionales de referencia
"""
import csv, json, os, sys
import shapefile

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)

def leer_dbf(nombre):
    r = shapefile.Reader(os.path.join(src, nombre), encoding="latin1")
    campos = [f[0] for f in r.fields[1:]]
    return r, [dict(zip(campos, rec)) for rec in r.records()]

def num(v):
    try:
        return round(float(v), 2)
    except (TypeError, ValueError):
        return ""

# --- Censo 2020: eliminación y separación (porcentaje de viviendas) ---
muni = {}
_, elim = leer_dbf("mapa_elim")
for d in elim:
    if not d["Entidad"]:
        continue
    muni[d["CVEGEO"]] = {
        "elim_camion": num(d["Camion"]),
        "elim_contenedor": num(d["Contndr"]),
        "elim_queman": num(d["Queman"]),
        "elim_entierran": num(d["Entirrn"]),
        "elim_basurero": num(d["Basurer"]),
        "elim_tiran": num(d["Ambient"]),
    }
_, sep = leer_dbf("mapa_sep")
for d in sep:
    if not d["Entidad"]:
        continue
    m = muni.setdefault(d["CVEGEO"], {})
    m.update({
        "sep_organica": num(d["Orgncs_"]),
        "sep_animales": num(d["Animals"]),
        "sep_plantas": num(d["Plantas"]),
        "sep_vender": num(d["VndrRgl"]),
    })

# --- Población 2020 por municipio (ITER) ---
pob = {}
nac_pob = 0
with open(os.path.join(src, "iter_00_cpv2020/conjunto_de_datos/conjunto_de_datos_iter_00CSV20.csv"), encoding="utf-8-sig") as f:
    for row in csv.DictReader(f):
        if row["LOC"] == "0000" and row["MUN"] != "000":
            pob[row["ENTIDAD"] + row["MUN"]] = int(row["POBTOT"])
        if row["ENTIDAD"] == "00" and row["MUN"] == "000" and row["LOC"] == "0000":
            nac_pob = int(row["POBTOT"])

# --- EFIPEM 2022: ingresos por servicios de limpia y recolección de basura ---
ing_tot = 0
pob_con_ing = 0
n_ing = 0
with open(os.path.join(src, "efipem_municipal_anual_tr_cifra_2022.csv"), encoding="utf-8-sig") as f:
    for row in csv.DictReader(f):
        if row["DESCRIPCION_CATEGORIA"] != "Servicios de limpia y recolección de basura":
            continue
        cve = row["ID_ENTIDAD"].zfill(2) + row["ID_MUNICIPIO"].zfill(3)
        valor = float(row["VALOR"])
        m = muni.setdefault(cve, {})
        m["ing_total"] = round(valor)
        p = pob.get(cve)
        if p:
            m["ing_pc"] = round(valor / p, 2)
            ing_tot += valor
            pob_con_ing += p
            n_ing += 1

for cve, m in muni.items():
    if cve in pob:
        m["pob"] = pob[cve]

campos = ["CVEGEO", "pob",
          "sep_organica", "sep_animales", "sep_plantas", "sep_vender",
          "elim_camion", "elim_contenedor", "elim_queman", "elim_entierran", "elim_basurero", "elim_tiran",
          "ing_total", "ing_pc"]
with open(os.path.join(out, "municipios_atributos.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=campos)
    w.writeheader()
    for cve in sorted(muni):
        w.writerow({"CVEGEO": cve, **muni[cve]})

# --- ENCIG 2023 (entidades) ---
nacional_encig = {}
with open(os.path.join(src, "encig_recoleccionRSU.csv"), encoding="utf-8-sig") as f, \
     open(os.path.join(out, "entidades_atributos.csv"), "w", newline="", encoding="utf-8") as g:
    w = csv.writer(g)
    w.writerow(["CVE_ENT", "encig_oportuno", "encig_sinpropina", "encig_separacion", "encig_satisfecha"])
    for row in csv.DictReader(f):
        vals = [num(row["Oportuno"]), num(row["SinPropinas"]), num(row["Separacion"]), num(row["Satisfecha"])]
        if row["CVE_ENT"] == "00":
            nacional_encig = dict(zip(["encig_oportuno", "encig_sinpropina", "encig_separacion", "encig_satisfecha"], vals))
        else:
            w.writerow([row["CVE_ENT"].zfill(2), *vals])

# --- CNGMD 2021: infraestructura (puntos) ---
r, pts = leer_dbf("mapa_cngmd_puntos")
tipos = {
    "Sitio de disposición final de residuos": "sdf",
    "Estación de transferencia de residuos": "et",
    "Prestador de Servicio de recolección de residuos": "rec",
    "Planta de tratamiento de residuos": "pt",
}
with open(os.path.join(out, "infraestructura.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["lon", "lat", "tipo", "nombre", "municipio", "entidad"])
    for shp, d in zip(r.shapes(), pts):
        if not d["Tipo"] or not shp.points:
            continue
        x, y = shp.points[0]
        w.writerow([round(x, 5), round(y, 5), tipos[d["Tipo"]], (d["Nombre"] or "").strip(), d["Municipio"], d["Entidad"]])

json.dump({
    "pob_nacional": nac_pob,
    "encig": nacional_encig,
    "ing_total_reportado": round(ing_tot),
    "ing_pc_municipios_que_reportan": round(ing_tot / pob_con_ing, 2) if pob_con_ing else None,
    "municipios_con_ingreso": n_ing,
}, open(os.path.join(out, "resumen_nacional.json"), "w"), ensure_ascii=False, indent=1)
print("municipios:", len(muni), "con ingreso:", n_ing)
