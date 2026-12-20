title: Containers
minutes: 65
robot: A distance sensor's readings jump about: 0.82, 0.79, 1.40, 0.81. One reading on its own cannot be trusted, so robots look at the last few together, and as each new reading arrives, the oldest is dropped. Elsewhere, the robot keeps its settings by name ("max_speed" is 1.0), remembers which squares of the map it has already visited, and queues up the operator's commands in order. Each of these wants a different way of keeping data. This lesson tours the standard library's containers and when to use which.
can:
  - keep a sliding window of the latest readings with `std::deque`
  - write a ring buffer that never asks for memory while running
  - look values up by name with `std::map`, and avoid its one trap
  - keep a set of unique things with `std::set`
  - queue items in order with `std::queue`
  - choose a container from how it will be used
---

## Before you start

::: check
Q: Which container from lesson 2.1 adds elements at the end with `push_back`?
* `std::vector`
- `std::array`
- `std::string`
Why: A vector is the right choice most of the time. This lesson is about the times it is not.
:::

## A sliding window with std::deque

To average the last 5 readings, add each new one at the back and, once there are more than 5, remove the oldest from the front. A vector is good at the back and slow at the front, because removing its first element moves every other element down one place. A `std::deque` ("deck", a double-ended queue, from `<deque>`) is fast at both ends:

::: scene window
size: 5
:::

```cpp run
#include <deque>
#include <iostream>

int main() {
    std::deque<double> window;
    const std::size_t size = 5;
    double r = 0.0;
    while (std::cin >> r) {
        window.push_back(r);
        if (window.size() > size) {
            window.pop_front();            // drop the oldest
        }
        double total = 0.0;
        for (double d : window) {
            total += d;
        }
        std::cout << "read " << r << ", average of last " << window.size() << ": " << total / window.size() << "\n";
    }
}
```

```input
0.82 0.79 1.40 0.81 0.80 0.83 0.78
```

```output
read 0.82, average of last 1: 0.82
read 0.79, average of last 2: 0.805
read 1.4, average of last 3: 1.00333
read 0.81, average of last 4: 0.955
read 0.8, average of last 5: 0.924
read 0.83, average of last 5: 0.926
read 0.78, average of last 5: 0.924
```

This is a **moving average**: each output is the average of the latest readings, so the line it draws is smoother than the readings themselves. It also shows the moving average's weakness. The one bad reading, 1.40, pulls the average up for five readings in a row. Lesson 5.2 uses the median instead, which a single bad reading cannot move much.

The demo shows the robot driving past a wall with a bump in it, its side sensor taking a reading each tick. Only the readings in the window are kept and drawn; set the window's size and watch how a bigger window smooths more, but notices the bump later.

## A ring buffer: no memory asked for, ever

A `std::deque` asks for memory as it grows (lesson 4.1). For a control loop, that is the wrong kind of container. A **ring buffer** keeps the last N readings in a fixed `std::array`, writing each new one over the oldest and going round and round:

```cpp run
#include <array>
#include <cstddef>
#include <iostream>

class RingBuffer {
public:
    void push(double value) {
        data_[next_] = value;
        next_ = (next_ + 1) % data_.size();     // wrap round to the start
        if (count_ < data_.size()) {
            ++count_;
        }
    }

    double average() const {
        double total = 0.0;
        for (std::size_t i = 0; i < count_; ++i) {
            total += data_[i];
        }
        return count_ ? total / count_ : 0.0;
    }

    std::size_t count() const { return count_; }

private:
    std::array<double, 5> data_{};
    std::size_t next_ = 0;
    std::size_t count_ = 0;
};

int main() {
    RingBuffer last5;
    for (double r : {0.82, 0.79, 1.40, 0.81, 0.80, 0.83, 0.78}) {
        last5.push(r);
        std::cout << last5.count() << " readings, average " << last5.average() << "\n";
    }
}
```

```output
1 readings, average 0.82
2 readings, average 0.805
3 readings, average 1.00333
4 readings, average 0.955
5 readings, average 0.924
5 readings, average 0.926
5 readings, average 0.924
```

The same answers, with no memory asked for at all: the array is inside the object. `next_` is where the next reading goes; `% data_.size()` makes it go 0, 1, 2, 3, 4, 0, 1, ... (lesson 1.5's remainder). When the buffer is full, each new reading overwrites the oldest, which is exactly the reading to drop. The average does not care about order, so it simply adds up the first `count_` slots.

Ring buffers are everywhere in robot and embedded code: sensor histories, logs of the last few seconds before a fault, data passed from one thread to another (lesson 6.5). Lesson 5.7 makes this one work for any size and any type.

## std::map: values by name

A robot's settings are read from a file as names and values. A `std::map`, from `<map>`, keeps **key** and **value** pairs, and finds a value by its key:

```cpp run
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, double> params;
    params["max_speed"] = 1.0;
    params["max_accel"] = 2.0;
    params["stop_distance"] = 0.5;

    std::cout << "max_speed is " << params["max_speed"] << "\n";

    auto found = params.find("wheel_radius");
    if (found == params.end()) {
        std::cout << "wheel_radius is not set\n";
    }

    for (const auto& [name, value] : params) {
        std::cout << "  " << name << " = " << value << "\n";
    }
}
```

```output
max_speed is 1
wheel_radius is not set
  max_accel = 2
  max_speed = 1
  stop_distance = 0.5
```

- `std::map<std::string, double>` maps text keys to `double` values.
- `params["max_speed"] = 1.0;` sets a value; `params["max_speed"]` reads it.
- `find` looks for a key without changing anything. It returns an **iterator**, a marker for one element, or `params.end()`, a marker for "past the last one", if the key is not there. (Iterators are how all containers mark positions; lesson 5.2 uses them a lot.)
- `for (const auto& [name, value] : params)` visits every pair. The `[name, value]` gives the two halves of each pair names; this is called a **structured binding**. A map keeps its keys in sorted order, so they come out alphabetically.

The trap is `[]`. Reading `params["wheel_radius"]` when it is not set does not fail: it *adds* `wheel_radius` with the value 0 and returns that. A robot whose wheel radius silently became 0 would compute every distance as 0. Use `find` (or `count`, or `at`, which throws) to ask whether a key is there, and `[]` only to set values.

`std::unordered_map`, from `<unordered_map>`, does the same job without keeping the keys in order, and usually finds them faster. Use it when order does not matter and there are many keys.

## std::set: each thing once

A `std::set`, from `<set>`, holds values with no repeats, in sorted order. Here the robot records the grid squares it has visited, as pairs of row and column:

```cpp run
#include <iostream>
#include <set>
#include <utility>

int main() {
    std::set<std::pair<int, int>> visited;
    int path[][2] = {{0, 0}, {0, 1}, {1, 1}, {0, 1}, {0, 0}, {1, 2}};
    for (auto& cell : path) {
        bool is_new = visited.insert({cell[0], cell[1]}).second;
        std::cout << "(" << cell[0] << ", " << cell[1] << ")" << (is_new ? " new" : " already visited") << "\n";
    }
    std::cout << visited.size() << " different squares visited\n";
}
```

```output
(0, 0) new
(0, 1) new
(1, 1) new
(0, 1) already visited
(0, 0) already visited
(1, 2) new
4 different squares visited
```

A `std::pair<int, int>` is two values in one, reached as `.first` and `.second`, from `<utility>`. `insert` returns a pair too: an iterator to the element, and a `bool` that is `true` if the value was new. Exploring robots use exactly this to tell new ground from old. (The path here is a plain array, lesson 2.1's note, which is fine for a short fixed list written in the code.)

## std::queue: first in, first out

The operator's commands must be carried out in the order they were given. A `std::queue`, from `<queue>`, gives exactly that:

```cpp run
#include <iostream>
#include <queue>
#include <string>

int main() {
    std::queue<std::string> commands;
    commands.push("MOVE 1.5");
    commands.push("TURN 90");
    commands.push("MOVE 0.5");
    while (!commands.empty()) {
        std::cout << "doing " << commands.front() << "\n";
        commands.pop();
    }
}
```

```output
doing MOVE 1.5
doing TURN 90
doing MOVE 0.5
```

`push` adds at the back, `front` reads the oldest, and `pop` removes it. A queue deliberately offers nothing else: no indexing, no looking in the middle. Using it says, to anyone reading the code, that order of arrival is the point. (`std::priority_queue`, from the same header, always gives back the *most important* item first instead; the path planning lessons use it.)

## Which container?

| You need | Use |
|---|---|
| a list, mostly added to at the end, read by index | `std::vector` (the default) |
| a fixed number of elements | `std::array` |
| adding and removing at both ends | `std::deque` |
| the last N values, with no memory asked for while running | a ring buffer over `std::array` |
| values looked up by a key, in key order | `std::map` |
| values looked up by a key, fastest, order not needed | `std::unordered_map` |
| each value once, and fast "have I seen this?" | `std::set` or `std::unordered_set` |
| first in, first out | `std::queue` |

When unsure, use `std::vector`. It is the simplest, and because its elements sit side by side in memory, it is often the fastest even where the table suggests something else.

::: warn Common mistakes at this stage
- **`map[key]` to ask whether a key is there.** It adds the key. Use `find`, `count` or `at`.
- **Removing from the front of a vector in a loop.** Each removal moves every element; use a `std::deque` or a ring buffer.
- **Containers that grow inside a control loop.** Use fixed-size ones, or `reserve` up front (lesson 4.1).
- **Expecting `std::unordered_map` to keep order.** It does not; use `std::map` if order matters.
- **Calling `front()` or `pop()` on an empty queue.** Check `empty()` first.
:::

## Tasks

::: task 5 Last 100
Change the ring buffer to keep 100 readings, and push 250 readings of `i * 0.01` for `i` from 0 to 249. What is the average, and which readings does it cover?

::: solution
Change the array to `std::array<double, 100> data_{};`. After 250 pushes it holds readings 150 to 249, so the average is the average of 1.50 to 2.49, which is 1.995. Nothing else changes: `count_` stops at 100 and `next_` keeps wrapping. The buffer asked for no memory once, however many readings went through it.
:::
:::

::: task 5 Settings with defaults
Write `double get(const std::map<std::string, double>& params, const std::string& name, double fallback)` that returns the setting if it is there and `fallback` if not, without ever adding a key.

::: solution
```cpp
double get(const std::map<std::string, double>& params, const std::string& name, double fallback) {
    auto it = params.find(name);
    if (it == params.end()) {
        return fallback;
    }
    return it->second;
}
```

`it->second` is the value of the pair the iterator marks, and `it->first` would be its key. Because the map is taken by `const &`, `[]` would not even compile here: the compiler forbids the one operation that could add a key.
:::
:::

::: task 4 Count the commands
Read words from the input and count how many times each one appears, with a `std::map<std::string, int>`, then print the counts. For `MOVE TURN MOVE STOP MOVE` it should print `MOVE 3`, `STOP 1`, `TURN 1`.

::: solution
```cpp
std::map<std::string, int> counts;
std::string word;
while (std::cin >> word) {
    ++counts[word];
}
for (const auto& [w, n] : counts) {
    std::cout << w << " " << n << "\n";
}
```

Here `[]` adding a missing key is exactly what is wanted: the first time a word is seen, it is added with 0, and `++` makes it 1.
:::
:::

::: task 3 Pick the container
Which container for each? (a) The 360 readings of one lidar scan. (b) A map from a sensor's name to its latest reading. (c) Waypoints the robot must visit in order, removed as it reaches each one. (d) The last 2 seconds of motor currents at 1000 readings a second, for a crash report. (e) The IDs of the people the robot has recognised today.

::: solution
(a) `std::array<double, 360>` or `std::vector<double>`. (b) `std::map<std::string, double>` or `std::unordered_map`. (c) `std::queue` (or `std::deque`). (d) A ring buffer of 2000, so recording never asks for memory and the last 2 seconds are always there. (e) `std::set` or `std::unordered_set`.
:::
:::

## Check yourself

::: check
Q: Why is `std::deque` better than `std::vector` for a sliding window?
- It uses less memory
* It can remove from the front without moving every other element
- It keeps its elements sorted
Why: A vector's `erase` at the front shifts everything down.

Q: In a full ring buffer of 5, where does the 6th reading go?
* Over the oldest reading, in slot 0
- In a new slot 5
- Nowhere: the buffer is full
Why: `next_` wraps round with `% 5`, back to the oldest slot.

Q: What does `params["speed"]` do if `"speed"` is not in the map?
- Throws an error
- Returns nothing
* Adds `"speed"` with the value 0, and returns that
Why: That is why `find` is used to ask whether a key is present.

Q: What does `visited.insert(x).second` tell you?
- The size of the set
* Whether `x` was new
- The value of `x`
Why: `insert` returns an iterator and a `bool`; the `bool` is `true` if the value was added.
:::

## Key terms

| Term | Meaning |
|---|---|
| Container | A standard library class that holds a collection of values. |
| `std::deque` | A container fast at adding and removing at both ends. |
| Moving average | The average of the latest few readings, updated as each arrives. |
| Ring buffer | A fixed array used round and round, keeping the last N values. |
| `std::map` | Key and value pairs, found by key, kept in key order. |
| Iterator | A marker for one element of a container; `end()` marks "past the last". |
| Structured binding | `auto [a, b] = ...`: names for the parts of a pair or struct. |
| `std::pair` | Two values in one, as `.first` and `.second`. |
| `std::set` | Unique values, in sorted order. |
| `std::queue` | First in, first out. |
