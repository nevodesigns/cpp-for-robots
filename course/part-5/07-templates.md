title: Templates
minutes: 60
robot: Lesson 5.2's median filter cleaned up distance readings, which are `double`s. The wheel encoders give `int` tick counts, which glitch too; the temperature sensor gives `float`s. Writing the same filter three times, once per type, means three copies to keep correct. And lesson 5.1's ring buffer held exactly 5 `double`s, when one sensor needs the last 5 and another the last 100. A template is code with the type, or a number, left as a blank to fill in. This lesson writes the ring buffer and the median filter once, for any type and any size.
can:
  - write a function template and let C++ work out its type
  - write a class template with a type and a size as parameters
  - check a template's requirements with `static_assert`
  - build a median filter for any kind of reading on top of a ring buffer
  - say why templates live in headers
  - read the first line of a template error, and ignore the rest
---

## Before you start

::: check
Q: What do `std::vector<double>`, `std::array<int, 4>` and `std::unique_ptr<Camera>` have in common?
* Each is one piece of code with the type in angle brackets filled in
- They all hold their data on the heap
- They are all containers
Why: They are templates. You have been using them since Part 2; this lesson writes your own.
:::

## A function template

```cpp run
#include <iostream>

template <typename T>
T clamp_value(T value, T low, T high) {
    if (value < low) {
        return low;
    }
    if (high < value) {
        return high;
    }
    return value;
}

int main() {
    std::cout << clamp_value(2.7, -1.0, 1.0) << "\n";          // T is double
    std::cout << clamp_value(5000, 0, 4095) << "\n";           // T is int: a 12-bit motor command
    std::cout << clamp_value('z', 'a', 'f') << "\n";           // T is char
}
```

```output
1
4095
f
```

- `template <typename T>` says: what follows is a pattern, and `T` stands for a type to be filled in.
- Inside, `T` is used like any type.
- At each call, C++ looks at the arguments, works out what `T` must be, and writes the function for that type. This is called **deduction**, and the version it writes is an **instantiation** of the template. Here, three versions were made: for `double`, `int` and `char`.

The template only asks two things of `T`: that values can be compared with `<`, and copied. Any type that can do those works, including your own if you gave it an `operator<` (lesson 3.3). This is the same idea as an interface (lesson 3.5), checked while compiling instead of while running.

Deduction is strict. Every `T` must come out the same:

```text
error: no matching function for call to 'clamp_value(int, double, double)'
note:   deduced conflicting types for parameter 'T' ('int' and 'double')
```

That is from `clamp_value(5, 0.0, 2.0)`: the `5` says `T` is `int`, and the `0.0` says `double`. Write `5.0`, or name the type yourself: `clamp_value<double>(5, 0.0, 2.0)`.

## A class template: the ring buffer, for any type and size

Lesson 5.1's `RingBuffer` held 5 `double`s. With two template parameters, a type `T` and a size `N`, it holds any number of anything:

::: scene templated
glitch: 1
:::

```cpp run
#include <array>
#include <cstddef>
#include <iostream>

template <typename T, std::size_t N>
class RingBuffer {
    static_assert(N > 0, "a ring buffer needs at least one slot");
public:
    void push(const T& value) {
        data_[next_] = value;
        next_ = (next_ + 1) % N;
        if (count_ < N) {
            ++count_;
        }
    }
    std::size_t count() const { return count_; }
    bool full() const { return count_ == N; }
    const T& operator[](std::size_t i) const { return data_[i]; }     // slot i, not in time order

private:
    std::array<T, N> data_{};
    std::size_t next_ = 0;
    std::size_t count_ = 0;
};

int main() {
    RingBuffer<double, 3> distances;
    RingBuffer<int, 100> ticks;
    for (double d : {1.2, 1.1, 1.0, 0.9}) {
        distances.push(d);
    }
    for (int i = 0; i < 250; ++i) {
        ticks.push(i);
    }
    std::cout << "distances: " << distances.count() << " kept, full " << std::boolalpha << distances.full() << "\n";
    std::cout << "ticks: " << ticks.count() << " kept, sizeof " << sizeof(ticks) << " bytes\n";
}
```

```output
distances: 3 kept, full true
ticks: 100 kept, sizeof 416 bytes
```

- `template <typename T, std::size_t N>` takes a type and a number. A template parameter that is a number, not a type, is called a **non-type template parameter**. Its value must be known when compiling, which is exactly why `std::array<T, N>` inside can use it.
- `RingBuffer<double, 3>` and `RingBuffer<int, 100>` are two different classes, written by C++ from the one template.
- `sizeof(ticks)` is 416: 100 `int`s of 4 bytes, plus the two counters. The whole buffer is inside the object, as before; no memory is asked for while running, whatever `N` is.
- `operator[]` lets code read slot `i` with `buffer[i]`, the way a vector does.

`static_assert(N > 0, "...")` is checked while compiling. `RingBuffer<double, 0>` would otherwise compile and then divide by zero in `% N` while running. Instead it stops the build:

```text
error: static assertion failed: a ring buffer needs at least one slot
```

Write a `static_assert` for every requirement a template has that the compiler would not otherwise catch. It turns a mistake into a clear message at the line that made it.

## A median filter for any reading

Now the filter from lesson 5.2, built on the ring buffer, once, for any type and size:

```cpp run
#include <algorithm>
#include <array>
#include <cstddef>
#include <iostream>

template <typename T, std::size_t N>
class RingBuffer {
    static_assert(N > 0, "a ring buffer needs at least one slot");
public:
    void push(const T& value) {
        data_[next_] = value;
        next_ = (next_ + 1) % N;
        if (count_ < N) {
            ++count_;
        }
    }
    std::size_t count() const { return count_; }
    const T& operator[](std::size_t i) const { return data_[i]; }
private:
    std::array<T, N> data_{};
    std::size_t next_ = 0;
    std::size_t count_ = 0;
};

template <typename T, std::size_t N>
class MedianFilter {
    static_assert(N % 2 == 1, "a median filter needs an odd window, so there is one middle value");
public:
    T update(const T& reading) {
        window_.push(reading);
        std::array<T, N> sorted{};
        std::size_t n = window_.count();
        for (std::size_t i = 0; i < n; ++i) {
            sorted[i] = window_[i];
        }
        std::nth_element(sorted.begin(), sorted.begin() + n / 2, sorted.begin() + n);
        return sorted[n / 2];
    }
private:
    RingBuffer<T, N> window_;
};

int main() {
    MedianFilter<double, 5> sonar;
    MedianFilter<int, 3> encoder;

    std::cout << "sonar:";
    for (double d : {2.00, 1.95, 0.12, 1.85, 1.80}) {
        std::cout << " " << sonar.update(d);
    }
    std::cout << "\nencoder:";
    for (int t : {100, 102, 9999, 106, 108}) {
        std::cout << " " << encoder.update(t);
    }
    std::cout << "\n";
}
```

```output
sonar: 2 2 1.95 1.95 1.85
encoder: 100 102 102 106 108
```

The same class cleans up a sonar's `double`s with a window of 5 and an encoder's `int`s with a window of 3. The encoder's glitch, 9999 (a corrupted reading, from electrical noise on the wire), never gets out, even while it is still one of the three readings in the window, as it is for the last two. The demo shows what that glitch costs. A robot works out how far it has driven by adding up its encoder's ticks: this is called **odometry**. Two estimates use the same tick counts, one raw and one through a `MedianFilter<int, 3>`. Each glitch of 9999 ticks makes the raw estimate leap about 3 m ahead of where the robot really is; the filtered one stays with it.

The filter copies the readings into a local `std::array` before `nth_element`, because finding the median reorders what it works on, and the ring buffer's order must be kept for the next push. It is a `std::array<T, N>`, so even this copy asks for no memory: the whole filter is safe to run inside a control loop.

The `static_assert` here says something about how a median works: with an even window there are two middle values, and this filter would quietly pick one. Requiring an odd `N` makes the choice impossible to get wrong.

## Templates live in headers

A template is not code yet; it is a pattern for making code. C++ writes the real function or class at each place it is used, so at that place it must see the whole template, body included. That means a template goes *entirely* in a header, unlike lesson 2.6's functions, whose bodies went in source files.

```cpp
// ring_buffer.h
#pragma once
#include <array>
#include <cstddef>

template <typename T, std::size_t N>
class RingBuffer {
    // ... all of it, with every member function's body ...
};
```

This does not cause the `multiple definition` error of lesson 2.6: templates are allowed to be defined in several files, as long as every definition is the same, which a header guarantees.

## Reading template errors

Template errors are famous for their length. When a type does not fit a template, the compiler reports where inside the template it went wrong, then every step of how it got there. Make a `MedianFilter<Vec2, 3>` from lesson 3.3's `Vec2`, which has no `operator<`, and GCC prints 113 lines. The first error among them is:

```text
error: no match for 'operator<' (operand types are 'Vec2' and 'Vec2')
```

Read the first `error:` line, which names what is missing, and the line of *your* code that is mentioned, which says where you asked for it. Most of the rest is the library's inside. This is one more reason to write `static_assert`s: your message, in your words, comes first.

## When to write a template

Write a template when the same logic really does apply to several types, as a ring buffer, a filter or a clamp does. Do not make code a template "in case": a template is harder to read, slower to compile, and its errors are harder to understand. Most robot code is written for the types it uses; templates are for the small set of tools, containers and filters underneath, which is exactly where the standard library uses them.

::: warn Common mistakes at this stage
- **Mixed argument types.** `clamp_value(5, 0.0, 2.0)` cannot decide what `T` is. Make the types agree, or write `<double>`.
- **A template's body in a source file.** Other files then cannot use it, and the linker reports `undefined reference`. Put it all in the header.
- **Requirements that are not checked.** If a template needs `N > 0` or an odd size, `static_assert` it.
- **Templates everywhere.** Use them for the few pieces that are truly the same for many types.
- **Reading the whole error.** Start at the first `error:` line and the line of your own code.
:::

## Tasks

::: task 5 A template for the bigger
Write `template <typename T> T larger(T a, T b)` and use it on two `double`s, two `int`s and two `std::string`s. What does "larger" mean for strings?

::: solution
```cpp
template <typename T>
T larger(T a, T b) {
    return a < b ? b : a;
}
```

`larger(0.4, 0.7)` is 0.7 and `larger(3, 9)` is 9. For strings, `<` is dictionary order (lesson 2.2), so `larger(std::string("left"), std::string("right"))` is `"right"`. (Two string literals, `larger("left", "right")`, would compare their addresses in memory, which is meaningless: one more reason quoted text is not a `std::string`.)
:::
:::

::: task 5 An average for the ring buffer
Add `T average() const` to `RingBuffer`, adding up the first `count()` slots. Use it on a `RingBuffer<double, 4>` and on a `RingBuffer<int, 4>`. What goes wrong with the `int` one, and how would you fix it?

::: solution
```cpp
T average() const {
    T total{};
    for (std::size_t i = 0; i < count_; ++i) {
        total += data_[i];
    }
    return count_ ? total / static_cast<T>(count_) : T{};
}
```

For `double`s it is right. For `int`s, pushing 1, 2, 2 and 2 gives 7 / 4, which is 1 in whole numbers: the fraction is lost (lesson 1.4). A fix is to return `double` whatever `T` is: `double average() const`, adding into a `double total = 0.0;`. Templates make you think about every type that may be used, not just the one you had in mind.
:::
:::

::: task 4 A minimum size
Some filters need at least 3 readings to mean anything. Give `MedianFilter` a second `static_assert` that `N >= 3`, and check that `MedianFilter<double, 1>` no longer compiles. Is a median of 1 reading useful?

::: solution
```cpp
static_assert(N >= 3, "a median filter needs a window of at least 3");
```

A median of 1 is just the latest reading, which filters nothing, so a window of 1 is almost certainly a mistake in someone's settings. The `static_assert` turns it into a build error with an explanation.
:::
:::

::: task 3 Which should be a template?
Which of these is worth making a template? (a) A function that converts degrees to radians. (b) A queue of the last N messages of any kind. (c) The robot's `Motor` class. (d) A function returning the largest element of any container.

::: solution
(b) and (d): the same logic for any type, the kind of tool templates are for. (a) is fine as a `double` function; nobody needs radians as `int`s. (c) is one particular piece of hardware with its own rules; a template would add nothing but difficulty.
:::
:::

## Check yourself

::: check
Q: What does `template <typename T>` do?
- Makes `T` a variable
* Makes what follows a pattern in which `T` stands for a type to be filled in
- Declares a class called `T`
Why: C++ writes a version of the code for each type it is used with.

Q: Why does `clamp_value(5, 0.0, 2.0)` not compile?
* The arguments make `T` both `int` and `double`
- `clamp_value` cannot take `int`s
- 5 is out of range
Why: Every `T` must be deduced as the same type.

Q: What is `N` in `template <typename T, std::size_t N>`?
- A type
* A number known when compiling, such as a size
- A variable that can change while running
Why: It is a non-type template parameter; `std::array<T, N>` needs it fixed at compile time.

Q: Where should a template's member functions be defined?
- In a source file, like other functions
* In the header, with the rest of the template
- Anywhere
Why: C++ needs the whole template at each place it is used, to write the real code.
:::

## Key terms

| Term | Meaning |
|---|---|
| Template | A pattern for functions or classes, with types or values left to fill in. |
| `typename T` | A template parameter that stands for a type. |
| Deduction | C++ working out a template's types from the arguments. |
| Instantiation | The real function or class C++ writes from a template for particular types. |
| Non-type template parameter | A template parameter that is a value, such as a size. |
| `static_assert` | A check made while compiling, with a message if it fails. |
| Class template | A class written as a template: `RingBuffer<T, N>`. |
