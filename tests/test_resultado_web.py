"""La configuración por defecto de la pestaña Resultado tiene que reproducir las Tablas 3, 6, 7 y F2 del TIF entregado."""
import json, pathlib, subprocess
import pytest

WEB = pathlib.Path(__file__).resolve().parents[1] / "web"
JS = r"""
const fs = require('fs'), W = process.argv[1]; global.window = {};
for (const a of ['excel_stats.js', 'entrega.js', 'resultado.js']) eval(fs.readFileSync(W + '/' + a, 'utf8'));
const S = window.BIStats, R = window.BIResultado, D0 = JSON.parse(fs.readFileSync(W + '/data.json', 'utf8')), antes = JSON.stringify(D0.historia.series.YPF.implicito);
(async () => {
  const D = window.BIEntrega.aplicar(D0), emps = D.empresas.map(e => S.preparar(D, e.id, '2024-07-01', '2026-06-30'));
  emps.forEach(e => { e.ev = S.evaluar(e, S.PRINCIPAL); });
  const base = S.calibrar(emps), G = S.grupos(emps, D), filas = R.porEmpresa(emps), corre = (n, s) => S.simular(emps, base, S.PRINCIPAL, n, s);
  const c = await corre(S.NSIM, S.SEMILLA), otra = await corre(300, 7), igual = await corre(300, 7), dist = await corre(300, 8);
  const sens = await S.sensibilidades(emps, base, null, null), corta = await S.sensibilidades(emps, base, null, null, { nSens: 150, semilla: 7 });
  const grupos = G.map(g => { const o = S.observado(emps, g.ids), sim = c.map(x => S.propSim(x, emps, g.ids)).filter(v => v != null), u = S.percentil(sim, .95);
    return { nombre: g.nombre, n: o.n, reg: o.reg, prop: o.prop, u, media: S.media(sim), sup: R.superadas(sim, o.prop), frente: R.frente(o.prop, u), barras: R.intervalos(sim, o.n).n.reduce((a, b) => a + b, 0), corridas: sim.length }; });
  const nums = ['2.000', '2.000,5', '2000.5', '17,4', '0.785', '-1.250', '12.345.678', 'abc', '1.2.3', '', '5,'].map(t => { const n = R.leerNum(t); return isNaN(n) ? null : n; });
  const T = G[G.length - 1], simT = c.map(x => S.propSim(x, emps, T.ids));
  const svg = [R.histograma({ sim: simT, obs: .6, umbral: .58, media: .51, casos: 233, pct: 95, nombre: 'Total' }), R.primaCasos(emps[0], 'red', 0),
    R.regresoPorGrupo(G.map(g => ({ ...g, obs: S.observado(emps, g.ids), u: .6, ref: .5 })), 'Total')].join('');
  console.log(JSON.stringify({ filas, agr: R.porGrupo(filas, G), grupos, sens: sens.map(s => [s.sim.length, s.prop, S.percentil(s.sim, .95)]), cortas: corta.map(s => s.sim.length),
    nums, rep: JSON.stringify(otra) === JSON.stringify(igual), cambia: JSON.stringify(otra) !== JSON.stringify(dist), intacto: antes === JSON.stringify(D0.historia.series.YPF.implicito), roto: /NaN|undefined|Infinity/.test(svg) }));
})().catch(e => { console.error(e); process.exit(1); });
"""


@pytest.fixture(scope="module")
def r():
    return json.loads(subprocess.check_output(["node", "-e", JS, str(WEB)], timeout=180))


def test_tabla_3(r):
    esperado = {"VIST": (501, 88.1, .63, 2.26), "YPF": (501, 145.4, .39, .58), "EOG": (501, 39.6, .096, .109),
                "SU": (501, 7.1, .058, .073), "PRIO": (499, 25.8, .34, .71), "PBR": (501, -13.8, .027, .033)}
    for f in r["filas"]:
        n, prima, a, b = esperado[f["id"]]
        assert f["ruedas"] == n and abs(f["prima"] - prima) < .051, f
        assert abs(f["unoAmin"] - a) < .0052 and abs(f["unoAmax"] - b) < .0052, f


def test_tabla_6(r):
    dentro = {"VIST": 0, "YPF": 0, "EOG": 2, "SU": 52, "PRIO": 12, "PBR": 63}
    ancho = {"VIST": 5.9, "YPF": 14.8, "EOG": 6.5, "SU": 6.6, "PRIO": 6.6, "PBR": 4.0}
    for f in r["filas"]:
        assert f["dentro"] == dentro[f["id"]] and abs(f["ancho"] - ancho[f["id"]]) < .051, f
    total = r["agr"][-1]
    assert (total["ruedas"], total["dentro"], round(total["fuera"] * 100, 1)) == (3004, 129, 95.7) and abs(total["ancho"] - 7.4) < .051


def test_tabla_7(r):
    g = {x["nombre"]: x for x in r["grupos"]}
    t = g["Total"]
    assert (t["n"], t["reg"]) == (233, 140)
    assert [round(t[k] * 100, 1) for k in ("prop", "media", "sup")] == [60.1, 51.4, 97.7] and abs(t["u"] * 100 - 58.7) < .051
    assert {k: v["frente"] for k, v in g.items()} == {"VIST": "no", "YPF": "no", "EOG": "iguala", "SU": "no", "PRIO": "supera", "PBR": "supera",
        "Argentina": "no", "Norteamérica": "supera", "Brasil": "supera", "Perfil puro": "supera", "Integradas": "no", "Total": "supera"}
    assert all(x["barras"] == x["corridas"] for x in r["grupos"])


def test_tabla_f2_y_ajuste_de_la_simulacion(r):
    umbrales = [58.3, 64.6, 58.5, 41.8, 66.2, 68.9, 49.1, 62.6]
    assert all(n == 1000 and abs(u * 100 - e) < .051 for (n, _, u), e in zip(r["sens"], umbrales)), r["sens"]
    assert r["cortas"] == [150] * 8 and r["rep"] and r["cambia"]


def test_la_version_de_la_entrega_no_toca_los_datos_y_los_graficos_no_se_rompen(r):
    assert r["intacto"] and not r["roto"]


def test_numeros_escritos_a_mano(r):
    assert r["nums"] == [2000, 2000.5, 2000.5, 17.4, .785, -1250, 12345678, None, None, None, 5]


def test_icono_de_la_pestana_en_el_encabezado():
    html = (WEB / "index.html").read_text(encoding="utf-8")
    cabeza = html[:html.index("</head>")]
    assert "<title>Barril Bursátil</title>" in cabeza and 'href="favicon.ico"' in cabeza and 'href="favicon.svg"' in cabeza
    assert all((WEB / a).stat().st_size > 200 for a in ("favicon.ico", "favicon.svg", "apple-touch-icon.png"))
