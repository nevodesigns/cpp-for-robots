title: Simulating motion over time
minutes: 65
robot: Everything in Part 8 so far was kinematics: given the wheel speeds, where does the robot go? But a robot's motors do not set speeds directly; they push, with a force, and a heavy robot speeds up slowly while friction holds it back. To test a controller before it drives a real robot, a simulator must work out how forces turn into motion, step by step. Getting those steps right is subtler than it looks: the obvious way can make a simulated spring swing higher and higher until it flies apart. This lesson builds a small simulator and learns how to step it safely.
can:
  - say the difference between kinematics and dynamics
  - use Newton's second law to turn forces into acceleration
  - step a simulation forward with explicit Euler and with semi-implicit Euler
  - explain why explicit Euler gains energy, and pick a method and time step that do not
  - simulate a robot speeding up against friction, and a joint turning under a torque
---

## Before you start

::: check
Q: In lesson 8.2, what was Euler integration?
* Stepping the equations of motion forward in small time steps
- A way of working out angles
- A kind of steering
Why: This lesson looks at it properly, including when it goes wrong.
:::

## Kinematics and dynamics

**Kinematics** describes motion without asking why: speeds in, positions out. **Dynamics** asks why: forces in, motion out. The link between them is Newton's second law:

```text
F = m a      so      a = F / m
```

A force `F`, in newtons, on a mass `m`, in kilograms, gives an acceleration `a`, in metres per second per second. A robot's **state**, for a simple straight-line case, is its position `x` and its velocity `v`; acceleration changes the velocity, and velocity changes the position:

```text
dv/dt = a = F / m
dx/dt = v
```

## Stepping forward

A simulation steps time forward by a small `dt`. The simplest step, **explicit Euler**, uses the values at the start of the step for everything:

```text
a = F(x, v) / m
x_new = x + v * dt
v_new = v + a * dt
```

Here a 12 kg robot's motors push with 24 N, against rolling resistance and a drag that grows with speed:

```cpp run
#include <iostream>

int main() {
    const double mass = 12.0;            // kg
    const double push = 24.0;            // N, from the motors
    const double rolling = 2.35;         // N, the tyres' resistance: 0.02 x mass x 9.81
    const double drag = 8.0;             // N per m/s
    const double dt = 0.01;

    double x = 0.0, v = 0.0, t = 0.0;
    for (int step = 1; step <= 500; ++step) {
        double force = push - rolling - drag * v;
        double a = force / mass;
        x += v * dt;
        v += a * dt;
        t += dt;
        if (step % 100 == 0) {
            std::cout << "t = " << t << " s: speed " << v << " m/s, travelled " << x << " m\n";
        }
    }
    std::cout << "top speed, where the forces balance: " << (push - rolling) / drag << " m/s\n";
}
```

```output
t = 1 s: speed 1.31991 m/s, travelled 0.726381 m
t = 2 s: speed 1.99607 m/s, travelled 2.4184 m
t = 3 s: speed 2.34244 m/s, travelled 4.60509 m
t = 4 s: speed 2.51988 m/s, travelled 7.04518 m
t = 5 s: speed 2.61078 m/s, travelled 9.61508 m
top speed, where the forces balance: 2.70625 m/s
```

The robot speeds up quickly at first, then more and more slowly, approaching the speed where the motors' push is used up by the resistance: 2.71 m/s. A kinematic model would have jumped straight to a speed; the dynamic one shows the robot taking about 3 seconds to get near it. A controller tested on the dynamic model learns to allow for that.

## When explicit Euler goes wrong

Now a spring: a mass on a spring of stiffness `k`, pulled out 0.1 m and let go. The spring's force is `-k x`, pulling back towards the middle. A real spring with no friction swings back and forth for ever, never further than 0.1 m. The robot equivalent is a joint held by a stiff controller, or a suspension.

::: scene integrate
dt: 10
method: 0
:::

```cpp run
#include <cmath>
#include <iostream>

int main() {
    const double mass = 1.0, k = 100.0, dt = 0.01;     // swings about 1.6 times a second
    double xe = 0.1, ve = 0.0;                          // explicit Euler
    double xs = 0.1, vs = 0.0;                          // semi-implicit Euler
    double biggest_e = 0.0, biggest_s = 0.0;

    for (int step = 0; step < 1000; ++step) {           // 10 seconds
        double ae = -k / mass * xe;
        double next_x = xe + ve * dt;                   // explicit: both from the old values
        ve += ae * dt;
        xe = next_x;

        double as = -k / mass * xs;
        vs += as * dt;                                  // semi-implicit: the new velocity...
        xs += vs * dt;                                  // ...moves the position

        if (step >= 900) {                              // the last second
            biggest_e = std::fmax(biggest_e, std::fabs(xe));
            biggest_s = std::fmax(biggest_s, std::fabs(xs));
        }
    }
    std::cout << "the true swing: 0.1 m\n";
    std::cout << "explicit Euler, after 10 s: " << biggest_e << " m\n";
    std::cout << "semi-implicit Euler, after 10 s: " << biggest_s << " m\n";
}
```

```output
the true swing: 0.1 m
explicit Euler, after 10 s: 12.9277 m
semi-implicit Euler, after 10 s: 0.100125 m
```

Explicit Euler turned a 0.1 m swing into a 12.9 m one in 10 seconds: the simulated spring gains energy every swing, out of nothing, and in a few more seconds the numbers would be meaningless. The only difference in **semi-implicit Euler** is the order of two lines: it updates the velocity first, then moves the position with the *new* velocity. That small change keeps the swing at 0.1 m indefinitely.

Why explicit Euler gains energy: each step it moves the mass with the velocity it had at the start of the step. Coming back towards the middle, the spring has been speeding the mass up during the step, so it moves too little; going out, it has been slowing it, so it moves too far. The errors do not cancel: they always push outwards, a little each swing. Semi-implicit Euler's errors happen to balance over each swing. (It is also called **symplectic** Euler, a word from physics for methods that keep energy steady.)

The demo shows the same spring, as a weight bouncing on a robot's suspension spring. Choose the method and the time step: with explicit Euler, even a small step grows; make the step larger and both methods eventually fall apart, semi-implicit Euler only much later.

## Choosing the time step

Every method fails if `dt` is too large compared with how fast things change. A spring that swings 1.6 times a second, with `dt` of 0.01 s, gets about 60 steps per swing, which is plenty for semi-implicit Euler. A stiffer spring, or a motor that responds in a millisecond, needs smaller steps. A rule of thumb: at least 20 steps across the fastest thing in the simulation, and check by halving `dt`: if the answer changes noticeably, the step was too large.

Simulators also use better methods. **Runge-Kutta** methods (RK4 is the classic) look ahead within each step, sampling the forces several times, and are far more accurate for the same `dt`. Physics engines such as the one in Gazebo (lesson 13.3) and MuJoCo use semi-implicit methods because they are fast and stable for the stiff contacts of robots touching things.

## Turning, as well as moving

Rotation follows the same pattern. A **torque** `τ` (in newton metres), on something with a **moment of inertia** `I` (how hard it is to turn, in kg m²), gives an angular acceleration `α = τ / I`. A robot arm's joint motor applies a torque; gravity applies another; the joint's angle and angular velocity are its state, stepped exactly like `x` and `v`:

```cpp
double alpha = (motor_torque - gravity_torque - friction * omega) / inertia;
omega += alpha * dt;            // semi-implicit: velocity first
angle += omega * dt;
```

Lesson 14.4 uses this to simulate an arm joint fighting gravity, and to design the controller that holds it still.

::: warn Common mistakes at this stage
- **Explicit Euler for anything that swings or vibrates.** It gains energy. Update the velocity first.
- **A time step too large for the fastest motion.** Check by halving `dt`.
- **Forgetting forces.** Friction and drag change behaviour completely; a simulated robot without them glides for ever.
- **Kinematics where dynamics matters.** A controller tested on a robot that changes speed instantly will be too aggressive for a real, heavy one.
- **Mixing units.** Newtons, kilograms, metres, seconds: keep to them, as everywhere.
:::

## Tasks

::: task 5 A heavier robot
Change the robot's mass to 24 kg, keeping everything else. Does its top speed change? Does the time it takes to get near it?

::: solution
In the program, the top speed is the same, 2.71 m/s: it depends only on where the forces balance, and the program's forces do not mention the mass. But getting there takes about twice as long, because the same force gives half the acceleration. In reality, though, rolling resistance grows with weight: 0.02 × 24 × 9.81 = 4.71 N, not 2.35, and then the top speed drops to 2.41 m/s. A simulation is only as true as its forces; writing `rolling` as `0.02 * mass * 9.81` instead of a fixed number would have kept it honest.
:::
:::

::: task 5 Halve the step
Run the spring simulation with `dt` of 0.005. How big does explicit Euler's swing get in 10 s now? And semi-implicit's?

::: solution
Explicit Euler's swing grows to about 1.1 m: still wrong, growing more slowly. Semi-implicit Euler stays at about 0.100 m. Halving the step makes explicit Euler's error smaller but never stops the growth; it is the method, not the step, that is the problem.
:::
:::

::: task 4 A damped spring
Add friction to the spring, a force of `-c v` with `c = 2`. Simulate with semi-implicit Euler and print the swing after 1, 2 and 3 seconds.

::: solution
The force becomes `-k x - c v`; nothing else changes. The swing dies away, roughly halving every 0.7 s, as a real suspension's damper makes it do. Damping is what keeps real springs, and robot joints held by controllers, from bouncing for ever; lesson 9.3 sees the same thing in a controller's response.
:::
:::

::: task 3 Which method?
A game's physics, a robot's controller test, and a scientific simulation of a satellite's orbit over a year: which would you step with semi-implicit Euler, and which needs something more accurate?

::: solution
Semi-implicit Euler suits the game and the controller test: fast, stable, and accurate enough over seconds or minutes. A year of orbit needs an accurate higher-order method (and careful checking), because small errors in each step add up over millions of steps, and the answer itself, where the satellite is, is what matters.
:::
:::

## Check yourself

::: check
Q: What is the difference between kinematics and dynamics?
* Kinematics describes motion from speeds; dynamics works out motion from forces
- They are the same
- Dynamics is only for arms
Why: Newton's second law, `a = F / m`, links them.

Q: A frictionless spring is simulated with explicit Euler. What happens to its swing?
- It stays the same
* It grows, step after step, gaining energy from nowhere
- It shrinks to nothing
Why: Explicit Euler's errors always push outwards on a swinging motion.

Q: What is the one change that makes semi-implicit Euler?
- A smaller time step
* Updating the velocity first, then moving the position with the new velocity
- Using radians
Why: The order of two lines keeps the energy steady.

Q: How can you tell whether a time step is small enough?
- It always is
* Halve it and see whether the answer changes noticeably
- Make it as large as possible
Why: If halving changes the result, the step was too large.
:::

## Key terms

| Term | Meaning |
|---|---|
| Dynamics | How forces cause motion. |
| Newton's second law | `F = m a`. |
| State | The numbers that describe a system at a moment, such as position and velocity. |
| Explicit Euler | Stepping forward using the values at the start of each step. |
| Semi-implicit Euler | Updating the velocity first, then the position with the new velocity. |
| Symplectic | Of a method: keeps energy steady over long runs. |
| Runge-Kutta | More accurate stepping methods that sample the forces within each step. |
| Torque | A turning force, in newton metres. |
| Moment of inertia | How hard something is to turn, in kg m². |
| Damping | A force against velocity that makes motion die away. |
