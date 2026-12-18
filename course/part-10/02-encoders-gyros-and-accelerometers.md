title: Encoders, gyros and accelerometers
minutes: 65
robot: The robot is parked on a ramp tilted at 5 degrees, motors humming. Its gyroscope says the tilt is creeping up: 8 degrees after ten seconds, 23 after a minute, though nothing has moved. Its accelerometer says 6 degrees, then 2, then minus 1.5, jumping about with every reading. Its wheel encoders, crawling forward at 5 cm a second, report a speed that flips between 3 and 6 cm a second. None of them is broken. Each sensor has its own kind of wrong, and a robot that knows which kind can work around it. This lesson takes the three most common robot sensors apart, measures how each one goes wrong, and sets up lesson 10.3, which combines two of them into a tilt that is better than either.
can:
  - say what an encoder, a gyroscope and an accelerometer each measure
  - explain why speed from an encoder is coarse at low speed, and two ways to improve it
  - explain why integrating a gyro drifts, and estimate how fast
  - get a tilt angle from an accelerometer with `atan2`, and say why it is noisy but does not drift
  - explain why double-integrating an accelerometer for position fails
---

## Before you start

::: check
Q: In lesson 10.1, which error does averaging remove: noise or bias?
* Noise
- Bias
- Both
Why: Keep that in mind: a gyro's worst error is a bias, and integrating it makes it grow.
:::

## Three sensors, three kinds of wrong

| Sensor | Measures | Main fault | Grows with time? |
|---|---|---|---|
| Wheel encoder | how far the wheel has turned, in whole ticks | counts only whole ticks; wheels slip | slip adds up (lesson 8.1) |
| Gyroscope | how fast the robot is turning | a small bias, which integrating turns into drift | yes |
| Accelerometer | acceleration, plus gravity | noisy, shaken by every motor and bump | not for tilt |

A gyroscope and an accelerometer usually come together on one small chip called an **IMU**, an inertial measurement unit (lesson 7.5), often with a magnetometer as well.

## Encoders: whole ticks only

Lesson 8.1's encoder counts 1024 ticks a turn on a wheel of radius 0.05 m: one tick is 0.307 mm. To get a speed, the control loop reads the count 100 times a second and divides the change by 10 ms:

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

int main() {
    const double m_per_tick = 2 * pi * 0.05 / 1024;      // lesson 8.1's encoder: 0.307 mm a tick
    const double dt = 0.01;                                // the control loop reads the count 100 times a second

    for (double speed : {0.05, 0.5}) {
        std::cout << "driving at " << speed << " m/s, speed from each 10 ms of ticks:";
        long last = 0;
        for (int i = 1; i <= 8; ++i) {
            double x = speed * i * dt;                     // where the wheel really is
            long count = static_cast<long>(x / m_per_tick);    // the encoder only counts whole ticks
            std::cout << " " << (count - last) * m_per_tick / dt;
            last = count;
        }
        long over_100ms = static_cast<long>(speed * 0.1 / m_per_tick);
        std::cout << "\n  from 100 ms of ticks: " << over_100ms * m_per_tick / 0.1 << " m/s\n";
    }
}
```

```output
driving at 0.05 m/s, speed from each 10 ms of ticks: 0.0306796 0.0613592 0.0306796 0.0613592 0.0613592 0.0306796 0.0613592 0.0613592
  from 100 ms of ticks: 0.0490874 m/s
driving at 0.5 m/s, speed from each 10 ms of ticks: 0.490874 0.490874 0.490874 0.521553 0.490874 0.490874 0.521553 0.490874
  from 100 ms of ticks: 0.49701 m/s
```

At 0.05 m/s the wheel moves 0.5 mm in 10 ms, which is one or two ticks. So the measured speed can only be 1 tick's worth (0.031 m/s) or 2 ticks' worth (0.061), never the true 0.05. It is out by 40% every reading. At 0.5 m/s, with 16 or 17 ticks each time, the same flicker is only 3%. This is **quantisation**: a sensor that reports in steps is coarse when the change is only a few steps.

It matters for Part 9: lesson 9.6's inner speed loop reads exactly this signal, and a speed that jumps by 40% each tick makes the motor buzz. There are two common fixes:

- **Count over a longer window.** Over 100 ms the count is 16 ticks, and the speed comes out at 0.049 m/s. That is much better, but it is an average over the last tenth of a second, so it lags behind a changing speed.
- **Time the ticks instead of counting them.** At low speed, measure how long passes between two ticks: 0.307 mm in 6.1 ms is 0.050 m/s. Motor boards do this in hardware with a timer. It is precise at low speed and poor at high speed, where ticks come too close together to time, so many drives switch between the two methods.

The encoder's other fault is that it measures the *wheel*, not the robot. A wheel that slips on a smooth floor or spins on a kerb turns without the robot moving, and lesson 8.1's odometry believes it.

## Gyroscopes: integrate a bias, get a drift

A **gyroscope** measures how fast the robot is turning, in degrees (or radians) a second, about each of its axes. To know the robot's angle, the robot adds up the rate times `dt` every tick (lesson 7.5).

Almost every gyro has a small **bias**: when it is perfectly still, it reports a small turn rate anyway, typically a few tenths of a degree a second for the cheap chips in hobby robots, and it shifts with temperature. Adding up a constant error gives an error that grows steadily:

```text
angle error = bias × time
```

A bias of 0.3 degrees a second is 18 degrees after a minute, and the robot has not moved at all. The noise adds up too, but much more slowly: random errors partly cancel (lesson 10.1), so their sum grows only with the square root of time. Bias is the problem.

## Accelerometers: gravity tells you which way is down

An **accelerometer** measures acceleration along each of its axes. Sitting still, it still feels one thing: **gravity**, 9.81 m/s², pulling straight down. (Strictly, it feels the floor pushing up, which is why a falling accelerometer reads zero.) When the robot tilts, gravity is shared out between its axes: on a slope of angle `θ`, the robot's own x axis, pointing up the slope, reads `g sin θ` and its z axis reads `g cos θ`. So the tilt is

```text
tilt = atan2(ax, az)
```

lesson 7.1's `atan2`, which uses both readings and does not care about their scale.

This tilt does not drift: each reading is a fresh measurement of gravity, with no history. But it is noisy. Every motor, gear and bump shakes the frame, and the accelerometer feels all of it. And when the robot speeds up, brakes or turns, the accelerometer feels that acceleration too, and cannot tell it apart from gravity. A robot accelerating forward at 1 m/s² appears to be tilted back by about 6 degrees.

## Side by side

The robot is parked on the 5 degree ramp for a minute, with a gyro that has a bias of 0.3 degrees a second and an accelerometer shaken by the motors:

::: scene imu
bias: 0.3
shake: 0.5
:::

```cpp run
#include <cmath>
#include <iostream>
#include <random>

const double pi = 3.14159265358979, g = 9.81;

int main() {
    std::mt19937 gen(3);
    std::normal_distribution<double> gyro_noise(0.0, 0.2);     // degrees a second
    std::normal_distribution<double> accel_noise(0.0, 0.5);    // m/s², the motors shaking the frame
    const double true_tilt = 5.0, gyro_bias = 0.3, dt = 0.01;  // parked on a 5 degree ramp; 100 readings a second

    double gyro_tilt = true_tilt;                              // the gyro must be told where it started
    double accel_sum = 0.0;
    for (int i = 1; i <= 6000; ++i) {                          // one minute
        double rate = 0.0 + gyro_bias + gyro_noise(gen);       // it is not turning, but the gyro says otherwise
        gyro_tilt += rate * dt;

        double ax = g * std::sin(true_tilt * pi / 180) + accel_noise(gen);   // gravity, seen along the robot's x
        double az = g * std::cos(true_tilt * pi / 180) + accel_noise(gen);   // and along its z
        double accel_tilt = std::atan2(ax, az) * 180 / pi;
        accel_sum += accel_tilt;

        if (i == 100 || i == 1000 || i == 3000 || i == 6000) {
            std::cout << "after " << i * dt << " s: gyro says " << gyro_tilt << " deg, accelerometer says "
                      << accel_tilt << " deg (averaged so far: " << accel_sum / i << ")\n";
        }
    }
}
```

```output
after 1 s: gyro says 5.32725 deg, accelerometer says -1.5496 deg (averaged so far: 4.75426)
after 10 s: gyro says 8.08366 deg, accelerometer says 6.10596 deg (averaged so far: 5.03784)
after 30 s: gyro says 14.0878 deg, accelerometer says 1.93664 deg (averaged so far: 5.02125)
after 60 s: gyro says 23.0119 deg, accelerometer says 1.7526 deg (averaged so far: 4.97752)
```

The two sensors fail in opposite ways:

- **The gyro is smooth but drifts.** Over a second it is good: 5.3 degrees. Over a minute it is 18 degrees out, almost exactly 0.3 × 60.
- **The accelerometer is noisy but centred.** Any single reading can be 6 degrees out (0.5 m/s² of shake on 9.81 m/s² of gravity is about 3 degrees of noise, so readings within ±6 degrees are normal). But the average of its readings sits on 5 degrees, and stays there.

So the gyro is trustworthy over short times and the accelerometer over long ones. Lesson 10.3 combines them, taking the gyro's quick changes and the accelerometer's long-term centre, into a tilt that is smooth *and* does not drift.

The demo shows the minute on the ramp: the true tilt, the gyro's belief drifting away, and the accelerometer's jumping about. In 3D, two outlines over the robot show what each sensor believes. Set the bias to zero and the gyro is nearly perfect; set the shake to zero and so is the accelerometer. Real sensors have both.

## Position from an accelerometer?

Integrate acceleration once and you have speed; again, and you have position. So why do robots not navigate on an accelerometer alone? The bias. A bias of just 0.02 m/s² (a tilt of 0.1 degrees, mistaken for acceleration) integrated twice gives a position error of

```text
error = ½ × bias × t²
```

1 cm after one second, 1 m after ten, and 36 m after a minute. The square makes it hopeless on its own. Aircraft and submarines do navigate this way, with sensors costing as much as a house, and still correct themselves with GPS or star sightings. Robots combine their IMU with wheels, cameras or lidar, which is lessons 10.6 and Part 11.

::: warn Common mistakes at this stage
- **Speed from 10 ms of ticks at a crawl.** One or two ticks give a speed that jumps by 40%. Count over longer, or time the ticks.
- **Trusting an integrated gyro for long.** It drifts by bias × time. Measure the bias while the robot is still, and subtract it.
- **Tilt from an accelerometer while the robot accelerates.** It mistakes speeding up for tilting.
- **Double-integrating an accelerometer for position.** The error grows with time squared.
- **Mixing up the axes.** Every IMU has its own idea of which way x points. Check by tilting it by hand and watching the readings.
:::

## Tasks

::: task 5 Measure the bias
Before driving, the robot stands still for 10 seconds and averages its gyro readings. With the gyro of the last program (bias 0.3, noise 0.2 degrees a second, 100 readings a second), how accurately does that find the bias? With it subtracted, how far does the tilt drift in a minute?

::: solution
Averaging 1000 readings with noise 0.2 gives the bias to within about `0.2 / √1000 ≈ 0.006` degrees a second (lesson 10.1). Subtract that estimate from every reading, and what is left over drifts by typically 0.006 × 60 ≈ 0.4 degrees in a minute, plus a little from the noise; four runs with different seeds drifted between 0.2 and 0.9 degrees, against 18 without. Real robots do this at every start-up. Temperature changes shift the bias again, which is why lesson 10.3's filter keeps correcting it.
:::
:::

::: task 5 Time the ticks
At 0.05 m/s, how long is there between two ticks of lesson 8.1's encoder? If a timer on the motor board counts in microseconds, how precise is the speed worked out from one tick's timing?

::: solution
0.000307 m at 0.05 m/s takes 6.14 ms, 6136 microseconds. Counting to the nearest microsecond is about 1 part in 6000, so the speed is good to about 0.02%, against 40% from counting ticks in 10 ms. At 5 m/s the time between ticks is only 61 microseconds, and the same timer is good only to about 1.6%, which is why drives count ticks at high speed and time them at low speed.
:::
:::

::: task 4 Accelerating looks like tilting
The robot drives on the flat and speeds up at 1 m/s². What tilt does `atan2(ax, az)` report? And braking at 2 m/s²?

::: solution
`ax` reads 1 m/s² of acceleration and `az` reads 9.81, so `atan2(1, 9.81) ≈ 5.8` degrees: it looks as if the robot is pointing up a slope. Braking at 2 m/s² gives `atan2(-2, 9.81) ≈ -11.5` degrees. A tilt from the accelerometer is only true while the robot moves at a steady speed. A balancing robot, which accelerates constantly, cannot use it alone.
:::
:::

::: task 3 Which sensor?
Which sensor would you trust most for each: the robot's heading over the next half second; the direction of "down" over the next hour; how far a wheel has turned; the robot's position after ten minutes of driving?

::: solution
The heading over half a second: the gyro, which is smooth and drifts only a fraction of a degree in that time. "Down" over an hour: the accelerometer, which never drifts. How far a wheel turned: the encoder. The position after ten minutes: none on its own. The encoders slip and add up error, the IMU drifts, and the answer is to combine sensors with something that sees the outside world: Part 11.
:::
:::

## Check yourself

::: check
Q: Why does speed from encoder ticks jump about at low speed?
* Only one or two whole ticks arrive in each short window
- The encoder is broken
- The wheel is slipping
Why: Quantisation: a sensor that reports in steps is coarse when the change is only a few steps.

Q: A gyro has a bias of 0.5 degrees a second. How far off is its integrated angle after 2 minutes?
- 0.5 degrees
* 60 degrees
- It does not drift
Why: Bias times time: 0.5 × 120.

Q: What does an accelerometer measure when the robot is standing still?
- Nothing
* Gravity, which shows which way is down
- The robot's speed
Why: That is how it finds tilt.

Q: Why is an accelerometer's tilt noisy?
* Vibration and the robot's own accelerations are felt as well as gravity
- It drifts over time
- Gravity changes
Why: Its noise does not build up, unlike a gyro's bias.
:::

## Key terms

| Term | Meaning |
|---|---|
| Encoder | A sensor that counts ticks as a wheel or joint turns. |
| Quantisation | Measuring in whole steps, which is coarse when the change is a few steps. |
| Gyroscope | A sensor that measures turn rate about each axis. |
| Accelerometer | A sensor that measures acceleration along each axis, including gravity. |
| IMU | An inertial measurement unit: a gyroscope and an accelerometer together. |
| Drift | An error that keeps growing, such as an integrated gyro bias. |
| Tilt from gravity | `atan2(ax, az)`: the angle from the accelerometer's share of gravity. |
| Double integration | Getting position from acceleration by integrating twice; its error grows with time squared. |
