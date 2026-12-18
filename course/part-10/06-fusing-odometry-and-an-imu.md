title: Fusing odometry and an IMU
minutes: 85
robot: The robot drives lesson 8.1's 2 metre square, five times round, for two minutes. It needs its heading, which way it faces, more than anything else: a heading error sends every later metre in the wrong direction. Its wheels give a heading that is 88 degrees wrong by the end, because the track width is 2% off and a wheel slips five times on a wet patch. Its gyro gives one that is 25 degrees wrong, even after lesson 10.2's start-up calibration, because the gyro's bias changes as it warms up. Fused well, the two give a heading less than half a degree out. Fused carelessly, the result is exactly as bad as the wheels alone. This lesson builds the filter, and the two design decisions that make the difference.
can:
  - put a sensor's bias in a Kalman filter's state and let the filter estimate it
  - use one sensor's reading as the control input and another's as the measurement
  - explain why feeding a filter every reading can be worse than feeding it fewer
  - reject outliers with an innovation gate
  - say what a fused heading still cannot do, and what fixes it
---

## Before you start

::: check
Q: Lesson 10.2's gyro has a bias of 0.3 degrees a second. What does that do to a heading worked out from it over a minute?
* Adds about 18 degrees of drift
- Adds noise, but no drift
- Nothing, if the robot is moving
Why: A constant error, added up every tick, grows with time: bias × time.

Q: In lesson 10.5, nothing measured the lead robot's speed. How did the filter estimate it?
* Through the covariance between speed and position, which a position reading then corrected
- By differencing readings
- It could not
Why: This lesson uses the same trick to estimate the gyro's bias, which nothing measures directly either.
:::

## Two sensors, two kinds of wrong

Both sensors measure how fast the robot is turning, and the heading is that rate added up (lesson 8.1, lesson 7.5).

**The wheels** (lesson 8.1). The turn rate is the difference of the wheel speeds over the track width. They have no bias: when the robot drives straight, they say it is not turning. But:

- if the track width in the code is 2% off, every turn comes out 2% wrong: 1.8 degrees for each 90 degree turn, 36 degrees after twenty turns;
- when a wheel slips, the wheels report a turn that never happened. Five slips of about 10 degrees each add 50 more.

**The gyro** (lesson 10.2). It measures the turn rate directly, with no track width involved, so it gets the size of each turn right. But it has a bias, and the bias changes. This one reads 0.5 degrees a second when cold and settles to 0.2 as it warms up. Lesson 10.2's start-up calibration measures 0.5 during the first two seconds and subtracts it for the rest of the run, so as the real bias falls, the gyro under-reads by up to 0.3 degrees a second, 25 degrees in two minutes.

The errors are of different kinds. The wheels are wrong during turns and slips; the gyro is wrong slowly, all the time. That is what makes fusing them worthwhile.

This lesson works in degrees, so the numbers are easy to read. A filter works in any units, as long as they are consistent.

## Put the bias in the state

Lesson 10.4 ended with a promise: a bias is better handled by putting it in the state and letting the filter estimate it. The state here is

```text
x = [ heading      ]     degrees
    [ gyro bias b  ]     degrees a second
```

**Predict with the gyro.** Every tick, the heading moves by the gyro's reading minus the estimated bias; the bias stays the same:

```text
heading = heading + (gyro - b) × dt          F = [ 1  -dt ]
b       = b                                      [ 0    1 ]
```

The gyro's reading is used as lesson 10.5's **control input**: a known input that drives the prediction. The process noise `Q` has two parts: the gyro's noise over one tick adds `(0.3 × dt)²` to the heading's variance, and the bias wanders, adding `0.05² × dt` each tick (so after one second its sd has grown by 0.05 degrees a second).

**Measure the bias with the wheels.** When the wheels are right, the difference between the gyro's rate and the wheels' rate is exactly the bias, plus noise:

```text
z = gyro - wheels = b + noise          H = [ 0  1 ]          R = 0.3² + 1.0²
```

`R` adds the gyro's noise and the wheels' noise, because `z` contains both (lesson 10.1: variances add).

Nothing measures the heading itself. The filter estimates the bias from `z`, and the heading follows from the gyro, corrected by that estimate. Each sensor is used for what it does well: the gyro for the shape of every turn, the wheels for what the gyro's bias is.

## The innovation gate

Lesson 10.4 warned that the Kalman filter assumes roughly normal noise, and that a single wild reading breaks that. A slipping wheel is one: it reports 25 degrees a second of turning that is not happening.

The filter itself says what reading to expect, `H x`, and how uncertain that expectation is: `S = H P Hᵀ + R`, lesson 10.5's "expected uncertainty of the reading". So the innovation `y = z - H x` should have a variance of about `S`. A reading whose innovation is more than three standard deviations out, `y² / S > 9`, happens by chance about 3 times in a thousand. It is far more likely to be a slip, a false echo or a fault. The **innovation gate** throws such readings away before they reach the estimate.

Here `S` is about 1.09, so the gate rejects any `z` more than about 3.1 degrees a second from the expected bias. A slip of 25 is rejected; ordinary noise is not.

## In C++

```cpp
struct HeadingFilter {
    Eigen::Vector2d x;                              // the state: heading (degrees) and the gyro's bias (degrees a second)
    Eigen::Matrix2d P;                              // its covariance

    void predict(double gyro, double dt) {
        Eigen::Matrix2d F;
        F << 1, -dt,
             0, 1;                                  // heading += (gyro - bias) * dt; the bias stays the same
        Eigen::Matrix2d Q;
        Q << 0.3 * 0.3 * dt * dt, 0,                // the gyro's noise, sd 0.3 deg/s, over one tick
             0, 0.05 * 0.05 * dt;                   // the bias wanders: sd 0.05 deg/s after one second
        x(0) += (gyro - x(1)) * dt;                 // the gyro's reading is the control input
        P = F * P * F.transpose() + Q;
    }
    bool update(double z, double R, bool gate) {   // z: the gyro's rate minus the wheels' rate
        Eigen::RowVector2d H(0, 1);                 // if the wheels are right, that is the bias
        double S = H * P * H.transpose() + R;
        double y = z - H * x;                       // the innovation
        if (gate && y * y / S > 9) {                // more than 3 sd from what was expected: reject it
            return false;
        }
        Eigen::Vector2d K = P * H.transpose() / S;
        x += K * y;
        P = (Eigen::Matrix2d::Identity() - K * H) * P;
        return true;
    }
};
```

The same predict and update as lesson 10.5, with a different `F`, `Q` and `H`, and three lines of gate. The prediction is written as `x(0) += (gyro - x(1)) * dt` rather than `x = F * x + ...`; it is the same sum, written so that the gyro's part is plain to see.

The program stands the robot still for two seconds (for the calibration), then drives five 2 m squares: each side is 4 s straight at 0.5 m/s, then a 2 s turn on the spot at 45 degrees a second. It runs the filter three ways: using the wheels only while driving straight with the gate on, using them all the time with no gate, and using them only while driving straight with no gate.

::: scene fusion
turns: 0
gate: 1
slip: 25
:::

```cpp run
#include <Eigen/Dense>
#include <cmath>
#include <iostream>
#include <random>

struct HeadingFilter {
    Eigen::Vector2d x;                              // the state: heading (degrees) and the gyro's bias (degrees a second)
    Eigen::Matrix2d P;                              // its covariance

    void predict(double gyro, double dt) {
        Eigen::Matrix2d F;
        F << 1, -dt,
             0, 1;                                  // heading += (gyro - bias) * dt; the bias stays the same
        Eigen::Matrix2d Q;
        Q << 0.3 * 0.3 * dt * dt, 0,                // the gyro's noise, sd 0.3 deg/s, over one tick
             0, 0.05 * 0.05 * dt;                   // the bias wanders: sd 0.05 deg/s after one second
        x(0) += (gyro - x(1)) * dt;                 // the gyro's reading is the control input
        P = F * P * F.transpose() + Q;
    }
    bool update(double z, double R, bool gate) {   // z: the gyro's rate minus the wheels' rate
        Eigen::RowVector2d H(0, 1);                 // if the wheels are right, that is the bias
        double S = H * P * H.transpose() + R;
        double y = z - H * x;                       // the innovation
        if (gate && y * y / S > 9) {                // more than 3 sd from what was expected: reject it
            return false;
        }
        Eigen::Vector2d K = P * H.transpose() / S;
        x += K * y;
        P = (Eigen::Matrix2d::Identity() - K * H) * P;
        return true;
    }
};

bool slipping(double t) {                           // a wheel spins on a wet patch, five times
    for (double start : {15.5, 40.0, 64.5, 88.0, 111.5}) {
        if (t >= start && t < start + 0.4) return true;
    }
    return false;
}

void drive(bool use_turns, bool gate, bool show) {
    std::mt19937 gen(7);
    std::normal_distribution<double> gyro_noise(0.0, 0.3), wheel_noise(0.0, 1.0);
    const double dt = 0.01, R = 0.3 * 0.3 + 1.0 * 1.0;    // z's variance: the gyro's noise and the wheels'
    double truth = 0, odo = 0, gyro_cal = 0, cal_sum = 0, se = 0;
    int cal_n = 0, n = 0, rejected = 0;

    HeadingFilter f;
    f.x << 0.0, 0.0;
    f.P << 0.0, 0.0,
           0.0, 1.0;                                // the heading starts at zero by definition; the bias is unknown

    for (int i = 0; i < 12200; ++i) {               // 2 s still, then five 2 m squares: 122 s
        double t = i * dt, rate = 0.0;
        bool turning = false;
        if (t >= 2.0 && std::fmod(t - 2.0, 6.0) >= 4.0) {      // each side: 4 s straight, then 2 s turning left
            rate = 45.0;
            turning = true;
        }
        double bias = 0.2 + 0.3 * std::exp(-t / 30.0);          // the gyro warms up: 0.5 deg/s, falling to 0.2
        double gyro = rate + bias + gyro_noise(gen);
        double wheels = rate * 1.02 + wheel_noise(gen) + (slipping(t) ? 25.0 : 0.0);   // track width 2% off, and slips

        truth += rate * dt;
        odo += wheels * dt;
        if (t < 2.0) {                              // lesson 10.2's start-up calibration, while standing still
            cal_sum += gyro;
            ++cal_n;
        } else {
            gyro_cal += (gyro - cal_sum / cal_n) * dt;
        }

        f.predict(gyro, dt);
        if (use_turns || !turning) {
            if (!f.update(gyro - wheels, R, gate)) ++rejected;
        }

        if (t >= 2.0) {
            se += (f.x(0) - truth) * (f.x(0) - truth);
            ++n;
        }
        if (show && (i + 1 - 200) % 2400 == 0 && i > 200) {     // after each square
            std::cout << "after square " << (i + 1 - 200) / 2400 << ": bias " << bias << ", estimated " << f.x(1)
                      << "; heading error: wheels " << odo - truth << ", calibrated gyro " << gyro_cal - truth
                      << ", fused " << f.x(0) - truth << " (sd " << std::sqrt(f.P(0, 0)) << ")\n";
        }
    }
    std::cout << "wheels while turning: " << (use_turns ? "yes" : "no ") << ", gate: " << (gate ? "on " : "off")
              << ": final error " << f.x(0) - truth << " deg, typical " << std::sqrt(se / n) << " deg, "
              << rejected << " readings rejected\n";
}

int main() {
    drive(false, true, true);
    std::cout << "\n";
    drive(true, false, false);
    drive(false, false, false);
}
```

```output
after square 1: bias 0.326147, estimated 0.419592; heading error: wheels 17.2377, calibrated gyro -2.13571, fused -0.604222 (sd 0.694806)
after square 2: bias 0.256682, estimated 0.180604; heading error: wheels 35.6466, calibrated gyro -6.78504, fused 0.802244 (sd 0.962738)
after square 3: bias 0.225469, estimated 0.271133; heading error: wheels 52.6107, calibrated gyro -12.7366, fused 0.346485 (sd 1.17103)
after square 4: bias 0.211444, estimated 0.196981; heading error: wheels 70.3028, calibrated gyro -18.7591, fused 0.185875 (sd 1.34707)
after square 5: bias 0.205142, estimated 0.227012; heading error: wheels 87.5908, calibrated gyro -25.2681, fused 0.414276 (sd 1.50287)
wheels while turning: no , gate: on : final error 0.414276 deg, typical 0.393534 deg, 214 readings rejected

wheels while turning: yes, gate: off: final error 87.5877 deg, typical 49.7008 deg, 0 readings rejected
wheels while turning: no , gate: off: final error 73.0466 deg, typical 41.4489 deg, 0 readings rejected
```

The trace first. After each square, the wheels' heading is another 17 to 18 degrees out: 1.8 degrees for each of the four turns, plus each slip's 10. The calibrated gyro drifts the other way, slowly at first, faster as its bias falls further from the 0.5 it was calibrated at: 25 degrees by the end. The fused heading never strays more than a degree, and ends 0.41 degrees out, while the bias estimate follows the real bias down from 0.5 to 0.2, to within about 0.1. The gate rejected 214 readings: the five slips are 200 of them (40 ticks each), and the other 14 are ordinary noise that happened to be more than 3 sd out. Of about 8,000 good readings, 3 in a thousand is about 20, so 14 is in line.

## Why the careless versions fail

**Every reading, no gate: 87.6 degrees, as bad as the wheels alone, to within a hundredth of a degree.** That is not a coincidence. The bias estimate is a slow average of `gyro - wheels`, and the heading is the gyro minus that estimate, added up. Over time, everything wrong with the wheels' rate goes into the bias estimate, and from there into the heading: the fused heading becomes the wheels' heading, delayed. A filter cannot remove an error it is told is a measurement.

The wheels are only trustworthy when they are not turning. Driving straight, the true rate is zero, so a 2% error in the track width costs nothing. The robot knows when it is commanding a turn, so it simply does not update then. Choosing **when** to use a measurement is part of designing a filter.

**Only when straight, no gate: 73 degrees.** The turn errors are gone, but the five slips still get in, and each one drags the bias estimate far off. The heading pays for it until the estimate recovers, and during the turns, when no measurements arrive, it does not recover at all.

**Only when straight, with the gate: 0.41 degrees.** Two decisions and three lines of code, and the final error is two hundred times smaller.

## What it still cannot do

Look at the claimed sd: 0.69 degrees after one square, 1.50 after five, and still growing. That is honest: over 40 runs with different noise, the final error's typical size is 1.24 degrees (task 3). But it never stops growing, because nothing measures the heading itself. The wheels and the gyro both measure rates; the filter can only add them up more cleverly. Every heading built from rates drifts in the end.

Stopping the drift takes an **absolute** reference: something that measures the heading itself. A magnetometer (a compass) is one, though indoors, steel beams and motors bend its field. Better, for a robot in a building, is to recognise things in the world whose position is known, and lesson 11.2's landmarks do exactly that. Part 11 starts from this point: lesson 11.1 measures how dead reckoning drifts, and the rest of the part fixes it.

::: warn Common mistakes at this stage
- **Feeding the filter a measurement when it is not valid.** The filter believes what it is told. If the wheels are wrong during turns, do not update during turns.
- **No gate.** One wild reading, a slip or a false echo, can do more damage than a minute of noise. Gate every measurement whose noise is not reliably normal.
- **A gate too tight.** At `y² / S > 1` (1 sd), a third of good readings are thrown away, and the filter starves. 9 (3 sd) is the usual choice.
- **Gating with a wrong `S`.** The gate is only as good as the filter's own uncertainty. An overconfident filter (lesson 10.4) rejects good readings.
- **Calling the result absolute.** A heading fused from rates is much better, but it still drifts.
:::

## Tasks

::: task 3 The gate by hand
The bias estimate has an sd of 0.05 degrees a second, and `R = 1.09`. How large an innovation does the gate reject? Is a slip of 25 degrees a second rejected? And the 2% track-width error during a turn at 45 degrees a second?

::: solution
`S = 0.05² + 1.09 = 1.0925`, so the gate rejects `|y| > 3 × √1.0925 = 3.1` degrees a second. The slip, 25, is rejected easily. The track-width error during a turn is `0.02 × 45 = 0.9` degrees a second, well inside the gate: it looks just like noise. A gate catches errors that are large compared with the noise, never small, steady ones.
:::
:::

::: task 4 Turns, but with the gate
Use the wheels during turns again, but keep the gate on. What is the final error, and why does the gate not save it?

::: solution
37.4 degrees, typical 21. The gate rejects the slips (and a few readings during turns that noise pushes over the line, 252 rejections in all), but as the hand calculation shows, the 0.9 degrees a second that every turn adds passes straight through, and twenty turns' worth of 1.8 degrees ends up in the heading. Each fix handles one kind of error: not updating during turns handles the track width, and the gate handles the slips.
:::
:::

::: task 5 Is it honest?
Run the fused version 40 times with seeds 1 to 40, and work out the root mean square of the final heading error. Compare it with the claimed sd of about 1.5 degrees.

::: solution
1.24 degrees, against a claimed 1.50: honest, and slightly cautious, which is the safer side. One run's 0.41 degrees was a little lucky. Checking a filter against many runs is the only way to tell whether its uncertainty means what it says.
:::
:::

::: task 4 Gentle slips
Make each slip much gentler, 3 degrees a second instead of 25. Run with the gate on and off. What happens?

::: solution
With the gate: 4.2 degrees, and only 111 readings rejected; without: 9.6 degrees. A slip of 3 is about as big as the gate's 3.1 degree threshold, so noise decides whether each slip reading gets through, and about half do. Small faults are the hardest: too small to reject, large enough to matter. The only defences are a better sensor, or a third source of information.
:::
:::

## Check yourself

::: check
Q: Why put the gyro's bias in the filter's state?
* So the filter estimates it all the time, and follows it as it changes
- So the gyro stops drifting
- Because the bias is measured directly
Why: A calibration measures the bias once; a filter keeps measuring it, from the difference between the gyro and the wheels.

Q: Fed the wheels' rate on every tick, the fused heading ended up as bad as the wheels alone. Why?
- The gate was off
* Every error in the wheels' rate went into the bias estimate, and from there into the heading
- The gyro's noise was too large
Why: A filter cannot remove an error it is told is a measurement.

Q: An innovation is 4 and `S` is 1. With a gate at `y² / S > 9`, what happens?
* It is rejected: 16 is more than 9
- It is accepted
- The gain is set to zero for good
Why: 4 is four standard deviations out; by chance that happens less than once in ten thousand.

Q: After two minutes the fused heading is 0.4 degrees out. What happens if the robot drives on for an hour?
- It stays within 0.4 degrees
* It slowly drifts further, because nothing measures the heading itself
- It drifts as fast as the gyro alone
Why: Only an absolute reference, such as landmarks (lesson 11.2), stops heading drift.
:::

## Key terms

| Term | Meaning |
|---|---|
| Sensor fusion | Combining sensors with different kinds of error into an estimate better than any one. |
| Bias estimation | Putting a sensor's bias in the state, so the filter estimates and follows it. |
| Control input | A known input used in the prediction; here the gyro's reading. |
| Innovation gate | Rejecting a measurement whose innovation is too unlikely, here more than 3 sd from expected. |
| Outlier | A reading far outside the usual noise, such as a wheel slip. |
| Absolute reference | A measurement of the quantity itself, not its rate, such as a compass or a landmark. |
