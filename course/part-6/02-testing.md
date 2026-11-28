title: Testing
minutes: 65
robot: The speed limiter sits between everything that decides a speed and the motors that obey it. If it is wrong, nothing else matters. The way to know it is right is not to drive the robot and watch: that tests one speed, once, slowly, and risks the robot. It is to write a second small program that calls the limiter with every kind of input that matters, checks every answer, and runs in a thousandth of a second, every time the code changes. This lesson writes tests, finds a real bug with them, and runs them with CMake.
can:
  - write a test: a program that calls code with known inputs and checks the answers
  - choose test cases, especially the edges where bugs live
  - say why `assert` is not a safety check
  - find a bug by testing a case nobody thought of, and keep it fixed
  - run tests with CMake and CTest, built with the sanitizers
  - say what makes code easy or hard to test
---

## Before you start

::: check
Q: In lesson 1.10, what did you need before you could tell that the route planner's answer was wrong?
* An answer you already knew was right
- A debugger
- A compiler warning
Why: A test is that idea written down: an input, and the answer it must give.
:::

## The code to test

This is lesson 1.9's limiter, as its own small part (lesson 2.6):

```cpp file motors.h
#pragma once

namespace motors {

// Limits a requested speed to what the motors can do, in either direction.
double clamp_speed(double requested_mps, double max_mps);

}
```

```cpp file motors.cpp
#include "motors.h"

namespace motors {

double clamp_speed(double requested_mps, double max_mps) {
    if (requested_mps > max_mps) {
        return max_mps;
    }
    if (requested_mps < -max_mps) {
        return -max_mps;
    }
    return requested_mps;
}

}
```

## A first test

A test is a program. It calls the code, and checks each answer against the one it must be:

```cpp file test_motors.cpp
#include <cmath>
#include <iostream>
#include <limits>
#include <string>

#include "motors.h"

int failures = 0;

void check(bool ok, const std::string& what) {
    if (!ok) {
        ++failures;
        std::cout << "FAIL: " << what << "\n";
    }
}

int main() {
    using motors::clamp_speed;
    check(clamp_speed(0.5, 1.0) == 0.5, "a speed inside the limit is unchanged");
    check(clamp_speed(2.0, 1.0) == 1.0, "too fast forwards is clamped to the limit");
    check(clamp_speed(-3.0, 1.0) == -1.0, "too fast backwards is clamped to minus the limit");
    check(clamp_speed(1.0, 1.0) == 1.0, "exactly the limit is allowed");
    check(clamp_speed(-1.0, 1.0) == -1.0, "exactly minus the limit is allowed");
    check(clamp_speed(0.0, 1.0) == 0.0, "zero stays zero");

    const double nan = std::numeric_limits<double>::quiet_NaN();
    check(clamp_speed(nan, 1.0) == 0.0, "not-a-number is sent as a stop");

    std::cout << (failures == 0 ? "all passed" : "some failed") << "\n";
    return failures == 0 ? 0 : 1;
}
```

```bash run fails
g++ -std=c++17 -Wall motors.cpp test_motors.cpp -o test_motors
./test_motors
```

```text
FAIL: not-a-number is sent as a stop
some failed
```

Six checks pass and one fails. Look at the cases that were chosen:

- one ordinary value inside the limit, and one beyond it in each direction;
- the **edges**: exactly the limit, exactly minus the limit, zero;
- one case from outside the ordinary: `NaN`, "not a number" (lesson 1.10), which a sensor fault or a division by zero somewhere upstream can produce.

Most bugs live at edges and in the cases nobody thought of, so that is where tests should look. Ordinary values in the middle mostly confirm what you already believed.

The program's **exit code** matters: `return failures == 0 ? 0 : 1;` returns 0 for success and 1 for failure. Tools that run tests, from CMake to a website's build (this course's own, `.github/workflows/pages.yml`, refuses to publish when a check fails), read that number, not the text.

## The bug the test found

Why does `NaN` fail? Every comparison with `NaN` is `false`: `NaN > 1.0` is false, and `NaN < -1.0` is false. So both `if`s are skipped, and the limiter returns `NaN` unchanged, straight to the motors. What a motor driver does with `NaN` is anybody's guess. Some read it as their maximum speed.

Nobody would have found this by driving the robot. Fix it in the limiter, with `std::isnan` from `<cmath>`:

```cpp file motors.cpp
#include "motors.h"

#include <cmath>

namespace motors {

double clamp_speed(double requested_mps, double max_mps) {
    if (std::isnan(requested_mps)) {
        return 0.0;                     // a broken request is a request to stop
    }
    if (requested_mps > max_mps) {
        return max_mps;
    }
    if (requested_mps < -max_mps) {
        return -max_mps;
    }
    return requested_mps;
}

}
```

```bash run
g++ -std=c++17 -Wall motors.cpp test_motors.cpp -o test_motors
./test_motors
```

```output
all passed
```

The test that found the bug stays in the test program for good. If anyone ever "simplifies" the limiter and removes the `NaN` check, the tests fail at once. A test that guards against a bug coming back is called a **regression test**, and most tests in a mature project began this way: as a bug that someone found once and decided never to meet again.

## Comparing doubles in tests

The checks above use `==`, which is fine because every value is exact: `clamp_speed` only passes values through or returns the limit. A result that is *worked out*, such as a distance, needs a tolerance (lesson 1.7):

```cpp
bool near(double a, double b, double tolerance = 1e-9) {
    return std::abs(a - b) < tolerance;
}

check(near(distance({0, 0}, {3, 4}), 5.0), "a 3-4-5 triangle");
```

`double tolerance = 1e-9` gives the parameter a **default argument**: `near(a, b)` uses 1e-9, and `near(a, b, 0.001)` uses a millimetre.

## assert is not a safety check

`<cassert>` has `assert`, which stops the program if a condition is false:

```cpp
assert(max_mps > 0.0);
```

It is useful for saying "this can never happen" while developing. But in a release build, which is compiled with `-DNDEBUG` (CMake's Release type does this), every `assert` is removed completely. So `assert` must never be the thing that keeps the robot safe: a check that disappears in the build that goes on the robot is no check at all. Safety checks are ordinary `if`s, as in the limiter, or `throw`s (lesson 3.2). Tests use their own `check`, which is always there.

## Tests with CMake and CTest

In a real project the tests are built and run by CMake (lesson 2.7). The limiter becomes a library, the tests become a program that links to it, and `add_test` tells CMake's test runner, **CTest**, to run it:

```cmake file CMakeLists.txt
cmake_minimum_required(VERSION 3.16)
project(robot LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
add_compile_options(-Wall -Wextra)

add_library(motors motors.cpp)

enable_testing()
add_executable(test_motors test_motors.cpp)
target_link_libraries(test_motors PRIVATE motors)
target_compile_options(test_motors PRIVATE -fsanitize=address,undefined)
target_link_options(test_motors PRIVATE -fsanitize=address,undefined)
add_test(NAME motors COMMAND test_motors)
```

```bash run
cmake -S . -B build
cmake --build build
ctest --test-dir build 2>&1 | grep 'tests passed'
```

```output
100% tests passed, 0 tests failed out of 1
```

- `enable_testing()` turns on CTest for the project.
- `add_test(NAME motors COMMAND test_motors)` registers the test program. CTest runs each registered test and reads its exit code.
- `ctest --test-dir build` runs them all and reports. (It also prints each test's time, which changes every run; the `grep` here keeps only the summary.) `ctest --output-on-failure` shows a failing test's output, its `FAIL:` lines.
- The test program is built with the sanitizers (lesson 6.1), as lesson 6.1 promised; the library code it calls is checked by them too, through the test. In a larger project, the whole test build is usually made with sanitizers, using a separate build folder.

Now one command, `cmake --build build && ctest --test-dir build`, builds everything and proves the limiter correct. Run it before every commit, and have the project's automatic build run it too, so no change that breaks a test can reach the robot.

::: note Test frameworks
Real projects use a test framework, a library that does what `check` does and much more: named test cases, a report of each failure with its file and line, comparisons that print both values, and ways to share set-up between tests. The best known for C++ are GoogleTest, Catch2 and doctest, and ROS 2 uses GoogleTest. Each looks a little different, but every one is the same idea as this lesson's: call the code with a known input, and check the answer.
:::

## Code that is easy to test

`clamp_speed` was easy to test because it is a plain function: numbers in, a number out, nothing else touched. Code is hard to test when it reaches out to the world by itself: a function that reads the real lidar, or the real clock, or sends to the real motors. Calling it in a test needs the hardware.

The cure is the design you already know. Keep the decisions in small functions and classes that are given what they need, as `must_stop(const DistanceSensor&)` was in lesson 3.5, and keep the code that touches hardware thin, at the edges. Then a test can hand the decision-making code a fake sensor, or a fake clock, and check it without any hardware at all. That is lesson 6.3.

::: warn Common mistakes at this stage
- **Testing only ordinary values.** Test the edges, zero, the limits, negatives, and the strange: `NaN`, empty inputs.
- **Deleting a test that fails.** A failing test has found something. Fix the code (or, if the test was wrong, fix the test, and say why).
- **`==` on worked-out `double`s.** Compare with a tolerance.
- **`assert` for safety.** It vanishes from release builds.
- **Tests nobody runs.** Run them with every build, and make the build fail when they do.
:::

## Tasks

::: task 5 More edges
Add checks for a limit of 0 (every request should give 0) and for a request of infinity, `std::numeric_limits<double>::infinity()`, which should be clamped to the limit. Do they pass?

::: solution
```cpp
check(clamp_speed(0.7, 0.0) == 0.0, "a zero limit stops everything");
check(clamp_speed(-0.7, 0.0) == 0.0, "a zero limit stops everything backwards");
const double inf = std::numeric_limits<double>::infinity();
check(clamp_speed(inf, 1.0) == 1.0, "infinity is clamped to the limit");
check(clamp_speed(-inf, 1.0) == -1.0, "minus infinity is clamped too");
```

They all pass. The second returns `-0.0`, which is equal to `0.0` with `==`. Infinity compares as greater than every number, so the `if`s catch it, unlike `NaN`. A test that passes first time still earns its place: it stops the behaviour changing later without anyone noticing.
:::
:::

::: task 5 Test a filter
Write tests for lesson 5.7's `MedianFilter<double, 3>`: the first reading comes straight through; with readings 1, 9, 2 the median is 2; and a single spike among steady readings never comes out.

::: solution
```cpp
MedianFilter<double, 3> f;
check(f.update(1.0) == 1.0, "the first reading comes straight through");
check(f.update(9.0) == 9.0, "with two readings, the upper middle one");
check(f.update(2.0) == 2.0, "median of 1, 9, 2 is 2");

MedianFilter<double, 3> g;
bool leaked = false;
for (double r : {5.0, 5.0, 99.0, 5.0, 5.0}) {
    if (g.update(r) == 99.0) {
        leaked = true;
    }
}
check(!leaked, "a single spike never comes out");
```

The second check records how the filter behaves while filling, as lesson 5.2 explained, so that a change to it is noticed.
:::
:::

::: task 4 A test for the state machine
Write tests for lesson 2.4's `next_state`: `Start` from `Idle` gives `Driving`; `EStopPressed` from every state gives `EStop`; `Start` from `EStop` stays `EStop`.

::: solution
```cpp
check(next_state(RobotState::Idle, Event::Start) == RobotState::Driving, "start drives");
for (RobotState s : {RobotState::Idle, RobotState::Driving, RobotState::Avoiding,
                     RobotState::Charging, RobotState::EStop}) {
    check(next_state(s, Event::EStopPressed) == RobotState::EStop, "the emergency stop works from every state");
}
check(next_state(RobotState::EStop, Event::Start) == RobotState::EStop, "start cannot override the emergency stop");
```

The loop over every state is the kind of test that matters most for safety: it checks the rule everywhere, not just where someone remembered to look. Adding a new state to the enum without making it obey the emergency stop would fail this test.
:::
:::

::: task 3 Which are good tests?
For a function `double battery_percent(double volts)` that maps 11.0 V to 0% and 12.6 V to 100%, which test inputs would you choose, and why?

::: solution
11.0 and 12.6 (the two ends), one value in between whose answer is easy to work out (11.8 V is 50%), values beyond each end (10.5 and 13.0, which should be clamped to 0 and 100, or whatever the function promises), and `NaN`. Most of these are edges; the one in the middle checks the arithmetic.
:::
:::

## Check yourself

::: check
Q: Which test input is most likely to find a bug in a limiter?
- 0.5, a speed well inside the limit
* Exactly the limit, or `NaN`
- 0.6, another speed inside the limit
Why: Bugs gather at edges and in cases nobody thought of.

Q: Why did `clamp_speed(NaN, 1.0)` return `NaN`?
* Every comparison with `NaN` is false, so neither `if` caught it
- `NaN` is greater than every number
- The function crashed
Why: `std::isnan` has to be checked separately.

Q: Why is `assert` not enough to keep the robot safe?
- It is too slow
* Release builds remove every `assert`
- It cannot check `double`s
Why: A check that disappears in the build that goes on the robot protects nothing.

Q: How does CTest know whether a test passed?
- It reads the word "passed"
* From the test program's exit code: 0 is a pass
- It compares the output with a file
Why: That is why the test returns `failures == 0 ? 0 : 1`.
:::

## Key terms

| Term | Meaning |
|---|---|
| Test | A program that calls code with known inputs and checks the answers. |
| Test case | One input and the answer it must give. |
| Edge case | An input at a boundary: a limit, zero, empty. |
| Regression test | A test that keeps a fixed bug from coming back. |
| Exit code | The number a program returns from `main`; 0 means success. |
| `assert` | A check removed from release builds; not for safety. |
| Default argument | A value a parameter takes when the call leaves it out. |
| CTest | CMake's test runner. |
| `add_test` | Registers a test program with CTest. |
| Test framework | A library for writing and reporting tests, such as GoogleTest. |
