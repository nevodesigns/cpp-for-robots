title: Fakes
minutes: 60
robot: The safety controller decides, every tick, whether the robot may drive: is there a reading, is it recent, is anything too close? Testing it seems to need a robot, a wall, a way to make the sensor freeze on purpose, and a stopwatch. It does not. If the controller talks to the sensor, the motors and the clock only through interfaces, a test can give it pretend ones: a sensor that says whatever the test wants, motors that only write down what they were told, and a clock that moves only when the test says so. These are fakes, and with them, the hardest cases become tests that run in a millisecond.
can:
  - put hardware, and time, behind interfaces
  - write fakes: a sensor that returns what a test sets, motors that record commands, a clock the test moves by hand
  - give a class its dependencies through its constructor
  - test behaviour that depends on time, without waiting
  - say what is and is not proved by a test with fakes
---

## Before you start

::: check
Q: In lesson 3.5, what made it possible to test `must_stop` without a real sensor?
* It took a `const DistanceSensor&`, so a `FakeSensor` could be passed in
- It was a template
- It did not use the sensor at all
Why: Code that only knows an interface can be handed a fake. This lesson does it for everything the controller touches.
:::

## Three interfaces

The controller needs three things from the world: the latest distance reading, a way to drive the motors, and the time. Each becomes an interface (lesson 3.5):

```cpp
struct Reading {
    double distance_m = 0.0;
    std::chrono::steady_clock::time_point taken;     // when the sensor measured it
};

class DistanceSensor {
public:
    virtual ~DistanceSensor() = default;
    virtual std::optional<Reading> latest() const = 0;
};

class MotorDriver {
public:
    virtual ~MotorDriver() = default;
    virtual void set_speed(double mps) = 0;
};

class Clock {
public:
    virtual ~Clock() = default;
    virtual std::chrono::steady_clock::time_point now() const = 0;
};
```

On the robot, a `LidarSensor` would implement `DistanceSensor` by talking to the hardware, a `SerialMotorDriver` would send bytes to the motor board (lesson 6.6), and a `SteadyClock` would return `std::chrono::steady_clock::now()`. The controller knows none of them.

The clock is an interface too, which may seem odd. But code that calls `steady_clock::now()` directly can only be tested by really waiting, and its tests give different answers on a busy computer. A clock the test controls makes time an input like any other, as lesson 5.5 promised.

## The controller

```cpp
class SafetyController {
public:
    SafetyController(const DistanceSensor& sensor, MotorDriver& motors, const Clock& clock)
        : sensor_(sensor), motors_(motors), clock_(clock) {}

    void tick() {
        std::optional<Reading> r = sensor_.latest();
        if (!r) {
            motors_.set_speed(0.0);                              // no reading at all
        } else if (clock_.now() - r->taken > max_age_) {
            motors_.set_speed(0.0);                              // a reading, but too old: the sensor has frozen
        } else if (r->distance_m < stop_m_) {
            motors_.set_speed(0.0);                              // something too close
        } else {
            motors_.set_speed(cruise_mps_);
        }
    }

private:
    const DistanceSensor& sensor_;
    MotorDriver& motors_;
    const Clock& clock_;
    std::chrono::milliseconds max_age_{500};
    double stop_m_ = 0.5;
    double cruise_mps_ = 0.5;
};
```

It is given everything it uses in its constructor, rather than making them itself or finding them by some global name. This is called **dependency injection**, and it is the whole trick: whoever makes the controller decides what it talks to. The program on the robot gives it the real lidar, motors and clock; a test gives it fakes.

The second rule is the interesting one. A sensor can freeze: its driver keeps returning the last reading it got, looking perfectly healthy, while the real sensor has stopped. Lesson 5.4 caught a sensor that sent *nothing*; this catches one that keeps sending the *same old thing*. Only the time the reading was taken can tell them apart.

## Three fakes

::: scene fakes
scenario: 3
:::

```cpp run
#include <chrono>
#include <iostream>
#include <optional>
#include <string>
#include <vector>

using TimePoint = std::chrono::steady_clock::time_point;

struct Reading {
    double distance_m = 0.0;
    TimePoint taken;
};

class DistanceSensor {
public:
    virtual ~DistanceSensor() = default;
    virtual std::optional<Reading> latest() const = 0;
};

class MotorDriver {
public:
    virtual ~MotorDriver() = default;
    virtual void set_speed(double mps) = 0;
};

class Clock {
public:
    virtual ~Clock() = default;
    virtual TimePoint now() const = 0;
};

class SafetyController {
public:
    SafetyController(const DistanceSensor& sensor, MotorDriver& motors, const Clock& clock)
        : sensor_(sensor), motors_(motors), clock_(clock) {}
    void tick() {
        std::optional<Reading> r = sensor_.latest();
        if (!r) {
            motors_.set_speed(0.0);
        } else if (clock_.now() - r->taken > max_age_) {
            motors_.set_speed(0.0);
        } else if (r->distance_m < stop_m_) {
            motors_.set_speed(0.0);
        } else {
            motors_.set_speed(cruise_mps_);
        }
    }
private:
    const DistanceSensor& sensor_;
    MotorDriver& motors_;
    const Clock& clock_;
    std::chrono::milliseconds max_age_{500};
    double stop_m_ = 0.5;
    double cruise_mps_ = 0.5;
};

// ---- the fakes ----
class FakeSensor : public DistanceSensor {
public:
    void set(double m, TimePoint taken) { reading_ = Reading{m, taken}; }
    void clear() { reading_ = std::nullopt; }
    std::optional<Reading> latest() const override { return reading_; }
private:
    std::optional<Reading> reading_;
};

class FakeMotors : public MotorDriver {
public:
    void set_speed(double mps) override { sent.push_back(mps); }
    std::vector<double> sent;                        // every command, in order
};

class FakeClock : public Clock {
public:
    TimePoint now() const override { return t_; }
    void advance(std::chrono::milliseconds d) { t_ += d; }
private:
    TimePoint t_{};
};

// ---- the tests ----
int failures = 0, checks = 0;
void check(bool ok, const std::string& what) {
    ++checks;
    if (!ok) {
        ++failures;
        std::cout << "FAIL: " << what << "\n";
    }
}

int main() {
    using std::chrono::milliseconds;
    FakeSensor sensor;
    FakeMotors motors;
    FakeClock clock;
    SafetyController controller(sensor, motors, clock);

    sensor.set(2.0, clock.now());
    controller.tick();
    check(motors.sent.back() == 0.5, "a clear, fresh reading: drive");

    sensor.set(0.3, clock.now());
    controller.tick();
    check(motors.sent.back() == 0.0, "something too close: stop");

    sensor.clear();
    controller.tick();
    check(motors.sent.back() == 0.0, "no reading at all: stop");

    sensor.set(2.0, clock.now());
    clock.advance(milliseconds(400));
    controller.tick();
    check(motors.sent.back() == 0.5, "a reading 400 ms old is still fresh: drive");

    clock.advance(milliseconds(200));                 // the same reading, now 600 ms old
    controller.tick();
    check(motors.sent.back() == 0.0, "a frozen sensor, 600 ms old: stop");

    check(motors.sent.size() == 5, "one command per tick");
    std::cout << checks << " checks, " << failures << " failed\n";
    return failures == 0 ? 0 : 1;
}
```

```output
6 checks, 0 failed
```

- **`FakeSensor`** returns whatever the test last `set`, or nothing after `clear`. The test decides what the world looks like.
- **`FakeMotors`** does nothing but record. Every speed the controller sent is in `sent`, so a test can check not only the last command but the whole history: "it sent exactly one command per tick", "it never sent more than 0.5".
- **`FakeClock`** starts at the clock's beginning and moves only when the test calls `advance`. The frozen-sensor test checks a 600 ms timeout in no time at all, and gives the same answer on every computer, every time.

The demo plays these scripted tests out on a robot. Choose a scenario, and the fakes' script runs: the sensor's readings, the clock's moves, and the commands the controller sends, recorded as `FakeMotors` records them.

`using TimePoint = ...;` at the top is the type alias of lesson 5.5, so the long type is written once.

## Fakes, stubs and mocks

You will meet three words for test stand-ins. A **stub** just returns fixed answers. A **fake** is a small working version, such as a clock you can move or a sensor you can script. A **mock** checks how it was used, for example "set_speed must be called exactly once with 0.0". `FakeMotors`, which records calls for the test to check, is part-way to a mock. The words are used loosely; what matters is that the code under test cannot tell the difference.

## What a test with fakes proves

These tests prove that the *controller's decisions* are right: given these readings at these times, it sends these commands. They do not prove that the real lidar driver reports the time correctly, or that the real motor board obeys `set_speed`. Those are tested separately, with the hardware, and those tests are slower, rarer and harder to automate.

That split is the point. Most of a robot's logic is decisions, and decisions can be tested quickly and completely with fakes, thousands of times a day. The thin layer that touches hardware is kept small, so that the part which can only be tested slowly is as little as possible.

::: note Simulation
A robot simulator, such as Gazebo, which works with ROS 2, is a very large fake: a whole pretend world, with physics, cameras and lidars that see pretend walls. The robot's code runs unchanged, talking to simulated sensors and motors through the same interfaces it would use on the real robot. The robotics parts of this course rely on the same idea.
:::

::: warn Common mistakes at this stage
- **Code that makes its own hardware objects.** A class that creates its own `LidarSensor` inside cannot be given a fake. Pass dependencies in.
- **Calling the real clock directly.** Time-dependent behaviour then cannot be tested reliably. Put time behind an interface.
- **Fakes that are too clever.** A fake with its own bugs makes tests that lie. Keep fakes as simple as possible.
- **Believing a passing test proves the hardware works.** It proves the logic. Test the hardware layer too.
- **A fake that outlives what refers to it, or the reverse.** The controller holds references; make the fakes first and keep them alive as long as the controller (lessons 4.1 and 4.4).
:::

## Tasks

::: task 5 Never too fast
Add a check that, across all the commands in `motors.sent`, the controller never sent a speed above 0.5 m/s. Use `std::all_of` with a lambda (lesson 5.3).

::: solution
```cpp
check(std::all_of(motors.sent.begin(), motors.sent.end(), [](double v) { return v <= 0.5; }),
      "never faster than cruise speed");
```

This kind of check, over the whole history, is what a recording fake makes possible: a property of everything the code did, not only its last step.
:::
:::

::: task 5 The edge of the timeout
Add tests for a reading exactly 500 ms old and one 501 ms old. Which does the controller treat as frozen? Is that what you want?

::: solution
```cpp
sensor.set(2.0, clock.now());
clock.advance(milliseconds(500));
controller.tick();
check(motors.sent.back() == 0.5, "exactly 500 ms old is still allowed");
clock.advance(milliseconds(1));
controller.tick();
check(motors.sent.back() == 0.0, "501 ms old is frozen");
```

`now - taken > max_age_` is `false` at exactly 500 ms, so the robot still drives. Whether the limit itself should count as too old is a decision; the test records it, so it cannot change by accident. With a fake clock, testing a single millisecond either side of a limit is trivial; with a real one it would be nearly impossible.
:::
:::

::: task 4 A fake that fails
Write `FakeMotorsThatFail`, whose `set_speed` throws `std::runtime_error("motor board not answering")` when a flag is set. How should the controller, or the code around it, respond? Write a test for your answer.

::: solution
```cpp
class FakeMotorsThatFail : public MotorDriver {
public:
    bool fail = false;
    void set_speed(double mps) override {
        if (fail) {
            throw std::runtime_error("motor board not answering");
        }
        sent.push_back(mps);
    }
    std::vector<double> sent;
};
```

A controller cannot fix a motor board that does not answer, so it should let the error travel out (lesson 5.4) to the code that runs the robot, which catches it, cuts power through the hardware emergency stop, and reports it. The test sets `fail = true`, calls `tick()` inside a `try`, and checks that the `catch` was reached. Fakes are how error paths, which are rare and dangerous on real hardware, get tested at all.
:::
:::

::: task 3 Which interface?
A function `void log_battery()` reads the battery voltage from the hardware and writes it, with the current time, to a log file. Name the three things it should be given, so that it can be tested without hardware or waiting.

::: solution
A battery interface (to read the voltage), a clock (for the time), and a stream to write to, `std::ostream&` (lesson 3.3): in the program, an `std::ofstream` (lesson 5.6); in a test, an `std::ostringstream`, whose `str()` the test then checks. The standard library's streams are an interface already, with a fake ready-made.
:::
:::

## Check yourself

::: check
Q: What is dependency injection?
- Copying a class into another
* Giving a class the things it uses, through its constructor, instead of it making them itself
- A way of compiling faster
Why: Then a test can give it fakes and the robot can give it real hardware.

Q: Why put the clock behind an interface?
* So tests can control time, and check timeouts instantly and the same every time
- Because `steady_clock` is wrong
- So the program runs faster
Why: Code that calls the real clock can only be tested by waiting.

Q: What does `FakeMotors` let a test check that a real motor could not?
- That the motor turns
* Every command the controller sent, in order
- The motor's temperature
Why: It records instead of acting.

Q: All the tests with fakes pass. What is proved?
- The robot works
* The controller's decisions are right for these inputs; the real hardware layer still needs its own tests
- Nothing
Why: Fakes test logic, not hardware.
:::

## Key terms

| Term | Meaning |
|---|---|
| Fake | A small working stand-in for something real, used in tests. |
| Stub | A stand-in that only returns fixed answers. |
| Mock | A stand-in that checks how it was used. |
| Dependency | Something a class uses: a sensor, motors, a clock. |
| Dependency injection | Giving a class its dependencies, usually through its constructor. |
| Fake clock | A clock that moves only when a test moves it. |
| Frozen sensor | A sensor that keeps reporting an old reading as if it were new. |
| Simulator | A pretend world for running robot code without a robot. |
