title: Balance: the inverted pendulum
minutes: 85
robot: Every robot so far stood still when its motors stopped: a rover on four wheels, an arm bolted to a table. A robot on two wheels, one behind the other's axle, or on two legs, does not. Its weight sits above the point it stands on, and the slightest lean grows until it is on the floor. Standing still becomes something the robot has to do, a hundred times a second. This lesson builds a two-wheeled balancing robot in simulation, works out exactly how fast it falls, tries a controller that watches only the lean, then designs one that watches everything, with the method called LQR. Then it gives the robot real sensors, and finds that the obvious one makes it fall.
can:
  - write the equations of a cart and pole, and simulate them by solving for both accelerations at once
  - linearise a robot's equations near upright into x' = Ax + Bu, and say from A how fast a small lean grows
  - say why a controller that watches only the tilt keeps the robot up but lets it run away
  - design a state-feedback controller with LQR: choose Q and R, iterate the Riccati equation, and read the gains
  - explain why a balancing robot must roll backwards to set off forwards
  - measure the tilt with a gyro and an accelerometer, and say why neither alone is enough
---

## Before you start

::: check
Q: In lesson 8.6, what does semi-implicit Euler do each step?
* Updates the speed from the acceleration, then the position from the new speed
- Updates the position from the old speed, then the speed
- Solves the equations exactly
Why: The balancer is stepped this way, every millisecond, with two speeds instead of one.

Q: In lesson 9.3, what does the D term of a PD controller respond to?
* How fast the error is changing
- How large the error is
- How long the error has lasted
Why: A falling body needs both: how far it leans, and how fast it is leaning further.

Q: In lesson 10.3, what does a complementary filter take from the gyro and from the accelerometer?
* Quick changes from the gyro, the long-term level from the accelerometer
- The level from the gyro, quick changes from the accelerometer
- Half of each, every tick
Why: A balancing robot needs a tilt that is quick and stays true; this lesson finds out how much that matters.
:::

## The balancer

The robot of this lesson stands on two wheels side by side, like a self-balancing scooter. Seen from the side it is two parts. The **base**, the wheels, motors and axle, 0.5 kg, rolls along the floor. The **body**, 1.0 kg, stands on the axle and can tip forwards or backwards about it. It is 0.40 m tall, with its centre of mass halfway up, 0.20 m above the axle. The motors can only do one thing: push the base forwards or backwards along the floor, with at most 10 N (two motors, each giving 0.25 N m to a wheel 0.05 m in radius, would do that; this lesson works in the force at the floor). The body has no motor of its own. The only way to stop it falling is to move the base under it.

Control books call this the **cart and pole**, or the **inverted pendulum on a cart**: the base is the cart, the body the pole. It is the standard first problem in balance, because it is the simplest thing that falls over.

Four numbers say everything about it at any moment: the base's position `x` and its `speed`, the body's `tilt` from upright (positive leaning forwards, towards +x) and its `rate` of tilting. Its motion comes from Newton's laws for each part, as in lesson 8.6, but the two parts push on each other through the axle, so neither can be worked out alone. With `M` the base's mass, `m` the body's, `l` the distance from the axle to its centre, `I` its moment of inertia about its centre (a 0.40 m rod: `m L² / 12`) and θ the tilt:

    (M + m) ẍ + m l cos θ · θ̈  =  F + m l sin θ · θ̇² − b ẋ
    m l cos θ · ẍ + (I + m l²) θ̈  =  m g l sin θ

The first says the force `F` from the motors (less the wheels' rolling loss `b ẋ`) accelerates both parts, part of it going into the body's swing. The second is the body turning about the axle: gravity, `m g l sin θ`, tips it further, and accelerating the base, `ẍ`, tips it back, as a tablecloth pulled sharply tips a glass. Both accelerations, `ẍ` and `θ̈`, appear in both lines: they are two equations in two unknowns, a 2 by 2 linear system, solved afresh every step (lesson 7.6). A shove, a push at the body's centre, adds to both.

```cpp file balancer.hpp
// The balancer: a two-wheeled robot that must keep its body upright. Its wheels and base
// roll along x; its body is a rod standing on the axle, tilted by an angle from upright.
#pragma once
#include <Eigen/Dense>
#include <algorithm>
#include <cmath>

struct Balancer {
    double base = 0.5;                      // kg: wheels, motors and the axle
    double body = 1.0;                      // kg: the body standing above the axle
    double centre = 0.20;                   // m: from the axle up to the body's centre of mass
    double inertia = 1.0 * 0.40 * 0.40 / 12;  // kg m²: the body about its own centre (a 0.40 m rod)
    double rolling = 0.1;                   // N per m/s: what the wheels lose to rolling
    double most_force = 10;                 // N: the most the motors can push the base with
    double g = 9.81;
};

// Position and speed of the base; the body's tilt from upright (positive leans towards +x)
// and how fast it is tilting.
struct State { double x = 0, speed = 0, tilt = 0, rate = 0; };

// The full equations of motion, for the base pushed by its motors (force) and the body pushed
// sideways at its centre (push, for a shove). Both accelerations depend on each other, so they
// are found together, as a 2 by 2 system.
State step(const Balancer& b, State s, double force, double push, double dt) {
    double m = b.body, l = b.centre, c = std::cos(s.tilt), sn = std::sin(s.tilt);
    Eigen::Matrix2d M;
    M << b.base + m, m * l * c,
         m * l * c,  b.inertia + m * l * l;
    Eigen::Vector2d rhs(force + push - b.rolling * s.speed + m * l * sn * s.rate * s.rate,
                        m * b.g * l * sn + push * l * c);
    Eigen::Vector2d acc = M.inverse() * rhs;   // base's acceleration, body's angular acceleration
    s.speed += acc[0] * dt;                    // semi-implicit Euler (lesson 8.6)
    s.rate += acc[1] * dt;
    s.x += s.speed * dt;
    s.tilt += s.rate * dt;
    return s;
}

using Vec4 = Eigen::Vector4d;
using Mat4 = Eigen::Matrix4d;
Vec4 as_vector(const State& s) { return {s.x, s.speed, s.tilt, s.rate}; }

// The same equations with the body near upright (sin tilt = tilt, cos tilt = 1, rate² = 0):
// d/dt (x, speed, tilt, rate) = A (x, speed, tilt, rate) + B force.
void linear_model(const Balancer& b, Mat4& A, Vec4& B) {
    double m = b.body, l = b.centre;
    Eigen::Matrix2d M;
    M << b.base + m, m * l,
         m * l,      b.inertia + m * l * l;
    Eigen::Matrix2d Mi = M.inverse();
    A.setZero();
    A(0, 1) = 1;
    A(1, 1) = -Mi(0, 0) * b.rolling;  A(1, 2) = Mi(0, 1) * m * b.g * l;
    A(2, 3) = 1;
    A(3, 1) = -Mi(1, 0) * b.rolling;  A(3, 2) = Mi(1, 1) * m * b.g * l;
    B << 0, Mi(0, 0), 0, Mi(1, 0);
}

// The model a controller running every dt seconds sees: the state after dt, from the state now
// and a force held for dt. Ad = e^(A dt), worked out from its series; Bd likewise.
void discretise(const Mat4& A, const Vec4& B, double dt, Mat4& Ad, Vec4& Bd) {
    Mat4 term = Mat4::Identity(), S = Mat4::Zero();   // S sums A^k dt^(k+1) / (k+1)!
    Ad = Mat4::Identity();
    for (int k = 0; k < 20; ++k) {
        S += term * dt / (k + 1);
        term = term * A * dt / (k + 1);
        Ad += term;
    }
    Bd = S * B;
}

// The linear-quadratic regulator: the gains K for force = −K state that make the sum over time
// of stateᵀ Q state + R force² as small as it can be. P, the cost still to come from a state, is
// found by repeating the discrete Riccati equation until it stops changing. It is written in the
// form that keeps P symmetric: the shorter Q + Adᵀ P (Ad − Bd K) is the same in exact arithmetic,
// but its rounding errors can grow through the position, which neither grows nor shrinks alone.
Eigen::RowVector4d lqr(const Mat4& Ad, const Vec4& Bd, const Mat4& Q, double R, int* rounds = nullptr) {
    Mat4 P = Q;
    Eigen::RowVector4d K;
    for (int n = 1; n <= 100000; ++n) {
        K = (Bd.transpose() * P * Ad) / (R + Bd.dot(P * Bd));
        Mat4 closed = Ad - Bd * K;
        Mat4 next = Q + K.transpose() * R * K + closed.transpose() * P * closed;
        double change = (next - P).cwiseAbs().maxCoeff();
        P = next;
        if (change < 1e-9 * P.cwiseAbs().maxCoeff()) {
            if (rounds) *rounds = n;
            break;
        }
    }
    return K;
}
```

`step` is the whole simulation: build the 2 by 2 matrix, solve, take a semi-implicit Euler step of 1 ms. The rest of the file is for designing a controller, and is the subject of the next three sections.

## Why upright is unstable

Upright and still, θ = 0, is a state the balancer can stay in forever: nothing pushes it anywhere. But it is like a ball on the top of a hill. To see what happens near it, make the equations simpler by assuming the tilt is small: then sin θ ≈ θ, cos θ ≈ 1, and θ̇², a small number squared, is too small to matter. What is left is **linear**: every acceleration is a fixed multiple of the four numbers and the force. Written with matrices, with `s` the state (x, speed, tilt, rate) and `u` the force:

    ṡ = A s + B u

This is **linearising**, and `linear_model` does it: it is `step`'s equations with cos and sin replaced. The program prints `A` and, in the last column, `B`:

```cpp file balance.cpp
// Why the balancer falls, and two controllers that hold it up.
#include <cstdio>
#include "balancer.hpp"

const double deg = 3.141592653589793 / 180.0;
double tidy(double x) { return std::abs(x) < 0.0005 ? 0.0 : x; }   // no "-0.000"

enum class Control { None, TiltPD, LQR };

struct Run {
    double worst_tilt = 0, most_force = 0, furthest = 0, fell_at = -1;
    State end;
};

// Runs the balancer: the controller decides every 10 ms, the world steps every 1 ms.
// A shove pushes the body's centre sideways for 0.1 s, from 0.5 s.
Run simulate(const Balancer& b, Control c, const Eigen::RowVector4d& K, double start_tilt,
             double shove, double seconds) {
    State s;
    s.tilt = start_tilt;
    Run r;
    double force = 0;
    for (int k = 0; k < seconds * 1000; ++k) {
        double t = k * 0.001;
        if (k % 10 == 0) {
            if (c == Control::TiltPD) force = 40 * s.tilt + 4 * s.rate;
            if (c == Control::LQR) force = -K.dot(as_vector(s));
            force = std::clamp(force, -b.most_force, b.most_force);
        }
        double push = (t >= 0.5 && t < 0.6) ? shove : 0;
        s = step(b, s, force, push, 0.001);
        r.worst_tilt = std::max(r.worst_tilt, std::abs(s.tilt));
        r.most_force = std::max(r.most_force, std::abs(force));
        r.furthest = std::max(r.furthest, std::abs(s.x));
        if (std::abs(s.tilt) > 90 * deg) { r.fell_at = t + 0.001; break; }
    }
    r.end = s;
    return r;
}

// How much a small disturbance grows each second, once it has settled into its fastest-growing
// shape: step the linear model 1000 times to let it settle, then measure how much it grows on
// average over 20000 more (power iteration). Rescaling each step keeps the numbers in range.
double growth_rate(const Mat4& Ad, double dt) {
    Vec4 v(0, 0, 1, 0);
    double log_growth = 0;
    for (int n = 0; n < 21000; ++n) {
        v = Ad * v;
        if (n >= 1000) log_growth += std::log(v.norm());
        v /= v.norm();
    }
    return log_growth / (20000 * dt);
}

int main() {
    Balancer b;
    Mat4 A, Ad, Q;
    Vec4 B, Bd;
    linear_model(b, A, B);
    std::printf("near upright: d/dt (x, speed, tilt, rate) = A (x, speed, tilt, rate) + B force\n");
    for (int i = 0; i < 4; ++i)
        std::printf("  %8.3f %8.3f %8.3f %8.3f    %7.3f\n", tidy(A(i, 0)), tidy(A(i, 1)), tidy(A(i, 2)),
                    tidy(A(i, 3)), tidy(B[i]));
    discretise(A, B, 0.01, Ad, Bd);
    double grow = growth_rate(Ad, 0.01);
    std::printf("a small tilt grows as e^(%.3f t): it doubles every %.3f s\n", grow, std::log(2.0) / grow);
    Run fall = simulate(b, Control::None, {}, 1 * deg, 0, 5);
    std::printf("left alone, from 1 deg: on the floor after %.3f s, the base rolled %.3f m\n\n", fall.fell_at,
                fall.end.x);

    // What matters, as one over the largest acceptable value, squared (Bryson's rule):
    // 0.2 m from home, 0.05 rad (2.9 deg) of tilt, 10 N of force.
    Q = Vec4(1 / (0.2 * 0.2), 0, 1 / (0.05 * 0.05), 0).asDiagonal();
    double R = 1 / (10.0 * 10.0);
    int rounds = 0;
    Eigen::RowVector4d K = lqr(Ad, Bd, Q, R, &rounds);
    Eigen::RowVector4d pd(0, 0, -40, -4);   // force = 40 tilt + 4 rate, as −K state
    std::printf("PD on tilt: a disturbance grows as e^(%.3f t)\n", growth_rate(Ad - Bd * pd, 0.01));

    std::printf("LQR: Riccati settled after %d rounds; K = %.2f %.2f %.2f %.2f\n", rounds, K[0], K[1], K[2], K[3]);
    double settle = growth_rate(Ad - Bd * K, 0.01);
    std::printf("LQR: a disturbance shrinks as e^(%.3f t): it halves every %.3f s\n\n", settle,
                std::log(2.0) / -settle);

    std::printf("from 5 deg, 10 s   worst tilt  most force  furthest   at 10 s: tilt   x (m)   speed (m/s)\n");
    for (Control c : {Control::TiltPD, Control::LQR}) {
        Run r = simulate(b, c, K, 5 * deg, 0, 10);
        std::printf("%-17s %8.2f deg %9.2f N %7.3f m %10.3f deg %7.3f %9.3f\n", c == Control::TiltPD ? "PD on tilt" : "LQR",
                    r.worst_tilt / deg, r.most_force, r.furthest, tidy(r.end.tilt / deg), tidy(r.end.x),
                    tidy(r.end.speed));
    }

    std::printf("\nbiggest shove survived (N for 0.1 s):");
    for (Control c : {Control::TiltPD, Control::LQR}) {
        double lo = 0, hi = 100;
        for (int n = 0; n < 30; ++n) {
            double mid = (lo + hi) / 2;
            (simulate(b, c, K, 0, mid, 10).fell_at < 0 ? lo : hi) = mid;
        }
        std::printf("  %s %.2f", c == Control::TiltPD ? "PD on tilt" : "LQR", lo);
    }
    std::printf("\n");
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 balance.cpp -o balance
./balance
```

```output
near upright: d/dt (x, speed, tilt, rate) = A (x, speed, tilt, rate) + B force
     0.000    1.000    0.000    0.000      0.000
     0.000   -0.133   -9.810    0.000      1.333
     0.000    0.000    0.000    1.000      0.000
     0.000    0.500   73.575    0.000     -5.000
a small tilt grows as e^(8.545 t): it doubles every 0.081 s
left alone, from 1 deg: on the floor after 0.658 s, the base rolled -0.130 m

PD on tilt: a disturbance grows as e^(0.044 t)
LQR: Riccati settled after 751 rounds; K = -39.23 -38.79 -201.90 -18.97
LQR: a disturbance shrinks as e^(-1.141 t): it halves every 0.608 s

from 5 deg, 10 s   worst tilt  most force  furthest   at 10 s: tilt   x (m)   speed (m/s)
PD on tilt            5.00 deg      3.49 N   1.594 m      0.043 deg   1.594     0.191
LQR                   5.00 deg     10.00 N   0.035 m      0.000 deg   0.000     0.000

biggest shove survived (N for 0.1 s):  PD on tilt 26.91  LQR 14.09
```

Read the rows. The first and third say the position changes at the speed and the tilt at the rate. The second: the base accelerates at 1.333 m/s² for each newton of force, and *backwards* at 9.81 m/s² per radian of tilt: as the body falls forward, it kicks the base back. The fourth is the fall: the body's angular acceleration is 73.575 times its tilt. Leave out everything else, and θ̈ = 73.575 θ: a tilt that makes itself grow faster the bigger it is. The solutions of that are e^(±√73.575 t) = e^(±8.58 t), one dying away and one growing. (A pendulum hanging *down* has a minus sign there, and swings instead.) Pushing the base forwards, −5.000 in `B`, tilts the body back: that is the only handle the motors have.

The numbers that say how a linear system's motions grow or shrink are the **eigenvalues** of `A`. Eigen's `EigenSolver` gives them as 0, −0.066, −8.611 and 8.545 per second. The program finds the one that matters without it (Eigen's general eigenvalue solvers make g++ print a false warning about uninitialised memory at `-O2`). Start from any small tilt and step the linear model forward: whatever shape the motion starts in, the fastest-growing part soon outgrows the rest, and from then on the whole state grows by the same factor every step. Measuring that factor is **power iteration**, and it gives e^(8.545 t). A tilt doubles every 0.081 s. From 1°, the real equations put the body on the floor in 0.658 s, while the base rolls 0.130 m backwards from under it.

`discretise` prepares for a controller that decides every 10 ms and holds its force in between. Over one such step the linear model's state goes from `s` to `Ad s + Bd u`, where `Ad = e^(A dt)`, the matrix exponential, worked out from its series `I + A dt + (A dt)²/2! + …` (twenty terms is far more than enough for so short a step), and `Bd` from a similar series. `growth_rate` steps with `Ad`.

## Lean into the fall: PD on the tilt

To catch a falling broom on your hand, you move your hand under it. The balancer can do the same: when the body leans forward, drive the base forward. That is a PD controller on the tilt, lesson 9.3's, with the tilt's target zero:

    F = 40 θ + 4 θ̇

Is 40 N per radian enough? Driving forward tips the body back by 5.000 rad/s² per newton, so 40 θ newtons tips it back by 200 θ, more than gravity's 73.575 θ. The tilt term wins, and the D term damps the swing. Started 5° forward, it is upright again in well under a second, never pushing more than 3.49 N.

But it never stops. After 10 s the base is 1.594 m away and still moving, at 0.191 m/s and getting faster, the body leaning 0.043° forward. Nothing in the controller knows where the robot is, or how fast it is going. A slight lean costs a slight push, and as long as the push matches the rolling loss, the controller is content to cruise. The program measures it: with PD on the tilt, a disturbance grows as e^(0.044 t), so slowly that the robot looks balanced for many seconds, but it is unstable all the same. A balancing robot that drifts across the room is no use.

## Watching everything: state feedback

The fix is to let the force depend on all four numbers:

    F = −K s = −(k₁ x + k₂ speed + k₃ tilt + k₄ rate)

This is **state feedback**: a controller that sees the whole state and has a gain for each part. (The minus sign is the convention in control books; the gains come out negative here, so each term pushes the way the robot needs.) Four gains are too many to tune by hand with confidence, because they interact: to bring the robot home, the position term must ask for movement, but moving tips the body, which the tilt term must catch.

## LQR: choosing gains by saying what matters

The **linear-quadratic regulator**, LQR, finds the gains from a statement of what you care about. You give a cost for being away from upright and home, and a cost for using force, and it finds the `K` that makes the total over all time as small as possible:

    J = Σ over every step of ( sᵀ Q s + R u² )

`Q` is a 4 by 4 matrix of weights on the state, here only on its diagonal: how much each number's square costs. `R` is the weight on the force. Only their sizes relative to each other matter. A good first choice is **Bryson's rule**: make each weight one over the largest value you would accept, squared. Here the robot may stray 0.2 m from home and lean 0.05 rad (2.9°), and should not need more than its 10 N. So `Q` is diag(1/0.2², 0, 1/0.05², 0) = diag(25, 0, 400, 0), and `R` = 1/10² = 0.01. The speeds get no weight of their own; they cannot stay large without the position or the tilt growing.

How can a program find the best gains for *all* time? Work backwards. Let `P` be the matrix for which the cost still to come, from state `s`, is `sᵀ P s`. With no time left, it is just `Q`. With one more step to go, the best force is the one balancing this step's cost against where it leaves the robot, which gives a new `P` and a gain `K`:

    K = (R + Bdᵀ P Bd)⁻¹ Bdᵀ P Ad
    P ← Q + Kᵀ R K + (Ad − Bd K)ᵀ P (Ad − Bd K)

Each round looks one step further ahead. Repeated until `P` stops changing, it gives the best gains for a future with no end. This is the **discrete Riccati equation**, and `lqr` in `balancer.hpp` does exactly this. Here it settles after 751 rounds, a look 7.5 s ahead, after which looking further changes nothing. (The equation is often written `P ← Q + Adᵀ P (Ad − Bd K)`, the same in exact arithmetic. That form loses the symmetry of `P` to rounding, and for this robot, whose position neither grows nor shrinks by itself, the errors grow: written in JavaScript for this lesson's demo, it ran away after about 300 rounds.)

The gains are K = (−39.23, −38.79, −201.90, −18.97), that is

    F = 39.23 x + 38.79 speed + 201.90 tilt + 18.97 rate

The tilt gain is five times PD's 40, and there are gains on the position and speed too. With them, every disturbance shrinks, as e^(−1.141 t), halving every 0.608 s. Started 5° forward, it uses its full 10 N at first, and after 10 s it is upright, at home and still, to the millimetre. The furthest it went from home was 0.035 m.

Look at the sign of the position gain. If the robot is 1 m ahead of home, the controller pushes it *further forward*, by 39.23 N worth. That looks wrong, but it is the only way back. To drive backwards, the body must first lean backwards, or it would fall forwards as the base pulled away beneath it. And the way to make it lean back is to drive forwards, briefly, under it. Only then does the tilt term take over and drive the robot home. A system that must first move the wrong way to go the right way is called **non-minimum phase**. You do it yourself when you start walking: before your first step forward, your weight shifts back for an instant. Task 6 sees it in numbers.

## Pushes and limits

The last line of the output shoves the robot from upright: a push at the body's centre for 0.1 s, made bigger by bisection (lesson 14.4's task) until the robot falls. PD on the tilt survives 26.91 N; LQR only 14.09 N. The controller that cannot hold its position survives more?

Yes, and the reason is a trade-off that LQR's weights make plain. After a shove forward, PD on the tilt lets the robot roll away with it, wherever that takes it. LQR also wants to come home, and coming home means braking and then reversing, each of which needs the body leaning the right way first, and that takes force the 10 N motors do not have to spare. Telling LQR it may stray 5 m instead of 0.2 m (task 2) lets it survive a 30.07 N shove, better than PD, and still come home in the end. LQR does not decide for you what matters; it does the best it can with what you said.

The motors' limit is the other hard edge. No controller can push more than 10 N, and the further the body leans, the more force it takes to catch it. Task 3 finds the biggest lean each limit can recover from.

::: scene balance
:::

The demo runs `balance.cpp`'s simulation on the page, with the gains worked out by the same Riccati iteration. Try PD on the tilt and watch the position graph; give LQR a 20 N shove with each of the four "how far it may stray" settings; start it at 30°.

## Measuring the tilt

The simulation so far gave the controller the true tilt. A real robot has to measure it, with an **IMU**, a gyro and an accelerometer on one small chip (lesson 10.2), here mounted on the body at the axle. The wheels' encoders give the position and speed, and those are measured well. The sensors in the next program are realistic for a cheap IMU, read every 10 ms:

- the **gyro** measures the tilt's rate, with a bias of 0.01 rad/s (0.57°/s) and noise of 0.005 rad/s;
- the **accelerometer** measures the push that holds it up against gravity, 9.81 m/s² upward, plus whatever acceleration the base has, both along the body's own tilted axes, each with noise of 0.05 m/s². When the robot is still, the share of gravity along each axis gives the tilt: `atan2(−along, up)`.

Four ways to get the tilt are tried, each from upright with an 8 N shove at 0.5 s, for 20 s: the true tilt, for comparison; the accelerometer's tilt alone (with the gyro for the rate); the gyro's rate added up over time; and lesson 10.3's complementary filter, with its `alpha` of 0.98.

```cpp file sense.cpp
// The balancer measuring its own tilt, with a gyro and an accelerometer that are not perfect.
#include <cstdio>
#include <random>
#include "balancer.hpp"

const double pi = 3.141592653589793, deg = pi / 180.0;
double tidy(double x) { return std::abs(x) < 0.0005 ? 0.0 : x; }   // no "-0.000"

// mt19937's numbers are the same everywhere; turn them into doubles by hand (lesson 14.5).
struct Random {
    std::mt19937 engine;
    explicit Random(unsigned seed) : engine(seed) {}
    double uniform() { return engine() / 4294967296.0; }   // 2³²
    double gaussian() {                                     // Box-Muller (lesson 14.6)
        double u1 = 1.0 - uniform(), u2 = uniform();
        return std::sqrt(-2 * std::log(u1)) * std::cos(2 * pi * u2);
    }
};

enum class Tilt { True, Accelerometer, Gyro, Complementary };
const char* name(Tilt t) {
    return t == Tilt::True ? "the true tilt" : t == Tilt::Accelerometer ? "accelerometer"
         : t == Tilt::Gyro ? "gyro, added up" : "complementary";
}

int main() {
    Balancer b;
    Mat4 A, Ad;
    Vec4 B, Bd;
    linear_model(b, A, B);
    discretise(A, B, 0.01, Ad, Bd);
    Mat4 Q = Vec4(1 / (0.2 * 0.2), 0, 1 / (0.05 * 0.05), 0).asDiagonal();
    Eigen::RowVector4d K = lqr(Ad, Bd, Q, 1 / (10.0 * 10.0));

    const double gyro_bias = 0.01, gyro_noise = 0.005;   // rad/s
    const double accel_noise = 0.05;                     // m/s², on each axis
    const double alpha = 0.98;   // the complementary filter's share for the gyro (lesson 10.3)

    std::printf("20 s, shoved at 0.5 s      worst tilt   x at 20 s   worst x   force wobble   estimate's error\n");
    for (Tilt how : {Tilt::True, Tilt::Accelerometer, Tilt::Gyro, Tilt::Complementary}) {
        Random rnd(1);
        State s;
        double force = 0, last_force = 0, base_accel = 0, estimate = 0;
        double worst_tilt = 0, worst_x = 0, wobble = 0, error2 = 0, fell_at = -1;
        int decisions = 0;
        for (int k = 0; k < 20000; ++k) {
            if (k % 10 == 0) {
                // the sensors, on the body at the axle. The gyro measures the tilt's rate. The
                // accelerometer measures gravity's pull upward plus the base's acceleration, in
                // the body's own frame: tilted, so gravity's share along each axis tells the tilt.
                double gyro = s.rate + gyro_bias + gyro_noise * rnd.gaussian();
                double c = std::cos(s.tilt), sn = std::sin(s.tilt);
                double along = base_accel * c - b.g * sn + accel_noise * rnd.gaussian();
                double up = base_accel * sn + b.g * c + accel_noise * rnd.gaussian();
                double from_accel = std::atan2(-along, up);
                if (how == Tilt::True) estimate = s.tilt;
                if (how == Tilt::Accelerometer) estimate = from_accel;
                if (how == Tilt::Gyro) estimate += gyro * 0.01;
                if (how == Tilt::Complementary)
                    estimate = alpha * (estimate + gyro * 0.01) + (1 - alpha) * from_accel;   // lesson 10.3
                double rate = how == Tilt::True ? s.rate : gyro;
                // the wheels' encoders give the position and speed: those are measured well
                force = std::clamp(-K.dot(Vec4(s.x, s.speed, estimate, rate)), -b.most_force, b.most_force);
                if (k > 0) wobble += (force - last_force) * (force - last_force);
                last_force = force;
                error2 += (estimate - s.tilt) * (estimate - s.tilt);
                ++decisions;
            }
            double before = s.speed, push = (k >= 500 && k < 600) ? 8.0 : 0.0;   // 8 N for 0.1 s
            s = step(b, s, force, push, 0.001);
            base_accel = (s.speed - before) / 0.001;
            worst_tilt = std::max(worst_tilt, std::abs(s.tilt));
            worst_x = std::max(worst_x, std::abs(s.x));
            if (std::abs(s.tilt) > 90 * deg) { fell_at = (k + 1) * 0.001; break; }
        }
        if (fell_at > 0) {
            std::printf("%-20s fell over after %.2f s\n", name(how), fell_at);
            continue;
        }
        std::printf("%-20s %8.2f deg %9.3f m %7.3f m %10.2f N %12.2f deg\n", name(how), worst_tilt / deg, tidy(s.x),
                    worst_x, std::sqrt(wobble / decisions), std::sqrt(error2 / decisions) / deg);
    }
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 sense.cpp -o sense
./sense
```

```output
20 s, shoved at 0.5 s      worst tilt   x at 20 s   worst x   force wobble   estimate's error
the true tilt           10.32 deg     0.000 m   0.278 m       0.23 N         0.00 deg
accelerometer        fell over after 0.73 s
gyro, added up          10.25 deg    -0.991 m   0.991 m       0.29 N         6.68 deg
complementary           10.59 deg    -0.028 m   0.408 m       0.30 N         2.31 deg
```

**The accelerometer alone** puts the robot on the floor in 0.73 s, just after the shove; without the shove it falls almost as soon, at 0.70 s. Lesson 10.2 warned of the reason: it cannot tell gravity from acceleration, and a balancing robot accelerates all the time. When the body leans forward, the controller drives the base forward; the accelerometer feels that acceleration as a lean *backwards*, and reports less tilt than there is. The controller's answer to every lean cancels much of itself out, and what is left is too weak to stand.

**The gyro, added up**, does not care about acceleration, so the robot stays up. But the bias adds 0.01 rad to the estimate every second, without end: after 20 s the estimate is 11° out. The robot cannot stay still leaning, so it holds the true tilt near zero and moves instead, to where the position term cancels the false tilt: 201.90 / 39.23 = 5.15 m back for every radian of error, 9 cm per degree. It was 0.991 m from home at 20 s, and still going.

**The complementary filter** takes the gyro's quick changes and lets the accelerometer pull the long-term level back, 2% each tick. It stays up and ends 0.028 m from home. It is not perfect: during the shove the base accelerates hard, the accelerometer is fooled, and 2% of that gets in, so the estimate is 2.31° out over the run (as a root mean square) and the robot strays to 0.408 m against 0.278 m with the true tilt. Task 5 tunes `alpha`. A Kalman filter (lessons 10.4 and 10.5) does this properly, with a model of the robot's own acceleration; LQR with a Kalman filter in front of it has a name of its own, **LQG**.

## Standing on legs

You are an inverted pendulum. Your weight is about a metre above your ankles, and you stand by small, constant corrections, mostly with the muscles of your ankles: push with the toes and your body tips back; push with the heels and it tips forwards. That is the balancer's base pushing under its body, with the floor's grip instead of wheels. Your inner ear is your gyro and accelerometer, and your eyes and the soles of your feet add more.

Ankles can only push so hard, as the balancer's motors could only give 10 N. Shoved harder, you bend at the hips; harder again, you take a step, and put your foot where your falling body will be. Walking and running robots do the same. Lesson 15.2 takes the inverted pendulum to four legs and to stepping: how legs take turns, when a robot can stand on three of them without any balancing at all, and where to put a foot to catch a fall.

## On a real balancer

The balance loop runs on a microcontroller beside the motors, a hundred to a thousand times a second, below anything like ROS 2. ROS 2, where there is one, sends it speed commands, and it balances while following them (task 6). The gains come from the model, so the model's numbers must be measured: weigh the parts, find the body's centre of mass by balancing it on an edge, measure the wheels. Check every sign before closing the loop: hold the robot, tilt it forward by hand and watch that the measured tilt goes positive and the motors try to drive forward. A sign wrong anywhere turns a controller into a launcher.

LQR treats the 10 N limit as something to stay away from, not something it plans with. **Model predictive control**, MPC, solves an optimisation every few milliseconds over a short look ahead, with the limits written in. Legged robots that run and jump balance that way.

::: warn Common mistakes at this stage
- **Controlling only the tilt.** It looks balanced for a while, then drives off: the position and speed must be in the state.
- **Gains for one rate run at another.** `Ad` and `Bd` depend on how often the controller runs. Gains designed for 100 Hz run every 100 ms put the robot on the floor in 0.546 s (task 4).
- **Trusting the accelerometer on a robot that accelerates.** It is only a tilt sensor while the robot moves at a steady speed.
- **A sign wrong.** In the sensor, the motor or the gains. Test each one by hand with the motors off.
- **Weights in different units.** Bryson's rule works because every weight is one over a squared value in the units the code uses: metres and radians, not centimetres and degrees.
:::

## Tasks

::: task 2 Brooms and pencils
A broom balances on your hand far more easily than a pencil. Give the body its centre at 0.1, 0.4 and 0.8 m (a rod twice as long, so `inertia` = `body × (2 centre)² / 12`) and find how fast a small tilt grows, and how long the uncontrolled fall from 1° takes.

::: solution
```text
centre 0.1 m: grows as e^(12.097 t), doubles every 0.057 s, on the floor after 0.465 s
centre 0.2 m: grows as e^(8.545 t), doubles every 0.081 s, on the floor after 0.658 s
centre 0.4 m: grows as e^(6.032 t), doubles every 0.115 s, on the floor after 0.931 s
centre 0.8 m: grows as e^(4.256 t), doubles every 0.163 s, on the floor after 1.319 s
```
Each doubling of the height makes the growth about √2 times slower (for a rod, the growth rate goes with `√(g / l)`). A taller robot falls more slowly, so its controller has more time to act: the reason a broom is easy and a pencil is not, and a reason tall balancing robots are easier than short ones.
:::
:::

::: task 3 How much does home matter?
Design LQR with "may stray" of 0.05, 1 and 5 m instead of 0.2 m. For each, print the gains, find the biggest shove it survives, and how far it goes from home when started at 5°.

::: solution
```text
may stray 0.05 m: K = -154.42 -87.53 -257.52 -32.47, biggest shove 6.58 N, furthest from 5° 0.038 m
may stray 0.20 m: K = -39.23 -38.79 -201.90 -18.97, biggest shove 14.09 N, furthest from 5° 0.035 m
may stray 1.00 m: K = -7.90 -16.59 -183.48 -12.83, biggest shove 24.91 N, furthest from 5° 0.048 m
may stray 5.00 m: K = -1.58 -7.35 -177.64 -10.28, biggest shove 30.07 N, furthest from 5° 0.083 m
```
Holding a position tightly costs balance. With 5 m allowed, it survives more than PD on the tilt (26.91 N) and still comes home, slowly. A robot standing at a counter wants a small value; one that must not fall when bumped, a large one. Some balancers switch between them.
:::
:::

::: task 3 Weaker and stronger motors
Find, by bisection, the biggest starting tilt LQR (0.2 m) recovers from, and the biggest shove it survives, with motors giving 2.5, 5, 10 and 20 N. Design the gains with the same `R` each time.

::: solution
```text
limit  2.5 N: biggest starting tilt  7.28°, biggest shove  3.77 N
limit  5.0 N: biggest starting tilt 14.06°, biggest shove  7.43 N
limit 10.0 N: biggest starting tilt 25.69°, biggest shove 14.09 N
limit 20.0 N: biggest starting tilt 40.36°, biggest shove 24.21 N
```
Twice the force, about twice the tilt and twice the shove at first, then less than twice: the further the body leans, the less a push on the base turns it (the cos θ in the equations), so each extra newton buys less. The limit is the hardest edge a balancer has: within it a good controller recovers, beyond it nothing can.
:::
:::

::: task 3 Slower controllers
Run the controller every 20, 50 and 100 ms instead of every 10, with gains designed for each rate (discretise with that `dt`). Then run the 100 Hz gains at those rates.

::: solution
```text
every  10 ms: K = -39.23 -38.79 -201.90 -18.97, biggest shove 14.09 N
every  20 ms: K = -30.87 -30.73 -163.77 -15.87, biggest shove 13.36 N
every  50 ms: K = -15.59 -15.90 -93.25 -9.86, biggest shove 11.57 N
every 100 ms: K = -5.91 -6.34 -47.11 -5.48, biggest shove 9.66 N
```
Designed for its rate, LQR holds the robot up even deciding only ten times a second, although a tilt doubles every 81 ms: it knows each force will be held for the whole step and plans for it. The 100 Hz gains, run every 20 or 50 ms, also hold; run every 100 ms they put it on the floor after 0.546 s. In practice, faster is better: a real model is not exact, sensors are noisy, and every millisecond between measuring and acting is time the body spends falling unwatched.
:::
:::

::: task 3 Tuning the filter
Run `sense.cpp` with `alpha` 0.9, 0.95, 0.99, 0.995 and 0.999.

::: solution
`0.9`: on the floor after 1.63 s. `0.95`: after 2.51 s. `0.99`: worst tilt 8.46°, 0.059 m from home at 20 s, worst 0.327 m, estimate 1.00° out on average. `0.995`: 0.110 m, worst 0.292 m, 1.19°. `0.999`: 0.447 m and still drifting, 3.62°. Too small an `alpha` lets too much of the fooled accelerometer in, and it falls as the accelerometer alone did, only later. Too large, and the gyro's bias wins: at 0.999 the filter's time constant is 10 s (lesson 10.3's `alpha × dt / (1 − alpha)`), and the robot drifts as with the gyro alone. 0.99, with a time constant of 1 s, is best for these sensors.
:::
:::

::: task 4 Driving
Make the robot drive: from 1 s, give the controller the state relative to a point moving at speed `v`, that is `(x − v (t − 1), speed − v, tilt, rate)`. Try 0.3, 1 and 2 m/s. Where does it go first? Then ramp the speed up to 2 m/s at 1 m/s² instead of jumping to it.

::: solution
`0.3 m/s`: it first rolls 0.0165 m *backwards*, leans to 3.90°, then follows the moving point to within a millimetre. `1 m/s`: back 0.0567 m, worst tilt 14.00°. `2 m/s` at once: it falls, at 1.40 s. Ramped at 1 m/s² to 2 m/s: back 0.0085 m, worst tilt 7.12°, and at 10 s it is within 5 mm of the moving point at 2.000 m/s, upright. To accelerate at `a`, the body must lean by about `atan(a / g)`, 5.8° for 1 m/s², to keep from falling backwards, and to lean forward it must first roll back: non-minimum phase, in numbers. A sudden jump in the wanted speed asks for a lean it cannot reach in time; a ramp, lesson 14.3's trapezoid, does not.
:::
:::

## Check yourself

::: check
Q: Near upright, the balancer's body has θ̈ = 73.575 θ. What does that say?
* A small tilt grows faster the bigger it is, as e^(8.58 t): upright is unstable
- The body swings back and forth 73.575 times a second
- The tilt grows by 73.575 degrees a second
Why: A pendulum hanging down has a minus sign there and swings; standing up, it falls.

Q: A PD controller on the tilt alone keeps the body upright. What goes wrong?
* Nothing controls the position or speed, so it drifts off and keeps going
- It falls over after a few seconds
- It oscillates for ever
Why: A slight lean pays for a slight push, and the controller is content to cruise.

Q: What do Q and R say in LQR?
* How much being away from upright and home costs, against how much using force costs
- The gains themselves
- The robot's masses
Why: LQR finds the gains from them; Bryson's rule is a first choice.

Q: Why does a balancing robot roll backwards a little before driving forwards?
* To lean its body forward first, so it does not fall backwards as it accelerates
- Its motors run backwards at first
- The controller's gains are wrong
Why: It is non-minimum phase: the way there starts in the wrong direction.

Q: Why does the accelerometer alone make the balancer fall?
* It feels the base's own acceleration as tilt the other way, so it cancels the controller's response
- It drifts like the gyro
- It is too slow
Why: An accelerometer is only a tilt sensor while the robot is not accelerating.
:::

## Key terms

| Term | Meaning |
|---|---|
| Inverted pendulum | A mass balanced above the point it pivots on; it falls unless controlled. |
| Cart and pole | An inverted pendulum on a base that can be pushed along: the standard first problem in balance. |
| Linearise | Replace a model by its straight-line version near one state, valid for small changes. |
| Eigenvalue | A rate at which a linear system's motions grow (positive) or shrink (negative). |
| Power iteration | Finding the fastest-growing motion by stepping a linear system many times. |
| Matrix exponential | e^(A dt): how a linear system's state changes over a step of length dt. |
| State feedback | A control law with a gain on every part of the state: u = −K s. |
| LQR | Linear-quadratic regulator: the state feedback that minimises the sum of sᵀ Q s + R u². |
| Riccati equation | The backward recursion for the cost still to come, whose fixed point gives LQR's gains. |
| Bryson's rule | A first choice of weights: one over each largest acceptable value, squared. |
| Non-minimum phase | Having to move the wrong way first to go the right way. |
| IMU | Inertial measurement unit: a gyro and an accelerometer together. |
| LQG | LQR with a Kalman filter estimating the state it feeds back. |
| MPC | Model predictive control: an optimisation over a short look ahead, solved again and again, with limits written in. |
