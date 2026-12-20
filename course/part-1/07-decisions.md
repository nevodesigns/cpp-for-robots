title: Decisions
minutes: 60
robot: The robot drives towards a wall. Its distance sensor reports how far away the wall is, many times a second. If the wall is far, keep going; if it is getting close, slow down; if it is too close, stop. A program that cannot choose between those cannot drive safely, and this lesson teaches it to choose.
can:
  - run code only when a condition is true, with `if` and `else`
  - compare values with `<`, `<=`, `>`, `>=`, `==` and `!=`
  - combine conditions with `&&`, `||` and `!`
  - choose between several cases with `else if` and `switch`
  - compare two `double`s safely
  - notice when a read from `std::cin` failed, and ask again
---

## Before you start

::: check
Q: What does `std::cout << std::boolalpha << (3 < 5);` print?
* `true`
- `1`
- `3 < 5`
Why: A comparison gives a `bool`, met in lesson 1.4. `std::boolalpha` prints it as a word.
:::

## if

An `if` runs a block of code only when a condition is true:

```cpp run
#include <iostream>

int main() {
    double obstacle_m = 0.3;
    const double stop_m = 0.5;
    if (obstacle_m < stop_m) {
        std::cout << "Too close: stop\n";
    }
    std::cout << "Check done\n";
}
```

```output
Too close: stop
Check done
```

The condition goes in round brackets after `if`. The code to run goes in curly braces. When the condition is false, the whole block is skipped and the program carries on after the closing brace. Change `0.3` to `2.0` and run it: only `Check done` is printed.

## else

`else` gives the code to run when the condition is false. Exactly one of the two blocks runs, never both and never neither:

```cpp run
#include <iostream>

int main() {
    double obstacle_m = 2.0;
    const double stop_m = 0.5;
    if (obstacle_m < stop_m) {
        std::cout << "Stop\n";
    } else {
        std::cout << "Path clear: drive\n";
    }
}
```

```output
Path clear: drive
```

## Comparing values

A condition is anything that gives a `bool`. The comparisons are:

| Operator | Means | `2 ? 3` gives |
|---|---|---|
| `<` | less than | `true` |
| `<=` | less than or equal to | `true` |
| `>` | greater than | `false` |
| `>=` | greater than or equal to | `false` |
| `==` | equal to | `false` |
| `!=` | not equal to | `true` |

Note the double `==`. A single `=` stores a value; `==` asks whether two values are equal. Mixing them up is the most famous mistake in C and C++, and has its own section below.

## More than two cases: else if

The robot needs three behaviours: stop, slow down, or drive. An `else if` adds another condition, checked only if the ones before it were false. C++ checks them from the top and runs the **first** block whose condition is true:

::: scene obstacle
distance: 1.2
:::

```cpp run
#include <iostream>

int main() {
    const double stop_m = 0.5;
    const double slow_m = 1.5;
    double obstacle_m = 0.0;
    std::cout << "Distance to the wall (m): ";
    std::cin >> obstacle_m;
    std::cout << "\n";
    if (obstacle_m < stop_m) {
        std::cout << "Stop\n";
    } else if (obstacle_m < slow_m) {
        std::cout << "Slow down\n";
    } else {
        std::cout << "Drive at full speed\n";
    }
}
```

```input
1.2
```

```output
Distance to the wall (m): 
Slow down
```

Try `0.3`, `1.2` and `4` in the "Typed in" box. The order matters. At 0.3 m both `obstacle_m < stop_m` and `obstacle_m < slow_m` are true, but the first one wins, so the robot stops rather than slowing. If you swapped the two conditions, it would slow down at 0.3 m, and hit the wall.

The demo above runs exactly this chain. Move the robot with the slider and watch which branch is taken.

## Combining conditions

Often one condition is not enough. The robot should drive only if the path is clear **and** the battery is healthy:

| Operator | Read as | True when |
|---|---|---|
| `a && b` | a and b | both are true |
| `a \|\| b` | a or b | at least one is true |
| `!a` | not a | a is false |

```cpp run
#include <iostream>

int main() {
    double obstacle_m = 3.0;
    double battery_volts = 10.8;
    bool emergency_stop = false;
    if (obstacle_m > 0.5 && battery_volts > 11.0 && !emergency_stop) {
        std::cout << "Drive\n";
    } else {
        std::cout << "Stay put\n";
    }
    if (battery_volts < 11.0 || emergency_stop) {
        std::cout << "Tell the operator\n";
    }
}
```

```output
Stay put
Tell the operator
```

The path is clear, but the battery is low, so `&&` gives false. `&&` binds more tightly than `||`, as `*` binds more tightly than `+`; when a condition mixes them, add brackets so nobody has to remember that.

C++ also stops as soon as it knows the answer. In `a && b`, if `a` is false, `b` is never even looked at, because the result is already false. This is called **short-circuit evaluation**, and later lessons use it to check that something exists before using it.

## = is not ==

```cpp run
#include <iostream>

int main() {
    int mode = 0;
    if (mode = 2) {
        std::cout << "Mode 2: following the wall\n";
    }
    std::cout << "mode is now " << mode << "\n";
}
```

```output
Mode 2: following the wall
mode is now 2
```

`mode = 2` is not a question. It *stores* 2 in `mode`, and the result of that, 2, counts as true (any number other than 0 does). So the block runs whatever `mode` was, and `mode` has been changed. The program compiles. Press Run and look at the warning: GCC says "suggest parentheses around assignment used as truth value". Read every warning; this one is nearly always a bug. The fix is `if (mode == 2)`.

## Comparing doubles

Lesson 1.4 showed that `0.1 + 0.2` is not exactly `0.3` in a `double`. So `==` on two `double`s that were worked out differently can be false when they are equal for every practical purpose:

```cpp run
#include <cmath>
#include <iostream>

int main() {
    double travelled_m = 0.1 + 0.2;
    double target_m = 0.3;
    std::cout << std::boolalpha;
    std::cout << "Equal with ==: " << (travelled_m == target_m) << "\n";
    std::cout << "Close enough: " << (std::abs(travelled_m - target_m) < 1e-9) << "\n";
}
```

```output
Equal with ==: false
Close enough: true
```

Instead of asking "are they equal?", ask "is the difference smaller than an amount that does not matter?". The amount is called a **tolerance**. `1e-9` is 0.000000001; for a robot's position, a millimetre (`0.001`) is often the right tolerance, because no sensor measures finer than that.

## switch

When one value picks between several fixed cases, `switch` says it more plainly than a chain of `else if`. Here the operator drives the robot from the keyboard with one letter:

```cpp run
#include <iostream>

int main() {
    char command = ' ';
    std::cin >> command;
    switch (command) {
        case 'f':
            std::cout << "Forward\n";
            break;
        case 'b':
            std::cout << "Back\n";
            break;
        case 'l':
        case 'r':
            std::cout << "Turn\n";
            break;
        case 's':
            std::cout << "Stop\n";
            break;
        default:
            std::cout << "Unknown command, stopping to be safe\n";
            break;
    }
}
```

```input
r
```

```output
Turn
```

C++ jumps to the `case` that matches and runs from there until it reaches a `break`. `case 'l':` has no code and no `break`, so `l` falls through to the code below it, which is shared with `r`. `default` catches everything else; a robot should always have one, and it should do the safe thing.

`switch` works on whole-number types and `char`, not on `double` or `std::string`.

::: warn A missing break
Forget the `break` after `"Forward\n"` and an `f` prints `Forward` **and** `Back`: it runs on into the next case. GCC can warn about this with `-Wimplicit-fallthrough`. Give every case its own `break` unless falling through is the point.
:::

## Where a variable lives

A variable made inside a pair of braces exists only inside them. This part of a program is called the variable's **scope**:

```cpp run fails
#include <iostream>

int main() {
    double obstacle_m = 0.3;
    if (obstacle_m < 0.5) {
        double brake_force = 0.8;
    }
    std::cout << brake_force << "\n";
}
```

The compiler says `brake_force` was not declared, because by the last line it no longer exists. If a value is needed after the `if`, make the variable before it.

## Asking again after bad input

Lesson 1.6 ended with a problem: if the operator types `five`, `std::cin` fails, the distance is 0, and every later read does nothing. Now the program can notice and do something about it:

```cpp run
#include <iostream>

int main() {
    double target_m = 0.0;
    std::cout << "Distance to drive (m): ";
    std::cin >> target_m;
    if (std::cin.fail()) {
        std::cin.clear();              // leave the failed state
        std::cin.ignore(1000, '\n');   // throw away the rest of the bad line
        std::cout << "\nThat was not a number. Try again: ";
        std::cin >> target_m;
    }
    if (std::cin.fail()) {
        std::cout << "\nStill not a number. Not driving.\n";
    } else {
        std::cout << "\nDriving " << target_m << " m\n";
    }
}
```

```input
five
2.5
```

```output
Distance to drive (m): 
That was not a number. Try again: 
Driving 2.5 m
```

Two steps are needed before reading again. `std::cin.clear()` takes `std::cin` out of its failed state, so reads work again. But `five` is still waiting, so `std::cin.ignore(1000, '\n')` throws away up to 1000 characters, stopping after the Enter. Then the program asks once more.

It asks only once. To keep asking until the answer is a number, the program needs to repeat itself, which is the next lesson.

::: warn Common mistakes at this stage
- **`=` in a condition.** `if (x = 5)` stores 5 and is always true. Use `==`.
- **A semicolon after the condition.** `if (obstacle_m < 0.5);` ends the `if` right there, with an empty body; the block below then always runs.
- **The wrong order in an `else if` chain.** The first true condition wins, so put the most urgent case first.
- **`==` on `double`s.** Compare the difference against a tolerance.
- **A missing `break` in a `switch`.**
- **Leaving out the braces.** Without `{ }`, only the one next statement belongs to the `if`. Always write the braces, even for one line.
:::

## Tasks

::: task 5 Stop, slow or drive
Write the stop, slow or drive program yourself without looking, with stop at 0.4 m and slow at 1.2 m. Test it with distances of 0.2, 0.4, 0.9 and 5. What does it do at exactly 0.4, and is that what you want?

::: solution
```cpp
#include <iostream>

int main() {
    const double stop_m = 0.4;
    const double slow_m = 1.2;
    double obstacle_m = 0.0;
    std::cin >> obstacle_m;
    if (obstacle_m <= stop_m) {
        std::cout << "Stop\n";
    } else if (obstacle_m <= slow_m) {
        std::cout << "Slow down\n";
    } else {
        std::cout << "Drive\n";
    }
}
```

With `<`, a reading of exactly 0.4 m would be "Slow down"; with `<=` it is "Stop". At a boundary, choose the safer side, which is `<=` here.
:::
:::

::: task 4 Battery levels
Read a battery voltage. Print `Full` above 12.4 V, `OK` from 11.5 V up to 12.4 V, `Low: head home` from 11.0 V up to 11.5 V, and `Critical: stop now` below 11.0 V.

::: solution
```cpp
#include <iostream>

int main() {
    double volts = 0.0;
    std::cin >> volts;
    if (volts > 12.4) {
        std::cout << "Full\n";
    } else if (volts >= 11.5) {
        std::cout << "OK\n";
    } else if (volts >= 11.0) {
        std::cout << "Low: head home\n";
    } else {
        std::cout << "Critical: stop now\n";
    }
}
```

Each `else if` only has to check the lower bound: the upper one was already ruled out by the condition before it.
:::
:::

::: task 4 Safe to drive
Read three values: the obstacle distance, the battery voltage, and whether the emergency stop is pressed (`1` or `0`, read into an `int`). Print `Drive` only if the obstacle is more than 0.5 m away, the battery is above 11 V and the emergency stop is not pressed. Otherwise print each reason it may not drive.

::: solution
```cpp
#include <iostream>

int main() {
    double obstacle_m = 0.0, volts = 0.0;
    int estop = 0;
    std::cin >> obstacle_m >> volts >> estop;
    if (obstacle_m > 0.5 && volts > 11.0 && estop == 0) {
        std::cout << "Drive\n";
    } else {
        if (obstacle_m <= 0.5) {
            std::cout << "Obstacle too close\n";
        }
        if (volts <= 11.0) {
            std::cout << "Battery low\n";
        }
        if (estop != 0) {
            std::cout << "Emergency stop pressed\n";
        }
    }
}
```

The reasons are separate `if`s, not an `else if` chain, because more than one can be true at once and the operator should hear about all of them.
:::
:::

::: task 3 More keys
Extend the `switch` so that `F` and `f` both mean forward, `B` and `b` both mean back, and `q` prints `Quitting`.

::: solution
Add `case 'F':` straight above `case 'f':`, and `case 'B':` above `case 'b':`, so the capitals fall through to the same code. Then add before `default`:

```cpp
case 'q':
    std::cout << "Quitting\n";
    break;
```
:::
:::

## Check yourself

::: check
Q: `obstacle_m` is 0.3. The chain checks `obstacle_m < 1.5` first and `obstacle_m < 0.5` second. What happens?
- It stops
* It slows down
- Both blocks run
Why: The first true condition wins, and `0.3 < 1.5` is true. The most urgent case has to come first.

Q: Which is true when the battery is above 11 V and the emergency stop is not pressed?
* `volts > 11.0 && !estop`
- `volts > 11.0 || !estop`
- `!(volts > 11.0) && estop`
Why: `&&` needs both; `!estop` is true when `estop` is false.

Q: What is wrong with `if (count = 0)`?
- Nothing
- It does not compile
* It stores 0 in `count`, and the condition is always false
Why: A single `=` stores a value. The result, 0, counts as false. The comparison is `==`.

Q: How should two `double`s `a` and `b` be compared for equality?
- `a == b`
* `std::abs(a - b) < tolerance`
- `a = b`
Why: Small rounding errors make `==` unreliable for values that were worked out differently.

Q: In a `switch`, what happens after the matching case's code if there is no `break`?
- The switch ends
* The next case's code runs too
- The program stops with an error
Why: It falls through into the cases below until it meets a `break` or the end.
:::

## Key terms

| Term | Meaning |
|---|---|
| Condition | An expression that gives a `bool`, such as `obstacle_m < 0.5`. |
| `if` / `else` | Run one block when a condition is true, the other when it is false. |
| `else if` | A further condition, checked only if the ones before it were false. |
| Comparison operator | `<`, `<=`, `>`, `>=`, `==` or `!=`. |
| Logical operator | `&&` (and), `\|\|` (or), `!` (not). |
| Short-circuit evaluation | `&&` and `\|\|` stop as soon as the answer is known. |
| Tolerance | How large a difference can be and still count as equal. |
| `switch` | Chooses a block by matching one value against fixed cases. |
| Scope | The part of a program where a variable exists: inside the braces it was made in. |
