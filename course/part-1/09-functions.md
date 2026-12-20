title: Functions
minutes: 60
robot: By now the same few calculations keep coming back: degrees to radians, encoder ticks to metres, the distance and direction to a point on the map. Copying them out each time is slow, and a mistake in one copy is easy to miss. A function gives a calculation a name, so it is written once, checked once, and used everywhere.
can:
  - write a function that takes values and gives one back
  - write a `void` function that does a job and gives nothing back
  - call a function and use the value it returns
  - explain why changing a parameter does not change the caller's variable, and use `&` when it should
  - declare a function before `main` and define it after
---

## Before you start

::: check
Q: You have already called functions. Which of these is a function call?
- `double x = 2.0;`
* `std::sqrt(x)`
- `#include <cmath>`
Why: `std::sqrt` is a function in `<cmath>`. You give it a value in brackets and it gives one back. Now you will write your own.
:::

## Your first function

```cpp run
#include <iostream>

const double pi = 3.14159265358979;

double deg_to_rad(double deg) {
    return deg * pi / 180.0;
}

int main() {
    std::cout << deg_to_rad(90.0) << "\n";
    std::cout << deg_to_rad(45.0) << "\n";
    std::cout << deg_to_rad(180.0) << "\n";
}
```

```output
1.5708
0.785398
3.14159
```

The first line of the function says everything about how to use it:

```text
double      deg_to_rad   (double deg)
the type    its name     what it takes: one double, called deg inside the function
it gives
```

The body, in braces, does the work. `return` gives a value back and ends the function there.

When `main` reaches `deg_to_rad(90.0)`, it jumps into the function with `deg` set to 90.0, runs the body, and comes back with the value that was returned, 1.5708, which is then printed. The value in the call, `90.0`, is called an **argument**; the variable that receives it, `deg`, is called a **parameter**.

`pi` is made outside every function, so every function can use it. A `const` like this is fine to share. A variable that can change should not be made outside functions; later lessons show why.

## Several parameters

A function can take any number of values, separated by commas:

```cpp run
#include <iostream>

const double pi = 3.14159265358979;

double ticks_to_metres(int ticks, int ticks_per_turn, double wheel_radius_m) {
    double turns = static_cast<double>(ticks) / ticks_per_turn;
    return turns * 2.0 * pi * wheel_radius_m;
}

int main() {
    std::cout << ticks_to_metres(1024, 1024, 0.05) << " m\n";
    std::cout << ticks_to_metres(2560, 1024, 0.05) << " m\n";
}
```

```output
0.314159 m
0.785398 m
```

The arguments are matched to the parameters by position: the first to `ticks`, the second to `ticks_per_turn`, the third to `wheel_radius_m`. `turns` is a variable of the function's own. It exists only while the function runs, like the variables in an `if` block in lesson 1.7.

## Functions that give nothing back

Some functions do a job and have nothing to return. Their return type is `void`, meaning "nothing":

```cpp run
#include <iostream>

void report(double battery_volts, double driven_m) {
    std::cout << "Battery " << battery_volts << " V, driven " << driven_m << " m\n";
}

int main() {
    report(12.4, 0.0);
    report(11.9, 35.5);
}
```

```output
Battery 12.4 V, driven 0 m
Battery 11.9 V, driven 35.5 m
```

A `void` function ends when it reaches its closing brace, or earlier at a plain `return;`.

## More than one return

A function can have several `return`s. The first one reached ends it. This one limits a requested speed to what the motors can do, in either direction:

```cpp run
#include <iostream>

double clamp_speed(double requested_mps, double max_mps) {
    if (requested_mps > max_mps) {
        return max_mps;
    }
    if (requested_mps < -max_mps) {
        return -max_mps;
    }
    return requested_mps;
}

int main() {
    std::cout << clamp_speed(0.4, 1.0) << "\n";
    std::cout << clamp_speed(2.0, 1.0) << "\n";
    std::cout << clamp_speed(-3.0, 1.0) << "\n";
}
```

```output
0.4
1
-1
```

Every robot has a function like this between the code that decides a speed and the code that sends it to the motors. Whatever goes wrong upstream, the motors are never told to go faster than is safe.

A function that returns a `bool` reads well in an `if`:

```cpp
bool too_close(double distance_m) {
    return distance_m < 0.5;
}
...
if (too_close(obstacle_m)) {
```

## The dock, as functions

Lesson 1.5 worked out the distance and direction to the charging dock in `main`. As functions, the same sums can be used for any two points:

::: scene waypoints
calls: 4
:::

```cpp run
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
    double robot_x = 1.0, robot_y = 0.5;
    std::cout << "Dock: " << distance_to(robot_x, robot_y, 4.0, 4.5) << " m at "
              << heading_to_deg(robot_x, robot_y, 4.0, 4.5) << " degrees\n";
    std::cout << "Door: " << distance_to(robot_x, robot_y, 6.0, 0.5) << " m at "
              << heading_to_deg(robot_x, robot_y, 6.0, 0.5) << " degrees\n";
}
```

```output
Dock: 5 m at 53.1301 degrees
Door: 5 m at 0 degrees
```

The demo uses the same two functions to send the robot round a route. Each waypoint is one call with different arguments; the slider sets how many calls have been made, and the readout shows each call and what it returned.

## Parameters are copies

When you call a function, each parameter gets a **copy** of its argument. Changing the copy does not change the original:

```cpp run
#include <iostream>

void add_leg(double total_m, double leg_m) {
    total_m += leg_m;            // changes the function's own copy only
}

int main() {
    double total_m = 0.0;
    add_leg(total_m, 2.5);
    std::cout << "Total: " << total_m << " m\n";
}
```

```output
Total: 0 m
```

This is called **passing by value**, and it is usually what you want: a function cannot quietly change your variables. When a function is meant to change the caller's variable, put `&` after the parameter's type. The parameter then becomes a **reference**: another name for the caller's own variable, not a copy.

```cpp run
#include <iostream>

void add_leg(double& total_m, double leg_m) {
    total_m += leg_m;            // changes the caller's variable
}

int main() {
    double total_m = 0.0;
    add_leg(total_m, 2.5);
    add_leg(total_m, 1.25);
    std::cout << "Total: " << total_m << " m\n";
}
```

```output
Total: 3.75 m
```

Read `double& total_m` as "a reference to a double". Lesson 2.5 explains references properly. For now: no `&` means the function works on a copy; `&` means it works on the caller's variable.

## Declare first, define later

C++ reads a file from top to bottom, and a function must be known before it is called. This fails, because `main` calls `too_close` before the compiler has seen it:

```cpp run fails
#include <iostream>

int main() {
    std::cout << too_close(0.3) << "\n";
}

bool too_close(double distance_m) {
    return distance_m < 0.5;
}
```

One fix is to move the function above `main`. The other is to **declare** it above `main`: its first line, ending in a semicolon. That tells the compiler the function exists and how to call it, and the full **definition** can come later:

```cpp run
#include <iostream>

bool too_close(double distance_m);   // the declaration

int main() {
    std::cout << std::boolalpha << too_close(0.3) << " " << too_close(2.0) << "\n";
}

bool too_close(double distance_m) {  // the definition
    return distance_m < 0.5;
}
```

```output
true false
```

Declarations are how large programs are split across many files, which lesson 2.6 covers: a file of declarations tells the rest of the program what functions exist.

## Why bother

- **One place to get it right.** `deg_to_rad` is checked once. Every copy of `deg * pi / 180.0` typed out by hand is another chance to type `180` where you meant `pi`.
- **One place to change it.** Swap the robot's wheels for bigger ones and `ticks_to_metres` changes in one place.
- **Code that reads like the problem.** `if (too_close(obstacle_m))` says what it means.
- **Small pieces you can test.** A function can be run alone with known inputs, and its answers checked. Part 6 does this properly.

A good function does one job, and its name says what that job is.

::: warn Common mistakes at this stage
- **No `return` in a function that has a return type.** GCC warns "control reaches end of non-void function". The value the caller receives is then rubbish. Every path through the function must reach a `return`.
- **Calling a function before it is declared.** Define or declare it above the code that calls it.
- **Arguments in the wrong order.** `distance_to(4.0, 4.5, 1.0, 0.5)` compiles and gives the right distance but the opposite heading. Give parameters clear names, and check calls against them.
- **Expecting a parameter to change the caller's variable.** Without `&`, it changes a copy.
- **Leaving off the brackets.** `deg_to_rad` without `(...)` does not call the function.
- **Returning an `int` from a calculation that has a fraction.** `int average(...)` throws the fraction away when it returns.
:::

## Tasks

::: task 5 Speed from distance and time
Write a function `double speed_mps(double distance_m, double time_s)` and use it to print the speed of a robot that drove 12 m in 30 s. It should print 0.4.

::: solution
```cpp
#include <iostream>

double speed_mps(double distance_m, double time_s) {
    return distance_m / time_s;
}

int main() {
    std::cout << speed_mps(12.0, 30.0) << " m/s\n";
}
```
:::
:::

::: task 5 Is the battery OK?
Write `bool battery_ok(double volts)` that is true at 11.0 V and above. Use it in an `if` in `main` to print either `Ready` or `Charge me` for a voltage read from the input.

::: solution
```cpp
#include <iostream>

bool battery_ok(double volts) {
    return volts >= 11.0;
}

int main() {
    double volts = 0.0;
    std::cin >> volts;
    if (battery_ok(volts)) {
        std::cout << "Ready\n";
    } else {
        std::cout << "Charge me\n";
    }
}
```
:::
:::

::: task 4 One tick of the loop
Write `void step(double& position_m, double speed_mps, double dt_s)` that moves the position on by one tick. Use it in a `while` loop like lesson 1.8's to drive from 0 to 2 m at 0.5 m/s with `dt` of 1 s, printing the position after each tick.

::: solution
```cpp
#include <iostream>

void step(double& position_m, double speed_mps, double dt_s) {
    position_m += speed_mps * dt_s;
}

int main() {
    double position_m = 0.0;
    while (position_m < 2.0) {
        step(position_m, 0.5, 1.0);
        std::cout << position_m << " m\n";
    }
}
```

Without the `&`, `position_m` in `main` would stay at 0 and the loop would never end.
:::
:::

::: task 4 Ticks for a distance
Write the opposite of `ticks_to_metres`: `int metres_to_ticks(double distance_m, int ticks_per_turn, double wheel_radius_m)`. How many ticks should the encoder count for 1 m, with 1024 ticks a turn and a 0.05 m wheel? Why might a whole number of ticks not be exactly 1 m?

::: solution
```cpp
int metres_to_ticks(double distance_m, int ticks_per_turn, double wheel_radius_m) {
    const double pi = 3.14159265358979;
    double turns = distance_m / (2.0 * pi * wheel_radius_m);
    return static_cast<int>(turns * ticks_per_turn);
}
```

It gives 3259. One metre is 3.183 turns, which is 3259.49 ticks; `static_cast<int>` drops the half. The encoder can only count whole ticks, so the robot can only stop to within one tick, here about 0.3 mm.
:::
:::

::: task 3 Find the bug
This is meant to print the average of three readings, 0.8, 0.9 and 0.85, which is 0.85. It prints 0. Why?

```cpp
int average(double a, double b, double c) {
    return (a + b + c) / 3.0;
}
```

::: solution
The sum is worked out correctly as 0.85, but the function's return type is `int`, so the value is converted to an `int` on the way out and the fraction is dropped. Make the return type `double`.
:::
:::

## Check yourself

::: check
Q: In `double deg_to_rad(double deg)`, what is `deg`?
- The function's name
* A parameter: the function's own variable, given the argument's value
- The value the function returns
Why: The first `double` is the return type, `deg_to_rad` the name, and `deg` the parameter.

Q: What does a `void` function return?
- 0
- `true`
* Nothing
Why: `void` means it does a job and gives no value back.

Q: `void f(int n) { n = 10; }` is called as `int x = 1; f(x);`. What is `x` now?
* 1
- 10
- It does not compile
Why: `n` is a copy of `x`. To change `x`, the parameter would have to be `int& n`.

Q: Why does calling a function above its definition fail?
- Functions must always come after `main`
* The compiler reads from the top, and has not yet seen the function
- `main` cannot call functions
Why: Declare it first, or move the definition up.
:::

## Key terms

| Term | Meaning |
|---|---|
| Function | A named piece of code that can be called with values and can give one back. |
| Parameter | A variable in the function's first line that receives a value when it is called. |
| Argument | The value given in a call. |
| Return type | The type of the value a function gives back, or `void` for none. |
| `return` | Gives a value back and ends the function. |
| Pass by value | The parameter is a copy of the argument. |
| Reference, `&` | Another name for an existing variable; a reference parameter works on the caller's variable. |
| Declaration | A function's first line ending in `;`, saying it exists and how to call it. |
| Definition | The function with its body. |
