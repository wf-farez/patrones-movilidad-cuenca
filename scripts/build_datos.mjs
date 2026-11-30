// Convierte la encuesta de motivos de viaje (../data/base final.xlsx) en public/data/viajes.json.
// Uso: npm run data   (o: node scripts/build_datos.mjs ruta/al/archivo.xlsx)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import XLSX from "xlsx";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const ENTRADA = process.argv[2] ?? path.join(aqui, "../../data/base final.xlsx");
const SALIDA = path.join(aqui, "../public/data/viajes.json");

const libro = XLSX.read(readFileSync(ENTRADA), { type: "buffer", cellDates: true });
const hoja = libro.Sheets[libro.SheetNames[0]];
// fila 1: grupos (Identificación, Parroquia, …); fila 2: nombres de campo
const filas = XLSX.utils.sheet_to_json(hoja, { range: 1, defval: null });

// "3. Zona Urbana" -> "Zona Urbana"
const sinCodigo = (v) => (v == null || String(v).trim() === "" ? null : String(v).replace(/^\s*\d+\.\s*/, "").trim());
const numero = (v) => (v == null || v === "" || isNaN(+v) ? null : +v);
const hora = (v) => {
  if (v == null || v === "") return null;
  const h = Math.floor(+v);
  return h >= 0 && h <= 23 ? h : null;
};

// Origen de cada comunidad: centro del sector según la propia base (Lugar_ubicado, "Centro del sector").
// Los centros parroquiales se toman del destino "Centro parroquial (propio)".
const ORIGENES = {
  "Centro Parroquial Baños": [-2.922721, -79.064082],
  "Misicata Centro": [-2.905935, -79.048401],
  "Unión Alta": [-2.9135, -79.0577],
  "Unión Baja": [-2.920858, -79.052094],
  "Centro Parroquial El Valle": [-2.937876, -78.966497],
  Chilcapamba: [-2.926256, -78.975901],
  Cochapamba: [-2.944314, -78.959649],
  "San Miguel": [-2.93952, -78.982304],
  "Centro Parroquial Ricaurte": [-2.86281, -78.96491],
  "El Arenal": [-2.877, -78.923],
  "Isaac Chico": [-2.863599, -78.959689],
  "La Dolorosa": [-2.845798, -78.971984],
  "Centro Parroquial Sinincay": [-2.850754, -79.014837],
  "El Carmen": [-2.859854, -79.020134],
  "El Salado": [-2.835891, -79.005594],
  "San Vicente": [-2.849916, -78.994689],
  "Centro Parroquial Tarqui": [-3.013081, -79.034127],
  Gullanzhapa: [-2.979223, -78.997728],
  "Tutupali Chico": [-2.994271, -79.075605],
  "Tutupali Grande": [-2.978827, -79.086148],
};

// ---------- Cada cosa dentro de su parroquia ----------
// Límites parroquiales (los mismos del mapa). En la capa El Valle se llama "Valle".
const territorios = JSON.parse(readFileSync(path.join(aqui, "../public/data/territorios-poblacion-cuenca.geojson"), "utf8"));
const NOMBRE_CAPA = { "El Valle": "Valle" };
const POLIGONOS = new Map(territorios.features.filter((f) => f.properties.nivel === "parroquia")
  .map((f) => [f.properties.nombre, f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates]]));
const poligonosDe = (p) => POLIGONOS.get(NOMBRE_CAPA[p] ?? p) ?? [];

function enAnillo(x, y, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [x1, y1] = r[i], [x2, y2] = r[j];
    if ((y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) c = !c;
  }
  return c;
}
const enPoligono = (x, y, pol) => enAnillo(x, y, pol[0]) && !pol.slice(1).some((h) => enAnillo(x, y, h));
const dentro = (p, la, lo) => poligonosDe(p).some((pol) => enPoligono(lo, la, pol));
const parroquiaEn = (la, lo) => [...POLIGONOS].find(([, ps]) => ps.some((pol) => enPoligono(lo, la, pol)))?.[0] ?? "fuera del cantón";

/** Punto del borde de la parroquia p más cercano a (la, lo), en metros relativos, y su distancia. */
function bordeMasCercano(p, la, lo) {
  const kx = 111320 * Math.cos((la * Math.PI) / 180), ky = 110540; // metros por grado
  let mejor = null;
  for (const pol of poligonosDe(p)) {
    const r = pol[0];
    for (let i = 1; i < r.length; i++) {
      const ax = (r[i - 1][0] - lo) * kx, ay = (r[i - 1][1] - la) * ky, bx = (r[i][0] - lo) * kx, by = (r[i][1] - la) * ky;
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
      const x = ax + t * dx, y = ay + t * dy, d = Math.hypot(x, y);
      if (!mejor || d < mejor.d) mejor = { x, y, d };
    }
  }
  return mejor && { ...mejor, kx, ky };
}
const distanciaA = (p, la, lo) => bordeMasCercano(p, la, lo)?.d ?? Infinity;

/** Punto más cercano dentro de la parroquia p: se busca el borde más próximo y se entra unos metros. */
function meterEn(p, la, lo, pasos = [150, 250, 400, 600, 900, 1300]) {
  const mejor = bordeMasCercano(p, la, lo);
  if (!mejor) return null;
  const { kx, ky } = mejor;
  const ux = mejor.x / (mejor.d || 1), uy = mejor.y / (mejor.d || 1);
  for (const m of pasos) {
    const nlo = lo + (mejor.x + ux * m) / kx, nla = la + (mejor.y + uy * m) / ky;
    if (dentro(p, nla, nlo)) return [+nla.toFixed(6), +nlo.toFixed(6)];
  }
  return null;
}

// Coordenadas fijadas a mano (tienen prioridad sobre el ajuste automático).
// Comunidad de origen o Lugar_ubicado -> [latitud, longitud]. Ejemplo:
// "Unión Baja": [-2.9xxx, -79.0xxx],
const MANUAL = {};

// Orígenes: si el punto cae fuera de su parroquia, se mete dentro.
const parroquiaDeCom = new Map(filas.filter((f) => f.Parroquia && f.Comunidad).map((f) => [f.Comunidad, f.Parroquia]));
const ajustes = [];
for (const [c, [la, lo]] of Object.entries(ORIGENES)) {
  const p = parroquiaDeCom.get(c);
  if (MANUAL[c]) { ORIGENES[c] = MANUAL[c]; ajustes.push(`origen ${c}: manual`); continue; }
  if (p && !dentro(p, la, lo)) {
    const n = meterEn(p, la, lo);
    if (n) { ORIGENES[c] = n; ajustes.push(`origen ${c} (${p}): estaba en ${parroquiaEn(la, lo)} -> ${n.join(", ")}`); }
  }
}

// Destinos que la base da como de la propia parroquia (Tipo_destino) pero cuya ubicación cae fuera de ella:
// - referencia de un sector o comunidad: se mete dentro de la parroquia;
// - lugar exacto (escuela, mercado…) a ≤ 150 m del límite: se mete unos metros (imprecisión del límite);
// - lugar exacto más lejos: se deja donde está y el destino se reclasifica según dónde cae (Zona Urbana, Otra Parroquia…).
const TOLERANCIA_M = 150;
const AREA_URBANA = territorios.features.filter((f) => f.properties.nivel === "area" && f.properties.area === "urbana")
  .flatMap((f) => (f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates]));
const destinoSegunLugar = (la, lo) =>
  AREA_URBANA.some((pol) => enPoligono(lo, la, pol)) ? "Zona Urbana" : parroquiaEn(la, lo) === "fuera del cantón" ? "Otro Cantón" : "Otra Parroquia";
const PROPIOS = new Set(["Centro parroquial (propio)", "Misma comunidad", "Otra comunidad de la parroquia"]);
const REFERENCIA = new Set(["Sector / comunidad", "Intersección"]);
const lugarCorregido = new Map(Object.entries(MANUAL).filter(([k]) => !ORIGENES[k]));
const reclasificado = new Map(); // "parroquia|lugar" -> destino
for (const f of filas) {
  const la = numero(f.Latitud), lo = numero(f.Longitud), l = f.Lugar_ubicado;
  if (!f.Parroquia || f.Ubicable_mapa !== "Sí" || la == null || lo == null || !l || lugarCorregido.has(l)) continue;
  if (!PROPIOS.has(f.Tipo_destino) || dentro(f.Parroquia, la, lo)) continue;
  const clave = `${f.Parroquia}|${l}`;
  if (reclasificado.has(clave)) continue;
  const exacto = !REFERENCIA.has(f.Tipo_direccion);
  if (exacto && distanciaA(f.Parroquia, la, lo) > TOLERANCIA_M) {
    const nuevo = destinoSegunLugar(la, lo);
    reclasificado.set(clave, nuevo);
    ajustes.push(`destino «${l}» (${f.Parroquia}): está en ${parroquiaEn(la, lo)}, a ${Math.round(distanciaA(f.Parroquia, la, lo))} m -> se reclasifica como ${nuevo}`);
    continue;
  }
  const n = exacto ? meterEn(f.Parroquia, la, lo, [25, 50, 80, 120, 150]) : meterEn(f.Parroquia, la, lo);
  if (n) { lugarCorregido.set(l, n); ajustes.push(`destino «${l}» (${f.Parroquia}): estaba en ${parroquiaEn(la, lo)} -> ${n.join(", ")}`); }
}

// Destino principal según la ubicación del lugar (Tipo_destino, calculado en la limpieza). Si no hay
// Tipo_destino útil (sin destino fijo, no encontrado, sin dato) se usa lo que respondió la persona (Destino).
const DESTINO_POR_TIPO = {
  "Centro parroquial (propio)": "Centro Parroquial",
  "Misma comunidad": "Comunidad de la Parroquia",
  "Otra comunidad de la parroquia": "Comunidad de la Parroquia",
  "Cuenca urbano": "Zona Urbana",
  "Centro Historico": "Centro Histórico",
  "Otra parroquia": "Otra Parroquia",
  "Otro cantón": "Otro Cantón",
  "Otra provincia": "Otra Provincia",
};

const viajes = [];
const sinOrigen = new Set();
for (const f of filas) {
  if (!f.Parroquia) continue;
  const com = f.Comunidad ?? "Sin identificar";
  if (!ORIGENES[com]) sinOrigen.add(`${f.Parroquia} / ${com}`);
  const ubicable = f.Ubicable_mapa === "Sí" && numero(f.Latitud) != null && numero(f.Longitud) != null;
  const fijo = ubicable && lugarCorregido.get(f.Lugar_ubicado);
  const [la, lo] = fijo || (ubicable ? [+f.Latitud, +f.Longitud] : []);
  const tiempo = numero(f["Tiempo maximo"]);
  viajes.push({
    p: f.Parroquia,
    c: com,
    g: sinCodigo(f.Sexo) ?? "Sin dato",
    e: f.Grupo_edad ?? "Sin dato",
    d: (ubicable && reclasificado.get(`${f.Parroquia}|${f.Lugar_ubicado}`)) || DESTINO_POR_TIPO[f.Tipo_destino] || sinCodigo(f.Destino) || "Sin dato",
    dd: sinCodigo(f.Destino) ?? "Sin dato", // lo declarado en la encuesta
    td: f.Tipo_destino ?? "Sin dato",
    m: sinCodigo(f["Transporte utilizado"]) ?? "Sin dato",
    mo: sinCodigo(f.Mot_Viaje) ?? "Sin dato",
    hs: hora(f.Hora_salida),
    hr: hora(f.Hora_regreso),
    ta: numero(f.Total_Precio),
    ti: tiempo != null && tiempo > 0 && tiempo <= 240 ? tiempo : null, // > 4 h: error de digitación
    n: numero(f.N_tramos),
    fr: sinCodigo(f.Frecuencia) ?? "Sin dato",
    ...(ubicable ? { la: +la.toFixed(5), lo: +lo.toFixed(5), l: f.Lugar_ubicado ?? f.Destino_mapa ?? "", ...(fijo ? { aj: 1 } : {}), ...(reclasificado.has(`${f.Parroquia}|${f.Lugar_ubicado}`) ? { rc: 1 } : {}) } : {}),
  });
}

const origenes = Object.entries(ORIGENES).map(([c, [la, lo]]) => ({ c, p: parroquiaDeCom.get(c) ?? null, la, lo }));

// Control: ningún origen fuera de su parroquia
const malos = origenes.filter((o) => o.p && !dentro(o.p, o.la, o.lo));

writeFileSync(SALIDA, JSON.stringify({ fuente: path.basename(ENTRADA), generado: new Date().toISOString().slice(0, 10), origenes, viajes }));
console.log(`${viajes.length} personas · ${viajes.filter((v) => v.la != null).length} con destino en el mapa -> ${path.relative(process.cwd(), SALIDA)}`);
if (ajustes.length) console.log(`\nAjustes para que cada cosa quede en su parroquia (${ajustes.length}):\n  ` + ajustes.join("\n  "));
if (malos.length) console.warn("\nATENCIÓN, orígenes fuera de su parroquia:", malos.map((o) => o.c).join(", "));
if (sinOrigen.size) console.log("\nSin coordenadas de origen (no tienen línea de deseo):", [...sinOrigen].join(", "));
