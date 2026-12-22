"""Genera web/index.html (sitio con data.json externo) y dist/preview.html (un solo archivo con datos embebidos)."""
import re
from .common import RAIZ

META = '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
# Ícono de la pestaña: el sitio usa archivos (los buscadores no leen un ícono embebido); la copia sin internet, el embebido de _page.html
ICONOS = ('<link rel="icon" href="favicon.ico" sizes="32x32"><link rel="icon" href="favicon.svg" type="image/svg+xml" sizes="any">'
          '<link rel="apple-touch-icon" href="apple-touch-icon.png">')


def documento(pagina: str) -> str:
    """Página completa: título, ícono y estilos van en <head>; el resto, en <body>."""
    cabeza, cuerpo = pagina.split("</style>", 1)
    return f'<!doctype html><html lang="es"><head>{META}{cabeza}</style></head><body>{cuerpo}</body></html>'


def main():
    w = RAIZ / "web"
    page = (w / "_page.html").read_text(encoding="utf-8")
    eng, app = (w / "engine.js").read_text(encoding="utf-8"), (w / "app.js").read_text(encoding="utf-8")
    xls = chr(10).join((w / a).read_text(encoding="utf-8") for a in ("excel_stats.js", "entrega.js", "resultado.js", "excel_charts.js", "excel.js"))
    base = page.replace("/*__ENGINE__*/", eng).replace("/*__EXCEL__*/", xls).replace("/*__APP__*/", app)
    sitio, n = re.subn(r'<link rel="icon"[^\n]*>', ICONOS, base, count=1)
    if n != 1:
        raise ValueError("_page.html no tiene el ícono de la pestaña")
    (w / "index.html").write_text(documento(sitio.replace("/*__DATA__*/", "")), encoding="utf-8")
    data = (w / "data.json").read_text(encoding="utf-8").replace("</", "<\\/")
    (RAIZ / "dist").mkdir(exist_ok=True)
    (RAIZ / "dist" / "preview.html").write_text(base.replace("/*__DATA__*/", data), encoding="utf-8")
    (RAIZ / "ABRIR PAGINA - Barril Implicito.html").write_text(documento(base.replace("/*__DATA__*/", data)), encoding="utf-8")
    print("empaquetado: web/index.html, dist/preview.html, 'ABRIR PAGINA - Barril Implicito.html'")

if __name__ == "__main__":
    main()
