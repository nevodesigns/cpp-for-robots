#!/usr/bin/env python3
"""Builds the C++ for Robots website from the lesson files.

    python3 tools/build.py            writes the site to public/

No dependencies beyond Python 3. The output is plain files with relative links,
so it can be opened from disk or served by any static host.

A lesson is course/<part>/<lesson>.md: a header of `key: value` lines, a line
`---`, then Markdown, with these blocks for what a lesson needs:

    ```cpp run           an example with a Run button; the block after it,
    ```input             (optional) what is typed in while it runs, fed to it
    ```cpp file a.h      one file of a program in several files, shown with its name
    ```cpp file a.h folded   the same, for a file repeated from an earlier lesson: shown closed
    ```bash run          commands run in a folder holding the lesson's files so far;
                         an ```output block after it is what the last one prints
    ```output            fenced as output, is what it printed when written

    ::: check            questions before or after the lesson
    Q: the question
    - a wrong answer
    * the right answer
    Why: the explanation
    :::

    ::: task 4 Title     a task of importance 1 to 5, its text, then
    ...                  ::: solution ... ::: inside it
    :::

    ::: note / ::: warn  a box for an aside or a common mistake

    ::: scene drive      a visual demo from tools/assets/scenes.js, with a 2D and a
    speed: 0.5           3D view; the lines set its sliders' starting values
    :::
"""
import html
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COURSE = os.path.join(ROOT, "course")
OUT = os.path.join(ROOT, "public")
ASSETS = os.path.join(ROOT, "tools", "assets")


def esc(s):
    return html.escape(s, quote=True)


# ---- inline text --------------------------------------------------------------

def inline(text):
    """Code spans, links, bold and italic, in that order of precedence."""
    out, i = [], 0
    while i < len(text):
        if text[i] == "`":
            j = text.find("`", i + 1)
            if j > i:
                out.append("<code>" + esc(text[i + 1:j]) + "</code>")
                i = j + 1
                continue
        m = re.match(r"\[([^\]]+)\]\(([^)\s]+)\)", text[i:])
        if m:
            out.append('<a href="%s">%s</a>' % (esc(m.group(2)), inline(m.group(1))))
            i += m.end()
            continue
        j = text.find("`", i)
        k = text.find("[", i)
        stops = [x for x in (j, k) if x > i]
        end = min(stops) if stops else len(text)
        chunk = esc(text[i:end])
        chunk = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", chunk)
        chunk = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", chunk)
        out.append(chunk)
        i = end
    return "".join(out)


def slug(text):
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s or "section"


# ---- blocks -------------------------------------------------------------------

class Page:
    def __init__(self):
        self.toc = []        # (level, id, text)
        self.tasks = 0
        self.checks = 0
        self.runs = 0


def parse_check(lines, page):
    """Q:/-/*/Why: lines into a set of question boxes."""
    qs, cur = [], None
    for ln in lines:
        s = ln.strip()
        if s.startswith("Q:"):
            cur = {"q": s[2:].strip(), "opts": [], "right": -1, "why": ""}
            qs.append(cur)
        elif cur and (s.startswith("- ") or s.startswith("* ")):
            if s.startswith("* "):
                cur["right"] = len(cur["opts"])
            cur["opts"].append(s[2:].strip())
        elif cur and s.startswith("Why:"):
            cur["why"] = s[4:].strip()
        elif cur and s and cur["why"]:
            cur["why"] += " " + s
    parts = []
    for q in qs:
        page.checks += 1
        parts.append('<div class="q" data-right="%d"><p class="qq">%s</p>' % (q["right"], inline(q["q"])))
        for n, o in enumerate(q["opts"]):
            parts.append('<button type="button" data-i="%d">%s</button>' % (n, inline(o)))
        parts.append('<p class="why">%s</p></div>' % inline(q["why"]))
    return "\n".join(parts)


def render(md, page):
    lines = md.split("\n")
    out, para, i = [], [], 0

    def flush():
        if para:
            out.append("<p>" + inline(" ".join(para)) + "</p>")
            para.clear()

    def block_until_close(start):
        """Lines of a ::: block up to its matching :::, allowing nested ::: blocks."""
        depth, j, body = 1, start, []
        while j < len(lines):
            s = lines[j].strip()
            if s.startswith(":::") and len(s) > 3:
                depth += 1
            elif s == ":::":
                depth -= 1
                if depth == 0:
                    return body, j + 1
            body.append(lines[j])
            j += 1
        return body, j

    while i < len(lines):
        ln = lines[i]
        s = ln.strip()
        if s.startswith("```"):
            flush()
            info = s[3:].strip().split()
            lang = info[0] if info else ""
            runnable = lang == "cpp" and "run" in info[1:]
            code, i = [], i + 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code.append(lines[i])
                i += 1
            i += 1
            text = "\n".join(code)
            if lang == "input" and out and out[-1].startswith('<div class="runnable"'):
                # what the reader types into the example: shown, editable, and sent with Run
                rows = max(1, text.count("\n") + 1)
                out[-1] = out[-1].replace('<div class="live" hidden>',
                    '<div class="stdin"><div class="olabel">Typed in (change it, then press Run)</div>'
                    '<textarea rows="%d" spellcheck="false">%s</textarea></div><div class="live" hidden>' % (rows, esc(text)), 1)
                continue
            if lang == "output":
                out.append('<div class="output"><div class="olabel">Output</div><pre>%s</pre></div>' % esc(text))
                continue
            if "file" in info[1:]:
                # one file of a program in several files, shown with its name
                name = info[info.index("file") + 1]
                block = ('<div class="codefile"><div class="bar"><span>%s</span></div>'
                         '<pre><code class="lang-%s">%s</code></pre></div>' % (esc(name), esc(lang), esc(text)))
                if "folded" in info[1:]:   # a file met in an earlier lesson: there, but closed
                    block = ('<details class="fold"><summary>%s, as in an earlier lesson (open to read it)</summary>%s</details>'
                             % (esc(name), block))
                out.append(block)
                continue
            if lang == "bash" and "run" in info[1:]:
                out.append('<div class="codefile term"><div class="bar"><span>Terminal</span></div>'
                           '<pre><code class="lang-bash">%s</code></pre></div>' % esc(text))
                continue
            if runnable:
                page.runs += 1
                out.append('<div class="runnable"><div class="bar"><span>%s</span><button type="button" class="run">Run</button></div>'
                           '<pre><code class="lang-cpp">%s</code></pre><div class="live" hidden></div></div>' % ("C++", esc(text)))
            else:
                out.append('<pre><code class="lang-%s">%s</code></pre>' % (esc(lang or "text"), esc(text)))
            continue
        if s.startswith(":::") and len(s) > 3:
            flush()
            head = s[3:].strip()
            body, i = block_until_close(i + 1)
            kind = head.split()[0]
            if kind == "check":
                out.append('<div class="check">' + parse_check(body, page) + "</div>")
            elif kind == "task":
                page.tasks += 1
                m = re.match(r"task\s+(\d)\s+(.*)", head)
                imp, title = (int(m.group(1)), m.group(2)) if m else (3, head[4:].strip())
                text, sol, j = [], [], 0
                while j < len(body):
                    if body[j].strip() == "::: solution":
                        k = j + 1
                        while k < len(body) and body[k].strip() != ":::":
                            sol.append(body[k])
                            k += 1
                        j = k + 1
                        continue
                    text.append(body[j])
                    j += 1
                tid = "task-%d" % page.tasks
                out.append('<section class="task" id="%s"><h3><span class="tn">Task %d</span> %s <span class="imp" title="importance %d of 5">%s</span></h3>'
                           % (tid, page.tasks, inline(title), imp, "&#9679;" * imp + "&#9675;" * (5 - imp)))
                out.append(render("\n".join(text), page))
                if sol:
                    out.append('<details class="solution"><summary>Show the solution</summary>' + render("\n".join(sol), page) + "</details>")
                out.append("</section>")
            elif kind == "scene":
                name = head.split()[1] if len(head.split()) > 1 else ""
                params = {}
                for ln in body:
                    if ln.strip() and not re.match(r"^\s*\w+\s*:\s*-?[\d.]+\s*$", ln):
                        sys.exit("scene %s holds a line that is not a setting (is its closing ::: missing?): %s"
                                 % (name, ln.strip()[:60]))
                    if ":" in ln:
                        k, _, v = ln.partition(":")
                        try:
                            params[k.strip()] = float(v)
                        except ValueError:
                            pass
                out.append('<div class="scene" data-scene="%s" data-params="%s"></div>' % (esc(name), esc(json.dumps(params))))
            elif kind in ("note", "warn"):
                title = head[len(kind):].strip()
                out.append('<aside class="%s">%s%s</aside>' % (kind, ("<p class=\"atitle\">%s</p>" % inline(title)) if title else "", render("\n".join(body), page)))
            continue
        if s.startswith("#"):
            flush()
            level = len(s) - len(s.lstrip("#"))
            text = s[level:].strip()
            hid = slug(text)
            if level in (2, 3):
                page.toc.append((level, hid, text))
            out.append('<h%d id="%s">%s</h%d>' % (level, hid, inline(text), level))
            i += 1
            continue
        if s.startswith("|") and i + 1 < len(lines) and re.match(r"^\s*\|[\s:|-]+\|\s*$", lines[i + 1]):
            flush()
            # a cell may hold \| for a literal bar, such as the || operator
            cells = lambda r: [c.strip().replace("\x00", "|") for c in r.replace("\\|", "\x00").strip().strip("|").split("|")]
            rows = ["<tr>" + "".join("<th>%s</th>" % inline(c) for c in cells(ln)) + "</tr>"]
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append("<tr>" + "".join("<td>%s</td>" % inline(c) for c in cells(lines[i])) + "</tr>")
                i += 1
            out.append('<div class="table"><table>' + "".join(rows) + "</table></div>")
            continue
        m = re.match(r"^(\s*)([-*]|\d+\.)\s+(.*)", ln)
        if m:
            flush()
            ordered = m.group(2)[0].isdigit()
            items = []
            while i < len(lines):
                m2 = re.match(r"^(\s*)([-*]|\d+\.)\s+(.*)", lines[i])
                if m2:
                    items.append(m2.group(3))
                    i += 1
                elif lines[i].startswith("   ") and lines[i].strip() and items:
                    items[-1] += " " + lines[i].strip()
                    i += 1
                else:
                    break
            tag = "ol" if ordered else "ul"
            out.append("<%s>%s</%s>" % (tag, "".join("<li>%s</li>" % inline(x) for x in items), tag))
            continue
        if s.startswith(">"):
            flush()
            q = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                q.append(lines[i].strip()[1:].strip())
                i += 1
            out.append("<blockquote>" + inline(" ".join(q)) + "</blockquote>")
            continue
        if not s:
            flush()
            i += 1
            continue
        para.append(s)
        i += 1
    flush()
    return "\n".join(out)


# ---- the course ---------------------------------------------------------------

def read_lesson(path):
    text = open(path, encoding="utf-8").read()
    head, _, body = text.partition("\n---\n")
    meta, key = {}, None
    for ln in head.split("\n"):
        if ln.startswith("  - ") and key:
            meta.setdefault(key, []).append(ln[4:].strip())
        elif ":" in ln:
            key, _, val = ln.partition(":")
            key = key.strip()
            val = val.strip()
            meta[key] = val if val else []
    return meta, body


def load_course():
    spec = json.load(open(os.path.join(COURSE, "course.json"), encoding="utf-8"))
    for part in spec["parts"]:
        for les in part["lessons"]:
            p = os.path.join(COURSE, part["dir"], les["file"] + ".md") if les.get("file") else None
            les["written"] = bool(p and os.path.exists(p))
            les["path"] = p
            les["url"] = "learn/%s/%s.html" % (part["dir"], les["file"]) if les["written"] else None
    return spec


MARK = ('<svg viewBox="0 0 32 32" aria-hidden="true" class="mark"><path d="M7 25 L15 14 L25 10" fill="none" stroke="currentColor" '
        'stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7" cy="25" r="3" class="dot"/><circle cx="15" cy="14" r="3" class="dot"/></svg>')


def frame(title, desc, up, body, wide=False, active=""):
    nav = "".join('<a href="%s%s"%s>%s</a>' % (up, href, ' class="on"' if active == key else "", label)
                  for key, href, label in (("course", "index.html#course", "Course"), ("plan", "plan.html", "Plan"), ("about", "about.html", "About")))
    return """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>%s</title>
<meta name="description" content="%s">
<link rel="icon" href="%sassets/icon.svg">
<link rel="stylesheet" href="%sassets/style.css">
<script>try{var t=localStorage.getItem('cfr.theme');if(t)document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
</head>
<body>
<header class="top"><div class="in"><a class="brand" href="%sindex.html">%s<span>C++ for Robots</span></a><nav>%s<button type="button" class="theme" onclick="toggleTheme()" aria-label="Light or dark">&#9680;</button></nav></div></header>
%s
<footer class="foot"><div class="in"><span>C++ for Robots. Free and open source.</span><span>Your progress stays in this browser.</span></div></footer>
<script src="%sassets/site.js"></script>
<script src="%sassets/vendor/three.min.js"></script>
<script src="%sassets/vendor/OrbitControls.js"></script>
<script src="%sassets/vendor/RoundedBoxGeometry.js"></script>
<script src="%sassets/viz.js"></script>
<script src="%sassets/scenes.js"></script>
</body>
</html>
""" % (esc(title), esc(desc), up, up, up, MARK, nav, body, up, up, up, up, up, up)


def lesson_page(spec, part, les, prev_les, next_les):
    meta, body = read_lesson(les["path"])
    page = Page()
    pre = ""
    # the check before the lesson, if the lesson starts with one
    content = render(body, page)
    up = "../../"
    side = ['<nav class="side"><p class="pt">Part %s</p><p class="pn">%s</p><ol>' % (part["number"], esc(part["title"]))]
    for l in part["lessons"]:
        cls = ' class="here"' if l is les else ""
        if l["written"]:
            side.append('<li%s><a href="%s%s" data-lesson="%s"><span>%s</span>%s</a></li>' % (cls, up, l["url"], l["id"], l["id"], esc(l["title"])))
        else:
            side.append('<li class="soon"><span>%s</span>%s</li>' % (l["id"], esc(l["title"])))
    side.append('</ol><a class="all" href="%sindex.html#course">All parts</a></nav>' % up)
    toc = ['<nav class="toc"><p>On this page</p><ul>']
    for level, hid, text in page.toc:
        toc.append('<li class="l%d"><a href="#%s">%s</a></li>' % (level, hid, inline(text)))
    toc.append("</ul></nav>")
    cans = meta.get("can", [])
    headbox = '<div class="meta"><span>Lesson %s</span><span>about %s minutes</span>%s</div>' % (
        les["id"], esc(meta.get("minutes", "30")), "<span>runs in your browser</span>" if page.runs else "")
    objectives = ""
    if cans:
        objectives = '<div class="can"><p class="k">By the end of this lesson you can</p><ul>%s</ul></div>' % "".join("<li>%s</li>" % inline(c) for c in cans)
    pager = '<div class="pager"><span>%s</span><span>%s</span></div>' % (
        ('<a href="%s%s">&larr; %s</a>' % (up, prev_les["url"], esc(prev_les["title"]))) if prev_les else "",
        ('<a href="%s%s">%s &rarr;</a>' % (up, next_les["url"], esc(next_les["title"]))) if next_les else "")
    done = '<label class="done"><input type="checkbox" data-done="%s"> I have finished this lesson</label>' % les["id"]
    article = '<article class="lesson"><p class="crumb"><a href="%sindex.html#course">Course</a> / Part %s, %s</p><h1>%s</h1>%s<p class="robot">%s</p>%s%s%s%s</article>' % (
        up, part["number"], esc(part["title"]), esc(meta.get("title", les["title"])), headbox, inline(meta.get("robot", "")), objectives, content, done, pager)
    body_html = '<div class="three">%s<main>%s</main>%s</div>' % ("".join(side), article, "".join(toc))
    return frame(meta.get("title", les["title"]) + " | C++ for Robots", meta.get("robot", ""), up, body_html, active="course")


def home_page(spec):
    total = sum(len(p["lessons"]) for p in spec["parts"])
    written = sum(1 for p in spec["parts"] for l in p["lessons"] if l["written"])
    first = next((l for p in spec["parts"] for l in p["lessons"] if l["written"]), None)
    parts = []
    for p in spec["parts"]:
        rows = []
        for l in p["lessons"]:
            if l["written"]:
                rows.append('<li><a href="%s" data-lesson="%s"><span class="n">%s</span><span class="t">%s</span><span class="r">%s</span></a></li>' % (l["url"], l["id"], l["id"], esc(l["title"]), esc(l["robot"])))
            else:
                rows.append('<li class="soon"><span class="n">%s</span><span class="t">%s</span><span class="r">%s</span></li>' % (l["id"], esc(l["title"]), esc(l["robot"])))
        parts.append('<section class="part"><h3><span>Part %s</span>%s</h3><p class="pd">%s</p><ul class="lessons">%s</ul></section>' % (p["number"], esc(p["title"]), esc(p["blurb"]), "".join(rows)))
    later = "".join("<li>%s</li>" % esc(x) for x in spec["later"])
    later = ('%s' % later) if later else ""
    body = """<main class="home">
<section class="hero">
<p class="kicker">Free course &middot; from zero &middot; in your browser</p>
<h1>Learn C++ by programming robots.</h1>
<p class="lede">Start with no programming at all. Every idea comes from something a real robot has to do: watch its battery, turn wheel turns into metres, stop before it hits a wall. Every example runs right here on the page, so you can begin before you install anything.</p>
<p><a class="btn" href="%s">Start lesson 1.1</a> <a class="btn ghost" href="#course">See the whole course</a></p>
</section>
<section class="how">
<div><p class="k">One idea at a time</p><p>Each lesson teaches one thing, explains it in plain words, and shows it in a few lines of code.</p></div>
<div><p class="k">Run it, change it</p><p>Press Run on any example to compile it and see what it prints. Change a number and run it again.</p></div>
<div><p class="k">Practise with answers</p><p>Every lesson ends with tasks, from easy to harder, each with a worked solution you open when you are ready.</p></div>
</section>
<section id="course" class="course">
<div class="chead"><h2>The course</h2><p class="prog" data-total="%d"><span class="count">0</span> of %d lessons done</p></div>
<p class="note-small">%d of %d lessons are written so far. The rest are planned, in this order.</p>
%s
%s
</section>
</main>""" % (first["url"] if first else "#course", total, total, written, total, "".join(parts), later)
    return frame("C++ for Robots: learn C++ by programming robots", "A free course that teaches C++ from zero, with every example taken from a real robot.", "", body, active="course")


def text_page(title, md, active):
    page = Page()
    body = '<main class="narrow"><article class="lesson"><h1>%s</h1>%s</article></main>' % (esc(title), render(md, page))
    return frame(title + " | C++ for Robots", title, "", body, active=active)


def main():
    spec = load_course()
    if os.path.exists(OUT):
        shutil.rmtree(OUT)
    os.makedirs(os.path.join(OUT, "assets"))
    for name in os.listdir(ASSETS):
        src = os.path.join(ASSETS, name)
        if os.path.isdir(src):
            shutil.copytree(src, os.path.join(OUT, "assets", name))
        else:
            shutil.copy(src, os.path.join(OUT, "assets", name))
    written = [(p, l) for p in spec["parts"] for l in p["lessons"] if l["written"]]
    for k, (p, l) in enumerate(written):
        prev_les = written[k - 1][1] if k > 0 else None
        next_les = written[k + 1][1] if k + 1 < len(written) else None
        dest = os.path.join(OUT, l["url"])
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        open(dest, "w", encoding="utf-8").write(lesson_page(spec, p, l, prev_les, next_les))
    open(os.path.join(OUT, "index.html"), "w", encoding="utf-8").write(home_page(spec))
    plan = open(os.path.join(ROOT, "PLAN.md"), encoding="utf-8").read().split("\n", 1)[1]
    open(os.path.join(OUT, "plan.html"), "w", encoding="utf-8").write(text_page("The plan", plan, "plan"))
    about = open(os.path.join(ROOT, "course", "about.md"), encoding="utf-8").read()
    open(os.path.join(OUT, "about.html"), "w", encoding="utf-8").write(text_page("About this course", about, "about"))
    # the em dash and other machine-looking marks are not used anywhere in the course text
    bad = []
    for p, l in written:
        t = open(l["path"], encoding="utf-8").read()
        for ch in ("\u2014", "\u2013"):
            if ch in t:
                bad.append("%s contains %r" % (os.path.relpath(l["path"], ROOT), ch))
    if bad:
        print("\n".join(bad))
        sys.exit(1)
    print("built %d lessons to %s" % (len(written), os.path.relpath(OUT, ROOT)))


if __name__ == "__main__":
    main()
