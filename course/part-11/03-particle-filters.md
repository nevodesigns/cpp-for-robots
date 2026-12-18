title: Particle filters
minutes: 90
robot: The robot is switched on in the room of lessons 1.5 to 2.1, 6 metres by 5, with a cabinet against the top wall. It has the room's floor plan, but no idea where in the room it is, or which way it faces. Its lidar sees the front half of the world. A Kalman filter cannot start from "anywhere", and lesson 11.2 showed it can lock on to the wrong answer and never let go. This lesson keeps 5,000 guesses at once, scattered over the whole room. Each lidar scan makes the guesses that explain it more numerous and the others die out. After one scan, the guesses gather in two places, because a rectangular room looks the same turned round; once the robot turns and sees the cabinet, one place wins. Three metres later, it knows where it is to within 6 cm.
can:
  - represent what the robot believes as a cloud of weighted guesses, called particles
  - write a particle filter's three steps: move, weigh, resample
  - work out what a lidar should read from a pose on a map, by casting rays against walls
  - keep weights from underflowing to zero, by working with their logarithms
  - explain why the sensor model should be wider than the real sensor noise, and why many particles are needed
---

## Before you start

::: check
Q: In lesson 11.2, why did the filter settle 2.5 m wrong?
* It kept one guess, and every sighting was matched to the neighbouring reflector, consistently
- Its sensors were broken
- It had too few reflectors
Why: A Kalman filter holds a single guess. This lesson holds thousands.

Q: In lesson 11.1, 500 simulated robots given the same commands ended up in a spread-out cloud. What did that cloud show?
* All the places the robot could really be, given only its odometry
- The odometry's mistakes
- Nothing useful
Why: A particle filter is exactly such a cloud, with the lidar pruning it.
:::

## A cloud of guesses

A Kalman filter describes what the robot believes with one estimate and a covariance: an ellipse. That works when there is one answer, roughly where the filter thinks. It cannot say "either here, or over there, but nowhere in between", and it cannot start from "anywhere in the room".

A **particle filter** describes the belief as a cloud of **particles**: each one a complete guess at the pose (x, y and heading). Where the cloud is dense, the robot is probably there. A cloud can be any shape: spread over the whole room, in two clumps, along a corridor. Lesson 11.1's 500 robots were exactly such a cloud.

Every time the robot moves and scans, the filter does three things:

1. **Move.** Move every particle by the odometry, each with its own random error, as in lesson 11.1. The cloud spreads.
2. **Weigh.** For each particle, ask: if the robot really were here, what would the lidar read? Compare with what it did read. A particle that explains the scan well gets a large weight; one that does not, a tiny weight.
3. **Resample.** Draw a new set of particles from the old one, choosing each in proportion to its weight. Good guesses are copied several times; bad ones vanish.

The total number of particles stays the same. Over several scans, they gather wherever the scans make sense.

## What should the lidar read?

To weigh a particle, the filter needs the range the lidar would read along each beam, from that particle's pose, given the map. This is **ray casting**: follow a ray from the pose and find the first wall it hits.

The map is a list of walls, each a straight segment from `(x0, y0)` to `(x1, y1)`. A ray starts at `p` and goes in direction `d`; a wall starts at `a` and goes along `e = b - a`. They meet where `p + t d = a + u e`. Solving these two equations (x and y) gives, with lesson 7.1's cross product in 2D, `cross(a, b) = a.x × b.y - a.y × b.x`, a single number:

```text
t = cross(a - p, e) / cross(d, e)       how far along the ray
u = cross(a - p, d) / cross(d, e)       how far along the wall: 0 at a, 1 at b
```

The ray hits the wall if `t > 0` (in front of the robot) and `u` is between 0 and 1 (within the wall's ends). The range is the smallest such `t` over all the walls. If `cross(d, e)` is zero, the ray and the wall are parallel and never meet.

## How heavy is a guess?

Each of the 9 beams gives an error `e` between the real reading and the expected one. Treating them as independent normal errors (lesson 10.1), the weight is

```text
weight = exp(-e₁² / 2σ²) × exp(-e₂² / 2σ²) × ... × exp(-e₉² / 2σ²)
```

Two practical problems, and their fixes:

- **Underflow.** For a particle on the wrong side of the room, the errors are metres. With `σ = 0.05`, a single beam 3 m out gives `exp(-1800)`, which a `double` cannot hold: it becomes exactly 0. If every particle is 0, the weights cannot be compared at all. The fix is to work with the **logarithm** of the weight, which is just the sum of `-e² / 2σ²`, then subtract the largest log weight from all of them before taking `exp`. The best particle gets weight 1, and nothing that matters underflows.
- **The sensor model must be wide.** The real lidar's noise is 5 cm, but the filter uses `σ = 0.5 m`. A particle is never exactly at the true pose; with a 5 cm model, one 20 cm away looks impossibly bad, and the whole cloud collapses onto whichever single particle happens to be closest after the first scan. Task 2 shows how badly that goes. A wide model lets "close" particles survive while the cloud homes in.

## Resampling

Picking each new particle by a separate random draw works, but by chance can lose good particles. **Low-variance resampling** draws once: lay the weights end to end along a line, pick a random starting point within the first `total / count`, then step along in equal steps of `total / count`, taking whichever particle each step lands in. A particle with twice the average weight is taken exactly twice, or nearly; only the starting point is random.

## In C++

::: scene particles
count: 3000
sd: 0.5
:::

```cpp run
#include <algorithm>
#include <cmath>
#include <iostream>
#include <random>
#include <vector>

const double pi = 3.14159265358979;

struct Pose {
    double x, y, heading;
};
struct Wall {
    double x0, y0, x1, y1;
};

double cross(double ax, double ay, double bx, double by) {     // lesson 7.1's cross product, in 2D: a number
    return ax * by - ay * bx;
}

// how far a ray from (x, y) at this angle goes before it hits a wall
double cast(const std::vector<Wall>& walls, double x, double y, double angle) {
    double dx = std::cos(angle), dy = std::sin(angle), nearest = 10.0;     // the lidar's limit: 10 m
    for (const Wall& w : walls) {
        double ex = w.x1 - w.x0, ey = w.y1 - w.y0;
        double denom = cross(dx, dy, ex, ey);
        if (std::abs(denom) < 1e-12) continue;      // parallel: never meets
        double fx = w.x0 - x, fy = w.y0 - y;
        double t = cross(fx, fy, ex, ey) / denom;   // how far along the ray
        double u = cross(fx, fy, dx, dy) / denom;   // how far along the wall, 0 to 1
        if (t > 0 && u >= 0 && u <= 1 && t < nearest) nearest = t;
    }
    return nearest;
}

std::vector<Wall> make_room() {                     // lessons 1.5 to 2.1's room, with a cabinet against the top wall
    return {{0, 0, 6, 0}, {6, 0, 6, 5}, {6, 5, 0, 5}, {0, 5, 0, 0},
            {2.5, 4.4, 3.5, 4.4}, {3.5, 4.4, 3.5, 5}, {2.5, 5, 2.5, 4.4}};
}

bool free_space(double x, double y) {               // somewhere a robot could be
    if (x < 0.2 || x > 5.8 || y < 0.2 || y > 4.8) return false;
    return !(x > 2.3 && x < 3.7 && y > 4.2);
}

const int beams = 9;                                // a lidar that sees the front half, every 22.5 degrees
double beam_angle(double heading, int b) {
    return heading - pi / 2 + pi * b / (beams - 1);
}

double wrap(double a) {
    return std::remainder(a, 2 * pi);               // into -pi to pi
}

int main() {
    const int count = 5000;
    const double model_sd = 0.5;                    // how far a reading may be from the expected one
    std::vector<Wall> walls = make_room();
    std::mt19937 gen(31);
    std::uniform_real_distribution<double> rx(0, 6), ry(0, 5), rh(-pi, pi), r01(0, 1);
    std::normal_distribution<double> unit(0, 1);

    std::vector<Pose> particles;                    // no idea where it is: guesses all over the room
    while (static_cast<int>(particles.size()) < count) {
        Pose p{rx(gen), ry(gen), rh(gen)};
        if (free_space(p.x, p.y)) particles.push_back(p);
    }
    std::vector<double> log_w(count), w(count);

    Pose truth{1.0, 2.5, pi};                       // really: 1 m from the left wall, facing it
    for (int step = 1; step <= 45; ++step) {
        double forward = 0, turn = 0;               // stand still 3 scans, turn round in 12, drive 3 m in 30
        if (step > 3 && step <= 15) turn = 15 * pi / 180;
        if (step > 15) forward = 0.1;

        truth.heading += turn * (1 + 0.02 * unit(gen));
        double moved = forward * (1 + 0.02 * unit(gen));
        truth.x += moved * std::cos(truth.heading);
        truth.y += moved * std::sin(truth.heading);

        for (Pose& p : particles) {                 // 1. move each guess by the odometry, plus its own noise
            p.heading += turn + (0.02 * turn + 0.01) * unit(gen);
            double d = forward + (0.05 * forward + 0.01) * unit(gen);
            p.x += d * std::cos(p.heading);
            p.y += d * std::sin(p.heading);
        }

        std::vector<double> scan(beams);            // what the lidar really reads
        for (int b = 0; b < beams; ++b) {
            scan[b] = cast(walls, truth.x, truth.y, beam_angle(truth.heading, b)) + 0.05 * unit(gen);
        }

        double best = -1e300;                       // 2. weigh each guess by how well it explains the scan
        for (int k = 0; k < count; ++k) {
            const Pose& p = particles[k];
            double lw = -1e9;                       // inside a wall: as good as impossible
            if (free_space(p.x, p.y)) {
                lw = 0;
                for (int b = 0; b < beams; ++b) {
                    double e = scan[b] - cast(walls, p.x, p.y, beam_angle(p.heading, b));
                    lw -= e * e / (2 * model_sd * model_sd);
                }
            }
            log_w[k] = lw;
            best = std::max(best, lw);
        }
        double total = 0;
        for (int k = 0; k < count; ++k) {
            w[k] = std::exp(log_w[k] - best);       // the best guess gets weight 1, so nothing underflows to 0
            total += w[k];
        }

        std::vector<Pose> next;                     // 3. resample: draw guesses in proportion to their weights
        next.reserve(count);
        double pointer = r01(gen) * total / count, running = w[0];
        int k = 0;
        for (int m = 0; m < count; ++m) {
            while (running < pointer && k < count - 1) running += w[++k];
            next.push_back(particles[k]);
            pointer += total / count;
        }
        particles = next;

        if (step <= 3 || step % 6 == 3) {
            int near = 0, mirror = 0;
            double mx = 0, my = 0, ms = 0, mc = 0;
            for (const Pose& p : particles) {
                mx += p.x;
                my += p.y;
                ms += std::sin(p.heading);
                mc += std::cos(p.heading);
                if (std::hypot(p.x - truth.x, p.y - truth.y) < 0.5 && std::abs(wrap(p.heading - truth.heading)) < 0.5) ++near;
                if (std::hypot(p.x - (6 - truth.x), p.y - (5 - truth.y)) < 0.5 && std::abs(wrap(p.heading - truth.heading - pi)) < 0.5) ++mirror;
            }
            mx /= count;
            my /= count;
            double spread = 0;
            for (const Pose& p : particles) spread += (p.x - mx) * (p.x - mx) + (p.y - my) * (p.y - my);
            std::cout << "step " << step << ": " << near << " guesses near the truth, " << mirror << " near its mirror image; average "
                      << 100 * std::hypot(mx - truth.x, my - truth.y) << " cm out, heading " << wrap(std::atan2(ms, mc) - truth.heading) * 180 / pi
                      << " deg out, spread " << 100 * std::sqrt(spread / count) << " cm\n";
        }
    }
}
```

```output
step 1: 2354 guesses near the truth, 842 near its mirror image; average 137.564 cm out, heading 19.4993 deg out, spread 171.094 cm
step 2: 3451 guesses near the truth, 1001 near its mirror image; average 100.258 cm out, heading 6.1289 deg out, spread 161.391 cm
step 3: 4083 guesses near the truth, 752 near its mirror image; average 71.9518 cm out, heading 3.12198 deg out, spread 136.95 cm
step 9: 4561 guesses near the truth, 357 near its mirror image; average 42.5794 cm out, heading 1.75258 deg out, spread 107.712 cm
step 15: 5000 guesses near the truth, 0 near its mirror image; average 13.6621 cm out, heading 0.119582 deg out, spread 20.1191 cm
step 21: 5000 guesses near the truth, 0 near its mirror image; average 10.8842 cm out, heading 2.05315 deg out, spread 14.4029 cm
step 27: 5000 guesses near the truth, 0 near its mirror image; average 10.4978 cm out, heading 2.44586 deg out, spread 9.40673 cm
step 33: 5000 guesses near the truth, 0 near its mirror image; average 8.97907 cm out, heading 1.77007 deg out, spread 7.77659 cm
step 39: 5000 guesses near the truth, 0 near its mirror image; average 7.39733 cm out, heading 1.57526 deg out, spread 7.09663 cm
step 45: 5000 guesses near the truth, 0 near its mirror image; average 6.03715 cm out, heading 1.19595 deg out, spread 6.75061 cm
```

The program is long, but each part is short: `cast` is the ray casting above, and the loop is the three numbered steps. "Near the truth" means within 50 cm and about 30 degrees of the real pose; "near its mirror image" means near the pose turned half round about the room's centre, `(6 - x, 5 - y)`, facing the other way. The heading's average uses the sines and cosines, not the angles themselves, because the average of 179 and -179 degrees should be 180, not 0.

## Reading the run

**After one scan**, the 5,000 guesses spread over the room have already gathered: 2,354 near the truth and 842 near its mirror image, with the rest still scattered. The robot is standing 1 m from the left wall, facing it; from 1 m from the right wall, facing that, the front half of the room looks exactly the same. Nothing in the scan can tell these apart, so both survive. The proportions between them are chance: resampling copies particles at random, and a clump can grow or shrink by luck.

**The average is meaningless while there are two clumps.** At step 3 it is 72 cm from the truth, somewhere between the clumps, where no particle and no robot is. A particle filter's answer is the cloud; summarise it with an average only when there is one clump.

**Turning round settles it.** As the robot turns, the cabinet comes into view. Guesses in the mirror clump expect to see an empty stretch of wall there, and die out: 357 left at step 9, none by step 15. From then on, the cloud is one clump, and the average means something.

**Driving sharpens it.** Each scan from a new place adds information: the spread shrinks from 20 cm at step 15 to 7 cm at step 45, and the average ends 6 cm out, with the heading about 1 degree out. The spread and the real error agree, so the cloud is honest.

## What it costs, and where it is used

Each step casts `5000 × 9 = 45,000` rays, each against 7 walls. That is the price of keeping every possibility alive: a particle filter does hundreds of times the arithmetic of a Kalman filter. The usual trick is to use many particles only while the robot is lost, and far fewer once the cloud is one tight clump (adaptive particle filters do this automatically).

This is **Monte Carlo localisation**, and it is how most indoor robots find themselves on a map: the `amcl` package in ROS 2's navigation stack is a particle filter of exactly this kind, with a lidar, a map and odometry.

::: warn Common mistakes at this stage
- **Multiplying many small weights.** They underflow to zero. Add log weights, and subtract the largest before `exp`.
- **A sensor model as narrow as the sensor.** The cloud collapses on the first scan onto whichever particle is closest, which may be the wrong one.
- **Too few particles.** Fine once the robot knows where it is; not enough to find it in the first place.
- **Averaging a cloud with two clumps.** Report the clumps, or wait until there is one.
- **Averaging angles directly.** Average their sines and cosines, then use `atan2`.
- **No way back.** Once every particle is in the wrong place, nothing can fix it unless fresh guesses are added (task 4).
:::

## Tasks

::: task 3 Rays by hand
The robot stands at (1, 2.5) facing the left wall (heading 180 degrees). Beam 0 points 90 degrees to the robot's right, beam 4 straight ahead and beam 2 between them. What does the lidar read on each?

::: solution
Beam 0 points along +y (straight up the map): it hits the top wall at y = 5, a range of 2.5 m. Beam 4 points along -x: it hits the left wall at 1.0 m. Beam 2 points up and left at 45 degrees, direction `(-0.707, 0.707)`: it reaches x = 0 after `1 / 0.707 = 1.41 m`, at y = 3.5, still below the top wall, so 1.41 m. From (5, 2.5) facing right, the readings would be the same: that is the mirror image.
:::
:::

::: task 5 A narrow sensor model
Run the filter 20 times with seeds 1 to 20, and count how often the clump that wins at the end is near the truth, near its mirror image, or neither. Do it with `model_sd` 0.05 (the lidar's real noise), 0.2 and 0.5.

::: solution
With 5,000 particles: `model_sd` 0.05 ends near the truth 11 times and on the mirror image 9 times, a coin toss; 0.2, 15 and 5; 0.5, all 20 near the truth. With the narrow model, the first scan, which cannot tell the truth from its mirror, already kills all but a handful of particles, and they are in one clump or the other by luck. With the wide model, both clumps survive until the cabinet decides between them. A sensor model should allow for the particles' own error, not just the sensor's.
:::
:::

::: task 4 Fewer particles
Repeat the 20 runs with 500 particles and `model_sd` 0.5. And with the original seed, 31, what do the average and the spread do?

::: solution
12 near the truth, 7 on the mirror image, 1 lost: unreliable. With seed 31 it happens to choose right, but by step 9 its 500 particles are in one tight clump with a spread of 3 cm, while the average is 25 cm out: it has collapsed onto a few slightly wrong guesses and is overconfident. It only works its way back to 7 cm by the end, as driving adds noise and new scans. There were simply not enough particles near the true pose at the start.
:::
:::

::: task 5 Kidnapped
At step 30, pick the robot up and put it down at (4.5, 1.0), facing up the room. What happens? What could fix it?

::: solution
It never recovers. By step 30 all 5,000 particles are in one tight clump at the old place. None is anywhere near the new one, so no amount of weighing can find it: the filter ends 90 cm out, with a heading 104 degrees wrong, and a spread of only 5 cm. This is the **kidnapped robot problem**. The usual fix is to replace a few particles every step with fresh random guesses anywhere in the room, more of them when even the best weights are poor. With 2% fresh guesses, in four tries from different places in this symmetric room, the filter three times settled on the mirror image of the new pose, and once was still searching at the end: recovery is possible, but slow, and the room's symmetry makes it harder.
:::
:::

## Check yourself

::: check
Q: What does each particle represent?
* One complete guess at the robot's pose
- One lidar reading
- One wall of the map
Why: The cloud of guesses is the belief.

Q: Why does the filter work with the logarithms of the weights?
- It is faster
* Products of many small numbers underflow to zero; sums of their logarithms do not
- Weights must be negative
Why: Subtract the largest log weight before `exp`, and the best particle gets weight 1.

Q: After the first scan, the particles were in two clumps. Why?
* From the true pose and its mirror image, the front half of the room looks the same
- The filter had a bug
- The lidar was noisy
Why: Only the cabinet broke the symmetry, and the robot could not see it yet.

Q: The lidar's noise is 5 cm. Why use a sensor model with `σ = 0.5 m`?
- To make the filter faster
* So particles near, but not exactly at, the true pose survive while the cloud homes in
- Because the lidar is worse than it says
Why: With a 5 cm model, the cloud collapses on the first scan, often onto the wrong clump.
:::

## Key terms

| Term | Meaning |
|---|---|
| Particle | One guess at the robot's pose. |
| Particle filter | A filter that represents its belief as a cloud of particles: move, weigh, resample. |
| Ray casting | Finding where a ray from a pose first hits the map, to predict a reading. |
| Log weight | The logarithm of a particle's weight; sums of them do not underflow. |
| Resampling | Drawing a new set of particles in proportion to their weights. |
| Low-variance resampling | Resampling with one random number and equal steps, so good particles are not lost by chance. |
| Global localisation | Finding the pose with no idea where to start. |
| Kidnapped robot problem | Recovering when the robot is moved without its odometry knowing. |
| Monte Carlo localisation | A particle filter for finding a robot on a map. |
