title: Cascaded control
minutes: 65
robot: The robot must drive 3 metres down a corridor where people walk, so it must never go faster than 0.6 m/s, and halfway along there is a ramp. Lesson 9.4's PID gets there, but it has no idea of speed: on the way it reaches 1.4 m/s, more than twice the limit. Clamping its command does not help, since the command is motor power, not speed. Real robots solve this by putting one controller inside another: an outer loop that decides how fast the robot should go, and an inner loop that makes it go that fast. This is cascaded control. It is how nearly every motor, drone and robot arm is built, and it ends Part 9.
can:
  - say what cascaded control is: an outer loop setting the setpoint of an inner loop
  - build a position loop around a speed loop in C++
  - limit a robot's speed by clamping the inner loop's setpoint
  - explain why the inner loop must be faster than the outer, and tune it first
  - recognise cascades in motor drives, arms and drones
---

## Before you start

::: check
Q: In lesson 9.4, what did a PID position controller send to the motors?
* A command between -1 and 1, motor power, worked out from the position error
- A speed in metres per second
- A position
Why: So nothing in it limits the speed directly. That is this lesson's problem.
:::

## One loop inside another

A **cascade** has two controllers in a chain:

```text
target position ──> [outer loop: P] ──> wanted speed ──> [inner loop: PI] ──> motor command ──> robot
                          ^                                     ^                                  |
                          └──────────── position ───────────────┼──────────────────────────────────┤
                                                                └──────────── speed ───────────────┘
```

- The **outer loop** works on position. Its output is not a motor command but a **speed setpoint**: "go 0.4 m/s forward". Here it is just P: the speed it asks for is `2 × the position error`, clamped to the speed limit.
- The **inner loop** works on speed. It compares the wanted speed with the measured speed (from the wheel encoders, lesson 8.1) and sends the motor command. It is a PI controller with lesson 9.4's anti-windup.

Each loop has a simple job. The outer one never thinks about motors, friction or ramps. It just asks for a speed, slowing as the target approaches. The inner one never thinks about where the target is. It just holds whatever speed it is asked for, whatever the load or the slope.

::: scene cascade
loops: 1
load: 20
fast: 1
:::

```cpp run
#include <algorithm>
#include <cmath>
#include <iostream>

double slope_at(double x) { return (x >= 1.5 && x <= 2.5) ? 0.1 : 0.0; }   // a 1 m ramp halfway along

struct Robot {
    double mass;
    double x = 0.0, v = 0.0;
    void step(double u, double dt) {
        double rolling = 0.02 * mass * 9.81, gravity = mass * 9.81 * slope_at(x);
        double push = 60.0 * u - gravity;
        double force = push - 40.0 * v - (v > 1e-9 ? rolling : (v < -1e-9 ? -rolling : 0.0));
        if (std::fabs(v) < 1e-9 && std::fabs(push) <= rolling) {
            force = 0.0;
        }
        v += force / mass * dt;
        x += v * dt;
    }
};

struct Pid {                            // lesson 9.4's, with anti-windup
    double kp, ki, kd;
    double lo = -1.0, hi = 1.0;
    double integral = 0.0, previous = 0.0;
    bool first = true;
    double update(double error, double dt) {
        double rate = first ? 0.0 : (error - previous) / dt;
        first = false;
        previous = error;
        double trial = kp * error + ki * (integral + error * dt) + kd * rate;
        if (!((trial >= hi && error > 0) || (trial <= lo && error < 0))) {
            integral += error * dt;
        }
        return std::clamp(kp * error + ki * integral + kd * rate, lo, hi);
    }
};

struct Result {
    double end, top_speed, overshoot, slowest_on_ramp;
};

// one loop: position error straight to motor command
Result single(double load) {
    Robot robot{12.0 + load};
    Pid position{3, 2, 0.5};
    Result r{0, 0, 0, 9};
    for (int i = 0; i < 1500; ++i) {
        robot.step(position.update(3.0 - robot.x, 0.01), 0.01);
        r.top_speed = std::max(r.top_speed, robot.v);
        r.overshoot = std::max(r.overshoot, robot.x - 3.0);
        if (robot.x > 1.7 && robot.x < 2.3) r.slowest_on_ramp = std::min(r.slowest_on_ramp, robot.v);
    }
    r.end = robot.x;
    return r;
}

// two loops: position error to a wanted speed, speed error to motor command
Result cascade(double load, double inner_kp, double inner_ki) {
    Robot robot{12.0 + load};
    const double outer_kp = 2.0, max_speed = 0.6;
    Pid speed{inner_kp, inner_ki, 0.0};
    Result r{0, 0, 0, 9};
    for (int i = 0; i < 1500; ++i) {
        double wanted_speed = std::clamp(outer_kp * (3.0 - robot.x), -max_speed, max_speed);   // outer loop
        double u = speed.update(wanted_speed - robot.v, 0.01);                                 // inner loop
        robot.step(u, 0.01);
        r.top_speed = std::max(r.top_speed, robot.v);
        r.overshoot = std::max(r.overshoot, robot.x - 3.0);
        if (robot.x > 1.7 && robot.x < 2.3) r.slowest_on_ramp = std::min(r.slowest_on_ramp, robot.v);
    }
    r.end = robot.x;
    return r;
}

void show(const char* name, Result r) {
    std::cout << name << ": ends at " << r.end << " m, top speed " << r.top_speed << " m/s, overshoot "
              << std::round(r.overshoot * 1000) / 10 << " cm, slowest on the ramp " << r.slowest_on_ramp << " m/s\n";
}

int main() {
    show("one loop, empty       ", single(0));
    show("one loop, 20 kg       ", single(20));
    show("cascade, empty        ", cascade(0, 2, 10));
    show("cascade, 20 kg        ", cascade(20, 2, 10));
    show("slow inner loop, 20 kg", cascade(20, 0.3, 1));
}
```

```output
one loop, empty       : ends at 3 m, top speed 1.42529 m/s, overshoot 8.2 cm, slowest on the ramp 1.17974 m/s
one loop, 20 kg       : ends at 3.00191 m, top speed 1.20885 m/s, overshoot 16 cm, slowest on the ramp 0.790172 m/s
cascade, empty        : ends at 3.0012 m, top speed 0.653742 m/s, overshoot 0.1 cm, slowest on the ramp 0.571364 m/s
cascade, 20 kg        : ends at 2.99916 m, top speed 0.687388 m/s, overshoot 0.2 cm, slowest on the ramp 0.492197 m/s
slow inner loop, 20 kg: ends at 2.95424 m, top speed 0.82851 m/s, overshoot 46 cm, slowest on the ramp 0.272865 m/s
```

Read it line by line:

- **One loop** gets to 3 m, but at up to 1.4 m/s, with nothing in it that knows about a speed limit. It overshoots 8 cm, and 16 cm loaded.
- **The cascade** stays near its 0.6 m/s limit. The inner loop overshoots its own setpoint a little, up to 0.69 m/s loaded, so a real robot sets the limit slightly below the true maximum. On the ramp it slows to 0.57 m/s, and to 0.49 m/s loaded, then its integral catches up. It arrives with at most 0.2 cm of overshoot, loaded or not, because by the time it gets close, the outer loop is asking for a slow speed and the inner loop is giving it.
- **A slow inner loop**, with gains ten times smaller, ruins it all: 46 cm of overshoot, and after 15 s it is still swinging, 4.6 cm short. The next section explains why.

The demo runs the same robot up the same ramp. Switch between one loop and the cascade, and between a fast and a slow inner loop. The lower graph shows the speed against the dashed limit.

## The inner loop must be faster

The outer loop assumes that when it asks for a speed, it gets it, more or less at once. That is only true if the inner loop is much faster than the outer one. A slow inner loop lags behind its setpoint. The outer loop sees the robot still far away, keeps asking for full speed, and by the time the inner loop has caught up, the robot is past the target. The two loops end up fighting.

The rule of thumb: **the inner loop should respond five to ten times faster than the outer loop**. There are two ways to break it, and the tasks try both: make the inner loop slow, or make the outer loop too aggressive for the inner loop it has.

That rule also decides the order of tuning:

1. **Tune the inner loop first**, on its own. Give it speed steps (0 to 0.3 m/s, 0.3 to 0.6) with the outer loop switched off, and tune it to follow quickly with little overshoot (lesson 9.4's method).
2. **Then tune the outer loop**, gently, on top. Its gain should be low enough that the inner loop can always keep up.

On real robots, the inner loop often runs on a different computer. The motor board runs the speed loop, or an even faster current loop, at 1 to 20 kHz, right next to the motor (lesson 6.6). The main computer runs the position loop at 20 to 100 Hz and sends speed setpoints over the wire. Task 3 shows why the outer loop can afford to run so much more slowly.

## Cascades everywhere

Once you know the pattern, you see it in most machines that move:

- **A motor drive**: position → speed → **current**. A motor's torque is proportional to its current (lesson 14.4), so the innermost loop controls the torque directly, thousands of times a second.
- **A robot arm joint**: the same three loops, with gravity's torque as the disturbance the inner loops remove.
- **A drone**: position → velocity → tilt angle → spin rate of the body → motor speeds. Four loops, each faster than the one outside it. The drone tilts to move, so the position loop asks the velocity loop for a velocity, which asks for a tilt, and so on inwards.

A cascade also makes limits easy to add. Clamp the speed setpoint to limit speed. Clamp the current setpoint to limit torque, which protects the gears and the people near the arm. Each limit sits between two loops, where it means something physical.

## Part 9 in one paragraph

Open loop cannot notice that the world has changed; closed loop measures and corrects (9.1). P pushes in proportion to the error (9.2). D damps it and I removes what is left (9.3). Limits cause windup, and the integral must pause while saturated; gains are tuned P, then D, then I, then on the worst case (9.4). A path is followed by chasing a point a lookahead ahead, and the lookahead is the gain (9.5). And controllers are stacked, outer to inner, slow to fast, with a limit between each pair (9.6). Part 10 turns to the measurements every one of these loops depends on, and how wrong they can be.

::: warn Common mistakes at this stage
- **An inner loop that is too slow.** The loops fight, and the robot overshoots. Make the inner loop five to ten times faster.
- **Tuning the outer loop first.** Its behaviour depends on the inner one. Tune from the inside out.
- **A speed limit set at the true maximum.** The inner loop overshoots its setpoint a little. Leave a margin.
- **Clamping the motor command and calling it a speed limit.** Power is not speed; on a downhill ramp, a clamped command can still run away. Limit the speed setpoint, and let the inner loop hold it.
- **Integrals in both loops without thought.** Two integrators in a cascade can swing slowly against each other. Usually only the inner loop needs I.
:::

## Tasks

::: task 5 A different speed limit
Change `max_speed` to 0.3 and to 1.0 m/s, with 20 kg on board. How long does the robot take to get within 1 cm of the target, and what happens to the overshoot?

::: solution
At 0.3 m/s it takes about 11.1 s, at 0.6 m/s 6.7 s, and at 1.0 m/s 5.2 s. The overshoot stays at 0.2 cm for all three. The speed limit only changes the middle of the trip; the end is decided by the outer loop slowing down, and the inner loop following. Being able to change the speed without retuning anything is a large part of why cascades are used.
:::
:::

::: task 5 Too eager outside
Keep the good inner loop (2, 10) and 20 kg on board, and set the outer gain to 1, 2, 4 and 8. What happens to the overshoot?

::: solution
0 cm, 0.2 cm, 1.9 cm and 4.4 cm. As the outer gain rises, the outer loop asks for big changes of speed near the target faster than the inner loop can deliver them, and the robot runs past. Even a good inner loop has a limit to how eager the outer loop can be. That is the five-to-ten-times rule seen from the other side.
:::
:::

::: task 4 A slower outer loop
Run the outer loop only every 5th tick (20 times a second), every 20th (5 times a second), and every 50th (twice a second), keeping the last speed setpoint in between. What changes?

::: solution
Keep `wanted_speed` outside the loop and update it with `if (i % every == 0)`. At 20 times a second nothing changes: 0.2 cm of overshoot. At 5 times a second, 0.5 cm. At twice a second, 8.3 cm: the setpoint is too stale when the robot reaches the target. The outer loop can run much more slowly than the inner one, which is why it can live on the main computer and talk to the motor board over a serial link, but not too slowly.
:::
:::

::: task 3 Name the loops
A camera gimbal keeps a camera pointing steadily while the drone carrying it moves. It has a motor on each axis with an encoder, and a gyro on the camera. Suggest a cascade for one axis, and say which loop runs fastest.

::: solution
Outer: the camera's angle (from the gyro, integrated, or a full attitude estimate) against the wanted angle, giving a wanted spin rate. Middle: the camera's spin rate, measured by the gyro directly, giving a wanted motor current. Inner: the motor's current, giving the voltage to the motor. The current loop runs fastest (kilohertz, on the motor driver), the rate loop next (hundreds to a thousand times a second), and the angle loop slowest.
:::
:::

## Check yourself

::: check
Q: In a position and speed cascade, what does the outer loop output?
- A motor command
* A speed setpoint for the inner loop
- A position
Why: The inner loop turns that wanted speed into a motor command.

Q: Where should the speed limit go?
* On the speed setpoint, between the outer and inner loops
- On the motor command
- On the position target
Why: There it means a speed, and the inner loop holds it on flat and slope alike.

Q: Why must the inner loop be faster than the outer one?
- To use less power
* The outer loop assumes the speed it asks for is delivered at once; a slow inner loop lags, and the two loops fight
- So it can run on the main computer
Why: Five to ten times faster is the usual rule.

Q: Which loop should be tuned first?
* The inner one
- The outer one
- Both at once
Why: The outer loop's behaviour depends on the inner one.
:::

## Key terms

| Term | Meaning |
|---|---|
| Cascaded control | Controllers in a chain, each outer one setting the setpoint of the one inside it. |
| Outer loop | The slower loop on the quantity you care about, such as position. |
| Inner loop | The faster loop on a quantity the outer one asks for, such as speed or current. |
| Speed setpoint | The speed the outer loop asks the inner loop for. |
| Current loop | The innermost loop of a motor drive, controlling torque through current. |
| Disturbance | Anything that pushes the system away from its setpoint, such as a ramp. |
