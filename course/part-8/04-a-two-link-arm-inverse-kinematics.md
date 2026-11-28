title: A two-link arm: inverse kinematics
minutes: 65
robot: A camera above the table sees a cup at (0.35, 0.25). The arm must put its gripper there. Forward kinematics answered "given the joint angles, where is the gripper?"; the job now is the reverse: given where the gripper should be, what should the joint angles be? This is inverse kinematics. For this arm it has an exact answer, usually two of them, and sometimes none. This lesson finds them all.
can:
  - find the joint angles that put a two-link arm's gripper at a point
  - find both solutions, elbow one way and the other
  - tell when a point is out of reach, and say so with `std::optional`
  - choose between solutions using joint limits or the arm's current pose
  - check any inverse kinematics against forward kinematics
---

## Before you start

::: check
Q: In lesson 8.3, at which angle does link 2 point?
* `θ1 + θ2`
- `θ2` alone
- `θ1 - θ2`
Why: Inverse kinematics undoes that formula: from where the gripper is, back to the angles.
:::

## The elbow first

Draw the triangle made by the shoulder, the elbow and the gripper. Two of its sides are the links, `L1` and `L2`. The third, from the shoulder to the gripper, has length `r = sqrt(x² + y²)`: the distance to the target. Three known sides fix the triangle's angles, by the **law of cosines**, which for this triangle gives the elbow angle directly:

```text
cos θ2 = (x² + y² - L1² - L2²) / (2 L1 L2)
```

If the right-hand side is outside -1 to 1, there is no angle with that cosine: the target is out of reach, too far (more than `L1 + L2`) or too close (less than `|L1 - L2|`). Otherwise there are two angles with that cosine, `+acos` and `-acos`: the elbow bent one way or the other. Both put the gripper on the target.

## Then the shoulder

The shoulder must point the whole arm at the target, `atan2(y, x)`, then turn back by the angle the bent elbow throws link 2 off that line:

```text
θ1 = atan2(y, x) - atan2(L2 sin θ2, L1 + L2 cos θ2)
```

The second `atan2` is the angle, at the shoulder, between link 1 and the line to the gripper, worked out from lesson 8.3's forward kinematics with `θ1` set to 0.

::: scene ik
tx: 0.35
ty: 0.25
which: 0
:::

```cpp run
#include <algorithm>
#include <array>
#include <cmath>
#include <iostream>
#include <optional>

const double pi = 3.14159265358979;

struct Angles {
    double shoulder = 0.0, elbow = 0.0;      // radians
};

const double L1 = 0.30, L2 = 0.25;

// both solutions, or nothing if the point is out of reach
std::optional<std::array<Angles, 2>> inverse_kinematics(double x, double y) {
    double c2 = (x * x + y * y - L1 * L1 - L2 * L2) / (2 * L1 * L2);
    if (c2 < -1.0 - 1e-9 || c2 > 1.0 + 1e-9) {
        return std::nullopt;                 // really out of reach
    }
    c2 = std::clamp(c2, -1.0, 1.0);          // rounding can push an edge point a hair past 1
    std::array<Angles, 2> out;
    for (int i = 0; i < 2; ++i) {
        double t2 = (i == 0 ? 1 : -1) * std::acos(c2);
        double t1 = std::atan2(y, x) - std::atan2(L2 * std::sin(t2), L1 + L2 * std::cos(t2));
        out[i] = {t1, t2};
    }
    return out;
}

void forward(const Angles& a, double& x, double& y) {
    x = L1 * std::cos(a.shoulder) + L2 * std::cos(a.shoulder + a.elbow);
    y = L1 * std::sin(a.shoulder) + L2 * std::sin(a.shoulder + a.elbow);
}

void reach(double x, double y) {
    std::cout << "target (" << x << ", " << y << "): ";
    auto sol = inverse_kinematics(x, y);
    if (!sol) {
        std::cout << "out of reach\n";
        return;
    }
    for (const Angles& a : *sol) {
        double fx, fy;
        forward(a, fx, fy);
        std::cout << "[shoulder " << std::round(a.shoulder * 180 / pi * 10) / 10 << ", elbow "
                  << std::round(a.elbow * 180 / pi * 10) / 10 << " -> (" << std::round(fx * 1000) / 1000 << ", "
                  << std::round(fy * 1000) / 1000 << ")] ";
    }
    std::cout << "\n";
}

int main() {
    reach(0.35, 0.25);       // the cup
    reach(0.55, 0.0);        // fully stretched
    reach(0.6, 0.2);         // too far
    reach(0.02, 0.01);       // too close
}
```

```output
target (0.35, 0.25): [shoulder 1, elbow 77.5 -> (0.35, 0.25)] [shoulder 70.1, elbow -77.5 -> (0.35, 0.25)] 
target (0.55, 0): [shoulder 0, elbow 0 -> (0.55, 0)] [shoulder 0, elbow -0 -> (0.55, 0)] 
target (0.6, 0.2): out of reach
target (0.02, 0.01): out of reach
```

The cup can be reached two ways: shoulder at 1 degree with the elbow bent 77.5 degrees left, or shoulder at 70.1 degrees with the elbow bent 77.5 degrees right. Each solution is checked by running it back through forward kinematics: both land exactly on the cup. That round trip, inverse then forward, is the test every inverse kinematics routine should pass (lesson 6.2), at many points.

At full stretch the two solutions are the same (elbow 0, and the `-0` of a negative zero, lesson 7.2): the two elbow choices merge into one.

That line needed care. For the target (0.55, 0), exactly at full stretch, the cosine comes out not as 1 but as 1.0000000000000004, because 0.55, 0.3 and 0.25 cannot be stored exactly (lesson 1.4). The first version of this code checked `c2 > 1.0`, and refused the arm's own fully stretched pose as "out of reach". So the check now allows a tiny tolerance, and `std::clamp` (lesson 5.2) brings a value a hair over 1 back to exactly 1 before `acos`. Any formula that feeds a computed value into `acos` or `asin` needs the same guard at the edges. Points beyond `L1 + L2` or inside `|L1 - L2|` give `std::nullopt` (lesson 5.4), and the caller must decide what to do, typically to tell the operator rather than move at all.

The demo puts a cup on the table where you choose. The arm reaches for it with the elbow bent the way you pick; move the cup out of reach, and the arm stops and points at it, with the cup shown in red.

## Choosing a solution

Two answers means a decision. Robots choose by:

- **Joint limits.** If one solution needs the elbow at 160 degrees and the elbow stops at 150, only the other is allowed (lesson 8.3's limits).
- **Obstacles.** One elbow might hit the camera mast; lesson 14.5 checks motions for collisions.
- **Staying close.** Usually the best choice is the solution nearest the arm's current angles, so it does not swing its elbow all the way across to the other side, sweeping the table on the way. Comparing the sum of how far each joint must turn picks it.

## When it gets difficult

Near the edge of the workspace, at full stretch, the arm loses the ability to move its gripper in one direction: straight outwards. A small movement of the target there needs a large movement of the joints. Such poses are called **singularities**, and lesson 8.5 sees them in the Jacobian. Arms are usually kept away from them in normal work.

This arm has an exact answer because it is simple. An arm with six joints in 3D usually has an exact answer too, but a long one, and an arm with seven or more has infinitely many solutions. Those are solved by searching numerically, a little at a time, which is lesson 14.2's subject and uses lesson 7.6's least squares.

::: warn Common mistakes at this stage
- **Calling `acos` without checking the range.** Outside -1 to 1 it returns `NaN` (lesson 1.10), and the arm would be sent nonsense. Check first, with a tiny tolerance, and clamp: a point exactly at the edge can compute as a hair past it.
- **Forgetting the second solution.** Two answers is normal; picking one without thinking can send the elbow through something.
- **Using `atan` instead of `atan2`.** `atan(y / x)` loses the quadrant and breaks for targets behind the shoulder.
- **Never checking with forward kinematics.** The round trip catches sign mistakes at once.
- **Ignoring joint limits.** A solution the joint cannot reach is not a solution.
:::

## Tasks

::: task 5 Behind the shoulder
Find both solutions for the target (-0.3, 0.2). Do any of them work with lesson 8.3's shoulder limits of -90 to +90 degrees?

::: solution
The two solutions are about (shoulder 103.0, elbow 98.6) and (shoulder 189.6, elbow -98.6) in degrees; 189.6 degrees is the same direction as -170.4. One has the elbow bent left, the other right, and both check out by forward kinematics. Neither has its shoulder inside -90 to +90, so with those limits the point is unreachable, even though it is well inside the arm's lengths. Inverse kinematics must report "out of reach" for limits too, not only for distance.
:::
:::

::: task 5 The nearest solution
Write `Angles nearest(const std::array<Angles, 2>& sol, const Angles& now)` that returns the solution whose joints need the least total turning from `now`. Which solution does it pick for the cup if the arm is at shoulder 50, elbow -60?

::: solution
```cpp
Angles nearest(const std::array<Angles, 2>& sol, const Angles& now) {
    auto cost = [&](const Angles& a) { return std::abs(a.shoulder - now.shoulder) + std::abs(a.elbow - now.elbow); };
    return cost(sol[0]) <= cost(sol[1]) ? sol[0] : sol[1];
}
```

From (50, -60), the second solution (70.1, -77.5) needs about 20 + 17.5 = 37.5 degrees of turning; the first (1.0, 77.5) needs 49 + 137.5 = 186.5. It picks the second, so the elbow stays on the side it was already on.
:::
:::

::: task 4 Test it everywhere
Write a test that tries every target on a 2 cm grid from -0.6 to 0.6 in x and y, and for every one that `inverse_kinematics` says is reachable, checks that both solutions land within 1e-9 m of it through forward kinematics. Also check that every target `inverse_kinematics` refuses is really outside the ring.

::: solution
Loop x and y over the grid; call `inverse_kinematics`. If it returns solutions, run each through `forward` and `check(std::hypot(fx - x, fy - y) < 1e-9, ...)`. If it returns nothing, `check(r > L1 + L2 || r < std::abs(L1 - L2), ...)` with `r = std::hypot(x, y)`. About 3600 targets, each checked both ways, in a fraction of a second: far more thorough than trying a few points by hand.
:::
:::

::: task 3 How many solutions?
How many solutions are there when the target is exactly at distance `L1 + L2`? At distance `|L1 - L2|`? Anywhere strictly between?

::: solution
One at each edge (the two elbow choices coincide: fully stretched, or fully folded), and two anywhere between. Outside the ring, none. The number of solutions changes at the edges of the workspace, which is part of why those poses are troublesome.
:::
:::

## Check yourself

::: check
Q: What is inverse kinematics?
- Working out where the gripper is from the angles
* Working out the joint angles that put the gripper at a point
- Running forward kinematics backwards in time
Why: Forward goes from angles to position; inverse from position to angles.

Q: `(x² + y² - L1² - L2²) / (2 L1 L2)` comes out as 1.3. What does that mean?
* The target is out of reach
- The elbow is at 1.3 radians
- There are three solutions
Why: No angle has a cosine above 1.

Q: Why are there usually two solutions?
- Because there are two links
* The elbow can be bent either way and still put the gripper on the target
- Because `atan2` returns two values
Why: Like reaching for a cup with your elbow up or down.

Q: How should any inverse kinematics be checked?
- By looking at it
* By running each solution through forward kinematics and checking it lands on the target
- It does not need checking
Why: The round trip catches sign and formula mistakes at once.
:::

## Key terms

| Term | Meaning |
|---|---|
| Inverse kinematics | Finding the joint variables that put the gripper at a given place. |
| Law of cosines | Relates a triangle's three sides to one of its angles. |
| Elbow up, elbow down | The two solutions of a two-link arm, with the elbow bent either way. |
| Reachable | A target inside the workspace and within the joint limits. |
| Round trip | Checking inverse kinematics by running its answer through forward kinematics. |
| Singularity | A pose where the arm loses a direction of movement, such as full stretch. |
