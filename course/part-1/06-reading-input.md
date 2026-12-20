title: Reading input
minutes: 45
robot: Before a test run, the operator sits at a laptop wired to the robot and types in how far it should drive. Until now every number was written into the program; changing one meant changing the code and compiling again. This lesson lets the program ask.
can:
  - read a number the user types with `std::cin >>`
  - read several values from one line
  - read a whole line of text with `std::getline`
  - avoid the empty line you get when mixing `>>` and `std::getline`
  - say what happens when the user types something that is not a number
---

## Before you start

::: check
Q: Which line prints to the screen?
* `std::cout << target_m;`
- `std::cin << target_m;`
- `std::print >> target_m;`
Why: `std::cout` is the output to the screen. This lesson meets its partner, `std::cin`, the input from the keyboard.
:::

## Asking for a number

`std::cin` (read "see in") is the keyboard, in the same way `std::cout` is the screen. The arrows point the other way: `>>` takes a value *out of* the input and puts it *into* a variable.

```cpp run
#include <iostream>

int main() {
    double target_m = 0.0;
    std::cout << "Distance to drive (m): ";
    std::cin >> target_m;
    std::cout << "Driving " << target_m << " m\n";
}
```

```input
2.5
```

```output
Distance to drive (m): Driving 2.5 m
```

When the program reaches `std::cin >> target_m;` it stops and waits until the user types something and presses Enter. Whatever was typed is turned into a `double` and stored in `target_m`.

The box marked "Typed in" stands for the keyboard. Change the number in it and press Run. The output box shows only what the program printed. In a terminal you also see what you type, so the same run looks like this:

```text
Distance to drive (m): 2.5
Driving 2.5 m
```

The prompt, `"Distance to drive (m): "`, has no `\n` on purpose: the cursor waits on the same line, after the colon, which is where the user expects to type.

## Several values at once

`>>` can be chained, just as `<<` can. The values are separated by spaces, or by new lines: `std::cin` skips any spaces, tabs and Enters before a value.

```cpp run
#include <iostream>

int main() {
    double speed_mps = 0.0, time_s = 0.0;
    std::cout << "Speed (m/s) and time (s): ";
    std::cin >> speed_mps >> time_s;
    std::cout << "\nThe robot will drive " << speed_mps * time_s << " m\n";
}
```

```input
0.4 12
```

```output
Speed (m/s) and time (s): 
The robot will drive 4.8 m
```

Try typing `0.4` and `12` on two lines in the box instead: the answer is the same.

## How the input is read

It helps to picture what `std::cin` holds. Everything the user types waits in a queue of characters, including the Enter at the end, written here as `\n`:

```text
typed:     0 . 4 ␣ 1 2 \n
first >>   reads 0.4, stops at the space
second >>  skips the space, reads 12, stops at the \n
left over: \n
```

Each `>>` skips spaces and new lines, reads as many characters as make sense for the variable's type, and **stops at the first one that does not fit**. What it stops at is left in the queue for the next read. That one rule explains everything else in this lesson.

## Words and lines

Text goes in a `std::string`, from `<string>`. Reading one with `>>` stops at the first space, so it reads a single word:

```cpp run
#include <iostream>
#include <string>

int main() {
    std::string robot_name;
    std::cout << "Robot name: ";
    std::cin >> robot_name;
    std::cout << "\nHello, " << robot_name << "\n";
}
```

```input
Rover Two
```

```output
Robot name: 
Hello, Rover
```

The `Two` was left in the queue. To read everything up to the Enter, use `std::getline`:

```cpp run
#include <iostream>
#include <string>

int main() {
    std::string robot_name;
    std::cout << "Robot name: ";
    std::getline(std::cin, robot_name);
    std::cout << "\nHello, " << robot_name << "\n";
}
```

```input
Rover Two
```

```output
Robot name: 
Hello, Rover Two
```

`std::getline(std::cin, robot_name)` reads every character up to the Enter, spaces included, puts them in `robot_name`, and throws the Enter away.

## The empty line

Here is a bug almost everyone meets. The program asks for a robot's number, then its name:

```cpp run
#include <iostream>
#include <string>

int main() {
    int robot_id = 0;
    std::string robot_name;
    std::cin >> robot_id;
    std::getline(std::cin, robot_name);
    std::cout << "Robot " << robot_id << " is called [" << robot_name << "]\n";
}
```

```input
7
Rover Two
```

```output
Robot 7 is called []
```

The name is empty, and the program never waited for it. The rule above explains why. `>>` read the 7 and stopped at the Enter after it, leaving it in the queue. `std::getline` reads up to the next Enter, which was the very next character, so it read an empty line.

The fix is to skip the leftover spaces and Enters before reading the line. `std::ws` (for "white space") does exactly that:

```cpp run
#include <iostream>
#include <string>

int main() {
    int robot_id = 0;
    std::string robot_name;
    std::cin >> robot_id;
    std::getline(std::cin >> std::ws, robot_name);
    std::cout << "Robot " << robot_id << " is called [" << robot_name << "]\n";
}
```

```input
7
Rover Two
```

```output
Robot 7 is called [Rover Two]
```

`std::cin >> std::ws` skips white space and then hands `std::cin` on to `std::getline`. Use it whenever a `std::getline` comes after a `>>`.

## When the input is wrong

People type the wrong thing. The operator might type `five` instead of `5`:

```cpp run
#include <iostream>

int main() {
    double target_m = 1.0;
    std::cin >> target_m;
    std::cout << "Read: " << target_m << "\n";
    std::cout << std::boolalpha << "Reading failed: " << std::cin.fail() << "\n";
}
```

```input
five
```

```output
Read: 0
Reading failed: true
```

Three things happened:

1. `>>` could not turn `f` into a number, so it read nothing. The `five` is still in the queue.
2. It set `target_m` to 0. (Before C++11 it left the old value; now it stores 0.)
3. It put `std::cin` into a **failed state**, which `std::cin.fail()` reports as `true`. While it is failed, every further `>>` does nothing at all.

A robot that drives 0 m is harmless. One that reads a speed of 0 when it needed a stopping distance is not. Real programs check `std::cin.fail()` after reading. To do something about it you need to make a decision, which is the next lesson; lesson 1.7 comes back to this program and makes it ask again.

::: note A number with its unit
If the operator types `2.5m`, `>>` reads `2.5` and stops at the `m`, which fits no number. The read succeeds and the `m` waits in the queue for whatever reads next. A prompt that names the unit, as `"Distance to drive (m): "` does, saves the user from typing it.
:::

::: warn Common mistakes at this stage
- **The arrows the wrong way.** `std::cin << x` does not compile. Input uses `>>`: the value flows from `std::cin` into `x`.
- **Reading a name with `>>`.** It stops at the first space. Use `std::getline` for anything that may contain spaces.
- **`std::getline` after `>>` gives an empty string.** The Enter was left behind. Use `std::getline(std::cin >> std::ws, text)`.
- **Trusting the input.** `>>` can fail. A failed read stores 0 and makes every later read do nothing.
- **Forgetting `#include <string>`** when using `std::string`.
:::

## Tasks

::: task 5 Drive for a time
Ask the operator for a speed in m/s and a time in seconds, then print how far the robot will drive. For `0.5` and `8` it should print 4 m.

::: solution
```cpp
#include <iostream>

int main() {
    double speed_mps = 0.0, time_s = 0.0;
    std::cout << "Speed (m/s): ";
    std::cin >> speed_mps;
    std::cout << "Time (s): ";
    std::cin >> time_s;
    std::cout << "Distance: " << speed_mps * time_s << " m\n";
}
```

Two separate prompts are clearer for the user than one asking for both.
:::
:::

::: task 4 Degrees from the keyboard
Ask for a heading in degrees and print it in radians, using what you learned in lesson 1.5. For `90` it should print 1.5708.

::: solution
```cpp
#include <iostream>

int main() {
    const double pi = 3.14159265358979;
    double heading_deg = 0.0;
    std::cout << "Heading (degrees): ";
    std::cin >> heading_deg;
    std::cout << "In radians: " << heading_deg * pi / 180.0 << "\n";
}
```
:::
:::

::: task 4 Name and battery
Ask for the battery voltage first, then the robot's full name, and print both on one line, such as `Rover Two: 12.4 V`. Make sure the name is not empty.

::: solution
```cpp
#include <iostream>
#include <string>

int main() {
    double battery_volts = 0.0;
    std::string robot_name;
    std::cout << "Battery (V): ";
    std::cin >> battery_volts;
    std::cout << "Robot name: ";
    std::getline(std::cin >> std::ws, robot_name);
    std::cout << robot_name << ": " << battery_volts << " V\n";
}
```

Without `std::ws`, the Enter after the voltage would be read as an empty name.
:::
:::

::: task 3 Predict it
This program is given the input `3 metres`. Without running it, say what it prints. Then run it with a "Typed in" box of your own to check.

```cpp
double distance = 0.0;
std::string unit;
std::cin >> distance >> unit;
std::cout << distance << " in " << unit << "\n";
```

::: solution
It prints `3 in metres`. The first `>>` reads `3` and stops at the space; the second skips the space and reads the word `metres`.
:::
:::

## Check yourself

::: check
Q: The user types `1.5 2.5` and presses Enter. The program runs `std::cin >> a;` once. What is left waiting?
- Nothing
* ` 2.5` and the Enter
- `1.5 2.5`
Why: `>>` reads `1.5` and stops at the space. Everything after it stays in the queue for the next read.

Q: Which reads the whole line `Rover Two` into `name`?
- `std::cin >> name;`
* `std::getline(std::cin, name);`
- `std::cin.getline >> name;`
Why: `>>` stops at the first space and would read only `Rover`.

Q: A program reads a number with `>>`, then a line with `std::getline`, and the line comes out empty. Why?
- `std::getline` cannot read after `>>`
* The Enter after the number was still waiting, and `std::getline` read up to it
- The number was too big
Why: `>>` leaves the Enter in the queue. Skip it with `std::cin >> std::ws`.

Q: `int n = 5; std::cin >> n;` and the user types `abc`. What is `n` now?
- 5
* 0
- It does not compile
Why: Since C++11 a failed read stores 0, and `std::cin` enters a failed state.
:::

## Key terms

| Term | Meaning |
|---|---|
| `std::cin` | The program's input, normally the keyboard. |
| `>>` | Reads one value from the input into a variable, skipping spaces and Enters before it. |
| Prompt | Text printed to tell the user what to type. |
| `std::string` | A piece of text, from `<string>`. |
| `std::getline` | Reads a whole line of text, spaces included. |
| `std::ws` | Skips spaces, tabs and Enters waiting in the input. |
| Failed state | What `std::cin` enters when a read does not succeed; every later read then does nothing. |
