# Build log

What was built, why, and what went wrong on the way. Newest last.

## 23 November 2026: the plan, the site and the first lessons

The owner found the existing course (robotics-cpp-from-scratch) hard for beginners and asked for a new course and website that teaches everything itself, the way a good university course does, starting with C++ from zero through robot scenarios, with its own simple look.

Before writing anything, five open teaching projects were read: javascript.info, ai-engineering-from-scratch, The Odin Project, Web-Dev-For-Beginners and rustlings. What was taken from each, and what was left out, is in [PLAN.md](../PLAN.md). The method chosen is javascript.info's: one idea per section, an example for each that runs in the page, and graded tasks with worked solutions, framed by objectives and a short check before and after.

Built:

- `tools/build.py`, a builder with no dependencies that turns the lesson files into the website, and refuses a lesson that contains an em dash.
- `tools/check_examples.py`, which compiles every runnable example with g++, runs it, and fails if it prints anything other than what the lesson shows. A lesson can never show output its code does not produce.
- The Run button: examples are compiled and run by the public Compiler Explorer service (godbolt.org), which allows web pages to call it. When it cannot be reached, the output recorded when the lesson was written is still on the page.
- Lessons 1.1 to 1.3: what a program is, your first program, variables. 13 runnable examples, all checked.

Mistakes on the way: the builder had a quoting error in one line; lesson file names were first generated with uneven numbering (01-1 against 1-10) and were renumbered; headless browser screenshots come out blank when the page is scrolled, so demos are checked on a page of their own.

## 23 November 2026: visual demos in 2D and 3D

The owner asked for demos that switch between a 2D and a 3D view. A first version drew the 3D view with about 200 lines of our own code; it worked but looked flat, and the owner asked for 3D that feels real. The 3D view now uses three.js 0.147 (MIT licence), kept in `tools/assets/vendor/` so the demos work offline: light from the sky and the sun, soft shadows, materials that look like metal and rubber, and orbit controls with inertia. Version 0.147 was chosen because it is the last with plain script files, which load from a page opened straight from disk; later versions need a web server.

The first demo, in lesson 1.3, is a four-wheeled robot driving along a painted ten-metre track: speed and time sliders, a Play button, the sum written underneath, and wheels that turn by exactly distance divided by radius as it drives. Its 2D view is a side view with a metre scale for reading values off.
