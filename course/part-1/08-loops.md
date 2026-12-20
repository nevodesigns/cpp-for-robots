title: Loops
minutes: 60
robot: Every robot runs the same few steps over and over, many times a second, for as long as it is switched on: read the sensors, decide, move a little, and go round again. This is called the control loop, and it is the heart of all robot software. This lesson teaches C++ to repeat.
can:
  - repeat code while a condition is true, with `while`
  - repeat code a set number of times, with `for`
  - keep asking until the input is good, with `do` ... `while`
  - read values until the input runs out
  - leave a loop early with `break`, or skip a round with `continue`
  - put one loop inside another
---

## Before you start

::: check
Q: What does `position_m += 0.5;` do?
- Sets `position_m` to 0.5
* Adds 0.5 to `position_m`
- Compares `position_m` with 0.5
Why: `+=` updates a variable in place (lesson 1.5). Loops use it all the time.
:::

## while

A `while` loop is an `if` that goes back to the top. It checks its condition; if the condition is true, it runs the block, then checks again, and so on until the condition is false.

Here the robot drives towards a target 2 m away. Each time round the loop is one tick of its control loop: it moves forward by its speed multiplied by the length of the tick.

```cpp run
#include <iostream>

int main() {
    double position_m = 0.0;
    const double target_m = 2.0;
    const double speed_mps = 0.5;
    const double dt_s = 1.0;      // the length of one tick of the loop
    int steps = 0;
    while (position_m < target_m) {
        position_m += speed_mps * dt_s;
        ++steps;
        std::cout << "step " << steps << ": at " << position_m << " m\n";
    }
    std::cout << "Arrived after " << steps << " steps\n";
}
```

```output
step 1: at 0.5 m
step 2: at 1 m
step 3: at 1.5 m
step 4: at 2 m
Arrived after 4 steps
```

Follow it through by hand once. At the start, `position_m` is 0, which is less than 2, so the block runs and it becomes 0.5. Back at the top, 0.5 is less than 2, so round again. After the fourth time it is 2, `2 < 2` is false, and the program carries on after the loop.

`dt` (read "delta t") is the usual name for the time one tick takes. `++steps` is `steps++` from lesson 1.5; written before the name, it does the same here.

## Stepping past the target

Change the speed to 0.3 and the target to 1.0. The positions are 0.3, 0.6 and 0.9, all still short of 1.0, so the loop runs a fourth time, and the robot ends at 1.2 m: 20 cm past where it was meant to stop.

::: scene steps
speed: 0.3
dt: 1
:::

This is not a bug in the loop. It is what any loop that moves in fixed steps does: it can only stop at the end of a step. The demo shows every step as a mark on the track. Make `dt` smaller and the steps get shorter, so the robot ends closer to the target, at the cost of going round the loop more often. Real robots run their control loops 50 to 1000 times a second for this reason, and slow down as they near the target.

## for

When a loop counts, `for` keeps the three parts of the counting together on one line: where the counter starts, the condition, and how it changes after each round.

```cpp run
#include <iostream>

int main() {
    for (int i = 1; i <= 3; ++i) {
        std::cout << "Driving to waypoint " << i << "\n";
    }
    std::cout << "Route done\n";
}
```

```output
Driving to waypoint 1
Driving to waypoint 2
Driving to waypoint 3
Route done
```

Read the first line as: make `int i = 1`; while `i <= 3`, run the block; after each round, `++i`. It does exactly what this `while` does, with the counter's parts spread out:

```cpp
int i = 1;
while (i <= 3) {
    std::cout << "Driving to waypoint " << i << "\n";
    ++i;
}
```

Use `for` when you know how many times to go round, and `while` when you go round until something happens.

In C++ counting usually starts at 0, for reasons Part 2 explains. `for (int i = 0; i < 3; ++i)` also runs 3 times, with `i` being 0, 1 and 2. Get used to the shape `i = 0; i < n`: it runs exactly `n` times.

## Asking until the answer is good

Lesson 1.7 asked again once after bad input. A loop can keep asking. `do` ... `while` runs its block first and checks the condition at the end, which is right for asking: you always have to ask at least once.

```cpp run
#include <iostream>

int main() {
    double target_m = 0.0;
    bool good = false;
    do {
        std::cout << "Distance to drive (m): ";
        std::cin >> target_m;
        if (std::cin.eof()) {
            return 1;                  // the input has run out: give up
        }
        good = !std::cin.fail() && target_m > 0;
        if (!good) {
            std::cin.clear();
            std::cin.ignore(1000, '\n');
            std::cout << "\nPlease type a distance above 0.\n";
        }
    } while (!good);
    std::cout << "\nDriving " << target_m << " m\n";
}
```

```input
five
-3
2.5
```

```output
Distance to drive (m): 
Please type a distance above 0.
Distance to drive (m): 
Please type a distance above 0.
Distance to drive (m): 
Driving 2.5 m
```

The loop checks two things: that a number was read at all, and that it makes sense for this robot. A negative distance is a number, but not a good one.

The `std::cin.eof()` check matters. "eof" means end of file: there is nothing left to read, because the person closed the input or, here, the "Typed in" box has run out. Without the check, a failed read at the end would clear, ignore nothing, fail again, and go round for ever. `return 1;` ends `main` early; a value other than 0 tells whoever started the program that it did not finish normally.

## Reading until the input runs out

A distance sensor gives a stream of readings. `std::cin >> reading` gives a value that counts as true when the read worked and false when it failed or the input ran out. So it can be a loop's condition:

```cpp run
#include <iostream>

int main() {
    double reading, total = 0.0;
    int count = 0;
    while (std::cin >> reading) {
        total += reading;
        ++count;
    }
    std::cout << count << " readings, average " << total / count << " m\n";
}
```

```input
0.82 0.79 0.85 0.80
```

```output
4 readings, average 0.815 m
```

This is the standard way to read "all of it" in C++. Add readings to the box and run it again.

## break and continue

`continue` skips the rest of this round and goes straight to the next. Distance sensors often report 0 or a negative number when they did not get an echo; those are not distances, and must not go into the average:

```cpp run
#include <iostream>

int main() {
    double reading, total = 0.0;
    int good = 0;
    while (std::cin >> reading) {
        if (reading <= 0.0) {
            continue;                  // no echo: not a real distance
        }
        total += reading;
        ++good;
    }
    std::cout << good << " good readings, average " << total / good << " m\n";
}
```

```input
0.82 0 0.79 -1 0.85
```

```output
3 good readings, average 0.82 m
```

`break` leaves the loop at once. Here the robot looks through its readings for the first one that is too close, and stops looking when it finds one:

```cpp run
#include <iostream>

int main() {
    double reading = 0.0;
    int n = 0;
    bool found = false;
    while (std::cin >> reading) {
        ++n;
        if (reading < 0.5) {
            found = true;
            break;
        }
    }
    if (found) {
        std::cout << "Obstacle within 0.5 m at reading " << n << "\n";
    } else {
        std::cout << "Path clear in all " << n << " readings\n";
    }
}
```

```input
1.9 1.4 0.9 0.45 0.3
```

```output
Obstacle within 0.5 m at reading 4
```

## A loop inside a loop

A robot's map is often a grid of squares, each either free or blocked. Going over every square takes two loops, one for the rows and one inside it for the columns:

```cpp run
#include <iostream>

int main() {
    const int rows = 3, cols = 6;
    for (int r = 0; r < rows; ++r) {
        for (int c = 0; c < cols; ++c) {
            if (r == 1 && c >= 2 && c <= 3) {
                std::cout << '#';      // a box in the way
            } else {
                std::cout << '.';      // free floor
            }
        }
        std::cout << "\n";
    }
}
```

```output
......
..##..
......
```

For each value of `r`, the inner loop runs all the way through `c` from 0 to 5. So the inner block runs 3 times 6, 18 times. Part 2 stores maps like this one in memory instead of just printing them.

::: warn Common mistakes at this stage
- **A loop that never ends.** If nothing inside the loop can make its condition false, it runs for ever. Check that something in the block moves towards the end. In a terminal, Ctrl+C stops a runaway program.
- **Off by one.** `i <= n` from 0 runs `n + 1` times. Decide whether you mean `<` or `<=`, and check the first and last rounds by hand.
- **A `double` as a counter.** `for (double t = 0.0; t != 1.0; t += 0.1)` never ends, because adding 0.1 ten times does not give exactly 1.0 (lesson 1.4). Count with an `int` and work the `double` out from it: `double t = i * 0.1;`.
- **A semicolon after the condition.** `while (position_m < target_m);` is a loop with an empty body, and runs for ever.
- **Dividing by a count that can be 0.** If no readings came in, `total / count` divides by zero. Check `count > 0` first.
:::

## Tasks

::: task 5 Countdown
Print a countdown before the robot moves: `3`, `2`, `1`, then `Go`, each on its own line. Use a `for` loop that counts down.

::: solution
```cpp
#include <iostream>

int main() {
    for (int i = 3; i >= 1; --i) {
        std::cout << i << "\n";
    }
    std::cout << "Go\n";
}
```

`--i` takes one away each round. The loop stops when `i` reaches 0, because `0 >= 1` is false.
:::
:::

::: task 5 Battery drain
The battery starts at 12.6 V and loses 0.05 V for each minute of driving. With a `while` loop, work out how many whole minutes the robot can drive before the battery falls below 11.0 V, and print it.

::: solution
```cpp
#include <iostream>

int main() {
    double volts = 12.6;
    int minutes = 0;
    while (volts - 0.05 >= 11.0) {
        volts -= 0.05;
        ++minutes;
    }
    std::cout << "It can drive " << minutes << " minutes\n";
}
```

It prints 31. On paper the answer is 32: 1.6 V at 0.05 V a minute. But 0.05 cannot be stored exactly in a `double` (lesson 1.4), and after 31 subtractions `volts` is a hair under 11.05, so taking one more 0.05 would put it a hair under 11.0, and the loop stops. When a count must be exact, work in whole numbers: the drop is 160 hundredths of a volt, at 5 a minute, and 160 / 5 is 32.
:::
:::

::: task 4 The slowest lap
Read lap times in seconds until the input runs out, and print the slowest one and how many laps there were. For `41.2 39.8 44.5 40.1` it should print 44.5 and 4.

::: solution
```cpp
#include <iostream>

int main() {
    double lap, slowest = 0.0;
    int laps = 0;
    while (std::cin >> lap) {
        if (lap > slowest) {
            slowest = lap;
        }
        ++laps;
    }
    std::cout << laps << " laps, slowest " << slowest << " s\n";
}
```

`slowest` starts at 0 so that any real lap time beats it.
:::
:::

::: task 4 A bigger map
Print a 5 by 8 grid that is `#` all round the edge (the walls of a room) and `.` inside.

::: solution
```cpp
#include <iostream>

int main() {
    const int rows = 5, cols = 8;
    for (int r = 0; r < rows; ++r) {
        for (int c = 0; c < cols; ++c) {
            bool edge = r == 0 || r == rows - 1 || c == 0 || c == cols - 1;
            std::cout << (edge ? '#' : '.');
        }
        std::cout << "\n";
    }
}
```

`edge ? '#' : '.'` is a short `if`: it gives `'#'` when `edge` is true and `'.'` when it is false. It is called the conditional operator.
:::
:::

::: task 3 Find the bug
This should print the even numbers from 0 to 10, but it never stops. Why, and how do you fix it?

```cpp
int i = 0;
while (i != 11) {
    std::cout << i << "\n";
    i += 2;
}
```

::: solution
`i` goes 0, 2, 4, 6, 8, 10, 12 and so on: it is never exactly 11, so `i != 11` is always true. Use `i <= 10` instead. A condition with `<` or `<=` stops even if a step jumps over the end.
:::
:::

## Check yourself

::: check
Q: How many times does `for (int i = 0; i < 5; ++i)` run its block?
- 4
* 5
- 6
Why: `i` takes the values 0, 1, 2, 3 and 4. When it reaches 5, `5 < 5` is false.

Q: Which loop always runs its block at least once?
- `while`
- `for`
* `do` ... `while`
Why: It checks its condition at the end, after the block has run.

Q: Inside a loop, what does `continue` do?
- Leaves the loop
* Skips the rest of this round and starts the next one
- Starts the loop again from its first round
Why: `break` leaves the loop; `continue` only skips the rest of the current round.

Q: A robot moves 0.3 m each round of `while (position_m < 1.0)`, starting at 0. Where does it stop?
- 0.9 m
- 1.0 m
* 1.2 m
Why: At 0.9 the condition is still true, so it takes one more step. A loop in fixed steps can only stop at the end of a step.

Q: What does `while (std::cin >> reading)` do?
* Reads values one at a time until a read fails or the input runs out
- Reads one value and stops
- Waits for ever
Why: The read itself counts as true when it worked and false when it did not.
:::

## Key terms

| Term | Meaning |
|---|---|
| Loop | Code that runs again and again while a condition holds. |
| `while` | Checks its condition, runs its block, and goes back to check again. |
| `for` | A loop with its start, condition and step written together. |
| `do` ... `while` | A loop that checks its condition after the block, so it always runs once. |
| Control loop | A robot's loop of reading sensors, deciding and acting, many times a second. |
| `dt` | The time one round of a control loop takes. |
| `break` | Leaves the loop at once. |
| `continue` | Skips to the next round. |
| End of file | There is nothing more to read; `std::cin.eof()` reports it. |
| Off-by-one error | A loop that runs one round too many or too few. |
| Nested loop | A loop inside another loop. |
