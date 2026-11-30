// Campos del panel de filtros: etiqueta con ayuda, lista de casillas y rango de horas.
import { useId, useState } from "react";

export function Campo({ etiqueta, ayuda, children, id }) {
  const tip = useId();
  return (
    <div className="field">
      <span className="tooltip tooltip--top filter-panel__tooltip" aria-describedby={tip}>
        <label className="field__label" htmlFor={id}>{etiqueta}</label>
        <span id={tip} className="tooltip__content" role="tooltip">{ayuda}</span>
      </span>
      {children}
    </div>
  );
}

/** Lista desplegable con casillas: vacío = todas. */
export function CajaMulti({ id, opciones, sel, onCambio, todas = "Todas", conteo, colores }) {
  const [abierta, setAbierta] = useState(false);
  const texto = sel.length === 0 ? todas : sel.length === 1 ? sel[0] : `${sel.length} elegidas`;
  const alternar = (o) => onCambio(sel.includes(o) ? sel.filter((x) => x !== o) : [...sel, o]);
  return (
    <div className="av-combo" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setAbierta(false)}>
      <button type="button" id={id} className={`av-combo__caja av-multi__boton${sel.length ? " mv-activo" : ""}`} aria-expanded={abierta} aria-controls={`${id}-lista`}
        onClick={() => setAbierta((a) => !a)} onKeyDown={(e) => e.key === "Escape" && setAbierta(false)}>
        <span className="av-multi__texto">{texto}</span>
        <span className="av-combo__boton" aria-hidden="true">▾</span>
      </button>
      {abierta && (
        <div className="av-combo__lista av-multi__lista" id={`${id}-lista`} role="group" tabIndex={-1} onMouseDown={(e) => e.preventDefault()}>
          <label className="av-multi__todo">
            <input type="checkbox" className="av-check" checked={sel.length === 0} onChange={() => onCambio([])} />{todas}
          </label>
          {opciones.map((o) => (
            <label key={o}>
              <input type="checkbox" className="av-check" checked={sel.includes(o)} onChange={() => alternar(o)} />
              {colores && <span className="legend-swatch" style={{ background: `rgb(${colores[o]})` }} aria-hidden="true" />}
              <span className="mv-op">{o}</span>
              {conteo && <small className="mv-cuenta">{conteo.get(o) ?? 0}</small>}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** Rango de horas con dos tiradores (clases time-range de MOVIDATA). */
export function RangoHoras({ id, valor, onCambio }) {
  const [a, b] = valor;
  const izq = (a / 23) * 100, der = 100 - (b / 23) * 100;
  return (
    <div className="time-range">
      <div className="time-range__value">{a === 0 && b === 23 ? "Todo el día" : `${String(a).padStart(2, "0")}:00 a ${String(b).padStart(2, "0")}:59`}</div>
      <div className="time-range__sliders">
        <span className="time-range__selection" style={{ left: `${izq}%`, right: `${der}%` }} />
        <input id={id} type="range" className="time-range__slider--start" min={0} max={23} value={a} aria-label="Hora de salida desde"
          onChange={(e) => onCambio([Math.min(+e.target.value, b), b])} />
        <input type="range" className="time-range__slider--end" min={0} max={23} value={b} aria-label="Hora de salida hasta"
          onChange={(e) => onCambio([a, Math.max(+e.target.value, a)])} />
      </div>
      <div className="time-range__limits"><span>00:00</span><span>12:00</span><span>23:59</span></div>
    </div>
  );
}
