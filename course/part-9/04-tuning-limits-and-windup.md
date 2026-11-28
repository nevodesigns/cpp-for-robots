title: Tuning, limits and windup
minutes: 65
robot: Lesson 9.3's PID held the robot still on a slope perfectly. Ask the same controller to drive 1 m up that slope, and it charges 35 cm past the target, and 67 cm with a load on board. Nothing is wrong with its gains. The trouble is that motors have limits, and a controller that does not know about them keeps asking for more than it can get, and remembers asking. This lesson fixes that, limits how fast a command may change, and gives a method for choosing the three gains that works on real robots.
can:
  - explain integral windup, and why it only happens when the command is at its limit
  - stop windup by pausing the integral while the motors are saturated
  - say why a fixed limit on the integral can fail, and how to size one
  - limit how fast a command changes, and say why robots do
  - tune a PID controller step by step, and test it on the worst case
---

## Before you start

::: check
Q: In lesson 9.3's task, why did PID overshoot more than PD on a 1 m drive?
* The integral added up a large error while the command was already at full power
- The D term was too large
- The robot was too light
Why: That stored-up integral then pushed the robot past the target. This lesson stops it.
:::

## What winds up

For the first second of a 1 m drive, the error is large and the command is clamped at 1, full power. The motors cannot go any faster, whatever the controller asks. But the integral does not know that. Each tick it adds the large error, and its total grows and grows.

When the robot reaches the target, the error is zero, but the integral is not. It is holding all the error of the drive, and it keeps the command high, so the robot goes on past. Only after a long time of negative error, overshooting, does the integral unwind. This is **integral windup**, and it is one of the most common faults in real control systems.

It happens only when the command is **saturated**: pinned at its limit. Holding still on the slope in lesson 9.3, the command never reached its limit, so nothing wound up.

## Pausing the integral

The simplest fix that works well: **do not add to the integral while the motors are already at their limit and the error would push them further**. This is called **conditional integration** or **clamping anti-windup**. The integral only adds up error the motors can still do something about.

Each tick, the controller works out what the command would be with this tick's error added. If that is at or past the top limit and the error is positive (asking for more), it leaves the integral alone. The same goes for the bottom limit and a negative error. Otherwise it adds the error as usual. When the error changes sign, integration starts again at once, so the integral can unwind.

The limits now belong inside the controller, since it needs to know them:

::: scene windup
anti: 0
load: 0
:::

```cpp run
#include <algorithm>
#include <cmath>
#include <iostream>

struct Robot {                          // lesson 9.3's robot on a slope
    double mass, slope;
    double x = 0.0, v = 0.0;
    void step(double u, double dt) {
        double rolling = 0.02 * mass * 9.81, gravity = mass * 9.81 * slope;
        double push = 60.0 * u - gravity;
        double force = push - 40.0 * v - (v > 1e-9 ? rolling : (v < -1e-9 ? -rolling : 0.0));
        if (std::fabs(v) < 1e-9 && std::fabs(push) <= rolling) {
            force = 0.0;
        }
        v += force / mass * dt;
        x += v * dt;
    }
};

struct Pid {
    double kp, ki, kd;
    double lo = -1.0, hi = 1.0;         // what the motors can do
    bool anti_windup = true;
    double integral = 0.0, previous = 0.0;
    bool first = true;

    double update(double error, double dt) {
        double rate = first ? 0.0 : (error - previous) / dt;
        first = false;
        previous = error;
        double trial = kp * error + ki * (integral + error * dt) + kd * rate;
        bool pinned_high = trial >= hi && error > 0;      // already at full power, and still asking for more
        bool pinned_low = trial <= lo && error < 0;
        if (!anti_windup || !(pinned_high || pinned_low)) {
            integral += error * dt;     // only add up error the motors can still act on
        }
        return std::clamp(kp * error + ki * integral + kd * rate, lo, hi);
    }
    void reset() {
        integral = 0.0;
        first = true;
    }
};

void run(const char* name, bool anti_windup, double load) {
    Robot robot{12.0 + load, 0.1};      // drive 1 m up a 10% slope
    Pid pid{3, 2, 0.5};
    pid.anti_windup = anti_windup;
    double furthest = 0.0;
    for (int i = 0; i < 1000; ++i) {
        robot.step(pid.update(1.0 - robot.x, 0.01), 0.01);
        furthest = std::max(furthest, robot.x);
    }
    std::cout << name << ", " << load << " kg on board: ends at " << robot.x << " m, overshoot "
              << std::round(std::max(0.0, furthest - 1.0) * 1000) / 10 << " cm\n";
}

int main() {
    run("plain PID  ", false, 0.0);
    run("anti-windup", true, 0.0);
    run("plain PID  ", false, 20.0);
    run("anti-windup", true, 20.0);
}
```

```output
plain PID  , 0 kg on board: ends at 1.00015 m, overshoot 34.8 cm
anti-windup, 0 kg on board: ends at 1.00003 m, overshoot 2.8 cm
plain PID  , 20 kg on board: ends at 1.01705 m, overshoot 66.6 cm
anti-windup, 20 kg on board: ends at 1.00128 m, overshoot 0.1 cm
```

The same gains, the same robot, and one `if`. Plain PID overshoots by 35 cm, and by 67 cm loaded, where it is still swinging after 10 seconds. With anti-windup the overshoot is 2.8 cm and 0.1 cm, and both still finish on the metre, because the integral still does its job of holding the robot against the slope.

Plain PID does worse loaded because the heavier robot spends longer at full power, so its integral winds up for longer. In the demo, switch anti-windup on and off and change the load. The faint line is the I term's share of the command: without anti-windup it climbs high during the drive, and it is still high when the robot arrives.

Notice also `reset()`. A controller that has been holding the robot on the slope has an integral full of "the slope needs 0.235". If the robot is then lifted onto flat ground, or given a completely new job, that stored push is wrong. Reset the controller when its job changes.

## A limit on the integral

Another common fix is to cap the integral term itself, say to ±0.3 of the command. It is simple, and it stops the worst windup. But the cap must be large enough for the biggest steady push the job can need. Otherwise the integral cannot reach that push, and the steady-state error comes back. Task 2 finds a case where a cap of 0.3 is too small. If you use a cap, work out the worst steady push (the heaviest load on the steepest slope), and make the cap larger than that.

Conditional integration needs no such number, which is why it is used here. Real controllers also use **back-calculation**, which unwinds the integral in proportion to how far the command is past its limit. It works the same way, more smoothly, but needs one more gain.

## Limiting how fast the command changes

A command that jumps from 0 to full power in one tick asks the motor for an instant change. The wheels slip, the robot lurches, a tall robot tips, and the gears take a shock. Lesson 3.1's `Motor` class refused to change speed too fast for the same reason. Robots add a **rate limit**, or **slew limit**, after the controller:

```cpp
double max_change = 2.0 * dt;          // at most 2 per second: full power takes half a second
u = std::clamp(u, last_u - max_change, last_u + max_change);
last_u = u;
```

A rate limit is another form of saturation. While it is holding the command back, the controller is again asking for more than it gets. So a good controller pauses its integral then too: test against the limited command, not the one before it.

## Tuning, step by step

Three gains are too many to guess together. A method that works on most robots:

1. **P first.** Set `Ki` and `Kd` to zero. Raise `Kp` until the robot gets to the target quickly, with some overshoot. If it starts to swing back and forth, it is too high: halve it.
2. **Then D.** Raise `Kd` until the overshoot is small enough. Stop before the motor starts to buzz (lesson 9.3: D amplifies noise).
3. **Then I, slowly.** Raise `Ki` until the steady-state error goes away in a time you accept. Too much, and slow swings appear.
4. **Test the worst case.** The heaviest load, the steepest slope, a low battery, a slippery floor. Gains that are calm on an empty robot on the bench can swing with a full load.
5. **Then real hardware, carefully.** Start with gains lower than the simulation suggests, the limits in place, and a hand on the stop button (lesson 6.7's motor guard stops the motors however the program ends).

There are also recipes. The best known, **Ziegler-Nichols**, raises P alone until the system swings steadily, measures that gain and the time of each swing, and works out all three gains from them. It gives an aggressive starting point, usually with too much overshoot for a robot, which then needs the steps above anyway.

::: warn Common mistakes at this stage
- **Integrating while saturated.** The integral winds up and the robot overshoots. Pause it while the command is at its limit.
- **An integral cap that is too small.** The controller can no longer hold the worst load. Size it from the worst steady push.
- **Never resetting.** An integral left over from the last job pushes the wrong way on the next.
- **Tuning on the easy case only.** Test the heaviest load and the steepest slope.
- **Clamping after the controller, but telling it nothing.** If a rate limit or a clamp changes the command, the controller should know, or it winds up anyway.
:::

## Tasks

::: task 5 Windup on the flat
Run the flat 1 m drive (`slope` 0) with `Pid{3, 2, 0.5}`, with and without anti-windup. Then with `Pid{3, 1, 0.5}`.

::: solution
With `Ki = 2`, plain PID overshoots by 35.4 cm and anti-windup by 8.2 cm. With `Ki = 1`, 19.2 cm against 4.7 cm. Anti-windup removes most of the overshoot, but not all of it. Once the command comes off its limit, near the target, the integral is adding up error again, and the last few centimetres of the approach still build some of it. On the flat, where nothing needs a steady push, the best answer is no I at all: lesson 9.3's PD overshot by under half a centimetre. I is for jobs that need it.
:::
:::

::: task 5 A cap that is too small
Replace conditional integration with a cap: keep `ki * integral` between -0.3 and 0.3. Drive 1 m up the slope, empty and with 20 kg. What happens to the loaded robot, and why?

::: solution
Empty, it works: 3.6 cm of overshoot, ending on the metre. Loaded, the robot ends at 0.951 m, about 5 cm short, and stays there. Holding 32 kg on a 10% slope needs a push of `(32 × 9.81 × 0.1 + 0.02 × 32 × 9.81) / 60 ≈ 0.63`, more than twice the cap, so the integral cannot supply it, and P has to make up the difference with a steady error. The cap must be sized from the worst case: here, above 0.63.
:::
:::

::: task 4 A rate limit
Add a rate limit of 2 per second to the anti-windup controller on the slope drive. Does it still reach the metre? What changes?

::: solution
Keep `last_u` between ticks, and clamp each new command to within `2 × 0.01` of it. The empty robot still ends on the metre (1.00004 m), with 2.7 cm of overshoot instead of 2.8. The command now takes half a second to reach full power, so the start is gentler. On a real robot this stops wheel slip and lurching. It costs a little time, and gives a smoother ride.
:::
:::

::: task 3 Tune it in order
A new arm joint is being tuned. With P alone it swings and does not settle. What should you do, and in what order?

::: solution
Halve `Kp` until it settles with only some overshoot. Then add `Kd` until the overshoot is small, without making the motor buzz. Then, only if gravity leaves a steady error (it will, on an arm joint), add a small `Ki`, with anti-windup, increasing it until the error goes in good time. Then test with the heaviest thing the arm must carry, in its most stretched-out pose, where gravity's torque is largest.
:::
:::

## Check yourself

::: check
Q: When does integral windup happen?
- Whenever Ki is large
* While the command is at its limit and the integral keeps adding error
- Only on slopes
Why: The motors cannot do more, but the integral keeps asking.

Q: What does conditional integration do?
* It stops adding to the integral while the command is at its limit and the error asks for more
- It turns the I term off for ever
- It doubles the integral
Why: The integral then only stores error the motors can still act on.

Q: Why can a fixed cap on the integral cause trouble?
- It never stops windup
* If it is smaller than the steady push the job needs, the steady-state error returns
- It makes D noisy
Why: Size it from the worst case.

Q: What is the usual order for tuning by hand?
- I, then D, then P
* P, then D, then I
- All three at once
Why: P sets the speed, D calms it, and I removes what is left.
:::

## Key terms

| Term | Meaning |
|---|---|
| Saturation | A command held at its limit. |
| Integral windup | The integral growing large while the command is saturated. |
| Anti-windup | Any method that stops windup. |
| Conditional integration | Pausing the integral while saturated in the direction of the error. |
| Back-calculation | Unwinding the integral in proportion to how far the command is past its limit. |
| Rate limit, slew limit | A limit on how fast a command may change. |
| Ziegler-Nichols | A classic recipe that works out starting gains from the gain where the system swings steadily. |
| Worst case | The hardest conditions a controller must handle, which it must be tested on. |
