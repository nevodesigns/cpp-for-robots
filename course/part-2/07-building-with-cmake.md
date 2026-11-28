title: Building with CMake
minutes: 50
robot: Lesson 2.6's build command grows with every file: `g++ -std=c++17 -Wall main.cpp geometry.cpp motors.cpp sensors.cpp ...`. A real robot has hundreds of files, more than one program, and must build on the robot's own small computer as well as on a laptop. Nobody types that. Almost every C++ robot project, including everything built on ROS 2, describes its build once in a file for a tool called CMake, and builds with one command. This lesson writes that file.
can:
  - write a `CMakeLists.txt` for a program in several files
  - configure and build with `cmake`, in a separate build folder
  - turn parts of a program into libraries and link programs to them
  - set the C++ standard and the warnings once for the whole project
  - say what CMake rebuilds after a change, and why
---

## Before you start

::: check
Q: In lesson 2.6, what does `g++ -c geometry.cpp` make?
- A program called `geometry`
* An object file, `geometry.o`, compiled but not linked
- A header
Why: Building is compiling each source file, then linking. CMake keeps track of both steps for you.
:::

## The project so far

These are lesson 2.6's files, unchanged: a geometry part, a motors part, and a `main.cpp` that uses both.

```cpp file geometry.h
#pragma once

struct Point {
    double x = 0.0;
    double y = 0.0;
};

double distance(Point a, Point b);
```

```cpp file geometry.cpp
#include "geometry.h"

#include <cmath>

double distance(Point a, Point b) {
    return std::hypot(b.x - a.x, b.y - a.y);
}
```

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
    double wanted = distance(robot, dock) / 2.0;
    std::cout << "Asked for " << wanted << " m/s, sent "
              << motors::clamp_speed(wanted) << " m/s\n";
}
```

## A first CMakeLists.txt

CMake reads a file called `CMakeLists.txt` in the project's top folder. It is written in CMake's own small language, one command per line:

```cmake file CMakeLists.txt
cmake_minimum_required(VERSION 3.16)
project(robot LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(robot main.cpp geometry.cpp motors.cpp)
target_compile_options(robot PRIVATE -Wall -Wextra)
```

Line by line:

- `cmake_minimum_required(VERSION 3.16)` says which CMake this file was written for. It must come first.
- `project(robot LANGUAGES CXX)` names the project; `CXX` is CMake's name for C++.
- The two `set` lines ask for C++17, and refuse to build with a compiler that cannot do it. This replaces `-std=c++17` on every command.
- `add_executable(robot ...)` is the heart of it: make a program called `robot` from these source files. Headers are not listed; they are found through the `#include` lines.
- `target_compile_options(robot PRIVATE -Wall -Wextra)` turns on warnings for that program (lesson 1.10).

A program, or a library, that CMake builds is called a **target**. Most CMake commands start with `target_` and name the target they change.

## Configure, then build

```bash run
cmake -S . -B build
cmake --build build
./build/robot
```

```output
Asked for 2.5 m/s, sent 1 m/s
```

There are two steps, and they are worth understanding:

1. **Configure**: `cmake -S . -B build` reads the `CMakeLists.txt` in the source folder `-S .` (the current folder) and sets up a build in the folder `-B build`. It finds your compiler, checks it, and writes the instructions for the real build there. It prints lines like these, which you can usually skim:

   ```text
   -- The CXX compiler identification is GNU 13.2.0
   -- Detecting CXX compiler ABI info - done
   -- Configuring done
   -- Generating done
   -- Build files have been written to: /home/you/robot/build
   ```

2. **Build**: `cmake --build build` compiles and links, and prints a line for each step, such as `[ 25%] Building CXX object CMakeFiles/robot.dir/main.cpp.o`. The program ends up in `build/robot`.

You configure once, and again only when `CMakeLists.txt` changes (CMake notices that and does it for you). After editing code, just run `cmake --build build`.

Everything CMake makes goes in `build/`, never among your source files. To start completely fresh, delete the `build` folder. In a project kept in git, `build/` goes in `.gitignore`.

## Only what changed

Edit `main.cpp` and build again, and the build prints only this (the first line, which some versions of CMake print, is it checking which headers each file includes):

```text
Consolidate compiler generated dependencies of target robot
[ 25%] Building CXX object CMakeFiles/robot.dir/main.cpp.o
[ 50%] Linking CXX executable robot
[100%] Built target robot
```

`geometry.cpp` and `motors.cpp` were not compiled again. CMake records which files each object file was made from, including every header it included, and compares their times. Change `geometry.h`, and both `geometry.cpp` and `main.cpp` are rebuilt, because both include it. This is lesson 2.6's reason for splitting files, done for you. On a big robot project, it is the difference between a build of seconds and one of half an hour.

## Libraries

As a project grows, its parts become **libraries**: compiled code that programs link to. A robot project usually has several programs, the robot itself, tools for testing, a tool for replaying logs, and they share the same parts. Here geometry and motors become libraries, and a second program, a route checker, uses geometry too:

```cpp file route_check.cpp
#include <iostream>

#include "geometry.h"

int main() {
    Point a{0.0, 0.0};
    Point b{3.0, 4.0};
    Point c{3.0, 10.0};
    std::cout << "Route: " << distance(a, b) + distance(b, c) << " m\n";
}
```

```cmake file CMakeLists.txt
cmake_minimum_required(VERSION 3.16)
project(robot LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
add_compile_options(-Wall -Wextra)

add_library(geometry geometry.cpp)
add_library(motors motors.cpp)

add_executable(robot main.cpp)
target_link_libraries(robot PRIVATE geometry motors)

add_executable(route_check route_check.cpp)
target_link_libraries(route_check PRIVATE geometry)
```

```bash run
cmake -S . -B build
cmake --build build
./build/robot
./build/route_check
```

```output
Route: 11 m
```

- `add_library(geometry geometry.cpp)` compiles `geometry.cpp` once, into a library target called `geometry`.
- `target_link_libraries(robot PRIVATE geometry motors)` links the program to both. `route_check` links only to `geometry`; it has nothing to do with motors.
- `add_compile_options(-Wall -Wextra)` sets the warnings for every target at once, instead of target by target.

Both programs are built by the one `cmake --build build`, and `geometry.cpp` is compiled once for both. The output box shows what the last command printed; `./build/robot` printed its line just before.

`PRIVATE` means "only `robot` itself uses this". When a library's own header includes another library's header, the link is made `PUBLIC` instead, so anything linking to the first gets the second too. That matters in bigger projects; for now, `PRIVATE` is right.

## Forgetting a file

The commonest CMake mistake is adding a source file to the project and not to `CMakeLists.txt`. Here `motors.cpp` is missing from the list:

```cmake file CMakeLists.txt
cmake_minimum_required(VERSION 3.16)
project(robot LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(robot main.cpp geometry.cpp)
```

```bash run fails
cmake -S . -B build
cmake --build build
```

```text
undefined reference to `motors::clamp_speed(double)'
collect2: error: ld returned 1 exit status
```

It is lesson 2.6's linker error again, with the same cause: the file that defines the function was not part of the build. When you see it in a CMake project, look at the target's list of sources and its `target_link_libraries`.

## Debug and Release

The same project can be built in different ways. The two you will use:

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Debug     # for finding bugs: no optimising, debug information
cmake -S . -B build-release -DCMAKE_BUILD_TYPE=Release   # for the robot: fully optimised
```

A Debug build runs slower but keeps everything a debugger (lesson 6.1) needs. A Release build is what goes on the robot, and can be many times faster in code like a control loop. Each lives in its own build folder, so you can keep both.

::: note CMake and ROS 2
ROS 2, the most widely used robot software framework, builds its C++ packages with CMake. Each ROS 2 package has a `CMakeLists.txt` with `project`, `add_executable`, `add_library` and `target_link_libraries`, the commands from this lesson, plus a few of its own for finding other ROS packages. What you learned here is most of what you need to read one.
:::

::: warn Common mistakes at this stage
- **A new source file not added to the target.** The linker reports `undefined reference`.
- **Building inside the source folder.** Always use a separate build folder (`-B build`), and keep it out of git.
- **Typing `g++` by hand in a CMake project.** Let CMake run the compiler, so every file gets the same standard and warnings.
- **Configuring again for every change.** Only `cmake --build build` is needed after editing code.
- **A strange error after big changes to `CMakeLists.txt`.** Delete the build folder and configure again from scratch.
:::

## Tasks

::: task 5 Build it
Make the five files from the start of the lesson and the first `CMakeLists.txt` in a new folder. Configure, build and run. Then change the message in `main.cpp`, build again, and look at which files were compiled.

::: solution
`cmake -S . -B build`, `cmake --build build`, `./build/robot`. After the change, the second build compiles only `main.cpp` and links again. If you change `geometry.h` instead, both `geometry.cpp` and `main.cpp` are compiled, since both include it.
:::
:::

::: task 5 Add the sensors part
Add the `sensors.h` and `sensors.cpp` from lesson 2.6's task as a library called `sensors`, and link `robot` to it. Call `sensors::too_close` from `main.cpp`.

::: solution
Add to `CMakeLists.txt`:

```cmake
add_library(sensors sensors.cpp)
```

and change the robot's line to:

```cmake
target_link_libraries(robot PRIVATE geometry motors sensors)
```

Then `cmake --build build`. CMake configures again by itself, because `CMakeLists.txt` changed.
:::
:::

::: task 4 A Release build
Build the project in Release mode in a second build folder, `build-release`. Run both programs to check they print the same thing.

::: solution
```bash
cmake -S . -B build-release -DCMAKE_BUILD_TYPE=Release
cmake --build build-release
./build-release/robot
```

They print the same. The difference is in speed and in what a debugger can show, which this small program is too quick to notice.
:::
:::

::: task 3 Read a CMakeLists.txt
Without running it, say what this builds, and which libraries each program uses.

```cmake
add_library(map map.cpp grid.cpp)
add_library(planner planner.cpp)
target_link_libraries(planner PUBLIC map)
add_executable(robot main.cpp)
target_link_libraries(robot PRIVATE planner)
add_executable(map_viewer viewer.cpp)
target_link_libraries(map_viewer PRIVATE map)
```

::: solution
Two libraries, `map` (from two source files) and `planner`, and two programs. `planner` uses `map`, and because that link is `PUBLIC`, `robot` gets `map` as well as `planner`. `map_viewer` uses only `map`. Building it compiles `map.cpp` and `grid.cpp` once, and both programs share the result.
:::
:::

## Check yourself

::: check
Q: What does `cmake -S . -B build` do?
* Reads `CMakeLists.txt` and sets up a build in the `build` folder
- Compiles and links the program
- Runs the program
Why: That is the configure step. `cmake --build build` does the compiling and linking.

Q: After editing only `main.cpp`, what does `cmake --build build` compile?
- Every source file
* Only `main.cpp`, then it links again
- Nothing, until you configure again
Why: CMake rebuilds only what depends on files that changed.

Q: What does `target_link_libraries(robot PRIVATE geometry)` mean?
- Copy `geometry.cpp` into `robot`
* Link the program `robot` to the library `geometry`
- Make `geometry` a program
Why: The library is compiled once and linked into each program that names it.

Q: You add `sensors.cpp` to the project and the build fails with `undefined reference to sensors::too_close`. What was forgotten?
- `#pragma once`
* Adding `sensors.cpp` to a target in `CMakeLists.txt`
- Deleting the build folder
Why: The file is not part of the build, so its definitions never reach the linker.
:::

## Key terms

| Term | Meaning |
|---|---|
| CMake | A tool that builds C++ projects from a description in `CMakeLists.txt`. |
| `CMakeLists.txt` | The file describing a project's targets and how to build them. |
| Target | Something CMake builds: a program or a library. |
| Configure | Reading `CMakeLists.txt` and setting up a build folder. |
| Build folder | Where CMake puts everything it makes, kept apart from the source. |
| Library | Compiled code that programs link to, made with `add_library`. |
| `target_link_libraries` | Links a target to libraries. |
| Debug, Release | Build types: easy to debug, or fully optimised. |
