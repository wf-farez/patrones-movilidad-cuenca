import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { MapboxOverlay } from "@deck.gl/mapbox";
import { GeoJsonLayer, LineLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";

export const VISTA = { center: [-79.0, -2.94], zoom: 11 };
const OSM = "© OpenStreetMap contributors";
const ESTILO = {
  version: 8,
  sources: { osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: OSM, maxzoom: 19 } },
  layers: [{ id: "osm", type: "raster", source: "osm", minzoom: 0 }],
};
const AMARILLO = [255, 214, 0];
const NAVY = [35, 80, 27]; // verde base del tema (#23501B)
const ANCHO_TIP = 420;
const ESTILO_TIP = { background: "#fff", color: "#111", fontSize: "15px", lineHeight: "1.45", padding: "14px 18px", width: `${ANCHO_TIP}px`, boxSizing: "border-box", border: "1px solid #d5dbe3", borderLeft: "8px solid #23501b", borderRadius: "0", boxShadow: "0 10px 30px rgb(0 0 0 / 18%)" };

export function bboxDe(coords) {
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const rec = (c) => {
    if (typeof c[0] === "number") {
      if (c[0] < x0) x0 = c[0];
      if (c[0] > x1) x1 = c[0];
      if (c[1] < y0) y0 = c[1];
      if (c[1] > y1) y1 = c[1];
    } else c.forEach(rec);
  };
  rec(coords);
  return x0 > x1 ? null : [[x0, y0], [x1, y1]];
}

const NICE = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20];
function calcularEscala(map) {
  const mpp = (78271.517 * Math.cos((map.getCenter().lat * Math.PI) / 180)) / 2 ** map.getZoom();
  const km = [...NICE].reverse().find((d) => (d * 1000) / mpp <= 110) ?? NICE[0];
  return { km, ancho: (km * 1000) / mpp };
}

/**
 * parroquias: FeatureCollection de parroquias rurales (props.nombre, props.estudio = nombre en la encuesta o null)
 * lineas: [{ o, d, n, color }]; destinos: [{ pos, n }]; origenes: [{ pos, c, p, n }]
 */
export default function MapView({
  parroquias, contexto, lineas, destinos, origenes, capas, colorParroquia, selP, selC, encuadre,
  onElegirParroquia, onElegirComunidad, textoParroquia, textoLinea, textoDestino, textoOrigen,
}) {
  const cont = useRef(null);
  const mapa = useRef(null);
  const overlay = useRef(null);
  const cb = useRef({});
  cb.current = { onElegirParroquia, onElegirComunidad, textoParroquia, textoLinea, textoDestino, textoOrigen };
  const [zoom, setZoom] = useState(VISTA.zoom);
  const [rumbo, setRumbo] = useState(0);
  const [escala, setEscala] = useState({ km: 1, ancho: 60 });

  useEffect(() => {
    const map = new maplibregl.Map({ container: cont.current, style: ESTILO, ...VISTA, attributionControl: false });
    const ov = new MapboxOverlay({
      interleaved: false,
      layers: [],
      getTooltip: ({ object, layer, x, y }) => {
        if (!object) return null;
        const t = cb.current;
        const html = layer.id === "lineas" ? t.textoLinea(object)
          : layer.id === "destinos" ? t.textoDestino(object)
          : layer.id === "origenes" ? t.textoOrigen(object)
          : t.textoParroquia(object.properties);
        if (!html) return null;
        const w = cont.current?.clientWidth ?? 9999, h = cont.current?.clientHeight ?? 9999;
        const ancho = Math.min(ANCHO_TIP, w - 12), alto = 220;
        let L = x + 14 + ancho <= w - 6 ? x + 14 : x - 14 - ancho;
        L = Math.max(6, Math.min(L, w - ancho - 6));
        let T = y + 14 + alto <= h - 6 ? y + 14 : y - 14 - alto;
        T = Math.max(6, T);
        return { html, style: { ...ESTILO_TIP, width: `${ancho}px`, marginLeft: `${L - x}px`, marginTop: `${T - y}px` } };
      },
    });
    map.addControl(ov);
    const sync = () => { setZoom(map.getZoom()); setRumbo(map.getBearing()); setEscala(calcularEscala(map)); };
    map.on("move", sync);
    map.on("load", sync);
    mapa.current = map;
    overlay.current = ov;
    // Si la página se abre en una pestaña en segundo plano el mapa nace con tamaño 0: se reajusta al mostrarse
    const ajustar = () => map.resize();
    const ro = new ResizeObserver(ajustar);
    ro.observe(cont.current.parentElement);
    document.addEventListener("visibilitychange", ajustar);
    return () => { ro.disconnect(); document.removeEventListener("visibilitychange", ajustar); map.remove(); };
  }, []);

  useEffect(() => {
    if (encuadre && mapa.current) mapa.current.fitBounds(encuadre, { padding: 50, maxZoom: 14, duration: 700 });
  }, [encuadre]);

  useEffect(() => {
    if (!overlay.current) return;
    const maxN = Math.max(1, ...lineas.map((l) => l.n));
    const maxD = Math.max(1, ...destinos.map((d) => d.n));
    const maxO = Math.max(1, ...origenes.map((o) => o.n));
    const elegidas = { type: "FeatureCollection", features: parroquias.features.filter((f) => f.properties.estudio && selP.includes(f.properties.estudio)) };
    overlay.current.setProps({
      layers: [
        new GeoJsonLayer({
          id: "parroquias",
          data: parroquias,
          pickable: true,
          autoHighlight: true,
          highlightColor: [...AMARILLO, 70],
          filled: true,
          stroked: true,
          lineWidthUnits: "pixels",
          getLineWidth: (f) => (f.properties.estudio ? 1.6 : 0.8),
          getLineColor: (f) => (f.properties.estudio ? [...NAVY, 220] : [...NAVY, 90]),
          getFillColor: (f) => colorParroquia(f.properties.estudio),
          updateTriggers: { getFillColor: [colorParroquia] },
          onClick: ({ object }) => object?.properties.estudio && cb.current.onElegirParroquia(object.properties.estudio),
        }),
        new GeoJsonLayer({ id: "area-urbana", data: contexto.areaUrbana, stroked: true, filled: false, lineWidthUnits: "pixels", getLineWidth: 2, getLineColor: [...NAVY, 200], getDashArray: [4, 3] }),
        new GeoJsonLayer({ id: "canton", data: contexto.canton, stroked: true, filled: false, lineWidthUnits: "pixels", getLineWidth: 2, getLineColor: [...NAVY, 160] }),
        new GeoJsonLayer({ id: "parroquia-elegida", data: elegidas, stroked: true, filled: false, lineWidthUnits: "pixels", getLineWidth: 3.5, getLineColor: [...AMARILLO, 255] }),
        capas.lineas && new LineLayer({
          id: "lineas",
          data: lineas,
          pickable: true,
          autoHighlight: true,
          highlightColor: [...AMARILLO, 255],
          widthUnits: "pixels",
          getSourcePosition: (l) => l.o,
          getTargetPosition: (l) => l.d,
          getWidth: (l) => 0.6 + 7 * (l.n / maxN) ** 0.6,
          getColor: (l) => [...l.color, 45 + Math.round(190 * (l.n / maxN) ** 0.5)],
          updateTriggers: { getWidth: [maxN], getColor: [maxN] },
        }),
        capas.destinos && new ScatterplotLayer({
          id: "destinos",
          data: destinos,
          pickable: true,
          autoHighlight: true,
          highlightColor: [...AMARILLO, 255],
          radiusUnits: "pixels",
          getPosition: (d) => d.pos,
          getRadius: (d) => 2.5 + 13 * Math.sqrt(d.n / maxD),
          getFillColor: [255, 255, 255, 220],
          stroked: true,
          lineWidthUnits: "pixels",
          getLineWidth: 1.5,
          getLineColor: [...NAVY, 255],
          updateTriggers: { getRadius: [maxD] },
        }),
        capas.origenes && new ScatterplotLayer({
          id: "origenes",
          data: origenes,
          pickable: true,
          autoHighlight: true,
          highlightColor: [...AMARILLO, 255],
          radiusUnits: "pixels",
          getPosition: (o) => o.pos,
          getRadius: (o) => 5 + 9 * Math.sqrt(o.n / maxO),
          getFillColor: (o) => (selC.includes(o.c) ? [...AMARILLO, 255] : o.n ? [...NAVY, 240] : [150, 150, 150, 200]),
          stroked: true,
          lineWidthUnits: "pixels",
          getLineWidth: 2,
          getLineColor: [255, 255, 255, 255],
          updateTriggers: { getRadius: [maxO], getFillColor: [selC] },
          onClick: ({ object }) => object && cb.current.onElegirComunidad(object.c),
        }),
        capas.origenes && zoom >= 10.3 && new TextLayer({
          id: "nombres-origen",
          data: origenes,
          sizeUnits: "pixels",
          getPosition: (o) => o.pos,
          getText: (o) => o.c.replace("Centro Parroquial ", "C. P. ").toUpperCase(),
          getSize: 11,
          getColor: [...NAVY, 255],
          getTextAnchor: "start",
          getAlignmentBaseline: "center",
          getPixelOffset: (o) => [10 + 9 * Math.sqrt(o.n / maxO), 0],
          updateTriggers: { getPixelOffset: [maxO] },
          fontFamily: "Arial, sans-serif",
          fontWeight: 700,
          characterSet: "auto",
          fontSettings: { sdf: true, fontSize: 64, buffer: 6 },
          outlineWidth: 3,
          outlineColor: [255, 255, 255, 235],
        }),
      ].filter(Boolean),
    });
  }, [parroquias, contexto, lineas, destinos, origenes, capas, colorParroquia, selP, selC, zoom]);

  const inicio = () => mapa.current?.easeTo({ ...VISTA, bearing: 0, pitch: 0 });
  const paso = escala.ancho / 4;
  const sub = escala.km < 1;
  const rotulos = [0, escala.km / 2, escala.km].map((v) => (sub ? Math.round(v * 1000) : v));

  return (
    <div className="map-canvas">
      <div ref={cont} style={{ position: "absolute", inset: 0 }} />

      <div className="map-navigation" role="group" aria-label="Controles de navegación del mapa">
        <button type="button" className="map-navigation__button map-navigation__button--zoom-in" aria-label="Acercar mapa" title="Acercar" onClick={() => mapa.current?.zoomIn()} />
        <button type="button" className="map-navigation__button map-navigation__button--zoom-out" aria-label="Alejar mapa" title="Alejar" onClick={() => mapa.current?.zoomOut()} />
        <button type="button" className="map-navigation__button map-navigation__button--home" aria-label="Volver a la vista inicial" title="Vista inicial" onClick={inicio}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11 12 4l8 7M6 9.5V20h12V9.5" /></svg>
        </button>
      </div>

      <div className="map-north" role="img" aria-label="Norte">
        <svg viewBox="0 0 24 34" aria-hidden="true">
          <g transform={`rotate(${-rumbo} 12 17)`}>
            <text x="12" y="10" textAnchor="middle">N</text>
            <path className="map-north__left" d="M12 13 L5 32 L12 27 Z" />
            <path className="map-north__right" d="M12 13 L19 32 L12 27 Z" />
          </g>
        </svg>
      </div>

      <div className="map-scale" role="img" aria-label={`Escala gráfica: ${sub ? escala.km * 1000 : escala.km} ${sub ? "m" : "km"}`}>
        <svg width={escala.ancho + 36} height="21" viewBox={`0 0 ${escala.ancho + 36} 21`} aria-hidden="true">
          <g transform="translate(8 0)">
            {rotulos.map((r, i) => <text key={i} x={(escala.ancho / 2) * i} y="10" textAnchor="middle">{r}</text>)}
            {[0, 1, 2, 3].map((i) => <rect key={i} className={i % 2 === 0 ? "map-scale__fill" : "map-scale__blank"} x={paso * i} y="15.5" width={paso} height="5" />)}
            <rect className="map-scale__frame" x="0" y="15.5" width={escala.ancho} height="5" />
            <text x={escala.ancho + 5} y="18" dominantBaseline="middle">{sub ? "m" : "km"}</text>
          </g>
        </svg>
      </div>
    </div>
  );
}
