title: Your first program
minutes: 40
robot: When a robot switches on, the first thing anyone wants to know is whether it is ready. In this lesson you write, from an empty page, the program that tells them.
can:
  - write a complete C++ program from an empty file
  - print text, numbers and several values on one line
  - use comments to explain your code to the next reader
  - compile and run a program on your own computer, when you are ready to
---

## Before you start

::: check
Q: In lesson 1.1, which line does every C++ program need, because the computer starts there?
- `#include <iostream>`
* `int main() {` and the braces that belong to it
- `return 0;`
Why: The computer starts at `main`. `#include <iostream>` is needed only when the program prints, and `return 0;` can even be left out of `main`, as you will see.
:::

## Starting from nothing

In the last lesson you read a program someone else wrote. Now you write one. Every C++ program you write in this part of the course begins from the same four lines, so learn them as a shape:

```cpp
#include <iostream>

int main() {
}
```

This is a complete program. It compiles and runs, and it does nothing at all: `main` has no instructions in it. Everything you add goes between the braces.

## Saying something

The robot should report that it is ready. Put one statement inside `main`:

```cpp run
#include <iostream>

int main() {
    std::cout << "R2 ready\n";
}
```

```output
R2 ready
```

There is no `return 0;` here. In `main`, and only in `main`, C++ allows you to leave it out: reaching the closing brace means the same thing as returning zero. You will see programs written both ways.

## Printing numbers

`std::cout` prints numbers as well as text. A number is written without quotes:

```cpp run
#include <iostream>

int main() {
    std::cout << 12;
    std::cout << "\n";
    std::cout << 12.6;
    std::cout << "\n";
}
```

```output
12
12.6
```

The quotes make the difference. `"12"` is text that happens to look like a number: the computer prints the characters 1 and 2. `12` is a number: the computer can do arithmetic with it, which it cannot do with text. Try it:

```cpp run
#include <iostream>

int main() {
    std::cout << 12 + 3 << "\n";
    std::cout << "12 + 3" << "\n";
}
```

```output
15
12 + 3
```

The first line works the sum out and prints the answer. The second prints the text exactly as it is written.

## Several things on one line

You can send several things to `std::cout` in one statement by repeating `<<`. They are printed one after another, left to right, with nothing added between them, so put any spaces you want inside the quotes:

```cpp run
#include <iostream>

int main() {
    std::cout << "Battery: " << 12.6 << " V\n";
    std::cout << "Wheels: " << 4 << "\n";
}
```

```output
Battery: 12.6 V
Wheels: 4
```

Read `<<` as "and then": print "Battery: ", and then 12.6, and then " V" and a new line.

::: note A note on std::endl
You will see programs that end lines with `std::endl` instead of `"\n"`, as in `std::cout << "ready" << std::endl;`. Both start a new line. `std::endl` also forces the text out to the screen at once, which costs a little time. This course uses `"\n"`, and says so when forcing the output matters.
:::

## Comments

A **comment** is a note for people. The compiler ignores it completely. Anything after `//` on a line is a comment:

```cpp run
#include <iostream>

int main() {
    // Tell the operator the robot has started.
    std::cout << "R2 ready\n";
    std::cout << "Battery: " << 12.6 << " V\n";  // a full 3-cell battery is about 12.6 V
}
```

```output
R2 ready
Battery: 12.6 V
```

A good comment says *why*, not *what*. The code already says what it does. "Print the battery" is a poor comment on a line that prints the battery. "A full 3-cell battery is about 12.6 V" is a good one: it tells the reader something the code cannot.

For a longer note, a comment can also run over several lines between `/*` and `*/`:

```cpp
/* Start-up report for R2.
   Printed once, before the motors are switched on. */
```

## Running it on your own computer

You can do all of Part 1 in the browser, but sooner or later you will want to build programs on your own machine, and every robot program is built that way. Here is how, so you can try it whenever you like.

You need a **compiler**. On each system:

| System | How to get a compiler | Check it worked |
|---|---|---|
| Ubuntu or another Linux | `sudo apt install g++` | `g++ --version` |
| macOS | `xcode-select --install`, which installs `clang++` | `clang++ --version` |
| Windows | Install Visual Studio Community with "Desktop development with C++", or install WSL and follow the Linux line | `cl` in the Developer Command Prompt |

Then:

1. Make a folder for your work and open a terminal in it.
2. Create a file called `ready.cpp` with any text editor, and type the program from "Saying something" above.
3. Compile it: `g++ ready.cpp -o ready` (on macOS use `clang++` in place of `g++`). This makes a program called `ready`.
4. Run it: `./ready` on Linux and macOS, `ready.exe` on Windows.

If step 3 prints nothing, it worked: a compiler is silent when there is nothing wrong. If it prints errors, read the first one, as lesson 1.1 showed.

::: warn Common mistakes at this stage
- **Saving the file as `ready.cpp.txt`.** Some editors add `.txt` without saying so. The file must end in `.cpp`.
- **Running the source instead of the program.** `./ready.cpp` does not work: the `.cpp` file is your source code. Run the program the compiler made.
- **Forgetting to compile again.** After you change `ready.cpp`, the old program does not change. Compile again, then run.
- **Missing spaces in the output.** `<< "Battery:" << 12.6` prints `Battery:12.6`. Spaces only appear where you put them.
:::

## Tasks

::: task 5 The full start-up report
Write a program, from an empty `main`, that prints exactly these three lines:

```text
Robot R2 ready
Battery: 12.4 V
Top speed: 1.5 m/s
```

::: solution
```cpp
#include <iostream>

int main() {
    std::cout << "Robot R2 ready\n";
    std::cout << "Battery: " << 12.4 << " V\n";
    std::cout << "Top speed: " << 1.5 << " m/s\n";
}
```

The numbers could also be written inside the text, as `"Battery: 12.4 V\n"`. Both print the same. Keeping them as numbers is a good habit, because in the next lesson those numbers will come from the robot instead of being typed in.
:::
:::

::: task 4 Let the computer do the sum
A robot has 2 wheels on each side. Print `Wheels: ` followed by the total, without working it out yourself: let the program add 2 and 2.

::: solution
```cpp
#include <iostream>

int main() {
    std::cout << "Wheels: " << 2 + 2 << "\n";
}
```

The `2 + 2` is outside the quotes, so it is worked out to 4 before it is printed. Inside quotes it would be printed as the text `2 + 2`.
:::
:::

::: task 3 Spot the missing spaces
This program is meant to print `Battery: 12.6 V`. Before running it, say what it prints instead, then fix it.

```cpp
std::cout << "Battery:" << 12.6 << "V\n";
```

::: solution
It prints `Battery:12.6V`, because `<<` adds nothing between the parts. Put the spaces inside the quotes:

```cpp
std::cout << "Battery: " << 12.6 << " V\n";
```
:::
:::

::: task 3 Build it on your computer
Install a compiler as shown above, then compile and run your program from the first task on your own machine. Then change the battery to `11.9`, and run the program again without compiling. What do you see, and why?

::: solution
You still see `12.4`. The program you ran was made from the old source code. Changing `ready.cpp` does not change the program until you compile again. Compile, run, and you will see `11.9`.
:::
:::

## Check yourself

::: check
Q: What does `std::cout << "12 + 3";` print?
- `15`
* `12 + 3`
- Nothing, it is an error
Why: Inside quotes, everything is text and is printed exactly as written. Without the quotes, `12 + 3` would be worked out to 15.

Q: Which line prints `Speed: 1.5 m/s` exactly?
- `std::cout << "Speed:" << 1.5 << "m/s\n";`
* `std::cout << "Speed: " << 1.5 << " m/s\n";`
- `std::cout << "Speed: " 1.5 " m/s\n";`
Why: `<<` puts nothing between the parts, so the spaces must be inside the quotes; and every part needs its own `<<`, which the third line is missing.

Q: What does the compiler do with a comment?
- It prints it when the program runs
* It ignores it
- It checks the comment for spelling
Why: Comments are only for people reading the code. They change nothing about the program.

Q: You changed your `.cpp` file, ran the program again, and nothing changed. What did you forget?
- To save a comment
- To add `return 0;`
* To compile again before running
Why: The program is made from the source code at the moment you compile. A change to the source needs a new compile before it shows up.
:::

## Key terms

| Term | Meaning |
|---|---|
| Comment | A note for people, ignored by the compiler. `//` to the end of the line, or between `/*` and `*/`. |
| `<<` | Sends what follows it to `std::cout`. Repeat it to print several things in one statement. |
| Text (a string) | Characters between double quotes, printed exactly as written. |
| Number | Written without quotes; the program can calculate with it. |
| Compile | Turn your source code into a program, for example with `g++ ready.cpp -o ready`. |
