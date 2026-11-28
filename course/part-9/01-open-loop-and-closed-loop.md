title: Open loop and closed loop
minutes: 55
robot: The robot must drive exactly 1 metre and stop. The simplest plan: set the motors to the speed that gives 0.5 m/s and wait 2 seconds. On the bench, with nothing on board, it gets close. Load it with a 20 kg box and it stops at 65 cm. Run its battery down, put it on a slope, give it a slippery floor, and the answer changes every time. A plan that never checks what actually happened is called open loop. This lesson shows why it fails, and takes the first step to control that checks: closed loop.
can:
  - say what open-loop and closed-loop control are
  - name the parts of a feedback loop: setpoint, measurement, error, controller, plant
  - show why open-loop control drifts when conditions change
  - write the simplest closed-loop controller, and see why it overshoots
  - say what a better controller must do, which is lesson 9.2
---

## Before you start

::: check
Q: In lesson 8.6, what happened to a heavier robot pushed by the same motor force?
* It sped up more slowly
- It reached a higher speed
- Nothing changed
Why: The same force gives less acceleration. Any plan that assumes how fast the robot responds is upset by a change in its mass.
:::

## Open loop

**Open-loop control** decides the command in advance and sends it, without looking at the result. "Motors at 37%, for 2 seconds" is open loop: the robot never checks how far it has actually gone.

It works when the world is exactly as expected. It fails as soon as anything is different from the day the numbers were worked out. Here is lesson 8.6's simulated robot, with its motors pushing in proportion to a command from -1 to 1, carrying different loads:

::: scene loop
method: 0
load: 10
:::

```cpp run
#include <cmath>
#include <iostream>

// lesson 8.6's robot: the motors push in proportion to a command u from -1 to 1
struct Robot {
    double mass;
    double x = 0.0, v = 0.0;
    void step(double u, double dt) {
        double rolling = v > 1e-9 ? 0.02 * mass * 9.81 : 0.0;
        double force = 60.0 * u - 40.0 * v - rolling;     // the motors also brake as they turn
        if (std::fabs(v) < 1e-9 && 60.0 * u <= 0.02 * mass * 9.81) {
            force = 0.0;                                  // not enough push to start moving
        }
        v += force / mass * dt;
        x += v * dt;
    }
};

int main() {
    for (double load : {0.0, 10.0, 20.0}) {
        Robot robot{12.0 + load};
        for (int i = 0; i < 200; ++i) {      // the plan: 37.25% for 2 seconds...
            robot.step(0.3725, 0.01);
        }
        for (int i = 0; i < 300; ++i) {      // ...then stop, and let it come to rest
            robot.step(0.0, 0.01);
        }
        std::cout << "with " << load << " kg on board: stopped at " << robot.x << " m\n";
    }
}
```

```output
with 0 kg on board: stopped at 0.960933 m
with 10 kg on board: stopped at 0.80673 m
with 20 kg on board: stopped at 0.652994 m
```

37.25% is the command that gives 0.5 m/s on an empty robot, so "2 seconds of it" was meant to be a metre. Empty, it nearly is (it loses a little while speeding up). With a 20 kg load, the same plan stops 35 cm short. The plan was not wrong; the world changed, and an open-loop plan cannot notice.

Open loop is still used where nothing varies, or where a result does not matter much: a fan, a toaster, the first rough move of a test. Robots that must be accurate do not rely on it.

## Closed loop

**Closed-loop control** measures what actually happened and uses it to decide the next command. Every tick:

1. **measure**: the encoders say the robot has gone 0.62 m;
2. **compare**: the target was 1 m, so the **error** is 1 - 0.62 = 0.38 m;
3. **decide**: a rule turns the error into a command;
4. **act**: send the command to the motors, and go round again.

The parts have names that every control book uses:

| Part | Here |
|---|---|
| **Setpoint** | the target: 1 m |
| **Measurement** | where the robot is, from its encoders |
| **Error** | setpoint minus measurement |
| **Controller** | the rule that turns the error into a command |
| **Plant** | the thing being controlled: the robot, with its motors, mass and friction |

The loop is "closed" because the measurement feeds back into the next decision. That is also why it is called **feedback**.

## The simplest rule

The most obvious closed-loop rule: full power while short of the target, power off once it is reached.

```cpp
double u = robot.x < target ? 1.0 : 0.0;      // full power until we get there, then off
```

Added to the same program, with the measurement standing for what the encoders report:

```cpp run
#include <cmath>
#include <iostream>

struct Robot {
    double mass;
    double x = 0.0, v = 0.0;
    void step(double u, double dt) {
        double rolling = v > 1e-9 ? 0.02 * mass * 9.81 : 0.0;
        double force = 60.0 * u - 40.0 * v - rolling;
        if (std::fabs(v) < 1e-9 && 60.0 * u <= 0.02 * mass * 9.81) {
            force = 0.0;
        }
        v += force / mass * dt;
        x += v * dt;
    }
};

int main() {
    const double target = 1.0;
    for (double load : {0.0, 10.0, 20.0}) {
        Robot robot{12.0 + load};
        for (int i = 0; i < 1000; ++i) {
            double measured = robot.x;                    // what the encoders report
            double u = measured < target ? 1.0 : 0.0;     // full power until there, then off
            robot.step(u, 0.01);
        }
        std::cout << "with " << load << " kg on board: stopped at " << robot.x << " m\n";
    }
}
```

```output
with 0 kg on board: stopped at 1.35699 m
with 10 kg on board: stopped at 1.52267 m
with 20 kg on board: stopped at 1.6197 m
```

Now the robot always *gets* to the metre, whatever its load: the measurement makes sure of that. But it does not stop there. At full speed it reaches the target, the power cuts, and its momentum carries it on, 36 cm empty and 62 cm loaded. The rule knows *where* the robot is but not *how fast* it is going, and it treats 1 cm short exactly like 1 m short.

The demo shows both. Choose open loop or full-power-then-off, and the load in the robot's crate: open loop stops short by an amount that depends on the load; the closed-loop rule always passes the line, and overshoots by an amount that depends on the load.

## What a good controller needs

A rule that did better would slow down as it got close: push hard when the error is large, gently when it is small, and stop pushing as the error reaches zero. That is **proportional control**, the subject of lesson 9.2, and the first step to the PID controller that runs inside nearly every motor, drone and robot joint in the world.

There is a warning in this lesson too. A full-power-or-nothing rule that also reversed when past the target would never settle: it would overshoot, reverse, overshoot the other way, and chatter back and forth. This is called **bang-bang control**, and it is how a simple thermostat works (heating fully on, or off), which is fine for a slow room and terrible for a fast robot.

::: warn Common mistakes at this stage
- **Trusting open loop for accuracy.** Any change in load, battery, slope or floor shows up as error that open loop never notices.
- **Ignoring momentum.** Cutting power at the target is too late; a moving robot keeps moving.
- **All-or-nothing commands.** Full power for any error, however small, overshoots or chatters.
- **No measurement, no closed loop.** The loop is only as good as its sensor; lesson 10 is about sensors' errors.
- **Confusing the setpoint with the command.** The setpoint is where the robot should be; the command is what the motors are told. The controller turns one into the other.
:::

## Tasks

::: task 5 A longer plan
Change the open-loop plan to 4 seconds at the same command, meant to be 2 m. How far does the empty robot go, and the one with 20 kg?

::: solution
Loop 400 times instead of 200. The empty robot goes about 1.96 m and the loaded one about 1.45 m. The shortfall grows with distance: open-loop error is not a fixed amount but adds up over time, like odometry's (lesson 8.1).
:::
:::

::: task 5 Stop earlier
Change the closed-loop rule to cut power 0.35 m before the target: `u = measured < target - 0.35 ? 1.0 : 0.0`. Where does the empty robot stop now? And the loaded one?

::: solution
The empty robot stops close to 1 m, about 0.98 m, because 0.35 m is roughly its coasting distance. The 20 kg robot, which coasts further, stops around 1.19 m. Tuning the rule for one load breaks it for another: a fixed early cut-off is just open-loop thinking hidden inside a closed loop. The fix is a rule that slows down continuously, by how far there is to go: lesson 9.2.
:::
:::

::: task 4 Chatter
Change the rule to `u = measured < target ? 1.0 : -1.0` (reverse when past) and print `robot.x` every 50 ticks for 10 seconds. What happens?

::: solution
It overshoots, reverses hard, undershoots, reverses again, and keeps swinging round the metre mark, never settling: bang-bang control. On a real robot that means a jerky, noisy, wearing motion, and wheel slip that makes it worse. This is the behaviour that proportional control, with its gentle slowing near the target, gets rid of.
:::
:::

::: task 3 Name the parts
A drone holds its height at 2 m using a downward-looking range sensor and its propeller speed. Name the setpoint, the measurement, the error, the controller and the plant.

::: solution
The setpoint is 2 m. The measurement is the range sensor's reading of the height. The error is 2 m minus that reading. The controller is the rule in the drone's software that turns the error into a propeller speed. The plant is the drone itself: its propellers, motors, mass and the air.
:::
:::

## Check yourself

::: check
Q: What makes control "closed loop"?
* The measured result feeds back into the next command
- The robot drives in a loop
- The command is decided in advance
Why: Without feedback, it is open loop.

Q: Why did the open-loop plan stop short with a heavy load?
- The motors were broken
* The plan assumed the empty robot's response and could not notice the difference
- Open loop always stops short
Why: The same command moved a heavier robot less, and nothing checked.

Q: Why did "full power until the target, then off" overshoot?
- The measurement was wrong
* The robot's momentum carried it past after the power cut
- The target was too close
Why: The rule knew where the robot was but not how fast it was going.

Q: What is the error in a feedback loop?
- The difference between two sensors
* The setpoint minus the measurement
- A mistake in the code
Why: The controller's job is to drive it to zero.
:::

## Key terms

| Term | Meaning |
|---|---|
| Open-loop control | Sending commands decided in advance, without checking the result. |
| Closed-loop control | Using a measurement of the result to decide each command. |
| Feedback | The measurement fed back into the controller. |
| Setpoint | What the controlled quantity should be. |
| Error | Setpoint minus measurement. |
| Controller | The rule that turns the error into a command. |
| Plant | The thing being controlled, with all its physics. |
| Overshoot | Going past the setpoint before settling. |
| Bang-bang control | Commands that are only fully on or fully off (or reversed). |
