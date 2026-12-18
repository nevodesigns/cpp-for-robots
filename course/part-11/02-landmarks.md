title: Landmarks
minutes: 80
robot: Back in lesson 11.1's warehouse aisle, someone has fixed small reflective strips to the rack uprights, one every 2.5 metres on each side, and written down where each one is. The robot's lidar picks them out easily, because they shine much brighter than cardboard. Each time it sees one, it measures how far away it is and in which direction, and since it knows where that reflector is, it can work out where it must be standing. Its position stops drifting: after 40 metres, dead reckoning is 38 cm out, and the robot using the reflectors is 1.4 cm out, and stays that way however far it drives. Until it is switched on in the wrong place. Then, because every reflector looks the same, it can lock on to the wrong ones and be confidently, permanently 2.5 metres wrong.
can:
  - work out a robot's position from the range and bearing to a landmark whose position is known
  - describe how uncertain that fix is, as a covariance turned to point along the beam
  - correct dead reckoning with landmark fixes in a Kalman filter
  - match each sighting to a landmark on the map, and reject sightings that match nothing
  - explain why identical landmarks can make a filter lock on to the wrong answer
---

## Before you start

::: check
Q: In lesson 11.1, what stopped dead reckoning's error from growing?
- A better gyro
* Nothing inside the robot can; it needs a measurement of something outside it
- Driving more slowly
Why: This lesson adds that outside measurement.

Q: In lesson 7.2, what does multiplying a vector by a rotation matrix do?
* Turns it by the matrix's angle, keeping its length
- Stretches it
- Moves it sideways
Why: This lesson turns an uncertainty, not just a vector.
:::

## A landmark

A **landmark** is something the robot can recognise and whose position is known: a reflector on a wall, a pillar, a marker on the floor, a door frame. A real map lists them. Here the map is 34 reflectors, every 2.5 m along each rack.

A lidar measures two things about a reflector: its **range** `r`, how far away it is, and its **bearing** `β`, the angle to it from the direction the robot faces. If the robot also knows its heading `θ` (lesson 10.6's gyro gives it to about 1 degree), the beam to the reflector points at `φ = θ + β` on the map. The reflector is `r` along that beam from the robot, so the robot is `r` back along it from the reflector:

```text
robot = landmark - r × (cos φ, sin φ)
```

One sighting, one position. This is a **fix**.

## How good is a fix?

A fix is not equally good in every direction. The range is measured to about 2 cm, so the fix is good to 2 cm **along the beam**. **Across the beam**, any error in the angle, the bearing's 0.5 degrees and the heading's 1 degree together, is multiplied by the range: at 5 m, 1.1 degrees is about 10 cm.

So a fix's uncertainty is an ellipse, long across the beam and short along it. In the beam's own directions its covariance is simple, the two variances on the diagonal (lesson 10.5). To put it on the map, turn it to the beam's angle with lesson 7.2's rotation matrix:

```text
R = rot(φ) × [ 0.02²             0         ] × rot(φ)ᵀ
             [ 0        r² × (angle sd)²   ]
```

The result is a full 2 by 2 covariance, with off-diagonal terms whenever the beam is not along an axis. It says something useful: **a reflector to the side pins down how far across the aisle the robot is; a reflector ahead pins down how far along it is.** Sightings in different directions complement each other, and the filter combines them by itself.

## A filter for the position

The state is the robot's position, `x = (x, y)`, with covariance `P`.

**Predict** with dead reckoning: move by the distance driven along the gyro's heading, and add uncertainty: a little along the way (wheel slip, lesson 11.1), more sideways (the heading's error). Like the fix, that uncertainty is written in the robot's own directions and turned to its heading.

**Update** with each fix. A fix measures the position itself, so `H` is the identity matrix, and lesson 10.5's update becomes

```text
K = P (P + R)⁻¹
x = x + K (z - x)
P = (I - K) P
```

Everything here is linear, because the heading comes from the gyro, not from the filter. A filter that also estimated the heading would have to straighten out a curved measurement model: lesson 10.4's extended Kalman filter.

## Which reflector was that?

The reflectors all look the same. When the lidar sees one, which one on the map is it? This is **data association**, and it is often the hardest part of using landmarks.

The robot works out where the reflector it saw must be, if its own position estimate is right: `x + r × (cos φ, sin φ)`. Then it picks the map's reflector nearest that point. "Nearest" is measured in standard deviations, not metres, using the combined uncertainty `S = P + R`:

```text
d² = vᵀ S⁻¹ v,     v = map reflector - seen point
```

`d` is called the **Mahalanobis distance**. This is lesson 10.6's innovation gate, `y² / S`, in two dimensions. A reflector more than 3 sd away (`d² > 9`) is not a match, and a sighting with no match at all is ignored: it might be a shiny pipe that is not on the map.

## In C++

The heart of it is three small functions and a filter:

```cpp
Eigen::Matrix2d rotation(double angle) {            // lesson 7.2
    Eigen::Matrix2d r;
    r << std::cos(angle), -std::sin(angle),
         std::sin(angle),  std::cos(angle);
    return r;
}

struct PositionFilter {
    Eigen::Vector2d x;                              // where the robot is
    Eigen::Matrix2d P;                              // its covariance

    void predict(double ds, double heading) {
        Eigen::Matrix2d q;
        q << 0.002 * 0.002, 0,                      // per metre: along the way, wheel slip
             0, 0.01 * 0.01;                        // and sideways, from the heading's error
        Eigen::Matrix2d rot = rotation(heading);
        x += ds * Eigen::Vector2d(std::cos(heading), std::sin(heading));
        P += rot * q * rot.transpose() * ds;        // turned to point the way the robot is going
    }
    void update(const Eigen::Vector2d& z, const Eigen::Matrix2d& R) {   // z: a measured position, so H = I
        Eigen::Matrix2d K = P * (P + R).inverse();
        x += K * (z - x);
        P = (Eigen::Matrix2d::Identity() - K) * P;
    }
};
```

`rot * q * rot.transpose()` is the turning of an uncertainty, used both for the prediction and, in `fix_covariance` below, for each fix. `.inverse()` on a 2 by 2 matrix is cheap and safe (lesson 10.5).

The program drives lesson 11.1's robot 40 m down the aisle, with a lidar sweep every 10 cm. It runs three times: starting where it believes it is, starting 1.0 m further back than it believes, and starting 1.4 m back. The simulation also knows which reflector each sighting really came from, so it can count wrong matches; the robot cannot.

::: scene landmarks
start: 0
spacing: 2.5
:::

```cpp run
#include <Eigen/Dense>
#include <cmath>
#include <iostream>
#include <random>
#include <vector>

const double pi = 3.14159265358979;
const double range_sd = 0.02, bearing_sd = 0.5 * pi / 180, heading_sd = 1.0 * pi / 180;

Eigen::Matrix2d rotation(double angle) {            // lesson 7.2
    Eigen::Matrix2d r;
    r << std::cos(angle), -std::sin(angle),
         std::sin(angle),  std::cos(angle);
    return r;
}

struct PositionFilter {
    Eigen::Vector2d x;                              // where the robot is
    Eigen::Matrix2d P;                              // its covariance

    void predict(double ds, double heading) {
        Eigen::Matrix2d q;
        q << 0.002 * 0.002, 0,                      // per metre: along the way, wheel slip
             0, 0.01 * 0.01;                        // and sideways, from the heading's error
        Eigen::Matrix2d rot = rotation(heading);
        x += ds * Eigen::Vector2d(std::cos(heading), std::sin(heading));
        P += rot * q * rot.transpose() * ds;        // turned to point the way the robot is going
    }
    void update(const Eigen::Vector2d& z, const Eigen::Matrix2d& R) {   // z: a measured position, so H = I
        Eigen::Matrix2d K = P * (P + R).inverse();
        x += K * (z - x);
        P = (Eigen::Matrix2d::Identity() - K) * P;
    }
};

// how uncertain a fix is: range_sd along the beam, range times the angle's sd across it
Eigen::Matrix2d fix_covariance(double range, double beam_angle) {
    Eigen::Matrix2d d = Eigen::Vector2d(range_sd * range_sd,
                                        range * range * (bearing_sd * bearing_sd + heading_sd * heading_sd)).asDiagonal();
    Eigen::Matrix2d rot = rotation(beam_angle);
    return rot * d * rot.transpose();
}

// which reflector on the map was that? the nearest, if it is within 3 sd
int associate(const std::vector<Eigen::Vector2d>& map, const Eigen::Vector2d& seen, const Eigen::Matrix2d& S) {
    Eigen::Matrix2d S_inv = S.inverse();
    int best = -1;
    double best_d2 = 9.0;
    for (int m = 0; m < static_cast<int>(map.size()); ++m) {
        Eigen::Vector2d v = map[m] - seen;
        double d2 = v.transpose() * S_inv * v;      // squared distance in standard deviations
        if (d2 < best_d2) {
            best_d2 = d2;
            best = m;
        }
    }
    return best;
}

void drive(double start_error, bool show) {
    std::mt19937 gen(21);
    std::normal_distribution<double> unit(0.0, 1.0);
    const double ds = 0.1, track = 0.43;           // a lidar sweep every 10 cm driven

    std::vector<Eigen::Vector2d> map;               // reflectors on the racks, every 2.5 m on both sides
    for (int k = 0; k <= 16; ++k) {
        map.emplace_back(2.5 * k, 1.6);
        map.emplace_back(2.5 * k, -1.6);
    }

    Eigen::Vector2d truth(0.0, 0.0);
    double true_heading = 0.0, gyro_error = 0.0;
    Eigen::Vector2d reckoned(start_error, 0.0);     // dead reckoning: wheels for distance, the gyro for heading
    PositionFilter f{Eigen::Vector2d(start_error, 0.0), Eigen::Matrix2d::Zero()};
    f.P(0, 0) = start_error == 0.0 ? 0.0001 : 1.0;  // unsure of the start? an sd of 1 m along the aisle
    f.P(1, 1) = 0.0001;
    double se_dr = 0, se_kf = 0, var_kf = 0;
    int n = 0, used = 0, wrong = 0;

    for (int i = 1; i <= 400; ++i) {                // 40 m
        double dl = ds + 0.003 * std::sqrt(ds) * unit(gen), dr = ds + 0.003 * std::sqrt(ds) * unit(gen);
        double d = (dl + dr) / 2, dtheta = (dr - dl) / track;      // lesson 11.1's robot, really
        truth += d * Eigen::Vector2d(std::cos(true_heading + dtheta / 2), std::sin(true_heading + dtheta / 2));
        true_heading += dtheta;
        gyro_error += 0.0026 * std::sqrt(ds) * unit(gen);          // lesson 10.6's heading drifts slowly
        double heading = true_heading + gyro_error;

        reckoned += ds * Eigen::Vector2d(std::cos(heading), std::sin(heading));
        f.predict(ds, heading);

        for (int j = 0; j < static_cast<int>(map.size()); ++j) {  // the lidar sees each reflector within 6 m
            Eigen::Vector2d rel = map[j] - truth;
            if (rel.norm() > 6.0) continue;
            double range = rel.norm() + range_sd * unit(gen);
            double bearing = std::atan2(rel.y(), rel.x()) - true_heading + bearing_sd * unit(gen);

            double beam = heading + bearing;        // the beam's direction on the map, as far as the robot knows
            Eigen::Vector2d along_beam(std::cos(beam), std::sin(beam));
            Eigen::Matrix2d R = fix_covariance(range, beam);
            int m = associate(map, f.x + range * along_beam, f.P + R);
            if (m < 0) continue;                    // nothing on the map there: ignore it
            ++used;
            if (m != j) ++wrong;                    // only the simulation can know this
            f.update(map[m] - range * along_beam, R);
        }

        double e_dr = (reckoned - truth).norm(), e_kf = (f.x - truth).norm();
        se_dr += e_dr * e_dr;
        se_kf += e_kf * e_kf;
        var_kf += f.P.trace();
        ++n;
        if (show && i % 100 == 0) {
            std::cout << i * ds << " m: dead reckoning " << 100 * e_dr << " cm out; with landmarks " << 100 * e_kf
                      << " cm out (claimed sd " << 100 * std::sqrt(f.P.trace()) << " cm)\n";
        }
    }
    std::cout << "start " << start_error << " m out: typical error, dead reckoning " << 100 * std::sqrt(se_dr / n)
              << " cm, with landmarks " << 100 * std::sqrt(se_kf / n) << " cm (claimed " << 100 * std::sqrt(var_kf / n)
              << " cm); " << wrong << " of " << used << " sightings matched to the wrong reflector\n";
}

int main() {
    drive(0.0, true);
    drive(1.0, false);
    drive(1.4, false);
}
```

```output
10 m: dead reckoning 0.828539 cm out; with landmarks 0.494103 cm out (claimed sd 0.562483 cm)
20 m: dead reckoning 3.08249 cm out; with landmarks 0.15856 cm out (claimed sd 0.562092 cm)
30 m: dead reckoning 17.6682 cm out; with landmarks 0.591529 cm out (claimed sd 0.561046 cm)
40 m: dead reckoning 37.9974 cm out; with landmarks 1.40029 cm out (claimed sd 0.611413 cm)
start 0 m out: typical error, dead reckoning 14.8716 cm, with landmarks 0.622891 cm (claimed 0.577637 cm); 0 of 3514 sightings matched to the wrong reflector
start 1 m out: typical error, dead reckoning 100.391 cm, with landmarks 0.623667 cm (claimed 0.579602 cm); 0 of 3514 sightings matched to the wrong reflector
start 1.4 m out: typical error, dead reckoning 140.075 cm, with landmarks 249.999 cm (claimed 0.587863 cm); 3399 of 3399 sightings matched to the wrong reflector
```

"Claimed sd" combines both directions: the square root of `P`'s trace, the sum of its diagonal.

## The drift stops

The first run is the point of the lesson. Dead reckoning, even with lesson 10.6's gyro, drifts as lesson 11.1 promised: 1 cm at 10 m, 18 cm at 30 m, 38 cm at 40 m. With the reflectors, the error is about half a centimetre all the way, and the claimed sd **does not grow**: 0.56 cm at 10 m, 0.56 at 30, 0.61 at 40. The filter is honest too: typically 0.62 cm out, claiming 0.58. Every sweep sees several reflectors, each fix pulls the estimate back, and an error can no longer build up. This is how laser-guided vehicles in real warehouses and factories find their place, to within millimetres.

## Locked on to the wrong reflectors

The second run starts 1.0 m from where the robot believes, and the filter, told it is unsure by about a metre along the aisle, recovers: the first sightings are matched to the right reflectors, and it is soon as good as the first run.

The third starts 1.4 m out, and fails completely. The robot believes it is 1.4 m further along than it is, so every reflector it sees appears 1.4 m further along too, which is nearer to the *next* reflector on the map (2.5 m on) than to the right one. Every one of the 3,399 sightings is matched wrongly, and they all agree with each other. The filter settles 2.5 m out, **claiming an sd of 0.6 cm**. Nothing in the filter can notice: the evidence is perfectly consistent, just shifted by one reflector.

The dividing line is half the spacing, 1.25 m (task 4). With identical landmarks, a filter that starts more than half a spacing wrong can lock on wrongly, and a Kalman filter cannot get out: it holds only one guess, and every update makes it surer. The fixes are to make landmarks different from each other (a code on each reflector, an AprilTag pattern, different shapes), to space them further apart than the robot's worst starting error (task 3), or to keep **several guesses at once** until the evidence decides between them. That is lesson 11.3's particle filter.

::: warn Common mistakes at this stage
- **Mixing the bearing and the beam's angle.** The bearing is measured from the robot's heading; add the heading to get the beam's direction on the map.
- **Leaving the heading's error out of `R`.** The heading's error moves every fix sideways by range × angle; leave it out and the filter is overconfident (task 2).
- **Matching by plain distance.** A seen point 30 cm away along a beam may be very unlikely, and 30 cm across it quite likely. Measure in standard deviations.
- **Trusting a match because it is the nearest.** With identical landmarks, the nearest can be wrong in a perfectly consistent way.
- **A filter that is sure of a wrong start.** If the start is unknown, say so with a large `P`, and make sure the landmarks can tell the possibilities apart.
:::

## Tasks

::: task 3 A fix by hand
A reflector is 5 m away, straight to the robot's left (the beam points along +y). What are the sds of the fix across the aisle (y) and along it (x)?

::: solution
Along the beam, which is across the aisle: the range's 2 cm. Across the beam, which is along the aisle: `5 × √(0.5² + 1²)` degrees, `5 × 0.0195 = 9.8 cm`. A reflector beside the robot says very precisely how far across the aisle it is, and only roughly how far along. One ahead would do the opposite.
:::
:::

::: task 4 Forget the heading's error
Set `heading_sd` to zero, so `R` only allows for the bearing's error. What happens to the typical error and the claimed sd?

::: solution
The typical error is 2.0 cm, more than three times as large, and the claimed sd is 0.54 cm: the filter is overconfident by a factor of four, and by 40 m it is 6.4 cm out while claiming 0.7. The heading's error shifts every fix sideways by the range times the error, and a filter that is not told about it believes the fixes too much.
:::
:::

::: task 4 Fewer reflectors
Put the reflectors every 10 m instead of every 2.5 m. How good is the position now? Does a start 1.4 m out still fail? And 4 m out?

::: solution
Fewer sightings make it a little worse: typically 0.9 cm. But a 1.4 m start now recovers perfectly, because the wrong reflector is 10 m away, far outside the gate. A 4 m start fails differently: the right reflector is more than 3 sd from where the filter expects it (an sd of 1 m), so every sighting is rejected, and the robot never corrects itself. Wide spacing prevents wrong matches; a gate that matches the real uncertainty is still needed.
:::
:::

::: task 3 Where is the line?
With the 2.5 m spacing, try starting 1.2 m and 1.3 m out. Why does the answer change between them?

::: solution
1.2 m recovers; 1.3 m locks on 2.5 m wrong. A sighting appears shifted by the starting error. Below half the spacing, 1.25 m, it is nearer the right reflector; above it, nearer the next one.
:::
:::

## Check yourself

::: check
Q: A reflector straight ahead gives a fix. In which direction is that fix most precise?
* Along the beam: how far along the aisle the robot is
- Across the beam
- Equally in all directions
Why: The range is measured well; errors in angle grow with distance across the beam.

Q: Why did the landmark filter's sd stop growing, when dead reckoning's never does?
* Each fix measures the position itself, so errors are pulled back before they build up
- Its wheels were better
- It drove more slowly
Why: An outside reference measures where the robot is, not how it moved.

Q: The filter started 1.4 m out and settled 2.5 m wrong, claiming 0.6 cm. What went wrong?
- The range was too noisy
* Every sighting was matched to the neighbouring reflector, and all the wrong matches agreed with each other
- The filter's gain was too small
Why: Identical landmarks, and a single guess, let a filter lock on wrongly.

Q: A fix's covariance is diagonal in the beam's own directions. How is it put on the map?
- Its diagonal entries are swapped
* It is turned by the beam's angle: `rot × D × rotᵀ`
- It is used unchanged
Why: An uncertainty turns with the beam, as a vector does.
:::

## Key terms

| Term | Meaning |
|---|---|
| Landmark | Something recognisable at a known position. |
| Range and bearing | How far away something is, and its angle from the robot's heading. |
| Fix | A position worked out from a measurement of landmarks. |
| Data association | Deciding which landmark on the map a sighting came from. |
| Mahalanobis distance | A distance measured in standard deviations, using a covariance: `√(vᵀ S⁻¹ v)`. |
| Lock on wrongly | A filter settling on a wrong answer that all the evidence agrees with. |
