title: The Kalman filter in one dimension
minutes: 75
robot: The robot drives down a corridor towards a wall 8 metres away. It has two ways to know where it is. Its wheel odometry is smooth and updated 100 times a second, but its tyres are 3% smaller than the code believes, so after 6 metres it is 20 cm out, and getting worse. A sonar on the front measures the distance to the wall ten times a second; it never drifts, but any one reading can be 15 cm wrong. Lesson 10.1 showed how to combine two readings by trusting each in proportion to one over its variance. The Kalman filter does that every tick, and keeps track of its own uncertainty as it goes. With it, the robot is typically within 5 cm, better than either source alone, and it knows how sure it is.
can:
  - say what the Kalman filter's two steps, predict and update, each do
  - write a one-dimensional Kalman filter as a small struct
  - explain the Kalman gain as lesson 10.1's inverse-variance weight
  - choose the process noise `q` and the measurement noise `R`, and say what getting them wrong does
  - check whether a filter is honest, by comparing its claimed uncertainty with its real error
---

## Before you start

::: check
Q: In lesson 10.1, how were a sonar (`σ = 5 cm`) and a lidar (`σ = 2 cm`) best combined?
* Each weighted by one over its variance
- A plain average
- The lidar alone
Why: The Kalman filter makes that weighting every tick, and also works out how uncertain the result is.
:::

## Two numbers: a guess and how sure you are

A Kalman filter keeps two numbers about the robot's position:

- `x`, its best **estimate**;
- `P`, the **variance** of that estimate (lesson 10.1): how unsure it is. Its square root is the estimate's standard deviation.

Every tick it does one or both of two steps.

**Predict.** Move the estimate by what the robot thinks it did, here the odometry's speed times `dt`. The prediction is never perfect (wheels slip, tyres wear), so the uncertainty grows:

```text
x = x + v × dt
P = P + q × dt
```

`q` is the **process noise**: how much uncertainty is added each second by trusting the prediction. It is in m² per second.

**Update.** When a measurement `z` arrives, with variance `R`, combine it with the estimate:

```text
K = P / (P + R)            the Kalman gain, between 0 and 1
x = x + K × (z - x)        move towards the measurement by that share
P = (1 - K) × P            and become more sure
```

`z - x`, the difference between what was measured and what was expected, is called the **innovation**.

## It is lesson 10.1's rule

Lesson 10.1 combined two readings by giving each a weight of one over its variance. Here the two "readings" are the prediction (variance `P`) and the measurement (variance `R`). The measurement's share of the weight is

```text
(1/R) / (1/P + 1/R) = P / (P + R) = K
```

which is exactly the Kalman gain. And the combined variance, `1 / (1/P + 1/R)`, works out to `(1 - K) P`. So the update step is inverse-variance weighting, nothing more. What the Kalman filter adds is the prediction step, which carries the estimate and its variance forward between measurements, so that each weighting uses the right values.

A worked example. The estimate is `x = 2.0 m` with `P = 0.04` (sd 20 cm). The sonar says `z = 2.3 m` with `R = 0.04`. They are equally trusted, so `K = 0.04 / 0.08 = 0.5`: the new estimate is halfway, 2.15 m, with `P = 0.02`, an sd of 14 cm. That is better than either alone.

## In C++

```cpp
struct Kalman1D {
    double x, P;                                    // the estimate, and its variance

    void predict(double velocity, double dt, double q) {
        x += velocity * dt;                         // move the estimate as the odometry says
        P += q * dt;                                // and become less sure of it
    }
    double update(double z, double R) {
        double K = P / (P + R);                     // the Kalman gain: how far to trust the measurement
        x += K * (z - x);                           // move towards the measurement by that share
        P = (1 - K) * P;                            // and become more sure
        return K;
    }
};
```

The robot runs `predict` every odometry tick, 100 times a second, and `update` whenever a sonar reading arrives, 10 times a second. The sonar measures the distance to the wall, so the position it implies is `wall - range`.

::: scene kalman1d
qexp: -2.5
sonar: 15
dropout: 0
:::

```cpp run
#include <cmath>
#include <iostream>
#include <random>

struct Kalman1D {
    double x, P;                                    // the estimate, and its variance

    void predict(double velocity, double dt, double q) {
        x += velocity * dt;                         // move the estimate as the odometry says
        P += q * dt;                                // and become less sure of it
    }
    double update(double z, double R) {
        double K = P / (P + R);                     // the Kalman gain: how far to trust the measurement
        x += K * (z - x);                           // move towards the measurement by that share
        P = (1 - K) * P;                            // and become more sure
        return K;
    }
};

// drive 6 m towards a wall 8 m away at 0.5 m/s, and print how far off each source typically was
void drive(double q, bool show) {
    std::mt19937 gen(5);
    std::normal_distribution<double> speed_noise(0.0, 0.05), range_noise(0.0, 0.15);
    const double wall = 8.0, dt = 0.01, R = 0.15 * 0.15;     // the sonar: sigma 15 cm
    double x = 0.0, odo = 0.0, K = 0.0, se_kf = 0.0, se_odo = 0.0, se_sonar = 0.0;
    int n = 0;
    Kalman1D kf{0.0, 0.01};

    for (int i = 1; i <= 1200; ++i) {               // 12 s, 100 odometry readings a second
        x += 0.5 * dt;                              // the truth
        double v_odo = 0.5 * 1.03 + speed_noise(gen);    // tyres 3% smaller than the code thinks, plus noise
        odo += v_odo * dt;
        kf.predict(v_odo, dt, q);
        if (i % 10 == 0) {                          // the sonar, 10 times a second
            double z = wall - (wall - x + range_noise(gen));     // position = wall - range
            K = kf.update(z, R);
            se_kf += (kf.x - x) * (kf.x - x);
            se_odo += (odo - x) * (odo - x);
            se_sonar += (z - x) * (z - x);
            ++n;
            if (show && i % 200 == 0) {
                std::cout << "t " << i * dt << " s: true " << x << ", odometry " << odo << ", sonar " << z
                          << ", Kalman " << kf.x << " (sd " << std::sqrt(kf.P) << ", K " << K << ")\n";
            }
        }
    }
    std::cout << "q " << q << ": typical error: Kalman " << std::sqrt(se_kf / n) << " m, odometry "
              << std::sqrt(se_odo / n) << " m, sonar " << std::sqrt(se_sonar / n) << " m; final sd " << std::sqrt(kf.P) << " m\n";
}

int main() {
    drive(0.003, true);
    for (double q : {0.0001, 0.1, 10.0}) {
        drive(q, false);
    }
}
```

```output
t 2 s: true 1, odometry 1.03973, sonar 1.20987, Kalman 1.01582 (sd 0.0498302, K 0.110358)
t 4 s: true 2, odometry 2.07917, sonar 2.10675, Kalman 2.05509 (sd 0.0495248, K 0.109009)
t 6 s: true 3, odometry 3.11454, sonar 3.23115, Kalman 3.06591 (sd 0.0495218, K 0.108996)
t 8 s: true 4, odometry 4.14584, sonar 4.28596, Kalman 4.03542 (sd 0.0495217, K 0.108996)
t 10 s: true 5, odometry 5.16155, sonar 5.04762, Kalman 5.03482 (sd 0.0495217, K 0.108996)
t 12 s: true 6, odometry 6.20053, sonar 5.90347, Kalman 5.97716 (sd 0.0495217, K 0.108996)
q 0.003: typical error: Kalman 0.0480931 m, odometry 0.120359 m, sonar 0.140637 m; final sd 0.0495217 m
q 0.0001: typical error: Kalman 0.0688241 m, odometry 0.120359 m, sonar 0.140637 m; final sd 0.0217917 m
q 0.1: typical error: Kalman 0.0867244 m, odometry 0.120359 m, sonar 0.140637 m; final sd 0.103978 m
q 10: typical error: Kalman 0.138017 m, odometry 0.120359 m, sonar 0.140637 m; final sd 0.148376 m
```

"Typical error" is the root mean square of the errors at each sonar reading: the square root of their average square, the same idea as a standard deviation (lesson 10.1), but measured from the truth.

Read the trace first, with `q = 0.003`. The odometry runs ahead steadily, 20 cm out by 6 m. The sonar jumps about, 21 cm out at 2 s and 10 cm short at 12 s. The Kalman estimate stays within about 7 cm throughout, and is typically 4.8 cm out: better than the odometry (12 cm) and better than the sonar (14 cm). It is smooth because it mostly follows the odometry, and it does not drift because every sonar reading pulls it back a little.

## The gain settles

Look at `K` in the trace: 0.110, 0.109, 0.108996, 0.108996. Within a couple of seconds the gain settles to a constant, and so does the sd. Each sonar reading pulls the estimate 11% of the way towards it. That is lesson 10.3's complementary filter, with `1 - alpha = 0.11` on each update. But here nobody guessed the 11%: the filter worked it out from `q` and `R`. With a worse sonar, it would trust the sonar less (task 1); if the sonar stops (task 3), the gain changes as `P` grows, without any extra code.

## Choosing q and R

`R` is the easier one: measure it. Point the sonar at a wall at a known distance, take a few hundred readings, and work out their variance (lesson 10.1). Here `R = 0.15² = 0.0225`.

`q` is harder, because it describes everything the prediction gets wrong: wheel slip, the tyre error, bumps. It is usually tuned. The four runs show what happens:

| `q` | The filter believes | Typical error | Claimed sd |
|---|---|---|---|
| 0.0001 | the odometry is nearly perfect | 6.9 cm | 2.2 cm |
| 0.003 | a sensible balance | 4.8 cm | 5.0 cm |
| 0.1 | the odometry is poor | 8.7 cm | 10.4 cm |
| 10 | the odometry is worthless | 13.8 cm | 14.8 cm |

Too small a `q` makes the filter follow the drifting odometry; too large, and it follows every jump of the sonar. In between there is a value that beats both sensors.

The last column matters as much as the error. With `q = 0.0001`, the filter claims an sd of 2.2 cm, but is really 6.9 cm out. It is **overconfident**: it believes itself three times more than it should. An overconfident filter ignores the measurements that would correct it, and anything downstream that relies on its uncertainty (a planner keeping a safe distance from a wall, lesson 12.4) is misled. With `q = 0.003` the claimed 5.0 cm matches the real 4.8 cm. That is the test of a well-tuned filter: **its claimed uncertainty matches its real error.** In simulation, you can check it against the truth, as here. On a real robot, check that the innovations, `z - x`, have about the variance the filter predicts, `P + R`.

## What it assumes

The Kalman filter gives the best possible estimate when its assumptions hold, and degrades when they do not:

- **The noise is roughly normal** and **independent** from reading to reading (lesson 10.1). A sonar's occasional false echo, a huge wrong reading, is neither. Filter it first (lesson 5.2's median), or check the innovation and reject readings that are wildly unlikely (lesson 10.6).
- **The models are linear**: the prediction and the measurement are straight-line functions of the state. For a robot turning in 2D, they are not. The usual fix, the **extended Kalman filter**, straightens the models out around the current estimate at every tick; Part 11 meets the problem again, and solves it a different way with particle filters (lesson 11.3).
- **`q` and `R` are right.** As the table shows, wrong ones give a worse estimate and a dishonest uncertainty.

The tyre error here is not random noise at all: it is a bias, and the filter only handles it because `q` was set large enough to cover it. Lesson 10.6 shows a better way to handle a bias: put it in the state and let the filter estimate it.

::: warn Common mistakes at this stage
- **Forgetting to grow `P` in the predict step.** Then `K` shrinks to zero, and the filter stops listening to measurements altogether.
- **Setting `R` from the datasheet without checking.** Measure it.
- **An overconfident filter.** If the claimed sd is much smaller than the real error, `q` (or `R`) is too small.
- **Mixing variance and standard deviation.** `P`, `q` and `R` are variances: square a standard deviation before using it.
- **Starting with `P = 0`.** It means "certain", and the first measurements are ignored. Start with an honest guess.
:::

## Tasks

::: task 5 A worse sonar
Change the sonar's noise to 30 cm, and set `R` to match. What happens to the gain and to the typical error?

::: solution
`R = 0.3² = 0.09`. The gain settles at 0.056, half what it was: the filter trusts each reading half as much. The typical error rises to 7.8 cm. A worse sensor still helps, a little less. The filter adjusted its weighting by itself, from `R` alone.
:::
:::

::: task 5 Lie to it
Keep the sonar's real noise at 15 cm, but tell the filter `R = 0.05²`. What happens?

::: solution
The gain rises to 0.29: the filter now trusts each sonar reading nearly three times as much as it should. The typical error rises to 6.8 cm, because it follows the sonar's noise, and its claimed sd falls to 2.7 cm. It is overconfident, and worse. A filter is only as good as the variances it is told.
:::
:::

::: task 4 The sonar goes quiet
Skip every sonar update between 4 and 8 seconds, as if someone stood in front of it. What are the claimed sd and the real error at 8 s? And half a second after the sonar returns?

::: solution
At 8 s, the claimed sd has grown from 5 cm to 12.0 cm, and the real error is 12.2 cm: the filter knows exactly how unsure it has become, because `P` kept growing with every predict step. Half a second after the sonar returns, the error is down to 9.2 cm. With `P` large, the first few readings get a large gain, so the filter pulls back quickly. No special code was needed for the dropout.
:::
:::

::: task 3 One update by hand
The estimate is 4.00 m with an sd of 10 cm. A reading says 4.30 m, with an sd of 30 cm. What are `K`, the new estimate and the new sd?

::: solution
`P = 0.01`, `R = 0.09`, so `K = 0.01 / 0.10 = 0.1`. The new estimate is `4.00 + 0.1 × 0.30 = 4.03 m`. The new `P = 0.9 × 0.01 = 0.009`, an sd of 9.5 cm. A reading three times less certain than the estimate moves it only a tenth of the way, and improves its certainty only a little.
:::
:::

## Check yourself

::: check
Q: What happens to `P` in the predict step?
- It shrinks
* It grows, because predictions are never perfect
- It stays the same
Why: Each predict adds `q × dt`; each measurement then shrinks it.

Q: The estimate has variance 0.01 and a measurement has variance 0.03. What is the Kalman gain?
* 0.25
- 0.75
- 0.33
Why: `0.01 / (0.01 + 0.03)`.

Q: How can you tell that a filter is overconfident?
- Its gain is large
* Its claimed sd is much smaller than its real error
- It updates too often
Why: Then `q` or `R` is too small.

Q: What does the Kalman gain settle to when `q` and `R` are constant?
- Zero
* A constant, so the filter behaves like a complementary filter whose weight was worked out, not guessed
- One
Why: The settled gain plays the part of `1 - alpha`.
:::

## Key terms

| Term | Meaning |
|---|---|
| Kalman filter | An estimator that predicts with a model, corrects with measurements, and tracks its own variance. |
| Predict step | Moving the estimate by the model, and growing its variance. |
| Update step | Combining a measurement with the estimate, and shrinking the variance. |
| Kalman gain, `K` | The share of the innovation taken: `P / (P + R)`. |
| Innovation | The measurement minus what the filter expected it to be. |
| Process noise, `q` | How much uncertainty the prediction adds, per second. |
| Measurement noise, `R` | The variance of a measurement. |
| Overconfident | Claiming less uncertainty than the real error. |
| Root mean square | The square root of the average squared error: a typical size of error. |
