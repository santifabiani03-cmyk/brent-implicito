/* Versión de la entrega del TIF (17/11/2026). Un día después se corrigieron los otros costos de YPF y Petrobras (commit 2a13bad): sacarles los
   gastos comerciales del downstream baja el nivel de sus implícitos. Es el único insumo que cambió dentro de la ventana de la tesis.
   aplicar() rehace la serie de esas dos empresas con los costos de la entrega, para que la página muestre los números del documento. */
(function () {
  const OTROS_COSTOS = {   // USD/boe por balance, de web/data.json en 2a13bad~1
    YPF: { "2023-12-31": 8.133562, "2024-03-31": 7.951966, "2024-06-30": 15.292488, "2024-09-30": 14.206168, "2024-12-31": 14.719581, "2025-03-31": 14.490129, "2025-06-30": 14.409041, "2025-09-30": 14.65447, "2025-12-31": 15.489558, "2026-03-31": 14.570124, "2026-06-30": 14.961803, "2026-09-30": 14.038521 },
    PBR: { "2024-03-31": 6.230738, "2024-06-30": 6.581484, "2024-09-30": 5.693573, "2024-12-31": 5.418874, "2025-03-31": 5.316291, "2025-06-30": 5.790566, "2025-09-30": 5.542398, "2025-12-31": 5.686112, "2026-03-31": 5.968619, "2026-06-30": 6.632877, "2026-09-30": 6.632877 }
  };
  const r2 = v => Math.round(v * 100) / 100;
  let memo = null;
  function aplicar(D) {
    if (memo && memo.de === D) return memo.D;
    const S = window.BIStats, h = D.historia, calibraciones = { ...h.calibraciones }, series = { ...h.series };
    Object.entries(OTROS_COSTOS).forEach(([id, costos]) => {
      if (!series[id] || !calibraciones[id]) return;
      calibraciones[id] = calibraciones[id].map(k => costos[k.periodo] == null || !k.inputs.otros_costos_usd_boe ? k
        : { ...k, inputs: { ...k.inputs, otros_costos_usd_boe: [costos[k.periodo], ...k.inputs.otros_costos_usd_boe.slice(1)] } });
      const s = series[id], x = Object.fromEntries(calibraciones[id].filter(k => !k.faltan.length).map(k => [k.periodo, S.plano(k)]));
      const filas = s.fecha.map((f, i) => {
        const p = x[s.periodos[s.cal_idx[i]]], cap = s.cap_musd[i];
        if (!p || cap == null || s.implicito[i] == null) return [s.implicito[i], s.banda_min[i], s.banda_max[i]];
        const b = S.bandaDia(p, s.crp[i], cap);
        return [r2(S.despejeDia(p, s.crp[i], cap)), r2(b.min), r2(b.max)];
      });
      series[id] = { ...s, implicito: filas.map(f => f[0]), banda_min: filas.map(f => f[1]), banda_max: filas.map(f => f[2]) };
    });
    memo = { de: D, D: { ...D, historia: { ...h, calibraciones, series } } };
    return memo.D;
  }
  window.BIEntrega = { aplicar, EMPRESAS: Object.keys(OTROS_COSTOS) };
})();
