// Dimensiones de la encuesta, clases, colores y filtros (puros, sin dependencias).

export const num = (n, d = 0) =>
  n == null || !isFinite(n) ? "—" : n.toLocaleString("es-EC", { maximumFractionDigits: d, minimumFractionDigits: d });
export const pct = (a, b, d = 1) => (b > 0 ? `${num((a / b) * 100, d)} %` : "—");
export const usd = (n) => (n == null || !isFinite(n) ? "—" : `$${num(n, 2)}`);

const GRIS = [160, 160, 160];
const CAT = [[31, 95, 168], [224, 123, 22], [46, 139, 87], [194, 59, 59], [123, 82, 171], [140, 109, 63], [212, 86, 155], [74, 163, 162]];
const ORD = [[254, 224, 139], [253, 174, 97], [244, 109, 67], [215, 48, 39], [165, 0, 38], [103, 0, 31]];

export function claseTarifa(t) {
  if (t == null) return "Sin dato";
  if (t === 0) return "Sin costo";
  if (t <= 0.25) return "Hasta $0,25";
  if (t <= 0.5) return "$0,26 a $0,50";
  if (t <= 1) return "$0,51 a $1,00";
  return "Más de $1,00";
}
export function claseTiempo(t) {
  if (t == null) return "Sin dato";
  if (t <= 15) return "Hasta 15 min";
  if (t <= 30) return "16 a 30 min";
  if (t <= 45) return "31 a 45 min";
  if (t <= 60) return "46 a 60 min";
  if (t <= 90) return "61 a 90 min";
  return "Más de 90 min";
}

/**
 * Dimensiones con filtro de casillas. valor(v) da la categoría de cada persona;
 * orden fija el orden de las categorías (las que no estén van al final).
 */
export const DIM = {
  p: { label: "Parroquia", valor: (v) => v.p, orden: ["Baños", "El Valle", "Ricaurte", "Sinincay", "Tarqui"], paleta: CAT },
  c: { label: "Comunidad", valor: (v) => v.c, paleta: CAT },
  g: { label: "Género", valor: (v) => v.g, orden: ["Femenino", "Masculino"], colores: { Femenino: [194, 59, 125], Masculino: [31, 95, 168] } },
  d: {
    label: "Destino principal", valor: (v) => v.d, paleta: CAT,
    orden: ["Centro Parroquial", "Comunidad de la Parroquia", "Zona Urbana", "Centro Histórico", "Otra Parroquia", "Otro Cantón", "Otra Provincia", "Otro"],
  },
  m: {
    label: "Modo de transporte principal", valor: (v) => v.m,
    orden: ["Transporte Colectivo", "Vehículo Propio", "A Pie", "Vehículo de Alquiler", "Taxi", "Moto", "Bicicleta"],
    colores: { "Transporte Colectivo": [31, 95, 168], "Vehículo Propio": [194, 59, 59], "A Pie": [46, 139, 87], "Vehículo de Alquiler": [224, 123, 22], Taxi: [230, 190, 30], Moto: [123, 82, 171], Bicicleta: [74, 163, 162] },
  },
  mo: {
    label: "Motivo principal", valor: (v) => v.mo, paleta: CAT,
    orden: ["Trabajo", "Estudio", "Compras", "Gestión", "Salud", "Ocio", "Otro"],
  },
  ta: {
    label: "Tarifa (costo total del viaje)", valor: (v) => claseTarifa(v.ta), paleta: [[199, 233, 192], ...ORD.slice(0, 4)],
    orden: ["Sin costo", "Hasta $0,25", "$0,26 a $0,50", "$0,51 a $1,00", "Más de $1,00"],
  },
  ti: {
    label: "Tiempo de movilidad", valor: (v) => claseTiempo(v.ti), paleta: ORD,
    orden: ["Hasta 15 min", "16 a 30 min", "31 a 45 min", "46 a 60 min", "61 a 90 min", "Más de 90 min"],
  },
  e: { label: "Grupo de edad", valor: (v) => v.e, paleta: ORD, orden: ["0-11 años", "12-17 años", "18-29 años", "30-64 años", "65+ años"] },
};

/** Las dimensiones que se pueden filtrar, en el orden del panel. */
export const FILTROS = ["p", "c", "g", "d", "m", "mo", "ta", "ti"];

/** Categorías de una dimensión presentes en los datos, en orden. */
export function categorias(k, viajes) {
  const def = DIM[k];
  const hay = new Set(viajes.map(def.valor));
  const orden = def.orden ?? [];
  const resto = [...hay].filter((c) => !orden.includes(c) && c !== "Sin dato").sort((a, b) => a.localeCompare(b, "es"));
  return [...orden.filter((c) => hay.has(c)), ...resto, ...(hay.has("Sin dato") ? ["Sin dato"] : [])];
}

/** Color [r,g,b] de cada categoría. */
export function colores(k, cats) {
  const def = DIM[k];
  const m = {};
  let i = 0;
  for (const c of cats) {
    if (c === "Sin dato") m[c] = GRIS;
    else if (def.colores?.[c]) m[c] = def.colores[c];
    else m[c] = def.paleta[i++ % def.paleta.length];
  }
  return m;
}

export const filtroVacio = () => ({ ...Object.fromEntries(FILTROS.map((k) => [k, []])), horas: [0, 23] });

/** ¿Cumple la persona los filtros? `excepto` deja fuera una dimensión (para los gráficos cruzados). */
export function pasa(v, f, excepto) {
  for (const k of FILTROS) {
    if (k === excepto || f[k].length === 0) continue;
    if (!f[k].includes(DIM[k].valor(v))) return false;
  }
  if (excepto !== "horas" && (f.horas[0] > 0 || f.horas[1] < 23)) {
    if (v.hs == null || v.hs < f.horas[0] || v.hs > f.horas[1]) return false;
  }
  return true;
}

/** Conteo por categoría. */
export function contar(viajes, k) {
  const m = new Map();
  for (const v of viajes) { const c = DIM[k].valor(v); m.set(c, (m.get(c) ?? 0) + 1); }
  return m;
}

export const media = (xs) => { const a = xs.filter((x) => x != null); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
export const mediana = (xs) => {
  const a = xs.filter((x) => x != null).sort((x, y) => x - y);
  if (!a.length) return null;
  const i = Math.floor(a.length / 2);
  return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2;
};
export const moda = (m) => [...m.entries()].filter(([c]) => c !== "Sin dato").sort((a, b) => b[1] - a[1])[0] ?? [null, 0];

/** Nombre de la parroquia en la capa de límites ("Valle" en la capa, "El Valle" en la encuesta). */
export const NOMBRE_CAPA = { "El Valle": "Valle" };

export function csv(nombre, cabecera, filas) {
  const esc = (x) => (x == null ? "" : /[;"\n]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : String(x));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + [cabecera, ...filas].map((f) => f.map(esc).join(";")).join("\n")], { type: "text/csv;charset=utf-8" }));
  a.download = nombre;
  a.click();
}
