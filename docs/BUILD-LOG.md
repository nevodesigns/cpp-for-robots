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

## 28 November 2026: lesson 1.4, types

Lesson 1.4 teaches `int`, `double`, `bool` and `char` through a wheel encoder: the encoder counts whole ticks (an `int`) and the distance they mean is a measurement (a `double`). It covers integer division, a `double` quietly dropping its fraction in an `int`, why `0.1 + 0.2` is not exactly `0.3`, and how long an `int` tick count lasts before it overflows (about 58 hours at 1024 ticks a turn and 10 turns a second). 8 runnable examples, all checked.

Its demo is the encoder itself: in 2D, the slotted disk with its sensor and the two numbers side by side; in 3D, a wheel with a 64-slot encoder disk, the optical sensor straddling the slots and an axle, rolling along the floor, with the camera following it.

Mistakes on the way:

- The lesson said `int ticks{measured_ticks};` would not compile. The standard forbids it, but GCC on its default settings only warns and compiles it, and the example checker caught the claim. Both the checker and the Run button now compile with `-pedantic-errors`, so GCC enforces the standard and the lesson, the checker and the page agree.
- The first 3D camera looked at the outer face of the wheel, where the hub is, from too far away: the orbit controls would not come closer than 1.2 m, which suits a robot on a track but not a 5 cm wheel. Each scene now sets its own zoom range, and a scene can name a point for the camera to follow as it moves.
- Earlier commits were made with an email given on the command line; from this one on, commits use the machine's own git setting.

## 28 November 2026: lesson 1.5, arithmetic

Lesson 1.5 teaches the five operators, the order C++ applies them in, keeping the fraction by converting before dividing, the short forms `+=`, `-=` and `++`, the functions in `<cmath>`, and degrees against radians. Its robot problem is working out how far away the charging dock is, which is Pythagoras. 6 runnable examples, all checked (27 across the course).

Its demo, `dock`, is a 6 m by 5 m room with the dock fixed at (4, 4.5) and sliders for the robot's x and y. The 2D view is a plan of the room with dx and dy drawn dashed and the straight line in the accent colour; the 3D view is the same room with low walls, a charging dock with a lit panel, and the rover turned to face the dock by `atan2(dy, dx)`. The readout writes the sum out in C++.

Mistakes on the way: the recorded output of the radians example first said `cos(90 degrees)` prints `6.12323e-17`, which is what a full-precision pi gives. The lesson writes pi with 15 digits, which gives `1.61554e-15`, and the checker caught it. The output and its explanation were corrected.

## 28 November 2026: the site goes live

The owner left the timing to us, and the site went live once Part 1 had five lessons: https://nevodesigns.github.io/cpp-for-robots/. The repository was made public, since GitHub Pages on a free account needs a public repository, after checking that no tracked file holds anything private. `.github/workflows/pages.yml` runs on every push to `main`: it compiles and checks every example, builds the site, and publishes it. A lesson with wrong output stops the deploy.

## 28 November 2026: lesson 1.6, reading input

Lesson 1.6 teaches `std::cin >>`, several values on a line, how the input queue is read (each `>>` stops at the first character that does not fit, and leaves it), `std::string` and `std::getline`, the empty line after mixing `>>` with `std::getline` and the `std::ws` fix, and what a failed read does (stores 0, and every later read does nothing). Lesson 1.7 will come back to the failed read once the reader can make decisions. 7 runnable examples, all checked (34 across the course). It has no 2D/3D demo: a picture of a queue of characters would be 3D for its own sake, so the queue is drawn as text.

New in the tools: an ```` ```input ```` block between an example and its output is what the user types. The checker feeds it to the program; the page shows it as an editable "Typed in" box under the code, and the Run button sends it to the compiler service as the program's input.

## 28 November 2026: lesson 1.7, decisions

Lesson 1.7 teaches `if`, `else`, the six comparisons, `else if` chains (the first true condition wins, so the most urgent case goes first), `&&`, `||` and `!` with short-circuit evaluation, the `=` against `==` mistake (shown running, with GCC's warning), comparing `double`s against a tolerance, `switch` with fall-through and `default`, scope, and, coming back to lesson 1.6, noticing a failed read and asking once more with `std::cin.clear()` and `std::cin.ignore()`. Asking until the answer is good waits for loops in 1.8. 9 runnable examples and one that must not compile, all checked (43 across the course).

Its demo, `obstacle`, is the stop, slow or drive chain itself: the robot on the track facing a wall, the stop zone (0.5 m) and slow zone (1.5 m) painted on the floor, and a slider for the distance. The sensor's beam takes the colour of the branch that runs, and the readout prints the chain with that branch in bold.

Fixed on the way: a table cell could not hold a `|`, so `||` broke the table of logical operators. Cells now accept `\|`.

The owner approved installing text-to-cad. Only its `cad` command was installed, with `uv tool install cad` (0.11.19), and its telemetry was turned off with `cad telemetry off`. Its plugins for agent apps were not installed, since the course only needs the command.

## 28 November 2026: lesson 1.8, loops

Lesson 1.8 teaches `while` through a control loop (move speed times `dt` each tick until the target is reached), why a loop in fixed steps stops past its target, `for` and counting from 0, `do` ... `while` to ask until the input is good (keeping lesson 1.7's promise, and checking `std::cin.eof()` so a run-out input cannot loop for ever), `while (std::cin >> reading)` to read everything, `continue` to skip sensor readings with no echo, `break` to stop at the first obstacle, and nested loops printing a grid map. 7 runnable examples, all checked (50 across the course).

Its demo, `steps`, runs the lesson's loop in the page with the same doubles: sliders for speed, `dt` and the target, a mark on the track at the end of every tick (red once past the target), and Play drives the robot through the ticks.

Caught on the way: a task's solution said the battery loop prints "31 or 32". Running it gives 31, because after 31 subtractions of 0.05 the voltage is 11.04999..., so the solution now says 31 and explains why.

Also added `docs/HANDOFF.md`: the owner's rules, how to work, and where things stand, so anyone can carry on from the repository alone.

## 28 November 2026: lesson 1.9, functions

Lesson 1.9 teaches writing and calling functions (`deg_to_rad`, `ticks_to_metres`), parameters and arguments, `void` functions, several `return`s (`clamp_speed`, the guard every robot puts in front of its motors), `bool` functions, passing by value and by reference with `&`, and declaring a function before `main` and defining it after. It keeps lesson 1.5's promise: the distance and direction to the dock become `distance_to` and `heading_to_deg`. 9 runnable examples and one that must not compile, all checked (59 across the course).

Its demo, `waypoints`, sends the robot round four traffic cones in the room from lesson 1.5. Each leg is one call of the two functions with different arguments; the slider sets how many calls have been made, the readout lists each call and what it returned, and Play turns and drives the robot along the legs. The room and its 2D plan are now shared helpers (`makeRoom`, `drawRoom`, `drawRoverTop`), used by both `dock` and `waypoints`.

Caught on the way: a task's solution said 1 m is 3259.5 ticks; it is 3259.49, and the text was corrected.

## 28 November 2026: lesson 1.10, errors you will see; Part 1 complete

Lesson 1.10 teaches the four kinds of error (compile, link, crash, logic), how to read a GCC message (file, line, column, `error:`, `warning:`, `note:`, fix the first one first, the mistake may be on the line before), the six compile errors beginners meet most, warnings with `-Wall`, `-Wextra` and `-Werror`, link errors (`undefined reference`), a crash (`SIGFPE` from an integer division by zero), `inf` and `nan`, and finding a logic error by testing against a known answer and printing what the loop does. It ends with the Part 1 project, a route planner that uses every lesson of the part. 3 runnable examples and 7 that must not compile, all checked (69 across the course). It has no demo: none of it is a picture.

Every error message quoted in the lesson was taken from GCC 13.2 on the Compiler Explorer service, the same compiler the Run button uses, so the page and the lesson agree word for word.

Fixed on the way: the lesson first said `-Wall` was shown in lesson 1.2, which compiles with plain `g++`. It now says so. Lessons 1.9 and 1.10 promise that Part 6 covers programs in several files and a debugger, which the plan did not have, so Part 6 gained two lessons at its start: 6.1 Several files and CMake, and 6.2 Using a debugger (the rest moved down to 6.3 to 6.8).

Part 1 (10 lessons) is complete. Next is Part 2, Organising data.

Correction, the same day: Part 2 already plans references (2.5), several files (2.6) and CMake (2.7), so adding "Several files and CMake" to Part 6 duplicated them. Lessons 1.9 and 1.10 now point to 2.5 and 2.6, and Part 6 keeps one new lesson, 6.1 Using a debugger, with the rest as 6.2 to 6.7. Lesson: read the whole plan before adding to it.

## 28 November 2026: lesson 2.1, arrays and std::vector

Part 2 starts. Lesson 2.1 teaches `std::vector` through a lidar scan: elements, indexes and why they count from 0 (an index is the distance from the first element, which keeps lesson 1.8's promise), `size()`, looping with `std::size_t` (and the sign-compare warning an `int` gives), range-based `for`, finding the nearest obstacle by keeping its index, `push_back` from the input, making a vector of a size, going past the end (undefined behaviour) and `at`, a grid map as a vector of vectors (keeping lesson 1.8's other promise), `std::array` for a fixed size, and `long long` (keeping lesson 1.4's promise). Passing a vector by value is shown and left for 2.5 to improve. 8 runnable examples, all checked (76 across the course).

Its demo, `lidar`, is a robot in the lesson 1.5 room with two crates and a pillar. The 360 readings are real ray casts (walls, crates by the slab method, the pillar as a circle), rounded to the millimetre as a lidar reports them. The 2D view shows the rays over the plan and the scan plotted by index; the 3D view draws every ray and the point it hit, the chosen index as a bright beam, and the nearest reading in red. The room's walls were raised from 0.25 m to 0.45 m so the lidar, at 0.33 m, hits them instead of seeing over them.

## 28 November 2026: lesson 2.2, strings

Lesson 2.2 teaches `std::string` (joining, `size`, indexing, comparing, and why two quoted texts cannot be added), `find` and `std::string::npos`, `substr`, `std::stod`, `std::stoi` and `std::to_string`, `std::istringstream` (reading a string with `>>` exactly as from `std::cin`) and `std::ostringstream`, upper case with `std::toupper` and the right casts, escape sequences, and a command interpreter for `MOVE`, `TURN` and `STOP` that rejects bad lines clearly. 6 runnable examples, all checked (82 across the course).

Its demo, `commands`, runs six command lines. The 2D view draws the current line as character boxes with their indexes, the space that `find(' ')` found, the two `substr` pieces, and below them the room with the path driven so far; the 3D view drives the robot through the commands with the current one written on a board floating above it.

## 28 November 2026: lesson 2.3, structs

Lesson 2.3 teaches `struct` through a robot's pose: members with default values (and why they need them), making one with braces, functions that take and return a `Pose` (`move_forward`, the formula of mobile robotics, and `turn`), copies, structs inside structs and a `std::vector<Point>` route, why `==` does not compile for a struct you defined (lesson 3.3 will teach it), and the missing semicolon after a struct. 4 runnable examples and 2 that must not compile, all checked (88 across the course).

Its demo, `pose`, has sliders for the pose's x, y and heading and a distance; it draws the robot at the pose and a see-through robot where `move_forward(p, d)` puts it, with the cos and sin parts of the move on the floor.

Caught on the way: the "drive a square" task's solution guessed at the leftover rounding; running it gives `(-3.07028e-15, 3.33067e-15)`, which the solution now quotes.

## 28 November 2026: lesson 2.4, enums and state

Lesson 2.4 teaches why numbers and separate `bool`s are poor ways to store a robot's state, `enum class` and its scoped names, a `switch` over an enum with every value listed (no `default`, so `-Wswitch` catches a missing case), `to_string` functions and overloading, why an enum cannot be printed directly (lesson 3.3), a state machine as one `next_state(state, event)` function with the emergency-stop rule in it, and the plain `enum` of older code. 3 runnable examples and 1 that must not compile, all checked (92 across the course).

Its demo, `states`, runs the lesson's nine events. The 2D view draws the state machine with the current state lit, the last transition marked and the event list beside it; the 3D view shows the robot doing what each state means (driving, steering round a crate, docked at its charger, stopped), with a light on top in the state's colour.

Caught on the way: the first 3D version had the robot driving to its dock while in the Charging state, though the lesson's `motor_speed(Charging)` is 0. The dock was moved to the end of the Driving leg, so the robot docks while driving and is still while it charges. Two arrow labels in the diagram overlapped and were moved to the outside of their curves.

## 28 November 2026: lesson 2.5, references and const

Lesson 2.5 keeps lesson 1.9's promise to explain references, and lesson 2.1's to pass a vector without copying it. It teaches a reference as another name, the two rules that follow (it must be bound when made, and it is never re-bound), `const &` parameters and the "read-only location" error, a table for choosing by value, `&` or `const &`, changing elements with `double&` in a range-based `for` (clamping lidar readings that never came back), `auto` and `const auto&`, why `const &` accepts a temporary and `&` does not (with GCC's lvalue and rvalue message explained), and dangling references. 4 runnable examples and 2 that must not compile, all checked (98 across the course). It has no demo: references are about memory, not about anything a robot does in space.

Changed in the checker: spaces at the ends of lines are no longer compared. They cannot be seen on the page, editors remove them from lesson files, and a loop printing `d << " "` leaves one after the last number.

## 28 November 2026: lesson 2.6, splitting a program into files

Lesson 2.6 teaches headers for declarations and source files for definitions, what `#include` does (the preprocessor pastes the text), quotes against angle brackets, `#pragma once` and the older include guard, compiling with `-c` and linking as separate steps, the linker errors `undefined reference` (keeping lesson 1.10's promise: a source file left out of the build) and `multiple definition`, and namespaces, with a geometry part and a motors part. It has no demo.

New in the tools, so examples in several files are checked like any other: a fence such as ```` ```cpp file geometry.h ```` saves a file (a later block with the same name replaces it), and ```` ```bash run ```` runs its commands in a fresh folder holding the lesson's files so far; each must succeed, the last one's output is compared with the ```` ```output ```` block after it, and ```` ```bash run fails ```` expects the last command to fail. The page shows files with their names and commands as a terminal. 4 builds, all checked (102 checks across the course).

## 28 November 2026: lesson 2.7, building with CMake; Part 2 complete

Lesson 2.7 teaches a first `CMakeLists.txt` (`cmake_minimum_required`, `project`, the C++ standard, `add_executable`, warnings), configuring and building in a separate build folder, what CMake rebuilds after a change and why, libraries with `add_library` and `target_link_libraries` (two programs sharing one), `PRIVATE` and `PUBLIC`, the forgotten-source-file link error, Debug and Release builds, and how this maps onto ROS 2 packages. Its three builds are checked by running cmake for real (105 checks across the course; the checker now takes about a minute and a half, mostly cmake). The rebuild output quoted in the lesson was taken from a real rebuild after touching `main.cpp`.

Part 2 (7 lessons) is complete. Next is Part 3, Classes.

## 28 November 2026: lesson 3.1, classes and objects

Part 3 starts. Lesson 3.1 teaches classes through a `Motor`: why a struct cannot protect a speed limit, member functions, `public` and `private` (and the "is private within this context" error), objects each with their own data, encapsulation, `const` member functions (and the "discards qualifiers" error), a motor that ramps towards its target with an acceleration limit, struct against class and the word invariant, and member functions defined in a source file with `Motor::` (built with the multi-file checker). 3 runnable examples, 1 that must not compile and 1 build, all checked (109 across the course).

Its demo, `ramp`, runs the lesson's `Motor::update` tick by tick with sliders for the target and the acceleration limit. The 2D view is a graph of speed against time, with the target dashed, above a track with the robot; the 3D view drives the robot along the track at that speed, with the camera following it.

## 28 November 2026: lesson 3.2, constructors and invariants

Lesson 3.2 keeps lesson 3.1's promise that an object starts with its invariants true. It teaches constructors and the member initialiser list, why a class with a constructor has no default one (and default arguments when a default is wanted), refusing bad values with `throw std::invalid_argument` (catching is left to Part 5), an invariant kept by every member function in a `Heading` class that keeps its angle in (-180, 180], `static` member functions, `explicit`, and the order members are started in (`-Wreorder`). 2 runnable examples and 2 that must not compile, all checked (113 across the course). The quoted errors and warnings were taken from GCC.

Its demo, `heading`, takes an angle from -720 to 720 degrees. The 2D view draws the angle given as a spiral, one loop per turn, with the stored angle as a needle; the 3D view turns the robot on a compass rose painted on the floor.

## 28 November 2026: lesson 3.3, operators

Lesson 3.3 keeps the promise of lessons 2.3 and 2.4 to teach `==` and `<<` for your own types. It teaches operators as functions with special names through a `Vec2`: `+`, `-` and `*` (and why both orders of `*` are separate functions), `operator<<` returning the stream so it chains, `+=` as a member returning `*this`, an exact `==` with a separate `near` for measured values, `<<` for an enum, the robot frame and the world frame with `rotate`, and when not to give a type an operator. 6 runnable examples, all checked (119 across the course).

Its demo, `frames`, has sliders for the robot's heading and for a point the lidar sees, ahead and to the left. It draws the robot's own x and y axes, the point split into "ahead" and "left", and where `robot + rotate(seen, heading)` puts it on the map; in 3D an orange post marks the obstacle.

## 28 November 2026: lesson 3.4, composition

Lesson 3.4 teaches composition by building a `Robot` from two `Motor`s and a `Pose`: member objects started in the initialiser list (and the `Motor::Motor()` error when one is left out), the robot giving orders to its parts while each part keeps its own rules, differential-drive kinematics (wheel speeds from a speed and a turn rate, and back), getters returning `const &`, and one class, one job. 1 runnable example and 1 that must not compile, all checked (121 across the course). The spin-on-the-spot task's answer, 114.192 degrees, was taken from running it.

Its demo, `diffdrive`, has a slider for each wheel's speed. The 2D view draws the path from above, scaled to fit, with arrows for each wheel's speed; the 3D view drives the robot along a ribbon of its path with the left and right wheels turning by their own distances, the camera following it. The readout gives `v`, `w` and whether the path is a line, a circle (with its radius) or a spin.

## 28 November 2026: lesson 3.5, interfaces and virtual functions; Part 3 complete

Lesson 3.5 teaches an interface (`DistanceSensor`) as a class of pure virtual functions, three implementations (an ultrasonic sensor timing an echo of sound, an infrared time-of-flight chip reporting millimetres, and the front sector of a lidar scan), one `check` function working with all of them through `const DistanceSensor&` (dynamic dispatch and polymorphism), what happens without `virtual`, `override` and its typo-catching error, abstract classes, the virtual destructor (Part 4 shows the case it saves), a fake sensor that tests the stop rule and finds the 0.5 m edge case, a robot holding a reference to any sensor, and "is a" against "has a". 4 runnable examples and 1 that must not compile, all checked (125 across the course).

Its demo, `sensors`, puts a tilted wall in front of the robot. The three sensors measure it by their own physics, worked out by casting rays at the wall: the ultrasonic sensor's 30-degree cone reports the nearest part of the wall it hears, the infrared beam measures straight ahead, and the lidar reports the nearest of 61 rays. The readout shows each class's `distance_m()`.

Caught on the way: the first 3D ultrasonic cone was placed with its tip at the far end instead of at the robot's nose.

Part 3 (5 lessons) is complete. Next is Part 4, Memory and resources.

## 28 November 2026: lesson 4.1, the stack and the heap

Part 4 starts. Lesson 4.1 keeps lesson 2.5's promise to explain how long things live. It teaches bytes, addresses and `sizeof` (with padding, and why a vector of 360 readings is 24 bytes), the stack and stack frames (and why lesson 2.5's reference dangled), when destructors run and in what order (a `Tracer` class that prints as objects are made and destroyed), the heap and what `std::vector` keeps there, capacity and `reserve` (and the rule for control loops: ask for memory before the loop, `clear` inside it), stack overflow, `static` locals, and the three kinds of lifetime. 4 runnable examples, all checked (129 across the course). It has no demo: memory is not something the robot does in space.

The sizes and vector capacities quoted depend on the compiler and its library, so they were checked on GCC 13.2 on the Compiler Explorer service, the Run button's compiler, as well as locally; both print the same.

## 28 November 2026: lesson 4.2, pointers

Lesson 4.2 teaches pointers through a rear sensor that may not be fitted: `T*`, `&x` and `*p` (and the two jobs of `&`), `nullptr` and checking before use, `->`, what following a null pointer does (a segmentation fault, or worse on a microcontroller), pointer against reference, re-pointing, a `std::vector<const DistanceSensor*>` holding different kinds of sensor (non-owning; lesson 4.4 owns them), `this` (keeping lesson 3.3's promise, so `return *this;` is explained), `const` with pointers, and why the course does not use `new` and `delete` directly. 4 runnable examples, all checked (133 across the course).

Its demo, `rear`, backs the robot towards a wall at 0.3 m/s. With the rear sensor connected (a small ultrasonic module with its two transducers, in 3D), it stops 0.4 m short; set the slider to 0, `nullptr`, and the module disappears and `can_reverse()` refuses to move at all.

## 28 November 2026: lesson 4.3, RAII

Lesson 4.3 keeps lesson 4.1's promise to use destructors to always close a port and stop a motor. It teaches resources, why giving them back by hand fails (an early return that leaves a port open, shown running), RAII with a `SerialPort` class, a `MotorGuard` whose destructor stops the motor when a control loop is left by an error (with just enough `try` and `catch` to show stack unwinding; Part 5 does errors properly), deleting the copy constructor and copy assignment (and the "use of deleted function" error), the standard library's RAII classes, and the rule of zero. 3 runnable examples and 1 that must not compile, all checked (137 across the course).

Its demo, `guard`, drives the robot towards a wall at 0.5 m/s; a fault ends the control loop at a time set by a slider. With the guard, the motor is stopped and the robot brakes, a red light on; without it, the motor keeps its last speed and the robot drives into the wall.

Caught on the way:

- A task claimed that `MotorGuard(motor);` makes a temporary that stops the motor at once. GCC reads that line as declaring a variable called `motor`, and it does not compile. The form that does compile and has the bug is `MotorGuard{motor};`, checked by running it; the task and the mistakes box now use it.
- In 3D, the painted track vanished at some camera angles (first seen in this demo; the obstacle demo did it too from the same camera). The track lay 1.5 mm above the floor, too close for the depth buffer at a low angle, and the floor was drawn over it. Fixed for every demo: a `decal()` helper gives every floor marking a polygon offset (layer 1 for the track and the compass rose, layer 2 for trails, zones and lines on top of them), the floor under the track was lowered to 6 mm below it, the track's texture is now copied onto a canvas with power-of-two sides, and the renderer uses a logarithmic depth buffer. Seven demos were rendered again to check.

## 28 November 2026: lesson 4.4, unique_ptr and shared_ptr

Lesson 4.4 keeps three promises from lessons 3.5 and 4.2: the case a virtual destructor saves (a `Lidar` destroyed through a `unique_ptr<DistanceSensor>`, whose destructor stops its spinning motor only because the base destructor is virtual), a container that owns different kinds of sensor (`std::vector<std::unique_ptr<DistanceSensor>>`), and a robot that owns its sensor. It teaches `std::unique_ptr` and `std::make_unique`, a factory function choosing the kind from a configuration word, `std::move` for handing ownership on (fully explained in 4.5), `std::shared_ptr` with its use count (and why to prefer `unique_ptr`), and the split between owning and only using. 5 runnable examples, all checked (142 across the course). It has no demo.

Found on the way: GCC's `-Wall` does not warn when a polymorphic base class lacks a virtual destructor and objects are destroyed through it by a `unique_ptr`. `-Wnon-virtual-dtor` does, at the class; the lesson quotes its message.

## 28 November 2026: lesson 4.5, moving instead of copying; Part 4 complete

Lesson 4.5 keeps lesson 4.4's promise to explain `std::move`. Through a 921,600-byte camera frame with a copy constructor and a move constructor that count, it shows copy elision on return (no copy, no move), a copy for a named value still in use, and a move with `std::move`, then what moving does and what is left behind, when C++ moves by itself, why `return std::move(local);` is worse (GCC's `-Wpessimizing-move`, quoted from a real compile), the move constructor with `&&` and `noexcept` (and why `std::vector` needs the `noexcept`), the rule of zero for moves, taking by value and moving into place, and `emplace_back`. 2 runnable examples, all checked (144 across the course). It has no demo.

The counts in the first example were checked at -O0 and -O1, since copy elision of a named local is allowed but not required: GCC elides it at both.

Part 4 (5 lessons) is complete. Next is Part 5, The standard library.

## 28 November 2026: lesson 5.1, containers

Part 5 starts. Lesson 5.1 teaches a sliding window and moving average with `std::deque` (with typed-in readings, one of them bad), a ring buffer over `std::array` that never asks for memory while running, `std::map` for settings by name (with `find`, iterators, `end()`, structured bindings, and the trap that `[]` adds a missing key), `std::unordered_map`, `std::set` of visited grid squares with `std::pair` and `insert(...).second`, `std::queue` for commands in order, and a table for choosing a container. 5 runnable examples, all checked (149 across the course).

Its demo, `window`, drives the robot past a wall with a bump, taking a side reading each tick, one of them bad. The 2D view charts every reading, shades the window, and draws the moving average; the 3D view shows only the readings still in the window as dots on the wall, with the current reading as a beam and the camera following the robot. A bigger window smooths more and notices the bump later.

## 28 November 2026: lesson 5.2, algorithms

Lesson 5.2 keeps lesson 5.1's promises of the median and iterators. It teaches iterators and half-open ranges, `std::min_element`, `std::max_element`, `std::accumulate` (and why to start from `0.0`), `std::sort` and the median against the mean, a median filter over a `std::deque` with typed-in readings containing false echoes, `std::nth_element`, `std::count`, `std::find`, the erase-remove pattern, `std::clamp`, and why to prefer the library to hand-written loops. 3 runnable examples, all checked (152 across the course).

Its demo, `median`, races two robots towards the same wall with the same noisy sensor and false echoes of 0.12 m at readings 10, 30 and 31. One stops when the latest reading is below 0.5 m, and stops 2.5 m short for nothing; the other uses the median of the window and stops at the wall. A window of 3 is fooled by the pair of false echoes, showing that the window must be more than twice the longest run of bad readings.

Caught by the checker: the median filter's first input placed one false echo so close before a pair that three of the five readings in the window were bad, and the median dropped to 0.12, while the text said it never would. The echoes were spaced out, the output recorded from a real run, and the text now tells the story, since it is the lesson's point. A task also said `accumulate` from `0` printed 3 for 0.5, 1.2 and 1.4; it prints 2, and the explanation was corrected step by step.

## 28 November 2026: lesson 5.3, lambdas

Lesson 5.3 keeps lesson 5.2's promise to give algorithms rules. It teaches lambdas and predicates with `std::count_if`, captures by value and by reference (and that a captured copy is `const`, checked with a real compile), `std::any_of`, `std::all_of`, `std::find_if`, `std::for_each`, sorting a vector of `Obstacle` structs by a comparison, `std::remove_if` dropping weak lidar echoes, `std::transform`, callbacks with `std::function` through an emergency stop that tells the motors, the log and the screen, and the stored lambda whose reference capture dangles. 5 runnable examples, all checked (157 across the course).

Its demo, `filter`, runs `count_if` with a lambda over lesson 2.1's real lidar scan. Sliders set the limit and switch the rule between closer and further; the rays the lambda returns `true` for light up, and the limit is drawn as a circle round the robot.

## 28 November 2026: lesson 5.4, std::optional and errors

Lesson 5.4 keeps lesson 4.2's promise of `std::optional` as the safer "not found", and the promise of lessons 2.1, 2.2 and 3.2 to catch the errors that `at`, `std::stod` and a constructor's `throw` raise. It teaches `std::optional` (`std::nullopt`, testing, `*`, `value_or`, `value()` and `std::bad_optional_access`), why special values for "nothing" are dangerous, `try` and `catch` by `const &` for all three earlier errors, the standard error family and the order of `catch` blocks, a `SensorTimeout` error derived from `std::runtime_error`, and when to choose `std::optional` or an exception (with the real-time caution about throwing in a control loop). 5 runnable examples, all checked (161 across the course). The `what()` messages quoted were taken from a real run.

Its demo, `dropout`, drives the robot along a track; the sensor goes quiet at 2 s for a time set by a slider, and a box is put in the way at 2.5 s. With policy 0, an empty `std::optional` means hold still, and the robot stops short of the box once readings return; with policy 1, it keeps using the last reading and, given a long enough dropout, drives into the box. A time line along the top marks the dropout.

## 28 November 2026: lesson 5.5, time with std::chrono

Lesson 5.5 teaches durations with their units in the type (and the error for converting to a coarser unit without `duration_cast`), `duration<double>`, chrono literals, `steady_clock` against `system_clock`, measuring how long code takes (and why its result must be used), a loop at a fixed rate with `sleep_until` and a `next` time instead of the drifting `sleep_for`, handling overruns, measuring the real `dt`, timeouts with time points, and type aliases. 4 runnable examples with recorded output where the output is fixed; the two that measure real time are compiled and run by the checker but have no recorded output, since it changes every run (166 checks across the course).

Its demo, `rate`, runs a `sleep_for` loop and a `sleep_until` loop side by side, with a slider for the work each tick takes. The 2D view shows the first 100 ms of each loop's ticks and where each robot has got to; the 3D view drives two robots in two lanes, each moved 5 mm per tick as its code believes `dt` is 10 ms, and the `sleep_for` robot falls behind.

## 28 November 2026: lesson 5.6, files

Lesson 5.6 keeps lesson 4.3's promise to make `LogSession` a real file, and lesson 3.3's to write poses with `<<`. It teaches writing with `std::ofstream` (and checking it opened), reading back with `std::ifstream` and `std::getline`, `std::ios::app`, CSV and splitting it with `std::getline(fields, piece, ',')`, `rows.back()`, an `operator<<` for `Pose` writing to a file unchanged, `LogSession` as RAII over a file, buffering and flushing (why a log loses its last lines in a crash), `std::filesystem` (folders, `exists`, `file_size`, `fs::path`) with a namespace alias, and text against binary logs. 4 runnable examples that write and read real files, all checked (170 across the course).

Its demo, `replay`, reads back a logged run of lesson 1.9's route, a row every 0.5 s. The 2D view shows the CSV file itself, with the current row highlighted, beside the room with the path read so far; the 3D view drives the robot along the route again from the log.

Changed in the checker: each example now runs in an empty folder of its own, so examples that write files leave nothing in the repository. Checked first that the Compiler Explorer service, which runs the page's examples, allows a program to write and read a file in its folder: it does.

Caught on the way, before committing: the CSV example's recorded output was first typed as "3 rows", for a file with 4, followed by a muddled paragraph about it. The output was corrected to what the program prints and the paragraph removed. A task's answer said the replayed route was 1.380 m; adding the three steps gives 1.188 m, now in the solution.

## 28 November 2026: lesson 5.7, templates; Part 5 complete

Lesson 5.7 keeps lesson 5.1's promise to make the ring buffer work for any size and type. It teaches function templates and deduction (and the "deduced conflicting types" error), class templates with a type and a non-type parameter (`RingBuffer<T, N>`), `static_assert` for a template's requirements (quoted from GCC), a `MedianFilter<T, N>` built on the ring buffer that asks for no memory and cleans up both a sonar's `double`s and an encoder's `int`s, why templates live entirely in headers, reading template errors from the first `error:` line (a `MedianFilter<Vec2, 3>` gives 113 lines, checked), and when not to write a template. 3 runnable examples, all checked (173 across the course).

Its demo, `templated`, shows odometry: two estimates of how far the robot has driven, added up from the same encoder ticks, one raw and one through a `MedianFilter<int, 3>`, with a slider for how many 9999-tick glitches occur. In 3D the solid robots are where the robot really is and the see-through ones where each estimate says it is; each raw glitch leaps about 3 m ahead.

Caught on the way: the checker found the encoder line's last median recorded as 106 when the program prints 108 (the window then holds 9999, 106 and 108), and a rambling sentence in the section on template errors was rewritten with the real count of lines GCC prints. A `::: scene` line had been left in the lesson before any demo existed; rather than remove it, the odometry demo was written for it.

Part 5 (7 lessons) is complete. Next is Part 6, Programs that run for real.

## 28 November 2026: lesson 6.1, using a debugger

Part 6 starts. Lesson 6.1 keeps lesson 1.10's promise of a debugger. On a program whose robot turns 5156.62 degrees instead of 90, it teaches building with `-g -O0` (and CMake's Debug build), a gdb session with `break`, `run`, `next` and `print` that finds a rate in degrees added to an angle in radians, the common commands, a conditional breakpoint, a backtrace of a crash through a null pointer, a watchpoint, core dumps, and the sanitizers: `-fsanitize=address` catching a read past the end of a vector, and `-fsanitize=undefined` catching an `int` overflow. 5 builds checked (177 across the course), including a real gdb session run in batch mode with only its printed values compared, the AddressSanitizer build that must fail, and the UndefinedBehaviorSanitizer's message. It has no demo.

Every gdb session quoted was run for real. Two that were first written from memory were wrong and were replaced: the watchpoint session (set at the top of `main`, its first change is `heading` getting 0 from leftover memory, so it now starts from line 14) and the crash session (now from a real `crash.cpp`).

The website workflow now installs gdb before checking the examples.

## 28 November 2026: lesson 6.2, testing

Lesson 6.2 keeps lesson 6.1's promise to build tests with the sanitizers. It teaches a test as a program with a small `check` function and an exit code, choosing test cases (ordinary values, edges, and the strange), a real bug found by the test for `NaN` (every comparison with `NaN` is false, so `clamp_speed` passed it straight to the motors) and its fix with `std::isnan`, kept as a regression test, comparing `double`s with a tolerance and default arguments, why `assert` is not a safety check (`NDEBUG` removes it in release builds), tests in CMake with `enable_testing`, `add_test` and CTest, built with `-fsanitize=address,undefined`, test frameworks (GoogleTest, Catch2, doctest), and what makes code testable. 3 builds checked (180 across the course): the test that must fail on the first limiter, the same test passing after the fix, and CTest's summary from a real CMake build. It has no demo.

## 28 November 2026: lesson 6.3, fakes

Lesson 6.3 keeps lesson 5.5's promise of a fake clock, and builds on lesson 3.5's fake sensor and lesson 6.2's tests. It teaches putting the sensor, the motors and the clock behind interfaces, a `SafetyController` given them by dependency injection (with a rule that catches a frozen sensor, which keeps reporting an old reading, by the time the reading was taken), three fakes (a scriptable sensor, motors that record every command, a clock the test moves by hand), six tests including a 600 ms timeout checked instantly, stubs, fakes and mocks, what such tests do and do not prove, and simulation as a large fake. 1 runnable example, all checked (181 across the course).

Its demo, `fakes`, plays the scripted tests out: a clear path, a box ahead, a sensor that goes quiet, and one that freezes. The 2D view shows the fake clock's ticks, the fake sensor's script (fresh, old, or none) and the commands `FakeMotors` recorded, above the robot on its track; the 3D view drives the robot by those commands, with its light green for drive and red for stop.

## 28 November 2026: lesson 6.4, threads

Lesson 6.4 keeps lesson 4.4's promise to say that `shared_ptr` counts its owners safely across threads (and that the object it points at is not protected). It teaches `std::thread` and `join` with a lidar thread and a control thread running side by side, stopping a thread cleanly with a `std::atomic<bool>` flag, a data race on a shared counter (shown running, with no recorded output because its answer changes every run), ThreadSanitizer, the `std::atomic` fix, why atomics are not enough for a whole scan (lesson 6.5), and when a robot needs threads. 4 runnable examples, of which the three with fixed results are recorded (185 checks across the course). It has no demo.

Found on the way: ThreadSanitizer refuses to start on this computer's Linux kernel ("unexpected memory mapping"); running the program with address randomisation off, `setarch $(uname -m) -R`, works, and the lesson says so. Because GitHub's build machines may not allow that, the ThreadSanitizer report is quoted from a local run rather than checked on every build. The checker and the Run button now compile with `-pthread`, as the lesson says they do; checked on the Compiler Explorer service.

## 28 November 2026: lesson 6.5, sharing data safely

Lesson 6.5 keeps lesson 4.3's promise of `std::lock_guard` as RAII and lesson 6.4's of sharing a whole scan under a lock. It teaches `std::mutex` and `std::lock_guard`, a `Latest<T>` class template that a lidar thread writes and the control loop reads (2000 scans written, every read checked, no torn scan; with the locks removed, a local run read about 800 torn scans, so only the locked version is recorded), returning a copy, `mutable` mutexes, holding locks briefly, deadlock and `std::scoped_lock`, a `CommandQueue` with `std::condition_variable` and `std::unique_lock` (commands carried out in order by a waiting robot thread), and lock-free structures. 2 runnable examples, all checked (187 across the course). It has no demo.

## 28 November 2026: stopped for the day

The owner's usage limit ran out. Done today: Parts 1 to 5 complete, Part 6 lessons 6.1 to 6.5. Next: 6.6 Talking to hardware, 6.7 Project: a robot controller, then planning the robotics parts. At the owner's request the handoff notes are no longer in the repository; they are kept on the owner's computer only.

## 29 November 2026: lesson 6.6, talking to hardware

Work resumed on the owner's "continue". Lesson 6.6 keeps three promises: fixed-size types (4.1), raw bytes as binary logs use (5.6), and a `MotorDriver` over serial bytes, the real side of lesson 6.3's interface. It teaches `<cstdint>` types and why speeds go in whole millimetres per second, splitting a number into bytes with `&` and `>>` and joining it with `|` and `<<`, printing bytes in hexadecimal, little-endian order and two's complement, why a struct's bytes are never sent as they are, a frame (start byte, type, length, data, XOR checksum) with its bytes worked out by hand and by the program, a `FrameReader` state machine that skips noise and rejects a frame with one flipped bit (which would have asked for 16,884 mm/s), a `SerialMotorDriver` over a `Port` interface, and a `LinuxSerialPort` as RAII over the operating system's serial functions. 3 runnable examples, all checked (190 across the course). The driver and the Linux port, which cannot run in the page, were compiled separately with `-Wall -Wextra` to be sure they are correct.

Its demo, `wire`, sends a frame for 500 mm/s on both wheels. A slider makes the cable flip one bit and another switches the checksum check. With the check, the damaged frame is rejected and the robot stays still; without it, the left wheel is driven at its limit and the robot circles hard to the right, its path drawn in red. The 2D view shows the received bytes, the flipped one highlighted, and the verdict.

## 29 November 2026: lesson 6.7, project: a robot controller; Part 6 and the C++ course complete

Lesson 6.7 brings Parts 1 to 6 together in one multi-file CMake project: `robot.h` (the interfaces), `frame.h`/`frame.cpp` (lesson 6.6's frames, with the length limit and an unnamed namespace), `controller.h`/`controller.cpp` (lesson 6.3's `SafetyController`, lesson 6.6's `SerialMotorDriver` with lesson 6.2's `NaN` rule, lesson 4.3's `MotorGuard`), `sim.h` (a `SimWorld` that is the sensor, the clock and the port at once, and whose motor board decodes the real frames), `main.cpp` (100 ticks a second of simulated time, logged to CSV) and `tests.cpp` (frames alone, the controller with fakes, and the whole stack in the simulator), built as a library, a program and tests. The simulated robot stops 0.495 m from the wall after 501 ticks. It ends with the same controller wired to real hardware: a lidar thread through `Latest`, `LinuxSerialPort`, a `steady_clock` and a fixed-rate loop, compiled locally with a stand-in lidar library to be sure it is correct. 2 builds and runs checked (192 across the course).

Its demo, `project`, runs `main.cpp`'s simulation: the 2D view shows the six parts with arrows and each one's live value (the reading, the decision, the speed, the bytes on the wire, what the board decoded, the wheels); the 3D view drives the robot to the 0.5 m line.

Caught on the way: the checker found that the first build ran before `tests.cpp` appeared in the lesson, so CMake could not find it; the tests file now comes before the build. A task predicted 141 ticks for a wall at 1.2 m; the run gives 140, because after 140 additions of 0.005 the gap is a hair under 0.5, and the solution now explains that, from the real run.

Parts 1 to 6, 41 lessons, are complete. Next: plan the robotics parts in detail.

## 29 November 2026: the robotics parts planned

Parts 7 to 15, 53 lessons, planned in detail in `PLAN.md` and added to `course/course.json`, so the site lists them as coming: 7 the maths of moving things, 8 kinematics, 9 control, 10 sensors and filtering, 11 knowing where you are, 12 planning a path, 13 robot software for real (ROS 2, Gazebo, safety, cross-compiling, an autonomous rover project), 14 robot arms, 15 legs and learning. They follow the robotics phases of robotics-cpp-from-scratch in this course's teaching style. Lessons needing tools the checker does not have (ROS 2, Gazebo, a cross-compiler) will show commands and output as text and say so. The home page's separate "then robotics" list is now empty and hidden, since the parts themselves are listed. The course is 94 lessons in all, 41 written.

## 29 November 2026: lesson 7.1, points, vectors and frames

Part 7 starts, the first robotics part. Lesson 7.1 teaches points against vectors (which operations make sense), length, unit vectors and `normalised` (safe for a zero vector), the facing direction from a heading, the dot product as "ahead or behind" and as a projection, the 2D cross product as "left or right", the signed turn angle `std::atan2(cross, dot)` (and why not `acos`), and the cross-track error and progress along a path. 2 runnable examples, all checked (194 across the course).

Its demo, `vectors`, has sliders for the robot's heading and a goal's position. The 2D view draws the vector to the goal, the dot product as the distance along the facing direction, the cross product as the distance to the side, and the turn as an arc; the 3D view puts a traffic cone at the goal with the same lines on the floor.

## 29 November 2026: lesson 7.2, rotation in 2D as a matrix

Lesson 7.2 teaches polar and Cartesian forms (a lidar reading into a point), the 2D rotation matrix as lesson 3.3's `rotate` written as a grid, a `Mat2` with matrix times vector (rows dotted with the vector), rotating a scan with one matrix, matrix multiplication as "one rotation, then another" read right to left, reading the angle back out, the transpose as the inverse and the identity matrix, and orthonormal matrices, lengths kept, and the determinant. 2 runnable examples, all checked (196 across the course).

Its demo, `rotate`, ray-casts a real scan for the robot at any heading in lesson 2.1's room. The 2D view shows the scan in the robot's own frame beside the map with the points placed by position plus R times p; switching the rotation off places them by position plus p, in red, off the walls. The 3D view shows the same points on the room's walls and crates.

Caught by the checker: the rotation example's recorded output had the stray `-0` on the wrong line; the real output is recorded and the sentence about it corrected.

## 29 November 2026: lesson 7.3, transforms: rotate, then move

Lesson 7.3 keeps lesson 7.2's promise to add translation. It teaches a transform as a rotation and a translation applied in that order, the `a_from_b` naming habit that makes chains check themselves, a `Transform2` with application and composition, a lidar mounted 15 cm forward and facing backwards chained through `robot_from_lidar` and `world_from_robot` (step by step and in one composed transform, giving the same point), the inverse (move back, then rotate back), the 3 by 3 homogeneous matrix and why directions get a 0 where points get a 1, and a robot as a tree of frames, ROS 2's tf. 1 runnable example, all checked (197 across the course).

Its demo, `chain`, shows the map's, the robot's and the lidar's frames, each with x (red) and y (green) axes, with sliders for the robot's heading, the lidar's turn on its mount, and the distance of the point the lidar sees; the readout follows the point through `robot_from_lidar` and `world_from_robot`. In 3D the lidar is a puck on its bracket with a beam to the point.

Caught on the way: the title, written in quotes because it has a colon, showed the quotes on the page; the lesson header does not need them. In 3D the map's axes at the corner were hidden behind the room's near wall, and the robot's and lidar's axes under the robot's body; they were moved in from the corner and drawn above the body.

## 29 November 2026: lesson 7.4, rotations in 3D

Lesson 7.4 keeps lesson 7.1's promise of the full 3D cross product and lesson 7.2's to show that the order of 3D rotations matters. It teaches the robot convention (REP 103: x forward, y left, z up, right-handed), yaw, pitch and roll and their signs, the three basic rotation matrices (and why `Ry`'s signs look swapped), `Vec3` and `Mat3`, a camera tilted 30 degrees on a 0.4 m mast on a robot turned 90 degrees (looking at the floor 0.693 m ahead), the same two rotations in the other order giving no tilt at all, the rule for which matrix goes nearer the vector, roll-pitch-yaw and gimbal lock, the 3D cross product (x cross y is z, surface normals, torque), and 4 by 4 transforms. 1 runnable example, all checked (198 across the course).

Its demo, `camera`, has sliders for the robot's yaw and the camera's pitch and a switch between `Rz * Ry` and the wrong order. In 3D a camera body with a lens sits on a mast, turned by the actual rotation matrix, with its view line to the floor and a spot where it lands; the 2D view shows the same from above and from the side.

Caught on the way: a task's solution about rolling on a slope argued itself into a contradiction halfway; it was rewritten as a clean question with the sign worked out (`Rx(a) * z` is `(0, -sin a, cos a)`, so a positive roll tips the top to the right) and checked numerically. The 3D view was moved to the robot's side so the view line is not hidden by the body.

## 29 November 2026: lesson 7.5, quaternions

Lesson 7.5 keeps lesson 7.4's promise to deal with gimbal lock. It teaches axis-angle (Euler's rotation theorem), the unit quaternion `(cos θ/2, axis sin θ/2)` and why `q` and `-q` are the same rotation, rotating a vector with two cross products, the quaternion product composing rotations right to left (lesson 7.4's camera direction comes out the same as with matrices), the conjugate as the inverse, following a gyroscope by multiplying small turns on the right and normalising (135 degrees after 1.5 s at 90 degrees a second), `yaw_of` for showing only, gyro bias and drift (Part 10 will correct it), slerp, and when to use each form. 2 runnable examples, all checked (200 across the course).

Its demo, `quat`, turns the robot, lifted clear of the floor, by one quaternion: sliders for the axis's direction and elevation and the angle, the axis drawn through the robot with an arrowhead, a see-through copy where it started, and Play turning it smoothly. The 2D view shows the robot's x, y and z axes from above, the side and the front, with the axis dashed.

## 29 November 2026: lesson 7.6, a small maths library, then Eigen; Part 7 complete

Lesson 7.6 gathers Part 7's hand-written types and does the same jobs with Eigen: `Vector3d`, `Matrix3d` and `AngleAxisd` (lesson 7.4's camera in four lines), `Isometry3d` transforms (lesson 7.3's lidar chain, now 0.3 m up, and its inverse), `Quaterniond` with slerp and the `(w, x, y, z)` constructor order, sensor calibration by least squares with `colPivHouseholderQr().solve()`, Eigen's `auto` trap (expression templates), and Eigen in CMake with `find_package(Eigen3)`. 3 runnable examples, all checked (203 across the course). It has no demo.

New in the tools: Eigen. The checker compiles with `-I/usr/include/eigen3`, the website's workflow installs `libeigen3-dev`, and the Run button asks the Compiler Explorer service for its Eigen 3.4.0 library whenever an example includes `<Eigen/...>`; checked on the service first.

Caught by the checker: all three Eigen outputs were first typed as guesses; each was replaced by the output of the exact code in the lesson, and the prose quoting the leftover of `cos 90°` was updated. A task's answer said the calibration's largest error was about 5 mm; it is 4.4 mm, run and corrected.

Part 7 (6 lessons) is complete. Next is Part 8, How robots move: kinematics.

## 29 November 2026: lesson 8.1, odometry for a differential drive

Part 8 starts. Lesson 8.1 teaches metres per tick, the distance and turn of a differential-drive robot from its two wheels, updating the pose with the heading halfway through each step, an `Odometry` class fed running encoder totals, reading 16-bit counters that wrap round with lesson 6.6's two's complement, and how errors in wheel radius, track width and slip grow without limit. 2 runnable examples, all checked (205 across the course).

Its demo, `odometry`, drives the robot perfectly round a 2 m square twice while its odometry reads the same ticks with a track width and a wheel radius that are slightly wrong (sliders, in per cent). The true path and the odometry's path are drawn together, with a see-through robot where the odometry believes it is, and the readout gives the error in centimetres and degrees.

Caught by the checker: the spin-on-the-spot example's heading was first written as 100 degrees; 1400 ticks of difference over the 0.43 m track is almost exactly 1 radian, 57.2 degrees, and the text now says so.

## 29 November 2026: lesson 8.2, car-like robots: the bicycle model

Lesson 8.2 teaches what a car-like robot cannot do (non-holonomic constraints), the bicycle model's three equations at the back axle, the turning radius `L / tan δ` and the instantaneous centre of rotation, a simulation that drives a full circle and comes back within half a millimetre, the tightest turn and why a three-point turn is sometimes needed, and Ackermann steering. 1 runnable example, all checked (206 across the course).

New in the demos: `makeCar`, a small car-like robot whose origin is its back axle, with front wheels on pivots, and `ackermann()`, which splits the bicycle model's angle into the two front wheels' angles. Its demo, `bicycle`, sets the steering and drives the circle: in 3D the car with its front wheels turned, the circle and a post at its centre; in 2D the path, the circle, the centre of rotation and the lines from it to both axles.

Caught by the checker: the recorded output differed in the last digits from the real run, and the Ackermann angles in the text and a task (23.7 and 16.9, then 50 and 27) were hand-worked wrongly; computed, they are 23.3 and 17.5, and 45.0 and 28.3.

## 29 November 2026: lesson 8.3, a two-link arm: forward kinematics

Lesson 8.3 teaches links, revolute joints and joint variables, the elbow's angle measured relative to link 1, forward kinematics for a flat two-link arm (links of 0.30 and 0.25 m, checked at five poses against pictures), the same calculation as a chain of lesson 7.3's transforms (one per joint and link, the form that grows to any arm), the workspace as a ring between `|L1 - L2|` and `L1 + L2`, and how joint limits cut it down. 1 runnable example, all checked (207 across the course).

New in the demos: `makeTable` (a table with legs and a wooden top) and `makeArm` (a SCARA-style arm: base column, shoulder and elbow motors, two links, a gripper rod with two fingers, each joint a `T.Group` turned by its angle), and `armFK`. Its demo, `arm`, has sliders for both joints; the 3D arm sits on its table with the reachable ring painted on it and a mark under the gripper, and the 2D view draws the arm from above with both angles marked.

## 29 November 2026: lesson 8.4, a two-link arm: inverse kinematics

Lesson 8.4 keeps lesson 8.3's promise to find both elbow solutions. It teaches the elbow angle by the law of cosines, the shoulder angle with two `atan2`s, both solutions returned as `std::optional<std::array<Angles, 2>>` (nothing when out of reach), the round trip through forward kinematics as the test, choosing a solution by joint limits, obstacles or nearness to the current pose, and singularities at the edge. 1 runnable example, all checked (208 across the course).

Its demo, `ik`, puts a cup on the table with sliders and a switch for the elbow's side; the arm reaches for it (Play swings it from straight out), with the other solution faint in 2D, and a cup out of reach turns red while the arm points at it, fully stretched. New shared pieces: `armIK` and `makeCup`.

Caught by the checker, a real bug worth teaching: the fully stretched target (0.55, 0) came back "out of reach", because the cosine computes as 1.0000000000000004. The code now allows a tiny tolerance and clamps before `acos`, and the lesson explains it. The cup's angles in the text (first written as 7.1, 82.8 and 63.4 degrees) were replaced by the real ones, 1.0, 77.5 and 70.1, and a task's answers for a target behind the shoulder were recomputed (103.0 and 189.6 degrees).

## 29 November 2026: lesson 8.5, velocities and the Jacobian

Lesson 8.5 keeps lesson 8.4's promise to show singularities in the Jacobian. It teaches the Jacobian as the matrix turning joint speeds into gripper speed (its columns, one per joint), working it out by differentiating forward kinematics and checking it by finite differences (the two agree to six figures), inverting it to move the gripper in a straight line by resolved-rate control (20 cm left, less than half a millimetre off the line, checked by running it), `det J = L1 L2 sin θ2` and the singularities where it is zero, why joint speeds explode near them, and how robots cope (avoiding them, limiting speeds, damped least squares). 1 runnable example, all checked (209 across the course).

Its demo, `jacobian`, draws at the gripper the ellipse of every speed reachable with joint speeds of one radian a second, and the Jacobian's two columns as arrows (red for the shoulder, blue for the elbow). As the elbow straightens, the ellipse flattens into a line and the readout warns of the singularity.

Caught on the way: my first trial of the straight-line motion drove the hand towards a point beyond the arm's reach and went wild; the lesson uses a line inside the workspace. A task's joint speeds near the singularity were first written as 0.17 and -0.38 rad/s; computed, they are 0.95 and -2.1, which makes the point more strongly.

## 29 November 2026: lesson 8.6, simulating motion over time; Part 8 complete

Lesson 8.6 keeps lesson 8.2's promise to look at Euler integration. It teaches kinematics against dynamics, Newton's second law and a robot's state, explicit Euler on a 12 kg robot speeding up against rolling resistance and drag towards 2.71 m/s, explicit Euler gaining energy on a frictionless spring (a 0.1 m swing grows to 12.9 m in 10 s) against semi-implicit Euler holding it at 0.1 m, why, choosing the time step (halve it and compare), Runge-Kutta and physics engines, and torque and moment of inertia for joints. 2 runnable examples, all checked (211 across the course).

Its demo, `integrate`, hangs a weight on a coil spring from a frame (the coil is a tube along a helix, stretched each frame), with sliders for the method and the time step; the 2D view plots the simulated motion against the true swing.

Caught by the checker: the robot run's recorded numbers were first typed with small errors and were replaced by the real output. A task claimed a heavier robot keeps the same top speed; that holds in the program, where rolling resistance is a fixed number, but real rolling resistance grows with weight (to 4.71 N at 24 kg, lowering the top speed to 2.41 m/s, computed), and the answer now says both.

Part 8 (6 lessons) is complete. Next is Part 9, Control.

## 29 November 2026: lesson 9.1, open loop and closed loop

Part 9 starts. Lesson 9.1 teaches open-loop control (lesson 8.6's robot given the command that makes 0.5 m/s for 2 s stops at 0.96, 0.81 or 0.65 m depending on its load), closed-loop control and the parts of a feedback loop (setpoint, measurement, error, controller, plant), the simplest closed-loop rule, full power until the target and then off (always reaches the metre, but overshoots by 36 to 62 cm with the load), bang-bang control and why it chatters, and what proportional control must do. 2 runnable examples, all checked (213 across the course).

Its demo, `loop`, drives the robot at a 1 m line with a crate on board that grows with the load slider, by open loop or by the full-power-then-off rule; the 2D view plots distance against time with the target dashed, and the readout says how far short or past it ends.

Caught on the way: the first model had too little braking and coasted more than a metre past the target; the motor's speed-dependent braking was doubled (as a real motor brakes through its back-EMF), and the open-loop command recomputed for 0.5 m/s. The recorded outputs, first taken from a slightly different test program, were replaced by the lesson's own, and two task answers were corrected from runs.

## 28 November 2026: lesson 9.2, proportional control

Lesson 9.2 teaches command = Kp times error, clamped to what the motors can do; three gains on lesson 9.1's robot (Kp 0.5 stops 8 or 15 cm short, Kp 2 overshoots 8 or 20 cm, Kp 5 overshoots 13 or 22 cm); steady-state error and its bound `2.35 / 60 / Kp`; the gain trade-off; saturation; and turning to face a heading with a normalised error. 1 runnable example, all checked (214 across the course).

Its demo, `pcontrol`, has sliders for the gain and the load; the 2D view plots distance against time with the target dashed and the command along the bottom, and the readout gives the error, command (marked when clamped), overshoot and where it ends. The 3D view reuses lesson 9.1's track, rover and crate.

Caught by the checker and a gain sweep: the recorded output differed in the last digits and was replaced. Two task answers were wrong: Kp 1, not 2, is the gain that ends within a centimetre with the least overshoot (0.991 m, none); and the hand estimate of 3.9 cm short at Kp 1 is only the worst case, since the run stops 0.85 cm short because the robot coasts in. Both now say so.

## 28 November 2026: lesson 9.3, PI and PID

Lesson 9.3 keeps lesson 9.2's promise of the I and D terms, and lesson 8.6's promise to relate damping to a controller's response. It teaches the three terms (the error now, added up, and its rate of change), a `Pid` struct that keeps its own state and skips D on the first tick (derivative kick), and two jobs on lesson 9.2's robot, now with a slope term. Driving 1 m on the flat, PD (3, 0, 0.5) cuts P's 11.5 cm overshoot to under half a centimetre. Holding 1 m on a 10% slope, P and PD both sag about 6.5 cm, and PID (3, 2, 0.5) holds 0.99998 m, settling at a command of 0.235, found by the integral. It also covers D as a damper (P a spring of 60 Kp N/m, critical damping 2√(km) ≈ 93 N s/m, so Kd ≈ 0.9 is critical) and the costs: D amplifies noise, and I winds up (previewing lesson 9.4). 1 runnable example, all checked (215 across the course).

Its demo, `pid`, has sliders for the job and the three gains. The 2D view plots distance and the command against time. In 3D the track and rover tilt to a real 10% climb for the slope job.

Found while designing it: plain PID on the 1 m move overshoots 19 cm, worse than P, because the integral winds up while the command is clamped. So the lesson teaches I on the slope-holding job, and turns the big-move case into a task that previews 9.4. A damping task first assumed Kd 0.9 would be best; run, it gives no overshoot, but friction makes the robot creep (within 1 cm only at 9.8 s), and the answer says so. Three cross-references were wrong (structs are 3.1, the moving average 5.1, and random numbers are not taught), and were fixed. The Kp slider in 9.2's demo and the gain sliders here showed whole numbers only (0.5 showed as "1"); they now use `digits: 1`.

## 28 November 2026: lesson 9.4, tuning, limits and windup

Lesson 9.4 keeps lesson 9.3's promise to fix integral windup. It teaches why windup happens only while the command is saturated, conditional integration (the integral pauses while the command is at its limit and the error asks for more) with the limits and a `reset()` inside the `Pid` struct, capping the integral and why the cap must be sized from the worst steady push, back-calculation in outline, rate (slew) limits, and a five-step tuning method (P, then D, then I, then the worst case, then hardware carefully) with Ziegler-Nichols in outline. Driving 1 m up a 10% slope with PID (3, 2, 0.5): plain overshoots 34.8 cm (66.6 cm with 20 kg, still swinging at 10 s); anti-windup 2.8 cm and 0.1 cm. 1 runnable example, all checked (216 across the course).

Its demo, `windup`, drives the robot up the tilted track with anti-windup on or off and a load slider. The graph shows distance and the I term's share of the command, which climbs off the top during the drive without anti-windup, and with it settles at 0.62, the push the loaded robot needs on the slope.

Found while designing it: conditional integration beats a fixed integral cap; a cap of 0.3 lets the loaded robot sag to 0.951 m because it needs a steady push of about 0.63, which became task 2. Anti-windup on the flat still overshoots 8.2 cm with Ki 2, so the flat task says the best answer there is no I at all. My first explanation of why the loaded robot overshoots more with plain PID was checked by measuring time at full power (1.1 s empty, 3.4 s loaded) and rewritten to say just that. A reference to a watchdog in lesson 6.7 was wrong (6.7 has a motor guard; watchdogs are lesson 13.4) and was fixed.

## 28 November 2026: lesson 9.5, following a path: pure pursuit

Lesson 9.5 keeps lesson 7.1's promise to steer the cross-track error to zero, and lesson 9.2's to build a path follower. It teaches pure pursuit's four steps (nearest point, goal point one lookahead ahead, arc, steer), the arc's curvature `2y / d²` derived from a circle tangent to the heading, the steering angle `atan(L × curvature)` from lesson 8.2, a C++ follower on a path of points 1 cm apart with a forward-only nearest-point search, and three lookaheads on lesson 8.2's car-like robot (start 40 cm off, then a 90 degree left turn): 0.15 m swings 14 cm and runs 36 cm wide at the corner, 0.5 m swings 1.9 cm and is 13 cm off at the corner, 1.2 m is still 14 cm off halfway and cuts the corner by 33 cm. It shows the lookahead as a P gain (`2 / Ld²` on cross-track error), the rule to lengthen it with speed, and names Stanley and model predictive control, with lesson 12.5's smooth paths. 1 runnable example, all checked (217 across the course).

Its demo, `pursuit`, shows the car from above with the path, its trail, the lookahead circle, the goal point and the arc being steered along, and in 3D lesson 8.2's car with Ackermann front wheels following floor tape, with the lookahead ring and a post at the goal.

Found while designing it: my first corner measure counted the approach to the corner as cutting it, and was replaced by the distance to the nearest path point. The kinematic model draws the same path at any speed, so the speed task adds a steering servo limited to 180 degrees a second, which makes a 0.3 m lookahead swing 3, 17 and 52 cm at 0.5, 1 and 2 m/s (checked in C++ as well as Python). The car's tightest turn was first described as 0.5 m across; it is 0.5 m in radius. The facing-backwards task was simulated to check whether rounding would tip it round: exactly backwards, it drives 14.5 m away in 30 s; half a degree off, it is still more than 12 m away.

## 28 November 2026: lesson 9.6, cascaded control; Part 9 complete

Lesson 9.6 teaches a cascade: an outer P loop on position whose output is a speed setpoint, clamped to a 0.6 m/s limit, around an inner PI loop on speed (lesson 9.4's `Pid` with anti-windup). On a 3 m drive with a 1 m, 10% ramp halfway: one PID loop reaches 1.43 m/s (1.21 loaded) and overshoots 8.2 cm (16 cm loaded); the cascade's top speed is 0.65 m/s (0.69 loaded, as the inner loop overshoots its own setpoint), it slows to 0.57 (0.49) on the ramp, and overshoots 0.1 cm (0.2). A slow inner loop (gains ten times smaller) overshoots 46 cm and is still swinging, 4.6 cm short, at 15 s. It covers the five-to-ten-times rule, tuning from the inside out, inner loops on motor boards and outer loops on the main computer, cascades in motor drives (current loops), arm joints and drones, and limits placed between loops. It ends with a one-paragraph summary of Part 9. 1 runnable example, all checked (218 across the course).

Its demo, `cascade`, has switches for one loop or the cascade, the load, and a fast or slow inner loop. The 2D view plots distance (with the ramp shaded) and speed (with the limit dashed and the wanted speed thin). The 3D view has a real ramp and a raised deck that the rover climbs, pitching on the slope.

Caught on the way: one recorded output line was typed by hand and wrong (the slow inner loop ends at 2.954 m, not 2.999), and was replaced by the real output. The task answers (speed limits 0.3, 0.6, 1.0 m/s arrive in 11.1, 6.7, 5.2 s with 0.2 cm overshoot; outer gains 1, 2, 4, 8 overshoot 0, 0.2, 1.9, 4.4 cm; the outer loop at 100, 20, 5, 2 Hz overshoots 0.2, 0.2, 0.5, 8.3 cm) were all computed from a C++ variant of the lesson's program. In 3D the ramp was first placed in the robot's own coordinates, 31 cm early on the track's scale, which measures the nose; then an extruded wedge would not render at all (no error), and was replaced by a tilted slab.

Part 9 (6 lessons) is complete. Next is Part 10, Sensors and filtering.

## 18 December 2026: lesson 10.1, noise, mean and variance

Part 10 starts. Lesson 10.1 teaches noise and bias (`reading = truth + bias + noise`) and calibration; random numbers with `<random>` for the first time in the course (`std::mt19937` with a seed, `std::normal_distribution`, `std::uniform_real_distribution`), with the warning that the standard fixes the generator's numbers but not the distributions', so other compilers print different values with the same statistics; mean, variance (dividing by n - 1) and standard deviation; the normal distribution's 68, 95 and 99.7%; the σ / √n rule for averaging and its conditions (independent errors, a truth that holds still, and no effect on bias); and inverse-variance weighting. The first program recovers a simulated sonar's 5 cm noise and 3 cm bias from 1000 readings (67.4% within 1σ, 95.5% within 2σ). The second checks σ / √n for n = 1, 4, 16, 64, and shows that a plain average of a sonar (σ 5 cm) and a lidar (σ 2 cm) scatters by 2.7 cm, worse than the lidar alone, while weighting by 1 / σ² gives 1.84 cm, better than either: the idea lesson 10.4's Kalman filter is built on. 2 runnable examples, all checked (220 across the course).

Its demo, `noise`, has sliders for the noise, the bias and how many readings are averaged into each dot. The 2D view piles readings into a histogram with the true wall, the mean, one standard deviation shaded and the bell curve they should fill. The 3D view shows the rover's sonar beam and each reading as a dot where the sensor believes the wall is, a cloud around the real wall centred behind it by the bias. The demo makes its own seeded normal numbers (Box-Muller), so it shows the same statistics as the C++, not the same values.

Checked by running: all three task answers (25 readings give 0.98 cm; a calibration on 100 readings finds a correction of 3.0 cm and the corrected 1.5 m readings average 1.500 m; three sensors combined give 1.66 cm against 1.68 by the formula). The 3D view was first placed off the track's scale and seen side-on with the rover behind the camera; it now stands behind the rover on the track's 0 to 3 m marks.

## 18 December 2026: lesson 10.2, encoders, gyros and accelerometers

Lesson 10.2 keeps lesson 7.5's promise about gyro bias and sets up lesson 10.3. It teaches the three common robot sensors and how each goes wrong: encoder quantisation (lesson 8.1's encoder at 0.05 m/s gives speeds of 0.031 or 0.061 m/s from each 10 ms of ticks, 40% out, against 3% at 0.5 m/s; counting over 100 ms gives 0.049), the two fixes (a longer window, which lags, or timing the ticks), and wheel slip; a gyro's bias integrating into drift (bias × time); tilt from an accelerometer, `atan2(ax, az)`, which does not drift but is shaken by vibration and fooled by acceleration; and why double-integrating an accelerometer for position fails (½ × bias × t², 36 m in a minute for 0.02 m/s²). The main program parks the robot on a 5 degree ramp for a minute: the gyro (bias 0.3 deg/s) is smooth but reaches 23 degrees; single accelerometer readings jump between -1.5 and 6 degrees, but their average stays at 4.98 to 5.04. 2 runnable examples, all checked (222 across the course).

Its demo, `imu`, has sliders for the gyro's bias and the motor shake. The 2D view plots a minute of the gyro's integrated tilt, each accelerometer reading and their running average against the true 5 degrees. The 3D view shows the rover on a tilted ramp with two outlines over it, held at the angles the gyro and the accelerometer believe.

Checked by running: the bias-calibration task first said the leftover drift is "at most" 0.4 degrees a minute; four seeds gave 0.2 to 0.9 degrees, consistent with the formula as a typical value, and the answer now says so. The other task numbers (6.14 ms between ticks at 0.05 m/s, 61 µs at 5 m/s; atan2(1, 9.81) = 5.8 and atan2(-2, 9.81) = -11.5 degrees) were computed.

## 18 December 2026: lesson 10.3, low-pass and complementary filters

Lesson 10.3 keeps lesson 10.2's promise to combine the gyro and the accelerometer. It teaches the first-order low-pass filter (`estimate += dt / (τ + dt) × (reading - estimate)`) and its time constant, the trade every low-pass filter makes between smoothness and lag, the complementary filter (`angle = alpha × (angle + rate × dt) + (1 - alpha) × accel_angle`) and its time constant `alpha × dt / (1 - alpha)`, and what it still gets wrong (an offset of about bias × τ, belief in the accelerometer while accelerating, a fixed `alpha`), pointing to lesson 10.4. Both filters are small structs. The program tilts a table from 0 to 5 degrees at 5 s: the accelerometer alone wobbles 2.8 degrees; the gyro alone is 4.6 degrees out; a 1 s low-pass wobbles 0.12 but takes 2.7 s to reach 4.5 degrees; a 0.2 s low-pass takes 0.96 s and wobbles 0.40; the complementary filter (0.98) reaches it in 0.47 s (the table took 0.45) and wobbles 0.22, with a 0.19 degree offset. 1 runnable example, all checked (223 across the course).

Its demo, `comp`, has sliders for `alpha` and the low-pass time constant, and plots the true tilt, each accelerometer reading, the gyro alone and both filters over 20 s. The 3D view shows the rover on a hinged table that tilts, with outlines at the angles the two filters believe.

Checked by running: the task numbers (alpha 0.9, 0.98, 0.995: offsets 0.06, 0.19, 0.67 degrees against bias × τ of 0.03, 0.15, 0.60; wobbles 0.65, 0.22, 0.07; with the bias subtracted the offset falls to 0.04; 1 m/s² of acceleration for 2 s gives worst errors of 7.3, 5.9 and 4.3 degrees). My first measuring window for those trials was 2 s long and too noisy to show the offsets; the full 10 s window was used instead. A reference to lag in lesson 9.3 was wrong (9.3 did not discuss lag) and now points to lesson 9.6's slow inner loop.

## 18 December 2026: lesson 10.4, the Kalman filter in one dimension

Lesson 10.4 keeps lesson 10.3's promise of a filter that works out its own `alpha`. It teaches the one-dimensional Kalman filter as two steps on a struct holding an estimate and its variance: predict (`x += v × dt`, `P += q × dt`, the guess moves and grows less certain) and update (`K = P / (P + R)`, `x += K × (z - x)`, `P = (1 - K) × P`). It shows that K is lesson 10.1's inverse-variance weight, that it settles to a constant so the filter becomes a complementary filter whose alpha was worked out rather than guessed, how to choose q (too small trusts a wrong model, too large throws away the prediction), and what happens when R is set too small (overconfidence). The program drives a robot at 0.5 m/s towards a wall 8 m away for 12 s: odometry with a 3% tyre error and noise predicts, a sonar (σ 15 cm, 10 Hz) corrects. Typical errors: odometry 12.0 cm, sonar 14.1 cm, Kalman (q 0.003) 4.8 cm with a claimed sd of 5.0 cm; q 0.0001 gives 6.9 cm, q 0.1 gives 8.7 cm, q 10 gives 13.8 cm, close to the sonar alone. 1 runnable example, all checked (224 across the course).

Its demo, `kalman1d`, has sliders for q (as a power of ten), the sonar noise and a sonar dropout from 4 to 8 s. The 2D view plots the errors of odometry alone, each sonar reading and the Kalman estimate with its claimed ±2 sd band shaded; in the dropout the band widens as the filter runs on odometry alone, then snaps back. The 3D view shows the rover driving at the wall, outline boxes where the odometry and the filter believe it is, the ±2 sd band on the floor and a red marker at each sonar reading.

Checked by running: the task answers (sonar σ 30 cm gives K 0.056 and a typical error of 7.8 cm; telling the filter R = 0.05² when the noise is really 15 cm gives K 0.29, a typical error of 6.8 cm and a claimed sd of only 2.7 cm; a dropout from 4 to 8 s leaves an sd of 12.0 cm and an error of 12.2 cm at 8 s, 9.2 cm by 8.5 s; the hand example gives K 0.1, 4.03 m and sd 9.5 cm). Forward references were corrected: lesson 11.3 is particle filters, not the extended Kalman filter, and costmaps are lesson 12.4.

## 18 December 2026: lesson 10.5, a Kalman filter with matrices

Lesson 10.5 takes lesson 10.4's filter to a state of two numbers, in Eigen (lesson 7.6). It teaches why differencing noisy positions gives a useless speed (σ√2 / dt, 71 cm/s for a 5 cm lidar at 10 Hz), the state vector and the covariance matrix, how the covariance lets a position reading correct a speed nobody measures, the model as `F`, `G`, `Q = G Gᵀ σa²`, `H` and `R`, and the matrix predict and update set side by side with lesson 10.4's one-number versions. A `Kalman2D` struct of fixed-size Eigen types tracks a lead robot (still, up to 1 m/s, braking to 0.3 m/s at 10 s, up to 0.8 m/s at 15 s) from 10 Hz lidar positions. Typical speed errors: differenced 70 cm/s, differenced and low-passed (time constant 0.4 s, about the best) 14.6 cm/s, Kalman 11.9 cm/s with a claimed sd of 10 cm/s; position 3.5 cm against the lidar's 5.0. The settled gains are 0.36 and 0.8 (an alpha-beta filter). A σa sweep shows overconfidence at 0.05 (26 cm/s, claims 1.9) and underconfidence at 5 (29 cm/s, claims 50). It also introduces the control input. 1 runnable example, all checked (225 across the course).

Its demo, `kalman2d`, has sliders for σa (as a power of ten), the lidar noise and a pillar hiding the lead from 9 to 12 s. The 2D view plots the true speed, each differenced speed, the low-passed one and the Kalman speed with its ±2 sd band over 20 s. The 3D view shows the lead robot, a follower keeping 1.8 m behind the filter's estimate, an outline where the filter puts the lead, the lidar reading and ±2 sd band at the lead's tail, and two arrows over it: the Kalman speed and the jumping differenced speed. The demo uses its own seed, so its numbers differ a little from the C++ (76 against 70 cm/s for differencing).

Checked by running: the task answers (a 15 cm lidar gives gains 0.23 and 0.29, a speed error of 18 cm/s, 17.8 with σa 1, position 8.7 cm; hidden from 9 to 12 s across the braking, the filter is 94 cm out with a claimed sd of 57 cm at 12 s, and 1.2 cm and 2.6 cm/s out half a second after it reappears; with the commanded acceleration as a control input and σa 0.1 the speed error is 1.7 cm/s and the position error 2.8 cm; `F P Fᵀ` by hand is [[0.0104, 0.004], [0.004, 0.04]]). The pillar was first placed at 12 to 14 s, while the lead cruised; the error stayed at 8 cm, which taught little, so it was moved to cover the braking. Two wrong references were fixed: Part 9 never taught feedforward, and "D amplifies noise" is lesson 9.3, not 9.4.

## 18 December 2026: lesson 10.6, fusing odometry and an IMU (Part 10 complete)

Lesson 10.6 keeps two promises from lesson 10.4: handling a bias by putting it in the state, and rejecting wild readings by checking the innovation. It teaches the two kinds of heading error (wheels: wrong during turns, by a 2% track-width error, and during slips; gyro: a bias that falls from 0.5 to 0.2 deg/s as it warms up, so lesson 10.2's start-up calibration goes stale), a filter with state [heading, gyro bias] that predicts with the gyro as its control input (`F = [[1, -dt], [0, 1]]`) and measures the bias as `z = gyro - wheels` (`H = [0, 1]`, `R = 0.3² + 1.0²`), and the innovation gate (`y² / S > 9`). The robot drives lesson 8.1's 2 m square five times in 122 s. Final heading errors: wheels 87.6 deg, calibrated gyro -25.3 deg, fused (wheels only while straight, gate on) 0.41 deg, never more than 0.88, with a claimed sd of 1.50 (40 seeds give an RMS of 1.24: honest, slightly cautious); the bias estimate follows the real bias to within about 0.1 deg/s. The careless versions are the lesson's centre: using the wheels on every tick with no gate gives 87.6 deg, the wheels' error exactly, because every error fed in as a measurement goes into the bias estimate and back out into the heading; straight only without the gate gives 73.0 deg, from the slips. It ends on what fused rates cannot do (the heading sd keeps growing), pointing to lessons 11.1 and 11.2. 1 runnable example, all checked (226 across the course).

Its demo, `fusion`, has switches for using the wheels while turning and for the gate, and a slider for the slip size. The 2D view draws lesson 8.1's room with the true square and the paths each heading gives (wheels, calibrated gyro, fused, each moved the true distance so only the heading differs), and beside it the real bias, the start-up calibration and the filter's estimate over the run. The 3D view shows the rover driving the square with the three paths as ribbons on the floor and a ghost rover where the fused estimate puts it. The ribbons are single meshes revealed with `setDrawRange` (a first version used 160 floor bars per path, which cut the square's corners).

Checked by running: the task answers (the gate threshold `3 × √1.0925 = 3.1` deg/s, which rejects a 25 deg/s slip but not the 0.9 deg/s track-width error in a 45 deg/s turn; wheels while turning with the gate on gives 37.4 deg, 252 rejections; 40 seeds give 1.24 deg; gentle 3 deg/s slips give 4.2 deg with the gate, 111 rejections, and 9.6 without), the largest fused error over the run (0.88 deg) and the count of gate rejections from noise (14, against about 20 expected). Part 10 is complete: 10.1 to 10.6, demos noise, imu, comp, kalman1d, kalman2d, fusion.

## 18 December 2026: lesson 11.1, dead reckoning and drift (Part 11 begins)

Lesson 11.1 opens Part 11 by measuring why odometry alone cannot be trusted for long. It teaches dead reckoning, random against systematic error, and the Monte Carlo simulation: 500 copies of lesson 8.1's robot (its `Pose` and odometry step) drive 40 m down a warehouse aisle 3.2 m wide, each wheel with a random error of sd 3 mm per metre. Along the aisle the spread stays under 5 cm; across it, 6 cm at 5 m, 18 at 10, 50 at 20 and 1.45 m at 40, growing 2.8 times per doubling, and 186 of the 500 robots touch a rack at 40 m. The heading sd grows like √d (1.3 to 3.6 deg), and the rule `sideways sd ≈ heading sd × distance / √3` matches every row (6.38 against 6.32 cm, 144 against 145). A systematic 0.1% wheel-size difference (0.05 mm of radius) curves the robot 1.86 m in 40 m, growing with the square of the distance, but it can be calibrated; random drift cannot, and only an outside reference stops it (pointing to 11.2 and 11.3). 1 runnable example, all checked (227 across the course).

Its demo, `drift`, has sliders for the random wheel error and a wheel-size difference. The 2D view draws the aisle from above with 200 robots' paths fanning out from the start, the ±2 sd lines of the sideways spread, and each robot as a dot, red when touching a rack (sideways distances are drawn stretched, and the legend says by how much). The 3D view is a warehouse aisle with racks of boxes, the rover driving down the centre line where the odometry puts it, the 200 real positions as small instanced boxes and their paths as faint lines on the floor. A first 2D version drew only the current dots, which at 40 m form a sideways line and hide the fan; the trails were added to both views.

Checked by running: the task answers (calibration: 2 × 0.43 × 0.116 / 10² = 0.1%; (17.7 / 2)² ≈ 78 runs to measure it to 2 cm; one shared error for both wheels gives zero heading and sideways error and an along error of 0.65, 0.92, 1.27, 1.83 cm, growing as √d; halving the wheel noise gives 1.79 deg, 73 cm and 33 robots touching, and 64 m brings the sideways sd back to about 1.45 m).

## 18 December 2026: lesson 11.2, landmarks

Lesson 11.2 adds the outside reference that lesson 11.1 asked for. Reflectors on the aisle's racks, every 2.5 m on both sides, are a map of landmarks; the lidar measures range and bearing to each, and with lesson 10.6's gyro heading each sighting gives a position fix, `landmark - r (cos φ, sin φ)`. It teaches the fix's covariance (2 cm along the beam, range × angle sd across it) turned onto the map with lesson 7.2's rotation, `rot D rotᵀ`; a linear position Kalman filter (`H = I`, prediction noise turned to the heading; the heading comes from the gyro, so no extended filter is needed); and data association by the Mahalanobis distance with a 3 sd gate, lesson 10.6's gate in two dimensions. Over 40 m, dead reckoning (wheels and gyro) reaches 38 cm while the filter stays about half a centimetre out, its claimed sd flat at 0.56 to 0.61 cm (typical 0.62 against 0.58 claimed: honest). Started 1.0 m from where it believes, it recovers; 1.4 m, every one of 3,399 sightings is matched to the neighbouring reflector and it settles 2.5 m wrong claiming 0.6 cm, which sets up lesson 11.3's particle filter. 1 runnable example, all checked (228 across the course).

Its demo, `landmarks`, has sliders for the starting error and the reflector spacing. The 2D view follows the robot down the aisle with the reflectors, the beams to those seen (green when matched right, red when wrong), each fix's ±2 sd ellipse (drawn 4 times larger) forming a star over the robot, the dead-reckoning position and the filter's estimate with its ellipse (20 times larger). The 3D view is lesson 11.1's aisle (now a shared `makeAisle`) with shining reflectors on the uprights, beams from the lidar, and a ghost rover where the filter puts the robot, 2.5 m ahead when it has locked on wrongly.

Checked by running: the task answers (a reflector 5 m to the side: 2 cm across the aisle, 9.8 cm along it; leaving the heading's error out of `R`: typical 2.0 cm claiming 0.54, 6.4 cm at 40 m claiming 0.7; reflectors every 10 m: typical 0.9 cm, a 1.4 m start recovers, a 4 m start has every sighting rejected by the gate and stays lost; 1.2 m recovers and 1.3 m locks on, either side of half the spacing). My first version modelled the heading's error as 0.3 degrees and updated every 5 cm, and was overconfident by about ten times (it treated the shared heading error as independent per reading); 1 degree and a sweep every 10 cm made it honest. The fix ellipses were first drawn at true size and hidden under the robot; they are now drawn over it, enlarged and labelled so.

## 18 December 2026: lesson 11.3, particle filters

Lesson 11.3 keeps lesson 11.2's promise of a filter that holds several guesses at once. In the room of lessons 1.5 to 2.1 (6 by 5 m) with a cabinet against the top wall to break its half-turn symmetry, a robot with a front-half lidar (9 beams) and no idea where it is localises from 5,000 particles spread over the room. It teaches the three steps (move with noise, weigh, resample), ray casting against wall segments with the 2D cross product, log weights with the largest subtracted (a 3 m error at σ 0.05 is exp(-1800), which underflows), low-variance resampling, why the sensor model (σ 0.5 m) must be much wider than the lidar's 5 cm, and the circular mean of headings. The run: after one scan, 2,354 guesses near the truth and 842 near its mirror image, with the average meaningless between them (72 cm out at step 3); turning round shows the cabinet and the mirror clump dies (357 at step 9, none at 15); driving 3 m brings it to 6.0 cm out with a 6.8 cm spread and the heading 1.2 degrees out. It names Monte Carlo localisation and ROS 2's amcl. 1 runnable example, all checked (229 across the course).

Its demo, `particles`, has sliders for the number of particles, the sensor model's σ and the random seed. The 2D view is the room from above with the cabinet, the robot and its 9 beams, every particle as a dot with heading ticks, and the average marked once there is one clump. The 3D view is lesson 1.5's room with the cabinet, the rover with its beams, and the particles as small instanced cones pointing their headings.

Checked by running: 20 seeds for each setting (5,000 particles: σ 0.05 right 11, mirror 9; σ 0.2, 15 and 5; σ 0.5, 20 of 20; 500 particles at σ 0.5: 12 right, 7 mirror, 1 lost); with 500 particles and seed 31, a 3 cm spread while 25 cm out at step 9, back to 7 cm by the end; the kidnapped robot (moved at step 30 to (4.5, 1.0) facing up) ends 90 cm out, heading 104 degrees wrong, spread 5 cm; with 2% fresh guesses, four tries from different places settled three times on the mirror image of the new pose and once were still searching, and the task answer says exactly that. My first prototype used σ 0.2 and 3,000 particles; one lucky particle took the whole cloud after the first scan (effective sample size 1.4), which is now task 2's lesson. While writing the lesson I pasted step 27's output line in place of step 33's; it was replaced with the real line before the checker ran.

## 18 December 2026: lesson 11.4, occupancy grid maps

Lesson 11.4 lets the robot make its own map. It teaches the occupancy grid (cells with a probability of being occupied, 0.5 unknown), what one beam says (free along it, occupied where it stopped, nothing beyond, and nothing occupied for a beam that reached its 6 m limit), log odds (Bayes' rule multiplies odds; logs make it adding: -0.4 for a pass, 0.85 for a hit), the clamp at ±5 so the map can change its mind, and walking a beam in quarter-cell steps (naming Bresenham's line algorithm). The program builds lesson 11.3's room with a table and a pillar added, drives a 56-scan loop with a 72-beam full-circle lidar, parks a trolley for scans 5 to 15, and prints the map with exact poses and with the heading drifting 1 degree a metre. Results: while the trolley was there, 131 of 142 wall cells found and 3 false walls (its near side); the finished exact map, 140 of 142, no false walls, 17 unknown cells inside the room, the trolley forgotten; with drift, 56.67 cm off at the end, 124 of 142, 34 false walls, walls doubled. It ends with the circle: mapping needs poses and localisation needs a map, leading into 11.5 and 11.6. 1 runnable example, all checked (230 across the course).

Its demo, `ogrid`, has sliders for heading drift (0 to 2 degrees a metre) and cell size (0.1 to 0.3 m). It replays the lap scan by scan. The 2D view draws the map in ROS's colours (black occupied, white free, grey unknown), the true walls and furniture as outlines (the trolley dashed while parked), the 72 beams drawn from the believed pose, the real robot on a dark disc and an orange ring at the believed pose when drifting. The 3D view is the room with the cabinet, a table with a low shelf, the pillar and a trolley that is wheeled away, with the map laid on the floor as instanced tiles: pale tiles for free cells, dark blocks for occupied ones, taller the surer; a see-through rover marks the believed pose. The readout scores the map as the C++ does. The demo uses its own noise seed, so its numbers differ slightly from the program's (exact poses 140 of 142, 0 false; 1 degree a metre 126 of 142, 30 false).

Checked by running: the task answers (3 hits and 2 passes, 1.75 and p 0.85; 2 hits and 4 passes, 0.1 and p 0.52, a space; with the clamp, 14 passes bring a sure wall to -0.6 and the 15th shows it free, about 427 without; drift 0.25 degrees a metre, 14.5 cm off, 140 of 142, no false walls; 0.5 degrees a metre, 28.8 cm off, 138 of 142, 19 false; 10 cm cells, 280 of 286, no false walls, 97 unknown, and with drift 194 of 286 and 144 false). Fixed on the way: my first grid started at the room's edge, so the outer walls fell on its border; it now has a 0.4 m margin. The first believed pose was 36 cm off even with no drift (it added the drift to the heading and then moved along the drifted heading twice); each true move is now rotated by the drift so far. Scoring first demanded walls in exactly the right cell; it now allows one cell either side and counts unknown cells only inside the room. A walking person was too brief to show in the map, so the lesson uses a parked trolley. The demo first drew unknown cells as blank, which in the dark theme looked like occupied ones; they are now middle grey, as in ROS.

## 18 December 2026: lesson 11.5, scan matching

Lesson 11.5 measures the robot's move by lining up two lidar scans. It teaches moves as transforms (apply, compose, and between using lesson 7.3's inverse), the closed-form best fit for matched pairs (centroids, the turn as one atan2 of summed cross and dot products, then the shift; naming Kabsch/Umeyama and SVD for 3D), and ICP (Besl and McKay 1992): pair with the nearest point, solve, repeat, and why it needs a starting guess (local minima). Two refinements, each motivated by a real failure of my first version: pair with the nearest point on the outline (lines joining neighbouring points under 20 cm apart), since beams hit walls in different spots; and leave out points whose nearest outline point is the end of a surface (or more than 30 cm away), since they were never seen by the other scan. The program (lesson 11.4's room, a 360-beam lidar to 8 m with 1 cm noise) finds a 0.30, 0.10 m, 10 degree move as (0.299, 0.102) and 9.952 degrees from an odometry guess (32 rounds) and from no guess (39), and a wrong 71.9 degrees from a 60-degree start, with only 109 pairs and a 12.8 cm mean gap. Over lesson 11.4's 56-move lap with 1 degree a metre heading drift, odometry ends 59.9 cm out and chained scan matching 1.5 cm (0.18 degrees). It covers failures (bad guess, degenerate corridor, moving things, little overlap) and names point-to-line ICP and slam_toolbox's correlative matching. For speed it searches only 20 beams either side of each point's direction, found with std::lower_bound (binary search, explained here as it had not been taught); this gives exactly the same output and took the unoptimised run from 21 s to 3.5 s (the checker allows 10 s). 1 runnable example, all checked (231 across the course).

Its demo, `icp`, has sliders for the starting guess's turn error (-60 to 60 degrees) and forward error (0 to 0.6 m), and the pairing method (0 nearest point, 1 outline, 2 outline and edge rule). It plays the rounds. The 2D view shows the room, the first scan in green with its outline, the second scan in red placed by the current guess, pair lines, the points left out as orange squares, and the two robots (the second on a red disc moving into place); the readout gives the round, pairs, mean gap, the move and whether it ended right. The 3D view is the room with the furniture, both scans as small glowing spheres at lidar height, pair lines, and a red see-through rover sliding into place.

Checked by running: task answers (best fit by hand: 90 degrees and (2, 0); nearest points only: 9.776 degrees and the lap 22.6 cm out; no edge rule: 9.785 degrees and 57.6 cm; sweeps: right from -20 to 45 degrees and up to 30 cm in x and 40 cm in y, failures with under about 240 pairs; the corridor keeps whatever forward guess it was given, 0.401, 0.497, 0.600, -0.008, with perfect-looking pairs and gaps). On the way: a median-based outlier rule (3 times the median gap) fixed the bias but made a 10 cm x error fail, because the long walls set the median and the side walls, which carry the x information, were thrown out; it was replaced by the edge rule. My first edge test missed pairings at the far end of a segment (t = 1). The first lesson draft quoted the wrong variant's numbers for the first version; corrected to 9.70 degrees and 47 cm. A reference to lesson 8.1 for moves was changed to lesson 7.3, which taught transforms and their inverse.

## 18 December 2026: lesson 11.6, SLAM in outline (Part 11 complete)

Lesson 11.6 closes the circle of 11.3 and 11.4. It names SLAM and its front end (scan matching, loop closure detection) and back end (pose graph optimisation), then builds a small version of each: a pose graph (poses as nodes, measured moves as edges, scans kept with their poses so the map can be redrawn), loop closure detection (an old pose at least 60 back believed within 1 m, then a match; real systems use a wider, slower search for closures), and relaxation (each pose moved to the average of what its measurements say, headings by sines and cosines, pose 0 fixed). The world is a 2 m corridor round a 16 by 8 m block, 20 by 12 m outside, driven once round and 6 m on in 0.5 m moves (124 poses), with a 4 m lidar. Scan matching's measurements are stood in for by the truth plus errors (1 cm along, 0.5 cm sideways, turns 0.1 degrees left on average with 0.3 scatter), and the lesson says so and why (running 11.5's ICP on simulated scans would make the program ten times slower, and the lesson is about the back end). Output: first closure at pose 108 with pose 1 (believed 76.4 cm apart, truly 2 m); 14 closures; moves added up, 96.3 cm mean, 163.1 worst, last pose 80.4; relaxed 10, 100, 1,000, 3,000, 10,000 rounds: 95.2, 82.8, 51.1, 34.8, 32.6 cm mean (60.7 worst, last 17.3); two ASCII maps of where the beams ended (40 cm squares), bent and doubled before, a rectangle after. It covers what real back ends do (weighted least squares by Gauss-Newton; g2o, Ceres, GTSAM; slam_toolbox uses Ceres; Cartographer's submaps), and what a loop cannot fix (errors that keep the loop closed, false closures). A new class, PoseGraph, copied by value to relax a copy. 1 runnable example, all checked (232 across the course).

Its demo, `slam`, has sliders for the average turn error per move (0 to 0.3 degrees), loop closures on or off, and one false closure on or off. Its first 45% drives the lap, drawing the map from the drifting poses with closure lines appearing; the rest plays relaxation from 1 to 10,000 rounds on a log scale. The 2D view shows the real walls as wide grey lines, the map as dots, the path in green and closures in orange (a false one in red). The 3D view shows the real walls as a low dark kerb and the map as light posts that stand away from it while the map is bent and settle onto it as relaxation runs, with the path, the closure lines and the rover; it sets zoom: [2, 40] since the default maximum distance (20 m) could not show a 20 m building.

Checked by running: a Gauss-Newton solve with Eigen on the same graph (a check only, not in the lesson) reaches 21.0 cm mean and 45.0 cm worst in 20 steps, which the lesson quotes; on an earlier version of the program (2 m closure radius, before the PoseGraph class), 8 other seeds all ended between 20 and 44 cm mean after relaxing; the final version was not rerun over seeds. Tasks: no closures leaves every pose unchanged (96.6, 163.1, 81.0 cm, slightly different because closures use random numbers); a false closure between poses 18 and 74 gives 536 cm mean and a 10 m worst; every distance 2% short leaves 49.3 cm mean against 32.6, as the loop still closes. On the way: my first version had smaller errors (33 cm drift) that did not show on a 40 cm map; with a 2% along-track bias included, relaxation stalled at 49 cm because scale errors are invisible to a loop, which became task 4 instead; a 2 m closure radius let the robot match places 3 m apart, which lesson 11.5's ICP could not do, so it is 1 m; the first draft quoted the last pose's 80 cm as the error on returning to the start, which was really 1.6 m, and was corrected along with the closure's disagreement (1.3 m and about 11 degrees).

## 18 December 2026: Part 12 planned, and lesson 12.1, grids and graphs

Part 12's plan is in the local handoff ("Part 12 plan"). Every lesson plans on one map: a 10 by 6 m office, 40 by 24 cells of 25 cm, typed as rows of `#` and `.` (outer walls; a 1 m corridor across the middle with a pillar at cells 22-23, 11-12; rooms A, B, C above and D, E below; doorways of 0.75, 1, 0.5 (room C), 1 (room D) and 0.75 m (room E); a wide opening from B into C at the far end; shelves in B, a table in E). The robot starts in room D at (1, 1) m, cell (4, 4); the goal is (8.5, 4.5) m in room C, cell (34, 18). Rows count from the bottom so y grows upwards; the map is typed and printed top row first and turned round on loading.

Lesson 12.1 teaches graphs (nodes, edges, weights; a building's rooms and doorways as an adjacency list), the occupancy grid as a graph (free cells as nodes, 4- or 8-connected, diagonals cost sqrt 2, no cutting corners, unknown counted as occupied), metres to cells and back (cell centre), and a flood fill with a vector used as a stack. Grid stores the cells as one std::string. Output: 715 free cells; the robot's and goal's cells have 8 neighbours; cell (21, 12) beside the pillar has 5 (the corner rule removes (22, 13)); cell (31, 14) in room C's door has 5; all 715 reachable; with room D's door closed, 152 (room D, 19 by 8) and the goal unreachable. 1 runnable example, all checked (233 across the course).

Its demo, `grid`, has sliders for 4 or 8 neighbours and room D's door. It plays the flood fill from the robot, and draws the neighbour links of the same four cells the program lists. The 2D view labels the rooms; the 3D view builds the office from one wall block per occupied cell, with a door that appears when closed, the fill as green floor tiles and a flag at the goal. New shared helpers for all of Part 12 in scenes.js: OFFICE, OF_CELL/OF_COLS/OF_ROWS/OF_START/OF_GOAL, ofGrid(closeD), ofFree, ofNeighbours (lesson 12.1's rules), ofDraw (2D plan, returns cell-to-pixel functions), ofFlag, ofBuild3d.

Checked by running: task answers (point (2.6, 4.9) m is cell (10, 19) in room A, centre (2.625, 4.875); 1,262 edges 4-connected and 2,350 8-connected; closing room C's door leaves 713 cells reachable and the goal still reachable through room B; the warehouse sizes are arithmetic). The demo's flood fill, edge counts and neighbour counts match the C++ exactly. On the way: a check question claimed lesson 5.1 taught a vector as a stack, which it had not, so it now asks about push_back, back and pop_back directly; my first insertion of the scene used a placeholder that also matched OF_ROWS and broke scenes.js (restored from git and redone); the first 3D camera was low and the 0.7 m walls' long shadows made the view unreadable, so the walls are 0.5 m and the camera higher, and instanced meshes have frustumCulled = false.

## 18 December 2026: lesson 12.2, breadth-first search and Dijkstra

Lesson 12.2 finds the way across the office. It teaches breadth-first search (a std::queue frontier, rings of steps, came-from links walked back and reversed, expanding), why fewest steps is not shortest when diagonals cost sqrt 2, Dijkstra's algorithm (expand the cell nearest the start; why its distance is then final), and std::priority_queue properly (lesson 5.1 had only mentioned it): largest first by default, std::greater for smallest first, a heap inside (about log2 n per push or pop), pairs comparing by first then second, and lazy deletion of stale entries. Cells are numbered id = row * cols + col so the search's arrays are plain vectors; the structured binding refers back to lesson 5.1. Output: the two priority queue orders; to room A's corner (cell (7, 21)), BFS 17 steps 5.60 m 336 expanded, Dijkstra 17 steps 4.77 m 299 expanded, both paths on one map (BFS zigzags in room A); to room C, both 32 steps 9.24 m (BFS 596 expanded, Dijkstra 614), through room C's 0.5 m door, with every cell Dijkstra reached drawn, nearly the whole office. 1 runnable example, all checked (234 across the course).

Its demo, `dijkstra`, has sliders for the search (BFS or Dijkstra) and the goal (room C or room A's corner). It animates the expansion: cells shaded by distance from the start, the frontier outlined, and the way to the cell just expanded, then the path. The 3D view shows the expanded cells as tiles rising and darkening with distance and the path as orange blocks. New shared helpers for 12.2 and 12.3: ofSearch(g, start, goal, mode, weight) with modes bfs, dijkstra and astar (octile heuristic times weight) and its own binary heap breaking ties by smaller id like the C++, ofHeat, ofSearchDraw, ofSearch3dSetup and ofSearch3dUpdate.

Checked by running: the demo's steps, lengths and expanded counts match the C++ exactly for all four settings. Task answers: pairs come out (0.25, 3), (0.5, 2), (0.5, 7); without the stale-entry check the paths are the same but Dijkstra expands 329 and 644 cells instead of 299 and 614; with room C's door closed Dijkstra finds 9.45 m through room B (BFS 10.07 m); 4-connected, both searches agree at 5.50 m and 11.00 m. The trip to room A's corner was chosen by scanning every free cell for the largest BFS-against-Dijkstra difference, since the main trip happened to give the same length both ways. On the way: the demo's first stale-entry check had a tolerance of 1e-12, which let entries differing only by rounding (two routes summing 0.25 and 0.354 in different orders) through to be expanded twice, giving the C++'s no-check counts; it now stores each entry's own distance and compares strictly, as the C++ does. The first 3D colours washed out and a WebGL line path was too thin, so the colours are set by hue and the path is drawn as blocks.

## 18 December 2026: lesson 12.3, A*

Lesson 12.3 gives the search a sense of direction. It teaches g and h and f = g + h, the heuristic, the octile distance (0.25 × (max + (√2 − 1) × min), worked by hand to 8.95 m for the trip, against the real 9.24 m), admissible (never overestimates) and why A* then still finds the shortest way, consistent and why each cell then needs expanding only once (a std::vector<bool> of finished cells, since entries now hold f, not g), and weighted A* (path at most weight times the shortest). One function, a_star(grid, start, goal, weight), is Dijkstra at weight 0. It closes with where A* comes from (Hart, Nilsson and Raphael, 1968, for Shakey; the names A1 and A2) and where it is used (ROS 2's navigation stack; Hybrid A*). report now prints "no way" for an empty path (it used to print path.size() - 1 as 18446744073709551615). Output: guess 8.95 m; trip to room C with weight 0: 32 steps, 9.24 m, 614 expanded; weight 1: 9.24 m, 205; weight 2: 9.45 m, 37; weight 5: 9.45 m, 34 (through room B, the way that points most directly at the goal); maps of the cells reached for weights 1 and 5. 1 runnable example, all checked (235 across the course).

Its demo, `astar`, has sliders for the weight on the guess (0 to 5 in steps of 0.5; 0 is Dijkstra) and the goal (room C or room A's corner). It reuses lesson 12.2's drawing (ofSearchDraw, ofSearch3dSetup/Update) through a new asRun; the run lasts 20 ms per expanded cell, at least 3 s; the readout gives the weight, cells expanded with Dijkstra's count beside it at the end, the path length and the straight-line guess. The plan said Dijkstra and A* side by side; the weight slider at 0 and 1 does that on one map instead.

Checked by running: task answers (octile to room A's corner 4.56 m against a real 4.77; room A trip weights 0, 1, 2, 5 expand 299, 38, 20, 20, all 4.77 m; Euclidean guess 8.28 m, A* still 9.24 m with 245 expanded; Manhattan guess 11.00 m, not admissible, 9.45 m with 46 expanded; room D's door shut, no way after 152 cells at weights 0 and 1). The demo matches the C++ exactly for every weight and goal, and for the door shut. On the way: my first old-entry test recomputed each entry's priority and compared it with the one pushed; rounding (adding h to two distances that differed in the last bit) let stale entries through, so A* expanded 222 cells instead of 205, and 179 with the door shut, more than the 152 cells there are. Both the C++ and the shared JS ofSearch now skip cells already finished; lesson 12.2's numbers (596, 614, 336, 299) are unchanged by the JS change.

## 18 December 2026: lesson 12.4, costmaps and inflation

Lesson 12.4 gives the planner the robot's size. It teaches growing the walls by the robot's radius and planning for the centre (the configuration space; inscribed circle for long robots), why the map must be finer than the robot (ROS 2 uses 5 cm cells; the office becomes 200 by 120 cells of 5 cm, typed at 25 cm and expanded by `finer`), the distance transform by a multi-source Dijkstra in which each cell keeps its source wall cell and its distance is the straight line to it (as ROS 2's inflation layer does), ROS 2's cost values (254 wall, 253 inscribed, 252 e^(-falloff (d - r)) out to the inflation radius, 0, 255 unknown), and A* on cost: blocked at 253 and above, each step costing its length times 1 + penalty × cost / 252. New C++: `static constexpr` (first use in the course, explained). Settings: inflation radius 1 m, falloff 5. Output: grid 200 by 120 of 0.05 m; distance and cost at the robot (0.80 m, 12), corridor middle (0.50, 56), room C's door (0.25, 196), gap below the pillar (0.15, 253); robot 0.2 m: walls only 9.62 m, 0.43 m from the walls on average, 0.21 at the nearest, 4,074 expanded; penalty 2: 10.33 m, 0.56, 0.21, 6,606; both through room B, since the 0.2 m robot cannot pass the pillar (lesson 12.3's path went through the 25 cm gap below it); two maps shrunk to 25 cm squares; robot 0.1 m: walls only 9.15 m past the pillar, penalty 2 10.12 m round through room B; robot 0.3 m: no way, 5,408 expanded. 1 runnable example, all checked (236 across the course).

Its demo, `costmap`, has sliders for the robot radius (0.05 to 0.35 m) and the penalty (0 to 10). It draws the 5 cm costmap as pixels (walls grey, no room red, cost blue), the path, and the robot to size as a circle driving the path when played. The 3D view lays the costmap on the floor as a texture under lesson 12.1's walls, with the path as small blocks and the rover scaled to the radius, with a ring for its footprint. New shared code: CM_* constants, cmFree, cmNeighbours, cmHeap (a reusable binary heap), cmWallDistance, cmCosts, cmRun, cmPose, cmColour, cmImage. The 12.3 demo's weight slider now shows one decimal (it showed 1.5 as 2).

Checked by running: the demo's costmap matches the C++ cell for cell (the same hash of all 24,000 costs), and its lengths, average and nearest distances and expanded counts match for 14 radius and penalty settings. To make that possible the C++ takes std::sqrt of a whole-number sum rather than std::hypot, since hypot and Math.hypot can differ in the last bit. Task answers: cost at 0.3 m is 152; penalties 0, 0.5, 1, 2, 5, 10 give 9.62, 9.62, 10.03, 10.33, 10.65, 10.86 m and 0.43, 0.51, 0.54, 0.56, 0.58, 0.59 m on average; the 0.1 m robot passes the pillar only at penalty 0 (checked by whether the path enters the pillar's columns), 9.36 and 9.53 m at 0.5 and 1 go round; radius 0.24 finds 9.67 m and 0.25 none; with 25 cm cells the 0.2 m robot is given 9.24 m through the 25 cm gap. On the way: the plan said the wide robot would find room C's door shut and go round through room B, but every way into room C is 50 cm or less wide except through room B, and room B's ways are 50 cm too, so at 25 cm cells all of them open or close together; at 5 cm the pillar's 25 cm gaps are what send the 0.2 m robot round, which tells the same story more honestly. The first report gave only the nearest distance, which was 0.21 m with and without cost (the 50 cm gap by the shelves sets it), hiding the difference, so the average distance was added. A check question pointed to lesson 10.3 for e to a negative power, which it never used; it now points to lesson 11.3's weights. A first draft said the small robot passes the pillar up to penalty 1; checking the paths showed only penalty 0 does.
