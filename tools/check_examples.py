#!/usr/bin/env python3
"""Compiles and runs every runnable example in the course, and checks what it prints.

    python3 tools/check_examples.py

A block fenced as ```cpp run must compile, and if an ```output block follows it,
the program must print exactly that (spaces at the ends of lines aside). A block fenced as ```cpp run fails must not
compile. An ```input block between them is typed in while it runs. Needs g++ with C++17.

Programs in several files: a block fenced as ```cpp file NAME (or any language, such as
```cmake file CMakeLists.txt) is saved under that name; a later block with the same name
replaces it. A block fenced as ```bash run is a list of commands, run one by one in a fresh
folder holding every file saved so far in that lesson. Each must succeed, and if an ```output
block follows, the last command must print exactly that. With ```bash run fails, the last
command must fail instead. Needs cmake as well, for the lessons that use it. Commands run in
bash; a line starting with `source`, `export` or `cd` stays in force for the lines after it in
the same block, as it would in a terminal, and a line ending in `&` (a program left running in
the background) runs in one shell with the lines after it, up to a line `wait`.

Blocks that need tools most computers do not have carry a tag after `run`, and are skipped
(and counted as skipped) where the tool is missing:

    ```bash run ros      needs ROS 2 Humble in /opt/ros/humble (Part 13)
    ```bash run gz       needs Gazebo's `gz` command (Part 13)
    ```bash run arm      needs the aarch64 cross-compiler and qemu (lesson 13.5)

They run with ROS_LOCALHOST_ONLY=1 and ROS_DOMAIN_ID=42, and Gazebo's with GZ_PARTITION=cfr_check, so
their messages stay on this computer and do not mix with any other ROS 2 or Gazebo programs running on it.
"""
import glob, os, re, shutil, signal, subprocess, sys, tempfile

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

def fence_after(lines, k):
    """The body of the ```output block starting at or after line k, if one is next."""
    while k < len(lines) and not lines[k].strip():
        k += 1
    if k < len(lines) and lines[k].strip() == "```output":
        m = k + 1
        while not lines[m].strip().startswith("```"):
            m += 1
        return "\n".join(lines[k + 1:m])
    return None

def projects(text):
    """Walks the fences in order, collecting files and the command blocks that use them."""
    lines, files, runs, i = text.split("\n"), {}, [], 0
    while i < len(lines):
        s = lines[i].strip()
        if s.startswith("```") and len(s) > 3:
            info = s[3:].split()
            j = i + 1
            while not lines[j].strip().startswith("```"):
                j += 1
            body = "\n".join(lines[i + 1:j])
            if "file" in info[1:]:
                files[info[info.index("file") + 1]] = body + "\n"
            elif info[0] == "bash" and "run" in info[1:]:
                cmds = [c for c in body.split("\n") if c.strip()]
                tags = [t for t in ("ros", "gz", "arm") if t in info[1:]]
                runs.append((i + 1, dict(files), cmds, "fails" in info, fence_after(lines, j + 1), tags))
            i = j + 1
        else:
            i += 1
    return runs

HAVE = {
    "ros": os.path.exists("/opt/ros/humble/setup.bash"),
    "gz": shutil.which("gz") is not None,
    "arm": shutil.which("aarch64-linux-gnu-g++") is not None
           and (shutil.which("qemu-aarch64") or shutil.which("qemu-aarch64-static")) is not None,
}
ENV = dict(os.environ, ROS_LOCALHOST_ONLY="1", ROS_DOMAIN_ID="42", GZ_PARTITION="cfr_check")
class Result:
    def __init__(self, code, out, err):
        self.returncode, self.stdout, self.stderr = code, out, err

def stop_session(sid):
    """Stops every process in session `sid`. A process group is not enough: `timeout` puts the
    program it runs in a group of its own, but it stays in the session."""
    for entry in os.listdir("/proc"):
        if not entry.isdigit():
            continue
        try:
            with open("/proc/%s/stat" % entry) as f:
                fields = f.read().rsplit(")", 1)[1].split()
            if int(fields[3]) == sid:   # after the name: state, ppid, pgrp, session
                os.kill(int(entry), signal.SIGKILL)
        except (OSError, ValueError, IndexError):
            pass

def shell(script, cwd):
    """Runs a script in bash, in a process group of its own, with what it prints going to files
    rather than pipes, so a program it left running in the background cannot hold the checker
    up; anything of its session still running when the script ends is stopped."""
    with tempfile.TemporaryFile("w+") as out, tempfile.TemporaryFile("w+") as err:
        p = subprocess.Popen(["bash", "-c", script], cwd=cwd, stdout=out, stderr=err, env=ENV,
                             start_new_session=True)
        try:
            code = p.wait(timeout=300)
        except subprocess.TimeoutExpired:
            code = -1
        stop_session(p.pid)
        out.seek(0); err.seek(0)
        return Result(code, out.read(), err.read())

same = lambda t: [ln.rstrip() for ln in t.rstrip("\n").split("\n")]
bad = n = 0
skipped = {}
for path in sorted(glob.glob(os.path.join(ROOT, "course", "*", "*.md"))):
    for line, files, cmds, fails, out, tags in projects(open(path, encoding="utf-8").read()):
        missing = [t for t in tags if not HAVE[t]]
        if missing:
            for t in missing:
                skipped[t] = skipped.get(t, 0) + 1
            continue
        n += 1
        where = "%s:%d" % (os.path.relpath(path, ROOT), line)
        with tempfile.TemporaryDirectory() as d:
            for name, body in files.items():
                os.makedirs(os.path.dirname(os.path.join(d, name)) or d, exist_ok=True)
                open(os.path.join(d, name), "w").write(body)
            kept, behind = [], []
            for k, cmd in enumerate(cmds):
                last = k == len(cmds) - 1
                if cmd.split()[0] in ("source", "export", "cd"):
                    kept.append(cmd)
                    if not last:
                        continue
                    full = "\n".join(["set -e"] + kept)
                elif (behind or cmd.rstrip().endswith("&")) and cmd.strip() != "wait" and not last:
                    behind.append(cmd)   # from a line ending in &, up to `wait`: one shell
                    continue
                else:
                    full = "\n".join(["set -e"] + kept + behind + [cmd])
                    behind = []
                r = shell(full, d)
                if last and fails:
                    if r.returncode == 0:
                        print("%s: `%s` was meant to fail, but it worked" % (where, cmd)); bad += 1
                    break
                if r.returncode != 0:
                    print("%s: `%s` failed\n%s%s" % (where, cmd, r.stdout, r.stderr)); bad += 1
                    break
                if last and out is not None and same(r.stdout) != same(out):
                    print("%s: `%s` prints\n%s\nbut the lesson shows\n%s" % (where, cmd, r.stdout, out)); bad += 1

with tempfile.TemporaryDirectory() as tmp:
    for path in sorted(glob.glob(os.path.join(ROOT, "course", "*", "*.md"))):
        text = open(path, encoding="utf-8").read()
        for line, code, out, fails, given in blocks(text):
            n += 1
            src, exe = os.path.join(tmp, "a.cpp"), os.path.join(tmp, "a.out")
            open(src, "w").write(code + "\n")
            c = subprocess.run(["g++", "-std=c++17", "-Wall", "-pedantic-errors", "-pthread", "-I/usr/include/eigen3", src, "-o", exe], capture_output=True, text=True)
            where = "%s:%d" % (os.path.relpath(path, ROOT), line)
            if fails:
                if c.returncode == 0:
                    print("%s: meant to fail, but it compiled" % where); bad += 1
                continue
            if c.returncode != 0:
                print("%s: does not compile\n%s" % (where, c.stderr)); bad += 1
                continue
            # run in an empty folder of its own, so examples that write files leave nothing behind
            with tempfile.TemporaryDirectory() as run_dir:
                r = subprocess.run([exe], input=given, capture_output=True, text=True, timeout=10, cwd=run_dir)
            # spaces at the end of a line cannot be seen on the page, so they are not compared
            if out is not None and same(r.stdout) != same(out):
                print("%s: prints\n%s\nbut the lesson shows\n%s" % (where, r.stdout, out)); bad += 1
print("%d examples checked, %d wrong" % (n, bad))
for t, k in sorted(skipped.items()):
    print("%d `bash run %s` blocks skipped: this computer does not have what they need" % (k, t))
sys.exit(1 if bad else 0)
