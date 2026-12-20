---
title: Learning by trial
minutes: 85
robot: In lesson 15.1 the balancer's gains came from a model: its equations, linearised, fed to LQR. Lesson 15.3 learned a driver from a person's examples. This lesson has neither. It gives a search only one thing: a way to try a set of gains on the robot and get back a score. It finds gains as good as LQR's, to within one percent, after sixteen thousand tries. Then it shows the two ways that learning by trial most often goes wrong on a real robot. A reward that leaves something out is obeyed to the letter. And gains that work in the simulation they were found in can fail on the robot, unless the search was made to expect the difference.
can:
  - describe learning by trial as an episode, a reward, a return and a policy, and say how it differs from learning from examples
  - search for a controller's gains by random search and by the cross-entropy method, and say what population and elite size do
  - compare a searched controller with one designed from a model, by score and by cost in trials
  - spot a reward that can be gamed, and explain why an episode's length is part of the reward
  - use domain randomisation so that a controller found in simulation survives differences on the real robot
  - name Q-learning, policy gradients and PPO, and say how each relates to what this lesson does
---

## Before you start

::: check
Q: In lesson 15.1, what does LQR need in order to find the balancer's gains?
* A linear model of the robot (A and B) and the weights Q and R
- Many trial runs of the real robot
- Only the weights Q and R
Why: This lesson finds gains without the model, by trying them.

Q: In lesson 15.3, what is a policy?
* A function from what the robot senses to what it does
- A list of the robot's past actions
- The reward the robot gets
Why: Here the policy is four gains, and the state is what it senses.

Q: In lesson 15.1, what does the balancer's controller do with the force it computes?
* Clamps it to 10 N, the most the motors can give, and holds it for 10 ms
- Applies it for 1 ms, then computes another
- Uses it only when the tilt is above 5°
Why: Every trial in this lesson runs that same controller and simulation.
:::

## No model, no examples: only trials

Learning from demonstrations, in lesson 15.3, needs a person who can do the task. Designing from a model, in lesson 15.1, needs equations good enough to trust. Often there is neither: nobody can show a robot how to run, and the equations of a foot slipping on gravel are not ones anyone wants to linearise. What remains is to try things and keep what works. This is **learning by trial**, and its most general form is called **reinforcement learning**.

The words are worth fixing first, because every method uses them.

- The **policy** is what is being learned. Here it is the balancer's four gains, K, with the force `F = −K s` as in lesson 15.1.
- An **episode** is one trial: put the robot in a starting state, run the policy for a while (here 10 s), and stop.
- The **reward** is a number the robot gets at every step, saying how well that step went. Here it is minus lesson 15.1's LQR cost, with the same weights: `−(x²/0.04 + tilt²/0.0025 + F²/100)` for each millisecond. Using the same measure means a searched controller and LQR can be compared on equal terms.
- The **return** is the total reward over an episode. A perfect episode would score 0; every real one scores below.

A fall ends the episode early, with a penalty: 100, and 10 more for every second it did not get to run. The penalty does two things. It makes standing up always far better than falling, and among two falls it makes the later one better. That second part matters more than it looks: when nothing in a search stands up yet, "fell later" is the only signal it has.

To judge a set of gains, the program runs four episodes, from four starts: leaning 5° forwards, leaning 3° back, 0.2 m from home, and rolling at 0.3 m/s. The **score** is the average return. LQR's gains score −0.5512. That is the number to beat, and it is very likely the best possible, since LQR minimises exactly this cost (for the linear model, and without the 10 N limit).

```cpp file balancer.hpp folded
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

`balancer.hpp` is lesson 15.1's, unchanged.

```cpp file trial.hpp
// Learning by trial: a policy for lesson 15.1's balancer is four gains, force = −K state, and
// the only way to judge a set of gains is to try them and add up a reward.
#pragma once
#include "balancer.hpp"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <random>
#include <vector>

const double PI = 3.141592653589793, DEG = PI / 180;
using Gains = Eigen::RowVector4d;

// Random numbers that come out the same on every computer: mt19937 is fixed by the standard,
// but the library's distributions are not, so the conversions are written out.
struct Random {
    std::mt19937 engine;
    explicit Random(unsigned seed) : engine(seed) {}
    double uniform() { return engine() / 4294967296.0; }   // 0 up to, not including, 1
    double gaussian() {                                     // spread 1, by Box and Muller
        double u1 = 1 - uniform(), u2 = uniform();
        return std::sqrt(-2 * std::log(u1)) * std::cos(2 * PI * u2);
    }
};

// What the reward pays for. full: lesson 15.1's LQR cost, position, tilt and force, with the
// same weights. tilt_only: the tilt alone.
enum class Reward { full, tilt_only };

// Every trial starts the robot from each of these: leaning 5° forwards, 3° back, 0.2 m from
// home, and rolling at 0.3 m/s.
const State STARTS[4] = {{0, 0, 5 * DEG, 0}, {0, 0, -3 * DEG, 0}, {0.2, 0, 0, 0}, {0, 0.3, 0, 0}};

struct Episode {
    double reward = 0;   // the total: 0 is perfect, and it only goes down
    State end;           // where the robot is when it ends
    double fell = -1;    // when the body hit the floor, in s; −1 if it never did
};

// One episode: `seconds` of the full equations at 1 ms, the controller every 10 ms. The force it
// computes reaches the wheels `lag` control periods later (0: at once). A fall ends it, with a
// penalty of 100 and 10 for every second it did not get to run, so that falling later is better
// than falling sooner, and never falling is far better than either.
Episode episode(const Balancer& b, const Gains& K, State s, Reward reward, int lag = 0,
                double seconds = 10) {
    Episode e;
    int steps = int(std::lround(seconds * 1000));
    std::vector<double> waiting(lag + 1, 0.0);   // forces on their way to the wheels, oldest first
    double force = 0;
    for (int k = 0; k < steps; ++k) {
        if (k % 10 == 0) {
            waiting.push_back(std::clamp(-K.dot(as_vector(s)), -b.most_force, b.most_force));
            waiting.erase(waiting.begin());
            force = waiting[0];
        }
        s = step(b, s, force, 0, 0.001);
        if (std::abs(s.tilt) > PI / 2) {
            e.fell = (k + 1) * 0.001;
            e.reward -= 100 + 10 * (seconds - e.fell);
            break;
        }
        double cost = s.tilt * s.tilt / 0.0025;
        if (reward == Reward::full) cost += s.x * s.x / 0.04 + force * force / 100;
        e.reward -= cost * 0.001;
    }
    e.end = s;
    return e;
}

// The score of a set of gains: the average reward over the four starts, and over each lag
// in `lags`. `falls` counts the episodes that ended on the floor.
double score(const Balancer& b, const Gains& K, Reward reward, const std::vector<int>& lags = {0},
             int* falls = nullptr) {
    double total = 0;
    int fell = 0;
    for (int lag : lags)
        for (const State& start : STARTS) {
            Episode e = episode(b, K, start, reward, lag);
            total += e.reward;
            fell += e.fell >= 0;
        }
    if (falls) *falls = fell;
    return total / (4 * lags.size());
}

// The cross-entropy method. Keep a guess for each gain, a mean and a spread. Each generation:
// draw `population` sets of gains around the guess, score them all, keep the best `elite`,
// and make their mean and spread the new guess. The spread never goes below `floor`, so the
// search does not stop dead.
struct CrossEntropy {
    int population = 100, elite = 10;
    double start_spread = 200, floor = 0.5;
};

struct Member { Gains K; double score; int falls; };
struct Generation { std::vector<Member> members; Gains mean, spread; };   // members best first

std::vector<Generation> search(const CrossEntropy& c, const Balancer& b, Reward reward,
                               const std::vector<int>& lags, int generations, unsigned seed) {
    Random random(seed);
    Gains mean = Gains::Zero(), spread = Gains::Constant(c.start_spread);
    std::vector<Generation> history;
    for (int g = 0; g < generations; ++g) {
        Generation gen;
        for (int i = 0; i < c.population; ++i) {
            Member m;
            for (int j = 0; j < 4; ++j) m.K[j] = mean[j] + spread[j] * random.gaussian();
            m.score = score(b, m.K, reward, lags, &m.falls);
            gen.members.push_back(m);
        }
        std::stable_sort(gen.members.begin(), gen.members.end(),
                         [](const Member& p, const Member& q) { return p.score > q.score; });
        mean.setZero();
        for (int i = 0; i < c.elite; ++i) mean += gen.members[i].K / c.elite;
        Gains var = Gains::Zero();
        for (int i = 0; i < c.elite; ++i) {
            Gains d = gen.members[i].K - mean;
            var += d.cwiseProduct(d) / c.elite;
        }
        spread = var.cwiseSqrt() + Gains::Constant(c.floor);
        gen.mean = mean;
        gen.spread = spread;
        history.push_back(gen);
    }
    return history;
}

// Lesson 15.1's LQR gains, for comparison: designed from the model, without a single trial.
Gains lqr_gains(const Balancer& b) {
    Mat4 A, Ad;
    Vec4 B, Bd;
    linear_model(b, A, B);
    discretise(A, B, 0.01, Ad, Bd);
    Mat4 Q = Vec4(25, 0, 400, 0).asDiagonal();
    return lqr(Ad, Bd, Q, 0.01);
}
```

## Two ways to search

**Random search** is the honest baseline: draw each gain anywhere between −300 and +300, score it, keep the best. It needs no idea of what good gains look like.

The **cross-entropy method** (Rubinstein, 1997) is random search that learns where to look. It keeps a guess for each gain, a mean and a spread, starting at 0 and wide. Each **generation** it:

1. draws a **population** of gain sets from the guess, each gain from a normal distribution with that mean and spread;
2. scores every one;
3. keeps the best few, the **elite**;
4. makes the elite's mean and spread the new guess.

The guess moves towards what scored well and narrows as the elite agree. It is a member of a family called **evolution strategies**: keep a population, keep the fittest, breed the next one from them. The spread is never allowed below 0.5, so the search cannot freeze completely.

```cpp file search.cpp
// Finding the balancer's gains by trying them: blind random search, then the cross-entropy
// method with a small and a large population, each from three seeds, against LQR.
#include <cstdio>
#include "trial.hpp"

void show(const char* name, const Gains& K, double s, int falls) {
    std::printf("%-28s K = %8.2f %8.2f %8.2f %8.2f   score %9.4f   falls %d of 4\n",
                name, K[0], K[1], K[2], K[3], s, falls);
}

int main() {
    Balancer b;
    int falls;
    Gains lqr = lqr_gains(b);
    double best_possible = score(b, lqr, Reward::full, {0}, &falls);
    show("LQR, from the model", lqr, best_possible, falls);

    // Blind random search: every gain anywhere from −300 to +300.
    std::printf("\nrandom search, gains from -300 to 300\n");
    Random random(1);
    Gains best_K = Gains::Zero();
    double best = -1e9;
    int stood = 0, best_falls = 0;
    for (int i = 1; i <= 1000; ++i) {
        Gains K;
        for (int j = 0; j < 4; ++j) K[j] = (2 * random.uniform() - 1) * 300;
        double s = score(b, K, Reward::full, {0}, &falls);
        stood += falls == 0;
        if (s > best) { best = s; best_K = K; best_falls = falls; }
        if (i == 10 || i == 100 || i == 1000) {
            std::printf("  after %4d tries, %4d episodes: %2d never fell\n", i, 4 * i, stood);
            show("    the best so far:", best_K, best, best_falls);
        }
    }

    for (int population : {30, 100}) {
        CrossEntropy c;
        c.population = population;
        c.elite = population / 10;
        c.start_spread = population == 30 ? 100 : 200;
        std::printf("\ncross-entropy, %d a generation, best %d kept, starting spread %.0f\n",
                    c.population, c.elite, c.start_spread);
        for (unsigned seed : {1u, 2u, 3u}) {
            std::vector<Generation> h = search(c, b, Reward::full, {0}, 40, seed);
            for (int g : {1, 5, 20, 40}) {
                const Generation& gen = h[g - 1];
                int never = 0;
                for (const Member& m : gen.members) never += m.falls == 0;
                double s = score(b, gen.mean, Reward::full, {0}, &falls);
                char name[64];
                std::snprintf(name, sizeof name, "  seed %u, gen %2d, mean:", seed, g);
                show(name, gen.mean, s, falls);
                if (g == 1 || g == 40)
                    std::printf("%30s best member %.4f, %d of %d never fell, %d episodes so far\n",
                                "", gen.members[0].score, never, population, 4 * population * g);
            }
        }
    }
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 search.cpp -o search
./search
```

It takes about 40 s: more than 66,000 simulated episodes of 10 s each.

```output
LQR, from the model          K =   -39.23   -38.79  -201.90   -18.97   score   -0.5512   falls 0 of 4

random search, gains from -300 to 300
  after   10 tries,   40 episodes:  1 never fell
    the best so far:         K =  -211.95  -158.35  -244.60   -62.05   score   -1.3507   falls 0 of 4
  after  100 tries,  400 episodes:  3 never fell
    the best so far:         K =  -211.95  -158.35  -244.60   -62.05   score   -1.3507   falls 0 of 4
  after 1000 tries, 4000 episodes: 26 never fell
    the best so far:         K =  -163.44   -98.67  -212.76   -47.16   score   -1.2971   falls 0 of 4

cross-entropy, 30 a generation, best 3 kept, starting spread 100
  seed 1, gen  1, mean:      K =  -122.93   -14.98   -54.42    13.62   score -250.9394   falls 4 of 4
                               best member -19.6507, 1 of 30 never fell, 120 episodes so far
  seed 1, gen  5, mean:      K =     7.76   -11.56   -25.82    42.54   score -250.7376   falls 4 of 4
  seed 1, gen 20, mean:      K =     1.37    21.71   -19.48    41.82   score -250.4123   falls 4 of 4
  seed 1, gen 40, mean:      K =     4.80    27.75   -17.99    42.72   score -250.4399   falls 4 of 4
                               best member -250.1120, 0 of 30 never fell, 4800 episodes so far
  seed 2, gen  1, mean:      K =   -75.71   -35.36   -80.31    84.05   score -250.7552   falls 4 of 4
                               best member -250.5994, 0 of 30 never fell, 120 episodes so far
  seed 2, gen  5, mean:      K =   -78.18   -74.19  -143.70   -42.37   score   -1.0754   falls 0 of 4
  seed 2, gen 20, mean:      K =   -64.60   -70.39  -188.08   -29.87   score   -0.6662   falls 0 of 4
  seed 2, gen 40, mean:      K =   -47.37   -49.48  -221.17   -23.08   score   -0.5557   falls 0 of 4
                               best member -0.5560, 30 of 30 never fell, 4800 episodes so far
  seed 3, gen  1, mean:      K =   -37.69   -76.68  -101.34     4.78   score -250.7259   falls 4 of 4
                               best member -12.7699, 1 of 30 never fell, 120 episodes so far
  seed 3, gen  5, mean:      K =   -42.91   -52.72  -142.85   -22.16   score   -0.6654   falls 0 of 4
  seed 3, gen 20, mean:      K =   -34.59   -36.91  -170.57   -17.86   score   -0.5557   falls 0 of 4
  seed 3, gen 40, mean:      K =   -34.47   -34.04  -179.51   -16.72   score   -0.5515   falls 0 of 4
                               best member -0.5515, 30 of 30 never fell, 4800 episodes so far

cross-entropy, 100 a generation, best 10 kept, starting spread 200
  seed 1, gen  1, mean:      K =     2.76   -67.79  -135.35    85.82   score -250.7050   falls 4 of 4
                               best member -1.5683, 4 of 100 never fell, 400 episodes so far
  seed 1, gen  5, mean:      K =   -90.16  -136.50  -325.49   -67.11   score   -0.6817   falls 0 of 4
  seed 1, gen 20, mean:      K =   -86.80   -86.23  -422.21   -41.31   score   -0.5566   falls 0 of 4
  seed 1, gen 40, mean:      K =   -81.82   -81.28  -398.48   -38.58   score   -0.5559   falls 0 of 4
                               best member -0.5559, 100 of 100 never fell, 16000 episodes so far
  seed 2, gen  1, mean:      K =    15.79   -93.79  -104.91    46.14   score -250.8421   falls 4 of 4
                               best member -36.8655, 2 of 100 never fell, 400 episodes so far
  seed 2, gen  5, mean:      K =   -98.07  -126.22  -233.13   -60.67   score   -0.8294   falls 0 of 4
  seed 2, gen 20, mean:      K =   -63.46   -63.15  -306.75   -29.80   score   -0.5537   falls 0 of 4
  seed 2, gen 40, mean:      K =   -58.23   -57.75  -288.07   -27.44   score   -0.5531   falls 0 of 4
                               best member -0.5531, 100 of 100 never fell, 16000 episodes so far
  seed 3, gen  1, mean:      K =   -26.05  -126.73  -166.66   158.58   score -250.8861   falls 4 of 4
                               best member -16.9124, 2 of 100 never fell, 400 episodes so far
  seed 3, gen  5, mean:      K =   -79.20  -167.80  -184.83   -69.66   score   -1.1449   falls 0 of 4
  seed 3, gen 20, mean:      K =   -68.23   -68.66  -331.45   -32.87   score   -0.5545   falls 0 of 4
  seed 3, gen 40, mean:      K =   -64.19   -63.60  -315.78   -29.98   score   -0.5538   falls 0 of 4
                               best member -0.5539, 100 of 100 never fell, 16000 episodes so far
```

## What the searches found

**Random search** finds a set that stands up within its first 10 tries, but only 26 of its 1000 tries never fell, and the best of them scores −1.2971: more than twice LQR's cost. Most of the space of gains is gains that drop the robot. Blind search spends nearly all its trials there.

**The cross-entropy method with 30 a generation** shows how a search can fail. Seed 1 starts with a generation in which one member out of 30 stands. The 3 it keeps are that one and two that fell, and their mean falls. From there the guess wanders among gains that fall a little later, and after 40 generations and 4,800 episodes it still has nothing that stands: every member scores about −250. Seed 2 started worse, with not one of 30 standing, yet by generation 5 its mean stands; seed 3 gets to −0.5515, almost exactly LQR. Same method, same settings, three outcomes. A small population leaves a search at the mercy of the luck of its first few draws.

**With 100 a generation**, keeping 10, all three seeds have a mean that stands by generation 5, and after 40 generations they score −0.5559, −0.5531 and −0.5538: within 0.9% of LQR, from no model at all. Every member of their last generations stands.

The gains they found are not LQR's. Seed 1 ends at (−81.82, −81.28, −398.48, −38.58), about twice LQR's (−39.23, −38.79, −201.90, −18.97), and the others somewhere between. For this robot, doubling or halving all four gains together barely changes the score (task 1 measures it), so the searches come to rest at different points of a long, flat valley. The search found a policy as good as LQR's, but it says nothing about why these gains work, and nothing about what will happen to them if the robot changes. LQR's derivation said both.

Then the cost. LQR needed a model and no episodes. The large-population search needed 16,000 episodes per seed. On a real balancer, 10 s each, that is 44 hours of a robot falling over, and it would need to be picked up and set going 16,000 times. That is why learning by trial is done in **simulation**, which raises the question the last part of this lesson answers: does what was learned in the simulation still work on the robot?

::: scene trial
:::

The demo replays the search with 100 a generation, seed 1. Each dot is a member of the chosen generation, drawn by its tilt gain and position gain (two of its four), green if it stood up from all four starts and red if it fell. Watch the first generation: a wide cloud, nearly all red. By generation 5 the cloud has moved and shrunk, all green, and from there it creeps towards the score of LQR, marked by the circle. The robot on the left runs the generation's mean, or the other gains from this lesson, live in your browser.

## You get what you reward

The reward is the only thing a search knows about what you want. Leave something out of it, and the search will not supply it for you. The second program rewards the tilt alone: `−tilt²/0.0025` each millisecond, nothing for the position and nothing for the force. It sounds like the essence of balancing.

```cpp file reward.cpp
// A search finds what the reward asks for. This reward forgets the robot's position.
#include <cstdio>
#include "trial.hpp"

int main() {
    Balancer b;
    CrossEntropy c;   // 100 a generation, as in search.cpp
    int falls;

    std::printf("rewarded for the tilt alone\n");
    for (unsigned seed : {1u, 2u, 3u}) {
        Gains K = search(c, b, Reward::tilt_only, {0}, 40, seed).back().mean;
        std::printf("  seed %u: K = %8.2f %8.2f %8.2f %8.2f   full score %9.4f\n", seed, K[0], K[1], K[2],
                    K[3], score(b, K, Reward::full, {0}, &falls));
        for (double seconds : {10.0, 60.0}) {
            Episode e = episode(b, K, STARTS[3], Reward::tilt_only, 0, seconds);
            std::printf("    rolling start, %2.0f s: x %8.3f m, speed %7.3f m/s, tilt %6.2f deg", seconds,
                        e.end.x, e.end.speed, e.end.tilt / DEG);
            if (e.fell >= 0) std::printf(", fell at %.2f s", e.fell);
            std::printf("\n");
        }
    }

}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 reward.cpp -o reward
./reward
```

```output
rewarded for the tilt alone
  seed 1: K =     0.02    -0.23  -542.04   -13.96   full score -192.5134
    rolling start, 10 s: x    2.984 m, speed   0.299 m/s, tilt   0.00 deg
    rolling start, 60 s: x   21.347 m, speed   0.496 m/s, tilt   0.05 deg
  seed 2: K =    -0.01    -0.28  -691.18   -17.32   full score -190.3514
    rolling start, 10 s: x    2.957 m, speed   0.291 m/s, tilt  -0.01 deg
    rolling start, 60 s: x   15.732 m, speed   0.212 m/s, tilt  -0.01 deg
  seed 3: K =    10.62   -70.82  -518.28   -34.42   full score  -22.8489
    rolling start, 10 s: x    0.717 m, speed   0.098 m/s, tilt   0.08 deg
    rolling start, 60 s: x  261.315 m, speed  35.649 m/s, tilt  90.12 deg, fell at 53.20 s
```

The search did exactly what it was asked. For seeds 1 and 2 the gains on position and speed are almost exactly 0: the robot keeps its body within 0.05° of upright and does not care at all where it is. Started rolling at 0.3 m/s, it keeps rolling: 2.98 m away after 10 s, 21.35 m after a minute, and going faster than it started. On a real robot, that is out of the door and down the stairs, perfectly upright.

Seed 3 is the more instructive failure. Its gains look more sensible, and on the full LQR score its 10 s episodes come to −22.85, far better than the others. But started rolling, it slows only to 0.098 m/s by 10 s, then speeds up; at 53.20 s it is doing 35.6 m/s, 261 m away, and it falls. Nothing in a 10 s episode could see that. **An episode's length is part of the reward**: whatever happens after it ends is something the search was never asked about.

Rewards that are satisfied in a way nobody intended are so common they have names: **reward hacking**, or **specification gaming**. Published examples include a simulated boat that scored more by circling to collect the same targets than by finishing its race, and simulated creatures that learned to exploit bugs in the physics to move. The search is not being clever or perverse. It optimises what was written. The cure is to write what is meant: here, put the position back in the reward (task 3) and run episodes long enough to see the consequences.

## From the simulation to the robot

A search done in simulation finds gains for the simulation. A real robot differs from it in many small ways, and the gains a search finds can depend on exactly the details that are wrong. This is the **reality gap**, or the **sim-to-real** problem.

One difference every real robot has is **delay**. Between the IMU measuring the tilt and the motors pushing, there is filtering, a bus, a computer's scheduling and a motor driver: 10 to 30 ms is ordinary. The simulation in `trial.hpp` can model it: the force the controller computes is applied `lag` control periods (10 ms each) later. The third program compares three sets of gains on robots with delays from 0 to 40 ms: LQR; a search done with no delay (seed 2 above); and a search in which every set of gains was scored on four robots at once, with delays of 0, 10, 20 and 30 ms.

```cpp file delay.cpp
// Gains searched on a robot whose force reaches the wheels at once, and gains searched over
// several delays, each tried with every delay from 0 to 40 ms.
#include <cstdio>
#include "trial.hpp"

int main() {
    Balancer b;
    CrossEntropy c;   // 100 a generation, as in search.cpp
    int falls;
    std::vector<std::pair<const char*, Gains>> rows = {
        {"LQR, from the model", lqr_gains(b)},
        {"searched, no delay", search(c, b, Reward::full, {0}, 40, 2).back().mean},
        {"searched, delays 0-30 ms", search(c, b, Reward::full, {0, 1, 2, 3}, 40, 1).back().mean}};
    std::printf("falls of 4, and score, for each delay\n%-25s", "delay:");
    for (int lag = 0; lag <= 4; ++lag) std::printf("%12d ms", 10 * lag);
    std::printf("\n");
    for (auto& [label, K] : rows) {
        std::printf("%-25s", label);
        for (int lag = 0; lag <= 4; ++lag) {
            double s = score(b, K, Reward::full, {lag}, &falls);
            std::printf("  %d %9.3f", falls, s);
        }
        std::printf("\n");
    }
    Gains K = rows[2].second;
    std::printf("\nsearched with delays: K = %.2f %.2f %.2f %.2f\n", K[0], K[1], K[2], K[3]);
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 delay.cpp -o delay
./delay
```

```output
falls of 4, and score, for each delay
delay:                              0 ms          10 ms          20 ms          30 ms          40 ms
LQR, from the model        0    -0.551  0    -0.591  0    -7.570  4  -325.323  4  -312.454
searched, no delay         0    -0.553  0    -0.613  0   -10.539  4  -296.378  4  -313.437
searched, delays 0-30 ms   0    -0.812  0    -0.837  0    -7.268  0   -12.330  1   -89.890

searched with delays: K = -39.79 -66.71 -128.24 -29.94
```

LQR and the search without delay behave alike, as their gains are alike. Up to 10 ms they barely notice. At 20 ms both still stand, but they rock: the body swings back and forth, by about 1.5° for LQR and 1.9° for the searched gains, for as long as the run lasts, which is why their scores fall to −7.6 and −10.5. At 30 ms both are on the floor in under two seconds, from every start.

The gains searched over delays survive 30 ms from every start, rocking by about 2.4°, and fall from only one start of four at 40 ms, a delay they never saw. They paid for it: with no delay they score −0.812, 47% worse than LQR. Their gains, (−39.79, −66.71, −128.24, −29.94), are recognisably different: a smaller gain on the tilt and larger ones on the speeds. They react less sharply to what the tilt is now and more to how fast things are changing, which is what a controller that sees the world late has to do. Nobody told the search this. It found it because the robots it was scored on were late.

Scoring a policy across many versions of the simulation, each with some property changed, is **domain randomisation** (Tobin and others, 2017). The idea is that if the policy has to work on all of them, the real robot looks like just one more. The properties to vary are the ones you are not sure of: delay, masses, friction, motor strength, sensor noise, the terrain. It costs performance on the nominal robot, and it only covers what was varied (task 4 varies the body instead). It does not extend to differences nobody thought of.

## The methods with names

The cross-entropy method treats the policy as a black box: try, score, keep the best. With four gains that works well. With the millions of weights of a neural network it would not, because the chance of a random change helping becomes tiny. The methods used for that are more economical with each trial, and each relates to something already in this course.

- **Value functions and Q-learning.** Lesson 15.1's Riccati iteration worked out `P`, where `sᵀ P s` is the cost still to come from state `s`. That is a **value function**: how good it is to be in a state. The equation it iterated, "the value here is this step's reward plus the value of where it leads", is the **Bellman equation**, and repeating it until it settles is **value iteration**. **Q-learning** (Watkins, 1989) learns the same kind of thing, the value of each action in each state, from trials alone, without A and B, by nudging its estimate towards each step's reward plus its own estimate for the next state. DQN (2015) did this with a neural network and learned to play Atari games from the screen. For a robot's continuous forces, Q-learning is usually paired with a separate policy network: DDPG and SAC.
- **Policy gradients.** Rather than keeping the best few and discarding the rest, nudge the policy's weights in the direction that makes high-return episodes more likely, by an amount that depends on how good each was. Every episode contributes. REINFORCE (Williams, 1992) is the simplest form. It can take steps that are too big and wreck a policy that was working, so **PPO**, proximal policy optimisation (Schulman and others, 2017), limits how far each update may move the policy. PPO is the method most often used today to train legged robots in simulation.
- **Simulation at scale.** Legged robots such as ANYmal have been trained to walk and get up from falls entirely in simulation, with domain randomisation and a learned model of their motors to narrow the gap (Hwangbo and others, 2019). GPU simulators now run thousands of robots in parallel, so that a policy for walking over rough ground can be trained in minutes (Rudin and others, 2021). OpenAI's robot hand that turned a Rubik's cube (2019) was trained only in simulation, with the randomisation widened automatically as it improved.

What the large methods share with this lesson is the whole of the shape: a policy, episodes, a reward that says what is wanted, a search that pushes the policy towards better returns, and a simulator that has to be close enough, or varied enough, for what is learned to carry over. What they add is the ability to search over far bigger policies, with far fewer trials for each thing learned.

When should a robot use any of this? When a model good enough for design is out of reach (contact, slipping, soft things, a whole body moving at once) and a simulator good enough for trying is not. When the model is good, as for this balancer, use it: LQR got the answer with no trials, said why it worked, and could be redesigned in a moment for a new body.

::: warn Common mistakes at this stage
- **Rewarding what is easy to measure instead of what is wanted.** A balancer rewarded for being upright rolls away (this lesson's second program). Write the whole of what you want into the reward, and then watch what the policy actually does.
- **Episodes too short to show the consequences.** A slow drift that ends in a fall after 53 s is invisible to a 10 s episode.
- **Judging a method by one seed.** The same search succeeded twice and failed once with 30 a generation. Run several seeds and report all of them.
- **Trusting a simulation's policy on the robot.** Find the things the simulation is unsure of (delay, masses, friction) and vary them while searching, then test on values the search never saw.
- **Searching when a model would do.** Sixteen thousand episodes found what LQR found in none. Learning by trial earns its cost where the model cannot be had.
:::

## Tasks

::: task 2 A long, flat valley
Score LQR's gains multiplied by 0.5, 0.75, 1.5, 2, 3 and 5. Why do the three searches end at different gains with nearly the same score?

::: solution
```text
x0.50: -0.5726 falls 0
x0.75: -0.5537 falls 0
x1.00: -0.5512 falls 0
x1.50: -0.5541 falls 0
x2.00: -0.5571 falls 0
x3.00: -0.5647 falls 0
x5.00: -10.3942 falls 0
```
From half to three times LQR's gains, the score changes by less than 4%. The score is a long, shallow valley along that direction, and a search that samples with a spread of a few units cannot tell points along it apart; it stops wherever its spread shrinks. At five times, the robot never settles: it shakes by about 0.14° for the whole run, and the force spent shaking it costs. Gains that large are too sharp for a controller that acts only every 10 ms.
:::
:::

::: task 3 How many to keep
Run the search with 100 a generation, keeping 2, 5, 10, 20 and 50, three seeds each. Record the final mean's score and the first generation whose mean stands.

::: solution
```text
elite  2: seeds end at -0.5557, -1.1121, -0.8037; mean first stands at generation 1, 1, 1
elite  5:              -0.5557, -0.5524, -0.5658;                            2, 2, 2
elite 10:              -0.5559, -0.5531, -0.5538;                            3, 2, 3
elite 20:            -250.4052, -1.0274, -0.9753;                    never, 6, 12
elite 50:            -250.4348, -250.5890, -250.4991;                never, never, never
```
Keeping 2 jumps straight to whatever stood first, then narrows so quickly that two seeds stop far from the best: the guess has collapsed onto a mediocre spot before exploring. Keeping 50, half the population, averages in so many fallers that the mean never stands. Between them, 5 to 10 is the useful range here. The elite fraction trades exploring (a wide guess) against exploiting (moving quickly to what worked).
:::
:::

::: task 3 Put the position back
Search with the reward `−(x²/0.04 + tilt²/0.0025)`, without the force. Does it come home? How do its gains compare with LQR's?

::: solution
Three seeds: (−96.95, −93.48, −455.22, −35.95), (−98.00, −94.35, −458.95, −36.21) and (−70.87, −68.41, −338.07, −27.00). Every one comes home (the start leaning 5° ends at x = 0.0000) and scores between −0.5688 and −0.5768 on the full reward, close to LQR. With the force free, the gains come out about twice as large: from 5° they hit the 10 N limit in 4 to 7 control steps of 1000, where LQR does in 2. Here the force term cost little; on a real robot, large gains also multiply the sensor noise (lesson 15.1's filter) into the motors, which the simulation does not have, so it would have mattered.
:::
:::

::: task 2 Random search, longer and less blind
Run random search for 10,000 and 20,000 tries. Then run 4,000 tries with each gain drawn only from negative values, (0 to −300, 0 to −300, 0 to −600, 0 to −100).

::: solution
```text
random 4000 tries (16000 episodes): 114 never fell, best -0.9891
random 10000 tries (40000 episodes): 326 never fell, best -0.6988
random 20000 tries (80000 episodes): 643 never fell, best -0.6988
signs known, 4000 tries: 1512 never fell, best -0.5633
```
With as many episodes as the cross-entropy method used, 16,000, random search is still 79% worse than LQR, and 80,000 do not beat −0.6988. Knowing only the signs of the gains, from lesson 15.1's reasoning, raises the share that stand from 3% to 38% and gets within 2.2% of LQR in 4,000 tries. A little knowledge of the robot is worth a great many trials: this is why real learning methods start from a sensible policy and a sensible range whenever they can.
:::
:::

::: task 4 A taller body
Score each set of gains on bodies whose centre of mass is 0.10 to 0.45 m above the axle (0.20 is the robot; the body's inertia grows with its length). Then search over three bodies at once, 0.15, 0.20 and 0.30 m, as domain randomisation, with three seeds, and test on all of them.

::: solution
```text
centre of mass:         0.10        0.20        0.30        0.35        0.40        0.45
LQR                 0 -0.537    0 -0.551    0 -0.753    4 -330.9    4 -351.6    4 -331.5
searched, nominal   0 -0.645    0 -0.553    0 -0.795    4 -346.2    4 -338.8    4 -327.6
bodies, seed 1      0 -11.50    0 -0.586    0 -0.676    2 -202.7    4 -339.2    4 -320.8
bodies, seed 2      0 -11.05    0 -0.563    0 -0.613    0 -0.739    4 -363.3    4 -383.4
bodies, seed 3      0 -11.29    0 -0.560    0 -0.662    2 -167.0    4 -330.5    4 -316.8
```
(falls of 4, then the score.) The gains found for the robot alone fall from every start at 0.35 m. Searched over three bodies, they do better on 0.30 m, which they saw, and seed 2 survives 0.35 m, which it did not; seeds 1 and 3 survive half the starts there. None survives 0.40 m. And on the short 0.10 m body, which was outside the range they saw the other way, they stay up but shake (scores near −11). Domain randomisation helps within, and a little beyond, the range it covers; outside it, there is no promise.
:::
:::

::: task 3 Other seeds, other delays
Run the search over delays of 0 to 30 ms with seeds 2 and 3, and test them as `delay.cpp` does.

::: solution
```text
delay:                       0 ms           10 ms          20 ms          30 ms          40 ms
delays 0-30 ms, seed 2   0    -0.698  0    -0.822  0    -9.027  0   -13.924  1   -98.993
delays 0-30 ms, seed 3   0    -0.734  0    -0.779  0    -8.411  0   -12.914  1   -98.343
```
Both behave like seed 1: they stand at 30 ms from every start, fall from one start in four at 40 ms, and give up 27 to 33% at 0 ms. The result is a property of searching over delays, not of a lucky seed.
:::
:::

## Check yourself

::: check
Q: What does learning by trial need that learning from demonstrations does not?
* A reward that scores how well each trial went
- A person who can do the task
- A linear model of the robot
Why: Nobody shows the robot what to do; it only finds out how well it did.

Q: Why does the fall penalty in this lesson grow with the time left?
* So that falling later scores better than falling sooner, which gives a search a direction before anything stands
- So that falls are always worse than any standing run
- To make the episode shorter
Why: When every trial falls, "fell later" is the only signal there is.

Q: A balancer rewarded only for keeping its body upright learns to roll away. Why?
* Nothing in the reward cared about the position, so the search had no reason to control it
- The search failed to converge
- The simulation was wrong
Why: A search optimises what is written in the reward, not what was meant.

Q: Why might gains found in simulation fail on the real robot?
* The real robot differs, in delay, masses or friction, and the gains may depend on exactly those details
- Gains found by search are always worse than designed ones
- The real robot's reward is different
Why: Domain randomisation searches over versions of the simulation so the real robot looks like one more.

Q: How is lesson 15.1's Riccati iteration related to reinforcement learning?
* Its P is a value function, and the iteration is value iteration on the Bellman equation for a linear model with a quadratic cost
- It is a policy gradient method
- It is unrelated: LQR uses a model and learning does not
Why: Q-learning learns the same kind of value from trials, without A and B.
:::

## Key terms

| Term | Meaning |
|---|---|
| Reinforcement learning | Learning a policy from trials and the rewards they earn, without examples of the right action. |
| Episode | One trial: a start, the policy run for a while, an end. |
| Reward, return | The score for each step, and its total over an episode. |
| Random search | Trying policies drawn blindly and keeping the best. |
| Cross-entropy method | Drawing a population from a guess, keeping the elite, and moving the guess to them. |
| Population, elite | The policies tried in a generation, and the best of them, kept. |
| Evolution strategies | Searches that keep a population and breed each generation from the best of the last. |
| Reward hacking, specification gaming | A policy scoring well in a way the reward's author did not intend. |
| Reality gap, sim-to-real | The difference between a simulation and the robot, and getting what was learned in one to work on the other. |
| Domain randomisation | Training across many versions of a simulation, with uncertain properties varied, so the policy works on all of them. |
| Value function | How good it is to be in a state: the return still to come from it. |
| Bellman equation | The value of a state is this step's reward plus the value of the state it leads to. |
| Q-learning | Learning the value of each action in each state from trials, by the Bellman equation. |
| Policy gradient, PPO | Moving a policy's weights towards actions that earned more return; PPO limits each move's size. |
