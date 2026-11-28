title: Types
minutes: 50
robot: A wheel encoder counts ticks as the wheel turns: 1024 of them in one full turn. A count is always a whole number. The distance the wheel has rolled is not. C++ makes you say which kind of number each value is, and this lesson is about why that matters.
can:
  - choose between `int`, `double`, `bool` and `char` for a value
  - say what happens when a `double` is stored in an `int`
  - explain why `0.1 + 0.2` is not exactly `0.3` in a computer
  - use `bool` for a value that is either true or false
  - spot a value that is too big for its type
---

## Before you start

::: check
Q: In lesson 1.3 you met `int` and `double`. Which would you use for the number of sensors on a robot?
* `int`, because a count is always a whole number
- `double`, because it can hold any number
- Either, they are the same
Why: You cannot have 2.5 sensors. `int` says "this is a whole number", and both the reader and the compiler then know it.
:::

## What a type says

Every value in a C++ program has a **type**. The type says three things:

1. **What values are allowed.** An `int` can be 4 or minus 7, but never 4.5.
2. **How much memory it takes.** An `int` usually takes 4 bytes, a `double` 8.
3. **What you can do with it.** You can add two numbers; you cannot add two true-or-false answers.

C++ checks types when it compiles, before the program runs. That is called **static typing**, and it is one of the reasons C++ is used where mistakes are expensive: a value of the wrong kind is caught at your desk, not on the robot.

Here are the four basic types you will use most:

| Type | Holds | Robot example |
|---|---|---|
| `int` | whole numbers | encoder ticks, number of wheels, a sensor's ID |
| `double` | numbers with a fractional part | voltage, speed, distance, angle |
| `bool` | `true` or `false` | is the motor enabled, is an obstacle detected |
| `char` | a single character | a one-letter command such as `'F'` for forward |

## int: counting

An encoder is a disk with slots, fixed to the wheel. A light shines through the slots, and every time a slot passes, the encoder counts one **tick**. Here, one full turn of the wheel is 1024 ticks.

::: scene encoder
turns: 1.25
:::

Ticks only come in whole numbers, so they belong in an `int`:

```cpp run
#include <iostream>

int main() {
    int ticks_per_turn = 1024;
    int ticks = 2560;
    int full_turns = ticks / ticks_per_turn;
    std::cout << "Ticks: " << ticks << "\n";
    std::cout << "Full turns: " << full_turns << "\n";
}
```

```output
Ticks: 2560
Full turns: 2
```

2560 ticks is two and a half turns, but the program says 2. When both numbers in a division are `int`, the answer is an `int` too, and the fractional part is thrown away (not rounded: 2.9 would also become 2). Here that is what we wanted, since we asked for *full* turns. Lesson 1.5 shows how to get the half turn as well.

## double: measuring

The distance the wheel has rolled is a measurement, not a count. One turn moves the wheel forward by its circumference, 2 times pi times the radius. With a wheel of radius 0.05 m:

```cpp run
#include <iostream>

int main() {
    const double pi = 3.14159265358979;
    double wheel_radius_m = 0.05;
    double turns = 2.5;
    double distance_m = turns * 2.0 * pi * wheel_radius_m;
    std::cout << "Distance: " << distance_m << " m\n";
}
```

```output
Distance: 0.785398 m
```

`std::cout` shows six significant digits of a `double` by default; the value inside has about 16. Notice `2.0` rather than `2`: writing the decimal point makes it a `double` from the start, which is a good habit whenever you mean a measurement.

## Putting a double into an int

C++ lets you store a `double` in an `int`, and it quietly drops everything after the decimal point:

```cpp run
#include <iostream>

int main() {
    double measured_ticks = 2559.9;
    int ticks = measured_ticks;
    std::cout << ticks << "\n";
}
```

```output
2559
```

The value 2559.9 became 2559, not 2560. Nothing warned you. This is called a **narrowing conversion**, because the `int` cannot hold everything the `double` could. If you write it with braces, C++ refuses instead of quietly losing the fraction:

```cpp run fails
#include <iostream>

int main() {
    double measured_ticks = 2559.9;
    int ticks{measured_ticks};
    std::cout << ticks << "\n";
}
```

The compiler says something like `narrowing conversion of 'measured_ticks' from 'double' to 'int'`. Initialising with braces, `int ticks{...}`, is a way of asking the compiler to check this for you. When you do want to drop the fraction, say so in the code, so the next reader knows it was meant:

```cpp
int ticks = static_cast<int>(measured_ticks);   // the fraction is dropped on purpose
```

## Why 0.1 + 0.2 is not quite 0.3

A `double` stores a number in binary, in a fixed number of bits. Most decimal fractions, such as 0.1, cannot be written exactly in binary, just as one third cannot be written exactly in decimal (0.3333...). So a `double` holds the nearest value it can, which is extremely close but not exact.

```cpp run
#include <iomanip>
#include <iostream>

int main() {
    double a = 0.1 + 0.2;
    std::cout << a << "\n";
    std::cout << std::setprecision(17) << a << "\n";
    std::cout << (a == 0.3) << "\n";
}
```

```output
0.3
0.30000000000000004
0
```

With the usual six digits it looks like 0.3. With 17 digits you see the truth. And asking whether it equals 0.3 gives `0`, which is how `std::cout` prints false. For a robot this matters the moment you compare a measurement with a target: a robot told to stop when its position *equals* 0.3 m may never stop. The cure, which lesson 1.7 uses, is to ask whether a value is *close enough*, never whether two `double`s are exactly equal.

::: note `<iomanip>`
`std::setprecision` comes from `<iomanip>` (input and output manipulators), which is why that example includes it.
:::

## bool: yes or no

A `bool` holds `true` or `false`, nothing else. Use it for every value that answers a yes-or-no question:

```cpp run
#include <iostream>

int main() {
    bool motor_enabled = true;
    bool obstacle_ahead = false;
    std::cout << "Motor enabled: " << motor_enabled << "\n";
    std::cout << "Obstacle ahead: " << obstacle_ahead << "\n";
    std::cout << std::boolalpha;
    std::cout << "Motor enabled: " << motor_enabled << "\n";
}
```

```output
Motor enabled: 1
Obstacle ahead: 0
Motor enabled: true
```

By default `std::cout` prints a `bool` as 1 or 0. Sending it `std::boolalpha` once makes it print `true` and `false` from then on. Name a `bool` as a question with a yes-or-no answer (`motor_enabled`, `obstacle_ahead`, `is_charging`) and code that uses it reads like English.

## char: one character

A `char` holds a single character, written between **single** quotes:

```cpp run
#include <iostream>

int main() {
    char command = 'F';
    std::cout << "Command: " << command << "\n";
}
```

```output
Command: F
```

Single quotes for one `char`, double quotes for text: `'F'` is a character, `"F"` is text that happens to be one character long. They are different types, and lesson 2.2 is about text.

## When a number is too big

An `int` takes 4 bytes, so it can hold about four billion different values: from minus 2147483648 to 2147483647. An encoder at 1024 ticks a turn, on a wheel turning 10 times a second, counts over 10 thousand ticks a second. How long before the count outgrows an `int`?

```cpp run
#include <climits>
#include <iostream>

int main() {
    std::cout << "Largest int: " << INT_MAX << "\n";
    double ticks_per_second = 1024.0 * 10.0;
    double seconds = INT_MAX / ticks_per_second;
    std::cout << "Hours until it is full: " << seconds / 3600.0 << "\n";
}
```

```output
Largest int: 2147483647
Hours until it is full: 58.2542
```

About 58 hours of driving. A robot that runs for days will get there, and what happens next is worse than an error: an `int` that goes past its largest value has **overflowed**, and the C++ rules say the result is undefined. In practice the count usually jumps to a large negative number, and the robot suddenly believes it has driven backwards a long way. Where counts can grow that large, robot code uses a wider type, such as `long long` (8 bytes, about nine billion billion), which you will meet in Part 2.

::: warn Common mistakes at this stage
- **A count in a `double`, or a measurement in an `int`.** An `int` voltage of 12 cannot tell 12.6 V (full) from 12.0 V (nearly empty).
- **Dividing two `int`s and expecting a fraction.** `5 / 2` is 2. Lesson 1.5 covers this properly.
- **Comparing two `double`s with `==`.** `0.1 + 0.2 == 0.3` is false. Check whether they are close enough.
- **Double quotes round a `char`.** `char c = "F";` does not compile. A `char` uses single quotes.
- **Forgetting that a big count can overflow.** Know the largest value of the type you chose.
:::

## Tasks

::: task 5 Choose the types
Write a program that declares a variable for each of these, with a sensible type and name, and prints them all: the number of wheels (4), the battery voltage (12.4), whether the robot is charging (no), and the robot's drive mode as a single letter (`'A'` for automatic).

::: solution
```cpp
#include <iostream>

int main() {
    int wheel_count = 4;
    double battery_volts = 12.4;
    bool is_charging = false;
    char drive_mode = 'A';
    std::cout << std::boolalpha;
    std::cout << "Wheels: " << wheel_count << "\n";
    std::cout << "Battery: " << battery_volts << " V\n";
    std::cout << "Charging: " << is_charging << "\n";
    std::cout << "Mode: " << drive_mode << "\n";
}
```

A count is an `int`, a measurement a `double`, a yes-or-no a `bool`, a single letter a `char`.
:::
:::

::: task 5 Ticks to distance
A wheel of radius 0.04 m has an encoder with 512 ticks per turn. It has counted 1536 ticks. Work out and print the number of turns and the distance rolled, in metres. (Make sure the turns come out as 3, and use `double` for both.)

::: solution
```cpp
#include <iostream>

int main() {
    const double pi = 3.14159265358979;
    int ticks = 1536;
    int ticks_per_turn = 512;
    double wheel_radius_m = 0.04;
    double turns = static_cast<double>(ticks) / ticks_per_turn;
    double distance_m = turns * 2.0 * pi * wheel_radius_m;
    std::cout << "Turns: " << turns << "\n";
    std::cout << "Distance: " << distance_m << " m\n";
}
```

It prints 3 turns and 0.753982 m. The `static_cast<double>` turns the tick count into a `double` before the division, so the division keeps any fraction. Without it, 1536 / 512 happens to be exact here, but 1600 / 512 would give 3 instead of 3.125.
:::
:::

::: task 4 What does it print?
Predict each line before you run it.

```cpp
int a = 7 / 2;
double b = 7 / 2;
double c = 7.0 / 2;
std::cout << a << " " << b << " " << c << "\n";
```

::: solution
It prints `3 3 3.5`. In the first two lines both numbers are `int`, so the division gives the `int` 3 and the fraction is gone before it is ever stored; putting the answer in a `double` afterwards does not bring it back. In the third, `7.0` is a `double`, so the division is done in `double` and gives 3.5.
:::
:::

::: task 3 Make the compiler catch it
Change `int ticks = measured_ticks;` (from the lesson) so the compiler refuses the line instead of quietly dropping the fraction. Then write the version that drops it on purpose, in a way that tells the reader it was meant.

::: solution
`int ticks{measured_ticks};` makes the compiler refuse it as a narrowing conversion. `int ticks = static_cast<int>(measured_ticks);` drops the fraction and says, in the code itself, that this was intended.
:::
:::

::: task 3 How long can it count?
A drive motor's encoder counts 4096 ticks a turn, and the motor can spin at 50 turns a second. Using `INT_MAX`, work out how many hours of running at full speed it takes for an `int` tick count to overflow.

::: solution
```cpp
#include <climits>
#include <iostream>

int main() {
    double ticks_per_second = 4096.0 * 50.0;
    double hours = INT_MAX / ticks_per_second / 3600.0;
    std::cout << "Hours: " << hours << "\n";
}
```

It prints about 2.91 hours. A motor like that overflows an `int` count within a single working shift, which is why such code uses a 64-bit type for its counts.
:::
:::

## Check yourself

::: check
Q: Which type is right for a robot's battery voltage?
- `int`
* `double`
- `bool`
Why: A voltage is a measurement with a fractional part. In an `int`, 12.6 V and 12.0 V would both be 12.

Q: What is `9 / 4` in C++, when both are written as whole numbers?
- 2.25
* 2
- 3
Why: Dividing two `int`s gives an `int`, and the fraction is dropped, not rounded.

Q: Why should a robot not test `position == 0.3` to decide when to stop?
* Because a `double` that should be 0.3 may be a tiny amount off, so the test may never be true
- Because `==` does not work on `double`s
- Because positions are always `int`s
Why: Most decimal fractions cannot be stored exactly in binary. Compare with a tolerance instead: is the distance from 0.3 small enough?

Q: An `int` tick count goes past 2147483647. What happens?
- It stops at 2147483647
- The compiler reports an error
* It overflows, which C++ leaves undefined; in practice it usually jumps to a large negative number
Why: The compiler cannot see a value that only grows too large while the program runs. Choosing a wide enough type is your job.
:::

## Key terms

| Term | Meaning |
|---|---|
| Type | What kind of value a variable holds, how much memory it takes, and what can be done with it. |
| Static typing | Types are checked when the program is compiled, before it runs. |
| `bool` | `true` or `false`. |
| `char` | A single character, in single quotes. |
| Narrowing conversion | Storing a value in a type that cannot hold all of it, such as a `double` in an `int`. |
| `static_cast<int>(x)` | Converting a value to another type on purpose, in a way the reader can see. |
| Overflow | A value growing past the largest its type can hold. |
