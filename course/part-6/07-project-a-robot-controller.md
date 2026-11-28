title: Project: a robot controller
minutes: 120
robot: Everything so far, in one small program. A robot drives towards a wall. A controller decides each tick whether it may move; a driver turns that decision into bytes; a motor board reads the bytes and turns the wheels; a guard makes sure the motors stop however the program ends; every tick is logged; and tests prove the pieces right before any of it drives. This project builds that program as a real C++ project, in several files with CMake, and runs it against a simulated world that receives the real bytes. Then it shows the same program wired to real hardware.
can:
  - organise a robot program into parts, each in its own files
  - connect interfaces, implementations, fakes and a simulator
  - build a library, a program and its tests with CMake, and run the tests with CTest
  - run the whole control stack against a simulated world, bytes and all
  - see how the same controller runs on real hardware with threads and a fixed-rate loop
---

## Before you start

::: check
Q: In lesson 6.3, why could `SafetyController` be tested without a robot?
* It used only interfaces, so fakes could be given to it
- It was a template
- It had no member functions
Why: That one design decision is what lets this project run the same controller in tests, in a simulator, and on a robot.
:::

## The plan

| Part | Files | From lesson |
|---|---|---|
| The interfaces every part agrees on | `robot.h` | 3.5, 6.3, 6.6 |
| Frames on the wire | `frame.h`, `frame.cpp` | 6.6 |
| The controller, the serial driver and the motor guard | `controller.h`, `controller.cpp` | 6.3, 6.6, 4.3 |
| A simulated world | `sim.h` | 6.3 |
| The program | `main.cpp` | 5.5, 5.6 |
| The tests | `tests.cpp` | 6.2, 6.3 |
| The build | `CMakeLists.txt` | 2.7, 6.2 |

Make an empty folder and create each file as it appears. Every build and run in this lesson was checked by building exactly these files.

## The interfaces

Everything the parts say to each other goes through these. Nothing here does any work; it only says what each kind of thing can do.

```cpp file robot.h
#pragma once

#include <chrono>
#include <cstdint>
#include <optional>
#include <vector>

using TimePoint = std::chrono::steady_clock::time_point;
using Bytes = std::vector<std::uint8_t>;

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

class Port {
public:
    virtual ~Port() = default;
    virtual void write(const Bytes& bytes) = 0;
};
```

`Port` is lesson 6.6's: the thing a driver writes bytes to. On the robot it is a serial port; in the simulator it is the simulated motor board.

## Frames

Lesson 6.6's encoder and reader, now with the length limit from its task. The helpers that only `frame.cpp` uses are in an **unnamed namespace**, `namespace { ... }`, which makes them invisible to every other file: the C++ way of saying "private to this source file".

```cpp file frame.h
#pragma once

#include <cstddef>
#include <cstdint>
#include <optional>

#include "robot.h"

Bytes encode_speeds(std::int16_t left_mm_s, std::int16_t right_mm_s);
std::int16_t get16(std::uint8_t low, std::uint8_t high);

struct Frame {
    std::uint8_t type = 0;
    Bytes data;
};

class FrameReader {
public:
    std::optional<Frame> feed(std::uint8_t b);
    int rejected() const { return rejected_; }

private:
    enum class State { Start, Type, Length, Data, Checksum };
    State state_ = State::Start;
    Frame frame_;
    std::size_t length_ = 0;
    std::uint8_t sum_ = 0;
    int rejected_ = 0;
};
```
```cpp file frame.cpp
#include "frame.h"

namespace {

void put16(Bytes& out, std::int16_t value) {
    auto u = static_cast<std::uint16_t>(value);
    out.push_back(static_cast<std::uint8_t>(u & 0xFF));
    out.push_back(static_cast<std::uint8_t>(u >> 8));
}

const std::size_t max_length = 16;

}

Bytes encode_speeds(std::int16_t left_mm_s, std::int16_t right_mm_s) {
    Bytes f = {0xAA, 0x01, 4};
    put16(f, left_mm_s);
    put16(f, right_mm_s);
    std::uint8_t sum = 0;
    for (std::size_t i = 1; i < f.size(); ++i) {
        sum ^= f[i];
    }
    f.push_back(sum);
    return f;
}

std::int16_t get16(std::uint8_t low, std::uint8_t high) {
    return static_cast<std::int16_t>(static_cast<std::uint16_t>(low | (high << 8)));
}

std::optional<Frame> FrameReader::feed(std::uint8_t b) {
    switch (state_) {
        case State::Start:
            if (b == 0xAA) {
                state_ = State::Type;
            }
            return std::nullopt;
        case State::Type:
            frame_ = Frame{b, {}};
            sum_ = b;
            state_ = State::Length;
            return std::nullopt;
        case State::Length:
            if (b > max_length) {
                ++rejected_;
                state_ = State::Start;
                return std::nullopt;
            }
            length_ = b;
            sum_ ^= b;
            state_ = length_ == 0 ? State::Checksum : State::Data;
            return std::nullopt;
        case State::Data:
            frame_.data.push_back(b);
            sum_ ^= b;
            if (frame_.data.size() == length_) {
                state_ = State::Checksum;
            }
            return std::nullopt;
        case State::Checksum:
            state_ = State::Start;
            if (b != sum_) {
                ++rejected_;
                return std::nullopt;
            }
            return frame_;
    }
    return std::nullopt;
}
```

## The controller, the driver and the guard

The controller is lesson 6.3's, with `last_command()` added so the program can log and test what it decided. The driver is lesson 6.6's `SerialMotorDriver`, with lesson 6.2's `NaN` rule built in. The guard is lesson 4.3's, now working with any `MotorDriver`.

```cpp file controller.h
#pragma once

#include <chrono>

#include "robot.h"

class SafetyController {
public:
    SafetyController(const DistanceSensor& sensor, MotorDriver& motors, const Clock& clock)
        : sensor_(sensor), motors_(motors), clock_(clock) {}
    void tick();
    double last_command() const { return last_; }

private:
    const DistanceSensor& sensor_;
    MotorDriver& motors_;
    const Clock& clock_;
    std::chrono::milliseconds max_age_{500};
    double stop_m_ = 0.5;
    double cruise_mps_ = 0.5;
    double last_ = 0.0;
};

class SerialMotorDriver : public MotorDriver {
public:
    explicit SerialMotorDriver(Port& port) : port_(port) {}
    void set_speed(double mps) override;

private:
    Port& port_;
};

class MotorGuard {
public:
    explicit MotorGuard(MotorDriver& motors) : motors_(motors) {}
    ~MotorGuard() { motors_.set_speed(0.0); }
    MotorGuard(const MotorGuard&) = delete;
    MotorGuard& operator=(const MotorGuard&) = delete;

private:
    MotorDriver& motors_;
};
```
```cpp file controller.cpp
#include "controller.h"

#include <algorithm>
#include <cmath>

#include "frame.h"

void SafetyController::tick() {
    std::optional<Reading> r = sensor_.latest();
    double speed = cruise_mps_;
    if (!r || clock_.now() - r->taken > max_age_ || r->distance_m < stop_m_) {
        speed = 0.0;
    }
    motors_.set_speed(speed);
    last_ = speed;
}

void SerialMotorDriver::set_speed(double mps) {
    if (std::isnan(mps)) {
        mps = 0.0;
    }
    double mm_s = std::clamp(mps * 1000.0, -32767.0, 32767.0);
    auto v = static_cast<std::int16_t>(std::lround(mm_s));
    port_.write(encode_speeds(v, v));
}
```

`SafetyController::tick` folds lesson 6.3's three stop rules into one `if`, joined with `||` (lesson 1.7): no reading, or a reading too old, or something too close. Short-circuit evaluation means `r->taken` is never touched when `r` is empty.

## A simulated world

The simulator is one class that plays three parts at once: it is the sensor (it knows how far the wall is), the clock (time moves when `step` is called), and the port (it receives bytes, and a `FrameReader` inside it, standing for the motor board, decodes them and sets the wheel speed). A class can implement several interfaces by listing them all after the colon; each is a separate "is a" (lesson 3.5).

```cpp file sim.h
#pragma once

#include <chrono>

#include "frame.h"
#include "robot.h"

// A pretend world: a robot on a straight track, a wall ahead, a clock that moves when told,
// and a motor board at the far end of a pretend cable, which reads frames like the real one.
class SimWorld : public DistanceSensor, public Clock, public Port {
public:
    explicit SimWorld(double wall_m) : wall_m_(wall_m) {}

    std::optional<Reading> latest() const override { return Reading{wall_m_ - x_, t_}; }
    TimePoint now() const override { return t_; }
    void write(const Bytes& bytes) override {
        for (std::uint8_t b : bytes) {
            if (auto f = board_.feed(b)) {
                speed_mps_ = get16(f->data[0], f->data[1]) / 1000.0;
            }
        }
    }

    void step(std::chrono::milliseconds dt) {
        x_ += speed_mps_ * std::chrono::duration<double>(dt).count();
        t_ += dt;
    }
    double x() const { return x_; }
    double gap() const { return wall_m_ - x_; }
    double speed() const { return speed_mps_; }

private:
    double wall_m_;
    double x_ = 0.0;
    double speed_mps_ = 0.0;
    TimePoint t_{};
    FrameReader board_;
};
```

The important line is in `write`: the simulated board learns its speed only by decoding the bytes the real `SerialMotorDriver` sent. So a run through the simulator exercises the controller, the driver, the frame encoder and the frame reader together: everything except the copper wire.

## The program

`main` builds the world, the driver and the controller, runs 100 ticks a second of simulated time (lesson 5.5's rate, without the waiting, since simulated time only moves when told), logs every tenth tick to a CSV file (lesson 5.6), and stops the run once the robot has stopped. The `MotorGuard` sends a final stop when its block ends, as it would on the robot after an error.

```cpp file main.cpp
#include <chrono>
#include <fstream>
#include <iomanip>
#include <iostream>

#include "controller.h"
#include "sim.h"

int main() {
    using std::chrono::milliseconds;
    SimWorld world(3.0);                                // a wall 3 m ahead
    SerialMotorDriver motors(world);                    // the real driver, sending real frames
    SafetyController controller(world, motors, world);
    std::ofstream log("run.csv");
    log << "t,x,speed\n";

    int ticks = 0;
    {
        MotorGuard guard(motors);
        for (; ticks < 1000; ++ticks) {                 // 10 s at 100 ticks a second
            controller.tick();
            world.step(milliseconds(10));
            if (ticks % 10 == 0) {
                log << ticks * 0.01 << "," << world.x() << "," << world.speed() << "\n";
            }
            if (controller.last_command() == 0.0 && world.speed() == 0.0) {
                break;                                  // stopped: the run is over
            }
        }
    }
    std::cout << std::fixed << std::setprecision(3);
    std::cout << "stopped after " << ticks << " ticks, " << world.gap() << " m from the wall\n";
}
```

## The tests

The tests check each part alone, then the whole stack in the simulator. They are written now, so the build below can make them too:

```cpp file tests.cpp
#include <iostream>
#include <string>

#include "controller.h"
#include "frame.h"
#include "sim.h"

int failures = 0;
void check(bool ok, const std::string& what) {
    if (!ok) {
        ++failures;
        std::cout << "FAIL: " << what << "\n";
    }
}

class FakeSensor : public DistanceSensor {
public:
    void set(double m, TimePoint t) { r_ = Reading{m, t}; }
    std::optional<Reading> latest() const override { return r_; }
private:
    std::optional<Reading> r_;
};

class FakeMotors : public MotorDriver {
public:
    void set_speed(double mps) override { last = mps; }
    double last = -1.0;
};

class FakeClock : public Clock {
public:
    TimePoint now() const override { return t; }
    TimePoint t{};
};

int main() {
    // frames
    FrameReader reader;
    int frames = 0;
    for (std::uint8_t b : encode_speeds(500, -250)) {
        if (auto f = reader.feed(b)) {
            ++frames;
            check(get16(f->data[0], f->data[1]) == 500 && get16(f->data[2], f->data[3]) == -250, "a frame survives the round trip");
        }
    }
    check(frames == 1, "one frame in, one frame out");
    Bytes damaged = encode_speeds(500, 500);
    damaged[4] ^= 0x40;
    for (std::uint8_t b : damaged) {
        check(!reader.feed(b), "a damaged frame is never returned");
    }
    check(reader.rejected() == 1, "and it is counted");

    // the controller, with fakes
    FakeSensor sensor;
    FakeMotors motors;
    FakeClock clock;
    SafetyController c(sensor, motors, clock);
    sensor.set(2.0, clock.t);
    c.tick();
    check(motors.last == 0.5, "clear: drive");
    sensor.set(0.3, clock.t);
    c.tick();
    check(motors.last == 0.0, "close: stop");
    sensor.set(2.0, clock.t);
    clock.t += std::chrono::milliseconds(600);
    c.tick();
    check(motors.last == 0.0, "frozen sensor: stop");

    // the whole stack, in the simulated world
    SimWorld world(1.0);
    SerialMotorDriver driver(world);
    SafetyController sim(world, driver, world);
    for (int i = 0; i < 500; ++i) {
        sim.tick();
        world.step(std::chrono::milliseconds(10));
    }
    check(world.gap() > 0.45 && world.gap() <= 0.5, "the simulated robot stops just short of 0.5 m");
    check(world.speed() == 0.0, "and stays stopped");

    std::cout << (failures == 0 ? "all tests passed" : "tests failed") << "\n";
    return failures == 0 ? 0 : 1;
}
```

## The build

One library holds the robot's code. The program and the tests both link to it, so the tests test exactly the code the program runs.

```cmake file CMakeLists.txt
cmake_minimum_required(VERSION 3.16)
project(robot LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
add_compile_options(-Wall -Wextra)

add_library(robot_core frame.cpp controller.cpp)

add_executable(robot_sim main.cpp)
target_link_libraries(robot_sim PRIVATE robot_core)

enable_testing()
add_executable(robot_tests tests.cpp)
target_link_libraries(robot_tests PRIVATE robot_core)
add_test(NAME robot COMMAND robot_tests)
```

```bash run
cmake -S . -B build
cmake --build build
./build/robot_sim
```

```output
stopped after 501 ticks, 0.495 m from the wall
```

::: scene project
:::

The robot drove at 0.5 m/s, 5 mm per 10 ms tick, until the reading fell below 0.5 m, then the controller sent 0, the driver sent the frame for 0, the board decoded it, and the wheels stopped: at 0.495 m, within one tick's travel of the line. `run.csv` holds the run, ready to be graphed or replayed (lesson 5.6's demo did just that). The demo shows this run with every part labelled: the reading going in, the decision, the bytes on the wire, and the wheels.

## Running the tests

```bash run
cmake -S . -B build
cmake --build build
ctest --test-dir build 2>&1 | grep 'tests passed'
```

```output
100% tests passed, 0 tests failed out of 1
```

Three layers of test, as a real project has: the frames on their own; the controller with fakes, including the frozen sensor; and everything together in the simulated world. When a test fails, the layer it is in says where to look.

## On the real robot

To drive real hardware, only the edges change. The controller, the driver, the frames and the guard are the same files. A real `main` swaps the simulator for lesson 6.6's `LinuxSerialPort`, a clock that reads `steady_clock`, and a sensor fed by a lidar thread through lesson 6.5's `Latest`, and runs lesson 5.5's fixed-rate loop for real:

```cpp
#include <atomic>
#include <chrono>
#include <fstream>
#include <iostream>
#include <mutex>
#include <thread>

#include "controller.h"
#include "linux_serial_port.h"      // lesson 6.6's LinuxSerialPort
#include "lidar.h"                  // the lidar's own driver: read_front_distance() waits for a scan

template <typename T>
class Latest {                      // lesson 6.5
public:
    void set(const T& v) { std::lock_guard<std::mutex> lock(m_); value_ = v; }
    T get() const { std::lock_guard<std::mutex> lock(m_); return value_; }
private:
    mutable std::mutex m_;
    T value_{};
};

class SteadyClock : public Clock {
public:
    TimePoint now() const override { return std::chrono::steady_clock::now(); }
};

class LatestSensor : public DistanceSensor {    // what the lidar thread last wrote
public:
    explicit LatestSensor(const Latest<std::optional<Reading>>& box) : box_(box) {}
    std::optional<Reading> latest() const override { return box_.get(); }
private:
    const Latest<std::optional<Reading>>& box_;
};

int main() {
    using namespace std::chrono;
    try {
        LinuxSerialPort port("/dev/ttyUSB0");
        SerialMotorDriver motors(port);
        SteadyClock clock;
        Latest<std::optional<Reading>> scan_box;
        LatestSensor sensor(scan_box);
        SafetyController controller(sensor, motors, clock);
        std::ofstream log("run.csv");
        std::atomic<bool> running{true};

        std::thread lidar([&] {
            while (running) {
                double d = read_front_distance();             // waits for the next scan
                scan_box.set(Reading{d, steady_clock::now()});
            }
        });

        {
            MotorGuard guard(motors);
            auto next = steady_clock::now();
            for (int tick = 0; tick < 6000; ++tick) {          // one minute at 100 Hz
                controller.tick();
                log << tick << "," << controller.last_command() << "\n";
                next += milliseconds(10);
                if (steady_clock::now() > next) {
                    next = steady_clock::now();                // an overrun: do not try to catch up
                }
                std::this_thread::sleep_until(next);
            }
        }                                                      // the guard stops the motors here
        running = false;
        lidar.join();
    } catch (const std::exception& e) {
        std::cerr << "robot stopped: " << e.what() << "\n";
        return 1;
    }
}
```

Read it as a map of the course:

- the lidar waits for scans on its own thread (6.4), and hands each one to the control loop through `Latest` (6.5), which a small adapter, `LatestSensor`, presents as a `DistanceSensor` (3.5);
- the loop runs at 100 Hz with `sleep_until` and handles overruns (5.5);
- the `MotorGuard` (4.3) stops the motors when the loop ends, and if anything throws, such as the serial port failing to open (6.6), the `catch` reports it (5.4) after the guard has already stopped the wheels;
- the stop flag is atomic (6.4), and the thread is joined before `main` returns.

`lidar.h` stands for whatever library the real lidar comes with; every lidar has its own. This file was compiled with a stand-in for it, to be sure the rest is correct, but it needs the robot to run.

::: note What a real project adds
A production robot program adds more of the same, not something different: more sensors behind more interfaces, a state machine (2.4) above the safety controller, parameters read from a file (5.4's task) instead of written in the code, a log written by its own thread, and a launch system that starts it. In ROS 2, each of the parts here would usually be its own node, talking over ROS topics instead of through references; the classes inside them would look very like these.
:::

::: warn Common mistakes at this stage
- **Logic in `main`.** Keep `main` to building parts and connecting them; put decisions in classes that tests can reach.
- **A simulator that skips the real code.** If the simulator set the wheel speed directly instead of decoding bytes, the driver and frames would never be exercised. Make it go through the same path as the robot.
- **Tests that only run the whole program.** Test parts alone too, so a failure points somewhere.
- **Different code for the robot and the tests.** Link both to the same library.
- **Forgetting the guard on the real robot.** Every way out of the control loop must stop the motors.
:::

## Tasks

::: task 5 A closer wall
Change `main.cpp` to put the wall at 1.2 m. Predict how many ticks the run takes, then build and run it.

::: solution
With `SimWorld world(1.2);` it prints `stopped after 140 ticks, 0.500 m from the wall`. On paper, the gap reaches exactly 0.5 m after 140 ticks of 5 mm, which is not *below* 0.5, so you would predict one more tick, 141, ending at 0.495 m. But 0.005 cannot be stored exactly (lesson 1.4), and after 140 additions the gap is a hair under 0.5, so the robot stops a tick sooner; `0.500` is that hair, rounded to three places. When a prediction lands exactly on a boundary, floating-point rounding decides which side you end up on, which is one more reason to test edges rather than reason about them.
:::
:::

::: task 5 A test for the guard
Add a test that the `MotorGuard` sends a stop: make a `FakeMotors`, set its speed to 0.5, then make a `MotorGuard` for it in an inner block, and check after the block that `last` is 0.

::: solution
```cpp
FakeMotors m;
m.set_speed(0.5);
{
    MotorGuard g(m);
}
check(m.last == 0.0, "the guard stops the motors when it is destroyed");
```

It passes. The guard's whole job happens in its destructor, so the test is about the end of a block.
:::
:::

::: task 4 Noise on the wire
Make `SimWorld::write` flip one bit in every tenth frame it receives before decoding it, as a noisy cable might. Does the robot still stop safely? Add a test that checks it, and that the board rejected some frames.

::: solution
Keep a frame counter in `SimWorld`; in `write`, copy the bytes, and when `++frames_ % 10 == 0`, flip a bit of the copy (`copy[4] ^= 0x40`) before feeding it to `board_`. Add `int rejected() const { return board_.rejected(); }`. The robot still stops safely: a rejected frame leaves the wheels at their last speed for one tick, and the next good frame, 10 ms later, carries the stop. Check `world.gap() > 0.4` and `world.rejected() > 0`. Because the controller sends a command every tick, one lost frame costs one tick, which is why robots resend commands continuously instead of sending each one once.
:::
:::

::: task 3 A state machine on top
Lesson 2.4's state machine had `Idle`, `Driving` and `EStop`. Where in this project would it go, and which existing class would it give orders to?

::: solution
Above the safety controller: a new class, given the `SafetyController` (or a `MotorDriver`) and the operator's `CommandQueue` (6.5), that decides from events whether the robot should be driving at all. In `Idle` and `EStop` it sends 0 itself; in `Driving` it lets the safety controller decide. The safety controller stays the last word on stopping for obstacles, whatever the state machine wants, which is how safety layers are usually arranged: the lower layer can always say no.
:::
:::

## Check yourself

::: check
Q: Why do the program and the tests both link to the `robot_core` library?
* So the tests test exactly the code the program runs
- To make the build faster
- Because CMake requires it
Why: Separate copies could drift apart, and the tests would prove nothing about the program.

Q: What does the simulator's `write` do with the bytes the driver sends?
- Ignores them and sets the speed directly
* Decodes them with a `FrameReader`, as the real motor board would, and takes the speed from the frame
- Writes them to a file
Why: Then a simulated run tests the driver and the frames too.

Q: The run stops 0.495 m from the wall, not exactly 0.5. Why?
- A rounding error
* The robot moves 5 mm per tick and only stops on the tick after the gap goes below 0.5 m
- The sensor is wrong
Why: A loop in fixed steps stops at the end of a step (lesson 1.8).

Q: What changes between the simulated program and the real one?
* Only the edges: the port, the clock and where the sensor readings come from
- Everything
- The controller's rules
Why: The controller, driver, frames and guard are the same files in both.
:::

## Key terms

| Term | Meaning |
|---|---|
| Project | A program in several files with a build, tests and parts that each do one job. |
| Unnamed namespace | `namespace { ... }`: names visible only inside one source file. |
| Simulator | A pretend world that implements the same interfaces as the real hardware. |
| Multiple interfaces | One class implementing several interfaces: `class SimWorld : public DistanceSensor, public Clock, public Port`. |
| Adapter | A small class that makes one thing look like another interface, such as `LatestSensor`. |
| Layers of tests | Tests of parts alone, with fakes, and of everything together. |
