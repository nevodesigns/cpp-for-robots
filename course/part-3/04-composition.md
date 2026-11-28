title: Composition
minutes: 60
robot: A robot is built from parts: two drive motors, a distance sensor, a battery. Each part already has its own class with its own rules. The robot is not a new kind of motor; it *has* motors. This lesson builds a Robot class out of its parts, and teaches it the one piece of maths every wheeled robot needs: turning "drive at this speed and turn at this rate" into a speed for each wheel.
can:
  - build a class whose members are objects of other classes
  - start member objects in the constructor's initialiser list
  - let the outer class give orders to its parts, and keep their details hidden
  - work out the wheel speeds for a speed and a turn rate, and the motion they give
  - return a member by `const &` so it can be read without copying
---

## Before you start

::: check
Q: In lesson 3.2, a `Motor` with the constructor `Motor(double max_mps, double max_accel)` had no default constructor. What does that mean for a class that has a `Motor` member?
* It must give the motor its two values when the outer object is made
- It cannot have a `Motor` member
- The motor gets a limit of 0
Why: Every object must be made with what its constructor needs, including objects inside other objects.
:::

## A robot made of parts

A member of a class can be an object of another class. When the outer object is made, its members are made first, so any that need values are given them in the outer constructor's initialiser list:

::: scene diffdrive
left: 0.3
right: 0.6
:::

```cpp run
#include <cmath>
#include <iostream>

class Motor {
public:
    Motor(double max_mps, double max_accel) : max_mps_(max_mps), max_accel_(max_accel) {}

    void set_target(double mps) {
        if (mps > max_mps_) {
            mps = max_mps_;
        }
        if (mps < -max_mps_) {
            mps = -max_mps_;
        }
        target_mps_ = mps;
    }

    void update(double dt_s) {
        double step = target_mps_ - speed_mps_;
        double max_step = max_accel_ * dt_s;
        if (step > max_step) {
            step = max_step;
        }
        if (step < -max_step) {
            step = -max_step;
        }
        speed_mps_ += step;
    }

    double speed() const { return speed_mps_; }

private:
    double speed_mps_ = 0.0;
    double target_mps_ = 0.0;
    double max_mps_;
    double max_accel_;
};

struct Pose {
    double x = 0.0;
    double y = 0.0;
    double heading_rad = 0.0;
};

class Robot {
public:
    explicit Robot(double track_m) : left_(1.0, 2.0), right_(1.0, 2.0), track_m_(track_m) {}

    void drive(double speed_mps, double turn_rad_s) {
        left_.set_target(speed_mps - turn_rad_s * track_m_ / 2.0);
        right_.set_target(speed_mps + turn_rad_s * track_m_ / 2.0);
    }

    void update(double dt_s) {
        left_.update(dt_s);
        right_.update(dt_s);
        double v = (left_.speed() + right_.speed()) / 2.0;
        double w = (right_.speed() - left_.speed()) / track_m_;
        pose_.x += v * std::cos(pose_.heading_rad) * dt_s;
        pose_.y += v * std::sin(pose_.heading_rad) * dt_s;
        pose_.heading_rad += w * dt_s;
    }

    const Pose& pose() const { return pose_; }
    double left_speed() const { return left_.speed(); }
    double right_speed() const { return right_.speed(); }

private:
    Motor left_;
    Motor right_;
    double track_m_;
    Pose pose_;
};

void report(const Robot& r) {
    const Pose& p = r.pose();
    std::cout << "wheels " << r.left_speed() << " and " << r.right_speed() << " m/s, at ("
              << p.x << ", " << p.y << ") facing " << p.heading_rad * 180.0 / 3.14159265358979 << " degrees\n";
}

int main() {
    Robot robot(0.43);
    robot.drive(0.5, 0.0);           // straight on at 0.5 m/s
    for (int tick = 0; tick < 20; ++tick) {
        robot.update(0.1);
    }
    report(robot);
    robot.drive(0.5, 1.0);           // keep going, and turn left at 1 radian a second
    for (int tick = 0; tick < 20; ++tick) {
        robot.update(0.1);
    }
    report(robot);
}
```

```output
wheels 0.5 and 0.5 m/s, at (0.96, 0) facing 0 degrees
wheels 0.285 and 0.715 m/s, at (1.45444, 0.681667) facing 114.192 degrees
```

There is a lot here; take it in pieces.

- `Robot` *has* a `left_` and a `right_` motor, and a `pose_`. This is **composition**: building a bigger thing out of smaller ones. It is the most common relationship between classes.
- `: left_(1.0, 2.0), right_(1.0, 2.0), track_m_(track_m)` makes the two motors with their limits, exactly as `Motor m(1.0, 2.0);` would. `pose_` is not in the list, so it starts with its default values from the `Pose` struct.
- The code using the robot only says `drive(0.5, 1.0)` and `update(0.1)`. It never touches a motor. The robot gives the orders to its parts, and each part keeps its own rules: the motors still ramp and still clamp, so the robot can never make a wheel jump, however it is driven.

The first `report` shows the robot after 2 s straight on. It is at 0.96 m, not 1 m, because the motors took 0.25 s to ramp up to 0.5 m/s (lesson 3.1).

## Two wheels, one turn

The robot drives like a wheelchair: two wheels, one each side, and turning comes from driving them at different speeds. This is called **differential drive**, and it is how most small robots, robot vacuum cleaners and warehouse robots move.

`drive(speed, turn)` turns the robot's wish into two wheel speeds. To turn at `w` radians a second, the wheel on the outside of the turn must go faster than the inside one. With the wheels `track` metres apart:

```text
left  = speed - w * track / 2
right = speed + w * track / 2
```

`update` does the opposite. From the wheels' actual speeds it works out how the robot moves:

```text
speed of the robot  v = (left + right) / 2
turn rate           w = (right - left) / track
```

then moves the pose on by one tick exactly as `move_forward` did in lesson 2.3, and turns it by `w * dt`. In the second half of the example, the left wheel drives at 0.285 m/s and the right at 0.715 m/s, so the robot curves to the left.

The demo shows it from the wheels' side: set each wheel's speed and see the path the robot drives. Equal speeds drive straight; opposite speeds spin it on the spot; one wheel stopped makes it pivot round that wheel. These two pairs of formulas are the **kinematics** of differential drive, and the robotics parts of this course build on them.

## Parts need their values

Leave a motor out of the initialiser list, and the compiler tries to make it with no values, which `Motor` does not allow:

```cpp run fails
class Motor {
public:
    Motor(double max_mps, double max_accel) : max_mps_(max_mps), max_accel_(max_accel) {}
private:
    double max_mps_;
    double max_accel_;
};

class Robot {
public:
    Robot() : left_(1.0, 2.0) {}
private:
    Motor left_;
    Motor right_;
};

int main() {
    Robot r;
}
```

```text
error: no matching function for call to 'Motor::Motor()'
```

The message names `Motor::Motor()`, not `Robot`, because it is the missing motor that cannot be made. Read it as: "while making a `Robot`, I needed to make a `Motor` with no values, and there is no such constructor." The fix is `right_(1.0, 2.0)` in the list. The invariants of each part are protected even when it is buried inside another class.

Members are made in the order they are declared in the class, before the constructor's body runs (lesson 3.2), and they are destroyed in the reverse order when the robot is. Part 4 makes use of that.

## Reading the parts

`const Pose& pose() const` gives the code outside a way to read the robot's pose, but not to change it:

- The `&` returns a reference to the robot's own `pose_`, so nothing is copied (lesson 2.5).
- The first `const` means the caller cannot change the pose through it. Only `update` moves the robot.
- The `const` at the end means calling `pose()` does not change the robot, so it works on a `const Robot&`, as in `report`.

`left_speed()` and `right_speed()` hand out just the numbers the outside needs. The motors themselves stay private: nobody outside can call `left_.set_target(...)` and drive one wheel behind the robot's back. Decide, for each part, what the outside should be allowed to see, and offer only that.

## One class, one job

`Motor` knows about ramping and limits. `Pose` knows nothing at all; it is data. `Robot` knows how wheels add up to motion. None of them knows the others' details. When the motors are replaced by ones with a different acceleration, only the numbers given to `Motor` change. When the robot gets a third wheel, only `Robot` changes.

A class that does one job is easier to understand, to test on its own (lesson 6.2) and to reuse. When a class starts doing two unrelated things, it is usually two classes, one inside the other.

::: warn Common mistakes at this stage
- **A member left out of the initialiser list** when it has no default constructor.
- **Making parts public "to save time".** Then any code can drive one wheel directly, and the robot's own rules are bypassed.
- **Returning a member by `&` without `const`.** That hands out a way to change it. Return `const &`, or a copy.
- **Copying big members in getters.** Return them by `const &`.
- **One huge class.** If a class has many unrelated members and functions, split it into parts.
:::

## Tasks

::: task 5 A distance sensor
Write a class `DistanceSensor` with `void set_reading(double m)` (called when a new reading arrives) and `double distance() const`, starting at 10 m. Give `Robot` a `DistanceSensor front_` member and a `void sense(double m)` that passes a reading on. In `update`, if the front distance is below 0.5 m and the robot is moving forward, set both motors' targets to 0 before updating them.

::: solution
```cpp
class DistanceSensor {
public:
    void set_reading(double m) { distance_m_ = m; }
    double distance() const { return distance_m_; }
private:
    double distance_m_ = 10.0;
};
```

In `Robot`, add `DistanceSensor front_;` after the motors, and:

```cpp
void sense(double m) { front_.set_reading(m); }

void update(double dt_s) {
    double v_now = (left_.speed() + right_.speed()) / 2.0;
    if (front_.distance() < 0.5 && v_now > 0.0) {
        left_.set_target(0.0);
        right_.set_target(0.0);
    }
    // ... the rest as before
}
```

The safety rule lives in `Robot`, the one place that knows about both the sensor and the motors. The motors still ramp down: braking is limited by the same acceleration, so the robot needs a little distance to stop, which is why 0.5 m is not cut finer.
:::
:::

::: task 5 Spin on the spot
Call `drive(0.0, 1.0)` and update for 2 s. What are the wheel speeds, and how far does the robot move?

::: solution
The left wheel's target is -0.215 m/s and the right's +0.215 m/s. The robot's speed `v` is their average, 0, so x and y do not change at all, and it only turns: `report` gives `at (0, 0) facing 114.192 degrees`, a little under the 2 radians (114.6 degrees) of 2 s at 1 radian a second, because the wheels spent a moment ramping up. This is why differential-drive robots can turn in a corridor no wider than themselves.
:::
:::

::: task 4 A battery
Give `Robot` the `Battery` from lesson 3.2's task (made with a capacity of 2.0 Ah in the robot's initialiser list), and in `update`, use `0.001 * (|left| + |right|) * dt` amp-hours. Add `double battery_percent() const`.

::: solution
Add `Battery battery_;` as a member and `battery_(2.0)` to the initialiser list, in the same position as its declaration. In `update`:

```cpp
battery_.use(0.001 * (std::abs(left_.speed()) + std::abs(right_.speed())) * dt_s);
```

and

```cpp
double battery_percent() const { return battery_.percent(); }
```

The `Battery` class keeps its own invariant, between 0 and full, whatever the robot does.
:::
:::

::: task 3 Which relationship?
Which of these are "has a" relationships, which suit composition? (a) a robot and its lidar, (b) a wheel encoder and a sensor in general, (c) a map and its grid of squares, (d) a lidar and a sensor in general.

::: solution
(a) and (c) are "has a": a robot has a lidar, a map has a grid. (b) and (d) are "is a": an encoder *is* a kind of sensor, and so is a lidar. "Is a" relationships are lesson 3.5.
:::
:::

## Check yourself

::: check
Q: When a `Robot` with two `Motor` members is made, what is made first?
* The motors, in the order they are declared, then the robot's constructor body runs
- The robot, then the motors
- Whichever comes first in the initialiser list
Why: Members are made in declaration order, before the body.

Q: Both wheels drive at 0.4 m/s. How does the robot move?
- It spins on the spot
* Straight on, at 0.4 m/s
- It curves left
Why: `v = (0.4 + 0.4) / 2 = 0.4` and `w = (0.4 - 0.4) / track = 0`.

Q: The left wheel is at -0.2 m/s and the right at +0.2 m/s. How does the robot move?
- Straight on
- Backwards
* It turns on the spot, anticlockwise
Why: `v` is 0 and `w` is positive: no movement, only turning left.

Q: Why does `Robot` keep its motors private?
- Motors cannot be public
* So nothing outside can drive one wheel directly and bypass the robot's rules
- So the motors run faster
Why: The robot is the only one that should give the motors orders.
:::

## Key terms

| Term | Meaning |
|---|---|
| Composition | Building a class from member objects of other classes: "has a". |
| Member object | An object that is a member of another class. |
| Differential drive | Steering by driving two wheels at different speeds. |
| Track | The distance between the left and right wheels. |
| Turn rate | How fast the robot's heading changes, in radians a second. |
| Kinematics | The maths of how a robot moves, without the forces involved. |
| Getter | A member function that lets the outside read part of an object. |
