title: Noise, mean and variance
minutes: 65
robot: Every controller in Part 9 trusted its measurement completely. Real sensors do not deserve that. Point a sonar at a wall exactly 2 metres away and read it ten times: 2.00, 2.06, 2.05, 2.10, 1.98, and so on, never quite the same twice, and on average a little too long. Before a robot can filter, fuse or trust anything, it needs two numbers for each sensor: where its readings centre, and how widely they scatter. This lesson measures both, shows how averaging shrinks the scatter but not the offset, and finds the right way to combine a good sensor with a poor one, which is the first step to the Kalman filter.
can:
  - make random numbers in C++ with `<random>`, seeded so a run can be repeated
  - work out the mean, the variance and the standard deviation of a set of readings
  - say what noise and bias are, and which one averaging removes
  - use the rule that averaging n readings shrinks the scatter by the square root of n
  - combine two sensors by weighting each with one over its variance
---

## Before you start

::: check
Q: In lesson 5.2, why did the median beat the mean on ultrasonic readings?
* One false echo dragged the mean a long way, but not the median
- The median is faster to work out
- The mean only works on integers
Why: That was about rare, wild readings. This lesson is about the small, constant scatter that every reading has.
:::

## Noise and bias

A sensor's reading is the truth, plus two kinds of error:

```text
reading = truth + bias + noise
```

- **Noise** is different every time: a little high, a little low, with no pattern. Electrical interference, a sound echo arriving at a slight angle, the last bit of an analogue-to-digital converter flickering.
- **Bias** is the same every time: a sonar that always reads 3 cm long, because the speed of sound it assumes is for a colder room; a wheel encoder on a tyre that has worn smaller.

They behave very differently. Noise can be averaged away. Bias cannot: every reading has it, so their average has it too. Bias is removed by **calibration**, measuring something whose true value is known and subtracting the difference.

## Random numbers in C++

To study noise, the programs in this lesson make their own, using the standard library's `<random>`. It has two parts:

- A **generator**, which produces a long stream of random-looking whole numbers. `std::mt19937`, the Mersenne Twister, is the usual choice. Give it a **seed**, any whole number, and it produces the same stream every run, which makes a program's results repeatable.
- A **distribution**, which shapes those numbers into the kind you want. `std::uniform_real_distribution<double>(a, b)` gives values spread evenly between `a` and `b`. `std::normal_distribution<double>(mean, sd)` gives the bell-shaped spread that most sensor noise follows.

```cpp
std::mt19937 gen(42);                                // seed 42: the same stream every run
std::normal_distribution<double> noise(0.0, 0.05);   // centred on 0, typically within about 5 cm
double reading = 2.0 + noise(gen);                   // call the distribution with the generator
```

The C++ standard fixes exactly which numbers `std::mt19937` produces from each seed, on every compiler. It does not fix how each distribution turns them into its values. So this lesson's output is what GCC's library prints, and the Run button agrees, because it uses GCC too. Another compiler's library may print different numbers, with the same statistics.

## Centre and spread

For a set of readings `x1 ... xn`:

- The **mean** is their centre: add them up and divide by `n`.
- The **variance** is how far they spread: the average of the squared distances from the mean. Squaring makes every distance count as positive, and makes big misses count for much more than small ones. For readings taken from a sensor, divide by `n - 1` rather than `n`. The mean was worked out from the same readings, so it sits a little closer to them than the truth does, and `n - 1` corrects for that.
- The **standard deviation**, `σ` (sigma), is the square root of the variance. It is in the same units as the readings, metres here, which makes it the number people quote: "this sonar has a noise of 5 cm".

Here is a simulated sonar facing a wall 2 m away, with 5 cm of noise and a 3 cm bias:

::: scene noise
sigma: 5
bias: 3
n: 1
:::

```cpp run
#include <cmath>
#include <iostream>
#include <random>
#include <vector>

double mean(const std::vector<double>& v) {
    double sum = 0.0;
    for (double x : v) sum += x;
    return sum / v.size();
}

double variance(const std::vector<double>& v) {
    double m = mean(v), sum = 0.0;
    for (double x : v) sum += (x - m) * (x - m);
    return sum / (v.size() - 1);
}

int main() {
    std::mt19937 gen(42);                                   // a random number generator, seeded
    std::normal_distribution<double> noise(0.0, 0.05);      // mean 0, standard deviation 5 cm

    const double truth = 2.0, bias = 0.03;                  // the wall is 2 m away; the sensor reads 3 cm long
    std::vector<double> readings;
    for (int i = 0; i < 1000; ++i) {
        readings.push_back(truth + bias + noise(gen));
    }

    double m = mean(readings), sd = std::sqrt(variance(readings));
    int within1 = 0, within2 = 0;
    for (double r : readings) {
        if (std::fabs(r - m) <= sd) ++within1;
        if (std::fabs(r - m) <= 2 * sd) ++within2;
    }
    std::cout << "first five: " << readings[0] << " " << readings[1] << " " << readings[2] << " "
              << readings[3] << " " << readings[4] << "\n";
    std::cout << "mean " << m << " m, standard deviation " << sd << " m\n";
    std::cout << within1 / 10.0 << "% within one standard deviation, " << within2 / 10.0 << "% within two\n";
    std::cout << "the mean is off the truth by " << m - truth << " m\n";
}
```

```output
first five: 2.00249 2.05577 2.05369 2.09842 1.98416
mean 2.03171 m, standard deviation 0.0525094 m
67.4% within one standard deviation, 95.5% within two
the mean is off the truth by 0.0317087 m
```

A thousand readings recover what was put in: a standard deviation of 5.3 cm (the noise was set to 5), and a mean 3.2 cm long (the bias was 3). The percentages are the signature of the bell-shaped **normal distribution**: about 68% of readings land within one standard deviation of the mean, about 95% within two, and about 99.7% within three. So a sonar with `σ = 5 cm` will read more than 10 cm wrong about one time in twenty. A robot that stops when any single reading says "under 10 cm to go" will sometimes stop early, and now you can say how often.

The demo draws the readings as they arrive, piling into a histogram that grows into the bell shape. In 3D, each reading is a dot where the sensor believes the wall is: a cloud around the real wall, centred slightly behind it, by the bias.

## Averaging shrinks the noise, by the square root

Average several readings and the noise partly cancels: some are high, some low. By how much? Run the experiment many times and measure the averages' own scatter:

```cpp run
#include <cmath>
#include <iostream>
#include <random>
#include <vector>

double mean(const std::vector<double>& v) {
    double sum = 0.0;
    for (double x : v) sum += x;
    return sum / v.size();
}

double stddev(const std::vector<double>& v) {
    double m = mean(v), sum = 0.0;
    for (double x : v) sum += (x - m) * (x - m);
    return std::sqrt(sum / (v.size() - 1));
}

int main() {
    std::mt19937 gen(7);
    std::normal_distribution<double> sonar(0.0, 0.05), lidar(0.0, 0.02);
    const double truth = 2.0;

    // average n sonar readings at a time, many times over: how much do the averages scatter?
    for (int n : {1, 4, 16, 64}) {
        std::vector<double> averages;
        for (int trial = 0; trial < 2000; ++trial) {
            double sum = 0.0;
            for (int i = 0; i < n; ++i) sum += truth + sonar(gen);
            averages.push_back(sum / n);
        }
        std::cout << "average of " << n << ": scatters by " << stddev(averages) << " m (0.05 / sqrt(" << n
                  << ") = " << 0.05 / std::sqrt(n) << ")\n";
    }

    // one sonar reading and one lidar reading, each weighted by how much it can be trusted
    const double ws = 1.0 / (0.05 * 0.05), wl = 1.0 / (0.02 * 0.02);
    std::vector<double> plain, weighted;
    for (int trial = 0; trial < 2000; ++trial) {
        double s = truth + sonar(gen), l = truth + lidar(gen);
        plain.push_back((s + l) / 2);
        weighted.push_back((ws * s + wl * l) / (ws + wl));
    }
    std::cout << "sonar and lidar, plain average: scatters by " << stddev(plain) << " m\n";
    std::cout << "sonar and lidar, weighted by 1 / variance: scatters by " << stddev(weighted) << " m\n";
}
```

```output
average of 1: scatters by 0.0492344 m (0.05 / sqrt(1) = 0.05)
average of 4: scatters by 0.0250335 m (0.05 / sqrt(4) = 0.025)
average of 16: scatters by 0.0124557 m (0.05 / sqrt(16) = 0.0125)
average of 64: scatters by 0.0063601 m (0.05 / sqrt(64) = 0.00625)
sonar and lidar, plain average: scatters by 0.0272039 m
sonar and lidar, weighted by 1 / variance: scatters by 0.018441 m
```

The first four lines show the rule:

```text
standard deviation of an average of n readings = σ / √n
```

Four readings halve the noise; sixteen quarter it; sixty-four cut it to an eighth. Each halving costs four times as many readings. The reason: variances of independent errors add, so the sum of `n` readings has variance `n σ²`, and dividing the sum by `n` divides the variance by `n²`, leaving `σ² / n`.

The rule has conditions. The errors must be **independent**, each reading's noise unrelated to the last. And the truth must hold still while you average: a moving robot's distance changes during those 64 readings, which is why lesson 5.1's moving average lags behind. And it does nothing to bias. Average a million readings of a sonar that reads 3 cm long, and you know very precisely a number that is 3 cm wrong.

## Trusting two sensors

The last two lines of the output hold the most useful idea in this lesson. The robot has a sonar (`σ = 5 cm`) and a lidar (`σ = 2 cm`), both measuring the same wall. A plain average of the two scatters by 2.7 cm: **worse than the lidar alone**. Giving the noisy sonar an equal say drags the good reading down.

The fix is to weight each reading by how much it can be trusted, which is one over its variance:

```text
weight = 1 / σ²
combined = (w1 x1 + w2 x2) / (w1 + w2)
σ combined = 1 / √(w1 + w2)
```

The lidar's weight is `1 / 0.02² = 2500`; the sonar's is `1 / 0.05² = 400`. So the lidar gets about six times the say, and the combined reading scatters by `1 / √2900 = 1.86 cm`. That is better than either sensor alone, and the run agrees: 1.84 cm. Adding a worse sensor, weighted properly, still helps a little. Weighted badly, it makes things worse.

This is called **inverse-variance weighting**, and it is the heart of the Kalman filter (lesson 10.4). There, the two "sensors" are a prediction of where the robot should be and a measurement of where it seems to be, each with its own variance.

::: warn Common mistakes at this stage
- **Averaging away bias.** Averaging only removes noise. Calibrate against a known distance to find bias.
- **Expecting averaging to be cheap.** Twice as precise needs four times the readings.
- **Averaging while the truth changes.** A moving robot's average lags behind where it really is.
- **Weighting sensors equally.** A noisy sensor given an equal vote makes the result worse than the best sensor alone.
- **An unseeded, or a different, random setup, then comparing numbers.** Seed the generator to repeat a run, and expect other compilers' distributions to give different values with the same statistics.
- **Dividing by `n` for a handful of readings.** With few readings, `n - 1` gives a fairer variance.
:::

## Tasks

::: task 5 How many readings?
The sonar has `σ = 5 cm`. How many readings must be averaged for the average to have a standard deviation of 1 cm? Check by changing the first program's loop.

::: solution
`0.05 / √n = 0.01` gives `√n = 5`, so `n = 25`. Add 25 to the list of `n` in the second program: the averages scatter by about 0.01 m. At 10 readings a second, that is 2.5 seconds of standing still, which is why a moving robot needs a better method than plain averaging (lesson 10.4).
:::
:::

::: task 5 Calibrate the bias
In the first program, pretend you do not know the bias. Place the robot at a measured 2.000 m from the wall, take 100 readings, and work out a correction. Then apply it to 100 new readings at an unknown distance of 1.5 m.

::: solution
The mean of the 100 calibration readings is about 2.03 m, so the correction is to subtract about 0.03 m (the mean minus 2.000). The correction itself is uncertain by `0.05 / √100 = 0.005 m`, so it is good to about half a centimetre. Readings at 1.5 m, corrected, now centre on 1.5 m within that half centimetre, still with 5 cm of noise each. Real calibration also checks a second distance, because some biases grow with distance (a wrong speed of sound makes a reading wrong by a fixed fraction, not a fixed length).
:::
:::

::: task 4 Combine three
A third sensor, an infrared ranger with `σ = 4 cm`, also faces the wall. With inverse-variance weighting, what is the combined standard deviation of one reading from each of the three? Add it to the second program to check.

::: solution
The weights are 400 (sonar), 2500 (lidar) and `1 / 0.04² = 625` (infrared), 3525 in all. The combined standard deviation is `1 / √3525 ≈ 0.0168 m`, 1.7 cm. Each extra sensor helps, but less and less: the lidar already does most of the work.
:::
:::

::: task 3 Which error?
For each, say whether it is mostly noise or mostly bias: a cheap sonar's readings jumping by a few centimetres; a wheel encoder on a tyre 2% smaller than the robot's settings say; a compass next to a steel frame that always reads 6 degrees off; the last digit of a scale flickering.

::: solution
The sonar's jumping is noise. The small tyre is bias: every distance is 2% short (a bias that grows with distance, as in task 2). The compass near the frame is bias, a fixed offset, found by calibration. The flickering digit is noise. Noise is handled by averaging and filtering; bias by calibration.
:::
:::

## Check yourself

::: check
Q: Which error does averaging many readings remove?
* Noise
- Bias
- Both
Why: Bias is in every reading, so it is in their average too.

Q: A sensor's noise has a standard deviation of 4 cm. Roughly what share of readings fall within 8 cm of the mean?
- 68%
* 95%
- 99.7%
Why: 8 cm is two standard deviations.

Q: How much does averaging 16 independent readings shrink the standard deviation?
- To a sixteenth
* To a quarter
- Not at all
Why: By √16 = 4.

Q: A lidar has `σ = 2 cm` and a sonar `σ = 5 cm`. How should their readings be combined?
- A plain average
* Weighted by one over each one's variance, so the lidar counts about six times as much
- Use only the sonar
Why: A plain average is worse than the lidar alone.
:::

## Key terms

| Term | Meaning |
|---|---|
| Noise | Error that is different in every reading. |
| Bias | Error that is the same in every reading. |
| Calibration | Measuring something known, to find and remove bias. |
| Mean | The centre of a set of readings: their sum divided by their count. |
| Variance | The average squared distance of the readings from their mean. |
| Standard deviation, `σ` | The square root of the variance, in the readings' own units. |
| Normal distribution | The bell-shaped spread of most noise: 68% within 1σ, 95% within 2σ, 99.7% within 3σ. |
| Seed | The number that starts a random generator; the same seed gives the same numbers. |
| Independent | Errors that have nothing to do with each other. |
| Inverse-variance weighting | Combining readings with weights of one over their variance. |
