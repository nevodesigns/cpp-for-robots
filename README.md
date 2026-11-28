# C++ for Robots

A free course that teaches C++ from the very beginning, using robots as the reason for every example. Start with no programming at all; finish able to write the software inside a real robot.

**Read it here: https://nevodesigns.github.io/cpp-for-robots/**

Every lesson teaches one idea with a robot problem behind it, shows it in small examples you can run in the browser, and ends with tasks that have worked solutions and a short quiz. The plan for the whole course, and the open teaching projects it learned from, are in [PLAN.md](PLAN.md).

Carrying the work on? Start with [docs/HANDOFF.md](docs/HANDOFF.md): the rules, how to work, and where things stand.

## Build the website

```bash
python3 tools/check_examples.py   # compiles every example and checks what it prints (needs g++)
python3 tools/build.py            # writes the site to public/
```

Open `public/index.html`, or serve the `public/` folder from any static host. Nothing else is needed. Every push to `main` checks the examples, builds the site and publishes it with GitHub Pages (`.github/workflows/pages.yml`); if any example prints the wrong thing, nothing is published.

## Write a lesson

Lessons are Markdown files in `course/part-N/`, listed in `course/course.json`. The blocks a lesson can use (runnable examples, their recorded output, checks, tasks with solutions, notes) are described at the top of `tools/build.py`. Every runnable example is compiled and its output checked before the site is built, so a lesson never shows output its code does not produce.
