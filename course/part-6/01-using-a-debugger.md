title: Using a debugger
minutes: 60
robot: The robot was told to turn 45 degrees a second for 2 seconds, and should face 90 degrees. The program says 5156.62. Lesson 1.10 found bugs by adding print lines, compiling and running again, over and over. A debugger does better: it stops the running program at any line you choose, shows every variable, and lets you step through one line at a time, watching the values change. This lesson uses gdb, the debugger that comes with GCC, and the sanitizers, which catch the bugs that print lines cannot see.
can:
  - build a program so a debugger can show its source and variables
  - stop a program at a breakpoint, including one with a condition
  - step through a program line by line, and look at its variables
  - find where a program crashed with a backtrace
  - stop the moment a variable changes, with a watchpoint
  - catch memory errors and undefined behaviour with the sanitizers
---

## Before you start

::: check
Q: In lesson 1.10, how was the off-by-one bug in the route loop found?
- The compiler pointed at it
* By printing what the loop did each time round, and comparing with a known answer
- By reading the code very carefully
Why: That works, but every new question means another print line and another build. A debugger asks the questions while the program runs.
:::

## The bug

```cpp file robot.cpp
#include <iostream>

const double pi = 3.14159265358979;

double turn(double heading_deg, double rate_deg_s, double dt_s) {
    double heading_rad = heading_deg * pi / 180.0;
    heading_rad += rate_deg_s * dt_s;
    return heading_rad * 180.0 / pi;
}

int main() {
    double heading = 0.0;
    const double rate = 45.0;
    for (int tick = 1; tick <= 20; ++tick) {
        heading = turn(heading, rate, 0.1);
    }
    std::cout << "after 2 s at 45 degrees a second: " << heading << " degrees\n";
}
```

```bash run
g++ -std=c++17 -Wall robot.cpp -o robot
./robot
```

```output
after 2 s at 45 degrees a second: 5156.62 degrees
```

No error, no warning, a wrong answer: a logic error (lesson 1.10). Where does it go wrong? Read on, and try not to spot it before the debugger does.

## Build for debugging

A debugger needs to know which machine instructions came from which line, and where each variable is kept. Compile with `-g` to include that information, and `-O0` so the compiler does not rearrange or remove code while optimising:

```bash
g++ -std=c++17 -Wall -g -O0 robot.cpp -o robot
```

In a CMake project, this is the `Debug` build type (lesson 2.7): `cmake -S . -B build -DCMAKE_BUILD_TYPE=Debug`. An optimised `Release` build can still be debugged, but variables may show as `<optimized out>` and lines may run in a surprising order.

## A first session

Start gdb with the program, and type commands at its `(gdb)` prompt:

```text
$ gdb -q ./robot
(gdb) break turn
Breakpoint 1 at 0x11c0: file robot.cpp, line 6.
(gdb) run
Breakpoint 1, turn (heading_deg=0, rate_deg_s=45, dt_s=0.10000000000000001) at robot.cpp:6
6	    double heading_rad = heading_deg * pi / 180.0;
(gdb) next
7	    heading_rad += rate_deg_s * dt_s;
(gdb) next
8	    return heading_rad * 180.0 / pi;
(gdb) print heading_rad
$1 = 4.5
(gdb) print rate_deg_s * dt_s
$2 = 4.5
```

- `break turn` sets a **breakpoint**: the program will stop when it reaches the function `turn`. `break robot.cpp:15`, or just `break 15`, stops at a line instead.
- `run` starts the program. It runs at full speed until it reaches a breakpoint, then stops and shows the line about to run. gdb also shows the arguments: `dt_s=0.10000000000000001` is 0.1 as a `double` really stores it (lesson 1.4).
- `next` runs one line and stops again.
- `print` shows any variable, or any expression made of them.

There it is. After line 7, `heading_rad` is 4.5. But line 7 added `rate_deg_s * dt_s`, which is 45 degrees a second times 0.1 s: 4.5 *degrees*, added to a value in *radians*. 4.5 radians is about 258 degrees, so each tick turns the robot 258 degrees instead of 4.5. Lesson 1.5 warned about exactly this. The fix is to convert the rate: `heading_rad += rate_deg_s * pi / 180.0 * dt_s;`.

Every gdb session in this lesson was run for real, and checked. gdb can also take its commands on the command line, with `-batch` to quit at the end; the line below runs the session above and keeps only the printed values:

```bash run
g++ -std=c++17 -g -O0 robot.cpp -o robot
gdb -q -batch -ex 'break turn' -ex run -ex next -ex next -ex 'print heading_rad' -ex 'print rate_deg_s * dt_s' ./robot 2>/dev/null | grep '^\$'
```

```output
$1 = 4.5
$2 = 4.5
```

Running gdb this way is useful in its own right: a script of debugger commands can be saved and rerun after every change.

## The commands you will use most

| Command | Short | Does |
|---|---|---|
| `break 15`, `break turn` | `b` | stop at a line, or when a function is entered |
| `run` | `r` | start the program |
| `next` | `n` | run one line, going *over* any function it calls |
| `step` | `s` | run one line, going *into* a function it calls |
| `finish` | | run until the current function returns, and show what it returned |
| `continue` | `c` | run on to the next breakpoint |
| `print x` | `p` | show a value or an expression |
| `info locals` | | show every local variable |
| `backtrace` | `bt` | show which functions called which, to get here |
| `watch x` | | stop whenever `x` changes |
| `quit` | `q` | leave gdb |

Pressing Enter on its own repeats the last command, so stepping through a loop is `next`, then Enter, Enter, Enter.

## Stopping only when it matters

A breakpoint inside a loop that runs a thousand times a second stops a thousand times a second. A **conditional breakpoint** stops only when a condition holds:

```text
(gdb) break 15 if tick == 3
(gdb) run
Breakpoint 1, main () at robot.cpp:15
15	        heading = turn(heading, rate, 0.1);
(gdb) info locals
tick = 3
heading = 515.66201561774142
rate = 45
```

After two ticks, the heading is already 515 degrees: the error is there from the first tick. In a real robot program, conditions like `if distance < 0.2` or `if state == 4` take you straight to the moment things go wrong.

## Where did it crash?

When a program crashes inside gdb, gdb stops at the crash, and `backtrace` shows the chain of calls that led there:

```text
(gdb) run
Program received signal SIGSEGV, Segmentation fault.
Robot::can_reverse (this=0x7fffffffd7c0) at crash.cpp:5
5	  return rear_->distance_m() > 0.4;
(gdb) backtrace
#0  Robot::can_reverse (this=0x7fffffffd7c0) at crash.cpp:5
#1  0x0000555555555201 in main () at crash.cpp:8
(gdb) print rear_
$1 = (const DistanceSensor *) 0x0
```

This is a cut-down version of lesson 4.2's robot, in a file `crash.cpp`, with its `nullptr` check removed and made with `nullptr` for the rear sensor. The crash is on line 5, in `can_reverse`, called from line 8 of `main`, and `print rear_` shows `0x0`: a null pointer. A crash that took hours to reproduce on the robot is explained in three commands. (The addresses differ on every computer and every run; the lines and names are what matter.)

On Linux, a crashed program can also leave a **core dump**, a snapshot of its memory at the moment of the crash, which gdb can open afterwards with `gdb ./robot core`. Robots in the field are often set up to keep core dumps for exactly this reason.

## Watch a variable

To find *who* changes a variable, stop whenever it changes:

```text
(gdb) break 14
(gdb) run
(gdb) watch heading
Hardware watchpoint 2: heading
(gdb) continue
Hardware watchpoint 2: heading

Old value = 0
New value = 257.83100780887071
main () at robot.cpp:14
14	    for (int tick = 1; tick <= 20; ++tick) {
```

The breakpoint on line 14 comes first, so that `heading` has been given its starting value of 0; a watchpoint set before that would fire first on the variable getting 0 from whatever was in memory. The watchpoint then fires just after the change, as the loop goes round: 257.8 degrees in one tick, where 4.5 were wanted. In a big program, where a value is changed somewhere among thousands of lines, a watchpoint finds the line in seconds. "Hardware" means the processor itself watches the memory, so the program runs at full speed until it fires.

## Sanitizers: bugs that do not show

Some bugs never print anything wrong, or only sometimes. Reading one past the end of a vector (lesson 2.1) usually returns some nearby number and carries on. GCC can build a program with checks added to every memory access and every risky operation, called **sanitizers**:

```cpp file scan.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<double> scan(360, 2.0);
    double total = 0.0;
    for (int i = 0; i <= 360; ++i) {
        total += scan[i];
    }
    std::cout << total / 360 << "\n";
}
```

```bash run fails
g++ -std=c++17 -g -fsanitize=address,undefined scan.cpp -o scan
./scan
```

Built normally, this prints a plausible average and nobody notices. Built with `-fsanitize=address`, it stops at the bad read:

```text
==220166==ERROR: AddressSanitizer: heap-buffer-overflow on address 0x51e000000bc0 ...
READ of size 8 at 0x51e000000bc0 thread T0
    #0 0x5a13fef08670 in main scan.cpp:8
```

A **heap-buffer-overflow** is a read past the end of a block on the heap (lesson 4.1), and `scan.cpp:8` is the line, `total += scan[i];`. The `<=` should be `<`.

`-fsanitize=undefined` catches undefined behaviour such as an `int` overflowing (lesson 1.4):

```cpp file ticks.cpp
#include <climits>
#include <iostream>

int main() {
    int ticks = INT_MAX;
    ticks += 1;
    std::cout << ticks << "\n";
}
```

```bash run
g++ -std=c++17 -g -fsanitize=undefined ticks.cpp -o ticks
./ticks 2>&1 | grep -o 'runtime error: .*'
```

```output
runtime error: signed integer overflow: 2147483647 + 1 cannot be represented in type 'int'
```

Sanitized programs run perhaps two to five times slower, so they are not for the robot itself. They are for development and for tests (lesson 6.2): build the tests with sanitizers, and a whole class of bugs is caught on the first run that reaches them, instead of months later in the field.

::: note Debuggers in an editor
Editors such as VS Code, CLion and Qt Creator have a debugger built in: click beside a line to set a breakpoint, and hover over a variable to see its value. Underneath, they run gdb (or its cousin, lldb) and send it these same commands. Knowing the commands means you can debug anywhere, including on a robot over a network connection, where there is no editor at all.
:::

::: warn Common mistakes at this stage
- **Debugging an optimised build.** Without `-g -O0`, variables are `<optimized out>` and lines jump about.
- **Stepping through everything.** `next` and `step` one line at a time through a big loop takes forever. Use a conditional breakpoint or a watchpoint to get to the moment that matters.
- **`step` into library code.** Stepping into `std::vector`'s functions shows the library's insides. Use `next` over them, or `finish` to come back out.
- **Treating the symptom.** The debugger shows where a value went wrong. Keep going back until you find *why*, as with the degrees here, before changing anything.
- **Shipping with sanitizers on, or testing with them off.** Off on the robot; on in tests.
:::

## Tasks

::: task 5 Fix it and prove it
Fix `turn` so the rate is converted to radians, rebuild with `-g -O0`, and use gdb to check that `heading_rad` grows by about 0.0785 each tick (4.5 degrees in radians). Then check the program prints 90.

::: solution
Change line 7 to `heading_rad += rate_deg_s * pi / 180.0 * dt_s;`. In gdb, `break turn`, `run`, `next`, `next`, `print heading_rad` gives about `0.0785398...` on the first call. The program then prints `after 2 s at 45 degrees a second: 90 degrees`. A fix is only finished once you have checked the number you expected.
:::
:::

::: task 5 A conditional stop
In lesson 1.8's battery loop (subtracting 0.05 V a minute from 12.6 V), set a breakpoint that stops only when the voltage goes below 11.1 V, and print the number of minutes at that moment.

::: solution
Compile the loop with `-g -O0`, find the line number of `volts -= 0.05;` with `list`, and use `break LINE if volts < 11.1`. When it stops, `print minutes`. This answers "how many minutes until it gets close?" without adding a single print line to the program.
:::
:::

::: task 4 Find the crash
Take lesson 4.2's `Robot` with two sensors, and make `main` create the robot with `nullptr` for the rear sensor. Remove the `nullptr` check from `can_reverse`, build with `-g -O0`, run it in gdb, and use `backtrace` and `print` to explain the crash.

::: solution
gdb stops with `SIGSEGV` on the line `return rear_->distance_m() > 0.4;`, and `print rear_` shows `0x0`. `backtrace` shows `can_reverse` called from `main`. The explanation is complete: a null pointer was followed. The fix is the check from lesson 4.2.
:::
:::

::: task 3 Sanitize a test
Build lesson 2.1's "find the bug" loop, `for (std::size_t i = 0; i <= scan.size(); ++i)`, with `-fsanitize=address`, and run it. What does the report say, and which line does it name?

::: solution
It reports a `heap-buffer-overflow`, a `READ of size 8`, and names the line with `scan[i]`. Without the sanitizer the program usually prints one extra rubbish number, or nothing odd at all; with it, the mistake cannot be missed.
:::
:::

## Check yourself

::: check
Q: Why build with `-g -O0` for debugging?
* `-g` records which code came from which line and where variables are; `-O0` stops the optimiser rearranging code
- They make the program run faster under the debugger
- gdb cannot open programs built without them
Why: An optimised build can still be debugged, but its variables and line order are hard to follow.

Q: What is the difference between `next` and `step`?
- None
* `next` runs over a function call; `step` goes into it
- `step` runs to the next breakpoint
Why: `step` when you suspect the function, `next` when you trust it.

Q: The program crashed in gdb. Which command shows how it got there?
- `print`
* `backtrace`
- `next`
Why: It lists the functions that called each other, down to the line that crashed.

Q: What does `-fsanitize=address` catch?
* Memory errors such as reading past the end of a vector, at the moment they happen
- Logic errors such as degrees used as radians
- Compile errors
Why: It checks every memory access while the program runs; logic errors still need a debugger or tests.
:::

## Key terms

| Term | Meaning |
|---|---|
| Debugger | A program that runs another and can stop it, step it and show its variables. |
| gdb | The GNU debugger, used with GCC. |
| `-g` | Builds with debug information: lines and variables. |
| Breakpoint | A place where the debugger stops the program. |
| Conditional breakpoint | A breakpoint that stops only when a condition holds. |
| Stepping | Running a program one line at a time. |
| Backtrace | The chain of function calls that led to the current line. |
| Watchpoint | Stops the program whenever a variable changes. |
| Core dump | A snapshot of a crashed program's memory, for debugging later. |
| Sanitizer | Checks built into a program to catch memory errors or undefined behaviour as they happen. |
