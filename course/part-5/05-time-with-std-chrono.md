title: Time with std::chrono
minutes: 60
robot: A control loop is supposed to run 100 times a second, and its maths assumes exactly that: each tick, the robot moves its speed times 0.01 s. If the loop actually runs 80 times a second, the robot falls behind where the code thinks it is, and every calculation built on that time is wrong. Getting time right takes three things: units that cannot be mixed up, a clock that never jumps, and a loop that keeps its rhythm. C++ has all three in `std::chrono`.
can:
  - write durations in seconds, milliseconds and microseconds, and convert between them safely
  - measure how long something took with `std::chrono::steady_clock`
  - say why robots use `steady_clock` and not the time of day
  - run a loop at a fixed rate with `sleep_until`, without drift
  - detect that a sensor has gone quiet for too long
---

## Before you start

::: check
Q: In lesson 1.8, what was `dt`?
* The time one tick of the control loop takes
- The distance travelled in one tick
- The number of ticks
Why: The control loop's maths depends on `dt` being true. This lesson makes it true.
:::

## Durations carry their units

A plain `double` for a time says nothing about its unit: is `0.01` seconds or milliseconds? `std::chrono`, from `<chrono>`, puts the unit in the type:

```cpp run
#include <chrono>
#include <iostream>

int main() {
    using namespace std::chrono;
    milliseconds period(10);
    seconds run_time(3);

    auto ticks = run_time / period;              // how many periods fit: a plain number
    std::cout << "a 10 ms loop runs " << ticks << " times in 3 s\n";

    milliseconds total = period * 250;
    std::cout << "250 ticks take " << total.count() << " ms, which is "
              << duration_cast<seconds>(total).count() << " whole seconds or "
              << duration<double>(total).count() << " s\n";

    microseconds fine = period;                  // to a finer unit: always exact, so automatic
    std::cout << period.count() << " ms is " << fine.count() << " us\n";
}
```

```output
a 10 ms loop runs 300 times in 3 s
250 ticks take 2500 ms, which is 2 whole seconds or 2.5 s
10 ms is 10000 us
```

- `milliseconds`, `seconds`, `microseconds` and `nanoseconds` are **duration** types. `count()` gives the number inside, in that unit.
- Arithmetic works and keeps the units right. `run_time / period` divides 3 s by 10 ms, converting first, and gives 300.
- `using namespace std::chrono;` lets you write `milliseconds` instead of `std::chrono::milliseconds` inside `main`. Keep such lines inside functions, never in headers, or they spread to every file that includes them.
- Going to a finer unit is automatic, because it is always exact. Going to a coarser one would lose part of the value, so C++ makes you say so:

```cpp run fails
#include <chrono>

int main() {
    std::chrono::seconds s = std::chrono::milliseconds(2500);
}
```

```text
error: conversion from 'duration<[...],ratio<[...],1000>>' to non-scalar type 'duration<[...],ratio<[...],1>>' requested
```

The message is hard to read, but the `1000` and the `1` are the two units: thousandths of a second and whole seconds. Write `duration_cast<seconds>(...)` to drop the half second on purpose, or use `duration<double>`, which holds seconds with a fraction.

With `using namespace std::chrono_literals;`, durations can be written as `10ms`, `3s` or `500us`. The robot's settings then read like what they are: `const auto timeout = 500ms;`.

## Two clocks

`std::chrono` has clocks, which give the current time as a **time point**:

- `std::chrono::system_clock` is the time of day. It can jump: when the computer corrects its clock over the network, when someone changes it, twice a year for daylight saving. A loop timed with it can suddenly wait an hour, or not at all.
- `std::chrono::steady_clock` only ever moves forwards at a steady rate. It has nothing to do with the time of day. It is what robots use for every interval: tick timing, timeouts, how long something took.

Measuring with it:

```cpp run
#include <chrono>
#include <cmath>
#include <iostream>

int main() {
    using clock = std::chrono::steady_clock;
    auto start = clock::now();

    double total = 0.0;
    for (int i = 1; i <= 1000000; ++i) {
        total += std::sqrt(static_cast<double>(i));
    }

    auto elapsed = clock::now() - start;
    std::chrono::duration<double, std::milli> ms = elapsed;
    std::cout << "a million square roots took " << ms.count() << " ms (total " << total << ")\n";
}
```

Run it a few times: the time changes from run to run, which is why no output is recorded here. It prints something like `a million square roots took 3.2 ms`. Two time points subtracted give a duration; `duration<double, std::milli>` shows it as milliseconds with a fraction. Printing `total` is not just for show: without it, the compiler may notice the loop's result is never used and remove the loop entirely, and you would measure nothing.

`using clock = std::chrono::steady_clock;` makes a short name for a long type, a **type alias**.

## A loop at a fixed rate

The obvious way to run 100 times a second is to do the work, then sleep for 10 ms. It is wrong:

::: scene rate
work: 3
:::

```cpp
while (running) {
    do_work();                                    // takes, say, 3 ms
    std::this_thread::sleep_for(10ms);            // then 10 ms more
}
```

Each tick takes the work's time *plus* 10 ms: 13 ms, about 77 times a second, not 100. Worse, if the work's time varies, so does the rate. The robot's code assumed `dt` was 0.01 s, so it now thinks it has travelled less than it has, or more, depending on which way the error goes.

The right way is to decide when each tick should *start*, and sleep until then:

```cpp run
#include <chrono>
#include <iostream>
#include <thread>

int main() {
    using namespace std::chrono;
    using namespace std::chrono_literals;
    const auto period = 10ms;
    auto next = steady_clock::now();
    auto start = next;

    for (int tick = 0; tick < 20; ++tick) {
        // ... read sensors, decide, set the motors: the work of one tick ...
        next += period;
        std::this_thread::sleep_until(next);
    }

    duration<double, std::milli> took = steady_clock::now() - start;
    std::cout << "20 ticks of 10 ms took " << took.count() << " ms\n";
}
```

It prints close to `20 ticks of 10 ms took 200.1 ms`, varying a little from run to run. `next` moves on by exactly one period each tick, from where the *last tick was meant to start*, not from when it ended. However long the work takes, as long as it is less than the period, the tick starts on time. Errors do not add up: this loop does not **drift**. `std::this_thread::sleep_until`, from `<thread>`, waits until the given time point.

The demo runs both loops side by side, each moving its robot by speed times 0.01 s per tick, as the code believes `dt` to be. Increase the work's time and watch the `sleep_for` robot fall behind.

## When a tick runs late

If the work takes longer than the period, `next` is already in the past, and `sleep_until` returns at once. That keeps the loop running as fast as it can, but if it happens often, the loop never catches up. A real control loop checks:

```cpp
next += period;
auto now = steady_clock::now();
if (now > next) {
    ++overruns;                // count it, and log it: the loop could not keep up
    next = now;                // start the next tick from now, instead of trying to catch up
}
std::this_thread::sleep_until(next);
```

An overrun means the computer could not do one tick's work in one period. A few are survivable; many mean the loop must do less, or run slower. The fix is never to quietly assume time passed that did not.

## Using the real dt

Even a good loop is not perfect, so many controllers measure the time that really passed since the last tick and use that as `dt`:

```cpp
auto now = steady_clock::now();
double dt = duration<double>(now - last).count();    // seconds, with a fraction
last = now;
position += speed * dt;
```

Then a late tick moves the robot by the right amount for the time it really took. Lesson 1.8's `dt` stops being a constant and becomes a measurement.

## Timeouts

Lesson 5.4's `SensorTimeout` needs to know how long it has been since the last reading. Keep the time point of each reading, and compare:

```cpp run
#include <chrono>
#include <iostream>

int main() {
    using namespace std::chrono;
    using namespace std::chrono_literals;
    const auto timeout = 500ms;

    auto last_reading = steady_clock::now();
    auto now = last_reading + 320ms;                // pretend 320 ms have passed
    std::cout << std::boolalpha << "timed out after 320 ms: " << (now - last_reading > timeout) << "\n";
    now = last_reading + 740ms;
    std::cout << "timed out after 740 ms: " << (now - last_reading > timeout) << "\n";
}
```

```output
timed out after 320 ms: false
timed out after 740 ms: true
```

A time point plus a duration is another time point; two time points subtracted give a duration; durations of different units compare correctly. Here time is made up, by adding to a time point, so that the output is always the same. A real program would use `steady_clock::now()` each time, and lesson 6.3 shows how a fake clock lets tests control time the way this example does.

::: warn Common mistakes at this stage
- **`system_clock` for intervals.** It can jump. Use `steady_clock`.
- **`sleep_for` in a control loop.** It drifts. Use `sleep_until` with a `next` time that moves on by one period.
- **Plain numbers for time.** `double timeout = 500;` is 500 what? Use durations, and the units are checked.
- **`duration_cast` without meaning it.** It drops what does not fit: `duration_cast<seconds>(2500ms)` is 2 s.
- **Measuring code whose result is never used.** The compiler may remove it, and you time nothing.
- **Ignoring overruns.** Count and log them; they are the first sign the loop is doing too much.
:::

## Tasks

::: task 5 Units
Write, using `std::chrono`, how many 25 ms ticks there are in 2 minutes, and how long 1500 ticks of 4 ms take in seconds, as a `double`.

::: solution
```cpp
using namespace std::chrono;
std::cout << minutes(2) / milliseconds(25) << "\n";              // 4800
std::cout << duration<double>(milliseconds(4) * 1500).count() << "\n";   // 6
```

`minutes` is one of the duration types too. Dividing two durations gives a plain number; multiplying a duration by a number gives a duration.
:::
:::

::: task 5 A 50 Hz loop
Write a loop that runs at 50 times a second for 1 second using `sleep_until`, counts its ticks, and prints the count and the measured total time.

::: solution
```cpp
using namespace std::chrono;
using namespace std::chrono_literals;
const auto period = 20ms;
auto start = steady_clock::now(), next = start;
int ticks = 0;
while (steady_clock::now() - start < 1s) {
    ++ticks;
    next += period;
    std::this_thread::sleep_until(next);
}
duration<double, std::milli> took = steady_clock::now() - start;
std::cout << ticks << " ticks in " << took.count() << " ms\n";
```

It prints about 50 ticks in a little over 1000 ms. 1000 ms divided by a period of 20 ms is 50.
:::
:::

::: task 4 Measure dt
Inside the 50 Hz loop, measure the real time between ticks, and keep the smallest and largest. How far are they from 20 ms on your computer?

::: solution
Keep `auto last = steady_clock::now();` before the loop, and in it:

```cpp
auto now = steady_clock::now();
double dt_ms = duration<double, std::milli>(now - last).count();
last = now;
if (dt_ms < smallest) { smallest = dt_ms; }
if (dt_ms > largest) { largest = dt_ms; }
```

(Skip the first tick, whose `dt` is from before the loop started.) On a desktop computer the spread is usually within a fraction of a millisecond either side of 20, with an occasional larger one when the operating system runs something else. That spread is called **jitter**, and it is the reason robots measure `dt` rather than trusting it.
:::
:::

::: task 3 Which clock?
Which clock, and why? (a) Timing a 100 Hz control loop. (b) Writing the date and time at the top of a log file. (c) Deciding a sensor has timed out. (d) Telling the operator how long the robot has been running.

::: solution
(a) `steady_clock`. (b) `system_clock`: the time of day is the point. (c) `steady_clock`. (d) `steady_clock`, measured from start-up: it is an interval, and should not jump if the clock is corrected while the robot runs.
:::
:::

## Check yourself

::: check
Q: Why does `std::chrono::seconds s = std::chrono::milliseconds(2500);` not compile?
- Seconds and milliseconds cannot be mixed at all
* Converting to a coarser unit would lose part of the value, so it must be asked for with `duration_cast`
- 2500 is too large
Why: Finer is always exact and automatic; coarser needs to be explicit.

Q: Which clock should time a control loop?
* `steady_clock`, because it never jumps
- `system_clock`, because it shows the real time
- Either
Why: The time of day can be corrected or changed while the robot runs.

Q: A loop does 3 ms of work, then `sleep_for(10ms)`. How often does it really run?
- 100 times a second
* About 77 times a second
- 130 times a second
Why: Each tick takes 13 ms. `sleep_until` with a `next` time would keep it at 100.

Q: What does `next += period; sleep_until(next);` achieve?
- It sleeps for longer each time
* Each tick starts a fixed period after the previous tick was meant to start, so the loop does not drift
- It makes the work take less time
Why: The schedule is fixed in advance; the work's time does not push it back.
:::

## Key terms

| Term | Meaning |
|---|---|
| `std::chrono` | The standard library's time, from `<chrono>`. |
| Duration | A length of time with its unit in the type: `milliseconds(10)`. |
| `duration_cast` | Converts a duration to a coarser unit, dropping what does not fit. |
| Time point | A moment, from a clock: `steady_clock::now()`. |
| `steady_clock` | A clock that only moves forwards, steadily. For intervals. |
| `system_clock` | The time of day. It can jump. |
| `sleep_until` | Waits until a given time point. |
| Drift | A loop's timing error adding up, tick after tick. |
| Overrun | A tick whose work took longer than the period. |
| Jitter | The small, varying error in when each tick happens. |
| Type alias | A short name for a type: `using clock = std::chrono::steady_clock;`. |
