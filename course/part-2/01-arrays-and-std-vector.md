title: Arrays and std::vector
minutes: 65
robot: A lidar spins on top of the robot and measures the distance to whatever is around it, once for every degree of a full turn: 360 distances, several times a second. Nobody writes 360 variables. This lesson shows how C++ keeps many values of the same kind in one variable, in order, and how to work through them.
can:
  - make a `std::vector`, read and change its elements, and find its size
  - explain why the first element is number 0
  - go through every element with a `for` loop
  - add elements as they arrive with `push_back`
  - keep a grid map in a vector of vectors
  - choose `std::array` for a list whose size never changes
  - use `std::size_t` and `long long` for counts that grow large
---

## Before you start

::: check
Q: How many times does `for (int i = 0; i < 360; ++i)` run?
- 359
* 360
- 361
Why: `i` goes from 0 to 359. Lesson 1.8 promised to explain why counting from 0 is normal in C++, and this lesson does.
:::

## A vector of readings

A `std::vector` holds any number of values of one type, one after another. It comes from `<vector>`:

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<double> scan = {2.4, 2.1, 1.9, 0.6, 0.55, 1.8};
    std::cout << "Readings: " << scan.size() << "\n";
    std::cout << "First: " << scan[0] << "\n";
    std::cout << "Fourth: " << scan[3] << "\n";
    std::cout << "Last: " << scan[scan.size() - 1] << "\n";
}
```

```output
Readings: 6
First: 2.4
Fourth: 0.6
Last: 1.8
```

- `std::vector<double>` is the type: a vector of `double`s. The type of the elements goes in the angle brackets.
- `{2.4, 2.1, ...}` gives its first values.
- `scan.size()` is how many elements it has. The dot means "this vector's own `size`"; a function that belongs to a type like this is called a **member function**.
- `scan[3]` is one element, chosen by its **index**, the number in square brackets.

Each element can be used like any other variable: printed, used in sums, or changed with `scan[3] = 0.65;`.

## Why the first element is number 0

The index is not "which one" but "how far from the start". The first element is 0 steps from the start, the second is 1 step, and the last of 6 is 5 steps. That is also how the computer finds an element: the vector's values sit side by side in memory, so element `i` is found by starting at the first and moving on `i` places. Counting from 0 makes that a single multiplication, with no "minus one" anywhere.

So a vector of `n` elements has indexes 0 to `n - 1`, and the loop that visits them all is the shape lesson 1.8 asked you to get used to: `i = 0; i < n`.

For a lidar this lines up nicely. If reading 0 is straight ahead and the readings go anticlockwise one degree apart, then the index *is* the angle in degrees: `scan[90]` is the distance to the robot's left.

::: scene lidar
index: 90
:::

The demo is a robot in a room with some boxes and a pillar. Its lidar's 360 readings are drawn as rays and plotted below by index. Choose an index with the slider and see which ray it is.

## Going through every element

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

int main() {
    std::vector<double> scan = {2.4, 2.1, 1.9, 0.6, 0.55, 1.8};
    for (std::size_t i = 0; i < scan.size(); ++i) {
        std::cout << i << ": " << scan[i] << " m\n";
    }
}
```

```output
0: 2.4 m
1: 2.1 m
2: 1.9 m
3: 0.6 m
4: 0.55 m
5: 1.8 m
```

The counter is a `std::size_t`, from `<cstddef>`, not an `int`. `std::size_t` is the type C++ uses for sizes and indexes. It holds only whole numbers from 0 upwards (it is **unsigned**), and it is big enough for the size of anything that fits in memory. `scan.size()` gives one, so the counter should be one too. With `int i`, GCC warns:

```text
warning: comparison of integer expressions of different signedness: 'int' and 'std::vector<double>::size_type' {aka 'long unsigned int'} [-Wsign-compare]
```

When you do not need the index, a **range-based `for`** is shorter, and cannot go out of range:

```cpp
for (double d : scan) {
    std::cout << d << " m\n";
}
```

Read it as "for each `double d` in `scan`". Each time round, `d` is a copy of the next element.

## The nearest obstacle

The robot's first question about a scan is nearly always: what is closest, and in which direction?

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

int main() {
    std::vector<double> scan = {2.4, 2.1, 1.9, 0.6, 0.55, 1.8};
    std::size_t nearest = 0;
    for (std::size_t i = 1; i < scan.size(); ++i) {
        if (scan[i] < scan[nearest]) {
            nearest = i;
        }
    }
    std::cout << "Nearest: " << scan[nearest] << " m at reading " << nearest << "\n";
}
```

```output
Nearest: 0.55 m at reading 4
```

It keeps the *index* of the smallest so far, not the value, because the index is the direction. It starts by assuming element 0 is nearest, then checks every other one against it. The demo shows the same search over all 360 readings.

## Adding elements as they arrive

A vector can grow. `push_back` adds an element at the end. Here the readings come from the input, and the program has to keep them all, because it cannot know the average until it has seen the last one:

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<double> readings;          // empty to start with
    double r = 0.0;
    while (std::cin >> r) {
        readings.push_back(r);
    }
    double total = 0.0;
    for (double d : readings) {
        total += d;
    }
    double average = total / readings.size();
    std::cout << readings.size() << " readings, average " << average << "\n";
    for (double d : readings) {
        std::cout << d << (d < average ? " closer" : " further") << "\n";
    }
}
```

```input
1.2 0.8 1.6 0.4
```

```output
4 readings, average 1
1.2 further
0.8 closer
1.6 further
0.4 closer
```

`readings.size()` is a `std::size_t`, and `total / readings.size()` turns it into a `double` for the division, so the fraction is kept.

A vector can also be made with a size and a starting value for every element. A lidar scan before any readings have come in might be 360 readings all at its maximum range:

```cpp
std::vector<double> scan(360, 8.0);   // 360 elements, each 8.0
```

Note the round brackets: `(360, 8.0)` means "360 of 8.0", while `{360, 8.0}` would be a vector of two elements, 360 and 8.0.

## Going past the end

A vector of 6 has no element 6. C++ does not check `scan[6]` for you: it reads whatever is in memory after the vector. That is **undefined behaviour**, the same phrase as for overflow in lesson 1.4. It might print rubbish, crash, or appear to work until the day it does not.

`scan.at(i)` does the same job as `scan[i]` but checks the index first. Past the end, it stops the program with a clear message:

```text
terminate called after throwing an instance of 'std::out_of_range'
  what():  vector::_M_range_check: __n (which is 10) >= this->size() (which is 6)
```

"Throwing" is how C++ reports an error that the code cannot carry on from; Part 5 shows how to catch one. For now, read the message: index 10 was asked for, and the size is 6. Use `at` while you are learning and whenever an index comes from outside the program, such as from the operator.

## A grid map

Lesson 1.8 printed a grid map. To keep one in memory, use a vector whose elements are vectors, one per row:

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

int main() {
    const std::size_t rows = 3, cols = 6;
    std::vector<std::vector<char>> grid(rows, std::vector<char>(cols, '.'));
    grid[1][2] = '#';
    grid[1][3] = '#';
    grid[2][0] = 'R';                      // the robot
    for (std::size_t r = 0; r < grid.size(); ++r) {
        for (std::size_t c = 0; c < grid[r].size(); ++c) {
            std::cout << grid[r][c];
        }
        std::cout << "\n";
    }
}
```

```output
......
..##..
R.....
```

`grid[1]` is row 1, itself a vector, and `grid[1][2]` is element 2 of that row. The first index picks the row and the second the column, as in a spreadsheet. Now the program can answer questions such as "is the square ahead of the robot free?" by looking at `grid[r][c + 1]`.

## std::array: a size that never changes

A robot has four wheels, and always will. For a list whose size is fixed when you write the program, `std::array` from `<array>` holds exactly that many elements:

```cpp run
#include <array>
#include <iostream>

int main() {
    std::array<double, 4> wheel_speeds = {0.5, 0.5, 0.48, 0.5};
    double slowest = wheel_speeds[0];
    for (double s : wheel_speeds) {
        if (s < slowest) {
            slowest = s;
        }
    }
    std::cout << wheel_speeds.size() << " wheels, slowest " << slowest << " m/s\n";
}
```

```output
4 wheels, slowest 0.48 m/s
```

The size is part of the type, `std::array<double, 4>`, so it cannot `push_back`. In exchange it needs no extra memory and no work to grow, which matters in code that runs a thousand times a second. Use `std::vector` when the number of elements changes and `std::array` when it does not.

::: note Plain arrays
You will see `double wheel_speeds[4];` in older code and in code for small microcontrollers. This is the array C++ inherited from C. It does not know its own size, and it turns into a pointer (Part 4) the moment you pass it to a function. `std::array` does the same job without those traps.
:::

## Bigger whole numbers

Lesson 1.4 found that an `int` tick count runs out after about 58 hours. When a count can grow past about two billion, use `long long`, which holds about nine billion billion:

```cpp run
#include <iostream>

int main() {
    const long long ticks_per_hour = 10240LL * 3600;   // 10 turns a second
    long long total_ticks = 0;
    for (int hour = 0; hour < 100; ++hour) {
        total_ticks += ticks_per_hour;
    }
    std::cout << "After 100 hours: " << total_ticks << " ticks\n";
}
```

```output
After 100 hours: 3686400000 ticks
```

The `LL` on `10240LL` makes that number a `long long`, so the multiplication is done in `long long`. Without it, `10240 * 3600` would be worked out in `int` first; it happens to fit, but a bigger sum would overflow before it was ever stored.

## Passing a vector to a function

A function can take a vector like any other value:

```cpp
double average(std::vector<double> readings) {
    double total = 0.0;
    for (double d : readings) {
        total += d;
    }
    return total / readings.size();
}
```

This works, but remember lesson 1.9: parameters are copies. Calling it copies every reading. For 360 readings, several times a second, that is wasted work. Lesson 2.5 shows how to pass a vector without copying it.

::: warn Common mistakes at this stage
- **Going one past the end.** `for (i = 0; i <= scan.size(); ++i)` reads `scan[scan.size()]`, which does not exist. Use `<`.
- **Indexing an empty vector.** `readings[0]` on an empty vector is undefined behaviour. Check `readings.empty()` or the size first.
- **Dividing by the size of an empty vector.** If no readings came in, the average divides by 0.
- **An `int` counter compared with `size()`.** Use `std::size_t`, or a range-based `for`.
- **Round and curly brackets mixed up.** `std::vector<int> v(3, 0)` is three zeros; `std::vector<int> v{3, 0}` is the two values 3 and 0.
- **Forgetting `#include <vector>`** or `<array>`.
:::

## Tasks

::: task 5 How many are close?
Make a vector of these readings: 1.2, 0.4, 2.2, 0.9, 0.3, 1.7. Count and print how many are closer than 1 m. It should print 3.

::: solution
```cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<double> scan = {1.2, 0.4, 2.2, 0.9, 0.3, 1.7};
    int close = 0;
    for (double d : scan) {
        if (d < 1.0) {
            ++close;
        }
    }
    std::cout << close << " readings closer than 1 m\n";
}
```
:::
:::

::: task 5 The furthest reading
Read readings from the input into a vector until it runs out. Print the furthest one and its index. For `1.2 3.4 0.8 2.9` it should print 3.4 at index 1. What should the program do if there are no readings at all?

::: solution
```cpp
#include <cstddef>
#include <iostream>
#include <vector>

int main() {
    std::vector<double> readings;
    double r = 0.0;
    while (std::cin >> r) {
        readings.push_back(r);
    }
    if (readings.empty()) {
        std::cout << "No readings\n";
        return 1;
    }
    std::size_t furthest = 0;
    for (std::size_t i = 1; i < readings.size(); ++i) {
        if (readings[i] > readings[furthest]) {
            furthest = i;
        }
    }
    std::cout << readings[furthest] << " at index " << furthest << "\n";
}
```

Without the `empty()` check, `readings[0]` on an empty vector would be undefined behaviour.
:::
:::

::: task 4 Is the way ahead clear?
A full scan has 360 readings, with index 0 straight ahead. Write a loop that checks every reading within 30 degrees either side of straight ahead (330 to 359, and 0 to 30) and prints whether any is closer than 0.5 m. Make a test scan with `std::vector<double> scan(360, 3.0);` and set `scan[350] = 0.4;`.

::: solution
```cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<double> scan(360, 3.0);
    scan[350] = 0.4;
    bool blocked = false;
    for (int k = -30; k <= 30; ++k) {
        int i = (k + 360) % 360;          // -10 becomes 350
        if (scan[i] < 0.5) {
            blocked = true;
        }
    }
    std::cout << (blocked ? "Blocked ahead\n" : "Clear ahead\n");
}
```

`%` from lesson 1.5 wraps the angle round: indexes go 330, ..., 359, 0, ..., 30. Wrapping like this comes up whenever angles are indexes.
:::
:::

::: task 4 Free squares
Using the grid map from the lesson, count how many squares are free (`.`). It should be 15.

::: solution
```cpp
int free_squares = 0;
for (std::size_t r = 0; r < grid.size(); ++r) {
    for (std::size_t c = 0; c < grid[r].size(); ++c) {
        if (grid[r][c] == '.') {
            ++free_squares;
        }
    }
}
std::cout << free_squares << " free\n";
```

18 squares, minus two boxes and the robot.
:::
:::

::: task 3 Find the bug
This should print every reading, but sometimes prints a strange extra number at the end, and sometimes crashes. Why?

```cpp
for (std::size_t i = 0; i <= scan.size(); ++i) {
    std::cout << scan[i] << "\n";
}
```

::: solution
`<=` lets `i` reach `scan.size()`, one past the last element. Reading it is undefined behaviour: whatever is in memory there is printed, or the program crashes. Use `<`. With `scan.at(i)` the mistake would have been reported clearly on the first run.
:::
:::

## Check yourself

::: check
Q: A vector has 360 elements. What is the index of the last one?
- 360
* 359
- 361
Why: Indexes count steps from the first element, so they run from 0 to `size() - 1`.

Q: What is the difference between `scan[i]` and `scan.at(i)`?
- None
* `at` checks that `i` is inside the vector and reports an error if not
- `at` is faster
Why: `[]` does no checking, so going past the end is undefined behaviour.

Q: What does `std::vector<double> scan(360, 8.0);` make?
* 360 elements, each 8.0
- Two elements, 360 and 8.0
- An empty vector with room for 360
Why: Round brackets give a count and a value. Curly brackets would give a list of values.

Q: Which is the right choice for the speeds of a robot's four wheels?
- `std::vector<double>`, because it can grow
* `std::array<double, 4>`, because there are always four
- Four separate variables
Why: The size never changes, so a fixed-size array says so and costs nothing to grow.

Q: Why use `std::size_t` for an index counter?
- It is faster than `int`
* It is the type of `size()`, so comparisons match and it is big enough for any size
- `int` cannot be used as an index
Why: Comparing a signed `int` with an unsigned size gives a warning, and can give wrong answers for negative values.
:::

## Key terms

| Term | Meaning |
|---|---|
| `std::vector` | A list of values of one type that can grow, from `<vector>`. |
| Element | One value in a vector or array. |
| Index | An element's position, counted from 0. |
| Member function | A function that belongs to a type, called with a dot: `scan.size()`. |
| `push_back` | Adds an element at the end of a vector. |
| Range-based `for` | `for (double d : scan)`: visits every element in order. |
| `std::size_t` | The unsigned type for sizes and indexes. |
| Undefined behaviour | Code the C++ rules give no meaning to, such as reading past the end. |
| `at` | Reads an element after checking that its index is valid. |
| `std::array` | A list of a fixed size, from `<array>`. |
| `long long` | A whole-number type of at least 8 bytes, for very large counts. |
