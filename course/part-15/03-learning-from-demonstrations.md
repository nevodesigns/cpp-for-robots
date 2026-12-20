title: Learning from demonstrations
minutes: 80
robot: Every controller in this course so far was written by hand: a formula, its gains, and the reasoning behind them. Some skills are hard to write down that way but easy to show. A person can drive a rover round a track without being able to say exactly how they decide each turn. This lesson records a person driving, using only what the rover's lidar sees, fits a controller that does what they did, and lets it drive. One copy drives well. Another, which matched the person's choices more closely, hits a wall in twelve seconds. Finding out why, and fixing it by asking the person the right questions, is the core of learning from demonstrations.
can:
  - describe behaviour cloning as fitting a function from what the robot sees to what the person did
  - choose features, fit them by least squares with a ridge, and compare learning and test error
  - explain why a copy that matches the person's choices closely can still drive badly: compounding errors and states never shown
  - run DAgger: let the copy drive, ask the person what they would have done, add it, fit again
  - say what makes a copy work on a track it has never seen
---

## Before you start

::: check
Q: In lesson 7.6, what does least squares find?
* The weights that make the sum of squared differences between prediction and data as small as possible
- The weights that make every prediction exact
- The largest and smallest values in the data
Why: Fitting a controller to a person's driving is the same problem with more columns.

Q: In lesson 9.5, how does pure pursuit steer?
* Towards a point a fixed distance ahead on the path, with a curvature from the angle to it
- Towards the nearest point of the path
- By the cross-track error alone
Why: The "person" in this lesson drives with pure pursuit, which needs to see the path.

Q: What does a lidar ray measure?
* The distance to the first thing along its direction
- The colour of what it hits
- The robot's speed
Why: Five ranges are all the copy will ever see.
:::

## A person, a track and five numbers

The track is a closed loop, 20.52 m round and 1.0 m wide between two low walls, with bends of different tightness. The rover is a small one like lesson 8.1's, 0.30 m wide, driving at a steady 0.5 m/s; the only thing to decide, 20 times a second, is how fast to turn. Its lidar has five rays, at −60°, −30°, 0°, +30° and +60° from straight ahead, each reading up to 3 m.

The **person** stands for a human driver. They can see the whole track, so they steer with lesson 9.5's pure pursuit towards a point 0.8 m further along the centre line. Their hand is not perfectly steady: every turn they make is off by a random amount with a spread of 0.15 rad/s. The program records, every 0.05 s, the five ranges the rover's lidar read and the turn the person made. It never records the person's view of the centre line: the copy will have to manage with the lidar.

That copy is a **policy**: a function from what the robot senses to what it does. Fitting a policy to a person's examples is called **behaviour cloning**. It is **supervised learning**: every example comes with the right answer, the person's turn, and the job is to find a function that gives those answers.

```cpp file track.hpp
// A closed track for a rover, its lidar, and a driver who can see the track's centre line.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <random>
#include <vector>

constexpr double pi = 3.141592653589793;

struct Vec { double x, y; };
Vec operator+(Vec a, Vec b) { return {a.x + b.x, a.y + b.y}; }
Vec operator-(Vec a, Vec b) { return {a.x - b.x, a.y - b.y}; }
Vec operator*(double k, Vec a) { return {k * a.x, k * a.y}; }
double cross(Vec a, Vec b) { return a.x * b.y - a.y * b.x; }
double dot(Vec a, Vec b) { return a.x * b.x + a.y * b.y; }
double norm(Vec a) { return std::sqrt(dot(a, a)); }

// mt19937's numbers are the same everywhere; turn them into doubles by hand (lesson 14.5).
struct Random {
    std::mt19937 engine;
    explicit Random(unsigned seed) : engine(seed) {}
    double uniform() { return engine() / 4294967296.0; }
    double gaussian() {
        double u1 = 1.0 - uniform(), u2 = uniform();
        return std::sqrt(-2 * std::log(u1)) * std::cos(2 * pi * u2);
    }
};

// The track: a closed centre line, made of many short straight pieces, with a wall on each side
// half the track's width away.
struct Track {
    std::vector<Vec> centre, left, right;
    double half_width;
    // A loop whose radius changes as it goes round: r(a) = size (1 + bulge cos 2a + wiggle sin 3a).
    Track(double size, double bulge, double wiggle, double width, int pieces = 600) : half_width(width / 2) {
        for (int i = 0; i < pieces; ++i) {
            double a = 2 * pi * i / pieces, r = size * (1 + bulge * std::cos(2 * a) + wiggle * std::sin(3 * a));
            centre.push_back({r * std::cos(a), r * std::sin(a)});
        }
        for (int i = 0; i < pieces; ++i) {
            Vec d = centre[(i + 1) % pieces] - centre[(i + pieces - 1) % pieces];
            Vec n = (1 / norm(d)) * Vec{-d.y, d.x};   // to the left of the way round
            left.push_back(centre[i] + half_width * n);
            right.push_back(centre[i] - half_width * n);
        }
    }
    int size() const { return int(centre.size()); }
    // The nearest point of the centre line: its index, and how far the point p is from it
    // (positive to the left).
    void nearest(Vec p, int& index, double& offset) const {
        double best = 1e18;
        for (int i = 0; i < size(); ++i) {
            double d = dot(p - centre[i], p - centre[i]);
            if (d < best) { best = d; index = i; }
        }
        Vec d = centre[(index + 1) % size()] - centre[index];
        offset = cross(d, p - centre[index]) / norm(d);
    }
    double length() const {
        double L = 0;
        for (int i = 0; i < size(); ++i) L += norm(centre[(i + 1) % size()] - centre[i]);
        return L;
    }
};

// How far a ray from o in direction d goes before it meets a wall, up to its range.
double cast(const Track& t, Vec o, Vec d, double range) {
    double best = range;
    for (const auto* wall : {&t.left, &t.right})
        for (int i = 0; i < t.size(); ++i) {
            Vec a = (*wall)[i], b = (*wall)[(i + 1) % t.size()], e = b - a;
            double den = cross(d, e);
            if (std::abs(den) < 1e-12) continue;
            double s = cross(a - o, e) / den, u = cross(a - o, d) / den;   // along the ray, along the wall
            if (s > 0 && s < best && u >= 0 && u <= 1) best = s;
        }
    return best;
}

// The rover: a point with a heading, driving at a fixed speed, steered by its turn rate.
struct Rover { Vec p; double heading; };
const double speed = 0.5, dt = 0.05, most_turn = 2.0;   // m/s, s, rad/s
const std::array<double, 5> ray_angles{-60 * pi / 180, -30 * pi / 180, 0, 30 * pi / 180, 60 * pi / 180};
const double ray_range = 3.0;

std::array<double, 5> scan(const Track& t, const Rover& r) {
    std::array<double, 5> out;
    for (int k = 0; k < 5; ++k) {
        double a = r.heading + ray_angles[k];
        out[k] = cast(t, r.p, {std::cos(a), std::sin(a)}, ray_range);
    }
    return out;
}

void drive(Rover& r, double turn) {
    turn = std::clamp(turn, -most_turn, most_turn);
    r.heading += turn * dt;
    r.p = r.p + speed * dt * Vec{std::cos(r.heading), std::sin(r.heading)};
}

// The person: steers for a point 0.8 m further along the centre line (pure pursuit, lesson 9.5).
// The program never shows this driver's view to the clone, only what it did.
double person(const Track& t, const Rover& r) {
    int i = 0;
    double offset;
    t.nearest(r.p, i, offset);
    double along = 0;
    int j = i;
    while (along < 0.8) { along += norm(t.centre[(j + 1) % t.size()] - t.centre[j]); j = (j + 1) % t.size(); }
    Vec to = t.centre[j] - r.p;
    double alpha = std::atan2(to.y, to.x) - r.heading;
    alpha = std::atan2(std::sin(alpha), std::cos(alpha));
    return speed * 2 * std::sin(alpha) / norm(to);   // turn rate = speed × curvature
}
```

`track.hpp` holds the track (600 short straight pieces round a loop whose radius changes as it goes, a wall on each side), the lidar (each ray tested against every piece of wall: lesson 11.3's ray casting), the rover, and the person.

## Features and a fit

A policy needs a form with numbers to fit. The simplest is a weighted sum: turn = w · f, where `f` is a list of **features**, numbers computed from what the robot sees. The program tries two clones:

- **straight line**: a constant and the five ranges, six features;
- **with inverse ranges**: those, plus one over each range, eleven. One over a range is large when a wall is near and small when it is far, which looks like a sensible thing for a driver to care about.

Finding the weights is lesson 7.6's least squares. Put each example's features in a row of a matrix `A` and the person's turns in a vector `b`: the best weights solve `(AᵀA + λI) w = Aᵀb`. The `λI` is a **ridge**: it adds a cost for large weights. Here λ is 10⁻⁶, too small to change the answer, there only to keep the solve well behaved; task 2 makes it larger.

How good is a fit? The **learning error** is how far the clone's turns are from the person's on the examples it was fitted to, as a root mean square. It is not to be trusted alone, because a flexible enough function can match any set of examples, noise and all, and fail on the next one. So the program keeps a second drive, 45 s that the fit never sees, and measures the **test error** there too.

```cpp file clone.cpp
// Learning to drive from a person: record what they do, fit it, let the copy drive, and ask the
// person about what went wrong.
#include <cstdio>
#include <Eigen/Dense>
#include "track.hpp"

// What the clone sees, turned into numbers it can weigh: a constant, the five ranges, and, for
// the richer clone, one over each range too (large when a wall is close).
Eigen::VectorXd features(const std::array<double, 5>& r, bool inverses) {
    Eigen::VectorXd f(inverses ? 11 : 6);
    f[0] = 1;
    for (int k = 0; k < 5; ++k) {
        f[1 + k] = r[k];
        if (inverses) f[6 + k] = 1 / r[k];
    }
    return f;
}

struct Examples { std::vector<std::array<double, 5>> seen; std::vector<double> turn; };

// Least squares (lesson 7.6): the weights w that make features · w closest to the turns, over
// every example. A little ridge, λ, keeps the solve well behaved.
Eigen::VectorXd fit(const Examples& e, bool inverses, double ridge = 1e-6) {
    int n = int(e.turn.size()), m = inverses ? 11 : 6;
    Eigen::MatrixXd A(n, m);
    Eigen::VectorXd b(n);
    for (int i = 0; i < n; ++i) { A.row(i) = features(e.seen[i], inverses).transpose(); b[i] = e.turn[i]; }
    Eigen::MatrixXd M = A.transpose() * A + ridge * Eigen::MatrixXd::Identity(m, m);
    return M.ldlt().solve(A.transpose() * b);
}

// The root-mean-square difference between what the clone would do and what the person did.
double error(const Examples& e, const Eigen::VectorXd& w, bool inverses) {
    double s = 0;
    for (std::size_t i = 0; i < e.turn.size(); ++i) {
        double d = features(e.seen[i], inverses).dot(w) - e.turn[i];
        s += d * d;
    }
    return std::sqrt(s / e.turn.size());
}

struct Drive { double laps, crashed_at, furthest; };

// Drives for some seconds from the start line. The person drives with a hand that is not quite
// steady (noise, rad/s); a clone drives with its weights. If record is given, every step is
// kept: the ranges, and what the person did, or, when the clone drives, what the person says
// they would have done. The rover is 0.30 m wide: it has hit a wall when its centre is more than
// half_width − 0.15 m from the centre line.
Drive drive_for(const Track& t, double seconds, const Eigen::VectorXd* clone, bool inverses, double noise,
                unsigned seed, Examples* record) {
    Random rnd(seed);
    Vec d = t.centre[1] - t.centre[0];
    Rover r{t.centre[0], std::atan2(d.y, d.x)};
    int last = 0;
    double pieces = 0, furthest = 0;
    for (int k = 0; k < int(seconds / dt + 0.5); ++k) {
        auto seen = scan(t, r);
        double wanted = person(t, r);
        double turn = clone ? features(seen, inverses).dot(*clone) : wanted + noise * rnd.gaussian();
        if (record) { record->seen.push_back(seen); record->turn.push_back(clone ? wanted : turn); }
        drive(r, turn);
        int i = 0;
        double offset;
        t.nearest(r.p, i, offset);
        int step = i - last;                       // progress round the track, in pieces
        if (step > t.size() / 2) step -= t.size();
        if (step < -t.size() / 2) step += t.size();
        pieces += step;
        last = i;
        furthest = std::max(furthest, std::abs(offset));
        if (std::abs(offset) > t.half_width - 0.15) return {pieces / t.size(), (k + 1) * dt, furthest};
    }
    return {pieces / t.size(), -1, furthest};
}

void report(const Drive& d) {
    if (d.crashed_at >= 0) std::printf("hits the wall after %.2f s", d.crashed_at);
    else std::printf("%.2f laps, never more than %.3f m from the centre", d.laps, d.furthest);
}

int main() {
    Track track(3.0, 0.25, 0.12, 1.0);
    Examples learn, test;
    Drive p = drive_for(track, 90, nullptr, false, 0.15, 1, &learn);
    drive_for(track, 45, nullptr, false, 0.15, 3, &test);
    std::printf("track %.2f m round, 1.0 m wide. The person drives 90 s: %.2f laps, never more than %.3f m from the centre\n",
                track.length(), p.laps, p.furthest);
    std::printf("%zu examples to learn from, and %zu from another 45 s kept back to test\n", learn.turn.size(),
                test.turn.size());
    double nearest = 9, furthest = 0;   // what the rays to the sides read, in every example
    for (const auto& seen : learn.seen)
        for (int k : {0, 4}) { nearest = std::min(nearest, seen[k]); furthest = std::max(furthest, seen[k]); }
    std::printf("in every one, the rays at -60 and +60 degrees read between %.2f and %.2f m\n\n", nearest, furthest);

    std::printf("clone                 error (rad/s): learning   test    then it drives for 120 s\n");
    Eigen::VectorXd w[2];
    for (int inv = 0; inv < 2; ++inv) {
        w[inv] = fit(learn, inv);
        std::printf("%-22s %21.3f %7.3f    ", inv ? "with inverse ranges" : "straight line", error(learn, w[inv], inv),
                    error(test, w[inv], inv));
        report(drive_for(track, 120, &w[inv], inv, 0, 2, nullptr));
        std::printf("\n");
    }
    std::printf("straight line: turn = %.3f", w[0][0]);
    for (int k = 0; k < 5; ++k) std::printf(" %+.3f r%d", w[0][1 + k], k + 1);
    std::printf("   (r1 to r5: the rays from -60 to +60 degrees)\n");

    // DAgger: the clone drives for 60 s (or until it hits a wall), the person says what they
    // would have done at every step, those examples join the rest, and the clone is fitted again.
    std::printf("\nDAgger, with inverse ranges:\nround  examples   then it drives for 120 s\n");
    Examples all = learn;
    Eigen::VectorXd wd = w[1];
    for (int round = 1; round <= 3; ++round) {
        drive_for(track, 60, &wd, true, 0, 10 + round, &all);
        wd = fit(all, true);
        std::printf("%5d %9zu    ", round, all.turn.size());
        report(drive_for(track, 120, &wd, true, 0, 2, nullptr));
        std::printf("\n");
    }

    Track other(2.5, 0.15, 0.2, 1.0);
    std::printf("\na track none of them has seen, %.2f m round, 120 s:\n", other.length());
    const char* names[3] = {"straight line", "with inverse ranges", "after DAgger"};
    const Eigen::VectorXd* ws[3] = {&w[0], &w[1], &wd};
    for (int c = 0; c < 3; ++c) {
        std::printf("  %-20s ", names[c]);
        report(drive_for(other, 120, ws[c], c > 0, 0, 2, nullptr));
        std::printf("\n");
    }
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 clone.cpp -o clone
./clone
```

```output
track 20.52 m round, 1.0 m wide. The person drives 90 s: 2.17 laps, never more than 0.076 m from the centre
1800 examples to learn from, and 900 from another 45 s kept back to test
in every one, the rays at -60 and +60 degrees read between 0.50 and 0.67 m

clone                 error (rad/s): learning   test    then it drives for 120 s
straight line                          0.161   0.157    2.94 laps, never more than 0.092 m from the centre
with inverse ranges                    0.155   0.152    hits the wall after 11.90 s
straight line: turn = 0.671 -1.271 r1 -0.176 r2 -0.079 r3 +0.040 r4 +0.728 r5   (r1 to r5: the rays from -60 to +60 degrees)

DAgger, with inverse ranges:
round  examples   then it drives for 120 s
    1      2038    2.94 laps, never more than 0.083 m from the centre
    2      3238    2.94 laps, never more than 0.090 m from the centre
    3      4438    2.95 laps, never more than 0.089 m from the centre

a track none of them has seen, 17.34 m round, 120 s:
  straight line        3.43 laps, never more than 0.101 m from the centre
  with inverse ranges  hits the wall after 9.70 s
  after DAgger         3.44 laps, never more than 0.105 m from the centre
```

## Two good fits, one good driver

The person drives 2.17 laps in 90 s and never strays more than 0.076 m from the centre: 1800 examples. The straight-line clone's error is 0.161 rad/s on those and 0.157 on the 900 kept back. The clone with inverse ranges does better on both: 0.155 and 0.152. Neither can get much lower, because the person's hand adds a random 0.15 rad/s that nothing the lidar sees can predict. By the usual measures, the clone with inverse ranges is the better copy.

Then each drives for 120 s. The straight-line clone goes 2.94 laps and never strays more than 0.092 m. The clone with inverse ranges hits the wall after 11.90 s.

Its weights are not obviously wrong, and its test error says it predicts the person well. But the test examples came from the person driving, and the person never went near a wall. In every example, the rays to the sides read between 0.50 and 0.67 m. The clone is fitted only for that narrow world. A little after 9 s, coming out of a bend, one of its forward rays catches a long view down the track, it turns slightly the wrong way, and it drifts off the centre line. Now its side ray reads 0.43 m, then 0.34, then 0.2: values it was never shown. Out there, nothing in the fit says what to do, and its weights, chosen to explain small wiggles near the centre, steer it towards the wall (at 11 s it turns at −0.48 rad/s where the person would turn at +0.42).

This is the central problem of behaviour cloning, and it has two parts.

- **Compounding errors.** Every small mistake moves the robot somewhere slightly different, where the next decision is made from a different view. Mistakes do not average out; they build on each other.
- **States never shown.** A good driver rarely makes the mistakes that would teach a copy how to recover from them. The person's examples show what to do on the centre line, and almost nothing about what to do 0.2 m off it.

The test error could not see either, because it was measured on states the *person* visited, not the states the *clone* visits once it drives. A clone is judged by driving.

The straight-line clone survives for a simple reason. Its weights read `turn = 0.671 − 1.271 r1 − 0.176 r2 − 0.079 r3 + 0.040 r4 + 0.728 r5`: mostly the right-hand ray (`r1`, at −60°) against the left-hand one (`r5`, at +60°). When the right wall comes closer, `r1` falls and the turn grows, to the left: steer away from the nearer wall. That rule, found in the data near the centre, keeps working further out, because a straight line has no room to do anything else. The inverse ranges gave the fit room to bend, and outside the data it bent the wrong way.

## DAgger: asking about the clone's mistakes

The examples that were missing are the ones from where the clone goes. The cure is to collect them there. **DAgger**, short for dataset aggregation (Ross, Gordon and Bagnell, 2011), does it in rounds:

1. Let the clone drive.
2. At every step, ask the person what *they* would have done, there. Record the ranges and that answer; the clone's own turn is ignored.
3. Add these examples to all the earlier ones, and fit again.

Here the clone drives for 60 s or until it hits a wall, and the person answers with their steady intention, no wobble. In round 1 the clone hits the wall after 11.9 s, as before, but those 238 steps are exactly the examples that were missing: drifting off the centre line, the right wall coming closer, and the person saying, every time, turn left. Fitted again with them, the clone drives 2.94 laps. Rounds 2 and 3 add 1200 examples each, now from 60 s of good driving, and change little.

In real life the person is asked by watching a replay of the robot's drive and steering along with it, or by sitting in the robot ready to take over, their corrections recorded. Either way it costs a person's time, which is why it matters that one round was enough here.

## A track it has never seen

The last lines drive each clone on a second track, 17.34 m round, with different bends, which no example came from. The straight-line clone and the clone after DAgger both go round, 3.43 and 3.44 laps. The clone with inverse ranges, fitted only to the person's examples, hits the wall after 9.70 s. A policy that sees only its surroundings, the lidar, and not a map of one track, can carry over to another track if its examples cover the situations the new track brings. That is what **generalisation** means for a robot: not remembering the examples, but behaving well where there were none.

::: scene clone
:::

The demo replays the runs recorded from the C++: the person, the two clones, the clone after one and after three rounds of DAgger, and three clones on the new track. Watch the clone with inverse ranges come out of the bend at the top.

## The same, with a neural network

A **neural network** is a much more flexible function than either clone: layers of weighted sums, each passed through a simple bend, with thousands or millions of weights. It is fitted the same way: the same examples, the same squared error, found by **gradient descent**, many small steps downhill on the error, instead of in one solve, because there is no formula. It can take a camera image instead of five numbers. And it has the same problem as the clone with inverse ranges, more so: flexible enough to fit the examples very well, and free to do anything at all where there were none.

One of the first robots to drive by a neural network, ALVINN, in 1989, learned to steer a van from a camera by watching a person drive, and met exactly this lesson's problem: the person always drove in the middle of the lane. Its makers' cure was to make examples of being off-centre, by shifting and rotating the camera images and working out what the correct steering would have been. DAgger and **data augmentation** like that are still how such systems are trained. Today robot arms are taught tasks such as folding cloth or loading a dishwasher from tens to hundreds of demonstrations, given by a person moving the arm or steering a copy of it, and the same questions decide whether they work: do the examples cover where the robot will go, and can it recover when it drifts?

::: warn Common mistakes at this stage
- **Judging a policy by its test error alone.** Test examples from the person's driving say nothing about where the robot's own mistakes take it. Drive it.
- **A demonstrator who never makes mistakes.** Recoveries are exactly what the copy needs to see (task 1).
- **Giving the copy something the robot will not have.** The person here sees the centre line; the clone must not, because the robot will not.
- **A flexible model with too few examples.** More weights fit more, including noise, and leave more freedom outside the data. A ridge or more varied data reins it in (tasks 2 and 3).
- **Recording the person's wobble as their wish.** The examples teach whatever is in them. DAgger's questions here are answered with the person's steady intention.
:::

## Tasks

::: task 2 A steadier person, and a sloppier one
Record the person with a hand that wobbles by 0.05, 0.3 and 0.5 rad/s instead of 0.15, and fit both clones each time. What happens to the errors, the range the side rays cover, and the driving?

::: solution
```text
wobble 0.05: the person strays up to 0.081 m, side rays 0.51 to 0.65 m
  straight line         error 0.071 / 0.069   2.94 laps, never more than 0.097 m from the centre
  with inverse ranges   error 0.053 / 0.052   hits the wall after 11.20 s
wobble 0.30: the person strays up to 0.086 m, side rays 0.47 to 0.74 m
  straight line         error 0.312 / 0.304   2.94 laps, never more than 0.093 m from the centre
  with inverse ranges   error 0.309 / 0.302   2.95 laps, never more than 0.158 m from the centre
wobble 0.50: the person strays up to 0.110 m, side rays 0.43 to 0.87 m
  straight line         error 0.517 / 0.507   2.94 laps, never more than 0.097 m from the centre
  with inverse ranges   error 0.514 / 0.651   2.94 laps, never more than 0.067 m from the centre
```
The steadier the person, the lower the errors and the worse the clone with inverse ranges drives: with a steady hand it crashes even sooner. A sloppier person wanders more, the side rays cover a wider range, and the same clone gets round. The errors grow with the wobble because no clone can predict it, but the driving improves, because the examples now include small recoveries. Deliberately adding noise to a demonstrator's actions, while recording what they meant to do, is a known way to get recoveries into the data. (At 0.50 the inverse ranges' test error, 0.651, is well above its learning error: it is fitting noise.)
:::
:::

::: task 3 A ridge
Fit the clone with inverse ranges to the 0.15 examples with λ = 0.01, 0.1, 1, 10 and 100.

::: solution
```text
ridge    0.01   error 0.155 / 0.151   2.95 laps, never more than 0.196 m from the centre
ridge    0.1    error 0.155 / 0.151   2.95 laps, never more than 0.176 m from the centre
ridge    1      error 0.156 / 0.151   2.95 laps, never more than 0.109 m from the centre
ridge   10      error 0.158 / 0.152   2.94 laps, never more than 0.102 m from the centre
ridge  100      error 0.165 / 0.159   2.93 laps, never more than 0.195 m from the centre
```
Even a small ridge is enough to get round, and λ around 1 to 10 drives nearly as tightly as the straight line. The errors barely change: the ridge did not make the fit better at predicting the person, it made it calmer where there were no examples, by keeping its weights from growing to explain small wiggles. Too much ridge, λ = 100, shrinks the useful weights too, and the clone wanders 0.195 m. This is **regularisation**, and choosing λ is a judgement made by driving, not by the error alone.
:::
:::

::: task 2 More of the same
Instead of DAgger, record the person for 180 s and 360 s, and fit the clone with inverse ranges.

::: solution
`180 s` (3600 examples): test error 0.151, 2.95 laps, never more than 0.192 m from the centre. `360 s` (7200): 0.151, 2.95 laps, 0.203 m. More of the person's driving does get round here, because more laps of wobble reach a little further off-centre. But it gets round untidily, nearly 0.2 m off the centre line, where DAgger's 238 examples from the clone's own mistakes kept it within 0.083 m. Examples from where the robot goes are worth far more than more examples from where it does not.
:::
:::

::: task 3 Ten starts
One drive from one start is one sample. Start each clone at ten places round both tracks, once on the centre line and once 0.1 m to one side, and count the crashes.

::: solution
Straight line: 0 of 10 on either track, from the centre or 0.1 m off. With inverse ranges, no ridge: 10 of 10 on both tracks, both ways. With inverse ranges and λ = 0.01: 0 of 10 (straying up to 0.239 m). After each round of DAgger: 0 of 10. The crash is a property of those weights, not bad luck at one bend. When a learned controller is judged, it has to be judged over many starts, and on places it has not seen.
:::
:::

## Check yourself

::: check
Q: What is behaviour cloning?
* Fitting a function from what the robot senses to what a person did, from recorded examples
- Copying another robot's software
- Running the person's own controller on the robot
Why: It is supervised learning, with the person's actions as the answers.

Q: The clone with inverse ranges had the lower test error. Why did it drive worse?
* Its test examples came from the person's driving, near the centre; once it drifted, it met views it had never been shown
- Its test error was measured wrongly
- It had too few weights
Why: A policy changes what it sees next; the test set did not.

Q: What does DAgger add to the examples?
* The states the clone itself visits, labelled with what the person would have done there
- More of the person's own driving
- The clone's own turns
Why: The missing examples are the ones from where the clone goes.

Q: What does a ridge do to a least-squares fit?
* Adds a cost for large weights, which keeps the fit calmer where there are no examples
- Removes noisy examples
- Adds more features
Why: It trades a slightly worse fit for less wild behaviour outside the data.

Q: Why can a steadier demonstrator give a worse clone?
* Their driving never shows the recoveries the clone will need
- A steady hand records less data
- The clone cannot learn from small turns
Why: Examples teach only what is in them.
:::

## Key terms

| Term | Meaning |
|---|---|
| Policy | A function from what a robot senses to what it does. |
| Demonstration | Recorded examples of a person, or another controller, doing the task. |
| Behaviour cloning | Fitting a policy to demonstrations by supervised learning. |
| Supervised learning | Fitting a function to examples that come with the right answers. |
| Feature | A number computed from the input, which the fitted function weighs. |
| Learning error, test error | How well the fit matches the examples it was fitted to, and examples kept back. |
| Compounding errors | Small mistakes taking the robot to new places, where its next decisions are worse. |
| Distribution shift | The states met when the policy acts differing from those in its examples. |
| DAgger | Dataset aggregation: let the policy act, have the expert label where it went, add, refit. |
| Ridge, regularisation | A cost on large weights, to keep a fit sensible outside its examples. |
| Generalisation | Doing well in situations no example came from. |
| Data augmentation | Making new examples from old ones, such as shifted camera images with corrected labels. |
| Neural network | A flexible function of layered weighted sums and bends, fitted by gradient descent. |
