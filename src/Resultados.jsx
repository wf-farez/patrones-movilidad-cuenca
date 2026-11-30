// Gráficos por dimensión, horas, líneas de deseo principales y tabla cruzada.
import { useMemo, useState } from "react";
import { DIM, colores, contar, csv, num, pasa, pct } from "./lib/movilidad.js";

const GRAFICOS = ["g", "d", "m", "mo", "ta", "ti"];

/** Cada gráfico cuenta con todos los filtros menos el suyo; pulsar una barra la filtra. */
export function Graficos({ base, f, alternar, setHoras }) {
  return (
    <div className="pob-ficha">
      <p className="mv-nota">Pulsa una barra para filtrar por ella (pulsa otra vez para quitarla). Cada gráfico aplica todos los filtros salvo el suyo.</p>
      <div className="av-graficos">
        {GRAFICOS.slice(0, 3).map((k) => <Barras key={k} k={k} base={base} f={f} alternar={alternar} />)}
      </div>
      <Horas base={base} f={f} setHoras={setHoras} />
      <div className="av-graficos">
        {GRAFICOS.slice(3).map((k) => <Barras key={k} k={k} base={base} f={f} alternar={alternar} />)}
      </div>
    </div>
  );
}

function Barras({ k, base, f, alternar }) {
  const vs = useMemo(() => base.viajes.filter((v) => pasa(v, f, k)), [base, f, k]);
  const n = contar(vs, k);
  const cats = base.cats[k];
  const col = colores(k, cats);
  const max = Math.max(1, ...n.values());
  const sel = f[k];
  return (
    <div className="av-barras">
      <h4>{DIM[k].label}</h4>
      <ul>
        {cats.map((c) => {
          const x = n.get(c) ?? 0;
          return (
            <li key={c} className={`is-clic${sel.includes(c) ? " is-sel" : ""}${sel.length && !sel.includes(c) ? " av-apagado" : ""}`}
              onClick={() => alternar(k, c)} title={`${c}: ${num(x)} personas`}>
              <span className="av-barras__label">{c}</span>
              <span className="av-barras__pista"><span className="av-barras__barra" style={{ width: `${(x / max) * 100}%`, background: `rgb(${col[c]})` }} /></span>
              <span className="av-barras__valor">{pct(x, vs.length, 0)} <small>{num(x)}</small></span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Salidas y regresos por hora del día (columnas). Pulsar una hora filtra la salida por esa hora. */
function Horas({ base, f, setHoras }) {
  const vs = useMemo(() => base.viajes.filter((v) => pasa(v, f, "horas")), [base, f]);
  const sal = Array(24).fill(0), reg = Array(24).fill(0);
  vs.forEach((v) => { if (v.hs != null) sal[v.hs]++; if (v.hr != null) reg[v.hr]++; });
  const max = Math.max(1, ...sal, ...reg);
  const W = 720, H = 190, m = { l: 34, r: 8, t: 10, b: 26 }, ancho = (W - m.l - m.r) / 24;
  const y = (x) => m.t + (H - m.t - m.b) * (1 - x / max);
  const [a, b] = f.horas;
  const todo = a === 0 && b === 23;
  const marcas = [0, max / 2, max].map(Math.round);
  return (
    <div className="av-barras mv-horas">
      <h4>Horas de salida y regreso <span className="mv-ley"><i className="mv-sal" /> salida <i className="mv-reg" /> regreso</span></h4>
      <svg className="av-graf" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Personas por hora de salida y de regreso">
        {marcas.map((t) => <g key={t}><line className="av-graf__rej" x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} /><text x={m.l - 4} y={y(t) + 3} textAnchor="end">{num(t)}</text></g>)}
        {sal.map((s, h) => {
          const x0 = m.l + h * ancho, dentro = todo || (h >= a && h <= b);
          return (
            <g key={h} className="mv-hora" opacity={dentro ? 1 : 0.3} onClick={() => setHoras(a === h && b === h ? [0, 23] : [h, h])}>
              <title>{`${String(h).padStart(2, "0")}:00 · salen ${num(s)} · regresan ${num(reg[h])}`}</title>
              <rect x={x0} y={m.t} width={ancho} height={H - m.t - m.b} fill="transparent" />
              <rect className="mv-sal" x={x0 + 2} y={y(s)} width={ancho / 2 - 2} height={y(0) - y(s)} />
              <rect className="mv-reg" x={x0 + ancho / 2} y={y(reg[h])} width={ancho / 2 - 2} height={y(0) - y(reg[h])} />
              {h % 2 === 0 && <text x={x0 + ancho / 2} y={H - 10} textAnchor="middle">{String(h).padStart(2, "0")}</text>}
            </g>
          );
        })}
        <line className="av-graf__rej" x1={m.l} x2={W - m.r} y1={y(0)} y2={y(0)} />
      </svg>
    </div>
  );
}

export function LineasPrincipales({ vs }) {
  const filas = useMemo(() => {
    const m = new Map();
    for (const v of vs) {
      if (v.la == null) continue;
      const k = `${v.c}|${v.l}`;
      let r = m.get(k);
      if (!r) m.set(k, (r = { c: v.c, p: v.p, l: v.l, n: 0, ti: [], ta: [] }));
      r.n++;
      if (v.ti != null) r.ti.push(v.ti);
      if (v.ta != null) r.ta.push(v.ta);
    }
    return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 25);
  }, [vs]);
  const prom = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  return (
    <div className="pob-tabla">
      <div className="pob-tabla__scroll">
        <table>
          <thead><tr><th>Origen (comunidad)</th><th>Destino</th><th>Personas</th><th>Tiempo medio</th><th>Tarifa media</th></tr></thead>
          <tbody>
            {filas.map((r) => (
              <tr key={r.c + r.l}>
                <td>{r.c} <small className="mv-gris">{r.p}</small></td>
                <td>{r.l}</td>
                <td className="n"><strong>{num(r.n)}</strong></td>
                <td className="n">{num(prom(r.ti), 0)} min</td>
                <td className="n">${num(prom(r.ta), 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const DIMS_TABLA = ["p", "c", "g", "e", "d", "m", "mo", "ta", "ti"];

/** Tabla cruzada: filas × columnas, en personas o porcentajes. */
export function TablaCruzada({ base, vs, nombreSel, exportarMicro }) {
  const [filas, setFilas] = useState("p");
  const [cols, setCols] = useState("m");
  const [valor, setValor] = useState("n"); // n | fila | col
  const [orden, setOrden] = useState(null); // { k, d }

  const { rf, rc, M, totF, totC } = useMemo(() => {
    const rf = base.cats[filas].filter((c) => vs.some((v) => DIM[filas].valor(v) === c));
    const rc = base.cats[cols].filter((c) => vs.some((v) => DIM[cols].valor(v) === c));
    const M = new Map(), totF = new Map(), totC = new Map();
    for (const v of vs) {
      const a = DIM[filas].valor(v), b = DIM[cols].valor(v);
      M.set(`${a}|${b}`, (M.get(`${a}|${b}`) ?? 0) + 1);
      totF.set(a, (totF.get(a) ?? 0) + 1);
      totC.set(b, (totC.get(b) ?? 0) + 1);
    }
    return { rf, rc, M, totF, totC };
  }, [base, vs, filas, cols]);

  const celda = (a, b) => {
    const x = M.get(`${a}|${b}`) ?? 0;
    return valor === "n" ? x : valor === "fila" ? (x / (totF.get(a) || 1)) * 100 : (x / (totC.get(b) || 1)) * 100;
  };
  const fmt = (x) => (valor === "n" ? num(x) : `${num(x, 1)}`);
  const total = vs.length;
  const maxCelda = Math.max(1, ...rf.flatMap((a) => rc.map((b) => celda(a, b))));
  const filasOrd = orden ? [...rf].sort((a, b) => orden.d * ((orden.k === "_t" ? totF.get(a) : celda(a, orden.k)) - (orden.k === "_t" ? totF.get(b) : celda(b, orden.k)))) : rf;
  const ordenar = (k) => setOrden((o) => ({ k, d: o?.k === k ? -o.d : -1 }));
  const unidad = valor === "n" ? "personas" : valor === "fila" ? "% de la fila" : "% de la columna";

  const exportar = () => csv(
    `movilidad_rural_${filas}_por_${cols}_${valor}.csv`,
    [DIM[filas].label, ...rc, "Total"],
    [...filasOrd.map((a) => [a, ...rc.map((b) => (valor === "n" ? celda(a, b) : celda(a, b).toFixed(2))), valor === "n" ? totF.get(a) : valor === "fila" ? "100" : ((totF.get(a) / total) * 100).toFixed(2)]),
      ["Total", ...rc.map((b) => (valor === "n" ? totC.get(b) : valor === "fila" ? ((totC.get(b) / total) * 100).toFixed(2) : "100")), valor === "n" ? total : "100"]],
  );

  return (
    <div className="av-plan">
      <div className="mv-tabla-controles">
        <label>Filas<select value={filas} onChange={(e) => { setFilas(e.target.value); setOrden(null); }}>{DIMS_TABLA.map((k) => <option key={k} value={k}>{DIM[k].label}</option>)}</select></label>
        <label>Columnas<select value={cols} onChange={(e) => { setCols(e.target.value); setOrden(null); }}>{DIMS_TABLA.filter((k) => k !== "c").map((k) => <option key={k} value={k}>{DIM[k].label}</option>)}</select></label>
        <label>Valores<select value={valor} onChange={(e) => setValor(e.target.value)}>
          <option value="n">Personas</option><option value="fila">% de la fila</option><option value="col">% de la columna</option>
        </select></label>
      </div>
      <div className="pob-tabla">
        <div className="pob-tabla__barra">
          <strong>{DIM[filas].label} × {DIM[cols].label} · {nombreSel} · {unidad} · {num(total)} personas</strong>
          <span className="mv-botones">
            <button type="button" onClick={exportar}>Descargar tabla CSV</button>
            <button type="button" onClick={exportarMicro}>Datos filtrados CSV</button>
          </span>
        </div>
        <div className="pob-tabla__scroll mv-cruzada">
          <table>
            <thead>
              <tr>
                <th scope="col">{DIM[filas].label}</th>
                {rc.map((b) => <th key={b} scope="col" onClick={() => ordenar(b)}>{b}{orden?.k === b ? (orden.d > 0 ? " ▲" : " ▼") : ""}</th>)}
                <th scope="col" onClick={() => ordenar("_t")}>Total{orden?.k === "_t" ? (orden.d > 0 ? " ▲" : " ▼") : ""}</th>
              </tr>
            </thead>
            <tbody>
              {filasOrd.map((a) => (
                <tr key={a}>
                  <td>{a}</td>
                  {rc.map((b) => {
                    const x = celda(a, b);
                    return <td key={b} className="n" style={{ background: `rgb(35 80 27 / ${(0.04 + 0.5 * (x / maxCelda)).toFixed(3)})`, color: x / maxCelda > 0.6 ? "#fff" : undefined }}>{fmt(x)}</td>;
                  })}
                  <td className="n"><strong>{valor === "n" ? num(totF.get(a)) : valor === "fila" ? "100,0" : num((totF.get(a) / total) * 100, 1)}</strong></td>
                </tr>
              ))}
              <tr className="mv-total">
                <td>Total</td>
                {rc.map((b) => <td key={b} className="n">{valor === "n" ? num(totC.get(b)) : valor === "fila" ? num((totC.get(b) / total) * 100, 1) : "100,0"}</td>)}
                <td className="n">{valor === "n" ? num(total) : "100,0"}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
