title: Errors you will see
minutes: 55
robot: Every programmer's day is mostly finding out why something does not work. On a robot the stakes are higher: a program that crashes leaves the motors in whatever state they were in, and a program that quietly gives the wrong answer drives into things. This lesson shows the errors you will meet most, what the messages mean, and how to hunt down a bug that gives no message at all.
can:
  - tell a compile error, a link error, a crash and a wrong answer apart
  - read a GCC error message and find the line it is about
  - fix the six compile errors beginners meet most
  - say what `inf` and `nan` mean when a program prints them
  - track down a wrong answer by printing what the program is doing
---

## Before you start

::: check
Q: In lesson 1.1, what turns your C++ into a program the computer can run?
- The editor
* The compiler
- The terminal
Why: The compiler reads your code and translates it. If it cannot understand something, it stops and says why, and that message is where this lesson starts.
:::

## Four kinds of error

A program can go wrong at four different points. Knowing which one you are looking at tells you where to look.

| Kind | When | What you see |
|---|---|---|
| Compile error | The compiler cannot understand the code | `error:` messages, and no program is made |
| Link error | Each part compiled, but a piece is missing when they are joined | `undefined reference to ...` |
| Crash | The program runs, then hits something it cannot do | It stops early, often with a "signal" |
| Logic error | The program runs to the end | A wrong answer, and no message at all |

They get harder to find going down the table. A compile error points at the line. A logic error points at nothing. That is why the compiler is your friend: every mistake it catches is one that never reaches the robot.

## Reading an error message

Here is a program with a typo in a variable's name:

```cpp run fails
#include <iostream>

int main() {
    double battery_volts = 12.4;
    std::cout << battery_volt << "\n";
}
```

GCC says (with the file named `robot.cpp`):

```text
robot.cpp: In function 'int main()':
robot.cpp:5:18: error: 'battery_volt' was not declared in this scope; did you mean 'battery_volts'?
    5 |     std::cout << battery_volt << "\n";
      |                  ^~~~~~~~~~~~
      |                  battery_volts
```

Take it apart:

- `robot.cpp:5:18` is the file, the **line** (5) and the **column** (18, counting characters from the left). Go there first.
- `error:` means the code cannot be compiled. `warning:` means it can, but something looks wrong.
- After that comes what the compiler thinks is wrong, in its own words. Here it even suggests the fix.
- Below, it prints the line and puts `^` under the exact spot.

Press Run on the example and the page shows the same message, with "your code" where the file name would be.

Two rules for reading them:

1. **Fix the first error first.** One mistake can confuse the compiler into reporting several more further down. Fix the first, compile again, and often the rest disappear.
2. **The mistake may be just before the line given.** The compiler reports where it noticed something was wrong, which can be the line after the real mistake.

## The six you will meet most

### A missing semicolon

```cpp run fails
#include <iostream>

int main() {
    double speed_mps = 0.5
    std::cout << speed_mps << "\n";
}
```

```text
robot.cpp:5:5: error: expected ',' or ';' before 'std'
```

The mistake is on line 4, but the compiler reports line 5: it only knew something was missing when it reached `std` and found it was not a `;`. This is rule 2 above. Look at the end of the line before.

### A name that does not exist

You met it above: `'battery_volt' was not declared in this scope`. It means the compiler has never heard of that name, here. The causes are a typo, a variable made inside braces that have already closed (lesson 1.7's scope), or a function used before it is declared (lesson 1.9).

### A missing #include

```cpp run fails
#include <iostream>

int main() {
    double dx = 3.0, dy = 4.0;
    std::cout << std::sqrt(dx * dx + dy * dy) << "\n";
}
```

```text
robot.cpp:5:23: error: 'sqrt' is not a member of 'std'
```

`std::sqrt` lives in `<cmath>`, which was not included, so as far as this file knows there is no `sqrt` in `std`. Look up which header a function needs and include it. Do not rely on one header bringing in another by accident: it may on one compiler and not another.

### The wrong number of arguments

```cpp run fails
#include <iostream>

double deg_to_rad(double deg) {
    return deg * 3.14159265358979 / 180.0;
}

int main() {
    std::cout << deg_to_rad(90.0, 45.0) << "\n";
}
```

```text
robot.cpp:8:28: error: too many arguments to function 'double deg_to_rad(double)'
robot.cpp:3:8: note: declared here
```

A `note:` is extra help that belongs to the error above it. Here it points to the function's first line, so you can compare what the function takes with what you gave it.

### The wrong type

```cpp run fails
#include <iostream>
#include <string>

int main() {
    std::string name = "Rover";
    double speed_mps = name;
    std::cout << speed_mps << "\n";
}
```

```text
robot.cpp:6:24: error: cannot convert 'std::string' {aka 'std::__cxx11::basic_string<char>'} to 'double' in initialization
```

Text is not a number, and C++ will not pretend it is. The part in curly brackets, `{aka ...}`, is the type's full name inside the standard library; you can skip it. Messages about types get long in C++. Read the start of the message, which says what was being converted to what, and do not worry about the rest.

### A missing closing brace

```cpp run fails
#include <iostream>

int main() {
    double obstacle_m = 0.3;
    if (obstacle_m < 0.5) {
        std::cout << "Stop\n";

}
```

```text
robot.cpp:8:2: error: expected '}' at end of input
robot.cpp:3:12: note: to match this '{'
```

The compiler reached the end of the file still waiting for a `}`. The note shows which `{` was never closed, but that is only the outermost one; the missing brace can be anywhere inside it. This is why code is indented: with every block indented one step further, a missing brace shows as a line that sits at the wrong depth.

## Warnings

A warning means "this compiles, but you probably did not mean it". Some warnings from earlier lessons:

```text
warning: unused variable 'speed_mps' [-Wunused-variable]
warning: suggest parentheses around assignment used as truth value [-Wparentheses]
warning: control reaches end of non-void function [-Wreturn-type]
```

The first is harmless but means some code is pointless. The second is lesson 1.7's `if (mode = 2)`. The third is a function with a missing `return`, and the caller receives rubbish. Each one is a bug waiting to happen.

Lesson 1.2 compiled with plain `g++ ready.cpp -o ready`. Adding `-Wall` ("warnings: all") turns on the important warnings, and from now on you should always compile with it. Many teams add `-Werror`, which turns every warning into an error, so nobody can ignore one:

```bash
g++ -std=c++17 -Wall -Wextra -Werror robot.cpp -o robot
```

`-Wextra` turns on a few more. Robot code is held to this standard in most companies, and you should hold yours to it too.

## Link errors

```cpp run fails
#include <iostream>

double clamp_speed(double requested_mps, double max_mps);

int main() {
    std::cout << clamp_speed(2.0, 1.0) << "\n";
}
```

```text
robot.cpp:6: undefined reference to `clamp_speed(double, double)'
collect2: error: ld returned 1 exit status
```

This one gets past the compiler: the declaration on line 3 promised that `clamp_speed` exists, and the call matches it. But the function's definition, its body, is nowhere. Making a program has a last step called **linking**, done by a program called `ld`, the **linker**, which joins your code to every function it uses. It looked for `clamp_speed` and found no body.

"Undefined reference" nearly always means a function was declared but never defined, or its definition is spelled or typed differently from its declaration. In lesson 2.6, where programs are spread over several files, it also means a file was left out of the build.

## Crashes

```cpp
int ticks = 2048;
int turns_counted = 0;
std::cout << "Ticks per turn: " << ticks / turns_counted << "\n";
```

This compiles, then stops as soon as it runs:

```text
Program terminated with signal SIGFPE (8)
```

Dividing a whole number by zero has no answer, and the processor refuses to do it. The operating system stops the program and reports a **signal**, its way of saying why. `SIGFPE` is the signal for an arithmetic error. Notice that the program printed nothing, not even `Ticks per turn:`: the text was waiting to be sent to the screen when the program was stopped.

A crash in the field is the worst kind of error on a robot, because whatever the motors were last told to do, they keep doing until something else stops them. This is why robots have a separate emergency stop, and why their software checks for zero before it divides.

## inf and nan

A `double` does not crash when divided by zero. It gives a special value instead:

```cpp run
#include <cmath>
#include <iostream>

int main() {
    double distance_m = 5.0, time_s = 0.0;
    double speed = distance_m / time_s;
    std::cout << "Speed: " << speed << "\n";
    double odd = std::sqrt(-1.0);
    std::cout << "Square root of -1: " << odd << "\n";
    std::cout << "Speed times zero: " << speed * 0.0 << "\n";
}
```

```output
Speed: inf
Square root of -1: -nan
Speed times zero: -nan
```

- `inf` is infinity: the answer was too big for any number, here from dividing by zero.
- `nan` means "not a number": there is no answer at all, as with the square root of a negative number. It may be printed as `nan` or `-nan`; they mean the same.

These are dangerous because the program carries on. Any sum that includes a `nan` gives `nan`, so one bad value spreads through everything worked out from it. If a robot's position ever prints as `nan`, search backwards for the first value that became one. `std::isnan(x)` and `std::isinf(x)`, from `<cmath>`, test for them.

## Logic errors: the program is wrong and says nothing

This program is meant to add up the legs of a route. The operator types how many legs there are, then their lengths. For legs of 2.0, 3.5 and 1.5 m it should print 7 m:

```cpp run
#include <iostream>

int main() {
    int legs = 0;
    std::cin >> legs;
    double total_m = 0.0;
    for (int i = 1; i < legs; ++i) {
        double leg_m = 0.0;
        std::cin >> leg_m;
        total_m += leg_m;
    }
    std::cout << "Route: " << total_m << " m\n";
}
```

```input
3
2.0 3.5 1.5
```

```output
Route: 5.5 m
```

No error, no warning, wrong answer. Here is how to find a bug like this.

**First, have an answer you know is right.** You can only see that 5.5 is wrong because you worked out 7 by hand. Always test with input whose answer you already know.

**Then make the program tell you what it is doing.** Add lines that print what happens inside the loop:

```cpp run
#include <iostream>

int main() {
    int legs = 0;
    std::cin >> legs;
    double total_m = 0.0;
    for (int i = 1; i < legs; ++i) {
        double leg_m = 0.0;
        std::cin >> leg_m;
        total_m += leg_m;
        std::cout << "debug: i = " << i << ", leg = " << leg_m << ", total = " << total_m << "\n";
    }
    std::cout << "Route: " << total_m << " m\n";
}
```

```input
3
2.0 3.5 1.5
```

```output
debug: i = 1, leg = 2, total = 2
debug: i = 2, leg = 3.5, total = 5.5
Route: 5.5 m
```

Now the bug is plain: the loop ran twice, not three times. It starts at 1 and stops before 3, an off-by-one error from lesson 1.8. The fix is `for (int i = 0; i < legs; ++i)`. Fix it, run it again with the same input, check it gives 7, then delete the debug lines.

Printing what a program does is the oldest way of debugging and still one of the best. A **debugger**, a tool that can stop a program at any line and show every variable, does the same job with more power; Part 6 shows how to use one.

::: note std::cerr
Real programs send debug and error messages to `std::cerr` instead of `std::cout`. It is a second output, for messages, which goes to the screen like `std::cout` but can be kept apart from the program's real output. `std::cerr` is also sent at once, never held back, so its messages still appear if the program crashes a moment later.
:::

::: warn Common mistakes at this stage
- **Reading only the last error.** Start at the first one; the others may be caused by it.
- **Looking only at the line given.** A missing `;` or `}` is reported later than where it is.
- **Ignoring warnings.** Treat each one as an error. Compile with `-Wall`, and use `-Werror` when you can.
- **Testing without a known answer.** If you do not know what the output should be, you cannot tell that it is wrong.
- **Changing things at random until it works.** Find out *why* it is wrong first. A fix you do not understand often hides the bug instead of removing it.
:::

## Tasks

::: task 5 Fix all the errors
This program has four mistakes. Fix them one at a time, compiling after each fix, so you see each message on its own. It should print `Distance: 5 m`.

```cpp
#include <iostream>

int main() {
    double dx = 3.0
    double dy = 4.0;
    std::cout << "Distance: " << std::sqrt(dx * dx + dy * dy) << " m\n";
    std::cout << "Heading: " << headng << "\n";
```

::: solution
1. Add `;` after `double dx = 3.0`.
2. Add `#include <cmath>` for `std::sqrt`.
3. `headng` was never made: there is no heading to print. Delete that line.
4. Add the closing `}` of `main`.
:::
:::

::: task 4 Guard the division
Write `double average_speed(double distance_m, double time_s)` that returns 0 when `time_s` is 0 or less, instead of `inf`. Test it with times of 10 and 0.

::: solution
```cpp
#include <iostream>

double average_speed(double distance_m, double time_s) {
    if (time_s <= 0.0) {
        return 0.0;
    }
    return distance_m / time_s;
}

int main() {
    std::cout << average_speed(5.0, 10.0) << "\n";
    std::cout << average_speed(5.0, 0.0) << "\n";
}
```

It prints 0.5 and 0. Whether 0 is the right answer for "no time has passed" depends on who uses the value; what matters is that it is a decision you made, not an `inf` that spreads.
:::
:::

::: task 4 Find the logic error
This should print how many of the readings are closer than 1 m. For `0.4 1.2 0.8 1.0 2.5` the answer is 2. It prints 3. Find the bug by adding debug lines, then fix it.

```cpp
double r = 0.0;
int close = 0;
while (std::cin >> r) {
    if (r <= 1.0) {
        ++close;
    }
}
std::cout << close << " readings closer than 1 m\n";
```

::: solution
A debug line inside the `if` shows it counting 0.4, 0.8 and 1.0. A reading of exactly 1.0 m is not *closer* than 1 m, so the condition should be `r < 1.0`. The task said "closer than"; the code said "no further than". Off-by-one errors happen with comparisons as well as with counters.
:::
:::

::: task 5 Part 1 project: route planner
This brings Part 1 together. Write a program that:

1. asks for the number of waypoints, and keeps asking until it is a whole number from 1 to 10 (lesson 1.8);
2. reads each waypoint's x and y (lesson 1.6);
3. starting from (0, 0), prints the distance and heading to each waypoint in turn, using the `distance_to` and `heading_to_deg` functions from lesson 1.9;
4. prints the total length of the route;
5. warns if any leg is longer than 5 m, since the robot's battery allows 5 m between charging points (lesson 1.7).

Test it with waypoints (3, 4), (3, 10) and (0, 10). The legs are 5, 6 and 3 m, the total is 14 m, and the second leg should be warned about.

::: solution
```cpp
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

double distance_to(double x, double y, double target_x, double target_y) {
    return std::hypot(target_x - x, target_y - y);
}

double heading_to_deg(double x, double y, double target_x, double target_y) {
    return std::atan2(target_y - y, target_x - x) * 180.0 / pi;
}

int main() {
    int count = 0;
    while (true) {
        std::cout << "How many waypoints (1 to 10)? ";
        std::cin >> count;
        if (std::cin.eof()) {
            return 1;
        }
        if (!std::cin.fail() && count >= 1 && count <= 10) {
            break;
        }
        std::cin.clear();
        std::cin.ignore(1000, '\n');
        std::cout << "\nPlease type a whole number from 1 to 10.\n";
    }
    std::cout << "\n";

    double x = 0.0, y = 0.0, total_m = 0.0;
    for (int i = 1; i <= count; ++i) {
        double tx = 0.0, ty = 0.0;
        std::cin >> tx >> ty;
        double leg_m = distance_to(x, y, tx, ty);
        std::cout << "Leg " << i << ": " << leg_m << " m at "
                  << heading_to_deg(x, y, tx, ty) << " degrees\n";
        if (leg_m > 5.0) {
            std::cout << "  Warning: leg " << i << " is longer than 5 m\n";
        }
        total_m += leg_m;
        x = tx;
        y = ty;
    }
    std::cout << "Route: " << total_m << " m\n";
}
```

With the test waypoints it prints legs of 5 m at 53.1301 degrees, 6 m at 90 degrees (with the warning) and 3 m at 180 degrees, then a route of 14 m.

`while (true)` loops for ever, and `break` is the only way out: a common shape when the check comes in the middle of the loop. Here `i` counts from 1 because it is shown to a person, who counts waypoints from 1.
:::
:::

## Check yourself

::: check
Q: A program compiles, runs to the end and prints the wrong answer. What kind of error is it?
- A compile error
- A link error
* A logic error
Why: Nothing complained, so the only sign is the wrong output. You need an answer you already know to notice it.

Q: GCC reports `expected ';' before 'std'` on line 9. Where is the missing semicolon most likely to be?
- On line 10
* At the end of line 8
- At the start of line 9
Why: The compiler only notices the missing `;` when it reaches the next thing, `std` on line 9.

Q: What does `undefined reference to 'clamp_speed(double, double)'` mean?
- The function was called with the wrong types
* The function was declared, but its body was not found when the program was linked
- `clamp_speed` is spelled wrongly in its declaration
Why: The compiler accepted the call because of the declaration; the linker could not find a definition.

Q: A robot's position prints as `nan`. What does that tell you?
* A value with no answer, such as the square root of a negative, went into the position, and spread
- The robot is at the origin
- The position is too large to print
Why: Anything worked out from a `nan` is `nan`. Look backwards for the first value that became one.

Q: There are 12 errors in the compiler's output. Which should you fix first?
* The first one
- The last one
- The one that looks easiest
Why: Later errors are often caused by the first. Fix it and compile again.
:::

## Key terms

| Term | Meaning |
|---|---|
| Compile error | The compiler cannot understand the code, so no program is made. |
| Warning | The code compiles, but probably does not do what was meant. |
| Linker | The last step of making a program: it joins the code to every function it uses. |
| Link error | A function was declared and used, but its definition was not found. |
| Crash | The program is stopped while running, for example by a division by zero. |
| Signal | The operating system's message saying why a program was stopped, such as `SIGFPE`. |
| `inf` | Infinity, the result of dividing a `double` by zero. |
| `nan` | Not a number: a `double` with no meaningful value. |
| Logic error | The program runs but gives the wrong answer. |
| Debugging | Finding and fixing the cause of an error. |
| `std::cerr` | A second output, for error and debug messages. |
