title: A ROS 2 node in C++
minutes: 85
robot: Lesson 13.1 published and listened from the command line. Now the robot's own parts become ROS 2 nodes written in C++. This lesson builds the first safety layer a mobile robot gets: a node that sits between whoever is driving (a person with a joystick, or a planner) and the motors, reads the lidar, and slows the robot down or stops it when something is in the way. A second node stands in for the robot itself, driving as it is told and publishing what its lidar would see in a small room with a box in it. Both are a real ROS 2 package, built with colcon and run with `ros2 run`, and the logic inside them is plain C++ that was tested before ROS 2 was involved at all.
can:
  - keep a node's logic in plain C++ classes, tested without ROS 2, and wrap them in a thin node
  - lay out a ROS 2 package: package.xml, CMakeLists.txt, headers and sources
  - write a node class: publishers, subscriptions, a timer, parameters and log messages
  - fill in and read a sensor_msgs/msg/LaserScan
  - build with colcon, source the result, run nodes, and set their parameters when they start and while they run
---

## Before you start

::: check
Q: A lidar driver publishes its scans best effort. What must a node that wants them do?
* Subscribe best effort too, for example with ROS 2's sensor data settings
- Subscribe with a deep queue
- Nothing, the default works
Why: A reliable subscriber does not connect to a best effort publisher (lesson 13.1). This lesson's stopper subscribes with `rclcpp::SensorDataQoS()`.

Q: Which fields of a LaserScan give the angle of reading number `i`?
* `angle_min` and `angle_increment`: the angle is `angle_min + i * angle_increment`
- `range_min` and `range_max`
- `header.stamp`
Why: From lesson 13.1's last task. The stopper uses exactly this to turn readings into points.
:::

## What we are building

Three nodes and three topics:

| Node | Subscribes to | Publishes on | Is |
|---|---|---|---|
| a driver (for now, `ros2 topic pub`) | | `cmd_vel_in` | whoever wants the robot to move |
| `stopper` | `scan`, `cmd_vel_in` | `cmd_vel` | the safety layer this lesson writes |
| `scan_sim` | `cmd_vel` | `scan` | the robot: its motors and its lidar, simulated |

The driver asks for a speed on `cmd_vel_in`. The stopper passes it on to `cmd_vel`, unchanged when the way ahead is clear, cut to 0.4 of it when something is closer than 1.0 m, and zero when something is closer than 0.4 m. Nav2, the navigation software of ROS 2, has a node that does this, its collision monitor, with a slow zone and a stop zone just like these. The driver does not know the stopper exists; it thinks it is talking to the motors. That is lesson 13.1's task 3 (a node put in between by renaming a topic), now for real.

## The logic, without ROS 2

A ROS 2 node is a poor place to put logic. To run it you need ROS 2 installed, nodes started, messages flowing: slow, and hard to test. So the decisions live in plain classes, and the node does only the ROS 2 part: take messages in, call the classes, send messages out. It is lesson 6.3's idea again. When the stopper misbehaves you can test `Stopper` on its own, in a fraction of a second, without a robot.

The program below has the two classes the nodes will use, tests for the first (lesson 6.2), and a drive towards the box, ten times a second:

- `Scan` holds the fields of a `sensor_msgs/msg/LaserScan` the stopper needs, in the same types (`float`, as a LaserScan's numbers are).
- `Stopper::nearest_ahead` turns each reading into a point, as lesson 11.4 did, and keeps the nearest one inside a **corridor** as wide as the robot, ahead of it. A reading outside `range_min` to `range_max` is not a real distance (lidars report too-close, too-far and no-echo this way, sometimes as infinity or `NaN`) and is skipped; the test with `NAN` checks this.
- `Stopper::limit` is the rule. Backing away is always allowed. It records its state, so the node can say when it changes.
- `World` is the room, 5 m by 3 m, with a box from (3.0, 1.2) to (3.4, 1.8), and a robot that can only drive straight. Its `scan` casts a ray for each beam against the four walls and the box's four sides, over 180° in front, as lesson 11.4's `cast` did.

```cpp run
#include <cmath>
#include <cstdio>
#include <string>
#include <vector>

const double pi = 3.14159265358979323846;

// ---- the logic, with no ROS in it ----

// A laser scan as ROS 2's sensor_msgs/msg/LaserScan carries it.
struct Scan {
    float angle_min = 0.0f;         // rad, the first beam
    float angle_increment = 0.0f;   // rad between beams
    float range_min = 0.0f, range_max = 0.0f;
    std::vector<float> ranges;      // m
};

// Lets speed commands through, slowed or stopped when something is in the way.
class Stopper {
public:
    enum class State { clear, slowing, stopped };

    Stopper(double stop_distance, double slow_distance, double slow_ratio, double half_width)
        : stop_(stop_distance), slow_(slow_distance), ratio_(slow_ratio), half_width_(half_width) {}

    // The nearest point ahead, in a corridor as wide as the robot.
    double nearest_ahead(const Scan& scan) const {
        double nearest = INFINITY;
        for (std::size_t i = 0; i < scan.ranges.size(); ++i) {
            float r = scan.ranges[i];
            if (!(r >= scan.range_min && r <= scan.range_max)) continue;   // not a real reading
            double a = scan.angle_min + i * scan.angle_increment;
            double x = r * std::cos(a), y = r * std::sin(a);
            if (x > 0.0 && std::abs(y) <= half_width_ && x < nearest) nearest = x;
        }
        return nearest;
    }

    // The speed to send, given the speed asked for and the nearest point ahead.
    double limit(double requested, double nearest) {
        if (requested <= 0.0) { state_ = State::clear; return requested; }   // backing away is allowed
        if (nearest < stop_) { state_ = State::stopped; return 0.0; }
        if (nearest < slow_) { state_ = State::slowing; return requested * ratio_; }
        state_ = State::clear;
        return requested;
    }

    State state() const { return state_; }

private:
    double stop_, slow_, ratio_, half_width_;
    State state_ = State::clear;
};

const char* name(Stopper::State s) {
    switch (s) {
        case Stopper::State::clear: return "clear";
        case Stopper::State::slowing: return "slowing";
        case Stopper::State::stopped: return "stopped";
    }
    return "?";
}

// A room 5 m by 3 m with a box in it, and a robot with a lidar that can only drive straight.
class World {
public:
    double x = 0.53, y = 1.5;   // the robot, facing along x

    void drive(double v, double dt) { x += v * dt; }

    Scan scan(int beams) const {
        Scan s;
        s.angle_min = static_cast<float>(-pi / 2);
        s.angle_increment = static_cast<float>(pi / (beams - 1));
        s.range_min = 0.05f;
        s.range_max = 8.0f;
        for (int i = 0; i < beams; ++i) {
            double a = s.angle_min + i * s.angle_increment;
            s.ranges.push_back(static_cast<float>(cast(std::cos(a), std::sin(a))));
        }
        return s;
    }

private:
    // How far a ray from the robot goes before it hits a wall or the box.
    double cast(double dx, double dy) const {
        double best = INFINITY;
        auto hit_x = [&](double wx, double y0, double y1) {   // a wall along y, at x = wx
            if (std::abs(dx) < 1e-12) return;
            double t = (wx - x) / dx, hy = y + t * dy;
            if (t > 0 && hy >= y0 && hy <= y1 && t < best) best = t;
        };
        auto hit_y = [&](double wy, double x0, double x1) {   // a wall along x, at y = wy
            if (std::abs(dy) < 1e-12) return;
            double t = (wy - y) / dy, hx = x + t * dx;
            if (t > 0 && hx >= x0 && hx <= x1 && t < best) best = t;
        };
        hit_x(0.0, 0.0, 3.0); hit_x(5.0, 0.0, 3.0); hit_y(0.0, 0.0, 5.0); hit_y(3.0, 0.0, 5.0);   // the room
        hit_x(3.0, 1.2, 1.8); hit_x(3.4, 1.2, 1.8); hit_y(1.2, 3.0, 3.4); hit_y(1.8, 3.0, 3.4);   // the box
        return best;
    }
};

// ---- tests of the logic, as in lesson 6.2 ----
int failures = 0;
void check(bool ok, const std::string& what) {
    if (!ok) { std::printf("FAILED: %s\n", what.c_str()); ++failures; }
}

int main() {
    Stopper test(0.4, 1.0, 0.4, 0.2);
    check(test.limit(0.5, 2.0) == 0.5, "clear road: full speed");
    check(std::abs(test.limit(0.5, 0.7) - 0.2) < 1e-12, "slow zone: 0.4 of the speed");
    check(test.limit(0.5, 0.3) == 0.0, "stop zone: stop");
    check(test.limit(-0.2, 0.3) == -0.2, "backing away from it is allowed");
    Scan one;
    one.angle_min = -0.1f; one.angle_increment = 0.1f; one.range_min = 0.05f; one.range_max = 8.0f;
    one.ranges = {1.0f, 2.0f, 0.01f, NAN};   // two good readings, one too close to be real, one missing
    check(std::abs(test.nearest_ahead(one) - 1.0 * std::cos(0.1)) < 1e-6, "nearest ahead in the corridor");
    std::printf("tests: %d failed\n\n", failures);

    // ---- a drive towards the box, ten times a second ----
    World world;
    Stopper stopper(0.4, 1.0, 0.4, 0.2);
    std::printf("   t      x  nearest  asked  sent  state\n");
    Stopper::State last = stopper.state();
    for (int k = 0; k <= 120; ++k) {
        double t = k * 0.1;
        Scan s = world.scan(61);
        double nearest = stopper.nearest_ahead(s);
        double sent = stopper.limit(0.5, nearest);
        if (k % 10 == 0 || stopper.state() != last)
            std::printf("%4.1f  %5.2f  %7.2f  %5.2f  %4.2f  %s\n", t, world.x, nearest, 0.5, sent, name(stopper.state()));
        last = stopper.state();
        if (last == Stopper::State::stopped) break;
        world.drive(sent, 0.1);
    }
    std::printf("\nstopped %.2f m from the box, %.2f m from the start\n", 3.0 - world.x, world.x - 0.53);
}
```

```output
tests: 0 failed

   t      x  nearest  asked  sent  state
 0.0   0.53     2.47   0.50  0.50  clear
 1.0   1.03     1.97   0.50  0.50  clear
 2.0   1.53     1.47   0.50  0.50  clear
 3.0   2.03     0.97   0.50  0.20  slowing
 4.0   2.23     0.77   0.50  0.20  slowing
 5.0   2.43     0.57   0.50  0.20  slowing
 5.9   2.61     0.39   0.50  0.00  stopped

stopped 0.39 m from the box, 2.08 m from the start
```

The robot drives at 0.5 m/s until the box is 0.97 m ahead, creeps at 0.2 m/s, and stops 0.39 m from the box. The tests passed, so the rule does what it says on its own; the drive shows the rule working with a scan.

::: scene stopper
:::

Slide the robot's starting point across the room. Up to y = 1.95 the corridor overlaps the box, and the robot slows and stops for it just as at 1.5. At 2.0 the corridor's edge only touches the box's corner: few beams find it, the robot first sees the box 0.52 m away, already well inside the slow zone, and stops 0.38 m from it. At 2.05 the robot's side would pass 5 cm from the box's corner, the corridor misses it, and the robot drives on to the far wall: right, because it would not have hit the box. Then cut the lidar to 7 beams and watch what it misses.

## A workspace and a package

ROS 2 code lives in **packages**, and packages live in a **workspace**: a folder with a `src` folder inside. This lesson's workspace:

```text
workspace/
  src/
    rover/
      package.xml
      CMakeLists.txt
      include/rover/stopper.hpp
      include/rover/world.hpp
      src/stopper_node.cpp
      src/scan_sim_node.cpp
```

Run `colcon build` in `workspace/`, and colcon finds every package under `src/`, works out the order to build them in from what each depends on, and builds each one with its own build system (CMake, for C++). It writes three folders next to `src`: `build/` (CMake's working files), `install/` (the programs and everything needed to run them), and `log/`.

### package.xml

Every package has a `package.xml`: its name, version, who looks after it, its licence, and what it depends on. colcon reads it to decide the build order; the tool `rosdep` reads it to install missing dependencies.

```xml file src/rover/package.xml
<?xml version="1.0"?>
<package format="3">
  <name>rover</name>
  <version>0.1.0</version>
  <description>A scan simulator and a node that stops the rover before it hits anything.</description>
  <maintainer email="you@example.com">You</maintainer>
  <license>MIT</license>

  <buildtool_depend>ament_cmake</buildtool_depend>

  <depend>rclcpp</depend>
  <depend>geometry_msgs</depend>
  <depend>sensor_msgs</depend>

  <export>
    <build_type>ament_cmake</build_type>
  </export>
</package>
```

`buildtool_depend` is what builds the package: `ament_cmake`, ROS 2's CMake helpers. Each `depend` is a package this one needs both to build and to run: the C++ client library `rclcpp` and the two message packages. Change the maintainer to yourself.

### CMakeLists.txt

The build itself is lesson 2.7's CMake, with ROS 2's helpers:

```cmake file src/rover/CMakeLists.txt
cmake_minimum_required(VERSION 3.8)
project(rover)

if(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
  add_compile_options(-Wall -Wextra -Wpedantic)
endif()

find_package(ament_cmake REQUIRED)
find_package(rclcpp REQUIRED)
find_package(geometry_msgs REQUIRED)
find_package(sensor_msgs REQUIRED)

add_executable(stopper src/stopper_node.cpp)
target_include_directories(stopper PRIVATE include)
ament_target_dependencies(stopper rclcpp geometry_msgs sensor_msgs)

add_executable(scan_sim src/scan_sim_node.cpp)
target_include_directories(scan_sim PRIVATE include)
ament_target_dependencies(scan_sim rclcpp geometry_msgs sensor_msgs)

install(TARGETS stopper scan_sim DESTINATION lib/${PROJECT_NAME})

ament_package()
```

- `find_package` finds each dependency, as for any CMake library.
- `add_executable` makes a program from a source file, one for each node.
- `target_include_directories` lets the sources include `rover/stopper.hpp` from the `include` folder.
- `ament_target_dependencies` is a ROS 2 helper that adds each dependency's headers and libraries to a target, in one line.
- `install` copies the programs into `install/rover/lib/rover`, where `ros2 run rover ...` looks for them.
- `ament_package()` comes last, and writes the files that let other packages, and `ros2`, find this one.

## The classes, in headers

The two classes go into headers, unchanged apart from a namespace, `rover`, so their names cannot clash with anyone else's:

```cpp file src/rover/include/rover/stopper.hpp
#pragma once

#include <cmath>
#include <vector>

namespace rover {

// A laser scan as ROS 2's sensor_msgs/msg/LaserScan carries it.
struct Scan {
    float angle_min = 0.0f;         // rad, the first beam
    float angle_increment = 0.0f;   // rad between beams
    float range_min = 0.0f, range_max = 0.0f;
    std::vector<float> ranges;      // m
};

// Lets speed commands through, slowed or stopped when something is in the way.
class Stopper {
public:
    enum class State { clear, slowing, stopped };

    Stopper(double stop_distance, double slow_distance, double slow_ratio, double half_width)
        : stop_(stop_distance), slow_(slow_distance), ratio_(slow_ratio), half_width_(half_width) {}

    // The nearest point ahead, in a corridor as wide as the robot.
    double nearest_ahead(const Scan& scan) const {
        double nearest = INFINITY;
        for (std::size_t i = 0; i < scan.ranges.size(); ++i) {
            float r = scan.ranges[i];
            if (!(r >= scan.range_min && r <= scan.range_max)) continue;   // not a real reading
            double a = scan.angle_min + i * scan.angle_increment;
            double x = r * std::cos(a), y = r * std::sin(a);
            if (x > 0.0 && std::abs(y) <= half_width_ && x < nearest) nearest = x;
        }
        return nearest;
    }

    // The speed to send, given the speed asked for and the nearest point ahead.
    double limit(double requested, double nearest) {
        if (requested <= 0.0) { state_ = State::clear; return requested; }   // backing away is allowed
        if (nearest < stop_) { state_ = State::stopped; return 0.0; }
        if (nearest < slow_) { state_ = State::slowing; return requested * ratio_; }
        state_ = State::clear;
        return requested;
    }

    State state() const { return state_; }

private:
    double stop_, slow_, ratio_, half_width_;
    State state_ = State::clear;
};

inline const char* name(Stopper::State s) {
    switch (s) {
        case Stopper::State::clear: return "clear";
        case Stopper::State::slowing: return "slowing";
        case Stopper::State::stopped: return "stopped";
    }
    return "?";
}

}  // namespace rover
```

```cpp file src/rover/include/rover/world.hpp
#pragma once

#include <cmath>
#include <vector>

#include "rover/stopper.hpp"

namespace rover {

const double pi = 3.14159265358979323846;

// A room 5 m by 3 m with a box in it, and a robot with a lidar that can only drive straight.
class World {
public:
    double x = 0.53, y = 1.5;   // the robot, facing along x

    void drive(double v, double dt) { x += v * dt; }

    Scan scan(int beams) const {
        Scan s;
        s.angle_min = static_cast<float>(-pi / 2);
        s.angle_increment = static_cast<float>(pi / (beams - 1));
        s.range_min = 0.05f;
        s.range_max = 8.0f;
        for (int i = 0; i < beams; ++i) {
            double a = s.angle_min + i * s.angle_increment;
            s.ranges.push_back(static_cast<float>(cast(std::cos(a), std::sin(a))));
        }
        return s;
    }

private:
    // How far a ray from the robot goes before it hits a wall or the box.
    double cast(double dx, double dy) const {
        double best = INFINITY;
        auto hit_x = [&](double wx, double y0, double y1) {   // a wall along y, at x = wx
            if (std::abs(dx) < 1e-12) return;
            double t = (wx - x) / dx, hy = y + t * dy;
            if (t > 0 && hy >= y0 && hy <= y1 && t < best) best = t;
        };
        auto hit_y = [&](double wy, double x0, double x1) {   // a wall along x, at y = wy
            if (std::abs(dy) < 1e-12) return;
            double t = (wy - y) / dy, hx = x + t * dx;
            if (t > 0 && hx >= x0 && hx <= x1 && t < best) best = t;
        };
        hit_x(0.0, 0.0, 3.0); hit_x(5.0, 0.0, 3.0); hit_y(0.0, 0.0, 5.0); hit_y(3.0, 0.0, 5.0);   // the room
        hit_x(3.0, 1.2, 1.8); hit_x(3.4, 1.2, 1.8); hit_y(1.2, 3.0, 3.4); hit_y(1.8, 3.0, 3.4);   // the box
        return best;
    }
};

}  // namespace rover
```

(`name` is now `inline`, because a function defined in a header that several source files include must be, or the linker finds several copies. Each node here has one source file, but headers outlive such facts.)

## The stopper node

```cpp file src/rover/src/stopper_node.cpp
#include <memory>

#include "geometry_msgs/msg/twist.hpp"
#include "rclcpp/rclcpp.hpp"
#include "rover/stopper.hpp"
#include "sensor_msgs/msg/laser_scan.hpp"

using geometry_msgs::msg::Twist;
using sensor_msgs::msg::LaserScan;

class StopperNode : public rclcpp::Node {
public:
    StopperNode()
        : Node("stopper"),
          stopper_(declare_parameter("stop_distance", 0.4), declare_parameter("slow_distance", 1.0),
                   declare_parameter("slow_ratio", 0.4), declare_parameter("half_width", 0.2)) {
        cmd_out_ = create_publisher<Twist>("cmd_vel", 10);
        scan_in_ = create_subscription<LaserScan>(
            "scan", rclcpp::SensorDataQoS(), [this](const LaserScan& msg) {
                rover::Scan s{msg.angle_min, msg.angle_increment, msg.range_min, msg.range_max, msg.ranges};
                nearest_ = stopper_.nearest_ahead(s);
                have_scan_ = true;
            });
        cmd_in_ = create_subscription<Twist>("cmd_vel_in", 10, [this](const Twist& msg) {
            Twist out = msg;
            if (!have_scan_) {
                out.linear.x = 0.0;   // blind: nothing moves until the first scan
            } else {
                out.linear.x = stopper_.limit(msg.linear.x, nearest_);
            }
            if (stopper_.state() != last_) {
                RCLCPP_INFO(get_logger(), "%s -> %s", rover::name(last_), rover::name(stopper_.state()));
                last_ = stopper_.state();
            }
            cmd_out_->publish(out);
        });
        RCLCPP_INFO(get_logger(), "stopping closer than %.2f m, slowing closer than %.2f m",
                    get_parameter("stop_distance").as_double(), get_parameter("slow_distance").as_double());
    }

private:
    rover::Stopper stopper_;
    rover::Stopper::State last_ = rover::Stopper::State::clear;
    double nearest_ = 0.0;
    bool have_scan_ = false;
    rclcpp::Publisher<Twist>::SharedPtr cmd_out_;
    rclcpp::Subscription<LaserScan>::SharedPtr scan_in_;
    rclcpp::Subscription<Twist>::SharedPtr cmd_in_;
};

int main(int argc, char** argv) {
    rclcpp::init(argc, argv);
    rclcpp::spin(std::make_shared<StopperNode>());
    rclcpp::shutdown();
    return 0;
}
```

Piece by piece:

- **A node is a class derived from `rclcpp::Node`** (lesson 3.5). Its constructor passes the node's name, `"stopper"`, to `Node`'s.
- **`declare_parameter("stop_distance", 0.4)`** says the node has a setting called `stop_distance`, 0.4 unless it was given another value when it started, and returns its value. Parameters are declared in the constructor, before `stopper_` is built from them, which is why they are called in the member initialiser list.
- **`create_publisher<Twist>("cmd_vel", 10)`** makes a publisher of `Twist` messages on `cmd_vel`, with a queue of 10 and the default settings (reliable, volatile). It returns a `std::shared_ptr` (lesson 4.4), named `SharedPtr` in ROS 2; the node keeps it, because the publisher lives only as long as someone holds it.
- **`create_subscription<LaserScan>("scan", rclcpp::SensorDataQoS(), callback)`** subscribes to scans with ROS 2's settings for sensor data: best effort, depth 5. The callback is a lambda (lesson 5.3) that captures `this`, so it can use the node's members. ROS 2 calls it with each scan.
- The scan callback only remembers the nearest distance. The command callback does the work: each time a speed is asked for, it limits it with the latest distance and publishes the result. If no scan has come yet the node sends zero: **a safety node that cannot see must not let the robot move**.
- **`RCLCPP_INFO(get_logger(), ...)`** writes a log line, with `printf`'s format. Its siblings are `RCLCPP_DEBUG`, `RCLCPP_WARN`, `RCLCPP_ERROR` and `RCLCPP_FATAL`. Log lines go to the terminal and to the topic `/rosout`, where tools collect them. The node logs only when its state changes; a log line ten times a second is one nobody reads.
- **`main`**: `rclcpp::init` starts ROS 2 (and reads the command line arguments, such as parameters), `rclcpp::spin` runs the node, calling its callbacks as messages arrive, until Ctrl+C, and `rclcpp::shutdown` cleans up.

## The scan simulator node

```cpp file src/rover/src/scan_sim_node.cpp
#include <chrono>
#include <memory>

#include "geometry_msgs/msg/twist.hpp"
#include "rclcpp/rclcpp.hpp"
#include "rover/world.hpp"
#include "sensor_msgs/msg/laser_scan.hpp"

using namespace std::chrono_literals;
using geometry_msgs::msg::Twist;
using sensor_msgs::msg::LaserScan;

// Stands in for the robot: drives as cmd_vel says, and publishes what its lidar would see.
class ScanSim : public rclcpp::Node {
public:
    ScanSim() : Node("scan_sim") {
        beams_ = declare_parameter("beams", 61);
        scan_out_ = create_publisher<LaserScan>("scan", rclcpp::SensorDataQoS());
        cmd_in_ = create_subscription<Twist>("cmd_vel", 10, [this](const Twist& msg) { speed_ = msg.linear.x; });
        timer_ = create_wall_timer(100ms, [this] { tick(); });
    }

private:
    void tick() {
        world_.drive(speed_, 0.1);
        rover::Scan s = world_.scan(beams_);
        LaserScan msg;
        msg.header.stamp = now();
        msg.header.frame_id = "laser";
        msg.angle_min = s.angle_min;
        msg.angle_max = s.angle_min + (beams_ - 1) * s.angle_increment;
        msg.angle_increment = s.angle_increment;
        msg.range_min = s.range_min;
        msg.range_max = s.range_max;
        msg.ranges = s.ranges;
        scan_out_->publish(msg);
    }

    rover::World world_;
    int beams_;
    double speed_ = 0.0;
    rclcpp::Publisher<LaserScan>::SharedPtr scan_out_;
    rclcpp::Subscription<Twist>::SharedPtr cmd_in_;
    rclcpp::TimerBase::SharedPtr timer_;
};

int main(int argc, char** argv) {
    rclcpp::init(argc, argv);
    rclcpp::spin(std::make_shared<ScanSim>());
    rclcpp::shutdown();
    return 0;
}
```

It is the same shape, with one new part, a **timer**: `create_wall_timer(100ms, callback)` calls `tick` every 100 ms, by the computer's clock. Each tick the robot drives for 0.1 s at the last speed on `cmd_vel`, and a LaserScan is filled in and published:

- `header.stamp` is when it was measured, `now()`; `header.frame_id` names the frame the readings are in (lesson 7.1), here `laser`. Lesson 13.3 says more about frames.
- `angle_min`, `angle_max`, `angle_increment`: the beams' angles, here from −90° to +90° every 3°.
- `range_min`, `range_max`: readings outside these are not real.
- `ranges`: the distances, one per beam.

A real lidar driver fills in the same fields from the sensor, and the stopper cannot tell the difference. That is the point of the simulator, and of lesson 13.3.

## Build it

Make the folder `workspace`, put the six files in it as shown, and in `workspace`:

```bash run ros
source /opt/ros/humble/setup.bash
colcon build
source install/setup.bash
ls install/rover/lib/rover
```

```output
scan_sim
stopper
```

`colcon build` took about 15 s here. Then **source the workspace**, `install/setup.bash`, so that `ros2` can find the new package as well as ROS 2's own; again in every new terminal. Forgetting is the commonest reason for `Package 'rover' not found`.

## Run it

Normally you would open three terminals, all with ROS 2 and the workspace sourced: `ros2 run rover scan_sim` in the first, `ros2 run rover stopper` in the second, and in the third a driver asking for 0.5 m/s ten times a second:

```text
ros2 topic pub -r 10 /cmd_vel_in geometry_msgs/msg/Twist "{linear: {x: 0.5}}"
```

and stop each with Ctrl+C. To run all of it with one script, so it could be checked, the block below starts the nodes in the background for 16 s, asks for 0.5 m/s for 12 s, and after 9 s listens to what the stopper sends the motors:

```bash run ros
source /opt/ros/humble/setup.bash
colcon build
source install/setup.bash
export RCUTILS_CONSOLE_OUTPUT_FORMAT="[{severity}] [{name}]: {message}"
export RCUTILS_LOGGING_BUFFERED_STREAM=0
timeout -s INT 16 ros2 run rover scan_sim 2>&1 &
timeout -s INT 16 ros2 run rover stopper 2>&1 &
sleep 2
timeout -s INT 12 ros2 topic pub -r 10 /cmd_vel_in geometry_msgs/msg/Twist "{linear: {x: 0.5}}" > /dev/null &
sleep 9
ros2 topic echo --once --no-daemon --field linear.x /cmd_vel geometry_msgs/msg/Twist
wait
```

```output
[INFO] [stopper]: stopping closer than 0.40 m, slowing closer than 1.00 m
[INFO] [stopper]: clear -> slowing
[INFO] [stopper]: slowing -> stopped
0.0
---
[INFO] [rclcpp]: signal_handler(SIGINT/SIGTERM)
[INFO] [rclcpp]: signal_handler(SIGINT/SIGTERM)
```

The stopper says what it was set to, then changes state twice, from clear to slowing to stopped, as the plain program did; and after 9 s it is sending 0.0 to the motors although 0.5 is still being asked for. The last two lines are each node noticing Ctrl+C's signal.

The details of the script: the two `export` lines make log lines shorter (no time stamp) and write them out at once rather than in batches; `2>&1` puts the log, which ROS 2 writes to the error stream, with the rest of the output; `--field linear.x` prints just one field.

How far the robot got this time, the script does not print, and for a reason: it depends on timing. The two nodes run on their own clocks, so the stopper may act on a scan up to 0.1 s old, and the motors on a command up to 0.1 s old. Run it twice and the robot stops a centimetre or two apart. The plain program was exact because it did everything in turn. A real robot is like the ROS 2 version, and the stop distance must allow for this delay: at 0.2 m/s, two tenths of a second is 4 cm.

## Parameters

Every parameter can be set when the node starts, after `--ros-args`, with `-p name:=value`:

```bash run ros
source /opt/ros/humble/setup.bash
colcon build
source install/setup.bash
export RCUTILS_CONSOLE_OUTPUT_FORMAT="[{severity}] [{name}]: {message}"
export RCUTILS_LOGGING_BUFFERED_STREAM=0
timeout -s INT 10 ros2 run rover stopper --ros-args -p stop_distance:=0.6 2>&1 &
sleep 3
ros2 param list --no-daemon /stopper
ros2 param get --no-daemon /stopper stop_distance
wait
```

```output
[INFO] [stopper]: stopping closer than 0.60 m, slowing closer than 1.00 m
  half_width
  qos_overrides./parameter_events.publisher.depth
  qos_overrides./parameter_events.publisher.durability
  qos_overrides./parameter_events.publisher.history
  qos_overrides./parameter_events.publisher.reliability
  slow_distance
  slow_ratio
  stop_distance
  use_sim_time
Double value is: 0.6
[INFO] [rclcpp]: signal_handler(SIGINT/SIGTERM)
```

`ros2 param list` shows the node's four parameters, and some that every node has: `use_sim_time` (lesson 13.3: whether to take the time from a simulator rather than the computer's clock) and `qos_overrides` (which let anyone change a topic's quality of service when the node starts, without changing its code). Many parameters at once go in a YAML file, passed with `--params-file`; that is how Nav2's hundreds of settings are given.

`ros2 param set /stopper stop_distance 0.6` changes a parameter while the node runs, and says `Set parameter successful`. But this stopper would carry on stopping at 0.4 m: it read its parameters once, in its constructor, and copied them into `Stopper`. Task 4 fixes that.

::: warn Common mistakes at this stage
- **Not sourcing the workspace** after building it, or in a new terminal. `Package 'rover' not found`.
- **Building in the wrong folder.** `colcon build` belongs in the workspace, the folder that holds `src`, not in the package.
- **Not keeping the `SharedPtr`** a `create_publisher`, `create_subscription` or `create_wall_timer` returned. Store it in a member, or it is destroyed at the end of the constructor and nothing happens, with no error.
- **Subscribing to a sensor with the default settings.** Use `rclcpp::SensorDataQoS()`.
- **Putting the logic in the callbacks.** Then it can only be tested by running ROS 2. Keep it in plain classes.
- **Forgetting to add a new source file, or a dependency, to CMakeLists.txt and package.xml.** It builds on your machine by luck, and fails on the robot.
:::

## Tasks

::: task 2 The rule by hand
The driver asks for 0.3 m/s. What does the stopper send when the nearest point ahead is 0.8 m? 0.35 m? And when the driver asks for −0.2 m/s with the nearest point at 0.35 m?

::: solution
0.12 m/s (0.4 × 0.3, the slow zone); 0 (the stop zone); −0.2 m/s, unchanged, because backing away from something is always allowed. The tests in the program check the same cases with 0.5 m/s.
:::
:::

::: task 3 Past the box
Start the robot at y = 2.05 instead of 1.5, in `World`. What happens, and is it right?

::: solution
It does not slow for the box at all: it drives on at 0.5 m/s, slows at 0.97 m from the far wall, at 7.0 s, and stops 0.39 m from it after 9.9 s, 4.08 m from the start. The robot is 0.4 m wide, so at y = 2.05 its right side is at 1.85 m, and the box's top side is at 1.8 m: it passes 5 cm clear. The corridor is exactly the robot's width, so it misses the box too, which is right. A real stopper adds a margin to the robot's width, because the robot never drives quite straight.
:::
:::

::: task 3 A cheaper lidar
Give the robot a lidar with 7 beams instead of 61 (`world.scan(7)`), and start it at y = 1.85. Where does it stop? Why?

::: solution
It stops at 4.3 s, only 0.32 m from the box, 0.08 m inside the stop zone; with 61 beams from the same start it stops at 0.39 m. Seven beams over 180° are 30° apart. The middle beam, straight ahead, passes 5 cm above the box (y = 1.85 against the box's 1.8). The next beam, 30° to the right, does hit the box's face once the robot is within about 1.1 m of it, but further and further below the robot's path the further away it is: the point it finds is inside the 0.2 m corridor only when the box is closer than 0.35 m. Until then, no beam that hits the box is in the corridor, and the stopper believes the way is clear. At 2.5 m, beams 30° apart are 1.3 m apart. A lidar's beams must be close enough together, at the distance that matters, that nothing as small as what you must stop for fits between them: at 1 m, 3° apart is 5 cm.
:::
:::

::: task 4 Change the stop distance while it runs
Make `ros2 param set /stopper stop_distance 0.6` take effect, and make the node refuse a negative distance. Hint: `add_on_set_parameters_callback` gives the node a function that is called with the new values before they are set, and can refuse them.

::: solution
Give `Stopper` a way to change it:

```cpp
void set_stop_distance(double d) { stop_ = d; }
```

and in the node's constructor (with `#include <vector>`):

```cpp
on_change_ = add_on_set_parameters_callback([this](const std::vector<rclcpp::Parameter>& changed) {
    rcl_interfaces::msg::SetParametersResult result;
    result.successful = true;
    for (const rclcpp::Parameter& p : changed) {
        if (p.get_name() != "stop_distance") continue;
        if (p.as_double() < 0.0) {
            result.successful = false;
            result.reason = "stop_distance must not be negative";
        } else {
            stopper_.set_stop_distance(p.as_double());
            RCLCPP_INFO(get_logger(), "now stopping closer than %.2f m", p.as_double());
        }
    }
    return result;
});
```

with a member `rclcpp::node_interfaces::OnSetParametersCallbackHandle::SharedPtr on_change_;` to keep it alive. Run, it said:

```text
[INFO] [stopper]: stopping closer than 0.40 m, slowing closer than 1.00 m
[INFO] [stopper]: now stopping closer than 0.60 m
Set parameter successful
Setting parameter failed: stop_distance must not be negative
Double value is: 0.6
```

for `ros2 param set /stopper stop_distance 0.6`, then `-1.0`, then `ros2 param get`. The refused value was never set. Checking a new value before taking it matters most for a safety node: a stop distance of −1 would never stop.
:::
:::

## Check yourself

::: check
Q: Why is the stopping rule in a class of its own rather than in the node's callback?
* So it can be tested in plain C++, quickly, without running ROS 2
- Because callbacks cannot contain if statements
- Because ROS 2 requires it
Why: The node only moves messages in and out. The decisions can be tested like any other code.

Q: What does `ament_target_dependencies(stopper rclcpp geometry_msgs sensor_msgs)` do?
* Adds those packages' headers and libraries to the `stopper` program
- Installs those packages
- Declares the dependencies for colcon
Why: `package.xml` declares the dependencies; CMakeLists.txt uses them.

Q: After `colcon build`, `ros2 run rover stopper` says the package is not found. What was forgotten?
* Sourcing `install/setup.bash`
- Running `cmake`
- Declaring a parameter
Why: Building puts the package in `install/`; sourcing tells the shell to look there.

Q: The stopper has had no scan yet when a speed command arrives. What does it send?
* Zero: it cannot see, so it must not let the robot move
- The speed asked for
- Nothing
Why: A safety layer that fails should fail safe.

Q: Why does the robot stop at a slightly different place each time the ROS 2 version runs?
* The nodes run on their own timers, so each acts on data up to a tick old, and the delays vary
- Because of noise in the simulated lidar
- Because colcon builds differently each time
Why: The simulated lidar has no noise. The difference is timing, which a real robot has too: allow for it in the stop distance.
:::

## Key terms

| Term | Meaning |
|---|---|
| Workspace | A folder with a `src` folder of packages, where colcon builds. |
| Package | The unit of ROS 2 code: a folder with a `package.xml`, built and installed together. |
| colcon | The tool that builds every package in a workspace, in order. |
| `package.xml` | A package's name, version, maintainer, licence and dependencies. |
| ament_cmake | ROS 2's CMake helpers for building packages. |
| `rclcpp` | The ROS 2 client library for C++. |
| Sourcing a workspace | Running its `install/setup.bash` so the shell can find its packages. |
| Callback | A function given to ROS 2 to call when a message arrives or a timer fires. |
| Timer | Calls a function at a fixed period. |
| Parameter | A named setting of a node, set when it starts or while it runs. |
| Spinning | Running a node: waiting for messages and timers and calling their callbacks. |
| Corridor | The strip ahead of the robot, as wide as it is, that a stopper watches. |
| Collision monitor | Nav2's node that slows or stops the robot when something is in its zones. |
