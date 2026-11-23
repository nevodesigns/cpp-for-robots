title: Variables
minutes: 45
robot: A robot has to remember things while it runs: how much charge is left in its battery, how fast it is going, how far it has driven. A variable is how a program remembers a value.
can:
  - create a variable, give it a value and print it
  - change a variable's value as the program runs
  - use one variable to work out another
  - choose clear names for variables
  - use `const` for a value that must never change
---

## Before you start

::: check
Q: A program prints `Battery: 12.6 V`. Ten minutes later the battery is at 12.1 V. With what you know so far, how would the program print the new value?
- It updates itself
* Someone would have to edit the number in the source code and compile again
- It cannot print a different value
Why: So far every value has been typed straight into the code. A program that can track a battery as it drains needs somewhere to keep a value that can change. That somewhere is a variable.
:::

## A box with a name

A **variable** is a named place in the computer's memory that holds one value. Think of a box with a label on it. The label is the variable's name. What is in the box is its value. You can look in the box as often as you like, and you can take the value out and put a new one in.

Here is a variable that holds the battery voltage:

```cpp run
#include <iostream>

int main() {
    double battery = 12.6;
    std::cout << "Battery: " << battery << " V\n";
}
```

```output
Battery: 12.6 V
```

Read the first line of `main` as: make a box called `battery`, big enough for a number with a decimal point, and put 12.6 in it. Then the second line prints whatever is in the box. Notice `battery` has no quotes round it: with quotes it would be the text "battery", without them it is the variable.

## The three parts of a variable

```cpp
double battery = 12.6;
```

| Part | Here | What it says |
|---|---|---|
| Type | `double` | What kind of value the box holds. `double` is a number that can have a decimal point. |
| Name | `battery` | The label you use to refer to it from now on. |
| Starting value | `= 12.6` | What goes in the box when it is made. |

Making a variable is called **declaring** it. Giving it its first value at the same time is called **initialising** it. Lesson 1.4 is all about types; for now you need two:

- `double` for a number that can have a fractional part, such as a voltage (12.6) or a speed (0.75).
- `int` for a whole number, such as a count of wheels (4) or a number of sensor readings (360).

## Changing the value

The point of a variable is that its value can change. Use `=` again, without the type, to put a new value in the box. The old value is thrown away:

```cpp run
#include <iostream>

int main() {
    double battery = 12.6;
    std::cout << "At start: " << battery << " V\n";

    battery = 12.1;
    std::cout << "After driving: " << battery << " V\n";
}
```

```output
At start: 12.6 V
After driving: 12.1 V
```

The type is written only once, when the variable is made. Writing `double battery = 12.1;` a second time would be an error: it would try to make a second box with the same label.

::: note `=` does not mean "equals"
In maths, `x = 5` states that x and 5 are the same. In C++, `battery = 12.1;` is an instruction: *put* 12.1 into `battery`, now. It is read "battery becomes 12.1". That is why this is perfectly valid:

`battery = battery - 0.2;`

It means: take the value in `battery`, subtract 0.2, and put the result back in `battery`. The battery has dropped by 0.2 V.
:::

```cpp run
#include <iostream>

int main() {
    double battery = 12.6;
    battery = battery - 0.2;
    battery = battery - 0.2;
    std::cout << "Battery: " << battery << " V\n";
}
```

```output
Battery: 12.2 V
```

## Working one value out from others

Variables can be used to calculate new values. A robot that knows its speed and how long it has been moving can work out how far it has gone, since distance is speed times time:

```cpp run
#include <iostream>

int main() {
    double speed = 0.5;     // metres per second
    double seconds = 8.0;
    double distance = speed * seconds;
    std::cout << "Driven " << distance << " m\n";
}
```

```output
Driven 4 m
```

`*` means multiply. The value of `distance` is worked out once, when that line runs, from whatever `speed` and `seconds` hold at that moment. If `speed` changes later, `distance` does not change by itself: it keeps the value it was given until something puts a new one in. The program does exactly what it is told, in order, as always.

Here is the same calculation as a picture. Set the speed and the time, press Play, and watch the robot cover `speed * seconds` metres. Switch to 3D and drag to look at it from any side.

::: scene drive
speed: 0.5
time: 8
:::

Notice the output says `4`, not `4.0`. When a `double` holds a whole number, `std::cout` prints it without a decimal point. The value is still a `double`.

## Names that explain themselves

A name can be almost anything made of letters, digits and underscores, as long as it does not start with a digit and is not one of C++'s own words, such as `int` or `return`. Capital letters count as different letters: `speed` and `Speed` are two different variables.

Choose names that say what the value *is*, so the code explains itself:

| Poor name | Better name | Why |
|---|---|---|
| `x` | `battery_volts` | Says what it is, and in which unit. |
| `d` | `distance_m` | A reader no longer has to guess. |
| `temp` | `motor_temperature` | "temp" could mean temperature or temporary. |
| `n` | `wheel_count` | Says what is being counted. |

Putting the unit in the name, as in `battery_volts` or `distance_m`, prevents one of the most expensive mistakes in robotics: a number in one unit used as if it were in another.

## Values that must never change: const

Some values are fixed for the life of the program: the number of wheels, the radius of a wheel, the speed limit. Mark them `const`, and the compiler will refuse any line that tries to change them:

```cpp run fails
#include <iostream>

int main() {
    const double max_speed = 1.5;   // m/s, set by the safety review
    max_speed = 3.0;                // a mistake: nobody may raise the limit
    std::cout << max_speed << "\n";
}
```

The compiler stops with a message like:

```text
error: assignment of read-only variable 'max_speed'
```

That is exactly what you want. A speed limit that some later line of code could quietly raise is not a limit. Use `const` for every value that should not change, and let the compiler guard it.

## A value you forgot to give

C++ lets you declare a variable without a starting value: `double battery;`. Do not do it. Until you put something in the box, it holds whatever happened to be in that piece of memory before, and reading it gives a meaningless number that can be different every time the program runs. A robot that reads a battery voltage nobody set might decide it is full, or empty.

Always give a variable a value when you make it. If you do not know the real value yet, give it a safe one, such as `0.0`, and say why in a comment.

::: warn Common mistakes at this stage
- **Writing the type twice.** `double battery = 12.6;` then later `double battery = 12.1;` is an error: the second line tries to make a new variable with the same name. To change it, write `battery = 12.1;`.
- **Quotes round a variable.** `std::cout << "battery";` prints the word battery, not its value.
- **Using a variable before it is declared.** The program runs top to bottom, so a variable only exists from the line that makes it.
- **A variable with no starting value.** It holds a meaningless number. Always initialise.
- **Spelling it differently.** `Battery` and `battery` are different names. The compiler says the one you mistyped was "not declared".
:::

## Tasks

::: task 5 Track the battery
Make a variable `battery_volts` that starts at 12.6. Print it. Then take 0.3 off it twice (the robot drives two legs of a route), printing it after each. You should see three lines, ending with 12.

::: solution
```cpp
#include <iostream>

int main() {
    double battery_volts = 12.6;
    std::cout << "Battery: " << battery_volts << " V\n";
    battery_volts = battery_volts - 0.3;
    std::cout << "Battery: " << battery_volts << " V\n";
    battery_volts = battery_volts - 0.3;
    std::cout << "Battery: " << battery_volts << " V\n";
}
```

The last value prints as `12`, not `12.0`: a `double` that holds a whole number is printed without a decimal point.
:::
:::

::: task 5 How far did it go?
A robot drives at 0.4 m/s for 15 seconds. Use three variables, `speed_mps`, `time_s` and `distance_m`, and print `Distance: 6 m`.

::: solution
```cpp
#include <iostream>

int main() {
    double speed_mps = 0.4;
    double time_s = 15.0;
    double distance_m = speed_mps * time_s;
    std::cout << "Distance: " << distance_m << " m\n";
}
```
:::
:::

::: task 4 Predict, then run
Without running it, write down what this prints. Then run it and compare.

```cpp
double speed = 0.5;
double distance = speed * 10.0;
speed = 1.0;
std::cout << distance << "\n";
```

::: solution
It prints `5`. `distance` was worked out from the value `speed` had at that moment, 0.5. Changing `speed` afterwards does not change `distance`: nothing told the program to work it out again.
:::
:::

::: task 3 Protect the wheel size
A wheel has a radius of 0.05 m that never changes. Declare it so that the compiler refuses any attempt to change it, and prove it by adding a line that tries to. Then remove that line.

::: solution
```cpp
const double wheel_radius_m = 0.05;
wheel_radius_m = 0.06;   // the compiler refuses this line
```

The compiler reports an assignment to a read-only variable. Delete the second line and the program compiles.
:::
:::

::: task 2 Name them well
Rename the variables in this program so that a reader understands it without the comments, then delete the comments.

```cpp
double a = 0.05;   // wheel radius in metres
int b = 4;         // number of wheels
double c = 2.3;    // robot mass in kg
```

::: solution
```cpp
double wheel_radius_m = 0.05;
int wheel_count = 4;
double robot_mass_kg = 2.3;
```

The names now carry everything the comments said, including the units, and they say it every time the variable is used, not only where it is declared.
:::
:::

## Check yourself

::: check
Q: What does `battery = battery - 0.2;` do?
- It is an error, because a value cannot equal itself minus 0.2
* It takes the current value of `battery`, subtracts 0.2, and stores the result back in `battery`
- It makes a second variable called battery
Why: `=` is an instruction to store, read "becomes". The right-hand side is worked out first, using the old value, then the result is put in the box.

Q: `double distance = speed * 10.0;` runs when `speed` is 0.5. Later the program sets `speed = 1.0;`. What is `distance` now?
* 5
- 10
- It changes every time `speed` does
Why: The calculation happened once, with the value `speed` had then. A variable keeps its value until something stores a new one in it.

Q: Why mark a speed limit `const`?
- It makes the program run faster
* So the compiler refuses any line that tries to change it
- So it can be printed
Why: `const` turns an accidental change into a compile error, which is far better than a robot that quietly drives faster than its limit.

Q: Which is the best name for a variable holding the distance to an obstacle, in metres?
- `d`
- `Distance`
* `obstacle_distance_m`
Why: It says what the value is and in which unit, everywhere the variable is used.
:::

## Key terms

| Term | Meaning |
|---|---|
| Variable | A named place in memory that holds one value, which can change. |
| Declare | Make a variable: `double battery = 12.6;` |
| Initialise | Give a variable its first value when it is declared. |
| Assign | Store a new value in an existing variable: `battery = 12.1;` |
| `double` | A type for numbers that can have a fractional part. |
| `int` | A type for whole numbers. |
| `const` | Marks a variable whose value must never change; the compiler enforces it. |
