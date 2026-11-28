# Handoff: how to pick this project up

This file is for whoever continues the work, a person or an AI assistant on another account or another computer. It holds everything that is not obvious from the code. Read it first, then `PLAN.md`, then the end of `docs/BUILD-LOG.md`. Keep the "Where it stands" section below up to date after every lesson.

## What this is

C++ for Robots is a free beginner course and website, by Nwokolo Victor (GitHub: nevodesigns). It teaches C++ from zero, using robot problems as the reason for every example, then moves on to robotics. It is taught in full on the page, like a university course: it does not send readers to other sites to learn.

- Live site: https://nevodesigns.github.io/cpp-for-robots/
- Repository: https://github.com/nevodesigns/cpp-for-robots (public)
- Every push to `main` checks every example, builds the site and publishes it (`.github/workflows/pages.yml`).

## The owner's rules

- **No AI attribution, anywhere.** No `Co-Authored-By` lines naming an AI, no "Generated with" lines, no AI listed as a contributor, in commits, pull requests or files. Commit as the owner, with the machine's git settings.
- **Writing style:** plain and simple. No em dashes or en dashes (the builder refuses a lesson containing one). No filler and no showy wording. A simple, quiet look.
- **Own branding:** the look is this project's own (paper `#fbfaf6`, ink `#17191c`, green `#0b7a5c`, a two-link arm logo). Do not copy the look or colours of the owner's other site, freerobotics.vercel.app.
- **Visual demos have a 2D and a 3D view** with a toggle, and the 3D has to look and feel real: proper lighting, shadows and materials, with true-to-size models. Leave a picture out rather than add 3D for its own sake.
- **Document everything as you go**, so nothing is lost if the computer is off or the account changes: the build log, this file, then commit and push.
- **When the owner says stop or pause:** save, commit, document and push at once.
- **Do not touch** the owner's other repository's local "rcpp site" pages (robotics-cpp-from-scratch). That repository also has a learning branch, `nevo-learning-progress`, which must never be pushed.

## How to work

```bash
python3 tools/check_examples.py   # compiles and runs every example; 0 wrong before any commit
python3 tools/build.py            # builds public/; open public/index.html to look
git add -A && git commit -m "..." && git push origin main
```

- A lesson is `course/part-N/NN-name.md`, listed in `course/course.json`. Its format is described at the top of `tools/build.py`. Copy the shape of an existing lesson: the robot problem, "By the end of this lesson you can", a check before starting, short sections with runnable examples, a common-mistakes box, tasks with worked solutions, a final check, key terms.
- Each runnable example's printed output is recorded under it, and the checker makes sure it is exact. An `input` block between them is what the reader types. Programs in several files use ```` ```cpp file NAME ```` blocks and ```` ```bash run ```` command blocks, also checked (see the top of `tools/check_examples.py`).
- Demos are in `tools/assets/scenes.js` (see the comment at its top and `viz.js`). Shared parts: `makeRover`, `makeTrack`.
- 3D uses three.js 0.147, kept in `tools/assets/vendor/`, because it is the last version that loads from a page opened straight from disk.
- Robot models are designed with text-to-cad (https://github.com/earthtojake/text-to-cad): scripts in `cad/`, built with `cad run cad/<name>.py`. To install it: `uv tool install cad`, then `cad telemetry off`, then `cad server start`. Only the `cad` command is used; its agent plugins are not needed.
- Verify demos with headless Chrome on a page of their own. Screenshots of scrolled pages come out blank.
- Anything painted on the floor in 3D must use `decal(material, layer)` in `scenes.js`, or it can vanish into the floor at low camera angles.

## Where it stands

Updated 28 November 2026.

- Part 1 (lessons 1.1 to 1.10) is complete and live. Part 2 (2.1 to 2.7) is complete and live. Part 3 (3.1 to 3.5) is complete and live. Part 4 (4.1 to 4.5) is complete and live. Part 5: 5.1 and 5.2 written. Next: 5.3 Lambdas. Then Part 6 as `PLAN.md` lists, then the robotics parts.
- Promises made in lessons, which later lessons must keep (remove each once kept): Part 5 must show catching the errors that `at`, `std::stod` and a constructor's `throw` raise (2.1, 2.2, 3.2), building on the small `try`/`catch` of 4.3. 5.4 must show `std::optional` as the safer "not found" (4.2). 5.6 must make 4.3's `LogSession` a real file, and write poses with `<<` (3.3). 5.3 must give algorithms rules as lambdas: remove readings below a value, sort obstacles by distance, count readings closer than 1 m (5.2). 5.7 must make 5.1's ring buffer a template for any size and type. 6.1 must teach a debugger (1.10). 6.2 and 6.3 build on 3.5's fake sensor. 6.4 must mention that `shared_ptr` counts safely across threads (4.4). 6.5 must use `std::lock_guard` as RAII (4.3). 6.6 must use fixed-size types such as `std::int32_t` (4.1).
- The demos so far are `drive` (1.3), `encoder` (1.4), `dock` (1.5), `obstacle` (1.7), `steps` (1.8), `waypoints` (1.9), `lidar` (2.1), `commands` (2.2), `pose` (2.3), `states` (2.4), `ramp` (3.1), `heading` (3.2), `frames` (3.3), `diffdrive` (3.4), `sensors` (3.5), `rear` (4.2), `guard` (4.3), `window` (5.1) and `median` (5.2).
- In progress: the rover modelled in text-to-cad (`cad/rover.py`), to replace the rover made from basic shapes in the demos.
