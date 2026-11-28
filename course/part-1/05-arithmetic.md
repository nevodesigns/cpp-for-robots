title: Arithmetic
minutes: 55
robot: The robot is somewhere in a room and its charging dock is somewhere else. To decide whether it has the battery to get home, it has to work out how far away the dock is. That is arithmetic, and C++ has to be told it in exactly the right order.
can:
  - use `+`, `-`, `*`, `/` and `%`, and say in which order C++ applies them
  - get a fraction out of a division of whole numbers
  - update a variable with `+=`, `-=` and `++`
  - use `std::sqrt`, `std::pow` and the other functions in `<cmath>`
  - convert between degrees and radians
---

## Before you start

::: check
Q: In lesson 1.4, what was `7 / 2` when both numbers are whole?
- 3.5
* 3
- 4
Why: Dividing two `int`s gives an `int`, and the fraction is dropped. This lesson shows how to keep it.
:::

## The five operators

C++ has five operators for arithmetic:

| Operator | Means | Example | Result |
|---|---|---|---|
| `+` | add | `12.6 + 0.4` | `13` |
| `-` | subtract | `12.6 - 0.4` | `12.2` |
| `*` | multiply | `0.5 * 8.0` | `4` |
| `/` | divide | `9.0 / 4.0` | `2.25` |
| `%` | remainder after dividing (whole numbers only) | `2560 % 1024` | `512` |

The first four you know. The fifth, `%`, is read "modulo" or just "mod", and gives what is left over after a whole-number division. 2560 ticks is 2 full turns of 1024, with 512 left over, so `2560 % 1024` is 512: the encoder is halfway round its third turn.

```cpp run
#include <iostream>

int main() {
    int ticks = 2560;
    int ticks_per_turn = 1024;
    std::cout << "Full turns: " << ticks / ticks_per_turn << "\n";
    std::cout << "Ticks into this turn: " << ticks % ticks_per_turn << "\n";
}
```

```output
Full turns: 2
Ticks into this turn: 512
```

Division and remainder go together: the first says how many whole turns, the second says how far into the next one.

## Which part is worked out first

C++ follows the same order as school maths: multiplication, division and remainder before addition and subtraction. Inside an expression of the same rank, it works from left to right. Brackets override all of it.

```cpp run
#include <iostream>

int main() {
    std::cout << 2 + 3 * 4 << "\n";
    std::cout << (2 + 3) * 4 << "\n";
    std::cout << 20 / 2 * 5 << "\n";
}
```

```output
14
20
50
```

`2 + 3 * 4` is 14, because the multiplication comes first. `20 / 2 * 5` is 50, not 2: same rank, so left to right, 20 divided by 2 is 10, times 5 is 50. When an expression is not obvious at a glance, add brackets even where C++ would not need them. The next reader, and you next month, will thank you.

## Keeping the fraction

When at least one side of a division is a `double`, the division is done in `double` and keeps its fraction. If both values are in `int` variables, convert one of them on purpose:

```cpp run
#include <iostream>

int main() {
    int ticks = 2560;
    int ticks_per_turn = 1024;
    double turns = static_cast<double>(ticks) / ticks_per_turn;
    std::cout << "Turns: " << turns << "\n";
}
```

```output
Turns: 2.5
```

The conversion has to happen *before* the division. This is a common mistake:

```cpp
double turns = static_cast<double>(ticks / ticks_per_turn);   // 2, not 2.5
```

Here `ticks / ticks_per_turn` is worked out first, in `int`, giving 2. Turning 2 into a `double` afterwards gives 2.0: the half turn was already gone.

## Changing a variable in place

Robot code is full of values that are updated a little at a time: a distance that grows, a battery that drains, a count that goes up by one. C++ has short forms for these:

| Short form | Means |
|---|---|
| `distance += 0.5;` | `distance = distance + 0.5;` |
| `battery -= 0.2;` | `battery = battery - 0.2;` |
| `speed *= 0.9;` | `speed = speed * 0.9;` |
| `count++;` | `count = count + 1;` |
| `count--;` | `count = count - 1;` |

```cpp run
#include <iostream>

int main() {
    double distance_m = 0.0;
    int legs_driven = 0;
    distance_m += 2.5;
    legs_driven++;
    distance_m += 1.75;
    legs_driven++;
    std::cout << legs_driven << " legs, " << distance_m << " m\n";
}
```

```output
2 legs, 4.25 m
```

## The functions in `<cmath>`

For more than the five operators, C++ has a library of maths functions. Include `<cmath>` and you have, among others:

| Function | Gives |
|---|---|
| `std::sqrt(x)` | the square root of x |
| `std::pow(x, y)` | x to the power y |
| `std::abs(x)` | x without its sign: `std::abs(-3.2)` is 3.2 |
| `std::sin(a)`, `std::cos(a)` | the sine and cosine of an angle **in radians** |
| `std::atan2(y, x)` | the angle of the direction (x, y), in radians |
| `std::hypot(x, y)` | the square root of x squared plus y squared |

## How far is the dock?

The robot is at x = 1.0, y = 0.5 (in metres, on a map of the room). The dock is at x = 4.0, y = 4.5. The straight-line distance between them comes from Pythagoras: the difference in x, squared, plus the difference in y, squared, then the square root of that.

::: scene dock
rx: 1.0
ry: 0.5
:::

```cpp run
#include <cmath>
#include <iostream>

int main() {
    double robot_x = 1.0, robot_y = 0.5;
    double dock_x = 4.0, dock_y = 4.5;
    double dx = dock_x - robot_x;
    double dy = dock_y - robot_y;
    double distance = std::sqrt(dx * dx + dy * dy);
    std::cout << "Distance to the dock: " << distance << " m\n";
}
```

```output
Distance to the dock: 5 m
```

A 3 by 4 triangle, so 5 metres. `dx * dx` is written instead of `std::pow(dx, 2)` because it is simpler and exact; `std::pow` is for powers that are not small whole numbers. `std::hypot(dx, dy)` does the whole calculation in one call, and is a little more careful with very large or very small numbers.

## Angles: degrees and radians

People measure angles in degrees: a full turn is 360. C++'s maths functions measure them in **radians**: a full turn is 2 times pi, about 6.283. Mixing them up is one of the most common bugs in robot code, because the program runs and simply gives the wrong answer.

To convert, multiply by pi over 180 one way, or 180 over pi the other:

```cpp run
#include <cmath>
#include <iostream>

int main() {
    const double pi = 3.14159265358979;
    double heading_deg = 90.0;
    double heading_rad = heading_deg * pi / 180.0;
    std::cout << "90 degrees is " << heading_rad << " radians\n";
    std::cout << "cos(90 degrees) = " << std::cos(heading_rad) << "\n";
    std::cout << "cos(90), wrongly in radians = " << std::cos(90.0) << "\n";
}
```

```output
90 degrees is 1.5708 radians
cos(90 degrees) = 1.61554e-15
cos(90), wrongly in radians = -0.448074
```

The second line is the right answer, zero, shown as a number so tiny it is zero in all but name. `1.61554e-15` means 1.6 times ten to the minus 15, that is 0.0000000000000016. It is not exactly zero because the `pi` written in the program stops after 15 digits, so the angle is a hair short of a true right angle. The third line gives the cosine of 90 *radians*, which is about 14 full turns plus a bit, and is nothing to do with a right angle. Put the unit in the variable's name, `heading_deg` or `heading_rad`, and this mistake becomes visible.

::: note Which way is the dock?
`std::atan2(dy, dx)` gives the direction from the robot to the dock, in radians, measured from the x axis. Note the order, y first. For the dock above, `std::atan2(4.0, 3.0)` is 0.927 radians, about 53 degrees. Lesson 1.9 turns this into a function the robot can call.
:::

::: warn Common mistakes at this stage
- **Forgetting the order of operations.** `a + b / 2` is not the average of a and b; `(a + b) / 2` is.
- **Converting after the division.** `static_cast<double>(a / b)` keeps the `int` answer. Convert one side first.
- **Degrees given to `std::sin` or `std::cos`.** They expect radians.
- **`%` on a `double`.** `%` only works on whole numbers. For a `double`, `<cmath>` has `std::fmod`.
- **Forgetting `#include <cmath>`.** The compiler says it does not know `sqrt`.
:::

## Tasks

::: task 5 Distance to the dock
The robot is at (2.0, 1.0) and the dock at (7.0, 13.0). Print the distance between them. You should get 13.

::: solution
```cpp
#include <cmath>
#include <iostream>

int main() {
    double dx = 7.0 - 2.0;
    double dy = 13.0 - 1.0;
    std::cout << "Distance: " << std::sqrt(dx * dx + dy * dy) << " m\n";
}
```

5 and 12 are the two shorter sides of a 5-12-13 triangle. `std::hypot(dx, dy)` gives the same answer in one call.
:::
:::

::: task 5 Turns and the rest
An encoder has 2048 ticks per turn and has counted 9000 ticks. Print how many full turns that is, how many ticks into the next turn it is, and the exact number of turns as a `double`.

::: solution
```cpp
#include <iostream>

int main() {
    int ticks = 9000;
    int ticks_per_turn = 2048;
    std::cout << "Full turns: " << ticks / ticks_per_turn << "\n";
    std::cout << "Ticks into the next: " << ticks % ticks_per_turn << "\n";
    std::cout << "Exact turns: " << static_cast<double>(ticks) / ticks_per_turn << "\n";
}
```

It prints 4 full turns, 808 ticks into the next, and 4.39453 turns. Check: 4 times 2048 is 8192, and 8192 plus 808 is 9000.
:::
:::

::: task 4 The battery on a trip
The battery starts at 12.6 V. Each metre driven costs 0.004 V. The robot drives legs of 120 m, 85 m and 210 m. Use `-=` to update the battery after each leg, and print it at the end.

::: solution
```cpp
#include <iostream>

int main() {
    double battery_volts = 12.6;
    const double volts_per_metre = 0.004;
    battery_volts -= 120.0 * volts_per_metre;
    battery_volts -= 85.0 * volts_per_metre;
    battery_volts -= 210.0 * volts_per_metre;
    std::cout << "Battery: " << battery_volts << " V\n";
}
```

It prints 10.94 V: 415 m at 0.004 V a metre is 1.66 V. (A real battery's voltage does not fall in a straight line, but this is a fair first model.)
:::
:::

::: task 4 Fix the average
This is meant to print the average of two battery readings, 12.4 and 12.0, which is 12.2. What does it print, and how do you fix it?

```cpp
double a = 12.4, b = 12.0;
std::cout << a + b / 2 << "\n";
```

::: solution
It prints 18.4: the division happens first, so it is 12.4 plus 6.0. Brackets fix it: `(a + b) / 2`.
:::
:::

::: task 3 Degrees in, sine out
A robot arm's joint is at 30 degrees. Print the sine of that angle, which should be 0.5. Then print what you get if you forget to convert, and explain the difference.

::: solution
```cpp
#include <cmath>
#include <iostream>

int main() {
    const double pi = 3.14159265358979;
    double joint_deg = 30.0;
    std::cout << std::sin(joint_deg * pi / 180.0) << "\n";
    std::cout << std::sin(joint_deg) << "\n";
}
```

The first line prints 0.5. The second prints about -0.988, the sine of 30 *radians*, which is almost five full turns. Nothing warns you, which is why the unit belongs in the variable's name.
:::
:::

## Check yourself

::: check
Q: What is `14 % 4`?
- 3.5
- 3
* 2
Why: 14 divided by 4 is 3 whole times (12), with 2 left over. `%` gives the remainder.

Q: What does `2 + 6 / 2 * 3` give?
- 12
* 11
- 1
Why: Division and multiplication come first, left to right: 6 / 2 is 3, times 3 is 9, plus 2 is 11.

Q: `int a = 5, b = 2;` Which gives 2.5?
- `static_cast<double>(a / b)`
* `static_cast<double>(a) / b`
- `a / b`
Why: The conversion must happen before the division. In the first, `a / b` is worked out in `int` first, giving 2.

Q: A heading of 180 degrees is given straight to `std::cos`. What is wrong?
* `std::cos` expects radians, so it works out the cosine of 180 radians, not of a half turn
- Nothing, `std::cos` accepts degrees
- `std::cos` only works on whole numbers
Why: All of `<cmath>`'s angle functions use radians. Convert with `deg * pi / 180.0`.
:::

## Key terms

| Term | Meaning |
|---|---|
| Operator | A symbol for an operation, such as `+` or `%`. |
| Modulo, `%` | The remainder after a whole-number division. |
| Precedence | The order in which operators are applied: `*`, `/`, `%` before `+` and `-`. |
| Compound assignment | A short form such as `+=` that updates a variable in place. |
| `++` | Add one to a variable. |
| `<cmath>` | The library of maths functions: `std::sqrt`, `std::sin`, `std::atan2` and more. |
| Radian | The unit `<cmath>` uses for angles; a full turn is 2 pi radians. |
