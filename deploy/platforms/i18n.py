#!/usr/bin/env python3
"""Turn the German game into the English game with a dictionary (German text -> English text).

The dictionary lives in i18n/<slug>.en.json. Keys are exact German strings as they appear in the
source: the content of a JS string literal ('...', "..." or `...` with ${} kept as is), an HTML text
node (trimmed) or an HTML attribute (aria-label, placeholder, title). Only exact matches are replaced,
so code ids and keys are never touched.

  python3 deploy/platforms/i18n.py extract "game 5/index.html"   -> prints German-looking strings
  python3 deploy/platforms/i18n.py missing "game 5/index.html" sky-cafe -> German-looking strings without translation
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REGEX_PREV = set("(,=:[!&|?{};+-*%<>~^")


def js_literals(code):
    """Yield (start, end, quote) of every string literal content in JS code."""
    i, n, prev = 0, len(code), ""
    while i < n:
        c = code[i]
        if c in "'\"":
            j = i + 1
            while j < n and code[j] != c:
                j += 2 if code[j] == "\\" else 1
            yield i + 1, j, c
            i, prev = j + 1, c
            continue
        if c == "`":
            j, depth = i + 1, 0
            while j < n:
                if code[j] == "\\": j += 2; continue
                if depth == 0 and code[j] == "`": break
                if code.startswith("${", j): depth += 1; j += 2; continue
                if depth and code[j] == "}": depth -= 1
                elif depth and code[j] in "'\"":
                    q = code[j]; j += 1
                    while j < n and code[j] != q: j += 2 if code[j] == "\\" else 1
                j += 1
            yield i + 1, j, "`"
            i, prev = j + 1, "`"
            continue
        if c == "/":
            if code.startswith("//", i):
                i = code.find("\n", i); i = n if i < 0 else i; continue
            if code.startswith("/*", i):
                i = code.find("*/", i + 2) + 2; continue
            word = re.search(r"([A-Za-z_$]+)\s*$", code[max(0, i - 12):i])
            if prev == "" or prev in REGEX_PREV or (word and word.group(1) in ("return", "typeof", "case")):
                j, cls = i + 1, False
                while j < n:
                    if code[j] == "\\": j += 2; continue
                    if code[j] == "[": cls = True
                    elif code[j] == "]": cls = False
                    elif code[j] == "/" and not cls: break
                    elif code[j] == "\n": break
                    j += 1
                i, prev = j + 1, "/"
                continue
        if not c.isspace():
            prev = c if not (c.isalnum() or c in "_$") else "a"
        i += 1


def script_ranges(html):
    for m in re.finditer(r"<script[^>]*>(.*?)</script>", html, re.S):
        if "Poki netlib" in m.group(1)[:200] or "!function(){var e=" in m.group(1)[:300]:
            continue
        yield m.start(1), m.end(1)


def pieces(html):
    """Yield (start, end, kind) of translatable pieces: js literals, html text, html attributes."""
    ranges = list(script_ranges(html))
    for s, e in ranges:
        for a, b, q in js_literals(html[s:e]):
            yield s + a, s + b, "js" + q
    # html outside scripts and styles
    mask = [(m.start(), m.end()) for m in re.finditer(r"<(script|style)[^>]*>.*?</\1>", html, re.S)]
    def inside(p): return any(a <= p < b for a, b in mask)
    for m in re.finditer(r">([^<>]+)<", html):
        if inside(m.start(1)): continue
        t = m.group(1)
        lead = len(t) - len(t.lstrip()); trail = len(t.rstrip())
        if t.strip(): yield m.start(1) + lead, m.start(1) + trail, "html"
    for m in re.finditer(r'\b(aria-label|placeholder|title|alt)="([^"]*)"', html):
        if inside(m.start(2)): continue
        yield m.start(2), m.end(2), "attr"


GERMANISH = re.compile(r"[äöüÄÖÜß]|\b(der|die|das|und|ein|eine|du|dein|deine|nicht|mit|für|auf|ist|im|zu|von|bei|noch|kein|keine|alle|neu|neue|Stufe|Kiste|Münzen|Level|Tag|Rang|Weiter|Zurück|Ton|aus|an|oder|Spieler|Gegner|Sieg|Runde|Lauf|Schicht|Tour)\b", re.I)


def looks_visible(t):
    if not re.search(r"[A-Za-zÄÖÜäöüß]{2,}", t): return False
    if re.fullmatch(r"[a-z0-9_\-\.#:/ ]+", t) and " " not in t.strip(): return False  # ids, css classes
    if re.fullmatch(r"#[0-9a-fA-F]{3,8}|rgba?\(.*\)|hsla?\(.*\)", t): return False
    if re.search(r"^\s*(\d+px|bold|italic|normal)\b|\bsans-serif\b|ui-rounded", t): return False
    return True


def candidates(html):
    seen, out = set(), []
    for a, b, k in pieces(html):
        t = html[a:b]
        if t in seen or not looks_visible(t): continue
        seen.add(t)
        out.append((k, t))
    return out


def load_dict(slug):
    p = os.path.join(HERE, "i18n", slug + ".en.json")
    return json.load(open(p, encoding="utf8")) if os.path.exists(p) else {}


def apply(html, d, lang_attr="en"):
    """Replace every exact match. Works from the end so offsets stay valid.
    d["__raw__"] is a list of [regex, replacement] applied to the source first (each must match once),
    for code that has to be rewritten as a whole (word lists, the summer word swap)."""
    for pat, rep in d.get("__raw__", []):
        html, n = re.subn(pat, lambda m: rep, html, flags=re.S)
        if n != 1: raise SystemExit("i18n raw rule matched %d times: %s" % (n, pat))
    reps = []
    for a, b, k in pieces(html):
        t = html[a:b]
        if t in d and isinstance(d[t], str) and d[t] != t:
            v = d[t]
            if k == "js'": v = v.replace("\\'", "'").replace("'", "\\'")
            elif k == 'js"': v = v.replace('\\"', '"').replace('"', '\\"')
            elif k == "attr": v = v.replace('"', "&quot;")
            reps.append((a, b, v))
    reps.sort(reverse=True)
    last = None
    for a, b, v in reps:
        if last is not None and b > last: continue  # overlapping (should not happen)
        html = html[:a] + v + html[b:]
        last = a
    html = re.sub(r'<html lang="de"', '<html lang="%s"' % lang_attr, html, count=1)
    return html


if __name__ == "__main__":
    cmd, path = sys.argv[1], sys.argv[2]
    html = open(path, encoding="utf8").read()
    if cmd == "extract":
        for k, t in candidates(html):
            print(json.dumps(t, ensure_ascii=False))
    elif cmd == "missing":
        d = load_dict(sys.argv[3])
        for k, t in candidates(html):
            if t not in d and GERMANISH.search(t):
                print(json.dumps(t, ensure_ascii=False))
