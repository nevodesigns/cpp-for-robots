title: A Kalman filter with matrices
minutes: 80
robot: The robot follows another robot down a corridor, a little convoy carrying parts across a factory. To keep a steady gap it needs to know how fast the lead robot is going, not only where it is, so that it can match that speed instead of always catching up. Its lidar measures the lead robot's position ten times a second, to within 5 cm, but nothing measures its speed. Working the speed out from the change in position gives a number that jumps by 70 cm/s from reading to reading. A Kalman filter whose state holds both the position and the speed estimates the speed it never measures, typically to within 12 cm/s, and the position better than the lidar does. It takes two by two matrices, and Eigen (lesson 7.6) makes them short.
can:
  - write a filter's state as a vector and its uncertainty as a covariance matrix
  - write the matrix predict and update steps in Eigen, with `F`, `Q`, `H` and `R`
  - explain how a filter estimates something it never measures
  - choose the process noise from how hard the target can accelerate
  - see lesson 10.4's filter as the one-number case of the same equations
---

## Before you start

::: check
Q: In lesson 10.4, the estimate has variance `P` and a measurement has variance `R`. What is the Kalman gain?
* `P / (P + R)`
- `R / (P + R)`
- `P × R`
Why: The measurement's share of an inverse-variance weighting. This lesson writes the same thing with matrices.

Q: In Eigen (lesson 7.6), what does `A * B` do for two `Eigen::Matrix2d`?
* Multiplies them as matrices
- Multiplies them number by number
- Adds them
Why: `*` is matrix multiplication, as in lesson 7.2.
:::

## Why not just difference the positions?

Speed is change in position over time, so the obvious answer is to take two lidar readings 0.1 s apart and divide:

```text
speed = (z_now - z_before) / 0.1
```

Each reading has an error with an sd of 5 cm. The difference of two of them has an sd of `5 × √2 = 7.1 cm` (variances add, lesson 10.1), and dividing by 0.1 s makes that **71 cm/s**. The lead robot drives at 1 m/s, so that is almost useless. Dividing by a small `dt` magnifies noise, as lesson 9.3's derivative term did.

Smoothing the differences with lesson 10.3's low-pass helps, but costs lag, the same trade as before. The Kalman filter does better, because it uses what it knows about how a robot moves: position changes by speed times time, and speed changes only as fast as the robot can accelerate.

## The state is a vector

Lesson 10.4's filter kept one number and its variance. This one keeps two numbers, so its **state** is a vector, and its uncertainty is a 2 by 2 matrix:

```text
x = [ position ]          P = [ var(position)              cov(position, speed) ]
    [ speed    ]              [ cov(position, speed)       var(speed)           ]
```

`P` is the **covariance matrix**. Its diagonal holds the variances of each number, as before. The other two entries, which are equal, hold the **covariance**: how the errors in position and speed go together. If the filter thinks the lead is faster than it is, then after a while it will also think the lead is further ahead than it is. The two errors become linked, and the covariance records the link.

That link is the whole trick. When a lidar reading says the lead is 10 cm behind where the filter expected, the filter moves its position estimate back, and, because the errors are linked, it also lowers its speed estimate. **The position reading corrects the speed through the covariance.** No speed is ever measured.

## The model in matrices

**The prediction.** In one tick of `dt`, position moves by speed times `dt`, and speed stays the same:

```text
position = position + speed × dt          F = [ 1  dt ]
speed    = speed                              [ 0   1 ]
```

`F` is the **state transition matrix**, and the prediction is `x = F x`.

The lead robot does not hold its speed: it speeds up and brakes, and the filter does not know when. Model that as an unknown acceleration `a` during each tick. It moves the position by `½ a dt²` and the speed by `a dt`, so its effect is `G a`, with `G = [½ dt², dt]`. If `a` has an sd of `σa`, the uncertainty it adds is

```text
Q = G Gᵀ σa²
```

the **process noise covariance**. `Gᵀ` is `G` transposed (lesson 7.2). `σa` is a number you can reason about: roughly how hard the target accelerates.

**The measurement.** The lidar measures position only:

```text
z = H x + noise,     H = [ 1  0 ],     R = 0.05² = 0.0025
```

`H` picks out of the state what the sensor sees. `R` is the measurement's variance, as in lesson 10.4.

## The same equations, with matrices

Here are lesson 10.4's equations next to the matrix ones:

| Step | One number (10.4) | Matrices |
|---|---|---|
| Predict the state | `x = x + v × dt` | `x = F x` |
| Predict the uncertainty | `P = P + q × dt` | `P = F P Fᵀ + Q` |
| Expected uncertainty of the reading | `P + R` | `S = H P Hᵀ + R` |
| Gain | `K = P / (P + R)` | `K = P Hᵀ S⁻¹` |
| Update the state | `x = x + K (z - x)` | `x = x + K (z - H x)` |
| Update the uncertainty | `P = (1 - K) P` | `P = (I - K H) P` |

Set every matrix to a single number, with `F = 1` and `H = 1`, and the right column becomes the left one. `I` is the identity matrix, the matrix version of 1. `F P Fᵀ` carries the uncertainty forward through the model: it is where the covariance between position and speed appears, because uncertainty in speed becomes uncertainty in position (task 4 works one out by hand). `K` is now a column, one gain per state: how far to move each number for each metre of surprise.

Here only one number is measured, so `S` is a single number and `S⁻¹` is `1 / S`. When a sensor measures several numbers, `S` is a matrix. For a small fixed-size matrix like this, `S.inverse()` is fine; lesson 7.6's warning about `inverse()` was about large systems of equations.

## In C++

```cpp
struct Kalman2D {
    Eigen::Vector2d x;                              // the state: position and speed
    Eigen::Matrix2d P;                              // its covariance

    void predict(double dt, double sigma_a) {
        Eigen::Matrix2d F;
        F << 1, dt,
             0, 1;                                  // position += speed * dt; speed stays the same
        Eigen::Vector2d G(0.5 * dt * dt, dt);       // what an unknown acceleration does in one tick
        Eigen::Matrix2d Q = G * G.transpose() * (sigma_a * sigma_a);
        x = F * x;
        P = F * P * F.transpose() + Q;
    }
    Eigen::Vector2d update(double z, double R) {
        Eigen::RowVector2d H(1, 0);                 // the lidar measures position only
        double S = H * P * H.transpose() + R;       // how uncertain the predicted reading is
        Eigen::Vector2d K = P * H.transpose() / S;  // one gain for position, one for speed
        x += K * (z - H * x);
        P = (Eigen::Matrix2d::Identity() - K * H) * P;
        return K;
    }
};
```

It reads almost line for line like the table. Two Eigen details:

- `Eigen::RowVector2d` is a row of two numbers. `H * P * H.transpose()` is a 1 by 1 matrix, and Eigen lets a 1 by 1 result be assigned to a `double`.
- All the sizes are fixed (`2d`, not `Xd`), so nothing here uses the heap (lesson 7.6). It is safe to run in a control loop.

The program drives the lead robot from 2 m ahead: still for 2 s, up to 1 m/s, braking hard to 0.3 m/s at 10 s, and up to 0.8 m/s at 15 s. It compares three ways to get its speed.

::: scene kalman2d
saexp: -0.3
lidar: 5
pillar: 0
:::

```cpp run
#include <Eigen/Dense>
#include <cmath>
#include <iostream>
#include <random>

struct Kalman2D {
    Eigen::Vector2d x;                              // the state: position and speed
    Eigen::Matrix2d P;                              // its covariance

    void predict(double dt, double sigma_a) {
        Eigen::Matrix2d F;
        F << 1, dt,
             0, 1;                                  // position += speed * dt; speed stays the same
        Eigen::Vector2d G(0.5 * dt * dt, dt);       // what an unknown acceleration does in one tick
        Eigen::Matrix2d Q = G * G.transpose() * (sigma_a * sigma_a);
        x = F * x;
        P = F * P * F.transpose() + Q;
    }
    Eigen::Vector2d update(double z, double R) {
        Eigen::RowVector2d H(1, 0);                 // the lidar measures position only
        double S = H * P * H.transpose() + R;       // how uncertain the predicted reading is
        Eigen::Vector2d K = P * H.transpose() / S;  // one gain for position, one for speed
        x += K * (z - H * x);
        P = (Eigen::Matrix2d::Identity() - K * H) * P;
        return K;
    }
};

double lead_accel(int tick) {                       // the lead robot's plan, tick = 0.1 s
    if (tick >= 20 && tick < 40) return 0.5;        // 2 to 4 s: speed up to 1 m/s
    if (tick >= 100 && tick < 107) return -1.0;     // 10 to 10.7 s: brake to 0.3 m/s
    if (tick >= 150 && tick < 160) return 0.5;      // 15 to 16 s: speed up to 0.8 m/s
    return 0.0;
}

void track(double sigma_a, bool show) {
    std::mt19937 gen(3);
    std::normal_distribution<double> lidar(0.0, 0.05);          // sigma 5 cm
    const double dt = 0.1, R = 0.05 * 0.05;
    double x = 2.0, v = 0.0;                        // the lead robot, 2 m ahead and stopped
    double last_z = 2.0, smooth = 0.0;
    double se_diff = 0, se_smooth = 0, se_kf = 0, se_pos = 0, se_lidar = 0, var_kf = 0;
    int n = 0;
    Eigen::Vector2d K;

    Kalman2D kf;
    kf.x << 2.0, 0.0;
    kf.P << R, 0,
            0, 1.0;                                 // speed unknown: sd 1 m/s

    for (int i = 0; i < 200; ++i) {                 // 20 s of lidar readings, 10 a second
        double a = lead_accel(i);
        x += v * dt + 0.5 * a * dt * dt;            // the truth
        v += a * dt;
        double z = x + lidar(gen);

        double diff = (z - last_z) / dt;            // speed by differencing
        last_z = z;
        smooth += 0.2 * (diff - smooth);            // lesson 10.3's low-pass on it, time constant 0.4 s

        kf.predict(dt, sigma_a);
        K = kf.update(z, R);

        if (i >= 10) {                              // skip the first second, while everything settles
            se_diff += (diff - v) * (diff - v);
            se_smooth += (smooth - v) * (smooth - v);
            se_kf += (kf.x(1) - v) * (kf.x(1) - v);
            se_pos += (kf.x(0) - x) * (kf.x(0) - x);
            se_lidar += (z - x) * (z - x);
            var_kf += kf.P(1, 1);
            ++n;
        }
        int t = i + 1;
        if (show && (t == 20 || t == 30 || t == 40 || t == 50 || t == 100 || t == 110 || t == 120 || t == 130)) {
            std::cout << "t " << t * dt << " s: true speed " << v << ", differenced " << diff << ", smoothed " << smooth
                      << ", Kalman " << kf.x(1) << " (sd " << std::sqrt(kf.P(1, 1)) << ")\n";
        }
    }
    if (show) {
        std::cout << "settled gains: position " << K(0) << ", speed " << K(1) << " per metre of surprise\n";
        std::cout << "typical speed error: differenced " << std::sqrt(se_diff / n) << ", smoothed " << std::sqrt(se_smooth / n) << " m/s\n";
        std::cout << "typical position error: lidar " << std::sqrt(se_lidar / n) << " m, Kalman " << std::sqrt(se_pos / n) << " m\n";
    }
    std::cout << "sigma_a " << sigma_a << ": typical speed error " << std::sqrt(se_kf / n) << " m/s, claimed sd "
              << std::sqrt(var_kf / n) << " m/s\n";
}

int main() {
    track(0.5, true);
    for (double sigma_a : {0.05, 0.2, 1.0, 5.0}) {
        track(sigma_a, false);
    }
}
```

```output
t 2 s: true speed 0, differenced -0.0656749, smoothed 0.0986801, Kalman 0.0446079 (sd 0.100029)
t 3 s: true speed 0.5, differenced 0.593905, smoothed 0.428173, Kalman 0.332785 (sd 0.1)
t 4 s: true speed 1, differenced 1.2096, smoothed 0.738538, Kalman 0.75152 (sd 0.1)
t 5 s: true speed 1, differenced 1.63038, smoothed 1.11268, Kalman 1.10936 (sd 0.1)
t 10 s: true speed 1, differenced 1.04737, smoothed 0.972582, Kalman 0.963505 (sd 0.1)
t 11 s: true speed 0.3, differenced -0.859096, smoothed 0.352066, Kalman 0.503116 (sd 0.1)
t 12 s: true speed 0.3, differenced 0.923777, smoothed 0.463735, Kalman 0.336922 (sd 0.1)
t 13 s: true speed 0.3, differenced -0.609976, smoothed 0.185575, Kalman 0.251575 (sd 0.1)
settled gains: position 0.36, speed 0.8 per metre of surprise
typical speed error: differenced 0.703959, smoothed 0.146198 m/s
typical position error: lidar 0.0502963 m, Kalman 0.0348969 m
sigma_a 0.5: typical speed error 0.118785 m/s, claimed sd 0.100008 m/s
sigma_a 0.05: typical speed error 0.26437 m/s, claimed sd 0.0194033 m/s
sigma_a 0.2: typical speed error 0.158039 m/s, claimed sd 0.0514228 m/s
sigma_a 1: typical speed error 0.121011 m/s, claimed sd 0.164368 m/s
sigma_a 5: typical speed error 0.290109 m/s, claimed sd 0.5 m/s
```

Read the trace. The differenced speed jumps about: 1.63 m/s at 5 s when the truth is 1, and -0.86 m/s at 11 s, going backwards, when the lead is moving forwards at 0.3. Over the run it is typically **70 cm/s** out, as the sum above predicted. The smoothed speed is far better, 14.6 cm/s, about the best a low-pass can do here (a time constant of 0.4 s; longer lags more, shorter is noisier). The Kalman speed is typically **11.9 cm/s** out, and it claims an sd of 10 cm/s: honest, by lesson 10.4's test.

It also improves the position, 3.5 cm against the lidar's own 5.0 cm, because each reading is now checked against a prediction that knows the speed.

## The gains settle

The settled gains are 0.36 for position and 0.8 for speed. A reading 10 cm further ahead than expected moves the position estimate 3.6 cm forward and the speed estimate up by 8 cm/s. Like lesson 10.4's gain, they settle to constants when `Q` and `R` stay the same. A filter run with those fixed gains has its own name, an **alpha-beta filter**, and is used where computing power is very short. The Kalman filter works the right pair out for you, and changes them when the conditions change (task 2).

## Choosing σa

`σa` is the one number to tune, and it has a meaning: roughly how hard the target accelerates. This lead robot speeds up at 0.5 m/s² and brakes at 1 m/s², and the best results come from `σa` around 0.5 to 1:

| `σa` (m/s²) | The filter believes | Typical speed error | Claimed sd |
|---|---|---|---|
| 0.05 | the lead hardly ever changes speed | 26 cm/s | 1.9 cm/s |
| 0.2 | it changes speed gently | 16 cm/s | 5.1 cm/s |
| 0.5 | it accelerates about as hard as it really does | 11.9 cm/s | 10 cm/s |
| 1 | it accelerates harder | 12.1 cm/s | 16 cm/s |
| 5 | it can change speed almost instantly | 29 cm/s | 50 cm/s |

Too small, and the filter is smooth but slow to believe a change, and badly overconfident: it claims 1.9 cm/s while it is 26 cm/s out. Too large, and it follows the lidar's noise, back towards plain differencing, and now it is **underconfident**, claiming more uncertainty than it has. Underconfidence is the safer error, but it wastes good information.

Even well tuned, it lags a sudden change. At 11 s the lead has braked to 0.3 m/s; the filter still says 0.50. Its model says speed changes only through random acceleration, so a hard brake takes several readings to believe. If the lead robot could tell the follower what acceleration it is commanding, the filter could use it in the prediction, as a **control input**: `x = F x + G a`. Task 3 does that.

::: warn Common mistakes at this stage
- **Forgetting the covariance.** Two separate 1D filters, one for position and one for speed, cannot work: nothing measures speed, so its filter never gets an update. The off-diagonal of `P` is what connects them.
- **`P` that is not symmetric.** It should always be. If rounding makes it drift, a common fix is `P = 0.5 * (P + P.transpose())` after each update.
- **`auto` with Eigen expressions** (lesson 7.6). Write the types out, as here.
- **Mixing up which way `H` goes.** `H` turns a state into what the sensor would read, so it has one row per measured number and one column per state number.
- **Starting with a tiny `P`.** If the speed is unknown, say so: here its starting sd is 1 m/s.
:::

## Tasks

::: task 4 A worse lidar
Make the lidar's noise 15 cm, with `R` to match. What happens to the gains, the speed error and the position error?

::: solution
The gains fall to 0.23 for position and 0.29 for speed: each reading is trusted less. The typical speed error rises to 18 cm/s (differencing is now 2.1 m/s out, and the smoothed speed 34 cm/s). The position error is 8.7 cm against the lidar's 15 cm. With a noisier sensor, the filter leans more on its model, and its advantage over the simple methods grows. This time `σa` of 1 does slightly better (17.8 cm/s): `R` and `Q` are tuned together, not separately.
:::
:::

::: task 5 Behind a pillar
The lead robot passes behind a pillar from 9 to 12 seconds, and the lidar loses it. Skip every update in that time (keep predicting). At 12 s, how far off is the position, and what sd does the filter claim? And half a second after the lead reappears?

::: solution
The lead braked at 10 s, while it was hidden. The filter, predicting at constant speed, thinks it is 94 cm further ahead than it is, with a claimed sd of 57 cm: wrong, but it knows it is very unsure. A follower should slow down when its estimate becomes that uncertain, which it can only do because the filter says so. Half a second after the lead reappears, the large `P` gives large gains, and the position is 1.2 cm out and the speed 2.6 cm/s out. No special code was needed for the gap or the recovery.
:::
:::

::: task 5 Told the acceleration
The lead robot now broadcasts the acceleration it is commanding, `lead_accel(i)`. Add it to `predict` as a control input, `x = F * x + G * accel`. Since the model is now nearly right, try `σa` of 0.1, which allows for the lead not following its command exactly. What is the typical speed error?

::: solution
1.7 cm/s, against 11.9 cm/s without it, and the lag after braking disappears. The position error falls to 2.8 cm. The process noise now only has to cover what the model gets wrong, not every change of speed. This is why robots in a convoy share their commands, and why a robot's own filter always feeds its own commanded acceleration into its prediction. (In this simulation the lead follows its commands exactly, so the result is better than a real robot would see.)
:::
:::

::: task 3 One prediction by hand
`P` is a diagonal matrix with 0.01 (position) and 0.04 (speed). Work out `F P Fᵀ` for `dt = 0.1`, without `Q`. Where did the covariance come from?

::: solution
`F P = [[0.01, 0.004], [0, 0.04]]`, and multiplying by `Fᵀ` gives `[[0.0104, 0.004], [0.004, 0.04]]`. The position's variance grew by `0.04 × 0.1² = 0.0004`, uncertainty in speed turning into uncertainty in position. And a covariance of 0.004 appeared where there was none: the model has linked the two errors, which is what lets the next position reading correct the speed.
:::
:::

## Check yourself

::: check
Q: Nothing measures the lead robot's speed. How does the filter estimate it?
- It differences two readings
* Through the covariance: the prediction links speed errors to position errors, so a position reading corrects both
- It guesses a constant speed
Why: The off-diagonal of `P`, created by `F P Fᵀ`, carries the correction from position to speed.

Q: The state is [position, speed] and a sensor measures position. What is `H`?
* `[1, 0]`
- `[0, 1]`
- The identity
Why: `H x` must give what the sensor would read: the position.

Q: The filter claims an sd of 2 cm/s but is really 26 cm/s out. What should you change?
* Increase `σa`: it is overconfident about the lead holding its speed
- Decrease `σa`
- Decrease `R`
Why: Too little process noise makes a filter trust its model too much.

Q: To track a robot moving in a plane (x, y, and both speeds), how big are the state and `P`?
- 2 numbers, a 2 by 2 matrix
* 4 numbers, a 4 by 4 matrix
- 4 numbers, a 2 by 2 matrix
Why: One entry per state number, and `P` has a row and column for each. The equations do not change.
:::

## Key terms

| Term | Meaning |
|---|---|
| State vector | All the numbers a filter estimates, here position and speed. |
| Covariance matrix, `P` | The variances of the state's numbers on its diagonal, and how their errors go together off it. |
| Covariance | How two errors vary together; it lets a filter estimate what it never measures. |
| State transition matrix, `F` | The model's prediction of the next state from this one. |
| Process noise covariance, `Q` | The uncertainty each prediction adds; here from an unknown acceleration of sd `σa`. |
| Measurement matrix, `H` | What a sensor would read for a given state. |
| Control input | A known input, such as a commanded acceleration, used in the prediction. |
| Alpha-beta filter | A position and speed filter with fixed gains, what a Kalman filter settles to. |
| Underconfident | Claiming more uncertainty than the real error. |
