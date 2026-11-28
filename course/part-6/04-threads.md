title: Threads
minutes: 60
robot: The lidar sends a scan ten times a second, and reading it means waiting for bytes to arrive. The control loop must run a hundred times a second and must never wait for anything. In one loop, the control would stall every time the lidar was slow. The answer is to do both at once: one thread that waits for the lidar and keeps the latest scan, and another that runs the control loop. This lesson starts threads, stops them cleanly, and meets the bug that makes threads hard: two threads touching the same data.
can:
  - start a thread with `std::thread` and wait for it with `join`
  - give a thread its work as a lambda
  - stop a thread cleanly with a `std::atomic<bool>` flag
  - explain a data race, and why it is undefined behaviour
  - fix a shared counter with `std::atomic`
  - say what threads cost and when a robot needs them
---

## Before you start

::: check
Q: In lesson 5.5, what did `std::this_thread::sleep_until(next)` do?
* Waited until a given time, so the loop kept its rhythm
- Ended the program
- Ran the work faster
Why: That paused *this thread*. Every program so far has had just one. Now it gets more.
:::

## Two things at once

```cpp run
#include <chrono>
#include <iostream>
#include <thread>

int main() {
    int scans = 0, ticks = 0;

    std::thread lidar([&scans] {
        for (int i = 0; i < 5; ++i) {
            std::this_thread::sleep_for(std::chrono::milliseconds(20));   // waiting for a scan to arrive
            ++scans;
        }
    });

    std::thread control([&ticks] {
        for (int i = 0; i < 10; ++i) {
            std::this_thread::sleep_for(std::chrono::milliseconds(10));   // one tick of the control loop
            ++ticks;
        }
    });

    lidar.join();
    control.join();
    std::cout << scans << " scans and " << ticks << " control ticks, done side by side\n";
}
```

```output
5 scans and 10 control ticks, done side by side
```

- `std::thread`, from `<thread>`, starts a **thread**: a separate line of execution, running at the same time as the rest of the program. It is given a function to run, here a lambda (lesson 5.3).
- The two threads run side by side. Each takes about 100 ms, and the whole program takes about 100 ms, not 200, because they overlap. On a computer with several processor cores, they really run at the same moment.
- `join()` waits for a thread to finish. Every `std::thread` must be joined before it is destroyed; if one is not, the program stops with `std::terminate`. (C++20's `std::jthread` joins itself in its destructor, RAII-style; with C++17, join yourself.)
- Each lambda captures its own counter by reference, so `main` can read the results after joining. Each thread changes only its own variable, which is what makes this safe.

Build programs that use threads with `-pthread` on Linux when compiling by hand (CMake's `find_package(Threads)` and `Threads::Threads` do it in a project); the Run button and the checker here do it for you.

## Stopping a thread

A sensor thread usually loops for as long as the robot runs. To stop it, `main` needs to tell it, through a flag both threads can see. That flag must be a `std::atomic<bool>`:

```cpp run
#include <atomic>
#include <chrono>
#include <iostream>
#include <thread>

int main() {
    std::atomic<bool> running{true};
    std::atomic<int> scans{0};

    std::thread lidar([&running, &scans] {
        while (running) {
            std::this_thread::sleep_for(std::chrono::milliseconds(10));
            ++scans;
        }
    });

    std::this_thread::sleep_for(std::chrono::milliseconds(100));     // the robot runs for a while
    running = false;                                                  // ask the thread to stop
    lidar.join();                                                     // and wait until it has

    std::cout << std::boolalpha << "the lidar thread stopped after reading some scans: " << (scans > 0) << "\n";
}
```

```output
the lidar thread stopped after reading some scans: true
```

The exact number of scans depends on timing, so the program prints only that there were some. The pattern is what matters: `main` sets `running` to `false`, the thread sees it the next time round its loop and ends, and `join` waits for that. The thread is never killed from outside; it is asked to finish, and finishes cleanly, closing whatever it had open (lesson 4.3).

`std::atomic`, from `<atomic>`, is a value that several threads can read and change safely. Why that is needed is the rest of this lesson.

## A data race

Here two threads add to the *same* counter, 100,000 times each:

```cpp run
#include <iostream>
#include <thread>

int main() {
    long count = 0;
    auto work = [&count] {
        for (int i = 0; i < 100000; ++i) {
            ++count;
        }
    };
    std::thread a(work), b(work);
    a.join();
    b.join();
    std::cout << count << "\n";
}
```

The answer should be 200,000. Run it a few times: it may print 200000, or 116960, or 137284, different almost every time, and no output can be recorded for it. `++count` looks like one step, but the processor does three: read `count`, add one, write it back. If both threads read 41 at the same moment, both write 42, and one increment is lost.

Two threads accessing the same variable at the same time, with at least one of them writing, is a **data race**, and in C++ it is undefined behaviour (lesson 2.1). Losing counts is the mild version. On a robot, a scan being written by the lidar thread while the control thread reads it can give the controller half an old scan and half a new one, which matches no real moment at all.

Data races are among the hardest bugs to find, because they depend on timing: the program works on your computer and fails on the robot, or works for a week and then not. GCC's ThreadSanitizer, `-fsanitize=thread`, finds them as they happen:

```text
WARNING: ThreadSanitizer: data race (pid=230249)
  Write of size 8 at 0x7fffffffd828 by thread T2:
    #0 operator() race.cpp:5
  Previous write of size 8 at 0x7fffffffd828 by thread T1:
    #0 operator() race.cpp:5
```

Line 5 is `++count;`, written by two threads. (On some recent Linux systems ThreadSanitizer refuses to start, with "unexpected memory mapping"; running the program as `setarch $(uname -m) -R ./race` fixes that.) Build your threaded tests with it, as lesson 6.2 did with the address sanitizer.

## The fix for a counter: std::atomic

```cpp run
#include <atomic>
#include <iostream>
#include <thread>

int main() {
    std::atomic<long> count{0};
    auto work = [&count] {
        for (int i = 0; i < 100000; ++i) {
            ++count;
        }
    };
    std::thread a(work), b(work);
    a.join();
    b.join();
    std::cout << count << "\n";
}
```

```output
200000
```

On a `std::atomic`, `++count` is done as one indivisible step, so no increment can be lost: 200000, every time. Atomics are the right tool for single values shared between threads: flags, counters, the latest single reading. They are fast, because the processor has special instructions for them.

They are not enough for anything bigger. A scan is 360 values; a pose is three. Making each one atomic would still let a reader see some new values and some old. Sharing a whole piece of data safely needs a lock, which is lesson 6.5.

`std::shared_ptr` (lesson 4.4) keeps its count of owners with atomic operations, so copying and destroying `shared_ptr`s in different threads is safe. But the object it points at is *not* protected: two threads changing it through their `shared_ptr`s is still a data race.

## When a robot needs threads

Threads are for things that wait, or that run at different rates: reading sensors that block until data arrives, sending logs to disk, talking to the operator over a network, while the control loop keeps time. Each extra thread costs: a little memory, a little time to switch between them, and a lot of care, because every piece of data two threads share is a data race waiting to happen.

The usual design, and the one lesson 6.5 builds, is a few threads with clear jobs, each owning its own data, and sharing as little as possible, through a few small, well-guarded places.

::: note Real-time threads
On a robot, the control thread must not be held up by a log being written or a network message arriving. Operating systems let some threads be given a higher **priority**, so they run first whenever they are ready, and real-time variants of Linux make that guarantee much stronger. Setting priorities is done with the operating system's own functions, not standard C++, and is part of the robotics parts of this course.
:::

::: warn Common mistakes at this stage
- **Forgetting `join`.** A `std::thread` destroyed while still joinable stops the whole program.
- **A plain `bool` as a stop flag.** Use `std::atomic<bool>`; a plain one is a data race, and the thread may never see the change.
- **Two threads changing one plain variable.** A data race: undefined behaviour, even if it seems to work.
- **A lambda that captures a local by reference and outlives it.** Join before the local goes out of scope (lesson 5.3).
- **Atomics for big data.** Each part is safe on its own, but the whole can be half old and half new. Use a lock (lesson 6.5).
- **Threads for everything.** Start with one; add a thread for a clear reason.
:::

## Tasks

::: task 5 Three sensors
Start three threads, one per sensor, each counting its own 4 readings with 10 ms between them, then join all three and print the counts. Store the threads in a `std::vector<std::thread>`.

::: solution
```cpp
std::vector<int> counts(3, 0);
std::vector<std::thread> threads;
for (int s = 0; s < 3; ++s) {
    threads.emplace_back([&counts, s] {
        for (int i = 0; i < 4; ++i) {
            std::this_thread::sleep_for(std::chrono::milliseconds(10));
            ++counts[s];
        }
    });
}
for (auto& t : threads) {
    t.join();
}
```

Each thread changes only `counts[s]`, its own element, so there is no data race even though they share the vector. `s` is captured by value: each thread needs its own copy of the number, which by-reference would not give.
:::
:::

::: task 5 A clean stop
Change the stop-flag example so the lidar thread prints `lidar: stopping` just before it ends, and `main` prints `main: lidar has stopped` after `join`. In what order are they printed, and why can that order be relied on?

::: solution
`lidar: stopping` always comes first. The thread prints it before its function returns, and `join` does not return until the thread has finished, so `main` cannot print its line until then. `join` is a point of order between threads: everything the thread did happens before everything `main` does after joining.
:::
:::

::: task 4 Count with atomics
Two threads each count how many of 1,000,000 readings are below 0.5, from two halves of one `std::vector<double>`, into one `std::atomic<int>`. Then do it again with each thread counting into its own plain `int`, added up after `join`. Which is faster, and why?

::: solution
The second is usually much faster. Each `++` on the atomic makes the two processor cores agree on the counter's value, which takes time, a million times over. Separate counters need no agreement at all until the end. The general lesson: share as little as possible, and combine results once, at the end, rather than sharing a running total.
:::
:::

::: task 3 Race or not?
Which of these is a data race? (a) Two threads read the same `const` vector. (b) One thread writes a plain `double`, another reads it. (c) Two threads each write to a different element of the same vector. (d) One thread writes a `std::atomic<double>`, another reads it.

::: solution
Only (b). Reading alone, (a), is never a race. (c) touches different variables. (d) is atomic. A race needs the *same* variable, at the same time, with at least one write, and no protection.
:::
:::

## Check yourself

::: check
Q: What does `t.join()` do?
- Starts the thread
* Waits until the thread has finished
- Stops the thread at once
Why: A thread must be joined before its `std::thread` is destroyed.

Q: Two threads each do `++count` 100,000 times on a plain `long`. What is printed?
- Always 200000
* Often less, and different from run to run: it is a data race
- It does not compile
Why: `++` is read, add, write, and two threads can interleave those steps.

Q: Why is the stop flag a `std::atomic<bool>`?
* So one thread can set it and another read it without a data race
- So it is faster
- Because `bool` cannot be shared
Why: With a plain `bool`, the thread might never see the change, and it is undefined behaviour.

Q: What is `std::atomic` not enough for?
- A counter
- A stop flag
* A scan of 360 readings that must be read all from one moment
Why: Each value would be safe, but the whole could mix old and new. That needs a lock (lesson 6.5).
:::

## Key terms

| Term | Meaning |
|---|---|
| Thread | A separate line of execution, running at the same time as others. |
| `std::thread` | Starts a thread running a function. |
| `join` | Waits for a thread to finish. |
| `std::atomic` | A value several threads can read and change safely. |
| Data race | Two threads using one variable at the same time, at least one writing, unprotected: undefined behaviour. |
| ThreadSanitizer | `-fsanitize=thread`: finds data races as they happen. |
| Priority | How urgently the operating system runs a thread. |
| `-pthread` | Builds a program with thread support on Linux. |
