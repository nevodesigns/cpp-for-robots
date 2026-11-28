title: Sharing data safely
minutes: 60
robot: The lidar thread writes each new scan; the control thread reads the latest one. A scan is 360 readings, and if the control thread reads while the lidar thread is halfway through writing, it gets half of one scan and half of the next: a picture of a room at no real moment, with a wall that is in two places. Lesson 6.4 showed that atomics cannot prevent this for anything bigger than one value. This lesson uses locks to make sure that each scan is read whole, and builds the two shapes that robot threads share data through: the latest value, and a queue.
can:
  - protect shared data with a `std::mutex` and `std::lock_guard`
  - build a "latest value" box that one thread writes and another reads, safely
  - keep the time spent holding a lock short
  - recognise a deadlock, and avoid it with `std::scoped_lock`
  - build a queue that one thread fills and another waits on, with `std::condition_variable`
---

## Before you start

::: check
Q: Why was `std::atomic` not enough to share a whole scan in lesson 6.4?
* Each value would be safe on its own, but a reader could still see some new values and some old
- Atomics cannot hold `double`s
- Atomics are too slow
Why: A scan must change from one whole scan to the next in one step, as far as any reader can tell. That needs a lock.
:::

## A mutex

A **mutex** ("mutual exclusion"), from `<mutex>`, is a lock that only one thread can hold at a time. A thread that tries to take it while another holds it waits until it is free. Put every use of the shared data inside the lock, and no two threads can use it at once.

The lock is taken with a `std::lock_guard`, which is RAII (lesson 4.3): its constructor locks the mutex, and its destructor unlocks it, at the end of the block, however the block is left. You never call `unlock` yourself, and an error inside cannot leave the mutex locked for ever.

```cpp
std::mutex m;
std::vector<double> scan;

void write_scan(const std::vector<double>& fresh) {
    std::lock_guard<std::mutex> lock(m);      // locked from here...
    scan = fresh;
}                                             // ...to here
```

## The latest value

Here is the pattern robots use most: one thread keeps writing a value, another keeps reading the most recent one. As a class template (lesson 5.7), it works for scans, poses, or anything:

```cpp run
#include <array>
#include <atomic>
#include <iostream>
#include <mutex>
#include <thread>

template <typename T>
class Latest {
public:
    void set(const T& value) {
        std::lock_guard<std::mutex> lock(m_);
        value_ = value;
    }
    T get() const {
        std::lock_guard<std::mutex> lock(m_);
        return value_;                         // a copy, made while locked
    }
private:
    mutable std::mutex m_;
    T value_{};
};

using Scan = std::array<double, 360>;

int main() {
    Latest<Scan> latest;
    std::atomic<bool> running{true};

    std::thread lidar([&] {
        Scan s{};
        for (int n = 1; n <= 2000; ++n) {
            s.fill(static_cast<double>(n));    // scan number n: all 360 readings say n
            latest.set(s);
        }
        running = false;
    });

    int reads = 0, torn = 0;
    while (running) {
        Scan s = latest.get();
        ++reads;
        for (double r : s) {
            if (r != s[0]) {                   // a scan that mixes two scans
                ++torn;
                break;
            }
        }
    }
    lidar.join();
    std::cout << "torn scans read: " << torn << "\n";
}
```

```output
torn scans read: 0
```

The lidar thread writes 2000 scans as fast as it can, each with all its readings equal to its number, so any mixed scan is easy to spot: its readings would not all be the same. The control loop, here `main`, reads and checks as many as it can meanwhile. With the lock, not one scan is ever torn: `set` replaces the whole scan while holding the lock, and `get` copies the whole scan while holding it, so a read happens wholly before or wholly after a write.

Take the two `lock_guard`s out and run it again, and the count of torn scans is usually in the hundreds. (It changes every run, which is why only the locked version's output can be recorded.)

Two details:

- `get` returns a **copy**, made while locked. The caller then works on its own copy, with the lock already released. Returning a reference to `value_` would let the caller read it after the lock was gone, which would be a data race again.
- The mutex is `mutable`. `get` is `const`, since it does not change the value, but locking a mutex changes the mutex. `mutable` marks a member that may change even in a `const` member function; a mutex protecting the data is its classic use.

`[&]` captures everything by reference. It is used here only because the lambda is joined before anything it uses goes away; lesson 5.3's advice to name captures still stands for stored lambdas.

## Hold locks briefly

While one thread holds a lock, every other thread that wants it waits. On a robot, the one waiting may be the control loop. So:

- **Copy, then work.** Take the lock, copy the data out (or in), release it, and do the slow part, such as finding the nearest obstacle, on the copy. `Latest::get` does exactly this.
- **Never wait for something else while holding a lock.** No sleeping, no reading files, no waiting for hardware inside a `lock_guard`'s block.

A 360-value copy takes well under a microsecond. A control loop can afford that; it cannot afford to wait while another thread analyses the scan inside the lock.

## Deadlock

With two locks, a new failure appears. Thread 1 locks the map and then wants the pose; thread 2 locks the pose and then wants the map. Each holds what the other needs, and both wait for ever. This is a **deadlock**: the program does not crash, it simply stops, which on a robot can mean motors left running.

```cpp
// thread 1                              // thread 2
std::lock_guard<std::mutex> a(map_m);    std::lock_guard<std::mutex> b(pose_m);
std::lock_guard<std::mutex> b(pose_m);   std::lock_guard<std::mutex> a(map_m);    // each waits for the other
```

Two rules prevent it. Avoid holding two locks at once where you can. Where you must, take them together with `std::scoped_lock` (C++17), which locks several mutexes in a way that cannot deadlock, whatever order other threads use:

```cpp
std::scoped_lock both(map_m, pose_m);    // locks both, safely, and unlocks both at the end of the block
```

## A queue that waits

The operator's commands arrive on a network thread and must be carried out, in order, by the robot's thread. The robot's thread should *wait* when there are none, without checking over and over. A **condition variable**, `std::condition_variable` from `<condition_variable>`, lets a thread sleep until another tells it something has changed:

```cpp run
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <queue>
#include <string>
#include <thread>

class CommandQueue {
public:
    void push(const std::string& command) {
        {
            std::lock_guard<std::mutex> lock(m_);
            q_.push(command);
        }
        ready_.notify_one();                     // wake a waiting thread
    }
    std::string pop() {                          // waits until there is something
        std::unique_lock<std::mutex> lock(m_);
        ready_.wait(lock, [this] { return !q_.empty(); });
        std::string c = q_.front();
        q_.pop();
        return c;
    }
private:
    std::mutex m_;
    std::condition_variable ready_;
    std::queue<std::string> q_;
};

int main() {
    CommandQueue commands;

    std::thread robot([&commands] {
        while (true) {
            std::string c = commands.pop();
            std::cout << "robot: doing " << c << "\n";
            if (c == "STOP") {
                break;
            }
        }
    });

    for (const char* c : {"MOVE 1.5", "TURN 90", "MOVE 0.5", "STOP"}) {
        commands.push(c);                        // as if from the operator, over the network
    }
    robot.join();
    std::cout << "main: the robot thread has finished\n";
}
```

```output
robot: doing MOVE 1.5
robot: doing TURN 90
robot: doing MOVE 0.5
robot: doing STOP
main: the robot thread has finished
```

- `pop` takes a `std::unique_lock`, a lock guard that a condition variable is allowed to release and take back.
- `ready_.wait(lock, condition)` checks the condition; if it is false, it releases the lock and sleeps. When woken, it takes the lock back and checks again, and only returns when the condition is true. The check matters: threads can wake for no reason (a "spurious wakeup"), and the condition makes that harmless.
- `push` adds a command under the lock, then calls `notify_one()` to wake the waiting thread. It notifies *after* releasing the lock (the inner braces), so the woken thread can take the lock at once.
- `[this]` captures the object's own pointer, so the lambda can read `q_` (lesson 4.2's `this`).

The commands always come out in the order they went in, whatever the timing, because the queue is first in, first out (lesson 5.1) and only one thread takes from it. The robot thread spends its idle time asleep, using no processor at all.

::: note Without locks
A control loop that must never wait at all, not even a microsecond for a lock, can use a **lock-free** structure instead: for one writer and one reader, a ring buffer (lesson 5.1) whose two positions are `std::atomic`, so each side only ever writes its own position. Getting such code right is notoriously hard; use a well-tested library for it, and only when measurement shows a lock is too slow.
:::

::: warn Common mistakes at this stage
- **Calling `lock` and `unlock` by hand.** An early return or an error leaves the mutex locked. Use `std::lock_guard`.
- **Returning a reference to locked data.** The caller uses it after the lock is released. Return a copy.
- **Slow work inside a lock.** Copy out, release, then work.
- **Two locks taken in different orders.** A deadlock. Use `std::scoped_lock`, or hold one lock at a time.
- **`wait` without a condition.** Spurious wakeups then run the code with nothing to do. Always pass the condition.
- **Forgetting to protect a read.** Every access to shared data, reads included, must be inside the lock.
:::

## Tasks

::: task 5 A shared pose
Use `Latest<Pose>` (with lesson 2.3's `Pose`) for a localisation thread that writes the robot's pose 1000 times, with x, y and heading all set to the same number each time, while `main` reads it and counts any pose whose three values differ. Check that the count is 0.

::: solution
```cpp
Latest<Pose> pose;
std::atomic<bool> running{true};
std::thread localise([&] {
    for (int n = 1; n <= 1000; ++n) {
        double v = n;
        pose.set(Pose{v, v, v});
    }
    running = false;
});
int mixed = 0;
while (running) {
    Pose p = pose.get();
    if (p.x != p.y || p.y != p.heading_rad) {
        ++mixed;
    }
}
localise.join();
```

`mixed` is 0. A pose is only three `double`s, but a reader seeing a new x with an old heading would place the robot somewhere it never was, facing the wrong way. Small or not, shared data needs the lock.
:::
:::

::: task 5 Nearest, outside the lock
Write the control loop's step: get the latest scan from `Latest<Scan>` and find its nearest reading with `std::min_element` (lesson 5.2). Where must the `min_element` call be, relative to the lock, and why?

::: solution
```cpp
Scan s = latest.get();                                        // the lock is held only inside get()
double nearest = *std::min_element(s.begin(), s.end());       // work on the copy, unlocked
```

Outside it. `get` copies the scan while locked and returns, releasing the lock, so the lidar thread can write the next scan while the control loop searches this one. Searching inside the lock would make the lidar thread wait for the search every time.
:::
:::

::: task 4 A queue that can be closed
Add `void close()` to `CommandQueue`, after which `pop` returns an empty string once the queue is empty, instead of waiting for ever. Use it to end the robot thread without a `STOP` command.

::: solution
Add `bool closed_ = false;`. `close()` sets it under the lock and calls `ready_.notify_all()`. In `pop`:

```cpp
ready_.wait(lock, [this] { return !q_.empty() || closed_; });
if (q_.empty()) {
    return "";                                   // closed and empty: nothing more will come
}
```

The robot thread loops `while (true)` and breaks when `pop` returns `""`. Every waiting queue needs a way to be shut down; without one, the thread waiting on it can never be joined, and the program cannot end cleanly.
:::
:::

::: task 3 Find the deadlock
One thread does `lock_guard a(map_m); lock_guard b(pose_m);` and another does `lock_guard b(pose_m); lock_guard a(map_m);`. Explain how they can deadlock, and give two fixes.

::: solution
If the first thread takes `map_m` and the second takes `pose_m` at about the same moment, each then waits for the lock the other holds, for ever. Fix one: both use `std::scoped_lock both(map_m, pose_m);`. Fix two: decide on one order for every thread in the program (always the map, then the pose) and keep to it. The first is easier to get right.
:::
:::

## Check yourself

::: check
Q: What does a `std::lock_guard` do in its destructor?
- Locks the mutex
* Unlocks the mutex
- Deletes the mutex
Why: It is RAII: locked when made, unlocked when destroyed, at the end of its block.

Q: Why does `Latest::get` return a copy rather than a reference?
* So the caller can use it after the lock is released without a data race
- Copies are faster than references
- References cannot be returned from templates
Why: A reference would let the caller read the shared value unlocked.

Q: Why is the mutex in `Latest` marked `mutable`?
- So it can be copied
* So `get`, a `const` function, can still lock it
- So other classes can use it
Why: Locking changes the mutex even when the data is only read.

Q: What does `ready_.wait(lock, condition)` do while the condition is false?
* Releases the lock and sleeps until woken, then checks again
- Keeps the lock and checks over and over
- Returns at once
Why: It uses no processor while waiting, and the condition makes spurious wakeups harmless.
:::

## Key terms

| Term | Meaning |
|---|---|
| Mutex | A lock only one thread can hold at a time, from `<mutex>`. |
| `std::lock_guard` | Locks a mutex for the rest of its block: RAII. |
| Critical section | Code that runs while holding a lock. |
| Torn read | Reading shared data halfway through a write, getting parts of two values. |
| `mutable` | A member that may change in a `const` member function. |
| Deadlock | Threads each waiting for a lock another holds, for ever. |
| `std::scoped_lock` | Locks several mutexes at once, without deadlock. |
| Condition variable | Lets a thread sleep until another says something changed. |
| `std::unique_lock` | A lock guard a condition variable can release and retake. |
| Lock-free | Shared data structures built from atomics alone, with no locks. |
