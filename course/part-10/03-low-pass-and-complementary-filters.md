title: Low-pass and complementary filters
minutes: 70
robot: Lesson 10.2 left the robot with two tilt sensors and a problem. The gyro is smooth but drifts: 18 degrees out after a minute. The accelerometer never drifts but jumps by several degrees every reading. A self-balancing robot, a drone, or a rover deciding whether a slope is too steep needs a tilt that is smooth *and* stays true, updated a hundred times a second. Smoothing the accelerometer alone makes it slow to notice real changes. The answer is the complementary filter, which fits in one line of code: let the gyro handle quick changes and the accelerometer correct the long-term drift. It runs in countless drones and balancing robots, and it is a good first look at what lesson 10.4's Kalman filter does properly.
can:
  - write a first-order low-pass filter, and choose its time constant
  - explain the trade-off every low-pass filter makes between smoothness and lag
  - write a complementary filter that combines a gyro and an accelerometer
  - choose its `alpha`, and say what it does to lag, noise and drift
  - say what the complementary filter still gets wrong, and why
---

## Before you start

::: check
Q: In lesson 10.2, which tilt sensor was good over short times, and which over long times?
* The gyro over short times, the accelerometer over long ones
- The accelerometer over short times, the gyro over long ones
- Both over all times
Why: The gyro drifts slowly but is smooth; the accelerometer is noisy but centred. This lesson takes the best of each.
:::

## The low-pass filter

The simplest smoothing filter keeps a running estimate, and moves it a small fraction of the way towards each new reading:

```text
estimate += a × (reading - estimate)        with   a = dt / (τ + dt)
```

`τ` (tau) is the **time constant**, in seconds. After a sudden change, the estimate covers about 63% of the gap in one time constant, 86% in two and 95% in three. It is called a **low-pass** filter because slow changes pass through it and fast flicker is smoothed out. It is lesson 5.1's moving average, but it needs no buffer: one number of memory.

Every low-pass filter makes the same trade. A long `τ` averages many readings and is smooth, but it is slow to follow a real change. A short `τ` follows quickly, but lets the noise through. You cannot have both, because the filter cannot tell a real change from noise. It only knows that something is different from what it expected.

As a struct, with lesson 3.1's state kept inside:

```cpp
struct LowPass {
    double tau, value = 0.0;                   // tau: the time constant, in seconds
    double update(double x) {
        value += dt / (tau + dt) * (x - value);
        return value;
    }
};
```

## The complementary filter

The gyro is good at exactly what the low-pass filter is bad at: following quick changes without noise. And the accelerometer is good at what the gyro is bad at: staying true over a long time. So use each for what it does well:

```text
angle = alpha × (angle + gyro_rate × dt) + (1 - alpha) × accel_angle
```

Each tick, the filter moves its angle by what the gyro says happened in the last `dt`, which is quick and smooth. Then it pulls that result a tiny fraction, `1 - alpha`, towards the accelerometer's angle. With `alpha = 0.98` at 100 ticks a second, it takes 98% of its answer from the gyro and 2% from the accelerometer, every tick.

The 2% is enough. A gyro drift that builds up is pulled back towards the accelerometer's angle a little every tick, so it never grows. And the accelerometer's noise, mixed in at only 2% a tick, is averaged over many ticks. The name comes from the two weights, `alpha` and `1 - alpha`, which complement each other: they add up to 1.

```cpp
struct Complementary {
    double alpha, angle = 0.0;                 // alpha: how much to trust the gyro each tick
    double update(double gyro_rate, double accel_angle) {
        angle = alpha * (angle + gyro_rate * dt) + (1.0 - alpha) * accel_angle;
        return angle;
    }
};
```

`alpha` sets a time constant too: `τ = alpha × dt / (1 - alpha)`, 0.49 s for 0.98 at 100 ticks a second. Over times shorter than `τ` the filter follows the gyro; over longer times, the accelerometer.

## Trying them all

The robot stands on a table that tilts from flat to 5 degrees over half a second, five seconds in, then holds. It has lesson 10.2's gyro (bias 0.3 degrees a second) and accelerometer (shaken by 0.5 m/s²):

::: scene comp
alpha: 0.98
tau: 0.2
:::

```cpp run
#include <cmath>
#include <iostream>
#include <random>
#include <vector>

const double pi = 3.14159265358979, g = 9.81, dt = 0.01;

double true_tilt(double t) {                   // flat, then onto the 5 degree ramp over half a second
    if (t < 5.0) return 0.0;
    if (t < 5.5) return 10.0 * (t - 5.0);
    return 5.0;
}

// how far off a tilt estimate was, on average and how much it wobbled, over the last 10 seconds
void report(const char* name, const std::vector<double>& errors, double reached) {
    double mean = 0.0, var = 0.0;
    for (double e : errors) mean += e;
    mean /= errors.size();
    for (double e : errors) var += (e - mean) * (e - mean);
    std::cout << name << ": off by " << mean << " deg, wobbles " << std::sqrt(var / (errors.size() - 1)) << " deg";
    if (reached >= 0) std::cout << ", reached 4.5 deg " << reached << " s after the ramp began";
    std::cout << "\n";
}

struct LowPass {
    double tau, value = 0.0;                   // tau: the time constant, in seconds
    double update(double x) {
        value += dt / (tau + dt) * (x - value);
        return value;
    }
};

struct Complementary {
    double alpha, angle = 0.0;                 // alpha: how much to trust the gyro each tick
    double update(double gyro_rate, double accel_angle) {
        angle = alpha * (angle + gyro_rate * dt) + (1.0 - alpha) * accel_angle;
        return angle;
    }
};

int main() {
    std::mt19937 gen(11);
    std::normal_distribution<double> gyro_noise(0.0, 0.2), accel_noise(0.0, 0.5);
    const double gyro_bias = 0.3;

    double gyro = 0.0;
    LowPass slow{1.0}, quick{0.2};
    Complementary comp{0.98};
    std::vector<double> e_acc, e_gyro, e_slow, e_quick, e_comp;
    double r_slow = -1, r_quick = -1, r_comp = -1;

    for (int i = 1; i <= 2000; ++i) {          // 20 seconds
        double t = i * dt, tilt = true_tilt(t);
        double rate = (tilt - true_tilt(t - dt)) / dt + gyro_bias + gyro_noise(gen);
        double ax = g * std::sin(tilt * pi / 180) + accel_noise(gen);
        double az = g * std::cos(tilt * pi / 180) + accel_noise(gen);
        double acc = std::atan2(ax, az) * 180 / pi;

        gyro += rate * dt;
        double s = slow.update(acc), q = quick.update(acc), c = comp.update(rate, acc);

        if (r_slow < 0 && s >= 4.5) r_slow = t - 5.0;
        if (r_quick < 0 && q >= 4.5) r_quick = t - 5.0;
        if (r_comp < 0 && c >= 4.5) r_comp = t - 5.0;
        if (t > 10.0) {
            e_acc.push_back(acc - tilt);
            e_gyro.push_back(gyro - tilt);
            e_slow.push_back(s - tilt);
            e_quick.push_back(q - tilt);
            e_comp.push_back(c - tilt);
        }
    }
    report("accelerometer alone  ", e_acc, -1);
    report("gyro alone           ", e_gyro, -1);
    report("low-pass, tau 1 s    ", e_slow, r_slow);
    report("low-pass, tau 0.2 s  ", e_quick, r_quick);
    report("complementary, 0.98  ", e_comp, r_comp);
}
```

```output
accelerometer alone  : off by 0.0224413 deg, wobbles 2.7868 deg
gyro alone           : off by 4.59873 deg, wobbles 0.897528 deg
low-pass, tau 1 s    : off by 0.0468476 deg, wobbles 0.118321 deg, reached 4.5 deg 2.71 s after the ramp began
low-pass, tau 0.2 s  : off by 0.0310153 deg, wobbles 0.404649 deg, reached 4.5 deg 0.96 s after the ramp began
complementary, 0.98  : off by 0.19184 deg, wobbles 0.215636 deg, reached 4.5 deg 0.47 s after the ramp began
```

The "off by" column is the average error over the last 10 seconds; "wobbles" is the standard deviation of the error (lesson 10.1).

- **The accelerometer alone** is centred, but wobbles by 2.8 degrees. Useless for balancing.
- **The gyro alone** is 4.6 degrees out on average, and getting worse.
- **The low-pass filters** show the trade. With `τ = 1 s` the wobble is down to 0.12 degrees, but it takes 2.7 seconds to notice the tilt. With `τ = 0.2 s` it notices in about a second, but wobbles 0.4 degrees. A balancing robot would have fallen over either way.
- **The complementary filter** reaches 4.5 degrees in 0.47 s. The table itself only got there at 0.45 s, so the filter keeps up with the real tilt, because the gyro saw it happen. And it wobbles only 0.22 degrees: half the quick low-pass filter's noise, at twice its speed.

The demo plots all of them. Move `alpha` and the low-pass filter's `τ`, and watch the lag and the wobble trade against each other. In 3D, the robot rides the tilting table, with two outlines showing what the low-pass and complementary filters believe.

## What it still gets wrong

The complementary filter is not perfect, and the run shows where:

- **A small offset from the gyro bias.** It is 0.19 degrees off on average. Every tick, the bias pushes the angle up by `0.3 × 0.01`, and the accelerometer has to pull it back. They balance with the angle slightly too high, by about `bias × τ`, which is 0.15 degrees here. Subtracting a calibrated bias (lesson 10.2's task) removes most of it.
- **It believes the accelerometer about the direction of gravity.** When the robot speeds up or brakes for longer than `τ`, the accelerometer's false tilt (lesson 10.2) leaks in. Task 3 measures how much.
- **`alpha` is a fixed guess.** It does not know how noisy the sensors really are, or that the robot has just gone over a bump and the accelerometer should be trusted less for a moment. A Kalman filter works out the right weight every tick, from the sensors' variances. That is lesson 10.4.

::: warn Common mistakes at this stage
- **Mixing units.** The gyro rate and the accelerometer angle must both be in degrees, or both in radians.
- **`alpha` without `dt`.** The time constant depends on both. Change the loop rate and the same `alpha` behaves differently.
- **A filter that starts at zero on a slope.** At start-up, set the filter's angle to the accelerometer's angle (or an average of a few readings), not to zero.
- **Smoothing too much.** A long time constant hides real changes. Choose the shortest one that makes the noise acceptable.
- **Forgetting that a low-pass filter lags.** A controller using a smoothed signal reacts late, and a delay in a loop makes it swing, as lesson 9.6's slow inner loop did.
:::

## Tasks

::: task 5 Choose alpha
Run the complementary filter with `alpha` of 0.9, 0.98 and 0.995. For each, work out its time constant, and record the offset, the wobble and how fast it reaches 4.5 degrees.

::: solution
The time constants are 0.09 s, 0.49 s and 1.99 s. Measured: 0.9 is off by 0.06 degrees and wobbles 0.65 degrees; 0.98 is off by 0.19 and wobbles 0.22; 0.995 is off by 0.67 and wobbles 0.07. All three reach 4.5 degrees in 0.42 to 0.47 s, because the gyro carries the quick change whatever `alpha` is. So `alpha` trades the accelerometer's noise (more of it at low `alpha`) against the gyro's bias (more of it at high `alpha`, about `bias × τ`: 0.03, 0.15 and 0.60 degrees). 0.98 is a sensible middle, which is why it appears in so much hobby code.
:::
:::

::: task 5 Remove the offset
Before the run, subtract a bias estimate of 0.3 degrees a second from every gyro reading (as lesson 10.2's calibration would find). What happens to the complementary filter's offset?

::: solution
It falls from 0.19 degrees to 0.04, and the wobble is unchanged at 0.22. With the bias gone, the accelerometer no longer has to keep pulling the angle back. Calibrating the gyro and filtering work together: calibration removes the steady error, and the filter handles what is left, including the slow change of bias with temperature.
:::
:::

::: task 4 Accelerating fools it
Hold the table at 5 degrees, and between 12 and 14 seconds add 1 m/s² to `ax`, as if the robot sped up. What is the largest tilt error for each `alpha` from task 1?

::: solution
The accelerometer now claims about 5.8 degrees more tilt than there is (lesson 10.2's task). The largest errors are 7.3 degrees for 0.9, 5.9 for 0.98 and 4.3 for 0.995. Two seconds is four time constants for 0.98, so almost all of the false tilt leaks in; for 0.995 it is one time constant, so only about two thirds does. A higher `alpha` resists acceleration better, but drifts more with bias. Robots that accelerate hard switch the accelerometer's weight down while they do, which is what a Kalman filter can do automatically.
:::
:::

::: task 3 A faster loop
A drone runs its complementary filter 1000 times a second, and wants the same time constant, 0.49 s. What `alpha` should it use?

::: solution
From `τ = alpha × dt / (1 - alpha)`, `alpha = τ / (τ + dt) = 0.49 / 0.491 ≈ 0.998`. The same filter at a faster rate needs `alpha` much closer to 1, because the accelerometer is mixed in ten times as often. Writing the time constant in the code, and working out `alpha` from it and `dt`, avoids the mistake.
:::
:::

## Check yourself

::: check
Q: What does every low-pass filter trade?
* Smoothness against how quickly it follows a real change
- Speed against memory
- Accuracy against units
Why: It cannot tell a real change from noise.

Q: In a complementary filter, what does each sensor provide?
- The gyro the long-term angle, the accelerometer the quick changes
* The gyro the quick changes, the accelerometer the long-term angle
- Each provides half of every reading
Why: Each does what it is good at.

Q: With `alpha = 0.98` and 100 ticks a second, what is the time constant?
- 0.02 s
* About 0.5 s
- 98 s
Why: `0.98 × 0.01 / 0.02 = 0.49 s`.

Q: Why does the complementary filter leave a small offset?
- The accelerometer has a bias
* The gyro's bias keeps pushing the angle away, and the accelerometer can only pull it back so fast
- `alpha` is too small
Why: The offset is about the gyro bias times the time constant.
:::

## Key terms

| Term | Meaning |
|---|---|
| Low-pass filter | A filter that passes slow changes and smooths fast ones. |
| Time constant, `τ` | How long a filter takes to cover about 63% of a sudden change. |
| Lag | The delay a filter adds between a real change and its estimate following it. |
| Complementary filter | Combines a gyro (quick changes) and an accelerometer (long term) with weights `alpha` and `1 - alpha`. |
| `alpha` | In a complementary filter, the share taken from the gyro each tick. |
| Sensor fusion | Combining sensors so that each covers the others' weaknesses. |
