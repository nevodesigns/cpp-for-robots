title: Gaits
minutes: 80
robot: Lesson 15.1's balancer had to balance every moment, because it stood on a line: two wheels, side by side. A robot with four legs can do better. With three feet on the ground it stands on a triangle, and if its weight is over that triangle it can stop and stay standing, motors and all, without any balancing. But it has to lift its feet to walk, and every foot lifted changes the triangle. This lesson plans the feet of a four-legged robot through the four classic gaits, finds out which of them it could freeze in at any moment without falling, and why the faster gaits cannot. Then it turns to how fast robots, and animals, really move: by falling and catching themselves, with the next foot put down in just the right place.
can:
  - describe a gait by its cycle time, its duty factor and each leg's phase, and draw its footfall diagram
  - plan each foot's path through stance and swing, and turn it into hip and knee angles with lesson 8.4's inverse kinematics
  - work out the support polygon and the static stability margin, and say which gaits are statically stable
  - explain why trotting, pacing and bounding need balance, and why a faster walk needs longer strides or quicker steps
  - model a walker as a linear inverted pendulum, find its capture point, and choose where to step to stop or to keep a speed
---

## Before you start

::: check
Q: In lesson 8.4, how many ways can a two-link arm reach a point within its reach?
* Two: elbow one way or the other
- One
- Infinitely many
Why: Each leg here is a two-link arm hanging down, and the program picks the knee behind.

Q: In lesson 15.1, what made the balancer fall when left alone?
* Its centre of mass was above the point it stood on, so a small tilt grew
- Its motors pushed it over
- Friction
Why: A walking robot's body is the same kind of pendulum, standing on whichever feet are down.

Q: What is the convex hull of a set of points?
* The smallest convex shape that contains all of them, like a rubber band stretched around them
- The points furthest from the middle
- The average of the points
Why: The feet on the ground support the robot only within their hull.
:::

## A four-legged robot

The robot of this lesson is the size of a large dog. Its body is 0.62 m long; its four hips are 0.50 m apart from front to back and 0.24 m apart from side to side, 0.30 m above the floor. Each leg is two links of 0.20 m, a thigh and a shin, with a motor at the hip and one at the knee, both turning in the leg's own upright plane (real quadrupeds have a third, at the hip, to swing the leg sideways; this one walks straight ahead and does not need it). The body's centre of mass is in its middle, and the legs are light enough to leave out of it.

The legs are named by side and end: **LF** left front, **RF** right front, **LH** left hind, **RH** right hind.

## A gait is a timetable

Every leg does the same thing over and over: it pushes the body along from the ground, in **stance**, then lifts and swings forward to start again, in **swing**. A **gait** is the timetable that says when each leg does which, and three kinds of number describe it:

- the **cycle time**, or **period**: how long one full repeat takes;
- the **duty factor**: the share of the cycle each foot spends on the ground. Above 0.5, there are moments with more feet down than up; below 0.5, moments with every foot in the air;
- each leg's **phase**: when in the cycle its stance begins, as a fraction from 0 to 1.

Four timetables cover most four-legged movement:

| Gait | Duty | LF | RF | LH | RH | What happens |
|---|---|---|---|---|---|---|
| walk | 0.75 or more | 0.25 | 0.75 | 0 | 0.5 | one leg at a time: LH, LF, RH, RF |
| trot | 0.5 | 0 | 0.5 | 0.5 | 0 | diagonal pairs together |
| pace | 0.5 | 0 | 0.5 | 0 | 0.5 | the two legs on each side together |
| bound | 0.5 | 0 | 0 | 0.5 | 0.5 | front pair, then hind pair |

A horse walks and trots, a camel paces, a hare bounds, and a quadruped robot can do any of them. The walk's order, each hind leg followed by the front leg on the same side, is called the **lateral sequence**; it is not chosen at random, as the program shows.

How a foot moves is the same for every gait. In stance, it must stay still on the ground while the body moves over it at the body's speed. In the body's frame, then, it slides backwards in a straight line at that speed, from half a **stride** in front of its hip to half a stride behind. The stride is how far the body travels during one stance: speed × duty × period. In swing, it rises along a smooth arc, 0.06 m at the top, and comes down half a stride ahead again. The swing must cover the whole stride in the rest of the cycle, the share `1 − duty`, which is why a high duty factor makes the swing fast.

## Standing on three legs

Freeze the robot at any moment, with its motors holding every joint. Will it stay standing? Only if its centre of mass is above the area its feet support: the **support polygon**, the convex hull of the feet on the ground. If it is inside, the robot is **statically stable**: it can stop, and its weight presses down within its feet. If it is outside, gravity tips it over an edge of that polygon, as 15.1's balancer tipped over its axle.

How far inside matters too, because a robot whose centre is a millimetre inside an edge falls at the slightest push. The **static stability margin** is the shortest distance from the centre of mass to any edge of the polygon, negative if it is outside. With two feet down the polygon is only a line, and the margin is minus the distance to that line: at best zero, standing on a knife edge.

```cpp file quadruped.hpp
// A four-legged robot: where its feet go in each gait, and whether it can stand on them.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <string>
#include <vector>

constexpr double pi = 3.141592653589793;

struct Point { double x, y; };

// The robot, seen in its body's frame: x forward, y to the left, z up, the origin on the floor
// below the centre of the body, which is where its centre of mass is.
struct Quadruped {
    double half_length = 0.25;   // m: from the centre to the front and back hips
    double half_width = 0.12;    // m: from the centre to the left and right hips
    double height = 0.30;        // m: the hips above the floor
    double thigh = 0.20, shin = 0.20;
    double lift = 0.06;          // m: how high a foot rises while it swings forward
};

// Legs in the order left front, right front, left hind, right hind.
const char* leg_names[4] = {"LF", "RF", "LH", "RH"};
Point hip(const Quadruped& q, int leg) {
    return {leg < 2 ? q.half_length : -q.half_length, leg % 2 == 0 ? q.half_width : -q.half_width};
}

// A gait: how long one cycle takes, the share of it each foot spends on the ground (the duty
// factor), and when in the cycle each leg's turn on the ground begins (its phase, 0 to 1).
struct Gait {
    std::string name;
    double period, duty;
    std::array<double, 4> phase;
};

// Where a foot is, relative to its hip's spot on the floor, a fraction u of the way through its
// own cycle, with the body moving forward at speed. On the ground (u < duty) it moves back in a
// straight line at the body's speed, so in the world it stays still; in the air it swings
// forward again along a smooth arc. The stride, how far the body moves in one stance, is
// speed × duty × period.
struct Foot { double x, z; bool down; };
Foot foot(const Quadruped& q, const Gait& g, double speed, double u) {
    double stride = speed * g.duty * g.period;
    if (u < g.duty) return {stride / 2 - stride * u / g.duty, 0.0, true};
    double s = (u - g.duty) / (1 - g.duty);                   // 0 to 1 through the swing
    double along = (1 - std::cos(pi * s)) / 2;                // starts and ends gently
    return {-stride / 2 + stride * along, q.lift * std::sin(pi * s), false};
}
double leg_phase(const Gait& g, int leg, double t) {
    double u = t / g.period - g.phase[leg];
    return u - std::floor(u);
}

// The convex hull of the feet on the ground, anticlockwise (Andrew's monotone chain).
std::vector<Point> hull(std::vector<Point> p) {
    std::sort(p.begin(), p.end(), [](Point a, Point b) { return a.x < b.x || (a.x == b.x && a.y < b.y); });
    auto cross = [](Point o, Point a, Point b) { return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); };
    std::vector<Point> h;
    for (int pass = 0; pass < 2; ++pass) {
        std::size_t start = h.size();
        for (const Point& pt : p) {
            while (h.size() >= start + 2 && cross(h[h.size() - 2], h.back(), pt) <= 0) h.pop_back();
            h.push_back(pt);
        }
        h.pop_back();
        std::reverse(p.begin(), p.end());
    }
    return h;
}

// The static stability margin: how far the centre of mass, c, is inside the support polygon,
// the hull of the feet on the ground: the shortest distance to any of its edges, negative if c
// is outside. With fewer than three feet down there is no polygon, and the robot can only stand
// still by balancing: the margin is then minus the distance to the line (or point) of support.
double margin(const std::vector<Point>& feet, Point c) {
    auto to_segment = [](Point a, Point b, Point p) {
        double dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
        double t = L2 > 0 ? std::clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / L2, 0.0, 1.0) : 0.0;
        return std::hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    };
    if (feet.empty()) return -1e9;
    std::vector<Point> h = feet.size() >= 3 ? hull(feet) : feet;
    if (h.size() < 3) return h.size() == 1 ? -std::hypot(c.x - h[0].x, c.y - h[0].y) : -to_segment(h[0], h[1], c);
    double best = 1e9;
    bool inside = true;
    for (std::size_t i = 0; i < h.size(); ++i) {
        Point a = h[i], b = h[(i + 1) % h.size()];
        if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0) inside = false;   // right of an edge
        best = std::min(best, to_segment(a, b, c));
    }
    return inside ? best : -best;
}

// The leg's two joints for a foot at (x, z) from its hip, in the leg's own upright plane
// (lesson 8.4's two-link arm, hanging down): the hip's angle from straight down, positive
// swinging the leg forward, and the knee's bend, with the knee behind the line from hip to foot.
struct LegAngles { double hip, knee; bool reachable; };
LegAngles leg_ik(const Quadruped& q, double x, double z) {
    double d = std::hypot(x, z), a = q.thigh, b = q.shin;
    double c = (d * d - a * a - b * b) / (2 * a * b);
    if (c > 1 || c < -1) return {0, 0, false};
    double knee = std::acos(c);
    double hip = std::atan2(x, -z) - std::atan2(b * std::sin(knee), a + b * std::cos(knee));
    return {hip, knee, true};
}
```

`foot` gives where each foot is, relative to its hip, at any moment of its own cycle; `leg_phase` turns the time into that moment. `hull` is **Andrew's monotone chain**: sort the points along x, then walk along them twice, once for the lower edge and once for the upper, dropping any point that would make a turn the wrong way. `margin` finds the distance to every edge and whether the point is on the inner side of all of them. `leg_ik` is lesson 8.4's two-link inverse kinematics, for a leg hanging down: the law of cosines gives the knee's bend, then the hip's angle is the direction to the foot less the angle the bent knee adds.

The program runs one cycle of each gait at a speed that suits it, in 1000 steps: which feet are down, the margin, and how fast the hips and knees turn. It checks the leg angles by forward kinematics too, putting the foot back where the angles say and measuring how far that is from where it should be.

```cpp file gait.cpp
// Four gaits, followed through one cycle: which feet are down, whether the robot could stand
// still on them, and how fast its joints must turn.
#include <cstdio>
#include "quadruped.hpp"

int main() {
    Quadruped q;
    struct Case { Gait gait; double speed; };
    //                         period duty   LF    RF    LH    RH
    const Case cases[] = {{{"walk",  1.2, 0.75, {0.25, 0.75, 0.0,  0.5}},  0.2},
                          {{"walk",  1.2, 0.85, {0.25, 0.75, 0.0,  0.5}},  0.2},
                          {{"trot",  0.5, 0.5,  {0.0,  0.5,  0.5,  0.0}},  0.5},
                          {{"pace",  0.5, 0.5,  {0.0,  0.5,  0.0,  0.5}},  0.5},
                          {{"bound", 0.4, 0.5,  {0.0,  0.0,  0.5,  0.5}},  0.8}};

    std::printf("gait   duty   speed   stride  feet down  statically stable  worst margin  fastest hip  fastest knee  IK error\n");
    for (const Case& c : cases) {
        const Gait& g = c.gait;
        const int N = 1000;
        double dt = g.period / N, worst = 1e9, fastest_hip = 0, fastest_knee = 0, fk_error = 0;
        int stable = 0, fewest = 4, most = 0;
        LegAngles before[4];
        for (int k = 0; k <= N; ++k) {
            double t = k * dt;
            std::vector<Point> down;
            for (int leg = 0; leg < 4; ++leg) {
                Foot f = foot(q, g, c.speed, leg_phase(g, leg, t));
                Point h = hip(q, leg);
                if (f.down) down.push_back({h.x + f.x, h.y});
                LegAngles a = leg_ik(q, f.x, f.z - q.height);
                // forward kinematics, to check the angles put the foot where it was asked to go
                double fx = q.thigh * std::sin(a.hip) + q.shin * std::sin(a.hip + a.knee);
                double fz = -q.thigh * std::cos(a.hip) - q.shin * std::cos(a.hip + a.knee);
                fk_error = std::max(fk_error, std::hypot(fx - f.x, fz - (f.z - q.height)));
                if (k > 0) {
                    fastest_hip = std::max(fastest_hip, std::abs(a.hip - before[leg].hip) / dt);
                    fastest_knee = std::max(fastest_knee, std::abs(a.knee - before[leg].knee) / dt);
                }
                before[leg] = a;
            }
            if (k == N) break;   // t = period is t = 0 again: count it once
            int n = int(down.size());
            fewest = std::min(fewest, n);
            most = std::max(most, n);
            double m = margin(down, {0, 0});
            if (std::abs(m) < 1e-9) m = 0;   // on the edge, to rounding: not stable either way
            worst = std::min(worst, m);
            if (m > 0) ++stable;
        }
        std::printf("%-6s %4.2f %4.1f m/s %5.3f m   %d to %d %13.1f%% %11.1f cm %8.2f rad/s %8.2f rad/s %6.3f mm\n",
                    g.name.c_str(), g.duty, c.speed, c.speed * g.duty * g.period, fewest, most, 100.0 * stable / N,
                    worst * 100, fastest_hip, fastest_knee, fk_error * 1000);
    }
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra gait.cpp -o gait
./gait
```

```output
gait   duty   speed   stride  feet down  statically stable  worst margin  fastest hip  fastest knee  IK error
walk   0.75  0.2 m/s 0.180 m   3 to 3          99.8%         0.0 cm     4.50 rad/s     4.90 rad/s  0.000 mm
walk   0.85  0.2 m/s 0.204 m   3 to 4         100.0%         0.6 cm     8.40 rad/s     8.40 rad/s  0.000 mm
trot   0.50  0.5 m/s 0.125 m   2 to 2           0.0%        -2.7 cm     3.98 rad/s     5.74 rad/s  0.000 mm
pace   0.50  0.5 m/s 0.125 m   2 to 2           0.0%       -12.0 cm     3.98 rad/s     5.74 rad/s  0.000 mm
bound  0.50  0.8 m/s 0.160 m   2 to 2           0.0%       -33.0 cm     6.09 rad/s     7.24 rad/s  0.000 mm
```

**The walk at duty 0.75** always has three feet down: as each foot lands, the next lifts. Its centre of mass is inside the triangle for 99.8% of the cycle, but its worst margin is 0.0 cm. At the two moments in each cycle when a front foot lands and the hind foot on the other side lifts, the centre of mass is exactly on the edge the two triangles share, the diagonal between the other two feet. Whatever the speed, the walk with duty 0.75 touches zero there. In between, the margin rises to 2.9 cm.

**The walk at duty 0.85** fixes that. The feet overlap: for a short time after each foot lands, before the next lifts, all four are down, and the change from one triangle to the next happens while the robot stands on all four. The worst margin is now 0.6 cm, and it is statically stable all the time. The price is speed: each foot has only 15% of the cycle to swing 0.204 m forward, and the joints must turn at 8.40 rad/s, against 4.50 and 4.90 at duty 0.75. Real walking robots also sway their bodies from side to side to keep their weight further inside each triangle (it needs the sideways hip joint this robot leaves out).

**The trot, the pace and the bound** have only two feet down at any time, so the support is a line and the margin is never positive. For the trot, the line is a diagonal, which passes as much as 2.7 cm from the centre of mass; for the pace it is one side, 12 cm away; for the bound, the front or hind pair, as much as 33 cm away. Frozen at any moment, each would fall. They work only because they are not frozen: before the body has time to fall far, the other pair lands and catches it. That is balance, as in 15.1, and it is the second half of this lesson.

The IK error, 0.000 mm, shows the angles put every foot where it was meant to go.

::: scene gait
:::

The demo walks the robot through each gait, slowed so the trot and bound can be followed. Filled feet are on the ground; the shaded shape is the support polygon, red when the centre of mass is outside it. The footfall diagram on the right is the gait's timetable: watch how the walk's bars overlap at duty 0.85 and not at 0.75, and how the trot's diagonal pairs swap. (The robot here moves exactly as planned. A real trotting robot would have to balance as the next section describes, or it would tip over its diagonal.)

## Falling and catching

A walk with duty 0.85 is slow: 0.2 m/s here. To go faster, a robot must give up static stability, and once it has, a different picture of it is more useful. Put all of its weight at its centre of mass, standing on one foot, or one pair of feet, as on a stiff, weightless stick. Then let the legs keep the body at a fixed height `h` as it moves, as walkers do roughly. That is the **linear inverted pendulum**. Its centre of mass `x` and its foot `p` obey

    ẍ = (g / h)(x − p)

the balancer's equation from 15.1 with the motors taken away: the body accelerates away from its foot, more the further it is. With `ω = √(g / h)`, which is 5.718 per second for the hip height of 0.30 m, the motion has an exact answer in cosh and sinh, so no simulation step is needed. The robot's only control is where it puts the next foot, and when.

Where should that be? Suppose the body is at `x` moving at `v`, and a foot goes down at `p`. If the body is to come to rest exactly above the foot, with nothing left over, there is exactly one place for it:

    p = x + v / ω

the **capture point**. Put the foot there, and the body slows as it climbs over the foot, and stops above it. Put it nearer, and the body tips on over it and needs another step; further, and the body falls back. The program tries three rules for where each foot goes, a new foot every 0.25 s:

```cpp file lipm.cpp
// Walking as falling and catching: a body on a stiff, massless leg, kept at one height, and
// three ways to choose where the next foot goes.
#include <cmath>
#include <cstdio>

const double g = 9.81, height = 0.30;           // the centre of mass, 0.30 m above the floor
const double w = std::sqrt(g / height);         // 1/s: how fast it falls
const double step_time = 0.25;                  // s: a new foot goes down every 0.25 s

double tidy(double x) { return std::abs(x) < 0.0005 ? 0.0 : x; }   // no "-0.000"

// While a foot is down at p, the body accelerates away from it: x'' = w² (x − p), the
// balancer's fall without its motors. That has an exact answer, from cosh and sinh.
void fall(double& x, double& v, double p, double t) {
    double x0 = x - p, c = std::cosh(w * t), s = std::sinh(w * t);
    x = p + x0 * c + v / w * s;
    v = x0 * w * s + v * c;
}

// The capture point: where to put the foot so the body comes to rest exactly above it.
double capture_point(double x, double v) { return x + v / w; }

enum class Rule { UnderBody, CapturePoint, KeepSpeed };

void walk(const char* title, Rule rule, double speed, double want, int shove_step, int steps) {
    std::printf("%s\n  step   foot at   step length   average speed   speed at the end   capture point ahead of foot\n", title);
    double x = 0, v = speed, last_foot = 0;
    for (int n = 1; n <= steps; ++n) {
        if (n == shove_step) v += 0.4;   // a shove from behind, just before this step
        double p = x;                                                // under the body
        if (rule == Rule::CapturePoint) p = capture_point(x, v);
        // to keep a speed: put the foot a fixed distance behind the capture point
        if (rule == Rule::KeepSpeed) p = capture_point(x, v) - want * step_time / (std::exp(w * step_time) - 1);
        double start = x;
        fall(x, v, p, step_time);
        std::printf("  %4d %8.3f m %10.3f m %10.3f m/s %13.3f m/s %16.3f m%s\n", n, tidy(p), n == 1 ? 0.0 : tidy(p - last_foot),
                    tidy((x - start) / step_time), tidy(v), tidy(capture_point(x, v) - p), n == shove_step ? "   (shoved)" : "");
        last_foot = p;
    }
}

int main() {
    std::printf("falls as e^(%.3f t); a foot every %.2f s\n\n", w, step_time);
    walk("moving at 0.5 m/s, the foot under the body each step:", Rule::UnderBody, 0.5, 0, 0, 4);
    walk("moving at 0.5 m/s, the foot on the capture point:", Rule::CapturePoint, 0.5, 0, 0, 3);
    walk("from standing, keeping 0.4 m/s, shoved at step 5:", Rule::KeepSpeed, 0.0, 0.4, 5, 8);
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra lipm.cpp -o lipm
./lipm
```

```output
falls as e^(5.718 t); a foot every 0.25 s

moving at 0.5 m/s, the foot under the body each step:
  step   foot at   step length   average speed   speed at the end   capture point ahead of foot
     1    0.000 m      0.000 m      0.689 m/s         1.104 m/s            0.365 m
     2    0.172 m      0.172 m      1.521 m/s         2.438 m/s            0.806 m
     3    0.552 m      0.380 m      3.358 m/s         5.384 m/s            1.781 m
     4    1.392 m      0.839 m      7.414 m/s        11.889 m/s            3.933 m
moving at 0.5 m/s, the foot on the capture point:
  step   foot at   step length   average speed   speed at the end   capture point ahead of foot
     1    0.087 m      0.000 m      0.266 m/s         0.120 m/s            0.000 m
     2    0.087 m      0.000 m      0.064 m/s         0.029 m/s            0.000 m
     3    0.087 m      0.000 m      0.015 m/s         0.007 m/s            0.000 m
from standing, keeping 0.4 m/s, shoved at step 5:
  step   foot at   step length   average speed   speed at the end   capture point ahead of foot
     1   -0.031 m      0.000 m      0.152 m/s         0.354 m/s            0.131 m
     2    0.069 m      0.100 m      0.341 m/s         0.439 m/s            0.131 m
     3    0.169 m      0.100 m      0.386 m/s         0.460 m/s            0.131 m
     4    0.269 m      0.100 m      0.397 m/s         0.464 m/s            0.131 m
     5    0.438 m      0.170 m      0.612 m/s         0.561 m/s            0.131 m   (shoved)
     6    0.538 m      0.100 m      0.451 m/s         0.489 m/s            0.131 m
     7    0.638 m      0.100 m      0.412 m/s         0.471 m/s            0.131 m
     8    0.738 m      0.100 m      0.403 m/s         0.467 m/s            0.131 m
```

**The foot under the body.** It feels as if it should be safe, but the body still moves at 0.5 m/s as the foot goes down, so it tips on over the foot and is moving faster when the next one lands: 2.21 times faster each step (`cosh(ωT)`), 11.9 m/s after four. No legs could keep up. Putting the foot where the body *is* loses; it must go where the body is *going*.

**The foot on the capture point,** 0.087 m ahead. The body slows from 0.5 to 0.120 m/s in the first step, then 0.029, 0.007: it has stopped over its one foot, and no second step is needed. The last column says why: the capture point stays exactly on the foot. A legged robot that is pushed works out its capture point and steps there, and humanoid robots measure their balance by how close it is to their feet.

**Keeping a speed.** To walk steadily, each foot goes a fixed distance behind the capture point, so the body has a little speed left over as it passes. For 0.4 m/s with a step every 0.25 s, the distance works out as `v T / (e^(ωT) − 1)`, 0.031 m. From standing, the first foot goes 0.031 m *behind* the body, to let it start to fall forwards (15.1's non-minimum phase again: to set off forwards, first let yourself tip). Then every step is exactly 0.100 m, 0.4 m/s, and the average speed settles towards 0.4. At step 5 a shove adds 0.4 m/s. The same rule simply takes one long step, 0.170 m, and the step after is back to 0.100 m: the capture point is always 0.131 m ahead of the foot at the end of each step, so the rule never loses track. Marc Raibert's hopping robots in the 1980s, and many legged robots since, place each foot by a rule of this kind: half the stance's travel ahead of the body, plus a correction for the speed's error.

For the trotting robot, the pendulum stands on a diagonal pair of feet instead of one, and the same rule, applied both forwards and sideways, says where to put the next pair. That is how trotting robots stay up.

## On real legged robots

Commercial quadrupeds trot at around 1 to 1.6 m/s, and humanoid robots walk at similar speeds, with controllers built from the pieces of this lesson and the last. A gait timetable decides when each foot lifts. A foot placement rule like the capture point's decides where it lands. And a balance controller decides the forces the feet on the ground must push with, to keep the body upright and moving as wanted: many solve a small optimisation for this hundreds of times a second, model predictive control (15.1), over a linear inverted pendulum or a model a little richer. Each leg's joints then make those forces, through lesson 14.4's `τ = Jᵀ F`: the leg is an arm, and the foot's force on the ground is the force at its tool. Contact sensing tells the controller when each foot has really landed, so a foot that meets the ground early or late does not upset the timetable.

Lesson 15.4 meets a different way of finding such controllers, by trying and scoring, which is how several recent quadrupeds learned to walk over rough ground in simulation before walking on it for real.

::: warn Common mistakes at this stage
- **A foot that slides in stance.** In the body's frame a stance foot must move backwards at exactly the body's speed, or it slips on the floor.
- **Phases in the wrong order.** The diagonal-sequence walk has the same duty and the same feet, and is never statically stable at duty 0.75 (task 2).
- **Strides longer than the legs.** Speed = stride / (duty × period): to go faster, the stride grows until the feet cannot reach (task 3).
- **Stepping where the body is.** The foot must go where the body will be: the capture point.
- **Counting a margin of zero as stable.** On the edge, the smallest push tips it over. The program treats a margin within a nanometre of zero as zero, so that rounding cannot call an edge "inside".
:::

## Tasks

::: task 2 More time on the ground
Run the walk with duty factors 0.8, 0.85 and 0.9. How do the worst margin and the joint speeds change?

::: solution
```text
walk, duty 0.80: stride 0.192 m, 3 to 4 feet down, worst margin 0.3 cm, fastest hip 5.96 rad/s, knee 6.20
walk, duty 0.85: stride 0.204 m, 3 to 4 feet down, worst margin 0.6 cm, fastest hip 8.40 rad/s, knee 8.40
walk, duty 0.90: stride 0.216 m, 3 to 4 feet down, worst margin 0.9 cm, fastest hip 13.28 rad/s, knee 12.85
```
More time on the ground buys a wider margin, a little at a time, and costs much faster swings: at duty 0.9 each foot has 0.12 s to swing 0.216 m forward. The duty factor trades stability against how fast the motors must be.
:::
:::

::: task 3 The other order
Swap the phases of the front legs, LF 0.75 and RF 0.25, so the order becomes LH, RF, RH, LF: each hind leg is followed by the front leg on the *other* side, the **diagonal sequence**. Run it at duty 0.75 and 0.85.

::: solution
```text
diagonal sequence, duty 0.75: 3 feet down, stable 0.0% of the time, worst margin -2.4 cm
diagonal sequence, duty 0.85: 3 to 4 feet down, stable 40.0% of the time, worst margin -1.9 cm
```
The same duty, the same stride, three feet down at every moment, and it is never statically stable at 0.75. The feet that hold the robot up while each one swings are caught at different points of their strides than in the lateral sequence, and the triangle they make passes on the wrong side of the centre of mass. The order of the legs is not a detail. Most four-legged animals walk in the lateral sequence; primates, which use the diagonal sequence, are the best-known exception.
:::
:::

::: task 3 A faster walk
Walk at duty 0.75 at 0.3, 0.4 and 0.6 m/s with the 1.2 s period. Check whether every foot position can be reached (`leg_ik`'s `reachable`). Then try 0.6 and 0.8 m/s with a 0.6 s period.

::: solution
`0.3 m/s`: stride 0.270 m, fastest hip 6.57 rad/s. `0.4 m/s`: stride 0.360 m, 8.73 rad/s. `0.6 m/s`: stride 0.540 m, and the feet cannot reach: with the hips 0.30 m up and legs 0.40 m long, a foot can be at most `√(0.4² − 0.3²)` = 0.265 m in front of or behind its hip, a stride of 0.529 m. (The joint speeds the program prints for that run, 645.63 rad/s at the hip, are nonsense: `leg_ik` returned zeros where it failed.) With a 0.6 s period, 0.6 m/s is a stride of 0.270 m with the hip at 13.14 rad/s, and 0.8 m/s is 0.360 m at 17.46 rad/s. A walk goes faster with longer strides until the legs run out, then with quicker steps until the motors do. At duty 0.75 the worst margin stays exactly 0.0 cm at every speed. Animals change gait instead, to a trot, which keeps the strides and the joint speeds reasonable by giving up static stability.
:::
:::

::: task 2 A taller walker
Work out ω, the capture point for 0.5 m/s, and how much faster the body goes each 0.25 s step with the foot under it, for a centre of mass at 0.3, 0.6 and 1.0 m.

::: solution
```text
height 0.3 m: ω 5.718 /s, capture point 0.087 m ahead, 2.208 times faster each step
height 0.6 m: ω 4.044 /s, capture point 0.124 m ahead, 1.556 times faster each step
height 1.0 m: ω 3.132 /s, capture point 0.160 m ahead, 1.323 times faster each step
```
A taller walker falls more slowly, as the taller balancer of 15.1's task 1 did, so it has longer to put a foot down, and further to put it. People, with a centre of mass about 1 m up, have about a third of a second for each time their fall grows e times.
:::
:::

::: task 4 Harder shoves
Shove the walker keeping 0.4 m/s by 1.0 and by 2.0 m/s instead of 0.4. How long is the step that catches it?

::: solution
`1.0 m/s`: the step after the shove is 0.275 m, then 0.100 m again. `2.0 m/s`: 0.450 m, then 0.100 m. The rule recovers in one step every time, on paper. But this robot's foot can land at most 0.265 m from its hip: a 0.45 m step is out of reach. A real walker shoved that hard must take two steps, or more, each as long as it can, and if the capture point runs away faster than its steps can follow, it falls. The capture point tells it which: **capturability**, whether a robot can still stop in one, two or more steps, is how legged robots decide whether to step, and how many times.
:::
:::

## Check yourself

::: check
Q: A gait has a duty factor of 0.75. What does that mean?
* Each foot is on the ground for three quarters of every cycle
- Three of the four legs move at a time
- The robot moves at three quarters of its top speed
Why: With four legs and duty 0.75, three feet are down at every moment of a walk.

Q: When is a robot statically stable?
* When its centre of mass is above the inside of the hull of the feet on the ground
- When all four feet are on the ground
- When it is moving slowly
Why: The margin is the distance from the centre of mass to the nearest edge of that hull.

Q: Why can a trotting robot never be statically stable?
* With only two feet down, its support is a line, and the margin is at best zero
- It moves too fast
- Its legs are too short
Why: It stays up by balancing: the next pair lands before it falls far.

Q: Where is the capture point?
* Where the body would stop exactly above the foot: x + v / ω
- Directly below the centre of mass
- Halfway between the feet
Why: A foot there leaves no speed left over.

Q: A walk needs to go faster but its strides are as long as the legs allow. What can it do?
* Take quicker steps, which needs faster motors, or change to a gait that balances
- Raise its duty factor
- Lift its feet higher
Why: Speed is stride divided by duty times period.
:::

## Key terms

| Term | Meaning |
|---|---|
| Stance, swing | A foot on the ground pushing the body along; a foot in the air going forward. |
| Gait | The timetable of when each leg is in stance and in swing. |
| Duty factor | The share of each cycle a foot spends on the ground. |
| Phase | When in the cycle a leg's stance begins. |
| Stride | How far the body moves during one stance. |
| Footfall diagram | Bars showing when each foot is on the ground. |
| Lateral sequence | A walk in which each hind leg is followed by the front leg on the same side. |
| Support polygon | The convex hull of the feet on the ground. |
| Statically stable | With the centre of mass over the support polygon: able to stop and stay standing. |
| Static stability margin | The distance from the centre of mass to the nearest edge of the support polygon. |
| Linear inverted pendulum | A walker modelled as a point mass at a fixed height on a weightless leg. |
| Capture point | Where to put the foot so the body comes to rest above it. |
| Capturability | Whether a walker can still stop, and in how many steps. |
