title: The stack and the heap
minutes: 55
robot: A robot's computer has a fixed amount of memory, and a small robot's microcontroller may have only a few hundred kilobytes. Its control loop must run on time, every time, a thousand times a second. To write code that fits and keeps time, you need to know where each piece of data lives, how long it lives there, and what it costs to get more. This lesson looks under the variables at the memory itself.
can:
  - say how much memory common types take, and why a struct can take more than its members
  - describe the stack, and why local variables disappear when a function returns
  - say when an object's destructor runs, and in what order
  - describe the heap, and what `std::vector` keeps there
  - stop a vector from moving its data inside a control loop, with `reserve`
  - say what `static` does to a local variable
---

## Before you start

::: check
Q: In lesson 2.5, why was returning a reference to a local variable a bug?
- References cannot be returned
* The local variable was destroyed when the function returned
- It made a copy
Why: Lesson 2.5 promised that Part 4 would explain how long things live. This lesson is where that happens.
:::

## Every value takes space

Memory is a long row of **bytes**, each with a number called its **address**. A variable is some bytes at some address. `sizeof` tells you how many bytes a type takes:

```cpp run
#include <array>
#include <iostream>
#include <vector>

struct Pose {
    double x = 0.0;
    double y = 0.0;
    double heading_rad = 0.0;
};

struct Reading {
    int angle_deg = 0;
    double distance_m = 0.0;
};

int main() {
    std::cout << "char " << sizeof(char) << ", bool " << sizeof(bool) << ", int " << sizeof(int)
              << ", double " << sizeof(double) << ", long long " << sizeof(long long) << "\n";
    std::cout << "Pose " << sizeof(Pose) << ", Reading " << sizeof(Reading) << "\n";
    std::cout << "std::array<double, 360> " << sizeof(std::array<double, 360>) << "\n";
    std::vector<double> scan(360);
    std::cout << "std::vector<double> holding 360 readings " << sizeof(scan) << "\n";
}
```

```output
char 1, bool 1, int 4, double 8, long long 8
Pose 24, Reading 16
std::array<double, 360> 2880
std::vector<double> holding 360 readings 24
```

These are the sizes on a typical 64-bit computer with GCC; the C++ rules only fix some of them, and a small microcontroller can differ. Three things to notice:

- `Pose` is three `double`s, 3 times 8 bytes. No surprise.
- `Reading` is an `int` (4 bytes) and a `double` (8), but takes 16, not 12. The processor reads a `double` fastest from an address that is a multiple of 8, so the compiler leaves 4 empty bytes after the `int`. This is called **padding**. Put the largest members first and structs waste less.
- A `std::array` of 360 `double`s is all 2880 bytes, right there. But the `std::vector` holding the same 360 readings is only 24 bytes. Where are its readings? The rest of this lesson answers that.

## The stack

When a function is called, it gets a block of memory for its local variables, called its **stack frame**. When it calls another function, the new function's frame goes on top. When a function returns, its frame is removed, and its local variables are gone. Like a stack of plates, the last one put on is the first one taken off, which is where the name comes from: **the stack**.

This is why a variable made inside a function, or inside any pair of braces, exists only until its closing brace (lesson 1.7's scope). It is also why the reference in lesson 2.5 dangled: it named a variable in a frame that had already been removed.

The stack is fast. Making room for a local variable costs nothing more than moving a marker. But it is small: usually 8 MB for a program on Linux, and on a microcontroller perhaps a few kilobytes.

## Watching objects come and go

A destructor (lesson 3.5) runs when an object is destroyed. A class that prints in its constructor and its destructor shows exactly when that is:

```cpp run
#include <iostream>
#include <string>

class Tracer {
public:
    explicit Tracer(const std::string& name) : name_(name) {
        std::cout << "  make " << name_ << "\n";
    }
    ~Tracer() {
        std::cout << "  destroy " << name_ << "\n";
    }
private:
    std::string name_;
};

void read_sensor() {
    Tracer reading("reading");
    std::cout << "  reading the sensor\n";
}

int main() {
    std::cout << "main starts\n";
    Tracer robot("robot");
    for (int tick = 1; tick <= 2; ++tick) {
        std::cout << "tick " << tick << "\n";
        Tracer command("command");
        read_sensor();
    }
    std::cout << "main ends\n";
}
```

```output
main starts
  make robot
tick 1
  make command
  make reading
  reading the sensor
  destroy reading
  destroy command
tick 2
  make command
  make reading
  reading the sensor
  destroy reading
  destroy command
main ends
  destroy robot
```

Read it against the code:

- `reading` is destroyed as soon as `read_sensor` returns: its frame is gone.
- `command` is made fresh each time round the loop and destroyed at the end of each round, at the loop body's closing brace.
- `robot` lives until the very end of `main`.
- Objects are destroyed in the reverse order they were made: `reading` before `command`. The last plate on is the first off.

This is completely predictable, and C++ code relies on it. Lesson 4.3 uses it to make sure a port is always closed and a motor always stopped.

## The heap

Some data cannot live on the stack. It might be too big (a camera image), or its size might not be known until the program runs (a scan of however many readings arrive), or it might need to outlive the function that made it (a map that is built once and used for the whole run).

For that there is **the heap**: a large pool of memory that the program asks for while it runs, and gives back when it is done. Asking is slower than the stack, because the system has to find a free block of the right size, and the time it takes can vary.

You have been using the heap since lesson 2.1 without seeing it. A `std::vector` is a small object, those 24 bytes, holding the address of a block on the heap where the elements really are, plus how many there are and how much room the block has. `std::string` works the same way. When a vector is destroyed, its destructor gives the block back. You never have to.

## When a vector grows

A vector's block on the heap has room for a certain number of elements, its **capacity**. When `push_back` needs more room than that, the vector asks for a bigger block, moves every element into it, and gives the old one back:

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

int main() {
    std::vector<double> scan;
    std::size_t last = scan.capacity();
    int blocks = 0;
    std::cout << "capacity:";
    for (int i = 0; i < 360; ++i) {
        scan.push_back(1.0);
        if (scan.capacity() != last) {
            last = scan.capacity();
            ++blocks;
            std::cout << " " << last;
        }
    }
    std::cout << "\n" << blocks << " times it asked for a new block\n";

    std::vector<double> ready;
    ready.reserve(360);               // ask for room for 360, once, before the loop
    std::size_t before = ready.capacity();
    for (int i = 0; i < 360; ++i) {
        ready.push_back(1.0);
    }
    std::cout << "with reserve: capacity " << before << " before, " << ready.capacity() << " after\n";
}
```

```output
capacity: 1 2 4 8 16 32 64 128 256 512
10 times it asked for a new block
with reserve: capacity 360 before, 360 after
```

Without help, this vector asked for memory ten times, doubling each time, and every time after the first it moved all its readings into the new block. (Doubling is what GCC's library does; the C++ rules only promise that `push_back` is fast on average.) `reserve(360)` asks for room for 360 once, so filling it never moves anything.

This matters on a robot. A control loop that runs a thousand times a second must take about the same time every time; a loop that sometimes stops to ask for memory and move data does not. The rule in robot code is: **ask for memory before the loop starts, not inside it.** Make your vectors and `reserve` them at start-up; inside the loop, fill them and `clear()` them. `clear()` removes the elements but keeps the capacity, so the next tick reuses the same block.

## Too big for the stack

```cpp
int main() {
    std::array<unsigned char, 3840 * 2160 * 3> frame{};   // one 4K colour image: about 25 MB
}
```

This compiles. It crashes the moment it runs, usually with `Segmentation fault`, because 25 MB does not fit in an 8 MB stack. This is a **stack overflow**. The same image in a `std::vector<unsigned char>(3840 * 2160 * 3)` is fine: the vector itself is 24 bytes on the stack, and the 25 MB are on the heap. Big data goes on the heap, and `std::vector` is the usual way to put it there.

## Static: for the whole run

A local variable marked `static` is not on the stack at all. It is made the first time the function runs and lives until the program ends, keeping its value between calls:

```cpp run
#include <iostream>

int next_message_id() {
    static int id = 0;      // made once, kept between calls
    ++id;
    return id;
}

int main() {
    std::cout << next_message_id() << " " << next_message_id() << " " << next_message_id() << "\n";
}
```

```output
1 2 3
```

Variables made outside any function, like the `const double pi` of earlier lessons, live for the whole run too. `static` storage is fine for constants and for something like a message counter. For anything else, prefer a member of an object, where it is clear who changes it.

So every object has one of three kinds of lifetime:

| Kind | Where | Lives |
|---|---|---|
| Automatic | the stack | until the end of its block |
| Dynamic | the heap | until it is given back |
| Static | a fixed place | the whole run |

::: warn Common mistakes at this stage
- **Using something after its block has ended.** A reference to a local variable outlives the variable.
- **Huge arrays on the stack.** Use a `std::vector` for anything large.
- **Growing vectors inside a control loop.** `reserve` before the loop, and `clear` instead of making a new vector each tick.
- **Assuming sizes.** `sizeof(int)` is 4 on your computer; on some microcontrollers it is 2. Where an exact size matters, as in data sent to hardware, lesson 6.6 uses types such as `std::int32_t` that say their size.
- **A `static` local used as hidden state.** Two parts of the program then share it without knowing.
:::

## Tasks

::: task 5 Predict the order
Without running it, write down what this prints. Then run it.

```cpp
int main() {
    Tracer a("a");
    {
        Tracer b("b");
        Tracer c("c");
    }
    Tracer d("d");
}
```

::: solution
```text
  make a
  make b
  make c
  destroy c
  destroy b
  make d
  destroy d
  destroy a
```

`b` and `c` live in the inner braces and are destroyed, in reverse order, at its closing brace. `d` is made after that, and the end of `main` destroys `d` and then `a`.
:::
:::

::: task 5 Shrink the struct
`struct Sample { bool valid; double distance_m; bool too_close; double angle_rad; };` What does `sizeof(Sample)` print? Reorder the members to make it smaller, and check.

::: solution
32: each `bool` is followed by 7 bytes of padding so the next `double` starts on a multiple of 8. With the two `double`s first and the two `bool`s last it is 24: the two `bool`s share one 8-byte stretch at the end (the struct's size is rounded up to a multiple of 8, so that an array of them keeps every `double` lined up). Over 360 samples that saves 2880 bytes.
:::
:::

::: task 4 One block for every tick
Write a loop that runs 100 ticks; each tick, it fills a vector with 360 readings, then empties it with `clear()`. Make the vector once, before the loop, with `reserve(360)`. Print its capacity after the loop and count how many times the capacity changed.

::: solution
```cpp
std::vector<double> scan;
scan.reserve(360);
int changes = 0;
std::size_t last = scan.capacity();
for (int tick = 0; tick < 100; ++tick) {
    for (int i = 0; i < 360; ++i) {
        scan.push_back(2.0);
    }
    // ... use the scan ...
    scan.clear();
    if (scan.capacity() != last) {
        ++changes;
        last = scan.capacity();
    }
}
std::cout << scan.capacity() << " " << changes << "\n";
```

It prints `360 0`: the same block of memory is used for all 100 ticks. Making a new vector inside the loop would ask for memory a hundred times or more.
:::
:::

::: task 3 Explain the dangle
In terms of stack frames, explain why this is a bug: `const double& latest() { double reading = 1.2; return reading; }`.

::: solution
`reading` lives in `latest`'s stack frame. When `latest` returns, its frame is removed, and the caller's reference names a place on the stack that no longer belongs to any variable. The next function called may put its own frame there and overwrite it. Return `double` by value.
:::
:::

## Check yourself

::: check
Q: Where does a `std::vector<double>` of a million readings keep the readings?
- On the stack, inside the vector
* On the heap; the vector itself holds only their address, the size and the capacity
- In static storage
Why: That is why `sizeof` of the vector is 24 bytes whatever it holds.

Q: In what order are two local objects destroyed?
* The reverse of the order they were made
- The order they were made
- Any order
Why: The last made is the first destroyed, as with a stack of plates.

Q: Why use `reserve` before a control loop?
- It makes the vector use less memory
* So the vector never has to ask for memory and move its elements while the loop runs
- `push_back` does not work without it
Why: A control loop must take the same time every tick.

Q: What happens to a `static` local variable when its function returns?
- It is destroyed
* Nothing: it keeps its value until the program ends
- It is reset to 0
Why: It is made once, the first time, and lives for the whole run.
:::

## Key terms

| Term | Meaning |
|---|---|
| Byte | The unit of memory; each has an address. |
| `sizeof` | How many bytes a type or value takes. |
| Padding | Unused bytes the compiler adds so members sit at fast addresses. |
| The stack | Where local variables live, in a frame for each running function. |
| Stack frame | The memory one call of a function uses for its locals. |
| Stack overflow | Running out of stack, usually by a huge local or very deep calls. |
| The heap | Memory asked for while running, for large or long-lived data. |
| Capacity | How many elements a vector has room for before it needs a bigger block. |
| `reserve` | Asks a vector for room for a number of elements, up front. |
| Lifetime | When an object is made and when it is destroyed. |
| `static` | Storage that lasts for the whole run of the program. |
