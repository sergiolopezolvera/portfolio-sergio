// MapLibre GL 6 carga su worker desde un archivo aparte. Al empaquetarse con Next
// no se resuelve solo, así que se copia a public/ antes de `dev` y `build`.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const origen = path.join(path.dirname(require.resolve("maplibre-gl/package.json")), "dist", "maplibre-gl-worker.mjs");
const destino = path.join(process.cwd(), "public", "observatorioderesiduosmx", "maplibre-gl-worker.mjs");
mkdirSync(path.dirname(destino), { recursive: true });
copyFileSync(origen, destino);
console.log("maplibre-gl-worker.mjs copiado a", path.relative(process.cwd(), destino));
