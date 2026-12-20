title: Strings
minutes: 60
robot: The operator drives the robot by typing commands at a laptop: `MOVE 1.5`, `TURN 90`, `STOP`. Each arrives as one line of text. Before the robot can do anything, the program has to take that text apart: which command is it, and what number came with it? This lesson teaches C++ to work with text.
can:
  - join, measure and compare `std::string`s
  - find a character in a string and cut out part of it
  - turn text into a number and a number into text
  - take a line apart with `std::istringstream`
  - write a small interpreter for robot commands
---

## Before you start

::: check
Q: Lesson 1.6 read a name with `std::getline(std::cin, name)`. Why not `std::cin >> name`?
- `>>` cannot read text
* `>>` stops at the first space, so it reads one word
- `getline` is faster
Why: A command such as `MOVE 1.5` has a space in it. This lesson reads whole lines and then takes them apart.
:::

## Strings, again

A `std::string`, from `<string>`, holds text: a sequence of `char`s. It has a lot in common with the `std::vector` of lesson 2.1.

```cpp run
#include <iostream>
#include <string>

int main() {
    std::string name = "Rover";
    std::string greeting = "Hello, " + name + "!";
    std::cout << greeting << "\n";
    std::cout << "Length: " << greeting.size() << "\n";
    std::cout << "First letter: " << greeting[0] << "\n";
    name += " Two";
    std::cout << name << "\n";
}
```

```output
Hello, Rover!
Length: 13
First letter: H
Rover Two
```

- `+` joins strings, and `+=` adds to the end of one.
- `size()` is the number of characters, spaces and punctuation included.
- `greeting[0]` is the first character, a `char`, indexed from 0 as in a vector. `at` works too.

One thing does not work: `"Hello, " + "Rover"`. Text in double quotes is not a `std::string` but an older, plainer kind of text from C, and two of those cannot be added. As long as one side of the `+` is a `std::string`, it works.

## Comparing

`==` and `!=` compare two strings character by character. They are equal only if every character matches, so case matters: `"stop"` is not `"STOP"`.

```cpp
if (command == "STOP") {
    std::cout << "Stopping\n";
}
```

`<` and `>` compare in dictionary order, character by character, which is useful for sorting names.

`switch` does not work on strings (lesson 1.7: only whole numbers and `char`), so a choice between commands is an `if` ... `else if` chain.

## Finding and cutting

`find` gives the index where a character or piece of text first appears. `substr` cuts a piece out: `substr(start, length)`, or `substr(start)` for everything from `start` to the end.

::: scene commands
line: 2
:::

```cpp run
#include <cstddef>
#include <iostream>
#include <string>

int main() {
    std::string line = "MOVE 1.5";
    std::size_t space = line.find(' ');
    std::string word = line.substr(0, space);
    std::string rest = line.substr(space + 1);
    std::cout << "Space at index " << space << "\n";
    std::cout << "[" << word << "] [" << rest << "]\n";
}
```

```output
Space at index 4
[MOVE] [1.5]
```

Count the characters: `M` is 0, `O` 1, `V` 2, `E` 3, and the space is at index 4. So the command is the 4 characters from index 0, and the number starts at index 5. The square brackets in the output show exactly where each piece starts and ends; this is a good habit when checking text, because spaces are invisible.

The demo runs a short list of commands. For the current line it shows every character with its index, where `find(' ')` landed, the two pieces, and the robot doing what they say.

When `find` does not find anything, it returns a special value, `std::string::npos` ("no position"). Always check for it before using the result:

```cpp
std::size_t space = line.find(' ');
if (space == std::string::npos) {
    std::cout << "No space in the command\n";
}
```

`line.substr(npos + 1)` would not crash, but it would quietly give the wrong piece.

## Text to numbers, and back

The piece `"1.5"` is still text. `std::stod` ("string to double") and `std::stoi` ("string to int") turn text into numbers. `std::to_string` goes the other way:

```cpp run
#include <iostream>
#include <string>

int main() {
    double metres = std::stod("1.5");
    int degrees = std::stoi("90");
    std::cout << metres * 2 << " " << degrees + 10 << "\n";
    std::string report = "Moved " + std::to_string(metres) + " m";
    std::cout << report << "\n";
}
```

```output
3 100
Moved 1.500000 m
```

`std::to_string` always writes six decimal places for a `double`, which is rarely what you want to show a person. The next section has a better way.

If the text is not a number, `std::stod("abc")` throws an `std::invalid_argument` error, which stops the program like the `at` error in lesson 2.1. Part 5 shows how to catch it. Until then, the method in the next section is safer, because it reports a bad number the way `std::cin` does.

## Reading a string like the keyboard

`std::istringstream`, from `<sstream>`, takes a string and lets you read from it with `>>`, exactly as you read from `std::cin` in lesson 1.6. Everything you know about `>>` works on it: it skips spaces, reads as much as fits the type, and fails when the text does not fit.

```cpp run
#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::string line = "TURN 90";
    std::istringstream in(line);
    std::string command;
    double value = 0.0;
    in >> command >> value;
    std::cout << "command [" << command << "], value " << value << "\n";
}
```

```output
command [TURN], value 90
```

Its partner, `std::ostringstream`, collects whatever you send to it with `<<` and gives it back as a string with `str()`. It formats numbers exactly as `std::cout` does:

```cpp
std::ostringstream out;
out << "Moved " << metres << " m";
std::string report = out.str();     // "Moved 1.5 m"
```

## Upper and lower case

Operators type `stop`, `Stop` and `STOP`. The easy fix is to turn the command into capitals before comparing it. `std::toupper`, from `<cctype>`, does one character, so a loop does the whole string:

```cpp run
#include <cctype>
#include <iostream>
#include <string>

int main() {
    std::string command = "Stop";
    for (char& c : command) {
        c = static_cast<char>(std::toupper(static_cast<unsigned char>(c)));
    }
    std::cout << command << "\n";
}
```

```output
STOP
```

`char& c` is a reference (lesson 1.9), so the loop changes the string's own characters instead of copies of them. The two casts are needed because `std::toupper` was written for C: it takes and returns an `int`, and it requires the value to be converted through `unsigned char` first. It looks fussy; it is the correct way to call it.

## A command interpreter

Put it all together and the robot understands its operator. The program reads one line at a time, takes the first word as the command, and reads a number after it if the command needs one:

```cpp run
#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::string line;
    while (std::getline(std::cin, line)) {
        std::istringstream in(line);
        std::string command;
        in >> command;
        if (command.empty()) {
            continue;                     // a blank line: nothing to do
        } else if (command == "MOVE") {
            double metres = 0.0;
            if (in >> metres) {
                std::cout << "Moving " << metres << " m\n";
            } else {
                std::cout << "MOVE needs a distance\n";
            }
        } else if (command == "TURN") {
            double degrees = 0.0;
            if (in >> degrees) {
                std::cout << "Turning " << degrees << " degrees\n";
            } else {
                std::cout << "TURN needs an angle\n";
            }
        } else if (command == "STOP") {
            std::cout << "Stopping\n";
        } else {
            std::cout << "Unknown command: " << command << "\n";
        }
    }
}
```

```input
MOVE 1.5
TURN 90
MOVE
JUMP 2

STOP
```

```output
Moving 1.5 m
Turning 90 degrees
MOVE needs a distance
Unknown command: JUMP
Stopping
```

This is the shape of every text protocol a robot speaks, from a teaching robot's serial port to the commands of an industrial arm: read a line, split it into words, check each part, and reply with something clear when it is wrong. Never let a bad line make the robot guess.

`if (in >> metres)` reads and checks in one go, as `while (std::cin >> r)` did in lesson 1.8: the read counts as true only if a number was there.

## Special characters

Some characters cannot be typed straight into quotes. They are written with a backslash, an **escape sequence**:

| Write | Means |
|---|---|
| `\n` | new line |
| `\t` | tab |
| `\"` | a double quote inside a string |
| `\'` | a single quote, in a `char` |
| `\\` | a backslash |

So `"Say \"STOP\"\n"` prints `Say "STOP"` and ends the line.

::: warn Common mistakes at this stage
- **Single quotes for a string.** `'STOP'` is not a string; single quotes are for one `char`. GCC warns "multi-character character constant", and the comparison does not compile. Use `"STOP"`.
- **Adding two quoted texts.** `"MOVE " + "1.5"` does not compile. Make one side a `std::string`.
- **Not checking `find`.** If it returns `std::string::npos`, the piece you cut out is wrong.
- **Spaces you cannot see.** `"MOVE "` with a trailing space is not `"MOVE"`. Print strings inside brackets when checking them.
- **`std::stod` on text that is not a number.** It throws and stops the program. Read numbers with `std::istringstream` when the text comes from a person.
- **Case.** `"stop" == "STOP"` is false. Decide on one case and convert to it.
:::

## Tasks

::: task 5 Status line
Read the robot's name as a whole line, then its battery voltage. Build one string with `std::ostringstream` like `Rover Two: battery 12.4 V`, store it in a variable, then print it and its length.

::: solution
```cpp
#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::string name;
    double volts = 0.0;
    std::getline(std::cin, name);
    std::cin >> volts;
    std::ostringstream out;
    out << name << ": battery " << volts << " V";
    std::string status = out.str();
    std::cout << status << "\n" << status.size() << " characters\n";
}
```

The name is read first with `getline`, so there is no leftover Enter to worry about.
:::
:::

::: task 5 Case does not matter
Change the interpreter so that `move 2`, `Move 2` and `MOVE 2` all work. Convert the command to capitals right after reading it.

::: solution
Add `#include <cctype>`, and after `in >> command;`:

```cpp
for (char& c : command) {
    c = static_cast<char>(std::toupper(static_cast<unsigned char>(c)));
}
```

Everything after it compares against capitals, so nothing else changes.
:::
:::

::: task 4 A SPEED command
Add `SPEED v` to the interpreter. It accepts a speed from 0 to 1 m/s and prints `Speed set to v m/s`. A missing number, or one outside that range, prints `SPEED needs a number from 0 to 1`.

::: solution
```cpp
} else if (command == "SPEED") {
    double v = 0.0;
    if (in >> v && v >= 0.0 && v <= 1.0) {
        std::cout << "Speed set to " << v << " m/s\n";
    } else {
        std::cout << "SPEED needs a number from 0 to 1\n";
    }
}
```

`&&` stops at the first false part (lesson 1.7), so `v` is only compared if it was read.
:::
:::

::: task 4 Key and value
A sensor reports its position as text like `x=1.25,y=0.8`. Use `find` and `substr` to cut out the two numbers, turn them into `double`s with `std::stod`, and print their sum, 2.05.

::: solution
```cpp
#include <cstddef>
#include <iostream>
#include <string>

int main() {
    std::string text = "x=1.25,y=0.8";
    std::size_t comma = text.find(',');
    std::string first = text.substr(0, comma);       // "x=1.25"
    std::string second = text.substr(comma + 1);     // "y=0.8"
    double x = std::stod(first.substr(first.find('=') + 1));
    double y = std::stod(second.substr(second.find('=') + 1));
    std::cout << x + y << "\n";
}
```

A real program would check each `find` against `std::string::npos` before using it.
:::
:::

::: task 3 Find the bug
This never prints `Stopping`, even when the operator types `STOP`. Why?

```cpp
std::string command;
std::getline(std::cin, command);
if (command == "STOP ") {
    std::cout << "Stopping\n";
}
```

::: solution
There is a space after `STOP` inside the quotes, so it only matches a line that ends in a space. Printing the command as `"[" << command << "]"` would have shown the difference. Reading the command with `>>` from an `std::istringstream` instead of using the whole line also drops stray spaces.
:::
:::

## Check yourself

::: check
Q: What is `std::string("MOVE 1.5").find(' ')`?
- 5
* 4
- 1
Why: Indexes start at 0: `M` 0, `O` 1, `V` 2, `E` 3, and the space is 4.

Q: What does `line.substr(5)` give for `"MOVE 1.5"`?
* `"1.5"`
- `"MOVE "`
- `"1"`
Why: With one argument, `substr` gives everything from that index to the end.

Q: What does `find` return when the character is not there?
- -1
- 0
* `std::string::npos`
Why: It is a special value that no real index can have. Compare against it before using the result.

Q: Why read a command's number with `std::istringstream` rather than `std::stod`?
- It is faster
* A bad number makes the read fail, which can be checked, instead of stopping the program
- `std::stod` cannot read decimals
Why: `std::stod` throws an error on text that is not a number.
:::

## Key terms

| Term | Meaning |
|---|---|
| `std::string` | A piece of text that can grow, from `<string>`. |
| `find` | Gives the index where something first appears, or `std::string::npos`. |
| `substr` | Gives a piece of a string: from a start, for a length. |
| `std::stod`, `std::stoi` | Turn text into a `double` or an `int`. |
| `std::to_string` | Turns a number into text. |
| `std::istringstream` | Reads from a string with `>>`, like `std::cin`. |
| `std::ostringstream` | Collects `<<` output into a string. |
| Escape sequence | A backslash and a character standing for one that cannot be typed, such as `\n`. |
| Interpreter | A program that reads commands and carries them out. |
