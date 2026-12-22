(function () {
  const M = window.MotorBrent, R = window.BIResultado;
  const CAMPOS = {
    prod_crudo_kbd: ["Producción de crudo", "kbbl/d"], prod_otros_kboed: ["Producción gas + NGL", "kboe/d"],
    precio_otros_usd_boe: ["Precio gas + NGL (fijo)", "USD/boe"], diferencial_pct: ["Diferencial de realización vs Brent", "%"],
    regalias_pct: ["Regalías", "%"], retencion_pct: ["Derechos de exportación", "%"], lifting_usd_boe: ["Lifting cost", "USD/boe"],
    otros_costos_usd_boe: ["Otros costos (G&A, transporte)", "USD/boe"], capex_musd_anual: ["Capex anual", "MUSD"],
    dda_usd_boe: ["Amortización fiscal", "USD/boe"], tasa_impuesto: ["Tasa de impuesto", "%"],
    reservas_1p_mmboe: ["Reservas probadas (1P)", "MMboe"], crecimiento_anual: ["Crecimiento de producción", "%/año"],
    anios_crecimiento: ["Años de crecimiento", "años"], declino_anual: ["Declino posterior", "%/año"],
    deuda_neta_musd: ["Deuda neta", "MUSD"], minoritarios_musd: ["Intereses minoritarios", "MUSD"],
    ebitda_no_up_12m_musd: ["EBITDA no-upstream, 12 meses", "MUSD"], valor_no_upstream_musd: ["Valor segmentos no-upstream", "MUSD"], rf: ["Tasa libre de riesgo", "%"], beta: ["Beta", "—"],
    erp: ["Prima de mercado", "%"], crp: ["Prima riesgo país", "%"], lambda_crp: ["Exposición al riesgo país (λ)", "—"],
    kd: ["Costo de la deuda", "%"], peso_deuda: ["Peso de la deuda D/V", "%"]
  };
  const PCT = new Set(Object.entries(CAMPOS).filter(([, v]) => v[1].startsWith("%")).map(([k]) => k));
  const SINT = { prod_crudo_kbd: 100, prod_otros_kboed: 20, precio_otros_usd_boe: 20, diferencial_pct: 0.1, regalias_pct: 0.12,
    retencion_pct: 0, lifting_usd_boe: 10, otros_costos_usd_boe: 5, capex_musd_anual: 800, dda_usd_boe: 12, tasa_impuesto: 0.3,
    reservas_1p_mmboe: 400, crecimiento_anual: 0.05, anios_crecimiento: 3, declino_anual: 0.1, deuda_neta_musd: 1000,
    minoritarios_musd: 0, ebitda_no_up_12m_musd: 0, valor_no_upstream_musd: 0, rf: 0.04, beta: 1.1, erp: 0.05, crp: 0, lambda_crp: 1, kd: 0.07, peso_deuda: 0.3 };

  const $ = s => document.querySelector(s);
  const fmt = (v, d = 2) => v == null || isNaN(v) ? "—" : Number(v).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const musd = v => v == null ? "—" : (Math.abs(v) >= 1000 ? fmt(v / 1000, 1) + " B" : fmt(v, 0) + " M");
  const fecha = ts => ts ? new Date(ts * 1000).toLocaleDateString("es-AR", { day: "2-digit", month: "short" }) : "—";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  let D, sel = null, over = {}, overs = {}, proyeccion = {}, sintetico = false;   // ediciones por empresa: viven hasta recargar la página
  // Versión de los otros costos de YPF y Petrobras (web/entrega.js): dentro de la ventana de la tesis, los del TIF entregado
  const segunVersion = v => v === "entrega" && window.BIEntrega ? window.BIEntrega.aplicar(D) : D;
  const versionPorFecha = hasta => hasta <= TIF[1] ? "entrega" : "corregida";

  function cargar() {
    const raw = $("#datos").textContent.trim();
    if (raw && !raw.startsWith("/*")) return Promise.resolve(JSON.parse(raw));
    return fetch("data.json", { cache: "no-store" }).then(r => r.json());
  }
  const refBrent = () => {
    const b = D.brent, c = b.curva || [];
    if (D.brent_referencia === "spot") return b.spot.at(-1)[1];
    if (D.brent_referencia === "promedio_curva_12m") return c.slice(0, 12).reduce((s, x) => s + x.precio, 0) / Math.min(12, c.length);
    return b.primera_linea?.precio;
  };

  function tape() {
    const b = D.brent, sp = b.spot?.at(-1), c = b.curva || [];
    const c12 = c.slice(0, 12), prom = c12.reduce((s, x) => s + x.precio, 0) / (c12.length || 1);
    const ok = D.empresas.filter(e => e.resultado.estado === "ok").length;
    $("#tape").innerHTML = [
      ["CO1 · primer futuro de Brent", fmt(b.primera_linea?.precio), `Referencia de la prima · Yahoo BZ=F · ${fecha(b.primera_linea?.ts)}`],
      ["Brent spot (Dated)", fmt(sp?.[1]), `Solo comparación · FRED · ${sp?.[0] ?? "—"}`],
      ["Curva: promedio 12 m", fmt(prom), `${c12.length} contratos · ${c12[0]?.vencimiento ?? ""} a ${c12.at(-1)?.vencimiento ?? ""}`],
      ["USD / BRL", fmt(D.fx?.usd_brl, 4), "BCB PTAX venta"],
      ["Empresas calibradas", `${ok} / ${D.empresas.length}`, "con inputs completos y citados"]
    ].map(([l, v, s]) => `<div><span class="lbl">${l}</span><span class="v">${v}</span><span class="s">${esc(s)}</span></div>`).join("");
    const gap = sp && b.primera_linea ? sp[1] - b.primera_linea.precio : null;
    $("#estado-banner").innerHTML = ok === 0
      ? `<strong>Todavía no hay implícitos.</strong> Los datos de mercado y de balance se actualizan solos. Lo que falta son los inputs operativos (producción, costos, capex, reservas, diferencial) y los parámetros de WACC, que el equipo carga con su fuente en <span class="mono">inputs/operativos.csv</span>. ${gap != null && Math.abs(gap) > 5 ? `Ojo: hoy el spot y la 1ª línea difieren en USD ${fmt(gap, 1)}, así que la elección de qué Brent se usa como referencia cambia la lectura.` : ""}`
      : `<strong>${ok} de ${D.empresas.length} empresas calibradas automáticamente.</strong> La prima compara cada implícito con el CO1 (primer futuro de Brent). Leer el nivel con cuidado: la producción es plana y el horizonte termina con las reservas probadas (7.4), así que los recursos no probados no entran y el implícito tiende a salir alto; la banda no cubre ese sesgo de especificación (8.3). Las integradas cargan además una estimación gruesa de la refinación.`;
  }

  const DIAS_CURVA = 10;   // un contrato sin cotizar hace más de 10 días no se dibuja: mezcla precios de fechas distintas
  function rail() {
    const todos = D.brent.curva || [], ult = Math.max(...todos.map(c => c.ts || 0)), vieja = c => c.ts && ult - c.ts > DIAS_CURVA * 86400;
    const c = todos.filter(p => !vieja(p)), viejos = todos.filter(vieja), sp = D.brent.spot?.at(-1)?.[1];
    const W = 900, H = 300, L = 48, Rm = 170, T = 16, B = 34;
    const vals = [...c.map(x => x.precio), sp, ...D.empresas.map(e => e.resultado.brent_implicito).filter(Boolean)].filter(v => v != null);
    const lo = Math.floor((Math.min(...vals) - 10) / 10) * 10, hi = Math.ceil((Math.max(...vals) + 10) / 10) * 10;
    const mes = p => +p.vencimiento.slice(0, 4) * 12 + +p.vencimiento.slice(5, 7), m0 = c.length ? mes(c[0]) - 1 : 0, m1 = c.length ? mes(c.at(-1)) : 1;
    const y = v => T + (hi - v) / (hi - lo) * (H - T - B), x = m => L + (m - m0) / (m1 - m0 || 1) * (W - L - Rm);
    let g = "";
    for (let v = lo; v <= hi; v += 10) g += `<line x1="${L}" x2="${W - Rm}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    for (let m = m0 + 1; m <= m1; m += 3) g += `<text x="${x(m)}" y="${H - 12}" text-anchor="middle">${String((m - 1) % 12 + 1).padStart(2, "0")}/${String(Math.floor((m - 1) / 12)).slice(2)}</text>`;
    g += `<polyline points="${c.map(p => `${x(mes(p))},${y(p.precio)}`).join(" ")}" fill="none" stroke="var(--ink)" stroke-width="2.5"/>` + c.map(p => `<circle cx="${x(mes(p))}" cy="${y(p.precio)}" r="3" fill="var(--ink)"/><circle cx="${x(mes(p))}" cy="${y(p.precio)}" r="10" fill="transparent" data-tip="Futuro ${p.vencimiento.slice(5)}/${p.vencimiento.slice(0, 4)}: ${fmt(p.precio)} · cotización del ${fecha(p.ts)}"/>`).join("");
    if (sp != null) g += `<circle cx="${x(m0)}" cy="${y(sp)}" r="5" fill="none" stroke="var(--ink)" stroke-width="2"/><text x="${x(m0) + 9}" y="${y(sp) + 4}">spot ${fmt(sp, 1)}</text>`;
    const xr = W - Rm + 18, sinValor = D.empresas.filter(e => e.resultado.brent_implicito == null);
    g += `<line x1="${xr - 8}" x2="${xr - 8}" y1="${T}" y2="${H - B}" stroke="var(--line)"/>`;
    D.empresas.filter(e => e.resultado.brent_implicito != null).map(e => ({ e, v: e.resultado.brent_implicito, yy: y(e.resultado.brent_implicito) })).sort((a, b) => a.yy - b.yy)
      .reduce((prev, it) => { const yy = Math.max(it.yy, prev + 14);
        g += `<line x1="${L}" x2="${xr - 8}" y1="${it.yy}" y2="${it.yy}" stroke="${COL[it.e.id]}" stroke-width="1.5" stroke-dasharray="3 4"/><text x="${xr}" y="${yy + 4}" style="fill:var(--ink)"><tspan style="fill:${COL[it.e.id]}">■</tspan> ${it.e.id} ${fmt(it.v, 1)}</text>`; return yy; }, -99);
    sinValor.forEach((e, k) => { g += `<text x="${xr}" y="${H - B - k * 15}">${e.id} · pendiente</text>`; });
    $("#rail").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Curva de futuros Brent e implícitos por empresa">${g}<text x="${L}" y="${T - 4}">USD/bbl</text></svg>`;
    const co1 = D.brent.primera_linea?.precio, cual = c.findIndex(p => p.precio === co1), mm = p => `${p.vencimiento.slice(5)}/${p.vencimiento.slice(0, 4)}`;
    $("#rail-nota").textContent = [cual > 0 ? `El CO1 de Yahoo (${fmt(co1)}) ya corresponde al contrato ${mm(c[cual])}; el ${mm(c[0])} todavía cotiza a ${fmt(c[0].precio)}.` : "",
      viejos.length ? `No se dibuja ${viejos.map(p => `${mm(p)} (última cotización: ${fecha(p.ts)})`).join(", ")}.` : ""].filter(Boolean).join(" ");
  }

  function spark(serie, color) {
    if (!serie?.length) return "";
    const v = serie.map(p => p[1]), mn = Math.min(...v), mx = Math.max(...v), w = 280, h = 36;
    const pts = v.map((p, k) => `${(k / (v.length - 1) * w).toFixed(1)},${(h - 2 - (p - mn) / (mx - mn || 1) * (h - 4)).toFixed(1)}`);
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polygon points="0,${h} ${pts.join(" ")} ${w},${h}" fill="${color}" opacity=".14"/><polyline points="${pts.join(" ")}" fill="none" stroke="${color}" stroke-width="1.5"/></svg>`;
  }
  const chipPerfil = e => `<span class="chip ${e.perfil === "pure-play" ? "pure" : "int"}">${e.perfil === "pure-play" ? "Perfil puro" : "Integrada"}</span>`;
  const sg = (v, d = 1) => v == null || isNaN(v) ? "—" : (v >= 0 ? "+" : "") + fmt(v, d);
  const chipEstado = e => e.resultado.estado === "ok" ? `<span class="chip ok">Calibrada</span>` : `<span class="chip pend">Faltan ${e.resultado.faltan?.length ?? "?"} inputs</span>`;

  // Crecimiento implícito: g anual durante N años que hace que el implícito sea igual al CO1 (escenario de diagnóstico, ver Supuestos)
  const txtCrec = (r, corto = false) => !r ? "—" : r.estado === "ok" ? `${fmt(r.valor * 100, 1)} % anual × ${r.anios} años`
    : corto ? { no_hace_falta: "no hace falta crecer", inalcanzable: "inalcanzable con las 1P", no_monotono: "no informativo" }[r.estado]
    : { no_hace_falta: "no hace falta crecer: con producción plana y capex de mantenimiento el implícito ya queda en el CO1 o por debajo.",
        inalcanzable: "inalcanzable: ni creciendo 100 % anual las reservas 1P alcanzan para justificar la capitalización.",
        no_monotono: "no se informa: el valor no crece con el crecimiento." }[r.estado];

  function cards() {
    $("#cards").innerHTML = D.empresas.map(e => `
      <button class="card" data-id="${e.id}" aria-label="Abrir ${esc(e.nombre)}">
        <div class="head"><div><h3>${esc(e.nombre)}</h3><span class="tk">${esc(e.ticker_precio)} · ${esc(e.mercado ? e.region : "")}</span></div>${chipPerfil(e)}</div>
        ${spark(e.mercado.serie_1y, COL[e.id])}
        <div class="kv">
          <div><span class="lbl">Cotización</span><span class="v">${esc(e.mercado.moneda || "")} ${fmt(e.mercado.precio)}</span></div>
          <div><span class="lbl">Capitalización</span><span class="v">USD ${musd(e.mercado.cap_musd)}</span></div>
        </div>
        <div class="implied"><span class="lbl">Brent implícito</span><span class="v">${e.resultado.brent_implicito != null ? fmt(e.resultado.brent_implicito, 1) : "—"}</span>${chipEstado(e)}</div>
        ${e.resultado.brent_implicito != null ? `<div class="note">Prima <b class="num">${sg(e.resultado.brent_implicito - refBrent())}</b> USD/bbl frente al CO1 (${fmt(refBrent(), 1)})</div>` : ""}
        ${e.resultado.crecimiento_implicito ? `<div class="note">Crecimiento que iguala al CO1: <b${e.resultado.crecimiento_implicito.estado === "ok" ? ' class="num"' : ""}>${txtCrec(e.resultado.crecimiento_implicito, true)}</b></div>` : ""}
      </button>`).join("");
    document.querySelectorAll(".card").forEach(b => b.onclick = () => { abrir(b.dataset.id); tab("empresa"); });
  }

  const TABS = ["resultado", "serie", "hoy", "empresa", "como", "fuentes"];
  function tab(id, historial = true) {
    document.querySelectorAll("nav.tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === id));
    document.querySelectorAll("section[role=tabpanel]").forEach(s => s.hidden = s.id !== id);
    window.scrollTo(0, 0);
    // enlace por vista (#/serie, #/empresa/VIST): sirve para abrirla directo desde la presentación
    const h = `#/${id}${id === "empresa" && sel ? "/" + sel : ""}`;
    if (historial && location.hash !== h) try { history.pushState(null, "", h); } catch (e) {}
  }
  function irAlEnlace() {
    const [, id, empresa] = location.hash.split("/");
    if (id === "empresa" && empresa !== sel && D.empresas.some(e => e.id === empresa)) abrir(empresa);
    tab(TABS.includes(id) ? id : "resultado", false);
  }

  const emp = () => D.empresas.find(e => e.id === sel);
  function valores() {
    const e = emp(), v = {};
    Object.keys(CAMPOS).forEach(k => {
      if (sintetico) v[k] = { valor: over[k] ?? SINT[k], origen: "sintetico" };
      else if (over[k] != null) v[k] = { valor: over[k], origen: e.inputs[k]?.origen ?? "faltante", editado: true, fuente: e.inputs[k]?.fuente };
      else if (e.inputs[k]) v[k] = { ...e.inputs[k] };
      else v[k] = { valor: null, origen: "faltante" };
    });
    return v;
  }

  function abrir(id) {
    sel = id; over = overs[id] = overs[id] || {}; sintetico = false;
    $("#sel").innerHTML = D.empresas.map(e => `<button aria-pressed="${e.id === id}" data-id="${e.id}">${e.id}</button>`).join("");
    document.querySelectorAll("#sel button").forEach(b => b.onclick = () => { abrir(b.dataset.id); tab("empresa"); });
    const e = emp();
    $("#ficha").innerHTML = `
      <div class="chips" style="margin-bottom:10px">${chipPerfil(e)}<span class="chip">${esc(e.region)}</span><span class="chip">Despejabilidad: ${esc(e.despejabilidad)}</span></div>
      <h2 style="font-size:26px">${esc(e.nombre)}</h2><p class="note">${esc(e.razon_social)} · ${esc(e.mercado ? e.mercado.fuente : "")}</p>
      <p>${esc(e.descripcion)}</p>
      <p><b>Por qué está en el panel.</b> ${esc(e.por_que_esta)}</p>
      <p><b>Cuidado.</b> ${esc(e.cuidado)}</p>
      ${e.dato_fuente ? `<p class="note">Dato verificado: ${esc(e.dato_fuente.texto)} — <a href="${esc(e.dato_fuente.url)}" target="_blank" rel="noopener">fuente</a></p>` : ""}
      <div class="kv" style="margin-top:12px">
        <div><span class="lbl">Cotización</span><span class="v">${esc(e.mercado.moneda || "")} ${fmt(e.mercado.precio)}</span></div>
        <div><span class="lbl">Capitalización</span><span class="v">USD ${musd(e.mercado.cap_musd)}</span></div>
        <div><span class="lbl">Referencia natural</span><span>${esc(e.referencia_natural)}</span></div>
        <div><span class="lbl">Fundamentals</span><span>${{ sec_xbrl: "SEC XBRL + yfinance (auto)", cvm_itr: "CVM ITR + yfinance (auto)", yf_se: "yfinance + Secretaría de Energía (auto)", bloomberg: "Bloomberg + releases citados" }[e.fuente_fundamentals] ?? "—"}</span></div>
      </div>
      <p class="note" style="margin-top:10px">${e.mercado.nota_cap ? "Capitalización: " + esc(e.mercado.nota_cap) + "." : "Capitalización pendiente: falta cargar las acciones en circulación (6-K)."} <a href="${esc(e.ir_url)}" target="_blank" rel="noopener">Relación con inversores</a></p>`;
    tablaInputs(); calcular();
  }

  const enCampo = (k, v) => String(+(PCT.has(k) ? v * 100 : +v).toFixed(4)).replace(".", ",");
  function pista(k, texto, error = false) { const el = $("#le-" + k); if (el) { el.textContent = texto; el.classList.toggle("error", error); } }
  function tablaInputs() {
    const v = valores();
    $("#inputs").innerHTML = `<thead><tr><th>Input</th><th>Unidad</th><th>Valor</th><th>Origen</th><th>Fuente</th></tr></thead><tbody>` +
      Object.entries(CAMPOS).map(([k, [lab, u]]) => {
        const x = v[k], val = x.valor == null ? "" : enCampo(k, x.valor);
        const cls = x.valor == null ? "miss" : (x.editado ? "edited" : "");
        const url = String(x.fuente || "").match(/https?:\/\/\S+/);
        const fte = (x.fuente ? (url ? `<a href="${esc(url[0])}" target="_blank" rel="noopener">${esc(String(x.fuente).startsWith("http") ? "link" : String(x.fuente).split(/https?:/)[0] || "link")}</a>` : esc(x.fuente)) : "") + (x.nota && !sintetico ? `<div>${esc(x.nota)}</div>` : "") + (x.fecha ? `<div class="mono">${esc(x.fecha)}</div>` : "");
        return `<tr><td>${lab}</td><td class="mono">${u}</td><td><input id="in-${k}" data-k="${k}" class="${cls}" inputmode="decimal" value="${val}" placeholder="—" aria-label="${lab}"><span class="leido" id="le-${k}"></span></td>
          <td><span class="orig ${x.origen}">${x.origen === "edgar" && !String(x.fuente).includes("sec.gov") ? "Reporte" : { edgar: "EDGAR", bloomberg: "Bloomberg", automatico: "Automático", derivado: "Calculado", macro: "Mercado", semilla: "Reporte citado", supuesto: "Supuesto", parametro: "Parámetro", equipo: "Equipo", faltante: "Falta", sintetico: "Sintético" }[x.origen]}</span></td><td class="note">${fte}</td></tr>`;
      }).join("") + "</tbody>";
    document.querySelectorAll("#inputs input").forEach(inp => {
      inp.oninput = () => {
        const k = inp.dataset.k, vacio = inp.value.trim() === "", n = R.leerNum(inp.value), mal = !vacio && isNaN(n);
        if (vacio || mal) delete over[k]; else over[k] = PCT.has(k) ? n / 100 : n;
        inp.classList.toggle("mal", mal); inp.classList.toggle("edited", !vacio && !mal); inp.classList.toggle("miss", vacio && valores()[k].valor == null);
        const cargado = valores()[k].valor;
        pista(k, mal ? "No es un número: se usa el dato cargado" : vacio ? (cargado == null ? "" : `Vacío: se usa ${enCampo(k, cargado)}`) : `Se usa ${n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`, mal);
        calcular();
      };
    });
  }

  // El valor de hoy no es el último punto de la serie: la serie deja fijos los parámetros desde que se publica cada balance (7.4)
  function notaSerie(e) {
    const s = D.historia?.series[e.id]; if (!s?.fecha.length) return "";
    return `<p class="note">En Serie histórica, al ${R.dia(s.fecha.at(-1))}, da <b class="num">${fmt(s.implicito.at(-1), 1)}</b>. Difiere porque la serie deja fijas las tasas y la beta desde que se publicó el último balance y acá se usan las de hoy; la deuda neta y otros datos del balance también pueden venir de otra fuente.</p>`;
  }
  function calcular() {
    const e = emp(), v = valores(), i = {}; const faltan = [];
    Object.keys(CAMPOS).forEach(k => { if (v[k].valor == null) faltan.push(CAMPOS[k][0]); else i[k] = +v[k].valor; });
    // refinación (7.4): sigue al WACC, al horizonte y al EBITDA editados, salvo que se pise el valor a mano
    if (over.valor_no_upstream_musd != null) i.ebitda_no_up_12m_musd = 0;
    else if (i.ebitda_no_up_12m_musd && !faltan.length) i.valor_no_upstream_musd = M.valorRefinacion(i);
    // campos que dependen de otros: el valor calculado se ve en su fila y se avisa si una edición no tiene efecto
    const noUp = $("#in-valor_no_upstream_musd"); if (noUp && !sintetico && over.valor_no_upstream_musd == null && document.activeElement !== noUp && i.valor_no_upstream_musd != null) noUp.value = enCampo("valor_no_upstream_musd", i.valor_no_upstream_musd);
    if (over.crecimiento_anual && !i.anios_crecimiento) pista("crecimiento_anual", "Sin efecto hasta cargar los años de crecimiento", true);
    else if (over.crecimiento_anual) pista("crecimiento_anual", "");
    const acc = e.inputs.acciones_mm?.valor ?? e.fundamentals.acciones_mm;
    let cap = sintetico ? null : e.mercado.cap_musd;
    const box = $("#e-res");
    if (faltan.length || (!cap && !sintetico)) {
      box.innerHTML = `<h2>Brent implícito</h2><div class="result"><span class="big">—</span><span>Faltan ${faltan.length} inputs para correr el despeje${!cap ? " y la capitalización" : ""}.</span></div>
        <p class="note">Faltan: ${faltan.slice(0, 12).join(", ")}${faltan.length > 12 ? "…" : ""}</p>
        <p class="note">Podés completarlos a mano arriba para simular, o probar el caso sintético para ver cómo responde la herramienta.</p>`;
      return;
    }
    if (sintetico) cap = M.valorPatrimonio(SINT, 75);   // capitalización fija: al editar un insumo, el implícito se mueve
    if (!isFinite(M.valorPatrimonio(i, 75))) { box.innerHTML = `<h2>Brent implícito</h2><div class="result"><span class="big">—</span><span>Con estos insumos el modelo no se puede calcular: revisá producción, reservas y tasas.</span></div>`; return; }
    const bi = M.brentImplicito(i, cap), bd = M.banda(i, cap), sens = M.sensibilidad(i, cap).slice(0, 5), ref = refBrent();
    const crec = bi.estado === "ok" && ref ? M.crecimientoImplicito(i, cap, ref) : null;
    const prima = bi.valor == null ? null : bi.valor - ref, enBanda = bd.min != null && ref >= bd.min && ref <= bd.max;   // 7.1: solo fuera de la banda se lee como información del mercado
    const lectura = bi.valor == null ? "" : enBanda ? `El CO1 (${fmt(ref, 1)}) cae dentro de la banda: esta prima no se lee como información del mercado.` : `La cotización incorpora un barril <b>${prima > 0 ? "más caro" : "más barato"}</b> que el CO1 (${fmt(ref, 1)}). Es una lectura condicionada al modelo.`;
    const est = { debajo: "El valor del modelo supera la capitalización aun con Brent USD 10: revisar inputs.", encima: "Ni con Brent USD 300 el modelo alcanza la capitalización: revisar inputs.", no_monotono: "El valor no crece con el Brent: no hay despeje informativo." }[bi.estado] || "";
    box.innerHTML = `<h2>Brent implícito</h2>
      ${sintetico ? `<div class="banner warn" style="margin:8px 0"><strong>Caso sintético.</strong> Insumos de prueba y capitalización fabricada para que, sin cambios, el despeje dé 75. No representa a ${esc(e.nombre)}.</div>` : ""}
      <div class="result"><span class="big">${bi.valor != null ? fmt(bi.valor, 1) : "—"}</span>
        <span>USD/bbl · banda ${fmt(bd.min, 1)} – ${fmt(bd.max, 1)} · WACC ${fmt(M.wacc(i) * 100, 1)} %</span>
        ${prima != null ? `<span><b>Prima ${sg(prima)}</b> USD/bbl · banda de la prima ${bd.min != null ? `${sg(bd.min - ref)} a ${sg(bd.max - ref)}` : "—"}</span>` : ""}<span>${lectura}${est}</span></div>
      ${sintetico ? "" : notaSerie(e)}
      ${crec ? `<h3 style="font-size:15px;margin-top:14px">Crecimiento que iguala al CO1</h3>
      <p><b class="num">${txtCrec(crec)}</b></p>
      <p class="note">Cuánto tendría que crecer la producción para que el implícito sea igual al CO1 (${fmt(ref, 1)}). Durante ${crec.anios} años crece con el capex actual y después queda plana con capex de mantenimiento (DD&amp;A por boe); el horizonte sigue cortado en las reservas 1P. Es un diagnóstico del sesgo del caso base, no una proyección. <button type="button" class="linkbtn" data-sup="crecimiento">Ver supuestos</button></p>` : ""}
      <h3 style="font-size:15px;margin-top:14px">Qué mueve el resultado (input ±10 %)</h3>
      <div class="tbl"><table><thead><tr><th>Input</th><th>−10 %</th><th>+10 %</th></tr></thead><tbody>
      ${sens.map(s => `<tr><td>${CAMPOS[s.input][0]}</td><td class="num">${fmt(s.menos10, 1)}</td><td class="num">${fmt(s.mas10, 1)}</td></tr>`).join("")}</tbody></table></div>
      <div class="range" style="margin-top:14px"><label class="lbl" for="proy">Proyección condicional · Brent <span class="num" id="proy-v">${fmt(ref, 0)}</span></label>
        <input type="range" id="proy" min="30" max="160" step="1" value="${proyeccion[sel] ?? Math.round(ref)}"><div id="proy-out" class="num"></div></div>`;
    const upd = () => {
      const b = +$("#proy").value, vp = M.valorPatrimonio(i, b); $("#proy-v").textContent = b;
      if (vp <= 0) { $("#proy-out").textContent = `Con este Brent el modelo da un patrimonio negativo (USD ${musd(vp)}): no hay precio por acción.`; return; }
      if (sintetico || !acc) { $("#proy-out").textContent = `Valor del patrimonio: USD ${musd(M.valorPatrimonio(i, b))}`; return; }
      const fx = e.moneda_cotizacion === "BRL" ? D.fx.usd_brl : 1;
      const p = M.precioObjetivo(i, b, acc, e.ratio_adr_acciones, fx);
      $("#proy-out").innerHTML = `Precio por acción según el modelo: ${e.moneda_cotizacion} ${fmt(p)} <span class="note">(hoy ${fmt(e.mercado.precio)})</span>`;
    };
    $("#proy").oninput = () => { proyeccion[sel] = +$("#proy").value; upd(); }; upd();
  }

  function fuentes() {
    $("#gen").textContent = `data.json generado ${new Date(D.generado).toLocaleString("es-AR")}`;
    const nom = { "mercado.json": "Cotizaciones (Yahoo Finance)", "brent.json": "Brent spot FRED + curva ICE", "fx.json": "USD/BRL (BCB PTAX)", "fund_sec.json": "Balances EOG (SEC XBRL)", "fund_cvm.json": "Balances PRIO, Petrobras (CVM)", "fund_yf.json": "Estados financieros de las 6 (yfinance)", "ar_se.json": "Producción y reservas operadas VIST, YPF (Secretaría de Energía)", "edgar.json": "Releases y 10-Q/10-K (SEC EDGAR)", "macro.json": "rf, ERP, betas (FRED, Damodaran) y Medanito (SE)", "serie.json": "Serie histórica del Brent (Bloomberg, Yahoo y FRED)", "riesgo_pais.json": "Riesgo país de Argentina: EMBI (ArgentinaDatos)" };
    $("#t-fuentes").innerHTML = `<thead><tr><th>Fuente</th><th>Estado</th><th>Última actualización</th></tr></thead><tbody>` +
      D.fuentes_estado.map(f => `<tr><td>${nom[f.archivo] || f.archivo}</td><td><span class="st ${f.estado === "ok" ? "ok" : f.estado === "desactualizado" ? "desactualizado" : "sin"}"></span>${f.estado}</td><td class="mono">${f.actualizado ? new Date(f.actualizado).toLocaleString("es-AR") : "—"}</td></tr>`).join("") +
      `<tr><td>Inputs editados por el equipo (inputs/operativos.csv)</td><td><span class="st ${D.empresas.some(e => Object.values(e.inputs).some(v => v.origen === "equipo")) ? "ok" : "sin"}"></span>${D.empresas.some(e => Object.values(e.inputs).some(v => v.origen === "equipo")) ? "con datos" : "sin cargar"}</td><td class="mono">—</td></tr></tbody>`;
    $("#t-fund").innerHTML = `<thead><tr><th>Empresa</th><th>Cierre</th><th>Deuda</th><th>Caja</th><th>Deuda neta</th><th>Acciones (MM)</th><th>Fuente</th></tr></thead><tbody>` +
      D.empresas.map(e => { const f = e.fundamentals; return `<tr><td><b>${e.id}</b></td><td class="mono">${f.fecha ?? "—"}</td><td class="num">${musd(f.deuda_musd)}</td><td class="num">${musd(f.caja_musd)}</td><td class="num">${musd(f.deuda_neta_musd ?? e.inputs.deuda_neta_musd?.valor)}</td><td class="num">${fmt(f.acciones_mm ?? e.inputs.acciones_mm?.valor, 1)}</td><td class="note">${esc(f.fuente || (e.inputs.deuda_neta_musd?.fuente ?? "—"))}</td></tr>`; }).join("") + "</tbody>";
  }

  function docsEdgar() {
    const filas = Object.entries(D.edgar || {}).flatMap(([e, r]) => Object.entries(r.docs || {}).map(([k, d]) =>
      `<tr><td><b>${e}</b></td><td>${esc(k)}</td><td class="mono">${esc(d.periodo)}</td><td class="mono">${esc(d.fecha)}</td><td><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.url.split("/").pop())}</a></td><td class="note">${(r.fallas || []).length ? esc(r.fallas.join("; ")) : "todos los campos leídos"}</td></tr>`));
    $("#t-edgar").innerHTML = `<thead><tr><th>Empresa</th><th>Documento</th><th>Período</th><th>Publicado</th><th>Archivo</th><th>Lectura</th></tr></thead><tbody>${filas.join("")}</tbody>`;
  }

  // Supuestos del modelo (config/supuestos.json → data.json): un grupo por bloque, con dónde vive cada supuesto
  function supuestos() {
    const S = D.supuestos || { grupos: [] };
    $("#sup-intro").textContent = S.intro || "";
    $("#sup-body").innerHTML = S.grupos.map(g => `<section class="sup-g" id="sup-${esc(g.id)}"><h3>${esc(g.titulo)}</h3><ul>${
      g.items.map(x => `<li><b>${esc(x.supuesto)}</b> ${esc(x.detalle || "")}${x.donde ? `<span class="donde">${esc(x.donde)}</span>` : ""}${
        x.por_que ? `<details class="porque"><summary>¿Por qué?</summary><p>${esc(x.por_que)}</p></details>` : ""}</li>`).join("")}</ul></section>`).join("");
  }
  function abrirSup(id) {
    const dl = $("#supuestos"); if (dl.showModal) dl.showModal(); else dl.setAttribute("open", "");
    const g = id && document.getElementById("sup-" + id); if (g) g.scrollIntoView({ block: "start" });
  }

  let filtroArea = "Todas";
  function notas() {
    const N = D.notas || { importante: [], pendientes: [] };
    const abiertos = N.pendientes.filter(p => p.estado !== "resuelto");
    $("#notas-fecha").textContent = `Actualizado ${N.actualizado || "—"} · ${abiertos.length} pendientes abiertos (${abiertos.filter(p => p.prioridad === "alta").length} de prioridad alta). Se edita en config/pendientes.json.`;
    $("#n-imp").innerHTML = N.importante.map(x => `<div class="imp"><h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p></div>`).join("");
    const orden = { alta: 0, media: 1, baja: 2 };
    const areas = ["Todas", ...new Set(N.pendientes.map(p => p.area))];
    const lista = N.pendientes.filter(p => filtroArea === "Todas" || p.area === filtroArea)
      .sort((a, b) => (a.estado === "resuelto") - (b.estado === "resuelto") || orden[a.prioridad] - orden[b.prioridad]);
    $("#n-pen").innerHTML = `<div class="filtros">${areas.map(a => `<button aria-pressed="${a === filtroArea}" data-a="${esc(a)}">${esc(a)}</button>`).join("")}</div>` +
      lista.map(p => `<div class="pen ${p.estado === "resuelto" ? "resuelto" : ""}"><span class="pri ${p.prioridad}">${p.prioridad}</span><span class="txt">${esc(p.tarea)}<span class="area">${esc(p.area)}</span></span><span class="est">${esc(p.estado)}</span></div>`).join("");
    document.querySelectorAll("#n-pen .filtros button").forEach(b => b.onclick = () => { filtroArea = b.dataset.a; notas(); });
    // alertas generadas por los datos de hoy
    const al = [];
    D.empresas.forEach(e => {
      const sup = Object.entries(e.inputs).filter(([, v]) => v.origen === "supuesto").map(([k]) => CAMPOS[k]?.[0] || k);
      if (sup.length) al.push(["media", `${e.id}: ${sup.length} inputs con supuesto — ${sup.join(", ")}`]);
      Object.entries(e.inputs).filter(([, v]) => v.nota && /⚠️|OPERAD|revisar/i.test(v.nota)).forEach(([k, v]) => al.push(["media", `${e.id} · ${CAMPOS[k]?.[0] || k}: ${v.nota}`]));
      if (e.mercado.nota_cap && e.mercado.nota_cap.includes("⚠️")) al.push(["alta", `${e.id}: ${e.mercado.nota_cap}`]);
      if (e.resultado.estado !== "ok") al.push(["alta", `${e.id}: sin despeje (${e.resultado.estado}${e.resultado.faltan ? " — faltan " + e.resultado.faltan.join(", ") : ""})`]);
    });
    Object.entries(D.edgar || {}).forEach(([e, r]) => (r.fallas || []).forEach(f => al.push(["alta", `${e} · EDGAR: ${f}`])));
    (D.fuentes_estado || []).filter(f => f.estado !== "ok").forEach(f => al.push(["alta", `Fuente ${f.archivo}: ${f.estado}`]));
    $("#n-aut").innerHTML = `<p class="note">Se generan solas en cada actualización a partir de los datos de hoy.</p>` +
      (al.length ? al.map(([p, t]) => `<div class="pen"><span class="pri ${p}">${p}</span><span class="txt">${esc(t)}</span><span></span></div>`).join("") : "<p>Sin alertas.</p>");
  }
  function notasTab(id) {
    document.querySelectorAll(".dlg-tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.n === id));
    ["n-imp", "n-pen", "n-aut"].forEach(x => $("#" + x).hidden = x !== id);
  }


  // ------------------------------------------------------------------ serie histórica
  const COL = { VIST: "var(--s1)", YPF: "var(--s2)", EOG: "var(--s3)", SU: "var(--s4)", PRIO: "var(--s5)", PBR: "var(--s6)" };
  const H = { desde: null, hasta: null, ref: "brent_1l", vista: "implicito", ver: "entrega", activos: new Set() };
  const HI = () => segunVersion(H.ver).historia;
  function hInit() {
    const hi = D.historia; if (!hi) { $("#h-chart").innerHTML = "<p class='note'>Todavía no se generó la serie histórica (python -m pipeline.historia).</p>"; return; }
    const ids = Object.keys(hi.series).filter(e => hi.series[e].fecha.length);
    ids.forEach(e => H.activos.add(e));
    const todas = ids.flatMap(e => hi.series[e].fecha).sort();
    const f0 = todas[0], f1 = todas.at(-1);
    const menos1a = (() => { const d = new Date(f1); d.setFullYear(d.getFullYear() - 1); return d.toISOString().slice(0, 10); })();
    const presets = [["Ventana de la tesis 3T24–2T26", TIF[0], TIF[1]], ["Último año", menos1a, f1], ["Todo", f0, f1]];
    H.desde = TIF[0]; H.hasta = TIF[1]; $("#h-ref").value = H.ref; $("#h-vista").value = H.vista; $("#h-ver").value = H.ver;
    const rango = (a, b) => { H.desde = a; H.hasta = b; H.ver = versionPorFecha(b); $("#h-desde").value = a; $("#h-hasta").value = b; $("#h-ver").value = H.ver; hDraw(); };
    $("#h-desde").min = $("#h-hasta").min = f0; $("#h-desde").max = $("#h-hasta").max = f1;
    $("#h-desde").value = H.desde; $("#h-hasta").value = H.hasta;
    $("#h-presets").innerHTML = presets.map(([n, a, b]) => `<button class="btn" data-a="${a}" data-b="${b}">${n}</button>`).join("");
    document.querySelectorAll("#h-presets button").forEach(b => b.onclick = () => rango(b.dataset.a, b.dataset.b));
    $("#h-desde").onchange = $("#h-hasta").onchange = () => rango($("#h-desde").value, $("#h-hasta").value);
    $("#h-ver").onchange = () => { H.ver = $("#h-ver").value; hDraw(); };
    $("#h-ref").onchange = () => { H.ref = $("#h-ref").value; hDraw(); };
    $("#h-vista").onchange = () => { H.vista = $("#h-vista").value; hDraw(); };
    $("#h-emp").innerHTML = D.empresas.map(e => `<button data-e="${e.id}" aria-pressed="${H.activos.has(e.id)}" ${ids.includes(e.id) ? "" : "disabled title='Sin serie'"}><i style="background:${COL[e.id]}"></i>${e.id}</button>`).join("");
    document.querySelectorAll("#h-emp button").forEach(b => b.onclick = () => { const e = b.dataset.e; H.activos.has(e) ? H.activos.delete(e) : H.activos.add(e); b.setAttribute("aria-pressed", H.activos.has(e)); hDraw(); });
    const inicio = Object.fromEntries(ids.map(e => [e, hi.series[e].fecha[0]]));
    $("#h-nota").textContent = "Cobertura: " + D.empresas.map(e => `${e.id} desde ${inicio[e.id] || "—"}`).join(" · ") +
      `. CO1 de Bloomberg hasta ${hi.co1_bloomberg_hasta || "—"}; lo que falta y lo posterior, Yahoo BZ=F. PRIO y Suncor: estados contables de Bloomberg y operativos de sus releases (link por dato). Con una sola empresa elegida se dibuja su banda de sensibilidad.`;
    hDraw();
  }
  const enRango = f => f >= H.desde && f <= H.hasta;
  function refSerie() { const r = D.historia[H.ref]; return Object.fromEntries(r.fecha.map((f, i) => [f, r.valor[i]])); }
  function refAl(ref, fechasOrd, f) { let lo = 0, hi = fechasOrd.length - 1, best = null; while (lo <= hi) { const m = (lo + hi) >> 1; if (fechasOrd[m] <= f) { best = fechasOrd[m]; lo = m + 1; } else hi = m - 1; } return best ? ref[best] : null; }
  function hDraw() {
    document.querySelectorAll("#h-presets button").forEach(b => b.setAttribute("aria-pressed", b.dataset.a === H.desde && b.dataset.b === H.hasta));
    $("#h-ver-nota").textContent = H.ver === "entrega" ? "YPF y Petrobras se muestran con los otros costos del TIF entregado. La corrección posterior baja el nivel de sus implícitos." : "YPF y Petrobras se muestran con los otros costos corregidos el 18/11, después de la entrega: su nivel no coincide con el de las tablas del TIF.";
    const hi = HI(), act = [...H.activos].filter(e => hi.series[e]?.fecha.length);
    const ref = refSerie(), refF = Object.keys(ref).sort();
    const fechas = [...new Set([...refF.filter(enRango), ...act.flatMap(e => hi.series[e].fecha.filter(enRango))])].sort();
    if (fechas.length < 2) { $("#h-chart").innerHTML = "<p class='note'>No hay datos en ese rango.</p><div class='tip' id='h-tip' hidden></div>"; hTest(act, ref, refF); return; }
    const W = 1000, Hh = 400, L = 46, R = 118, T = 14, B = 52;
    const t = f => Date.parse(f), t0 = t(fechas[0]), t1 = t(fechas.at(-1));
    const x = f => L + (t(f) - t0) / (t1 - t0 || 1) * (W - L - R);
    const esPrima = H.vista === "prima", val = (v, f) => v == null ? null : esPrima ? (ref[f] == null ? null : v - ref[f]) : v;   // prima: solo ruedas con acción y referencia (6.1)
    const vis = esPrima ? [0] : fechas.map(f => ref[f]);
    act.forEach(e => { const s = hi.series[e]; s.fecha.forEach((f, i) => { if (enRango(f) && s.implicito[i] != null) { vis.push(val(s.implicito[i], f)); if (act.length === 1) { vis.push(val(s.banda_min[i], f), val(s.banda_max[i], f)); } } }); });
    const visOk = vis.filter(v => v != null), lo = Math.floor(Math.min(...visOk) / 20) * 20, hiV = Math.ceil(Math.max(...visOk) / 20) * 20;
    const y = v => T + (hiV - v) / (hiV - lo || 1) * (Hh - T - B);
    let g = "";
    for (let v = lo; v <= hiV; v += 20) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    const meses = []; { const d = new Date(fechas[0].slice(0, 7) + "-01"); while (d <= new Date(fechas.at(-1))) { meses.push(d.toISOString().slice(0, 10)); d.setMonth(d.getMonth() + 1); } }
    const paso = Math.max(1, Math.ceil(meses.length / 12));
    meses.forEach((m, k) => { if (m >= fechas[0] && k % paso === 0) g += `<line x1="${x(m)}" x2="${x(m)}" y1="${Hh - B}" y2="${Hh - B + 4}" stroke="var(--muted)"/><text x="${x(m)}" y="${Hh - B + 16}" text-anchor="middle">${m.slice(5, 7)}/${m.slice(2, 4)}</text>`; });
    const path = pts => { let d = "", pen = false; pts.forEach(([f, v]) => { if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${x(f).toFixed(1)},${y(v).toFixed(1)}`; pen = true; }); return d; };
    // banda (una sola empresa)
    if (act.length === 1) {
      const s = hi.series[act[0]], idx = s.fecha.map((f, i) => i).filter(i => enRango(s.fecha[i]) && val(s.banda_min[i], s.fecha[i]) != null && val(s.banda_max[i], s.fecha[i]) != null);
      if (idx.length) g += `<path d="M${idx.map(i => `${x(s.fecha[i]).toFixed(1)},${y(val(s.banda_max[i], s.fecha[i])).toFixed(1)}`).join("L")}L${idx.slice().reverse().map(i => `${x(s.fecha[i]).toFixed(1)},${y(val(s.banda_min[i], s.fecha[i])).toFixed(1)}`).join("L")}Z" fill="${COL[act[0]]}" opacity=".15"/>`;
    }
    const nomRef = H.ref === "brent_1l" ? "CO1" : "Spot";
    g += esPrima ? `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="var(--ink)" stroke-width="2"/>`
      : `<path d="${path(refF.filter(enRango).map(f => [f, ref[f]]))}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="${H.ref === "brent_1l" ? "0" : "5 3"}"/>`;
    const finales = esPrima ? [] : [[nomRef, "var(--ink)", (() => { const f = refF.filter(enRango).at(-1); return f ? ref[f] : null; })()]];
    act.forEach(e => { const s = hi.series[e]; const pts = s.fecha.map((f, i) => [f, val(s.implicito[i], f)]).filter(([f]) => enRango(f));
      g += `<path d="${path(pts)}" fill="none" stroke="${COL[e]}" stroke-width="2" stroke-linejoin="round"/>`;
      const ult = pts.filter(p => p[1] != null).at(-1); if (ult) finales.push([e, COL[e], ult[1]]);
      // recalibraciones
      (hi.calibraciones[e] || []).filter(k => !k.faltan.length && enRango(k.publicado)).forEach(k => g += `<path d="M${x(k.publicado)},${Hh - B - 1}l-4,-7h8z" fill="${COL[e]}"><title>${e}: entra el balance ${k.periodo} (publicado ${k.publicado})</title></path>`);
    });
    // etiquetas directas al final, separadas
    finales.filter(f => f[2] != null).map(f => ({ n: f[0], c: f[1], yy: y(f[2]), v: f[2] })).sort((a, b) => a.yy - b.yy)
      .reduce((prev, it) => { it.yy = Math.max(it.yy, prev + 13); g += `<text x="${W - R + 6}" y="${it.yy + 4}" style="fill:var(--ink);font-weight:600"><tspan style="fill:${it.c}">■</tspan> ${esc(it.n)} ${fmt(it.v, 0)}</text>`; return it.yy; }, -99);
    g += `<text x="${L}" y="${T - 2}">USD/bbl</text><line id="h-cross" x1="0" x2="0" y1="${T}" y2="${Hh - B}" stroke="var(--muted)" stroke-dasharray="3 3" visibility="hidden"/>`;
    g += `<rect id="h-hit" x="${L}" y="${T}" width="${W - L - R}" height="${Hh - T - B}" fill="transparent"/>`;
    $("#h-chart").innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esPrima ? "Prima de Brent implícito diaria por empresa" : "Brent implícito diario por empresa y Brent de referencia"}">${g}</svg><div class="tip" id="h-tip" hidden></div>`;
    const svg = $("#h-chart svg"), tip = $("#h-tip"), cross = $("#h-cross");
    const idxs = Object.fromEntries(act.map(e => [e, Object.fromEntries(hi.series[e].fecha.map((f, i) => [f, i]))]));
    $("#h-hit").onmousemove = ev => {
      const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W;
      const tt = t0 + (px - L) / (W - L - R) * (t1 - t0); let f = fechas[0];
      for (const ff of fechas) { if (t(ff) <= tt) f = ff; else break; }
      cross.setAttribute("x1", x(f)); cross.setAttribute("x2", x(f)); cross.setAttribute("visibility", "visible");
      const filas = [[nomRef, refAl(ref, refF, f), "var(--ink)"], ...act.map(e => { const i = idxs[e][f]; const s = hi.series[e]; return [e + (i != null ? ` <span class="note">(${s.periodos[s.cal_idx[i]]})</span>` : ""), i != null ? val(s.implicito[i], f) : null, COL[e]]; })];
      tip.innerHTML = `<b>${f}</b>` + filas.map(([n, v, c]) => `<div><span><span style="color:${c}">■</span> ${n}</span><span>${fmt(v, 1)}</span></div>`).join("");
      tip.hidden = false; const cw = $("#h-chart").clientWidth; const lx = (x(f) / W) * r.width;
      tip.style.left = Math.min(lx + 12, cw - 200) + "px"; tip.style.top = "12px";
    };
    $("#h-hit").onmouseleave = () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); };
    hTest(act, ref, refF); hCal(); hRefi(ref);
  }
  // sensibilidad al valor de refinación (objetivos a y b): cada escenario cambia solo ese término en cada balance
  function hRefi(ref) {
    const S = window.BIStats, hi = HI(); if (!S) return;
    const ESC = [["Caso base: flujos con horizonte finito (7.4)", v => v], ["Caso base −30 %", v => v * .7], ["Caso base +30 %", v => v * 1.3],
      ["Perpetuidad sin crecimiento (tiene valor terminal)", (v, r, x) => (x.ebitda_no_up_12m_musd || 0) * (1 - x.tasa_impuesto) / r], ["Sin refinación", () => 0]];
    const primas = (id, fn) => { const s = hi.series[id], cal = Object.fromEntries(hi.calibraciones[id].map(k => [k.periodo, S.plano(k)])), o = {};
      s.fecha.forEach((f, i) => { if (!enRango(f) || ref[f] == null || s.cap_musd[i] == null) return;
        o[f] = S.despejeDia(cal[s.periodos[s.cal_idx[i]]], s.crp[i], s.cap_musd[i], fn) - ref[f]; }); return o; };
    const INT = ["YPF", "SU", "PBR"], PARES = [["VIST", "YPF"], ["EOG", "SU"], ["PRIO", "PBR"]];
    const filas = ESC.map(([n, fn]) => { const P = Object.fromEntries(D.empresas.map(e => [e.id, primas(e.id, fn)]));
      const celdaP = id => { const v = Object.values(P[id]); return v.length ? sg(S.media(v)) : "—"; };
      const celdaD = ([a, b]) => { const d = Object.keys(P[a]).filter(f => P[b][f] != null).map(f => P[a][f] - P[b][f]); return d.length ? `${sg(S.media(d))} (${fmt(d.filter(v => v > 0).length / d.length * 100, 0)} %)` : "—"; };
      return `<tr><td>${esc(n)}</td>${INT.map(id => `<td class="num">${celdaP(id)}</td>`).join("")}${PARES.map(p => `<td class="num">${celdaD(p)}</td>`).join("")}</tr>`; });
    $("#h-refi").innerHTML = `<thead><tr><th>Valor de refinación</th>${INT.map(id => `<th class="num">Prima ${id}</th>`).join("")}${PARES.map(([a, b]) => `<th class="num">${a} − ${b}</th>`).join("")}</tr></thead><tbody>${filas.join("")}</tbody>`;
  }
  function hTest(act, ref, refF) {
    const hi = HI();
    const corr = (a, b) => { const n = a.length; if (n < 3) return null; const ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
      let sab = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return sab / Math.sqrt(sa * sb); };
    const filas = act.map(e => { const s = hi.series[e]; const pares = s.fecha.map((f, i) => [f, s.implicito[i], ref[f]]).filter(([f, v, r]) => enRango(f) && v != null && r != null);
      if (!pares.length) return `<tr><td><b>${e}</b></td><td colspan="8" class="note">Sin datos en el rango</td></tr>`;
      const pr = pares.map(p => p[1] - p[2]), n = pares.length, media = pr.reduce((a, b) => a + b, 0) / n;
      const sd = Math.sqrt(pr.reduce((a, b) => a + (b - media) ** 2, 0) / Math.max(1, n - 1)), mag = pr.reduce((a, b) => a + Math.abs(b), 0) / n, pos = pr.filter(v => v > 0).length / n;
      const sem = pares.filter((_, i) => i % 5 === 0); const dI = [], dR = []; for (let i = 1; i < sem.length; i++) { dI.push(sem[i][1] - sem[i - 1][1]); dR.push(sem[i][2] - sem[i - 1][2]); }
      const c = corr(dI, dR), mi = pares.reduce((a, p) => a + p[1], 0) / n, mr = pares.reduce((a, p) => a + p[2], 0) / n;
      return `<tr><td><b>${e}</b></td><td class="num">${n}</td><td class="num">${fmt(mi, 1)}</td><td class="num">${fmt(mr, 1)}</td><td class="num">${sg(media)}</td><td class="num">${fmt(mag, 1)}</td><td class="num">${fmt(sd, 1)}</td><td class="num">${fmt(pos * 100, 0)} %</td><td class="num">${c == null ? "—" : fmt(c, 2)}</td></tr>`; });
    $("#h-test").innerHTML = `<thead><tr><th>Empresa</th><th>Ruedas</th><th>Implícito medio</th><th>Referencia media</th><th>Prima media (signo)</th><th>|Prima| media (magnitud)</th><th>Desvío estándar (variabilidad)</th><th>Ruedas con prima positiva</th><th>Correl. variaciones semanales</th></tr></thead><tbody>${filas.join("")}</tbody>`;
  }
  function hCal() {
    const hi = D.historia;
    $("#h-cal").innerHTML = `<thead><tr><th>Empresa</th><th>Trimestre</th><th>Publicado</th><th>Estado</th><th>Arrastrados</th><th>Documentos</th></tr></thead><tbody>` +
      Object.entries(hi.calibraciones).flatMap(([e, ls]) => ls.filter(k => enRango(k.publicado) || (k.publicado < H.desde)).slice(-12).map(k =>
        `<tr><td><b>${e}</b></td><td class="mono">${k.periodo}</td><td class="mono">${k.publicado}</td><td>${k.faltan.length ? `<span class="chip pend">faltan ${k.faltan.length}</span>` : `<span class="chip ok">completa</span>`}</td><td class="note">${esc(k.arrastrados.join(", ")) || "—"}</td><td class="note">${Object.entries(k.docs || {}).map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(" · ") || "release citado"}</td></tr>`)).join("") + "</tbody>";
  }

  // ---------- prueba de la hipótesis y descarga a Excel (web/excel_stats.js, web/excel.js)
  const TIF = ["2024-07-01", "2026-06-30"], PCT_TIF = 95;
  const X = { activos: new Set(), pct: PCT_TIF, ver: "entrega", sim: null, grupo: "Total", emp: null, caso: -1, corrida: 0, res: null, sens: null, t: null };
  const pc = R.pc, miles = v => v.toLocaleString("es-AR");
  const pctTxt = () => String(X.pct).replace(".", ",");
  const simDelTif = () => { const d = window.BIStats.ajuste(); return X.sim.corridas === d.corridas && X.sim.semilla === d.semilla; };
  const enVentana = () => $("#x-desde").value === TIF[0] && $("#x-hasta").value === TIF[1];
  const esTesis = () => enVentana() && X.activos.size === D.empresas.length && X.pct === PCT_TIF && X.ver === "entrega" && simDelTif();
  const veredicto = f => f == null ? "—" : `<span class="${{ supera: "si", iguala: "", no: "no" }[f]}">${{ supera: "Sí", iguala: "Iguala", no: "No" }[f]}</span>`;
  const pp = v => v == null ? "—" : R.sg(v * 100) + " pp";

  function xEstado() {       // qué configuración se está viendo: la de la tesis u otra
    const t = esTesis(), n = X.activos.size, a = $("#x-desde").value, b = $("#x-hasta").value;
    $("#x-chip").textContent = t ? "Configuración de la tesis" : a && b && (a < TIF[0] || b > TIF[1]) ? "Fuera de la ventana de la tesis: exploratorio" : "Configuración modificada";
    $("#x-chip").classList.toggle("aviso", !t); $("#x-tesis").hidden = t;
    $("#x-resumen").textContent = `${a && b ? `${R.dia(a)} a ${R.dia(b)}` : "—"} · ${n} ${n === 1 ? "empresa" : "empresas"} · P${pctTxt()} · costos ${X.ver === "entrega" ? "de la entrega" : "corregidos"}`;
    $("#b-ajuste").classList.toggle("cambiado", !simDelTif());
    return t;
  }
  function xPintar() {       // con el percentil solo cambia el umbral: no hace falta volver a simular
    const r = X.res, S = window.BIStats, tesis = xEstado(); if (!r) return;
    const Q = X.pct / 100, gs = r.grupos.map(g => { const u = S.percentil(g.sim, Q); return { ...g, u, ref: g.sim.length ? S.media(g.sim) : null, frente: R.frente(g.obs.prop, u), pos: R.superadas(g.sim, g.obs.prop) }; });
    const T = gs[gs.length - 1], o = T.obs, sens = X.sens && X.sens.map(s => ({ ...s, u: S.percentil(s.sim, Q) }));
    const kp = [["Desvíos amplios", o.n], ["Regresan en 10 ruedas", o.reg], ["Proporción de regreso", pc(o.prop)], ["Media sin reversión", pc(T.ref)], [`Umbral (P${pctTxt()})`, pc(T.u)], ["Corridas superadas", pc(T.pos)],
      ["Sensibilidades que superan", sens ? `${sens.filter(s => R.frente(s.prop, s.u) === "supera").length} de ${sens.length}` : "…"]];
    $("#x-kpis").innerHTML = kp.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join("");
    const sup = T.frente === "supera", frase = { supera: "supera", iguala: "iguala", no: "no supera" }[T.frente];
    $("#x-lect").textContent = T.frente == null ? "No hay desvíos amplios para evaluar con esta configuración."
      : tesis ? `La hipótesis ${sup ? "se sostiene" : "no se sostiene"}: regresa a su rango habitual el ${pc(o.prop)} de los desvíos amplios, ${sup ? "por encima del" : "sin superar el"} umbral de ${pc(T.u)}.`
      : `Con esta configuración regresa el ${pc(o.prop)} de los desvíos amplios: ${frase} el umbral de ${pc(T.u)}. Es una lectura exploratoria; la hipótesis se evalúa con la configuración de la tesis.`;
    const g = gs.find(x => x.nombre === X.grupo) || T, hayGrafico = g.sim.length && g.u != null;
    $("#r-histo-sub").textContent = `${g.nombre} · ${miles(X.sim.corridas)} corridas, semilla ${X.sim.semilla}. ${g.pos == null ? "" : `Lo observado supera al ${pc(g.pos)} de las corridas; en color, las que quedan sobre el umbral.`}`;
    $("#r-histo").innerHTML = hayGrafico ? R.histograma({ sim: g.sim, obs: g.obs.prop, umbral: g.u, media: g.ref, casos: g.obs.n, pct: X.pct, nombre: g.nombre }) : "<p class='note'>Sin desvíos para este grupo.</p>";
    $("#r-grupos").innerHTML = gs.some(x => x.u != null) ? R.regresoPorGrupo(gs, g.nombre) : "";
    $("#x-tabla").innerHTML = `<thead><tr><th>Grupo</th><th class="num">Casos</th><th class="num">Regresos</th><th class="num">No regresan</th><th class="num">Censurados</th><th class="num">Proporción</th><th class="num">Media sin reversión</th><th class="num">Umbral</th><th class="num">Exceso</th><th>¿Supera?</th><th class="num">Corridas superadas</th><th class="num">Ruedas hasta regreso</th><th class="num">|d0| medio</th><th class="num">Cruzan balance</th></tr></thead><tbody>` +
      gs.map(g => { const x = g.obs; return `<tr class="${g.tipo === "total" ? "xtotal" : ""}"><td>${esc(g.nombre)}</td><td class="num">${x.n}</td><td class="num">${x.reg}</td><td class="num">${x.no}</td><td class="num">${x.cen}</td><td class="num">${pc(x.prop)}</td><td class="num">${pc(g.ref)}</td><td class="num">${pc(g.u)}</td><td class="num">${x.prop == null || g.u == null ? "—" : pp(x.prop - g.u)}</td><td>${veredicto(g.frente)}</td><td class="num">${pc(g.pos)}</td><td class="num">${fmt(x.h, 1)}</td><td class="num">${fmt(x.d0, 2)}</td><td class="num">${x.cruza}</td></tr>`; }).join("") + "</tbody>";
    $("#x-sens-sub").textContent = `Cada fila recalcula los casos y la referencia con un parámetro distinto y ${miles(X.sim.nSens)} corridas. Por eso el umbral de la primera fila puede diferir en décimas del resultado principal, que usa ${miles(X.sim.corridas)}.`;
    if (sens) {
      const cr = r.sinCruzar, filas = sens.map(s => [s.nombre, s.cas, s.reg, s.prop, s.sim, s.u]).concat(cr.nSc ? [["Solo casos que no cruzan un balance", cr.nSc, cr.regSc, cr.regSc / cr.nSc, sens[0].sim, sens[0].u]] : []);
      $("#x-sens").innerHTML = `<thead><tr><th>Escenario</th><th class="num">Casos</th><th class="num">Regresos</th><th class="num">Proporción</th><th class="num">Media sin reversión</th><th class="num">Umbral (P${pctTxt()})</th><th class="num">Exceso</th><th>¿Supera?</th></tr></thead><tbody>` +
        filas.map(([n, c, g, p, a, u]) => `<tr><td>${esc(n)}</td><td class="num">${c}</td><td class="num">${g}</td><td class="num">${pc(isNaN(p) ? null : p)}</td><td class="num">${pc(a.length ? S.media(a) : null)}</td><td class="num">${pc(u)}</td><td class="num">${isNaN(p) || u == null ? "—" : pp(p - u)}</td><td>${veredicto(isNaN(p) ? null : R.frente(p, u))}</td></tr>`).join("") + "</tbody>";
    } else $("#x-sens").innerHTML = `<tbody><tr><td class="note">Calculando sensibilidades…</td></tr></tbody>`;
    const dn = r.dinamica, cf = [["% de ruedas fuera del rango (≈5 % si fuera normal)", d => pc(d.fue)], ["Autocorrelación de primer orden, φ", d => fmt(d.rho, 3)], ["Vida media del desvío (ruedas)", d => d.vida == null ? "sin reversión" : fmt(d.vida, 0)], ["t de (φ−1), tipo Dickey-Fuller (5 %: −2,86)", d => fmt(d.t, 2)], ["Autocorrelación de los cambios diarios", d => fmt(d.ac, 3)], ["Ruido de cierre implícito (USD/bbl)", d => fmt(d.ruido, 2)], ["Desvío de los cambios diarios (USD/bbl)", d => fmt(d.sdd, 2)]];
    $("#x-din").innerHTML = `<thead><tr><th>Métrica</th>${dn.map(d => `<th class="num">${d.id}</th>`).join("")}</tr></thead><tbody>` + cf.map(([n, f]) => `<tr><td>${n}</td>${dn.map(d => `<td class="num">${f(d)}</td>`).join("")}</tr>`).join("") + "</tbody>";
  }
  function rCasos() {        // prima de una empresa con su rango y sus desvíos (Figuras 1 a 6)
    const es = X.res?.emps; if (!es) return;
    const e = es.find(x => x.id === X.emp) || es[0]; X.emp = e.id;
    $("#r-emp").innerHTML = es.map(x => `<button type="button" data-e="${x.id}" aria-pressed="${x.id === e.id}"><i style="background:${COL[x.id]}"></i>${x.id}</button>`).join("");
    $("#r-casos").innerHTML = R.primaCasos(e, COL[e.id], X.caso);
    const c = e.ev.casos, ob = window.BIStats.observado([e], [e.id]);
    $("#r-caso").textContent = c[X.caso] ? R.textoCaso(e, c[X.caso]) : `${e.id}: ${ob.n} desvíos amplios, ${ob.reg} regresan en el plazo${ob.h == null ? "" : ` (en ${fmt(ob.h, 1)} ruedas en promedio)`}.`;
    $("#r-lista").innerHTML = `<thead><tr><th>Fecha</th><th>Balance</th><th class="num">Distancia inicial a la media (USD/bbl)</th><th>¿Regresa?</th><th class="num">Ruedas</th><th>Cruza balance</th></tr></thead><tbody>` +
      c.map(x => `<tr><td class="mono">${R.dia(e.fechas[x.t])}</td><td class="mono">${e.cals[x.k].periodo}</td><td class="num">${R.sg(x.d0, 2)}</td><td>${x.reg == null ? "Censurado" : x.reg ? '<span class="si">Sí</span>' : '<span class="no">No</span>'}</td><td class="num">${x.h ?? "—"}</td><td>${x.cruza ? "Sí" : "—"}</td></tr>`).join("") + "</tbody>";
  }
  function rBanda(desde, hasta) {   // Tablas 3 y 6: nivel de la prima, 1/A y ruedas con el CO1 fuera de la banda
    const S = window.BIStats, filas = R.porEmpresa(X.res.emps), agr = R.porGrupo(filas, X.res.grupos), otra = X.ver === "entrega" ? "corregida" : "entrega";
    const cambian = X.res.emps.map(e => e.id).filter(id => window.BIEntrega.EMPRESAS.includes(id));
    const alt = Object.fromEntries(R.porEmpresa(cambian.map(id => S.preparar(segunVersion(otra), id, desde, hasta))).map(f => [f.id, f.prima]));
    const cel = f => `<td class="num">${fmt(f.ancho, 1)}</td><td class="num">${f.ruedas}</td><td class="num">${f.dentro}</td><td class="num">${pc(f.fuera)}</td>`, d = v => fmt(v, v < .12 ? 3 : 2);
    $("#r-banda").innerHTML = `<thead><tr><th>Empresa o grupo</th><th class="num">Prima media (USD/bbl)</th>${cambian.length ? `<th class="num">${otra === "corregida" ? "Con la corrección del 18/11" : "En el TIF entregado"}</th>` : ""}<th class="num">1/A: USD/bbl por cada 100 MUSD de error</th><th class="num">Ancho medio de la banda</th><th class="num">Ruedas</th><th class="num">CO1 dentro de la banda</th><th class="num">CO1 fuera de la banda</th></tr></thead><tbody>` +
      filas.map(f => `<tr><td><b>${f.id}</b></td><td class="num">${R.sg(f.prima)}</td>${cambian.length ? `<td class="num">${alt[f.id] == null ? "igual" : R.sg(alt[f.id])}</td>` : ""}<td class="num">${d(f.unoAmin)} a ${d(f.unoAmax)}</td>${cel(f)}</tr>`).join("") +
      agr.map(f => `<tr class="${f.tipo === "total" ? "xtotal" : ""}"><td>${esc(f.nombre)}</td><td></td>${cambian.length ? "<td></td>" : ""}<td></td>${cel(f)}</tr>`).join("") + "</tbody>";
    $("#r-banda-nota").textContent = cambian.length ? "Después de entregar el TIF se corrigieron los otros costos de YPF y Petrobras: incluían gastos comerciales del downstream que ya están descontados en la refinación. La corrección baja el nivel de sus primas. En la ventana de la tesis no cambia la prueba de la hipótesis: los mismos casos, regresos y umbral." : "";
  }
  async function xCalcular() {
    const S = window.BIStats, id = ++X.corrida, sigue = () => id === X.corrida, desde = $("#x-desde").value, hasta = $("#x-hasta").value, panel = $("#x-panel");
    const vaciar = t => { panel.classList.remove("calculando"); $("#x-lect").textContent = t; ["#x-kpis", "#x-tabla", "#x-sens", "#x-din", "#r-histo", "#r-histo-sub", "#r-grupos", "#r-emp", "#r-casos", "#r-caso", "#r-lista", "#r-banda", "#r-banda-nota"].forEach(q => { $(q).innerHTML = ""; }); };
    X.res = X.sens = null; X.caso = -1; xEstado();
    if (!desde || !hasta || desde > hasta) return vaciar("Revisá el rango: 'Desde' tiene que ser anterior a 'Hasta'.");
    if (!X.activos.size) return vaciar("Elegí al menos una empresa.");
    const DV = segunVersion(X.ver), emps = D.empresas.filter(e => X.activos.has(e.id)).map(e => S.preparar(DV, e.id, desde, hasta)).filter(Boolean);
    if (!emps.length || emps.some(e => e.n < S.MIN_RUEDAS)) return vaciar("No hay suficientes ruedas para ese rango y esas empresas.");
    panel.classList.add("calculando"); $("#x-lect").textContent = "Simulando la referencia…";
    await new Promise(r => setTimeout(r));
    emps.forEach(e => { e.ev = S.evaluar(e, S.PRINCIPAL); });
    const base = S.calibrar(emps), sim = X.sim, cor = await S.simular(emps, base, S.PRINCIPAL, sim.corridas, sim.semilla, sigue, (c, n) => { if (sigue()) $("#x-lect").textContent = `Simulando la referencia… ${Math.round(c / n * 100)} %`; });
    if (!cor || !sigue()) return;
    X.res = { emps, grupos: S.grupos(emps, D).map(g => ({ ...g, obs: S.observado(emps, g.ids), sim: cor.map(c => S.propSim(c, emps, g.ids)).filter(v => v != null) })),
      sinCruzar: S.observado(emps, emps.map(e => e.id)), dinamica: emps.map(e => ({ id: e.id, ...S.dinamica(e) })) };
    panel.classList.remove("calculando"); xPintar(); rCasos(); rBanda(desde, hasta);
    const sens = await S.sensibilidades(emps, base, null, sigue, sim);
    if (!sens || !sigue()) return;
    X.sens = sens; xPintar();
  }
  // Ícono de ajuste: semilla y corridas. No se guarda: al recargar la página vuelven los valores del TIF
  function ajusteInit() {
    const S = window.BIStats, caja = $("#ajuste"), boton = $("#b-ajuste"), error = $("#a-error"), campos = { corridas: $("#a-corridas"), semilla: $("#a-semilla") };
    const llenar = () => { Object.entries(campos).forEach(([k, el]) => { el.value = X.sim[k]; el.removeAttribute("aria-invalid"); }); error.hidden = true; };
    const abrirCaja = si => { caja.hidden = !si; boton.setAttribute("aria-expanded", si); if (si) { llenar(); campos.corridas.focus(); } };
    const usar = (corridas, semilla) => { X.sim = S.ajuste(corridas, semilla); llenar(); xCalcular(); };
    const leer = k => { const t = campos[k].value.trim().replace(/[.\s]/g, ""), v = /^\d+$/.test(t) ? +t : NaN, [a, b] = S.LIMITES[k], ok = v >= a && v <= b; campos[k].setAttribute("aria-invalid", !ok); return ok ? v : null; };
    boton.onclick = () => abrirCaja(caja.hidden);
    caja.onsubmit = ev => { ev.preventDefault(); const c = leer("corridas"), s = leer("semilla"), L = S.LIMITES;
      if (c == null || s == null) { error.textContent = c == null ? `Las corridas van de ${miles(L.corridas[0])} a ${miles(L.corridas[1])}, sin decimales.` : `La semilla es un número entero de ${L.semilla[0]} a ${miles(L.semilla[1])}.`; error.hidden = false; return; }
      usar(c, s); abrirCaja(false); boton.focus(); };
    $("#a-otra").onclick = () => { const c = leer("corridas"); usar(c ?? X.sim.corridas, 1 + Math.floor(Math.random() * 99999999)); };
    $("#a-default").onclick = () => usar();
    document.addEventListener("click", ev => { if (!caja.hidden && !ev.target.closest(".r-tit")) abrirCaja(false); });
    caja.addEventListener("keydown", ev => { if (ev.key === "Escape") { abrirCaja(false); boton.focus(); } });
  }
  function xInit() {
    const hi = D.historia; if (!hi || !window.BIExcel) { $("#resultado").innerHTML = "<div class='banner'>Todavía no se generó la serie histórica.</div>"; return; }
    const S = window.BIStats, ids = Object.keys(hi.series).filter(e => hi.series[e].fecha.length);
    X.sim = S.ajuste(); ids.forEach(e => X.activos.add(e));
    const todas = ids.flatMap(e => hi.series[e].fecha).sort(), recalc = () => { clearTimeout(X.t); X.t = setTimeout(xCalcular, 250); };
    $("#x-desde").min = $("#x-hasta").min = todas[0]; $("#x-desde").max = $("#x-hasta").max = todas.at(-1);
    const poner = (a, b) => { $("#x-desde").value = a; $("#x-hasta").value = b; X.ver = versionPorFecha(b); $("#x-ver").value = X.ver; recalc(); };
    $("#x-desde").value = TIF[0]; $("#x-hasta").value = TIF[1]; $("#x-ver").value = X.ver; $("#x-pct").value = X.pct;
    $("#x-tif").onclick = () => poner(TIF[0], TIF[1]); $("#x-usar").onclick = () => poner(H.desde, H.hasta);
    $("#x-desde").onchange = $("#x-hasta").onchange = () => poner($("#x-desde").value, $("#x-hasta").value);
    $("#x-ver").onchange = () => { X.ver = $("#x-ver").value; recalc(); };
    $("#x-nsim").textContent = `${miles(S.NSIM)} (se cambia con el ícono de ajuste)`;
    $("#x-pct").oninput = () => { const v = parseFloat($("#x-pct").value.replace(",", ".")); if (v >= 50 && v <= 99.9) { X.pct = v; xPintar(); } };
    $("#x-pct").onchange = () => { $("#x-pct").value = X.pct; };
    const chips = () => { $("#x-emp").innerHTML = D.empresas.map(e => `<button type="button" data-e="${e.id}" aria-pressed="${X.activos.has(e.id)}" ${ids.includes(e.id) ? "" : "disabled title='Sin serie'"}><i style="background:${COL[e.id]}"></i>${e.id}</button>`).join(""); };
    chips();
    $("#x-emp").onclick = ev => { const b = ev.target.closest("button[data-e]"); if (!b) return; const e = b.dataset.e; X.activos.has(e) ? X.activos.delete(e) : X.activos.add(e); chips(); recalc(); };
    $("#x-tesis").onclick = () => { ids.forEach(e => X.activos.add(e)); chips(); X.pct = PCT_TIF; $("#x-pct").value = X.pct; X.sim = S.ajuste(); X.grupo = "Total"; poner(TIF[0], TIF[1]); };
    const elegirGrupo = ev => { const f = ev.target.closest(".r-fila"); if (!f) return; X.grupo = f.dataset.g; xPintar(); [...document.querySelectorAll(".r-fila")].find(x => x.dataset.g === X.grupo)?.focus({ preventScroll: true }); };
    $("#r-grupos").onclick = elegirGrupo;
    $("#r-grupos").onkeydown = ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); elegirGrupo(ev); } };
    $("#r-emp").onclick = ev => { const b = ev.target.closest("button[data-e]"); if (b) { X.emp = b.dataset.e; X.caso = -1; rCasos(); } };
    $("#r-casos").onclick = ev => { const c = ev.target.closest(".r-caso"); X.caso = c && +c.dataset.c !== X.caso ? +c.dataset.c : -1; rCasos(); };
    ajusteInit();
    $("#x-bajar").onclick = () => {
      const desde = $("#x-desde").value, hasta = $("#x-hasta").value, empresas = [...X.activos], est = $("#x-estado");
      if (!desde || !hasta || desde > hasta) { est.textContent = "Revisá el rango: 'Desde' tiene que ser anterior a 'Hasta'."; return; }
      if (!empresas.length) { est.textContent = "Elegí al menos una empresa."; return; }
      $("#x-bajar").disabled = true; est.textContent = "Armando el Excel…";
      window.BIExcel.exportar(segunVersion(X.ver), { desde, hasta, empresas, CAMPOS, percentil: X.pct, simulacion: X.sim, avance: t => { est.textContent = t; } })
        .then(r => { est.textContent = `Listo: ${r.filas} días × ${r.empresas} empresas, percentil ${pctTxt()}. Control Excel vs web: máx. ${fmt(r.maxDif, 3)} USD/bbl.`; })
        .catch(err => { est.textContent = "No se pudo armar el Excel: " + err.message; })
        .finally(() => { $("#x-bajar").disabled = false; });
    };
    // se calcula la primera vez que el panel se ve: no frena la carga de la página
    if (window.IntersectionObserver) { const ob = new IntersectionObserver(v => { if (v.some(x => x.isIntersecting)) { ob.disconnect(); xCalcular(); } }); ob.observe($("#x-panel")); } else xCalcular();
  }
  function tipsInit() {      // globo de los gráficos: cualquier elemento con data-tip
    const t = document.createElement("div"); t.className = "tip-libre"; t.hidden = true; document.body.appendChild(t);
    document.addEventListener("pointermove", ev => {
      const el = ev.target.closest?.("[data-tip]"); if (!el) { t.hidden = true; return; }
      t.textContent = el.dataset.tip; t.hidden = false;
      t.style.left = Math.min(ev.clientX + 14, innerWidth - t.offsetWidth - 8) + "px"; t.style.top = (ev.clientY + t.offsetHeight + 24 > innerHeight ? ev.clientY - t.offsetHeight - 12 : ev.clientY + 16) + "px";
    });
    document.addEventListener("scroll", () => { t.hidden = true; }, { passive: true });
  }

  cargar().then(d => {
    D = d; tape(); rail(); cards(); fuentes(); docsEdgar(); notas(); hInit(); xInit();
    $("#b-notas").onclick = () => { const dl = $("#notas"); if (dl.showModal) dl.showModal(); else dl.setAttribute("open", ""); };
    supuestos();
    $("#b-sup").onclick = () => abrirSup();
    $("#b-sup-cerrar").onclick = () => $("#supuestos").close ? $("#supuestos").close() : $("#supuestos").removeAttribute("open");
    $("#supuestos").addEventListener("click", ev => { if (ev.target.id === "supuestos") $("#supuestos").close(); });
    $("#e-res").addEventListener("click", ev => { const b = ev.target.closest("[data-sup]"); if (b) abrirSup(b.dataset.sup); });
    $("#b-cerrar").onclick = () => $("#notas").close ? $("#notas").close() : $("#notas").removeAttribute("open");
    $("#notas").addEventListener("click", ev => { if (ev.target.id === "notas") $("#notas").close(); });
    document.querySelectorAll(".dlg-tabs button").forEach(b => b.onclick = () => notasTab(b.dataset.n)); abrir(D.empresas[0].id);
    document.querySelectorAll("nav.tabs button").forEach(b => b.onclick = () => tab(b.dataset.tab));
    $("#b-reset").onclick = () => { over = overs[sel] = {}; delete proyeccion[sel]; sintetico = false; tablaInputs(); calcular(); };
    $("#b-sint").onclick = () => { over = {}; sintetico = true; tablaInputs(); calcular(); };
    tipsInit(); irAlEnlace(); window.addEventListener("popstate", irAlEnlace);
  }).catch(err => { document.querySelector("main").innerHTML = `<div class="banner warn"><strong>No se pudieron cargar los datos.</strong> ${esc(err.message)}. Corré <span class="mono">python -m pipeline.run_all</span> para generar data.json.</div>`; });
})();
