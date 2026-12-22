/* Pestaña Resultado: cálculos de las Tablas 3 y 6 del TIF y gráficos (histograma de la referencia, regreso por grupo, prima con sus casos).
   Las funciones devuelven datos o SVG en texto; app.js los pone en la página. */
(function () {
  const fmt = (v, d = 1) => v == null || isNaN(v) ? "—" : Number(v).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const pc = v => v == null ? "—" : fmt(v * 100) + " %";
  const sg = (v, d = 1) => v == null || isNaN(v) ? "—" : (v >= 0 ? "+" : "−") + fmt(Math.abs(v), d);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const dia = f => f.slice(8, 10) + "/" + f.slice(5, 7) + "/" + f.slice(0, 4);
  // Números escritos a mano, como se usan en la Argentina: coma decimal y punto de miles. "2.000" es dos mil; "0.785" y "17.4" se aceptan como decimales
  function leerNum(texto) {
    const s = String(texto).replace(/\s/g, "").replace("−", "-");
    if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) return +s.replace(/\./g, "").replace(",", ".");
    return /^-?(\d+([.,]\d*)?|[.,]\d+)$/.test(s) ? +s.replace(",", ".") : NaN;
  }
  const EPS = 1e-9;
  // Frente al umbral (Tabla 7): supera, iguala o no supera
  const frente = (obs, u) => obs == null || u == null ? null : Math.abs(obs - u) < EPS ? "iguala" : obs > u ? "supera" : "no";
  const superadas = (sim, obs) => obs == null || !sim.length ? null : sim.filter(v => v < obs - EPS).length / sim.length;

  /* Tablas 3 y 6: prima media, 1/A y ruedas con el CO1 fuera de la banda, por empresa y por grupo. */
  function porEmpresa(emps) {
    const S = window.BIStats;
    return emps.map(e => {
      const usados = new Set(), r = { id: e.id, ruedas: 0, dentro: 0 };
      let ancho = 0, prima = 0;
      for (let t = e.i0; t <= e.i1; t++) {
        const k = e.kIdx[t], { min: lo, max: hi } = S.bandaDia(e.cals[k]._x, e.crp[t], e.cap[t]);   // sin redondear
        r.ruedas++; prima += S.primaK(e, k)[t]; ancho += hi - lo; usados.add(k);
        if (e.co1[t] >= lo && e.co1[t] <= hi) r.dentro++;
      }
      const unoA = [...usados].map(k => 100 / e.cals[k]._k.A);
      return { ...r, prima: prima / r.ruedas, ancho: ancho / r.ruedas, fuera: 1 - r.dentro / r.ruedas, unoAmin: Math.min(...unoA), unoAmax: Math.max(...unoA) };
    });
  }
  function porGrupo(filas, grupos) {
    return grupos.filter(g => g.tipo).map(g => {
      const f = filas.filter(x => g.ids.includes(x.id)), ruedas = f.reduce((a, x) => a + x.ruedas, 0), dentro = f.reduce((a, x) => a + x.dentro, 0);
      return { nombre: g.nombre, tipo: g.tipo, ruedas, dentro, fuera: 1 - dentro / ruedas, ancho: f.reduce((a, x) => a + x.ancho, 0) / f.length };
    });
  }

  // ancho de los intervalos en puntos porcentuales: con pocos casos la proporción toma pocos valores y un intervalo fino se ve como un peine
  const anchoBin = casos => casos >= 150 ? 1 : casos >= 70 ? 2 : 4;
  function intervalos(sim, casos) {
    const w = anchoBin(casos), v = sim.map(x => x * 100), lo = Math.floor(Math.min(...v) / w) * w, hi = Math.floor(Math.max(...v) / w) * w + w;
    const n = new Array(Math.round((hi - lo) / w)).fill(0);
    v.forEach(x => { n[Math.min(n.length - 1, Math.floor((x - lo) / w + EPS))]++; });
    return { w, lo, hi, n };
  }
  function histograma({ sim, obs, umbral, media, casos, pct, nombre }) {
    const b = intervalos(sim, casos), W = 640, H = 300, L = 42, R = 14, T = 66, B = 40, o = obs == null ? media * 100 : obs * 100;
    const lo = Math.min(b.lo, Math.floor(o) - 1), hi = Math.max(b.hi, Math.ceil(o) + 1), top = Math.max(...b.n);
    const x = v => L + (v - lo) / (hi - lo) * (W - L - R), y = n => H - B - n / top * (H - T - B), u = umbral * 100;
    const paso = [1, 2, 5, 10, 20].find(p => (hi - lo) / p <= 9) || 25;
    let g = "", barras = "";
    for (let v = Math.ceil(lo / paso) * paso; v <= hi; v += paso) g += `<text x="${x(v)}" y="${H - B + 16}" text-anchor="middle">${v} %</text>`;
    b.n.forEach((n, i) => { if (!n) return; const a = b.lo + i * b.w, x0 = x(a) + 1, an = Math.max(1, x(a + b.w) - x(a) - 2);
      barras += `<rect x="${x0.toFixed(1)}" y="${y(n).toFixed(1)}" width="${an.toFixed(1)}" height="${(H - B - y(n)).toFixed(1)}" data-tip="${n} de ${sim.length} corridas (${fmt(n / sim.length * 100)} %) con entre ${a} % y ${a + b.w} % de regresos"/>`; });
    g += `<clipPath id="r-cola"><rect x="${x(u)}" y="0" width="${Math.max(0, W - x(u))}" height="${H}"/></clipPath><g fill="var(--barra)">${barras}</g><g fill="var(--accent)" clip-path="url(#r-cola)" pointer-events="none">${barras.replace(/ data-tip="[^"]*"/g, "")}</g>`;
    g += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="var(--muted)"/><text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">Proporción de desvíos que regresan en cada corrida</text>`;
    const marca = (v, txt, fila, color, ancho, dash) => { const der = x(v) > W - 210, izq = x(v) < L + 190, a = txt.lado || (der ? "end" : "start"), an = a === "end" && izq ? "start" : a;
      return `<line x1="${x(v)}" x2="${x(v)}" y1="${14 + fila * 18}" y2="${H - B}" stroke="${color}" stroke-width="${ancho}" ${dash ? `stroke-dasharray="${dash}"` : ""}/><text x="${x(v) + (an === "end" ? -6 : 6)}" y="${19 + fila * 18}" text-anchor="${an}" class="r-et">${txt.t}</text>`; };
    g += marca(media * 100, { t: `Media ${pc(media)}`, lado: "end" }, 2, "var(--muted)", 1.5, "2 3");
    g += marca(u, { t: `Umbral P${String(pct).replace(".", ",")}: ${pc(umbral)}`, lado: "end" }, 1, "var(--ink)", 1.5, "5 3");
    if (obs != null) g += marca(o, { t: `Observado: ${pc(obs)}` }, 0, "var(--crude)", 3);
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(nombre)}: distribución de la proporción de regresos en ${sim.length} corridas sin reversión. Media ${pc(media)}, umbral ${pc(umbral)}, observado ${pc(obs)}.">${g}</svg>`;
  }

  /* Figura 8: proporción observada de cada grupo frente a la media y el umbral de su propia referencia. */
  function regresoPorGrupo(filas, elegido) {
    const W = 520, alto = 23, L = 116, R = 16, T = 8, B = 26, H = T + B + filas.length * alto, v = filas.flatMap(f => [f.obs.prop, f.u, f.ref]).filter(q => q != null).map(q => q * 100);
    const lo = Math.floor((Math.min(...v) - 2) / 10) * 10, hi = Math.ceil((Math.max(...v) + 2) / 10) * 10, x = q => L + (q * 100 - lo) / (hi - lo) * (W - L - R);
    let g = "";
    for (let q = lo; q <= hi; q += 10) g += `<line x1="${x(q / 100)}" x2="${x(q / 100)}" y1="${T}" y2="${H - B}" stroke="var(--line)"/><text x="${x(q / 100)}" y="${H - 8}" text-anchor="middle">${q} %</text>`;
    filas.forEach((f, i) => {
      const yy = T + alto * (i + .5), o = f.obs.prop, est = frente(o, f.u), tip = `${f.nombre}: ${f.obs.reg} de ${f.obs.reg + f.obs.no} desvíos regresan (${pc(o)}). Media de la referencia ${pc(f.ref)}, umbral ${pc(f.u)}`;
      g += `<g class="r-fila" data-g="${esc(f.nombre)}" data-tip="${esc(tip)}" tabindex="0" role="button" aria-pressed="${f.nombre === elegido}" aria-label="${esc(tip)}"><rect x="0" y="${yy - alto / 2}" width="${W}" height="${alto}" class="r-fondo"/>`;
      g += `<text x="${L - 10}" y="${yy + 4}" text-anchor="end" class="r-nom"${f.tipo === "total" ? ' style="font-weight:700"' : ""}>${esc(f.nombre)}</text>`;
      if (o != null && f.u != null) g += `<line x1="${x(f.ref)}" x2="${x(f.u)}" y1="${yy}" y2="${yy}" stroke="var(--muted)" stroke-width="1.5"/><line x1="${x(f.ref)}" x2="${x(f.ref)}" y1="${yy - 4}" y2="${yy + 4}" stroke="var(--muted)" stroke-width="1.5"/><line x1="${x(f.u)}" x2="${x(f.u)}" y1="${yy - 8}" y2="${yy + 8}" stroke="var(--ink)" stroke-width="2.5"/><circle cx="${x(o)}" cy="${yy}" r="5.5" fill="${est === "supera" ? "var(--crude)" : "var(--surface)"}" stroke="var(--crude)" stroke-width="2.5"/>`;
      g += "</g>";
    });
    return `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Proporción de regreso por grupo frente a su umbral">${g}</svg>`;
  }

  /* Figuras 1 a 6: prima diaria con el rango habitual vigente y los desvíos amplios. El rango se corta cuando entra un balance nuevo. */
  function primaCasos(e, color, elegido) {
    const S = window.BIStats, W = 1000, H = 340, L = 46, R = 16, T = 20, B = 30, P = [], lo = [], hi = [], z = S.PRINCIPAL.z;
    for (let t = e.i0; t <= e.i1; t++) { const k = e.kIdx[t], { m, s } = S.rangoK(e, k); P[t] = S.primaK(e, k)[t]; if (m[t] != null) { lo[t] = m[t] - z * s[t]; hi[t] = m[t] + z * s[t]; } }
    const v = [...P, ...lo, ...hi].filter(q => q != null).concat(0), a = Math.floor(Math.min(...v) / 20) * 20, b = Math.ceil(Math.max(...v) / 20) * 20, esc20 = (b - a) > 160 ? 40 : 20;
    const x = t => L + (t - e.i0) / (e.i1 - e.i0 || 1) * (W - L - R), y = q => T + (b - q) / (b - a || 1) * (H - T - B), pt = (t, q) => `${x(t).toFixed(1)},${y(q).toFixed(1)}`;
    let g = "";
    for (let q = Math.ceil(a / esc20) * esc20; q <= b; q += esc20) g += `<line x1="${L}" x2="${W - R}" y1="${y(q)}" y2="${y(q)}" stroke="${q === 0 ? "var(--ink)" : "var(--line)"}" stroke-width="${q === 0 ? 1.5 : 1}"/><text x="${L - 8}" y="${y(q) + 4}" text-anchor="end">${q > 0 ? "+" : q < 0 ? "−" : ""}${Math.abs(q)}</text>`;
    let mes = "", nMes = 0; const meses = new Set(e.fechas.slice(e.i0, e.i1 + 1).map(f => f.slice(0, 7))).size, cada = Math.max(1, Math.ceil(meses / 9));
    for (let t = e.i0; t <= e.i1; t++) { const m = e.fechas[t].slice(0, 7); if (m !== mes) { mes = m; if (nMes++ % cada === 0) g += `<text x="${x(t)}" y="${H - 10}" text-anchor="${t === e.i0 ? "start" : "middle"}">${m.slice(5)}/${m.slice(2, 4)}</text>`; } }
    const tramos = []; for (let t = e.i0; t <= e.i1; t++) { const u = tramos[tramos.length - 1]; if (u && u.k === e.kIdx[t]) u.b = t; else tramos.push({ k: e.kIdx[t], a: t, b: t }); }
    tramos.forEach((s, i) => {
      const ts = []; for (let t = s.a; t <= s.b; t++) if (lo[t] != null) ts.push(t);
      if (ts.length > 1) g += `<path d="M${ts.map(t => pt(t, hi[t])).join("L")}L${ts.slice().reverse().map(t => pt(t, lo[t])).join("L")}Z" fill="${color}" opacity=".18"/>`;
      if (i) g += `<line x1="${x(s.a)}" x2="${x(s.a)}" y1="${T}" y2="${H - B}" stroke="var(--muted)" stroke-dasharray="1 4" data-tip="${dia(e.fechas[s.a])}: entra el balance ${e.cals[s.k].periodo}"/>`;
    });
    const sel = e.ev.casos[elegido];
    if (sel) { const fin = Math.min(e.i1, sel.t + (sel.h || S.PRINCIPAL.plazo)); g += `<rect x="${x(sel.t)}" y="${T}" width="${Math.max(2, x(fin) - x(sel.t))}" height="${H - T - B}" fill="var(--crude)" opacity=".18"/>`; }
    g += `<path d="${tramos.map(s => { let d = ""; for (let t = s.a; t <= s.b; t++) d += (d ? "L" : "M") + pt(t, P[t]); return d; }).join("")}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>`;
    e.ev.casos.forEach((c, i) => {
      const cx = x(c.t), cy = y(P[c.t]), marca = c.reg === 1 ? `<circle cx="${cx}" cy="${cy}" r="5" fill="var(--ok)" stroke="var(--surface)" stroke-width="1.5"/>`
        : c.reg === 0 ? `<path d="M${cx - 5},${cy - 5}l10,10m0,-10l-10,10" stroke="var(--surface)" stroke-width="5"/><path d="M${cx - 5},${cy - 5}l10,10m0,-10l-10,10" stroke="var(--bad)" stroke-width="2.5"/>` : `<rect x="${cx - 4}" y="${cy - 4}" width="8" height="8" fill="var(--surface)" stroke="var(--muted)" stroke-width="2"/>`;
      g += `<g class="r-caso" data-c="${i}" data-tip="${esc(textoCaso(e, c))}">${marca}<circle cx="${cx}" cy="${cy}" r="11" fill="transparent"/></g>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(e.id)}: prima diaria, rango habitual y desvíos amplios">${g}<text x="${L}" y="${T - 8}">Prima, USD/bbl</text></svg>`;
  }
  const textoCaso = (e, c) => `${dia(e.fechas[c.t])}: la prima se aleja ${sg(c.d0, 1)} USD/bbl de su media. ` +
    (c.reg === 1 ? `Regresa en ${c.h} ${c.h === 1 ? "rueda" : "ruedas"}.` : c.reg === 0 ? `No regresa en ${window.BIStats.PRINCIPAL.plazo} ruedas.` : "Censurado: faltan ruedas para evaluarlo.") + (c.cruza ? " En el plazo entra un balance nuevo." : "");

  window.BIResultado = { leerNum, porEmpresa, porGrupo, intervalos, histograma, regresoPorGrupo, primaCasos, textoCaso, frente, superadas, fmt, pc, sg, dia };
})();
