title: What a program is
minutes: 30
robot: A robot does nothing on its own. Every move it makes, it makes because a list of instructions told it to, one step after another. That list is a program.
can:
  - say what a program is, in one sentence
  - explain the difference between source code and the program a computer runs
  - say what a compiler does, and why C++ needs one
  - read a short C++ program and say what each line does
  - run a program and change what it prints
---

## Before you start

You do not need to know anything yet. These two questions are only to get you thinking.

::: check
Q: A robot arm is told: "close the gripper", "lift 10 cm", "move left 20 cm", "open the gripper". It does them in a different order: it lifts first, then closes the gripper. What happens?
- Nothing different, the order does not matter
* It lifts an empty gripper, then closes it on nothing, and the part stays where it was
- The robot refuses to move
Why: The same steps in a different order do something different. A computer follows instructions in exactly the order it is given them, which is the first thing to understand about programming.
:::

## Instructions, in order

Think of how you would explain to a new worker how to pick up a box from a shelf. You would not say "pick up the box". You would say: walk to the shelf, reach the box, close your hands round it, lift, step back. Each step is small, and the order matters.

A robot needs the same, only more so. It understands nothing about boxes or shelves. It can only follow small, exact instructions, such as "set the left motor to half speed" or "read the distance sensor", one after another, in the order they are written.

A **program** is that list of instructions, written down so a computer can follow it.

::: note What "computer" means here
Every robot has at least one computer inside it. It may be a small chip on a circuit board (a microcontroller) or a full computer like a laptop's. When this course says "the computer", it means whichever one runs the robot's program.
:::

## The computer speaks only numbers

The computer inside a robot does not understand English, or C++. At the bottom, it understands only **machine code**: long rows of numbers, each one telling the processor to do something tiny, like add two numbers or copy a value from one place to another. Writing a robot's program directly in machine code is possible, and it is how the earliest computers were programmed, but it is slow and almost impossible to read.

So people write programs in a **programming language** that people can read, such as C++, and a tool translates it into machine code.

## Source code and the compiler

The text you write in C++ is called **source code**. It is saved in a plain text file, usually with a name ending in `.cpp`.

A **compiler** is the program that translates source code into machine code. It reads your whole file, checks that it follows the rules of C++, and, if it does, writes out a program the computer can run.

| Step | What it is | Example |
|---|---|---|
| 1. You write | Source code, in a text file | `robot.cpp` |
| 2. The compiler translates | Checks the rules, writes machine code | `g++ robot.cpp -o robot` |
| 3. The computer runs | The program does what the instructions say | `./robot` |

If your source code breaks a rule of C++, the compiler stops at step 2 and tells you where and why. It never runs a program that does not follow the rules. That can feel strict at first, but it is one of the reasons C++ is trusted in robots: many mistakes are caught before the robot ever moves.

## A first look at C++

Here is a complete C++ program. It makes a robot report three things about itself when it starts up. Press **Run**: the code is compiled and run for you, and what it prints appears underneath.

```cpp run
#include <iostream>

int main() {
    std::cout << "Robot starting\n";
    std::cout << "Battery checked\n";
    std::cout << "Ready to drive\n";
    return 0;
}
```

```output
Robot starting
Battery checked
Ready to drive
```

You can edit the code in the box. Try changing `Ready to drive` to `Ready to work` and press Run again.

## Reading it line by line

This short program already has every part that every C++ program has. Here is what each line does.

`#include <iostream>` asks for a part of C++ that is not switched on by default: the part that can print text (the "i" and "o" in iostream stand for input and output). Without this line, the program would not know what `std::cout` is.

`int main() {` starts the **main function**. Every C++ program has exactly one function called `main`, and it is where the computer starts. Everything between the opening brace `{` and the closing brace `}` belongs to `main`.

`std::cout << "Robot starting\n";` prints a line. `std::cout` is the screen (it is read "standard c-out", for character output). The `<<` sends what is on its right to the screen. The text between the double quotes is printed exactly as written. The `\n` at the end means "go to a new line" and is not printed itself.

`;` ends the instruction. Every instruction in C++ ends with a semicolon, the way a sentence ends with a full stop.

`return 0;` ends the program and tells whoever started it that everything went well. Zero means "no problem".

`}` closes `main`.

## Order matters

The computer runs the instructions inside `main` from top to bottom, one at a time. Change the order and you change what happens. Run this version, where the robot claims to be ready before it has checked its battery:

```cpp run
#include <iostream>

int main() {
    std::cout << "Ready to drive\n";
    std::cout << "Robot starting\n";
    std::cout << "Battery checked\n";
    return 0;
}
```

```output
Ready to drive
Robot starting
Battery checked
```

The program is still valid C++ and the compiler is perfectly happy with it. It is simply wrong about the robot. The compiler checks the rules of the language, not whether your instructions make sense. Making them make sense is your job.

## When the compiler says no

Leave out a semicolon and the program breaks a rule. Try it: press Run on this one.

```cpp run fails
#include <iostream>

int main() {
    std::cout << "Robot starting\n"
    std::cout << "Battery checked\n";
    return 0;
}
```

The compiler refuses, and its message says something like:

```text
error: expected ';' before 'std'
```

Read it slowly: it expected a `;`, and it noticed the problem just before the word `std` on the next line. The compiler often notices a missing semicolon at the start of the following line, because only then can it tell the instruction did not end. Put the semicolon back and the program runs again.

::: warn Common mistakes at this stage
- **A missing semicolon.** The compiler points at the next line. Look at the end of the line before it.
- **Curly quotes.** Text copied from a word processor may use the quote marks used in books, which C++ does not understand. Type the quotes yourself in a code editor.
- **A misspelt name.** `std::count` or `Main` is not the same as `std::cout` or `main`. C++ cares about every letter, and about capitals.
- **Forgetting `#include <iostream>`.** The compiler says it does not know `cout`.
:::

## Tasks

Try each task in the example box above before you open the solution. Getting it wrong first is part of learning it.

::: task 5 Give the robot a name
Change the first example so that it prints `Robot R2 starting` instead of `Robot starting`. Run it to check.

::: solution
Only the text inside the quotes changes:

```cpp
std::cout << "Robot R2 starting\n";
```

Everything between the double quotes is printed exactly as you write it.
:::
:::

::: task 4 One more check
Add a line so that the robot also reports `Sensors checked`, after the battery and before it says it is ready. Run it and make sure the four lines come out in that order.

::: solution
```cpp
#include <iostream>

int main() {
    std::cout << "Robot starting\n";
    std::cout << "Battery checked\n";
    std::cout << "Sensors checked\n";
    std::cout << "Ready to drive\n";
    return 0;
}
```

The new line goes between the battery line and the ready line, because the program runs from top to bottom.
:::
:::

::: task 4 What happens without the new line?
In the first example, remove the `\n` from the end of every line, so that the first line is `std::cout << "Robot starting";`. Before you run it, write down what you expect it to print. Then run it.

::: solution
It prints everything on one line, with no spaces between the parts:

```text
Robot startingBattery checkedReady to drive
```

Nothing tells the screen to start a new line, so the next text carries on straight after the last. `\n` is the instruction that moves to a new line, and you have to ask for it every time.
:::
:::

::: task 3 Find the two mistakes
This program has two mistakes that stop it compiling. Find them by reading, then fix them in an example box and run it.

```cpp
#include <iostream>

int main() {
    std::cout << "Robot starting\n";
    std::Cout << "Battery checked\n";
    std::cout << "Ready to drive\n"
    return 0;
}
```

::: solution
`std::Cout` should be `std::cout`: C++ treats capital and small letters as different, so `Cout` is a name it has never heard of. And the `Ready to drive` line is missing its semicolon. The compiler reports one of them first; fix it, run again, and it reports the other. Fixing errors one at a time, from the top, is the normal way to work.
:::
:::

## Check yourself

::: check
Q: What does a compiler do?
- It runs your program line by line as you type it
* It checks your source code follows the rules of C++ and translates it into machine code the computer can run
- It finds and fixes the mistakes in your program for you
Why: The compiler translates. It tells you about mistakes that break the rules of the language, but it does not fix them, and it does not catch instructions that are valid C++ but wrong about the robot.

Q: Where does every C++ program start running?
- At the first line of the file
- At `#include <iostream>`
* At the start of the function called `main`
Why: The computer always starts at `main`. Lines such as `#include` are instructions to the compiler, not steps the program performs.

Q: The robot program prints "Ready to drive" before "Battery checked". The compiler gave no error. Why not?
- The compiler did not read the whole file
* The program follows the rules of C++; the compiler does not check whether the order makes sense for the robot
- Printing order is chosen at random
Why: A program can be perfectly valid C++ and still do the wrong thing. The compiler checks the language, you check the meaning.

Q: What does `\n` inside the quotes do?
- It prints a backslash and the letter n
* It starts a new line on the screen
- It ends the program
Why: `\n` is a special pair of characters meaning "new line". It is not printed itself.
:::

## Key terms

| Term | Meaning |
|---|---|
| Program | A list of instructions a computer follows, in order. |
| Source code | The program as you write it, in a language people can read, such as C++. |
| Machine code | The numbers the computer's processor actually runs. |
| Compiler | The tool that checks source code and translates it into machine code. |
| `main` | The function where every C++ program starts. |
| `std::cout` | The screen, as far as a C++ program is concerned: what you send to it with `<<` is printed. |
| Statement | One instruction, ending with a semicolon. |
