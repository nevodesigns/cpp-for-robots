#!/usr/bin/env python3
"""Compiles and runs every runnable example in the course, and checks what it prints.

    python3 tools/check_examples.py

A block fenced as ```cpp run must compile, and if an ```output block follows it,
the program must print exactly that (spaces at the ends of lines aside). A block fenced as ```cpp run fails must not
compile. An ```input block between them is typed in while it runs. Needs g++ with C++17.
"""
import glob, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def blocks(text):
    lines = text.split("\n")
    i, found = 0, []
    while i < len(lines):
        s = lines[i].strip()
        if s.startswith("```cpp") and "run" in s.split()[1:]:
            fails = "fails" in s.split()
            start = i + 1
            j = start
            while not lines[j].strip().startswith("```"):
                j += 1
            code = "\n".join(lines[start:j])
            k = j + 1
            while k < len(lines) and not lines[k].strip():
                k += 1
            out, given = None, ""
            if k < len(lines) and lines[k].strip() == "```input":
                m = k + 1
                while not lines[m].strip().startswith("```"):
                    m += 1
                given = "\n".join(lines[k + 1:m]) + "\n"
                k = m + 1
                while k < len(lines) and not lines[k].strip():
                    k += 1
            if k < len(lines) and lines[k].strip() == "```output":
                m = k + 1
                while not lines[m].strip().startswith("```"):
                    m += 1
                out = "\n".join(lines[k + 1:m])
            found.append((start, code, out, fails, given))
            i = j + 1
        else:
            i += 1
    return found

bad = n = 0
with tempfile.TemporaryDirectory() as tmp:
    for path in sorted(glob.glob(os.path.join(ROOT, "course", "*", "*.md"))):
        text = open(path, encoding="utf-8").read()
        for line, code, out, fails, given in blocks(text):
            n += 1
            src, exe = os.path.join(tmp, "a.cpp"), os.path.join(tmp, "a.out")
            open(src, "w").write(code + "\n")
            c = subprocess.run(["g++", "-std=c++17", "-Wall", "-pedantic-errors", src, "-o", exe], capture_output=True, text=True)
            where = "%s:%d" % (os.path.relpath(path, ROOT), line)
            if fails:
                if c.returncode == 0:
                    print("%s: meant to fail, but it compiled" % where); bad += 1
                continue
            if c.returncode != 0:
                print("%s: does not compile\n%s" % (where, c.stderr)); bad += 1
                continue
            r = subprocess.run([exe], input=given, capture_output=True, text=True, timeout=10)
            # spaces at the end of a line cannot be seen on the page, so they are not compared
            same = lambda t: [ln.rstrip() for ln in t.rstrip("\n").split("\n")]
            if out is not None and same(r.stdout) != same(out):
                print("%s: prints\n%s\nbut the lesson shows\n%s" % (where, r.stdout, out)); bad += 1
print("%d examples checked, %d wrong" % (n, bad))
sys.exit(1 if bad else 0)
