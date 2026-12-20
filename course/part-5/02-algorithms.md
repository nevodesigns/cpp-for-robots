title: Algorithms
minutes: 60
robot: Ultrasonic sensors sometimes report an obstacle that is not there: an echo from another robot's sensor, or from the floor, comes back early and reads as 0.12 m. A robot that trusts every reading slams to a stop in an empty corridor. Lesson 5.1's moving average softens a false reading but is still dragged by it. The median, the middle value of the last few, ignores it completely. Working it out means sorting, and the standard library already has sorting, searching, counting and dozens more, tested and fast. This lesson learns to use them instead of writing loops.
can:
  - use iterators, `begin()` and `end()`, to give an algorithm a range
  - sort, and find the smallest, largest and middle values
  - count, find and add up with standard algorithms
  - filter noisy readings with a median, and say why it beats the mean against spikes
  - remove unwanted values with the erase-remove pattern
  - clamp a value to limits with `std::clamp`
---

## Before you start

::: check
Q: In lesson 5.1, what did `params.find(name)` return when the key was missing?
- `nullptr`
- 0
* `params.end()`, the marker for "past the last element"
Why: That marker is an iterator. Every algorithm in this lesson takes iterators.
:::

## Ranges and iterators

An **iterator** marks a position in a container. `v.begin()` marks the first element, and `v.end()` marks the position just *after* the last. Together they describe a **range**: everything from the first up to, but not including, the second. Algorithms, from `<algorithm>`, take a range and do one job on it:

```cpp run
#include <algorithm>
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<double> readings = {0.82, 0.79, 0.12, 0.81, 0.80};

    auto nearest = std::min_element(readings.begin(), readings.end());
    std::cout << "smallest " << *nearest << ", at index " << (nearest - readings.begin()) << "\n";
    std::cout << "largest " << *std::max_element(readings.begin(), readings.end()) << "\n";

    double total = std::accumulate(readings.begin(), readings.end(), 0.0);
    std::cout << "mean " << total / readings.size() << "\n";

    std::sort(readings.begin(), readings.end());
    std::cout << "sorted:";
    for (double r : readings) {
        std::cout << " " << r;
    }
    std::cout << "\nmedian " << readings[readings.size() / 2] << "\n";
}
```

```output
smallest 0.12, at index 2
largest 0.82
mean 0.668
sorted: 0.12 0.79 0.8 0.81 0.82
median 0.8
```

- `std::min_element` returns an iterator to the smallest element. `*nearest` is the element itself (iterators use `*` like pointers, lesson 4.2), and `nearest - readings.begin()` is how far it is from the start: its index.
- `std::accumulate`, from `<numeric>`, adds up a range starting from the value given. Write `0.0`, not `0`: the type of the start decides the type of the sum, and `0` would add in whole numbers and drop the fractions.
- `std::sort` puts the range in order, in place.

Look at the last two lines. Four of the five readings are about 0.8; one is a false echo of 0.12. The mean is 0.668, dragged far from the truth by that one reading. The **median**, the middle value once sorted, is 0.8: the false reading sank to one end and had no effect at all.

The half-open range, up to but not including `end()`, is the same rule as `i < size()` (lesson 2.1). It means an empty range is `begin() == end()`, and the number of elements is `end() - begin()`, with no plus or minus one anywhere.

## The median filter

A **median filter** keeps the last few readings, as lesson 5.1 did, and reports their median instead of their mean:

::: scene median
size: 5
:::

```cpp run
#include <algorithm>
#include <deque>
#include <iostream>
#include <vector>

double median(std::vector<double> values) {          // a copy, because sorting changes it
    std::sort(values.begin(), values.end());
    return values[values.size() / 2];
}

int main() {
    std::deque<double> window;
    double r = 0.0;
    while (std::cin >> r) {
        window.push_back(r);
        if (window.size() > 5) {
            window.pop_front();
        }
        std::vector<double> copy(window.begin(), window.end());
        std::cout << "read " << r << ", median " << median(copy) << "\n";
    }
}
```

```input
2.00 1.95 0.12 1.85 1.80 1.75 1.70 0.12 0.12 1.55 1.50
```

```output
read 2, median 2
read 1.95, median 2
read 0.12, median 1.95
read 1.85, median 1.95
read 1.8, median 1.85
read 1.75, median 1.8
read 1.7, median 1.75
read 0.12, median 1.75
read 0.12, median 1.7
read 1.55, median 1.55
read 1.5, median 1.5
```

The robot is driving towards a wall, so the true readings fall steadily; three of them are false echoes of 0.12. A robot that stopped whenever a reading was below 0.5 m would have stopped dead at the third reading. The median never goes near 0.12, even when two false echoes come in a row. With a window of 5, the median is fooled only if 3 of the 5 are bad, and that is not a theory: when this lesson was first written, the single false echo was placed so that it was still in the window when the pair arrived, and the median dropped to 0.12. Spikes that come close together count together.

While the window is still filling, it can hold an even number of readings, and `values.size() / 2` then picks the upper of the two middle ones: with 2.00 and 1.95, it reports 2. Some code averages the two middle values instead; for a filter either is fine.

`std::vector<double> copy(window.begin(), window.end());` makes a vector from any range, here the deque's. `median` takes its parameter by value on purpose: it must sort, and it should not reorder the caller's data.

The demo runs this race. Two robots drive at the same speed towards the same wall with the same noisy sensor. The left one stops when the latest reading is below 0.5 m; the right one uses the median of the window. Watch the left one stop for an obstacle that is not there. Try a window of 3: the two false echoes in a row then make up the majority of the window, and the median robot is fooled too. A window must be more than twice as long as the longest run of bad readings it should ignore.

There is a price: the median lags. It reports a value from about half a window ago, so with readings every 0.1 s and a window of 5, it is about 0.2 s behind. A control loop must allow for that, which is why the robot in the demo stops a little after the 0.5 m line.

## Faster: std::nth_element

Sorting all the values to pick the middle one does more work than needed. `std::nth_element` only makes sure that the element at one position is the one that *would* be there if the range were sorted:

```cpp
double median(std::vector<double> values) {
    auto middle = values.begin() + values.size() / 2;
    std::nth_element(values.begin(), middle, values.end());
    return *middle;
}
```

For 5 readings it makes no difference. For a lidar scan of 360 it does: sorting takes time that grows a little faster than the number of elements, while `nth_element` takes time that grows in proportion to it. Choosing the right algorithm is often worth more than writing the loop well.

## Counting and finding

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<double> scan = {2.1, 0.0, 1.4, 0.0, 0.0, 3.2, 0.9};    // 0.0 means "no echo"

    std::cout << std::count(scan.begin(), scan.end(), 0.0) << " readings with no echo\n";

    auto first_blank = std::find(scan.begin(), scan.end(), 0.0);
    if (first_blank != scan.end()) {
        std::cout << "first one at index " << (first_blank - scan.begin()) << "\n";
    }

    scan.erase(std::remove(scan.begin(), scan.end(), 0.0), scan.end());
    std::cout << scan.size() << " real readings:";
    for (double d : scan) {
        std::cout << " " << d;
    }
    std::cout << "\n";

    std::cout << "a request for 2.7 m/s is sent as " << std::clamp(2.7, -1.0, 1.0) << " m/s\n";
}
```

```output
3 readings with no echo
first one at index 1
4 real readings: 2.1 1.4 3.2 0.9
a request for 2.7 m/s is sent as 1 m/s
```

- `std::count` counts the elements equal to a value. (Comparing a `double` with `==` is safe here because 0.0 is written exactly by the sensor as a marker, not measured; lesson 1.7.)
- `std::find` returns an iterator to the first match, or `end()` if there is none, exactly like a map's `find`.
- `std::remove` cannot change a vector's size, because algorithms only see iterators, not the container. So it moves the elements to keep to the front and returns an iterator to where the leftovers begin, and `erase` then cuts them off. This two-step is called the **erase-remove** pattern; you will see it everywhere.
- `std::clamp(value, low, high)` limits a value to a range: lesson 1.9's `clamp_speed`, in the library since C++17.

## Why not write the loop?

Every algorithm here could be a loop of a few lines, and lessons 1.8 and 2.1 wrote some of them. The reasons to prefer the library:

- **The name says what happens.** `std::min_element` is understood at a glance; a loop has to be read, and checked for off-by-one mistakes.
- **It is correct and fast.** These are tested by millions of programs, and use methods, such as `nth_element`'s, that a hand-written loop would not.
- **It is the shared vocabulary.** Any C++ programmer reading your robot's code knows them.

The algorithms so far work with values. Lesson 5.3 gives them rules instead: "remove every reading below 0.05", "sort the obstacles by distance", "count the readings closer than 1 m", written in one line each.

::: warn Common mistakes at this stage
- **`std::accumulate(v.begin(), v.end(), 0)`** adds in `int` and drops the fractions. Start from `0.0`.
- **Following `end()`.** `*v.end()` is not an element. Check a `find` or `min_element` result against `end()` (or the range against empty) first.
- **`std::remove` without `erase`.** The vector keeps its old size, with leftovers at the end.
- **Sorting the caller's data by accident.** Take a copy, as `median` does, if the original order matters.
- **A median window that is too short.** It must be more than twice the longest run of bad readings.
- **Iterators kept after the vector changes.** Adding to a vector can move its elements (lesson 4.1), and old iterators then point at the old place.
:::

## Tasks

::: task 5 Mean and median
For the readings `1.02 0.98 1.01 5.30 0.99 1.00 1.03`, print the mean and the median. Which describes the real distance better, and why?

::: solution
```cpp
std::vector<double> r = {1.02, 0.98, 1.01, 5.30, 0.99, 1.00, 1.03};
double mean = std::accumulate(r.begin(), r.end(), 0.0) / r.size();
std::vector<double> s = r;
std::sort(s.begin(), s.end());
std::cout << mean << " " << s[s.size() / 2] << "\n";
```

It prints a mean of about 1.619 and a median of 1.01. The real distance is about 1 m; one reading of 5.30 (a beam that missed and hit a far wall) moved the mean by 60 cm and the median not at all.
:::
:::

::: task 5 The three nearest
Given a scan as a `std::vector<double>`, print its three smallest readings in order. Use `std::partial_sort`, which sorts only the first few positions: `std::partial_sort(v.begin(), v.begin() + 3, v.end());`.

::: solution
```cpp
std::vector<double> scan = {2.1, 0.8, 1.4, 0.4, 3.2, 0.9, 1.1};
std::partial_sort(scan.begin(), scan.begin() + 3, scan.end());
for (int i = 0; i < 3; ++i) {
    std::cout << scan[i] << "\n";
}
```

It prints 0.4, 0.8 and 0.9. The rest of the vector is left in some order, unsorted. Like `nth_element`, it does only the work asked for.
:::
:::

::: task 4 Clean, then measure
A scan uses 0.0 for "no echo" and 99.0 for "out of range". Remove both kinds with two erase-remove steps, then print how many real readings are left and the nearest one.

::: solution
```cpp
scan.erase(std::remove(scan.begin(), scan.end(), 0.0), scan.end());
scan.erase(std::remove(scan.begin(), scan.end(), 99.0), scan.end());
if (!scan.empty()) {
    std::cout << scan.size() << " readings, nearest " << *std::min_element(scan.begin(), scan.end()) << "\n";
}
```

The `empty()` check matters: on a scan with nothing real in it, `min_element` returns `end()`, and following it is undefined behaviour.
:::
:::

::: task 3 What is wrong?
This prints the total of the readings as 2, but the readings are 0.5, 1.2 and 1.4, which add up to 3.1. Why?

```cpp
std::vector<double> r = {0.5, 1.2, 1.4};
std::cout << std::accumulate(r.begin(), r.end(), 0) << "\n";
```

::: solution
The starting value `0` is an `int`, so `accumulate` keeps an `int` total, and each step's fraction is dropped as it is stored: 0 + 0.5 is 0.5, kept as 0; 0 + 1.2 is 1.2, kept as 1; 1 + 1.4 is 2.4, kept as 2. Start from `0.0`.
:::
:::

## Check yourself

::: check
Q: What does `v.end()` mark?
- The last element
* The position just after the last element
- An empty element at the end
Why: Ranges are half-open: from `begin()` up to, not including, `end()`.

Q: Five readings are 0.8, 0.8, 0.8, 0.8 and one false 0.1. Which is closer to the truth?
- The mean
* The median
- They are the same
Why: The false reading sinks to one end when sorted, and the middle value is unaffected.

Q: With a median of 5, how many false readings in a row can be ignored?
- 1
* 2
- 3
Why: The median is fooled once the bad readings are the majority, 3 of 5.

Q: What does `std::remove` do to a vector's size?
* Nothing: it moves the kept elements forward and returns where the rest begin; `erase` changes the size
- It makes it smaller
- It makes it zero
Why: Algorithms only see iterators, not containers.
:::

## Key terms

| Term | Meaning |
|---|---|
| Algorithm | A standard library function that does one job on a range, from `<algorithm>`. |
| Iterator | A marker for a position in a container, used with `*` like a pointer. |
| Range | From `begin()` up to, but not including, `end()`. |
| Median | The middle value of a set, once sorted. |
| Median filter | Reporting the median of the latest readings, to ignore false ones. |
| Outlier | A reading far from the others, often false. |
| Erase-remove | `v.erase(std::remove(...), v.end())`: removes values from a vector. |
| `std::clamp` | Limits a value to a range. |
| Lag | How far behind the true value a filter's output is. |
