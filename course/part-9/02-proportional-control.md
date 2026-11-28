title: Proportional control
minutes: 60
robot: Lesson 9.1's robot reached its target only by charging past it. A better rule is the one a person uses without thinking: push hard when far away, ease off as you get close, and stop pushing when you arrive. Make the push proportional to the error, and that is proportional control, the P in PID. This lesson writes it, tunes its single number, finds the small error it always leaves behind, and uses the same idea to turn a robot to face a goal.
can:
  - write a proportional controller: command = gain times error
  - say what a larger or smaller gain does: speed, overshoot, and error left behind
  - limit the command to what the motors can do
  - explain the steady-state error a P controller leaves, and why
  - turn a robot to face a heading with proportional control
---

## Before you start

::: check
Q: In lesson 9.1, why did "full power until the target, then off" overshoot?
* It did not slow down as it got close, and its momentum carried it past
- The sensor was wrong
- The target moved
Why: A rule that eases off near the target fixes most of that.
:::

## Command proportional to error

```text
error   = setpoint - measurement
command = Kp * error
```

`Kp` is the **proportional gain**: how hard to push per metre of error. At 1 m short, with `Kp = 2`, the command is 2, which the motors cannot do, so it is **clamped** to the largest they can, 1 (lesson 1.9's limiter, lesson 5.2's `std::clamp`). At 10 cm short the command is 0.2: gentle. At the target it is zero. Past the target the error is negative, and so is the command: it pushes back.

::: scene pcontrol
kp: 2
load: 0
:::

```cpp run
#include <algorithm>
#include <cmath>
#include <iostream>

struct Robot {                          // lesson 9.1's robot
    double mass;
    double x = 0.0, v = 0.0;
    void step(double u, double dt) {
        double rolling = v > 1e-9 ? 0.02 * mass * 9.81 : (v < -1e-9 ? -0.02 * mass * 9.81 : 0.0);
        double force = 60.0 * u - 40.0 * v - rolling;
        if (std::fabs(v) < 1e-9 && std::fabs(60.0 * u) <= 0.02 * mass * 9.81) {
            force = 0.0;                // too weak a push to start it moving
        }
        v += force / mass * dt;
        x += v * dt;
    }
};

int main() {
    const double target = 1.0;
    for (double kp : {0.5, 2.0, 5.0}) {
        for (double load : {0.0, 20.0}) {
            Robot robot{12.0 + load};
            double furthest = 0.0;
            for (int i = 0; i < 1000; ++i) {                          // 10 s at 100 ticks a second
                double error = target - robot.x;
                double u = std::clamp(kp * error, -1.0, 1.0);
                robot.step(u, 0.01);
                furthest = std::max(furthest, robot.x);
            }
            std::cout << "Kp " << kp << ", load " << load << " kg: ends at " << robot.x
                      << " m, furthest " << furthest << " m\n";
        }
    }
}
```

```output
Kp 0.5, load 0 kg: ends at 0.921495 m, furthest 0.921495 m
Kp 0.5, load 20 kg: ends at 0.853526 m, furthest 0.853526 m
Kp 2, load 0 kg: ends at 1.0051 m, furthest 1.08487 m
Kp 2, load 20 kg: ends at 1 m, furthest 1.20415 m
Kp 5, load 0 kg: ends at 1 m, furthest 1.12806 m
Kp 5, load 20 kg: ends at 1.00553 m, furthest 1.21755 m
```

Three behaviours, from one number:

- **`Kp = 0.5`, too gentle.** It never reaches the target: it stops 8 cm short empty, 15 cm short loaded, and stays there.
- **`Kp = 2`.** It reaches the target, overshooting by 8 cm empty and 20 cm loaded on the way, and settles back.
- **`Kp = 5`.** Faster, but more overshoot: 13 and 22 cm.

The demo runs this controller: set the gain and the load, and watch the robot, and the graph of its distance against time, settle.

## Why it stops short

With `Kp = 0.5`, near the target the command is small: 8 cm short gives `0.5 × 0.08 = 0.04`. That push, 60 × 0.04 = 2.4 N, is no more than the tyres' rolling resistance, 2.35 N, so the robot stops, short of the target, and the controller is content: it is pushing, just not enough to move. The error that is left when everything has settled is called the **steady-state error**.

Every P controller leaves one whenever something needs a steady push to overcome: friction, a slope, gravity on an arm joint. The most the gap can be is the error at which `Kp × error` just equals that push: `2.35 / 60 / Kp` metres here, 8 cm at `Kp = 0.5`, 2 cm at `Kp = 2`. (A robot still coasting when the push fades can stop closer than that, or even a little past.) A bigger `Kp` makes the gap smaller, but brings more overshoot, and too large a `Kp` makes the system oscillate. There is no gain that is both fast, calm and exact. Lesson 9.3 adds the I term, which removes the steady-state error by itself.

## The gain trade-off

| Gain | Speed | Overshoot | Steady-state error |
|---|---|---|---|
| small | slow | little | large |
| medium | good | some | small |
| large | fast at first | large, and it may oscillate | smaller |

Notice also that the clamp changes things: with a large gain, the command is clamped at full power almost all the way to the target, and the controller behaves like lesson 9.1's full-power rule until the last moment. A controller whose command is pinned at its limit is said to be **saturated**; lesson 9.4 deals with it properly.

## Turning to face a goal

The same rule steers. To turn a robot to a heading, make its turning speed proportional to the heading error:

```cpp
double error = normalise(goal_heading - heading);    // lesson 3.2: between -180 and 180 degrees
double turn_rate = std::clamp(kp * error, -max_turn, max_turn);
```

The `normalise` matters: to turn from 170 to -170 degrees the error must be +20 (turn left a little), not -340 (spin almost all the way round). Combined with lesson 7.1's `atan2(cross, dot)` for the heading to a goal, this is the first half of a robot that drives to a point: turn towards it in proportion to how far off it points, and drive forward in proportion to how far away it is. Lesson 9.5 builds that into a path follower.

::: warn Common mistakes at this stage
- **No clamp.** A large error times a gain asks for more than the motors can give.
- **A gain too large.** Overshoot, then oscillation. Increase gains gradually and watch.
- **Expecting P alone to be exact.** Friction, slopes and gravity leave a steady-state error.
- **Heading error not normalised.** The robot spins the long way round.
- **Wrong sign.** A controller that pushes away from the target runs off. Check with a small error that the command points the right way.
:::

## Tasks

::: task 5 Find a gain
Try gains from 1 to 4 in steps of 0.5 with no load. Which gives the least overshoot while still ending within 1 cm of the target?

::: solution
Loop over the gains, and for each record the final position and the furthest. `Kp = 1` ends at 0.991 m, just inside the centimetre, with no overshoot at all; 1.5 overshoots by 5 cm, 2 by 8 cm, and 4 by 12.5 cm. So `Kp = 1` wins, but only just: it is slow, and with a little more friction it would stop outside the centimetre. Tuning P alone is always a compromise between overshoot and the error left behind; the I and D terms of lesson 9.3 are what get out of it.
:::
:::

::: task 5 The steady-state error by hand
With `Kp = 1` and no load, how far short of the target should the robot stop? Check with the program.

::: solution
The robot stops when `60 × Kp × error` is no more than the rolling resistance, 2.35 N: `error = 2.35 / 60 / 1 ≈ 0.039 m`. So it can be up to about 4 cm short. The program stops only 0.85 cm short: the robot is still moving when the push fades below the friction, and it coasts most of the remaining way in. The hand calculation gives the worst case, the gap if the robot crept up slowly; the real gap depends on how it arrives. Being able to bound a controller's steady-state error from its gain and the friction is a sign you understand what it is doing.
:::
:::

::: task 4 Face the goal
A robot at (0, 0) facing 0 degrees must turn to face (1, 1). Simulate `heading += kp * error * dt` with `kp = 3` per second and `dt = 0.01` for 2 seconds. How close does it get to 45 degrees?

::: solution
The error starts at 45 degrees and shrinks by the same fraction each tick, so the heading approaches 45 smoothly without overshoot: after 2 s it is within about 0.1 degrees. With nothing resisting (no friction in this pure kinematic turn) there is no steady-state error and no overshoot. Both appear only when the plant has inertia and friction, as the drive in this lesson does.
:::
:::

::: task 3 Which gain?
A camera's pan motor must point at a target smoothly for filming, never overshooting. A racing drone's attitude must respond as fast as possible. Large or small proportional gain for each?

::: solution
The camera: a smaller gain, for smooth movement and no overshoot, at the cost of speed (and lesson 9.3's I term to remove the steady error). The drone: a large gain, for speed, with lesson 9.3's D term to stop the overshoot and oscillation a large gain causes.
:::
:::

## Check yourself

::: check
Q: What does a proportional controller send?
* The gain times the error, clamped to what the motors can do
- Full power or nothing
- A fixed command
Why: More error, more push; at the target, none.

Q: The gain is raised. What usually happens?
- It gets slower
* It gets faster and overshoots more
- Nothing changes
Why: A bigger push for the same error means arriving faster, with more momentum.

Q: Why does a P controller stop short of a target when there is friction?
- The sensor stops working
* Near the target its push is too small to overcome the friction
- The gain is negative
Why: That leftover gap is the steady-state error.

Q: Why must a heading error be normalised before it is used?
- To make it positive
* So the robot turns the short way round
- Because the gain is in degrees
Why: 170 to -170 degrees is a turn of 20, not 340.
:::

## Key terms

| Term | Meaning |
|---|---|
| Proportional control | A command equal to a gain times the error. |
| Proportional gain, `Kp` | How strongly the command responds to the error. |
| Clamp | Limiting the command to what the actuator can do. |
| Steady-state error | The error left once everything has settled. |
| Saturation | A command stuck at its limit. |
| Oscillation | Swinging back and forth past the setpoint. |
| Tuning | Choosing a controller's gains. |
