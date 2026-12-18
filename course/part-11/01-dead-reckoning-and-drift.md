title: Dead reckoning and drift
minutes: 70
robot: A warehouse robot drives 40 metres down an aisle between two racks, 3.2 metres apart. It has no map and no camera, only lesson 8.1's wheel odometry, which reads its wheels to within a few millimetres a metre. At the end, its odometry says it is exactly in the middle of the aisle. Run the same trip 500 times, with the same tiny wheel errors chosen at random each time, and the robots end up spread across the aisle: one in three is touching a rack. Working out where you are from your own movements alone is called dead reckoning. This lesson measures how its error grows, finds where most of it comes from, and shows why nothing inside the robot can stop it. The rest of Part 11 is about what can.
can:
  - say what dead reckoning is, and why its error grows without limit
  - simulate many noisy runs of the same trip to measure a spread (a Monte Carlo simulation)
  - explain why the sideways error grows much faster than the error along the path
  - tell random drift, which cannot be calibrated away, from systematic drift, which can
---

## Before you start

::: check
Q: In lesson 8.1, a robot's heading changes by `(dr - dl) / track` in a step. What does a small error in just one wheel's distance do?
* Changes the heading
- Only changes the distance driven
- Nothing, if the other wheel is right
Why: Any difference between the wheels is a turn. That is where this lesson's trouble starts.

Q: In lesson 10.1, ten readings each with sd 3 mm are added up. What is the sd of the total?
* About 9.5 mm: 3 × √10
- 30 mm
- 3 mm
Why: Independent random errors partly cancel, so their sum grows with the square root of how many there are.
:::

## Dead reckoning

**Dead reckoning** means working out where you are from where you started and how you have moved since: lesson 8.1's odometry, lesson 10.6's heading, a ship's navigator with a compass and a log line. It needs nothing outside the robot. That is its strength, and its flaw: every small error in each step is added to the pose and kept for ever. Nothing ever takes an error back out.

Lesson 8.1 showed **systematic** errors, a track width or a wheel size that is slightly wrong, which make the same mistake every time. This lesson adds **random** errors: a wheel slips a little on dust, rolls over a crack, squashes its tyre on a bump. Each step's error is different and unpredictable. To see what they do, one run is not enough: every run goes differently. So run the trip many times.

## Five hundred robots

A **Monte Carlo simulation** runs the same experiment many times with different random numbers, and looks at the spread of the results. (The name comes from the casino.) Here, 500 copies of lesson 8.1's robot drive the same 40 m straight down the aisle. Each wheel's distance on each 1 cm step has a small random error, an sd of 3 mm for every metre driven (the error grows like the square root of the distance, lesson 10.1). Every robot's odometry says the same thing, "40 m straight ahead, in the middle". The program tracks where each one really is.

::: scene drift
noise: 3
bias: 0
:::

```cpp run
#include <cmath>
#include <iostream>
#include <random>
#include <vector>

const double pi = 3.14159265358979;

struct Pose {
    double x = 0.0, y = 0.0, heading = 0.0;
};

void step(Pose& p, double dl, double dr, double track) {       // lesson 8.1's odometry update
    double d = (dl + dr) / 2.0, dtheta = (dr - dl) / track;
    p.x += d * std::cos(p.heading + dtheta / 2.0);
    p.y += d * std::sin(p.heading + dtheta / 2.0);
    p.heading += dtheta;
}

void report(const std::vector<Pose>& robots, double driven) {
    double mx = 0, my = 0, mh = 0;
    for (const Pose& p : robots) {
        mx += p.x;
        my += p.y;
        mh += p.heading;
    }
    double n = robots.size();
    mx /= n;
    my /= n;
    mh /= n;
    double vx = 0, vy = 0, vh = 0;
    int touching = 0;
    for (const Pose& p : robots) {
        vx += (p.x - mx) * (p.x - mx);
        vy += (p.y - my) * (p.y - my);
        vh += (p.heading - mh) * (p.heading - mh);
        if (std::abs(p.y) > 1.35) ++touching;          // the racks are 1.6 m each side; the robot is 0.5 m wide
    }
    double sd_heading = std::sqrt(vh / n);
    std::cout << driven << " m: along " << 100 * std::sqrt(vx / n) << " cm, across " << 100 * std::sqrt(vy / n)
              << " cm (heading sd x distance / sqrt 3 = " << 100 * sd_heading * driven / std::sqrt(3.0) << " cm), heading "
              << sd_heading * 180 / pi << " deg, " << touching << " of " << n << " touching a rack\n";
}

int main() {
    const int count = 500;
    const double track = 0.43, ds = 0.01;           // lesson 8.1's robot, updated every centimetre
    std::mt19937 gen(11);
    std::normal_distribution<double> wheel_error(0.0, 0.003 * std::sqrt(ds));   // each wheel: sd 3 mm per metre driven
    std::vector<Pose> robots(count);                // where each robot really is; its odometry says (driven, 0)

    double next_report = 5.0;
    for (int i = 1; i <= 4000; ++i) {               // 40 m down the aisle
        for (Pose& p : robots) {
            step(p, ds + wheel_error(gen), ds + wheel_error(gen), track);
        }
        if (i * ds >= next_report - 1e-9) {
            report(robots, i * ds);
            next_report *= 2;
        }
    }

    Pose bent;                                      // no noise, but the right wheel 0.1% bigger than the left
    for (int i = 1; i <= 4000; ++i) {
        step(bent, ds, ds * 1.001, track);
        if (i == 1000 || i == 2000 || i == 4000) {
            std::cout << "0.1% wheel difference, " << i * ds << " m: " << 100 * bent.y << " cm to the left, heading "
                      << bent.heading * 180 / pi << " deg\n";
        }
    }
}
```

```output
5 m: along 0.465401 cm, across 6.31802 cm (heading sd x distance / sqrt 3 = 6.38351 cm), heading 1.26699 deg, 0 of 500 touching a rack
10 m: along 0.727561 cm, across 17.7268 cm (heading sd x distance / sqrt 3 = 17.6916 cm), heading 1.7557 deg, 0 of 500 touching a rack
20 m: along 1.33311 cm, across 50.4899 cm (heading sd x distance / sqrt 3 = 51.5622 cm), heading 2.5585 deg, 1 of 500 touching a rack
40 m: along 4.61203 cm, across 145.139 cm (heading sd x distance / sqrt 3 = 144.329 cm), heading 3.58078 deg, 186 of 500 touching a rack
0.1% wheel difference, 10 m: 11.6332 cm to the left, heading 1.33246 deg
0.1% wheel difference, 20 m: 46.5265 cm to the left, heading 2.66492 deg
0.1% wheel difference, 40 m: 186.005 cm to the left, heading 5.32984 deg
```

`report` works out the mean and sd of the 500 robots' positions and headings (lesson 10.1), and counts the robots more than 1.35 m from the middle of the aisle, close enough for their side to touch a rack.

## Along and across

The two directions behave completely differently.

**Along the aisle**, the error stays tiny: under 5 mm at 5 m, under 5 cm at 40 m. Each wheel's distance errors are random, so they partly cancel, and the distance driven is good to the square root of how far (task 3 shows this alone). By 40 m it grows a little faster, for a reason that comes from the other direction: a robot that has wandered sideways has gone slightly less far forwards.

**Across the aisle**, the error explodes: 6 cm at 5 m, 18 cm at 10 m, 50 cm at 20 m, **1.45 m at 40 m**. Each time the distance doubles, it grows about 2.8 times. At 40 m, 186 of the 500 robots, more than one in three, are touching a rack.

## The heading does it

Where does the sideways error come from? Not from the distance errors directly, but from the heading. A difference between the two wheels' errors is a small turn (`(dr - dl) / track`). Those small random turns add up like any random errors: the heading's sd grows with the square root of the distance, 1.3 degrees at 5 m, 3.6 at 40 m.

And a heading error is paid for on every metre driven afterwards. Driving 1 m with a heading 2 degrees out moves the robot 3.5 cm sideways; the next metre, another 3.5 cm, and so on. Add that up over a heading that is itself drifting, and the sideways sd comes out as:

```text
sideways sd ≈ heading sd × distance / √3
```

The program checks it at each distance: 6.38 cm predicted against 6.32 measured, 144 cm against 145. Since the heading's sd grows like `√distance`, the sideways sd grows like `distance × √distance`: double the distance, and it grows `2 × √2 = 2.8` times, as measured.

This is the single most useful fact about dead reckoning: **heading error is what ruins position**. It is why lesson 10.6 worked so hard on the heading, and why task 4 shows that halving the heading error halves the sideways error.

## Random and systematic

The last three lines show a different kind of error: no noise at all, but the right wheel 0.1% bigger than the left. For lesson 8.1's wheel, that is a radius 0.05 mm too large, less than a worn tyre or a little air pressure. The robot curves steadily left: 12 cm at 10 m, 47 cm at 20 m, **1.86 m at 40 m**, worse than all the random error, and growing with the square of the distance.

But a systematic error can be **calibrated**: it is the same every run, so measure it once and correct for it, as lesson 8.1's track-width task did. Drive straight, measure how far to the side the robot ends, and work out the wheel ratio (task 1). The catch is that random drift is mixed into every measurement, so one run is not enough (task 2).

Random drift cannot be calibrated: it is different every time. Better wheels and a better gyro (lesson 10.6) make it smaller, but nothing inside the robot makes it stop growing. Every sensor the robot has measures how it moved, never where it is. To stop the drift, the robot must measure something **outside itself** whose position it knows: a beacon on a wall (lesson 11.2), or the shape of the room itself (lesson 11.3).

::: warn Common mistakes at this stage
- **Trusting odometry over long distances.** It is excellent over a metre and useless over a hundred.
- **Watching the distance error and ignoring the heading.** The heading is where the position error comes from.
- **Judging from one run.** Random error needs many runs, or a statistical model, to measure.
- **Calibrating with too few runs.** The random spread hides the systematic error you are trying to measure.
- **Expecting a better sensor to stop the drift.** It slows it. Only an outside reference stops it.
:::

## Tasks

::: task 4 Calibrate the wheels
A robot with no noise drives 10 m straight and ends 11.6 cm to the left. Its track is 0.43 m. By how much is the right wheel bigger than the left? (The heading grows steadily, so the sideways offset is `distance² × difference / (2 × track)`.)

::: solution
`difference = 2 × 0.43 × 0.116 / 10² = 0.000998`, so about 0.1%, as in the program. Correct it by scaling the right wheel's distances by `1 / 1.001` in the odometry.
:::
:::

::: task 3 How many runs?
On a real robot, each 10 m run also has the random drift: a sideways sd of 17.7 cm. How many runs do you need to average to measure the 11.6 cm offset with an sd of 2 cm?

::: solution
Averaging `n` runs divides the sd by `√n` (lesson 10.1). `17.7 / √n = 2` gives `n = (17.7 / 2)² ≈ 78` runs. That is why real calibration methods drive shorter, cleverer patterns (a square clockwise and then anticlockwise, so the two kinds of error show up differently) rather than many long straight lines.
:::
:::

::: task 3 Both wheels together
Give both wheels the same random error on each step, as if the whole robot rolled over the same bump (use one random number for both). What happens to the sideways error, and to the error along the aisle?

::: solution
The sideways error and the heading error are exactly zero: the wheels never differ, so the robot never turns. The error along the aisle is now 0.65 cm at 5 m, 0.92 at 10, 1.27 at 20 and 1.83 at 40: it grows exactly like the square root of the distance, doubling for every four times as far. All the sideways drift came from the **difference** between the wheels.
:::
:::

::: task 4 Better wheels
Halve the wheel noise to 1.5 mm per metre. What are the heading sd and the sideways sd at 40 m, and how many robots touch a rack?

::: solution
The heading sd halves to 1.79 degrees, and so does the sideways sd, to 73 cm. Only 33 of the 500 touch a rack. Better, but the drift still grows as `distance × √distance`: drive 64 m instead of 40 and the sideways sd is back to about 1.45 m. Better sensors buy distance; they do not stop the growth.
:::
:::

## Check yourself

::: check
Q: Why does dead reckoning's error grow without limit?
* Every step's error is added to the pose, and nothing measures where the robot is to take it out again
- Because the wheels wear
- Because the code uses `double`
Why: Only a measurement of something outside the robot can bring it back.

Q: After 40 m, which error is far larger?
- Along the path
* Across the path
- They are about the same
Why: Across: 1.45 m against under 5 cm. A heading error moves the robot sideways on every metre afterwards.

Q: The heading sd is 2 degrees (0.035 radians) after 30 m. Roughly what is the sideways sd?
* About 60 cm: 0.035 × 30 / √3
- About 6 cm
- About 2 m
Why: Heading sd × distance / √3.

Q: Which can be removed by calibration?
- Random wheel slip
* A wheel 0.1% bigger than the other
- Both
Why: A systematic error repeats every run, so it can be measured and corrected; random error is different every time.
:::

## Key terms

| Term | Meaning |
|---|---|
| Dead reckoning | Working out where you are from your start and your own movements. |
| Drift | Error that builds up over time or distance and is never removed. |
| Monte Carlo simulation | Running the same experiment many times with different random numbers, to see the spread of results. |
| Random error | A different, unpredictable error on every step. |
| Systematic error | The same error every time; it can be calibrated. |
| Along-track and cross-track error | Error along the direction of travel, and sideways to it. |
| Outside reference | A measurement of something in the world whose position is known. |
