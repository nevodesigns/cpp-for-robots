title: Splitting a program into files
minutes: 55
robot: A real robot's software is tens of thousands of lines: motor control, sensor drivers, the map, planning, the operator's commands. In one file nobody could find anything, two people could not work on it at once, and every small change would mean compiling all of it again. This lesson splits a program into pieces, each in its own files, the way every robot project is organised.
can:
  - put declarations in a header file and definitions in a source file
  - use `#include "..."` for your own headers, and say what `#include` does
  - protect a header with `#pragma once`
  - compile and link several files, together or one at a time
  - explain `undefined reference` and `multiple definition` errors from the linker
  - keep names apart with a `namespace`
---

## Before you start

::: check
Q: In lesson 1.9, what is a function's declaration?
* Its first line ending in a semicolon, saying it exists and how to call it
- Its body
- The line that calls it
Why: Lesson 1.9 said declarations are how programs are split across files. This lesson does that.
:::

## Header and source

The idea is simple. For each part of the program, make two files:

- A **header file**, ending in `.h`, with the declarations: the structs, and the first lines of the functions. It says *what* this part offers.
- A **source file**, ending in `.cpp`, with the definitions: the functions' bodies. It says *how*.

Any other file that wants to use the part includes its header. Here are the geometry functions from lessons 1.9 and 2.3 as their own part:

```cpp file geometry.h
#pragma once

struct Point {
    double x = 0.0;
    double y = 0.0;
};

double distance(Point a, Point b);
double heading_to_deg(Point from, Point to);
```

```cpp file geometry.cpp
#include "geometry.h"

#include <cmath>

const double pi = 3.14159265358979;

double distance(Point a, Point b) {
    return std::hypot(b.x - a.x, b.y - a.y);
}

double heading_to_deg(Point from, Point to) {
    return std::atan2(to.y - from.y, to.x - from.x) * 180.0 / pi;
}
```

```cpp file main.cpp
#include <iostream>

#include "geometry.h"

int main() {
    Point robot{1.0, 0.5};
    Point dock{4.0, 4.5};
    std::cout << "Dock: " << distance(robot, dock) << " m at "
              << heading_to_deg(robot, dock) << " degrees\n";
}
```

Compile both source files into one program, and run it:

```bash run
g++ -std=c++17 -Wall main.cpp geometry.cpp -o robot
./robot
```

```output
Dock: 5 m at 53.1301 degrees
```

Notice what is where. `main.cpp` knows nothing about how a distance is worked out; it only needs to know that `distance` exists and takes two `Point`s, and the header tells it that. `pi` is in `geometry.cpp` only, because nothing outside needs it. The header is the part's public face, and the source file keeps the details.

These examples cannot be run in the page, because the Run button compiles one file. Make the three files in a folder and type the commands in a terminal (lesson 1.2), or read on: every output shown was checked by compiling these exact files.

## What #include does

`#include` is not clever. Before compiling, a step called the **preprocessor** replaces each `#include` line with the whole text of the file it names. So when `main.cpp` is compiled, the compiler sees the struct and the two declarations exactly as if they had been typed at the top of `main.cpp`.

- `#include <iostream>`, with angle brackets, looks among the files that come with the compiler.
- `#include "geometry.h"`, with quotes, looks first in the same folder as the file doing the including. Use quotes for your own headers.

A source file should include its own header, as `geometry.cpp` does on its first line. Then, if the header and the definitions disagree, say a parameter's type was changed in one and not the other, the compiler notices at once.

## #pragma once

Headers include other headers. Suppose a `route.h` needs `Point`, so it has `#include "geometry.h"`, and `main.cpp` includes both `geometry.h` and `route.h`. The text of `geometry.h` now arrives in `main.cpp` twice, and `struct Point` is defined twice:

```text
geometry.h:1:8: error: redefinition of 'struct Point'
```

`#pragma once` as the first line of a header tells the preprocessor to include that file only once in each source file, however many times it is asked. Put it at the top of every header you write.

You will also see the older way of doing the same, an **include guard**:

```cpp
#ifndef GEOMETRY_H
#define GEOMETRY_H
// ... the header ...
#endif
```

It means: if the name `GEOMETRY_H` has not been defined yet, define it and read the header; the second time, it is defined, so skip to `#endif`. It works everywhere; `#pragma once` is shorter and every major compiler supports it.

## Compiling, then linking

Making a program from several files is two steps, which the one `g++` command above did together:

1. **Compiling**: each `.cpp` file, with everything it includes, is turned into machine code on its own, in an **object file** ending in `.o`. While compiling `main.cpp`, the compiler has never seen `geometry.cpp`. It trusts the declarations, and leaves a note: "call `distance` here, wherever it ends up".
2. **Linking**: the linker (lesson 1.10) joins the object files into one program, and fills in each note with the address of the real function.

The steps can be done one at a time:

```bash run
g++ -std=c++17 -Wall -c geometry.cpp
g++ -std=c++17 -Wall -c main.cpp
g++ main.o geometry.o -o robot
./robot
```

```output
Dock: 5 m at 53.1301 degrees
```

`-c` means "compile only, do not link": it makes `geometry.o` and `main.o`. The third command links them. This is the reason for splitting: change `main.cpp`, and only `main.cpp` needs compiling again. The geometry part, and in a real robot the thousands of lines of other parts, are linked as they are. Lesson 2.7 hands this bookkeeping to a tool.

## undefined reference, again

Lesson 1.10 promised another cause of `undefined reference`. Leave a source file out of the build:

```bash run fails
g++ -std=c++17 -Wall main.cpp -o robot
```

```text
undefined reference to `distance(Point, Point)'
undefined reference to `heading_to_deg(Point, Point)'
collect2: error: ld returned 1 exit status
```

`main.cpp` compiled perfectly: the header promised both functions. The linker then looked for their bodies, which are in `geometry.cpp`, and was never given it. When you see `undefined reference`, ask: which file defines this function, and is that file in the build?

## multiple definition

The opposite mistake is putting a function's body in a header. If two source files include that header, each gets its own copy of the function, and the linker finds two:

```text
multiple definition of `distance(Point, Point)'; main.o: first defined here
```

Headers hold declarations; bodies go in source files. (Struct definitions are allowed in headers, since every file that uses a struct needs to see its members, and the language allows the same struct definition in many files.)

## A second part

A robot has more than geometry. Here is a small motors part, with lesson 1.9's speed limit, and a `main.cpp` that uses both parts:

```cpp file motors.h
#pragma once

namespace motors {

const double max_speed_mps = 1.0;

double clamp_speed(double requested_mps);

}
```

```cpp file motors.cpp
#include "motors.h"

namespace motors {

double clamp_speed(double requested_mps) {
    if (requested_mps > max_speed_mps) {
        return max_speed_mps;
    }
    if (requested_mps < -max_speed_mps) {
        return -max_speed_mps;
    }
    return requested_mps;
}

}
```

```cpp file main.cpp
#include <iostream>

#include "geometry.h"
#include "motors.h"

int main() {
    Point robot{1.0, 0.5};
    Point dock{4.0, 4.5};
    double wanted = distance(robot, dock) / 2.0;    // reach the dock in 2 seconds
    std::cout << "Asked for " << wanted << " m/s, sent "
              << motors::clamp_speed(wanted) << " m/s\n";
}
```

```bash run
g++ -std=c++17 -Wall main.cpp geometry.cpp motors.cpp -o robot
./robot
```

```output
Asked for 2.5 m/s, sent 1 m/s
```

The new idea here is the `namespace`. Everything between `namespace motors {` and its `}` has the surname `motors`, so from outside it is called `motors::clamp_speed` and `motors::max_speed_mps`. That is exactly what `std::` is: the namespace of the standard library. In a big program, the sensors part might also have a `max_speed`, and the two would not clash. Note there is no semicolon after a namespace's closing brace.

A `const` like `max_speed_mps` may go in a header: every file that includes it gets its own copy of a constant, which is harmless and allowed.

::: warn Common mistakes at this stage
- **A source file left out of the build.** The linker reports `undefined reference`.
- **A function body in a header.** Two files include it, and the linker reports `multiple definition`.
- **No `#pragma once`.** A header included twice gives `redefinition` errors.
- **Angle brackets for your own header.** `#include <geometry.h>` may not find it. Use quotes.
- **Including a `.cpp` file.** Never `#include "geometry.cpp"`; give it to the compiler instead.
- **A header that does not include what it uses.** If `route.h` uses `Point`, it includes `geometry.h` itself, rather than hoping whoever includes `route.h` did it first.
:::

## Tasks

::: task 5 Build it yourself
Make the three files `geometry.h`, `geometry.cpp` and `main.cpp` from the lesson in a folder of their own, then build and run them, first with one `g++` command and then in three steps with `-c`. Change only `main.cpp` so it also prints the distance to a door at (6, 0.5). Which file needs compiling again?

::: solution
Only `main.cpp`: run `g++ -std=c++17 -Wall -c main.cpp`, then link again with `g++ main.o geometry.o -o robot`. `geometry.o` is still valid, because `geometry.cpp` and the header it includes did not change. (Change `geometry.h`, though, and every file that includes it must be compiled again.)
:::
:::

::: task 5 A sensors part
Add `sensors.h` and `sensors.cpp` in a `namespace sensors`, with a function `bool too_close(double distance_m)` that is true below 0.5 m. Use it from `main.cpp` and build all four source files together.

::: solution
```cpp
// sensors.h
#pragma once

namespace sensors {

bool too_close(double distance_m);

}
```

```cpp
// sensors.cpp
#include "sensors.h"

namespace sensors {

bool too_close(double distance_m) {
    return distance_m < 0.5;
}

}
```

In `main.cpp`, `#include "sensors.h"` and call `sensors::too_close(0.3)`. Build with `g++ -std=c++17 -Wall main.cpp geometry.cpp motors.cpp sensors.cpp -o robot`.
:::
:::

::: task 4 Break it on purpose
Make each of these mistakes in turn, build, and read the message: (a) leave `motors.cpp` out of the command; (b) remove `#pragma once` from `geometry.h` and add a `route.h` that includes `geometry.h`, then include both in `main.cpp`; (c) move the body of `clamp_speed` into `motors.h` and add a second source file that includes `motors.h`.

::: solution
(a) `undefined reference to 'motors::clamp_speed(double)'`, from the linker. (b) `redefinition of 'struct Point'`, from the compiler. (c) `multiple definition of 'motors::clamp_speed(double)'`, from the linker. Knowing which step reports a problem tells you where to look: the compiler is about one file's code, the linker about which files were given and what each one defines.
:::
:::

::: task 3 Which file?
For each, say whether it belongs in a header or a source file: (a) `struct Pose { ... };` (b) the body of `move_forward` (c) `double move_forward(Pose p, double d);` (d) `const double wheel_radius_m = 0.05;` used by several parts (e) a helper function only `geometry.cpp` uses.

::: solution
(a) header. (b) source. (c) header. (d) header is fine, as a constant. (e) source only, and not in the header at all: what other parts do not need to know, they should not see.
:::
:::

## Check yourself

::: check
Q: What does `#include "geometry.h"` do?
- Links `geometry.cpp` into the program
* Pastes the text of `geometry.h` in its place before compiling
- Compiles `geometry.h` on its own
Why: The preprocessor copies the file's text in. Linking is a separate, later step.

Q: `g++ main.cpp -o robot` fails with `undefined reference to 'distance(Point, Point)'`. What is the most likely fix?
* Add `geometry.cpp` to the command
- Add `#include "geometry.h"` to `main.cpp`
- Add `#pragma once`
Why: The declaration was found, or it would not have compiled. The definition, in another source file, was not given to the linker.

Q: Why should a function's body not go in a header?
- Headers cannot contain code
* Each source file that includes it gets a copy, and the linker finds the function defined more than once
- It makes the program slower
Why: That is the `multiple definition` error.

Q: What is `std`?
- A header file
* The namespace of the standard library
- A compiler setting
Why: `std::cout` is `cout` in the namespace `std`, just as `motors::clamp_speed` is `clamp_speed` in the namespace `motors`.
:::

## Key terms

| Term | Meaning |
|---|---|
| Header file | A `.h` file of declarations, included by the files that use them. |
| Source file | A `.cpp` file of definitions, compiled on its own. |
| Preprocessor | The step before compiling that carries out `#include` and other `#` lines. |
| `#pragma once` | Makes a header be included only once per source file. |
| Include guard | The older `#ifndef` way of doing the same. |
| Object file | A compiled source file (`.o`), waiting to be linked. |
| Linking | Joining object files into a program, connecting each call to its function. |
| `-c` | Tells `g++` to compile only, and not link. |
| Namespace | A named group of declarations, reached with `::`, as `motors::clamp_speed`. |
