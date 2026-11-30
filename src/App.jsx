import { useEffect, useMemo, useState } from "react";
import MapView, { bboxDe } from "./MapView.jsx";
import { CajaMulti, Campo, RangoHoras } from "./Campos.jsx";
import { Graficos, LineasPrincipales, TablaCruzada } from "./Resultados.jsx";
import {
  DIM, FILTROS, NOMBRE_CAPA, categorias, colores, contar, csv, filtroVacio, media, mediana, moda, num, pasa, pct, usd,
} from "./lib/movilidad.js";

const TITULO = "Patrones de movilidad de las zonas rurales";
const BASE = import.meta.env.BASE_URL;
const cargar = (f) => fetch(`${BASE}data/${f}`).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); });

// Orden del panel de filtros (la hora va entre modo y motivo)
const PANEL = ["p", "c", "g", "d", "ta", "m", "horas", "mo", "ti"];
const AYUDA = {
  p: "Parroquia rural donde vive la persona encuestada. También puedes pulsarla en el mapa. Vacío = las cinco parroquias.",
  c: "Comunidad de origen (lugar de residencia). Es el punto de partida de las líneas de deseo. También puedes pulsar su punto en el mapa.",
  g: "Sexo declarado en la encuesta.",
  d: "Destino principal del viaje habitual, según dónde está el lugar al que va la persona (columna Tipo_destino): centro parroquial o comunidad de su parroquia, zona urbana de Cuenca, Centro Histórico u otros lugares. Si el lugar no se pudo ubicar, se usa lo que respondió en la encuesta.",
  ta: "Costo total del viaje de ida (suma de todos los tramos), en dólares. «Sin costo»: a pie, en vehículo propio o sin pago declarado.",
  m: "Modo de transporte principal del viaje (el que cubre la mayor parte del recorrido).",
  horas: "Hora de salida del primer viaje del día. Mueve los tiradores para ver solo quienes salen en esa franja.",
  mo: "Motivo principal del viaje habitual.",
  ti: "Tiempo total del viaje (suma de todos los tramos, valor máximo del rango declarado).",
};
const COLOREAR = ["m", "mo", "d", "g", "ta", "ti", "p"];

export default function App() {
  const [datos, setDatos] = useState(null);
  const [geo, setGeo] = useState(null);
  const [error, setError] = useState(null);

  const [seccion, setSeccion] = useState("mapa"); // "mapa" | "tabla"
  const [f, setF] = useState(filtroVacio);
  const [colorPor, setColorPor] = useState("m");
  const [capas, setCapas] = useState({ lineas: true, destinos: true, origenes: true });
  const [minLinea, setMinLinea] = useState(1);
  const [panel, setPanel] = useState(null);
  const [encuadre, setEncuadre] = useState(null);

  useEffect(() => {
    Promise.all(["viajes.json", "territorios-poblacion-cuenca.geojson", "limite-cantonal-cuenca.geojson"].map(cargar))
      .then(([viajes, territorios, canton]) => { setDatos(viajes); setGeo({ territorios, canton }); })
      .catch((e) => setError(String(e)));
  }, []);

  const base = useMemo(() => {
    if (!datos || !geo) return null;
    const { viajes, origenes } = datos;
    const cats = Object.fromEntries(Object.keys(DIM).map((k) => [k, categorias(k, viajes)]));
    const estudio = new Map(cats.p.map((p) => [NOMBRE_CAPA[p] ?? p, p]));
    const parroquias = { type: "FeatureCollection", features: [] };
    for (const g of geo.territorios.features) {
      if (g.properties.nivel !== "parroquia" || g.properties.area !== "rural") continue;
      parroquias.features.push({ type: "Feature", geometry: g.geometry, properties: { nombre: g.properties.nombre, estudio: estudio.get(g.properties.nombre) ?? null } });
    }
    const contexto = { areaUrbana: geo.territorios.features.filter((g) => g.properties.nivel === "area" && g.properties.area === "urbana"), canton: geo.canton };
    const comunidadesDe = (p) => cats.c.filter((c) => viajes.some((v) => v.c === c && v.p === p));
    return { viajes, origenes, cats, parroquias, contexto, comunidadesDe, origenPorC: new Map(origenes.map((o) => [o.c, o])) };
  }, [datos, geo]);

  const filtrados = useMemo(() => (base ? base.viajes.filter((v) => pasa(v, f)) : []), [base, f]);
  const paleta = useMemo(() => (base ? colores(colorPor, base.cats[colorPor]) : {}), [base, colorPor]);

  // Líneas de deseo: comunidad de origen -> lugar de destino, separadas por la categoría con que se colorea
  const { lineas, destinos, origenes, totalLineas } = useMemo(() => {
    if (!base) return { lineas: [], destinos: [], origenes: [], totalLineas: 0 };
    const L = new Map(), D = new Map(), O = new Map();
    for (const v of filtrados) {
      O.set(v.c, (O.get(v.c) ?? 0) + 1);
      if (v.la == null) continue;
      const o = base.origenPorC.get(v.c);
      const kd = `${v.lo},${v.la}`;
      let d = D.get(kd);
      if (!d) D.set(kd, (d = { pos: [v.lo, v.la], l: v.l, aj: v.aj, rc: v.rc, n: 0, por: new Map(), desde: new Map() }));
      d.n++;
      const cat = DIM[colorPor].valor(v);
      d.por.set(cat, (d.por.get(cat) ?? 0) + 1);
      d.desde.set(v.c, (d.desde.get(v.c) ?? 0) + 1);
      if (!o) continue;
      const kl = `${v.c}|${kd}|${cat}`;
      let l = L.get(kl);
      if (!l) L.set(kl, (l = { o: [o.lo, o.la], d: [v.lo, v.la], c: v.c, l: v.l, cat, n: 0 }));
      l.n++;
    }
    const todas = [...L.values()].map((l) => ({ ...l, color: paleta[l.cat] ?? [120, 120, 120] }));
    return {
      lineas: todas.filter((l) => l.n >= minLinea).sort((a, b) => a.n - b.n),
      totalLineas: todas.length,
      destinos: [...D.values()].sort((a, b) => b.n - a.n),
      origenes: base.origenes.map((o) => ({ ...o, pos: [o.lo, o.la], n: O.get(o.c) ?? 0 })),
    };
  }, [base, filtrados, colorPor, paleta, minLinea]);

  // Encuadre al elegir parroquias o comunidades
  useEffect(() => {
    if (!base) return;
    if (f.c.length) {
      // comunidades elegidas + área urbana (donde está la mayoría de destinos)
      const pts = f.c.map((c) => base.origenPorC.get(c)).filter(Boolean).map((o) => [o.lo, o.la]);
      setEncuadre(bboxDe([pts, base.contexto.areaUrbana.map((g) => g.geometry.coordinates)]));
    } else if (f.p.length) {
      setEncuadre(bboxDe([...base.parroquias.features.filter((g) => f.p.includes(g.properties.estudio)).map((g) => g.geometry.coordinates), base.contexto.areaUrbana.map((g) => g.geometry.coordinates)]));
    }
  }, [base, f.p, f.c]);

  if (error) return <div style={{ padding: 32 }}>No se pudieron cargar los datos: {error}</div>;
  if (!base) return <div style={{ padding: 32 }}>Cargando encuestas de movilidad…</div>;

  const cambiar = (k, val) => setF((x) => {
    const n = { ...x, [k]: val };
    if (k === "p" && val.length) n.c = x.c.filter((c) => base.viajes.some((v) => v.c === c && val.includes(v.p)));
    return n;
  });
  const alternar = (k, val) => cambiar(k, f[k].includes(val) ? f[k].filter((x) => x !== val) : [...f[k], val]);
  const activos = FILTROS.filter((k) => f[k].length).length + (f.horas[0] > 0 || f.horas[1] < 23 ? 1 : 0);
  const abrir = (p) => setPanel((x) => (x === p ? null : p));
  const opcionesC = f.p.length ? f.p.flatMap(base.comunidadesDe) : base.cats.c;

  const colorParroquia = (p) => {
    if (!p) return [255, 255, 255, 0];
    if (f.p.length && !f.p.includes(p)) return [215, 215, 215, 150];
    return [35, 80, 27, 18];
  };
  const textoParroquia = (pr) => {
    if (!pr.estudio) return `<b>${pr.nombre}</b><br/>Parroquia rural sin encuesta`;
    const vs = filtrados.filter((v) => v.p === pr.estudio);
    const [modo, nm] = moda(contar(vs, "m"));
    return `<b>${pr.estudio}</b><br/>${num(vs.length)} personas con los filtros<br/>Modo principal: <b>${modo ?? "—"}</b> (${pct(nm, vs.length, 0)})<br/>Tiempo medio: ${num(media(vs.map((v) => v.ti)), 0)} min · Tarifa media: ${usd(media(vs.map((v) => v.ta)))}`;
  };
  const textoLinea = (l) => `<b>${l.c} → ${l.l}</b><br/>${num(l.n)} ${l.n === 1 ? "persona" : "personas"}<br/>${DIM[colorPor].label}: <b>${l.cat}</b>`;
  const textoDestino = (d) => {
    const desde = [...d.desde.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, n]) => `${c} (${n})`).join(", ");
    const por = [...d.por.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, n]) => `${c} ${pct(n, d.n, 0)}`).join(" · ");
    return `<b>${d.l || "Destino"}</b>${d.aj ? "<br/><small>Ubicación aproximada, ajustada al límite de la parroquia</small>" : ""}${d.rc ? "<br/><small>Fuera de la parroquia de origen: cuenta como «Zona Urbana» aunque la base lo daba como de la parroquia</small>" : ""}<br/>${num(d.n)} personas llegan aquí<br/>Desde: ${desde}<br/><small>${DIM[colorPor].label}: ${por}</small>`;
  };
  const textoOrigen = (o) => `<b>${o.c}</b><br/>${o.p}<br/>${num(o.n)} personas con los filtros`;

  const exportarMicro = () => csv(
    "movilidad_rural_filtrada.csv",
    ["parroquia", "comunidad", "genero", "grupo_edad", "destino_principal", "destino_declarado", "tipo_destino", "lugar_destino", "latitud", "longitud", "modo_principal", "motivo", "hora_salida", "hora_regreso", "tarifa_usd", "tiempo_min", "tramos", "frecuencia", "ubicacion_ajustada", "destino_reclasificado"],
    filtrados.map((v) => [v.p, v.c, v.g, v.e, v.d, v.dd, v.td, v.l ?? "", v.la ?? "", v.lo ?? "", v.m, v.mo, v.hs ?? "", v.hr ?? "", v.ta ?? "", v.ti ?? "", v.n ?? "", v.fr, v.aj ? "si" : "", v.rc ? "si" : ""]),
  );

  const nombreSel = f.c.length ? (f.c.length <= 2 ? f.c.join(", ") : `${f.c.length} comunidades`)
    : f.p.length ? (f.p.length <= 3 ? f.p.join(", ") : `${f.p.length} parroquias`) : "Cinco parroquias rurales";

  return (
    <div className="app-shell app-shell--mapa sp03">
      <header className="site-header sp03-header">
        <span className="brand__identity"><span className="brand__name"><strong><b>CIT</b>MOV</strong></span></span>
        <p className="sp03-header__titulo">{TITULO}</p>
      </header>

      <div className="app-shell__body">
        <aside className="filter-panel sp03-filtros">
          <div className="filter-panel__header"><h2>FILTROS</h2></div>

          <div className="av-pestanas av-pestanas--bloque" role="tablist">
            <button type="button" role="tab" aria-selected={seccion === "mapa"} className={seccion === "mapa" ? "is-on" : ""} onClick={() => setSeccion("mapa")}>Mapa</button>
            <button type="button" role="tab" aria-selected={seccion === "tabla"} className={seccion === "tabla" ? "is-on" : ""} onClick={() => setSeccion("tabla")}>Tabla</button>
          </div>

          <p className="mv-contador"><strong>{num(filtrados.length)}</strong> de {num(base.viajes.length)} personas{activos ? ` · ${activos} ${activos === 1 ? "filtro" : "filtros"}` : ""}</p>

          {PANEL.map((k) => (k === "horas" ? (
            <Campo key={k} id="f-horas" etiqueta="Hora de salida" ayuda={AYUDA.horas}>
              <RangoHoras id="f-horas" valor={f.horas} onCambio={(h) => setF((x) => ({ ...x, horas: h }))} />
            </Campo>
          ) : (
            <Campo key={k} id={`f-${k}`} etiqueta={k === "p" ? "Escoger parroquia" : DIM[k].label} ayuda={AYUDA[k]}>
              <CajaMulti id={`f-${k}`} opciones={k === "c" ? opcionesC : base.cats[k]} sel={f[k]} onCambio={(val) => cambiar(k, val)}
                todas={k === "p" ? "Las cinco parroquias" : k === "c" ? "Todas las comunidades" : "Todos"}
                conteo={contar(base.viajes.filter((v) => pasa(v, f, k)), k)} />
            </Campo>
          )))}

          {activos > 0 && <button type="button" className="av-limpiar" onClick={() => setF(filtroVacio())}>Quitar filtros</button>}
        </aside>

        <main className="main-content">
          <div className={`map-layout${seccion === "tabla" ? " av-solo" : ""}`} data-mobile-panel={seccion === "tabla" ? undefined : panel ?? undefined}>
            <section className="card map-card">
              <MapView
                parroquias={base.parroquias} contexto={base.contexto} lineas={lineas} destinos={destinos} origenes={origenes}
                capas={capas} colorParroquia={colorParroquia} selP={f.p} selC={f.c} encuadre={encuadre}
                onElegirParroquia={(p) => alternar("p", p)} onElegirComunidad={(c) => alternar("c", c)}
                textoParroquia={textoParroquia} textoLinea={textoLinea} textoDestino={textoDestino} textoOrigen={textoOrigen}
              />
            </section>

            <div className={`map-mobile-bar${panel ? " map-mobile-bar--open" : ""}`} role="group" aria-label="Paneles del mapa">
              <button type="button" className="map-mobile-bar__button" aria-pressed={panel === "leyenda"} onClick={() => abrir("leyenda")}>Leyenda</button>
              <button type="button" className="map-mobile-bar__button" aria-pressed={panel === "resultados"} onClick={() => abrir("resultados")}>Resultados</button>
              {panel && <button type="button" className="map-mobile-bar__close" aria-label="Cerrar panel" onClick={() => setPanel(null)}>×</button>}
            </div>

            <aside className="map-controls" aria-label="Capas y leyenda del mapa">
              <section className="card map-controls__layers av-tipos">
                <Campo id="f-capas" etiqueta="Capas" ayuda="Líneas de deseo: recta desde la comunidad de origen hasta el lugar de destino; el grosor es el número de personas. Destinos: círculo por lugar, mayor cuanto más personas llegan. Comunidades: punto de origen de cada comunidad encuestada.">
                  <div className="layer-control" id="f-capas">
                    <label><input type="checkbox" className="av-check" checked={capas.lineas} onChange={(e) => setCapas((c) => ({ ...c, lineas: e.target.checked }))} />Líneas de deseo</label>
                    <select className={`av-subcapas${capas.lineas ? "" : " av-apagado"}`} aria-label="Colorear líneas por" value={colorPor} disabled={!capas.lineas} onChange={(e) => setColorPor(e.target.value)}>
                      {COLOREAR.map((k) => <option key={k} value={k}>Color: {DIM[k].label}</option>)}
                    </select>
                    {capas.lineas && <label className="mv-minimo">Mín. personas por línea: <input type="number" min={1} max={50} value={minLinea} onChange={(e) => setMinLinea(Math.max(1, +e.target.value || 1))} /></label>}
                    <label><input type="checkbox" className="av-check" checked={capas.destinos} onChange={(e) => setCapas((c) => ({ ...c, destinos: e.target.checked }))} />Destinos</label>
                    <label><input type="checkbox" className="av-check" checked={capas.origenes} onChange={(e) => setCapas((c) => ({ ...c, origenes: e.target.checked }))} />Comunidades (origen)</label>
                  </div>
                </Campo>
              </section>
              <section className="card map-controls__legend">
                <h2>Leyenda</h2>
                <div>
                  {capas.lineas && (<>
                    <h3 className="layer-group-title">Líneas de deseo · {DIM[colorPor].label}</h3>
                    <ul className="legend-list">
                      {base.cats[colorPor].filter((c) => colorPor !== "c").map((c) => (
                        <li key={c}><span className="legend-swatch" aria-hidden="true" style={{ backgroundColor: `rgb(${paleta[c]})` }} />{c}</li>
                      ))}
                    </ul>
                    <p className="mv-nota">{num(lineas.length)} de {num(totalLineas)} líneas · grosor = personas</p>
                  </>)}
                  <ul className="legend-list">
                    {capas.destinos && <li><span className="mv-punto mv-punto--destino" aria-hidden="true" />Destino (tamaño = personas)</li>}
                    {capas.origenes && <li><span className="mv-punto mv-punto--origen" aria-hidden="true" />Comunidad de origen</li>}
                    <li><span className="legend-swatch mv-parroquia" aria-hidden="true" />Parroquia encuestada</li>
                    <li><span className="av-linea mv-urbana" aria-hidden="true" />Área urbana de Cuenca</li>
                  </ul>
                </div>
              </section>
            </aside>

            <section className="card map-results">
              <h2>{seccion === "mapa" ? "Resultados" : "Tabla"}</h2>
              {seccion === "mapa" ? (<>
                <Resumen vs={filtrados} total={base.viajes.length} nombreSel={nombreSel} />
                <details className="av-despl" open>
                  <summary>Gráficos: género, destino, modo, horas, motivo, tarifa y tiempo</summary>
                  <Graficos base={base} f={f} alternar={alternar} setHoras={(h) => setF((x) => ({ ...x, horas: h }))} />
                </details>
                <details className="av-despl">
                  <summary>Líneas de deseo principales</summary>
                  <LineasPrincipales vs={filtrados} />
                </details>
              </>) : (
                <TablaCruzada base={base} vs={filtrados} nombreSel={nombreSel} exportarMicro={exportarMicro} />
              )}
              <p className="map-attribution">
                Encuesta de motivos de viaje · CITMOV ({datos.fuente}, {num(base.viajes.length)} personas en Baños, El Valle, Ricaurte, Sinincay y Tarqui) · Límites parroquiales: INEC · Mapa base: © colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.
              </p>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}

function Resumen({ vs, total, nombreSel }) {
  const n = vs.length;
  const gen = contar(vs, "g");
  const [modo, nModo] = moda(contar(vs, "m"));
  const [mot, nMot] = moda(contar(vs, "mo"));
  const [dest, nDest] = moda(contar(vs, "d"));
  const pagan = vs.filter((v) => v.ta > 0);
  const horas = new Map();
  vs.forEach((v) => v.hs != null && horas.set(v.hs, (horas.get(v.hs) ?? 0) + 1));
  const [hp, nhp] = [...horas.entries()].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const conHora = [...horas.values()].reduce((a, b) => a + b, 0);
  const fem = gen.get("Femenino") ?? 0, mas = gen.get("Masculino") ?? 0;
  return (
    <div className="av-resumen" aria-live="polite">
      <div className="av-veredicto mv-veredicto">
        <strong>{num(n)}</strong>
        <span><b>{nombreSel}</b> · personas encuestadas con los filtros ({pct(n, total)} del total)</span>
      </div>
      <div className="av-kpis">
        <div><span>Género</span><strong>{pct(fem, fem + mas, 0)} mujeres</strong>
          <span className="mv-dos"><span style={{ width: `${fem + mas ? (fem / (fem + mas)) * 100 : 0}%` }} /></span>
          <small>{num(fem)} mujeres · {num(mas)} hombres</small></div>
        <div><span>Modo principal</span><strong>{modo ?? "—"}</strong><small>{pct(nModo, n)} de las personas</small></div>
        <div><span>Destino principal</span><strong>{dest ?? "—"}</strong><small>{pct(nDest, n)}</small></div>
        <div><span>Motivo principal</span><strong>{mot ?? "—"}</strong><small>{pct(nMot, n)}</small></div>
        <div><span>Hora punta de salida</span><strong>{hp == null ? "—" : `${String(hp).padStart(2, "0")}:00`}</strong><small>{pct(nhp, conHora)} sale en esa hora</small></div>
        <div><span>Tiempo de viaje</span><strong>{num(media(vs.map((v) => v.ti)), 0)} min</strong><small>promedio · mediana {num(mediana(vs.map((v) => v.ti)), 0)} min</small></div>
        <div><span>Tarifa de quienes pagan</span><strong>{usd(media(pagan.map((v) => v.ta)))}</strong><small>promedio · {pct(pagan.length, n, 0)} paga pasaje</small></div>
      </div>
    </div>
  );
}
