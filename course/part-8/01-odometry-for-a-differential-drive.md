title: Odometry for a differential drive
minutes: 65
robot: Ask a robot where it is, and the first answer it can give, before any map or camera, comes from its wheels. Each wheel's encoder counts ticks; from how far each wheel has rolled, the robot works out how far it moved and how much it turned, and adds that onto where it was. This is odometry. It is fast and always available, and it slowly goes wrong. This lesson builds it from encoder counts to a pose, handles counters that wrap round, and measures how small errors in the robot's measurements grow into large errors in where it thinks it is.
can:
  - turn encoder ticks into the distance each wheel rolled
  - work out how far a differential-drive robot moved and turned from its two wheels
  - update a pose step by step, using the heading halfway through each step
  - read encoder counters that wrap round, safely
  - explain how errors in wheel size and wheel spacing grow into errors in the pose
---

## Before you start

::: check
Q: In lesson 3.4, with the left wheel at `l` and the right at `r` m/s and the wheels `track` apart, how fast did the robot turn?
- `(l + r) / 2`
* `(r - l) / track`
- `r * l / track`
Why: Odometry uses the same formulas with distances instead of speeds.
:::

## From ticks to distance

Lesson 1.4's encoder counted 1024 ticks for each turn of a wheel of radius 0.05 m. One turn rolls the wheel's circumference, `2π × 0.05` m, so each tick is that divided by 1024:

```text
metres_per_tick = 2 * pi * wheel_radius / ticks_per_turn = 0.000307 m, about 0.3 mm
```

So between two readings, if the left encoder advanced by `Δticks_left`, the left wheel rolled `dl = Δticks_left * metres_per_tick`, and likewise `dr` for the right.

## From two wheels to the robot

Over one short step, the robot's centre moves the average of the two distances, and it turns by their difference divided by the track width (lesson 3.4, with distances in place of speeds):

```text
d     = (dl + dr) / 2           how far the centre moved
dθ    = (dr - dl) / track       how much the heading changed, in radians
```

Then the pose moves on by `d` in the direction the robot faced. Which direction, though? The heading changed during the step. Using the heading *halfway* through, `θ + dθ / 2`, is much more accurate than using the heading at the start:

```text
x += d * cos(θ + dθ / 2)
y += d * sin(θ + dθ / 2)
θ += dθ
```

::: scene odometry
track_error: 1
radius_error: 0
:::

```cpp run
#include <cmath>
#include <cstdint>
#include <iostream>

const double pi = 3.14159265358979;

struct Pose {
    double x = 0.0, y = 0.0, heading = 0.0;
};

class Odometry {
public:
    Odometry(double wheel_radius_m, double track_m, int ticks_per_turn)
        : m_per_tick_(2.0 * pi * wheel_radius_m / ticks_per_turn), track_(track_m) {}

    void update(std::int64_t left_ticks, std::int64_t right_ticks) {
        double dl = (left_ticks - last_left_) * m_per_tick_;
        double dr = (right_ticks - last_right_) * m_per_tick_;
        last_left_ = left_ticks;
        last_right_ = right_ticks;

        double d = (dl + dr) / 2.0;
        double dtheta = (dr - dl) / track_;
        pose_.x += d * std::cos(pose_.heading + dtheta / 2.0);
        pose_.y += d * std::sin(pose_.heading + dtheta / 2.0);
        pose_.heading += dtheta;
    }

    const Pose& pose() const { return pose_; }

private:
    double m_per_tick_;
    double track_;
    std::int64_t last_left_ = 0, last_right_ = 0;
    Pose pose_;
};

int main() {
    Odometry odo(0.05, 0.43, 1024);
    std::int64_t left = 0, right = 0;

    for (int i = 0; i < 100; ++i) {            // straight on: both wheels 33 ticks a step
        left += 33;
        right += 33;
        odo.update(left, right);
    }
    std::cout << "after driving straight: x " << odo.pose().x << " m, heading " << odo.pose().heading * 180 / pi << "\n";

    for (int i = 0; i < 100; ++i) {            // spin on the spot: wheels opposite ways
        left -= 7;
        right += 7;
        odo.update(left, right);
    }
    std::cout << "after spinning: x " << odo.pose().x << " m, heading " << odo.pose().heading * 180 / pi << " degrees\n";
}
```

```output
after driving straight: x 1.01243 m, heading 0
after spinning: x 1.01243 m, heading 57.2311 degrees
```

3300 ticks on each wheel is 1.012 m. Then 700 ticks opposite ways turns the robot on the spot: 1400 ticks' difference is 0.43 m of wheel travel, over the 0.43 m track, which is almost exactly 1 radian, 57.2 degrees. Its centre does not move: `d` was 0 on every step.

The class keeps the *last* counts and works with the change since then, so it can be fed the encoders' running totals as they come. Counts are kept as `std::int64_t`, because a total can grow very large (lesson 1.4's 58-hour overflow).

## Counters that wrap round

Many encoder chips, and lesson 6.6's motor board, report the count in a 16-bit number: after 65,535 it goes back to 0, and below 0 it goes to 65,535. A robot driving forwards past the wrap sees the count fall from 65,530 to 2, a "change" of -65,528 ticks: the odometry would jump 20 m backwards.

The fix uses lesson 6.6's two's complement. Subtract the two raw counts as unsigned 16-bit numbers, and turn the result into a *signed* 16-bit number. Any change smaller than half the range comes out right, even across the wrap:

```cpp run
#include <cstdint>
#include <iostream>

std::int16_t tick_change(std::uint16_t now, std::uint16_t before) {
    return static_cast<std::int16_t>(static_cast<std::uint16_t>(now - before));
}

int main() {
    std::cout << "65530 to 2: " << tick_change(2, 65530) << " ticks\n";       // forwards across the wrap
    std::cout << "3 to 65533: " << tick_change(65533, 3) << " ticks\n";       // backwards across it
    std::cout << "1000 to 1040: " << tick_change(1040, 1000) << " ticks\n";   // no wrap at all
}
```

```output
65530 to 2: 8 ticks
3 to 65533: -6 ticks
1000 to 1040: 40 ticks
```

The robot then adds each signed change to its own 64-bit total, which never wraps in practice. The one requirement: read the counter often enough that it can never change by more than 32,767 between two readings. At 10 turns a second and 1024 ticks a turn, that is more than 3 seconds; reading at 100 times a second leaves a wide margin.

## How odometry goes wrong

Odometry is only as good as the numbers it is given. Three kinds of error creep in:

- **Wheel radius.** If the real wheels are 1% smaller than the code believes (worn tyres, or under-inflated ones), every distance comes out 1% too long. After 100 m, the robot thinks it has gone 101 m.
- **Track width.** If the real track is 1% wider than the code believes, every turn comes out 1% too large. A heading error is far worse than a distance error, because every metre driven afterwards goes in the wrong direction.
- **Slip.** Wheels skid on smooth floors and spin on loose ground, rolling without moving the robot, or the other way round. No arithmetic can see that.

The demo drives the robot round a 2 m square, perfectly, while its odometry uses a track width and a wheel radius that are slightly wrong. The true path and the odometry's path start together and pull apart; a 1% error in the track width alone leaves the robot several centimetres from where it believes it is after a single square, and the error keeps growing with every lap.

These errors add up without limit: nothing in odometry ever corrects them. That is the reason for Part 10's sensor fusion and Part 11's localisation, which correct the drift using things the robot can see.

::: warn Common mistakes at this stage
- **Using the heading at the start of the step.** Use `θ + dθ / 2`; with large steps, the start heading cuts every corner.
- **Subtracting wrapped counters as ordinary numbers.** Cast the difference to the signed type of the counter's size.
- **Reading encoders too rarely.** Between two readings, the counter must not change by more than half its range.
- **Trusting the nominal wheel size and track.** Measure them, or better, calibrate them: drive a known distance and a known number of turns, and adjust (the tasks below).
- **Believing odometry for long.** It drifts without limit. Use it for short-term motion, corrected by other sensors.
:::

## Tasks

::: task 5 A metre, counted
How many ticks should each wheel count for the robot to drive exactly 1 m straight? Write a loop that adds ticks until `odo.pose().x` reaches 1 m, and print the count.

::: solution
1 m divided by 0.000307 m per tick is 3259.5 ticks (lesson 1.9's task worked out the same number). A loop that adds one tick to each wheel per update reaches x of 1 m at 3260 ticks, overshooting by half a tick: the robot cannot stop between ticks.
:::
:::

::: task 5 Calibrate the wheels
The robot is told to drive 10 m by odometry, and a tape measure says it really went 9.85 m. By how much should the wheel radius in the code change?

::: solution
The odometry over-counted: it believed 10 m where 9.85 m was driven, so each tick is really 9.85 / 10 of what the code thinks. Multiply the wheel radius in the code by 0.985 (from 0.05 to 0.04925 m). This is the standard calibration: a long straight run, a measured distance, a ratio. A longer run makes the measurement more accurate.
:::
:::

::: task 4 Calibrate the track
The robot spins on the spot until its odometry says it has turned 10 full turns (3600 degrees). Watching it, it actually turned 3570 degrees. How should the track width in the code change?

::: solution
The odometry reported more turning than happened, so its `dθ = (dr - dl) / track` is too large: the track in the code is too small. Multiply it by 3600 / 3570 = 1.0084, from 0.43 to about 0.4336 m. Ten turns make a one-degree-per-turn error easy to see; in one turn it would be too small to notice.
:::
:::

::: task 3 Why halfway?
Over one step the robot moves 0.5 m while turning 90 degrees, starting facing along x. Compare the position the start-heading formula gives with the halfway-heading formula. Which is closer to the true arc's end, (0.318, 0.318)?

::: solution
With the start heading, all 0.5 m go along x: (0.5, 0). With the halfway heading, 45 degrees, it goes to (0.354, 0.354). The real arc ends at (0.318, 0.318) (a quarter circle of radius 0.318 m). The halfway formula is far closer, and with the small steps of a real robot (milliseconds, not quarter turns) the difference becomes negligible.
:::
:::

## Check yourself

::: check
Q: Over one step, the left wheel rolls 0.10 m and the right 0.12 m, with a track of 0.4 m. How far does the centre move, and how much does the robot turn?
* 0.11 m, and 0.05 radians to the left
- 0.22 m, and 0.05 radians to the right
- 0.11 m, and no turn
Why: `d = (0.10 + 0.12) / 2`; `dθ = (0.12 - 0.10) / 0.4`, positive, so left.

Q: A 16-bit counter goes from 65,534 to 1 as the robot drives forwards. What change should odometry use?
- -65,533 ticks
* 3 ticks
- 1 tick
Why: Subtract as unsigned 16-bit and read the result as signed: the wrap is handled.

Q: Which error makes odometry worst over a long drive?
- A small error in the wheel radius
* A small error in the track width
- Neither: odometry corrects itself
Why: It makes the heading wrong, and every later metre goes in the wrong direction.

Q: Does odometry's error ever shrink on its own?
- Yes, it averages out
* No, it only grows; other sensors must correct it
- Only on smooth floors
Why: Each step's error is added to all the earlier ones.
:::

## Key terms

| Term | Meaning |
|---|---|
| Odometry | Working out where the robot is by adding up its wheels' motion. |
| Metres per tick | How far a wheel rolls for one encoder tick. |
| Track width | The distance between the left and right wheels. |
| Midpoint heading | The heading halfway through a step, used to move the pose. |
| Wraparound | A fixed-size counter going from its largest value back to 0. |
| Slip | A wheel turning without the robot moving as far, or at all. |
| Drift | Error that grows the longer odometry runs. |
| Calibration | Measuring the real wheel size and track by driving and comparing. |
