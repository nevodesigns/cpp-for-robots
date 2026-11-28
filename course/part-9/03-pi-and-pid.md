title: PI and PID
minutes: 70
robot: Lesson 9.2's controller had two faults it could not fix by itself. Turned up, it overshot; turned down, it stopped short. And anything that needs a steady push, such as a slope, left it sagging below the target for ever. Two more terms fix them. One looks at how fast the error is changing, and brakes before the robot gets there. The other adds up the error over time, and keeps pushing harder until it is gone. With P, these make the PID controller, which runs inside nearly every motor, drone and robot joint there is. This lesson builds one as a small C++ struct and shows what each term is for.
can:
  - say what the P, I and D terms each respond to, and what each one fixes
  - write a PID controller as a struct that keeps its own state
  - use D to stop overshoot, and relate it to a damper
  - use I to remove steady-state error, such as sagging on a slope
  - name the costs: D amplifies noise, and I winds up during large moves
---

## Before you start

::: check
Q: In lesson 9.2, why did a P controller stop short when there was friction?
* Near the target its push was too small to overcome the friction
- Its gain was negative
- The sensor stopped working
Why: The P term only pushes in proportion to the error that is there now. Something has to notice that a small error has been there for a long time.
:::

## Three ways to look at the error

A PID controller looks at the error three ways, and adds up what it sees:

```text
command = Kp * error                       P: how big the error is now
        + Ki * (error added up over time)  I: how long it has been there
        + Kd * (how fast the error changes) D: where it is heading
```

- **P, proportional.** Lesson 9.2: more error, more push.
- **D, derivative.** The **rate of change** of the error, in metres per second. Driving towards the target, the error is shrinking fast, so this term is negative: it pulls the command down *before* the robot arrives. It brakes in proportion to speed.
- **I, integral.** Each tick, add `error × dt` to a running total. While any error remains, the total keeps growing, and so does its push, until the error is gone. When it is gone, the total stops changing, and it holds whatever steady push was needed.

Each tick works out the D term as `(error - previous error) / dt`, and the I term as a sum. Both need memory of earlier ticks, so the controller is a natural struct with state (lesson 3.1), updated once a tick:

```cpp
struct Pid {
    double kp, ki, kd;
    double integral = 0.0, previous = 0.0;
    bool first = true;
    double update(double error, double dt) {
        integral += error * dt;                                        // I: the error, added up over time
        double rate = first ? 0.0 : (error - previous) / dt;           // D: how fast the error is changing
        first = false;
        previous = error;
        return kp * error + ki * integral + kd * rate;
    }
};
```

The `first` flag matters. On the first tick there is no previous error. If `previous` started at 0, the first rate would be the whole error divided by 0.01 s, a huge spike called **derivative kick**.

## Trying it

Here is lesson 9.2's robot again, now with a slope as well. A 10% slope means gravity pulls the robot back with 10% of its weight, `mass × 9.81 × 0.1`. The program runs two jobs: driving 1 m on the flat, and *holding* still at 1 m on the slope.

::: scene pid
kp: 3
ki: 0
kd: 0.5
job: 0
:::

```cpp run
#include <algorithm>
#include <cmath>
#include <iostream>

struct Robot {                          // lesson 9.2's robot, now on a slope
    double mass, slope;                 // slope: 0.1 is a 10% climb
    double x = 0.0, v = 0.0;
    void step(double u, double dt) {
        double rolling = 0.02 * mass * 9.81, gravity = mass * 9.81 * slope;
        double push = 60.0 * u - gravity;   // what the motors do, less what the slope takes back
        double force = push - 40.0 * v - (v > 1e-9 ? rolling : (v < -1e-9 ? -rolling : 0.0));
        if (std::fabs(v) < 1e-9 && std::fabs(push) <= rolling) {
            force = 0.0;                // the tyres hold it still
        }
        v += force / mass * dt;
        x += v * dt;
    }
};

struct Pid {
    double kp, ki, kd;
    double integral = 0.0, previous = 0.0;
    bool first = true;
    double update(double error, double dt) {
        integral += error * dt;                                        // I: the error, added up over time
        double rate = first ? 0.0 : (error - previous) / dt;           // D: how fast the error is changing
        first = false;
        previous = error;
        return kp * error + ki * integral + kd * rate;
    }
};

void run(const char* name, Pid pid, double slope, double start) {
    Robot robot{12.0, slope, start};
    double furthest = start;
    for (int i = 0; i < 1000; ++i) {                                   // 10 s at 100 ticks a second
        double u = std::clamp(pid.update(1.0 - robot.x, 0.01), -1.0, 1.0);
        robot.step(u, 0.01);
        furthest = std::max(furthest, robot.x);
    }
    std::cout << name << ": ends at " << robot.x << " m, overshoot "
              << std::round(std::max(0.0, furthest - 1.0) * 1000) / 10 << " cm\n";
}

int main() {
    std::cout << "drive 1 m on the flat\n";
    run("  P   (3, 0, 0)  ", {3, 0, 0}, 0.0, 0.0);
    run("  PD  (3, 0, 0.5)", {3, 0, 0.5}, 0.0, 0.0);
    std::cout << "hold 1 m on a 10% slope\n";
    run("  P   (3, 0, 0)  ", {3, 0, 0}, 0.1, 1.0);
    run("  PD  (3, 0, 0.5)", {3, 0, 0.5}, 0.1, 1.0);
    run("  PID (3, 2, 0.5)", {3, 2, 0.5}, 0.1, 1.0);
}
```

```output
drive 1 m on the flat
  P   (3, 0, 0)  : ends at 0.99709 m, overshoot 11.5 cm
  PD  (3, 0, 0.5): ends at 1.00127 m, overshoot 0.4 cm
hold 1 m on a 10% slope
  P   (3, 0, 0)  : ends at 0.934593 m, overshoot 0 cm
  PD  (3, 0, 0.5): ends at 0.93783 m, overshoot 0 cm
  PID (3, 2, 0.5): ends at 0.999982 m, overshoot 0 cm
```

Each result shows one term doing its job:

- **D stops the overshoot.** With the same `Kp = 3`, adding `Kd = 0.5` cuts the overshoot from 11.5 cm to under half a centimetre, and the robot still arrives quickly.
- **P and D cannot hold a slope.** Both sag about 6.5 cm down the hill and stay there. They push only when there is an error, so some error must remain to make the push. D adds nothing once the robot is still.
- **I removes the sag.** With `Ki = 2` the robot slides back a little, then the integral builds and pushes it back up to the metre: 0.99998 m. The integral finishes holding a steady command of about 0.235, which is just enough to beat gravity and the tyres. Nobody had to work that number out. The I term found it.

The demo runs the same robot. Choose the job, and set all three gains. Watch the command along the bottom of the graph: with I, it creeps up while the robot sags, and settles at the push the slope needs.

## D is a damper

Lesson 8.6 ended with a damped spring: a force `-c v` against the velocity made the swing die away. A controller does the same thing.

Near the target, the P term acts like a **spring** pulling the robot to the setpoint. It is `60 × Kp` newtons per metre of error, 180 N/m at `Kp = 3`. On the flat, the error changes at minus the robot's speed, so the D term pushes back with `60 × Kd` newtons per metre a second: a **damper**. The motors already brake with 40 N per m/s, so D adds to that.

How much damping a spring and mass need is a standard result. For a stiffness `k` and a mass `m`, damping of exactly `2 √(k m)` returns the mass to the middle as fast as possible without overshoot. This is called **critical damping**. Here that is `2 √(180 × 12) ≈ 93` N per m/s, and the motor supplies 40 of it. So the robot alone, with P only, is **underdamped** and overshoots. `Kd ≈ (93 - 40) / 60 ≈ 0.9` would make it critically damped. `Kd = 0.5` stays a little underdamped: a hint of overshoot, in exchange for speed. More than about 0.9 is **overdamped**: no overshoot, but slow.

This is only a guide. The clamp and the friction change the real behaviour (task 2 shows how). But it explains what D is: an adjustable damper, written in software.

## What each term costs

No term is free:

- **D amplifies noise.** It divides a difference by `dt`, a small number. Real encoders jitter. A 1 mm wobble in the measurement, divided by 0.01 s, looks like 0.1 m/s of speed. Real controllers smooth the D term with a low-pass filter (lesson 5.1's moving average is one), or work it out from a speed sensor instead.
- **I is slow, and it remembers.** It needs time to build up, and it does not forget quickly. During a big move, while the command is clamped at full power, it keeps adding up a large error that the motors cannot act on any faster. Then it pushes the robot past the target. Task 3 shows this, and lesson 9.4 deals with it. This is called **integral windup**.
- **Every gain adds a way to go wrong.** Too much I makes a slow swing. Too much D makes a jittery, buzzing motor.

Many controllers do not use all three terms. **PD** suits positioning where nothing pushes steadily. **PI** suits speed control, where noise makes D unwelcome and a steady error is not acceptable. **PID** is for when both kinds of fault matter.

| Term | Responds to | Fixes | Costs |
|---|---|---|---|
| P | the error now | being far from the target | overshoot when large, a gap when small |
| I | the error added up over time | steady-state error | slow, overshoots, winds up |
| D | how fast the error changes | overshoot and oscillation | amplifies noise |

::: warn Common mistakes at this stage
- **The first derivative from a `previous` of zero.** The first tick sees a huge rate: derivative kick. Skip the D term on the first tick.
- **Resetting nothing.** A `Pid` that has been running keeps its integral. When the target changes completely, or the robot is stopped by hand, reset it.
- **Forgetting `dt`.** The I and D terms depend on it. A different tick rate silently changes their strength.
- **D on noisy measurements, unfiltered.** The motor buzzes. Filter it, or turn `Kd` down.
- **Using I for a large move without a limit.** The integral winds up while the motor is clamped. That is lesson 9.4.
:::

## Tasks

::: task 5 How much I?
Hold the robot on the 10% slope with `Kp = 3`, `Kd = 0.5`, and `Ki` set to 0, 1, 2 and 3. Where does it end, and does it overshoot?

::: solution
Add the four runs to `main`. `Ki = 0` sags to 0.938 m. `Ki = 1` gets most of the way back, to 0.997 m, in 10 s. `Ki = 2` reaches 1.000 m. `Ki = 3` reaches it faster, but goes past by 0.4 cm and ends at 1.003 m. A small I is slow; a large one swings. Between them is a value that is quick and calm, and finding it is tuning.
:::
:::

::: task 5 Critical damping in practice
On the flat 1 m drive with `Kp = 3`, try `Kd` of 0, 0.3, 0.5, 0.9 and 1.5. Record the overshoot and when the robot first gets within 1 cm.

::: solution
`Kd = 0`: 11.5 cm of overshoot, within 1 cm at 1.0 s. `Kd = 0.3`: 3.9 cm, at 1.1 s. `Kd = 0.5`: 0.45 cm, at 1.3 s. At `Kd = 0.9`, the critical value from the spring-and-damper rule, there is no overshoot. But the robot creeps in so slowly that friction almost stops it: it reaches 0.99 m only after 9.8 s. At 1.5 it stops 1.3 cm short. The damper rule ignored friction, and with a slow, cautious approach friction wins. That is why tuning ends with a test, not a formula.
:::
:::

::: task 4 Windup, a preview
Run the flat 1 m drive with the full PID, `(3, 1, 0.5)`. How does its overshoot compare with PD's?

::: solution
It overshoots by 19.2 cm, against PD's 0.45 cm, worse even than P alone. For the whole first second the robot is far from the target, and the integral adds up all that error while the command is already clamped at full power. When the robot arrives, the integral is still large and pushes it on. This is integral windup, and lesson 9.4 fixes it so that I can be used for big moves as well.
:::
:::

::: task 4 Noise and D
Add a random wobble of up to ±1 mm to the measurement (with `std::mt19937` and `std::uniform_real_distribution<double>(-0.001, 0.001)` from `<random>`) on the flat drive with PD `(3, 0, 0.5)`. Watch the command once the robot has settled, and compare it with P alone.

::: solution
With PD, the settled command jumps around between about -0.1 and +0.1: the motor buzzes. With P alone it stays between 0.006 and 0.028. Two readings 1 mm apart, 0.01 s apart, look like 0.1 m/s, and `Kd = 0.5` turns that into a command change of 0.05 every tick. Filtering the measurement before the D term, or turning `Kd` down, calms it.
:::
:::

::: task 3 Which terms?
Choose P, PI, PD or PID for each: a wheel's speed controller, read from a noisy encoder; a drone holding its height against gravity; a pan-tilt camera that must point quickly with no overshoot, with nothing pushing it off.

::: solution
The wheel speed: PI. A steady error is not acceptable, and D would amplify the encoder's noise. The drone's height: PID. Gravity needs I (it is a slope that never ends), and a drone swings without D. The camera: PD. Nothing pushes it steadily, so it needs no I, and D gives a quick stop without overshoot.
:::
:::

## Check yourself

::: check
Q: What does the D term respond to?
- The error added up over time
* How fast the error is changing
- The size of the error now
Why: Approaching the target, the error shrinks fast, and D brakes in advance.

Q: A P or PD controller sags below its target on a slope. Which term fixes it?
- More D
* I, the integral
- A smaller P
Why: The integral keeps growing while any error remains, until its push matches the slope.

Q: Why is the D term skipped on the first tick?
* There is no previous error yet, and starting from zero gives a huge spike
- To save time
- Because D is always zero at the start
Why: That spike is called derivative kick.

Q: Which term amplifies measurement noise the most?
- P
- I
* D
Why: It divides a small difference by a small `dt`.
:::

## Key terms

| Term | Meaning |
|---|---|
| PID controller | A command from the error now (P), its sum over time (I) and its rate of change (D). |
| Integral term | The error added up over time, times `Ki`: removes steady-state error. |
| Derivative term | The rate of change of the error, times `Kd`: brakes before the target. |
| Derivative kick | A spike in the D term when the error jumps, as on the first tick. |
| Underdamped | Overshoots and swings before settling. |
| Critically damped | Returns as fast as possible without overshoot. |
| Overdamped | Returns without overshoot, but slowly. |
| Integral windup | The integral growing large while the command is at its limit. |
