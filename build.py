"""Build the single self-contained index.html from src/.

Usage: python build.py
Inlines the CSS, the JavaScript and the logos (base64), so index.html works
from file:// and on GitHub Pages without any other file.
"""
import base64
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"

JS_ORDER = [
    "core.js",
    "cuf.js",
    "sec_home.js",
    "sec_lamina.js",
    "sec_laminato.js",
    "sec_classici.js",
    "sec_trave.js",
    "sec_piastra.js",
    "sec_taylor.js",
    "sec_nucleo.js",
    "sec_assemblaggio.js",
    "sec_box.js",
    "sec_navier.js",
    "sec_sandwich.js",
    "main.js",
]


def data_uri(path):
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def main():
    css = (SRC / "base.css").read_text(encoding="utf-8") + "\n" + (SRC / "app.css").read_text(encoding="utf-8")
    js = "\n".join((SRC / "js" / name).read_text(encoding="utf-8") for name in JS_ORDER
                   if (SRC / "js" / name).exists())
    html = (SRC / "template.html").read_text(encoding="utf-8")
    html = (html.replace("{{CSS}}", css)
                .replace("{{JS}}", js.replace("</script", "<\\/script"))
                .replace("{{LOGO_ICON}}", data_uri(SRC / "img" / "mul2_logo.png"))
                .replace("{{LOGO_WHITE}}", data_uri(SRC / "img" / "mul2_logo_white_s.png"))
                .replace("{{LOGO_BLACK}}", data_uri(SRC / "img" / "mul2_logo_black_s.png")))
    out = ROOT / "index.html"
    out.write_bytes(html.encode("utf-8"))
    print(f"index.html: {out.stat().st_size / 1024:.0f} KiB")


if __name__ == "__main__":
    main()
