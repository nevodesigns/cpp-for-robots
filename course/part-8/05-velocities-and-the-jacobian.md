title: Velocities and the Jacobian
minutes: 65
robot: The arm must slide a cup 20 cm to the left along the table, in a straight line, at a steady 10 cm a second. Inverse kinematics gives the joint angles at the start and at the end, but moving each joint smoothly from one to the other swings the gripper along a curve, not a line. To control how the gripper moves, not just where it ends up, the robot needs to know, at every moment, how joint speeds turn into gripper speed, and back. That relationship is a 2 by 2 matrix called the Jacobian, and it also warns when the arm is about to lose control of a direction.
can:
  - say what the Jacobian of an arm is, and what each of its entries means
  - work it out by differentiating forward kinematics, and check it numerically
  - turn joint speeds into the gripper's speed, and the gripper's wanted speed into joint speeds
  - move the gripper in a straight line by inverting the Jacobian every tick
  - find the arm's singularities from the Jacobian's determinant, and see what happens near them
---

## Before you start

::: check
Q: In lesson 8.4, where was the arm in trouble?
* At the edge of its workspace, fully stretched or fully folded
- In the middle of the workspace
- Only when a joint limit was reached
Why: There the arm cannot move its gripper in one direction. The Jacobian shows exactly where and why.
:::

## How a small turn moves the gripper

Turn the shoulder by a tiny amount, and the gripper moves a tiny amount in some direction. Turn the elbow instead, and it moves a different tiny amount in a different direction. For small turns, the gripper's movement is these two added up, in proportion to how far each joint turned. Written with speeds:

```text
| vx |   | J11  J12 |   | ω1 |
|    | = |          | * |    |
| vy |   | J21  J22 |   | ω2 |
```

`ω1` and `ω2` are the joints' speeds, in radians a second; `vx` and `vy` the gripper's speed in metres a second. The matrix in the middle is the **Jacobian**, `J`. Each column says how the gripper moves when one joint turns: column 1 for the shoulder, column 2 for the elbow. Unlike a rotation matrix it changes with the pose, so it must be worked out again whenever the arm moves.

## Working it out

Each entry is how fast one coordinate of the gripper changes as one joint turns: a **derivative** of lesson 8.3's forward kinematics. Differentiating `x = L1 cos θ1 + L2 cos(θ1 + θ2)` and its `y` partner gives, with `s1 = sin θ1`, `c1 = cos θ1`, `s12 = sin(θ1 + θ2)`, `c12 = cos(θ1 + θ2)`:

```text
J = | -L1 s1 - L2 s12    -L2 s12 |
    |  L1 c1 + L2 c12     L2 c12 |
```

The second column is simpler because turning the elbow only moves link 2; turning the shoulder swings both links.

You do not have to trust calculus. A derivative can be checked by trying it: turn one joint by a very small amount, see how far the gripper moves, and divide. This is called a **finite difference**, and it is the standard test for any Jacobian:

::: scene jacobian
shoulder: 30
elbow: 45
:::

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979, L1 = 0.30, L2 = 0.25;

struct Mat2 {
    double a, b, c, d;       // | a b ; c d |
};

void forward(double t1, double t2, double& x, double& y) {
    x = L1 * std::cos(t1) + L2 * std::cos(t1 + t2);
    y = L1 * std::sin(t1) + L2 * std::sin(t1 + t2);
}

Mat2 jacobian(double t1, double t2) {
    double s1 = std::sin(t1), c1 = std::cos(t1), s12 = std::sin(t1 + t2), c12 = std::cos(t1 + t2);
    return {-L1 * s1 - L2 * s12, -L2 * s12, L1 * c1 + L2 * c12, L2 * c12};
}

int main() {
    double t1 = 30.0 * pi / 180.0, t2 = 45.0 * pi / 180.0;
    Mat2 J = jacobian(t1, t2);
    std::cout << "J = | " << J.a << "  " << J.b << " ; " << J.c << "  " << J.d << " |\n";

    const double h = 1e-6;                       // a very small turn
    double x0, y0, x1, y1, x2, y2;
    forward(t1, t2, x0, y0);
    forward(t1 + h, t2, x1, y1);
    forward(t1, t2 + h, x2, y2);
    std::cout << "by trying: | " << (x1 - x0) / h << "  " << (x2 - x0) / h << " ; "
              << (y1 - y0) / h << "  " << (y2 - y0) / h << " |\n";

    double w1 = 0.5, w2 = 0.0;                   // the shoulder turning at 0.5 rad/s, the elbow still
    std::cout << "gripper speed: (" << J.a * w1 + J.b * w2 << ", " << J.c * w1 + J.d * w2 << ") m/s\n";
}
```

```output
J = | -0.391481  -0.241481 ; 0.324512  0.0647048 |
by trying: | -0.391482  -0.241481 ; 0.324512  0.0647046 |
gripper speed: (-0.195741, 0.162256) m/s
```

The formula and the trial agree to six figures. Turning only the shoulder at 0.5 radians a second moves the gripper at about 0.25 m/s, at right angles to the line from the shoulder: it swings round. The demo draws, at the gripper, every speed it can reach with joint speeds of one radian a second: an ellipse. Where it is round, the gripper moves equally easily in every direction; where it is flat, there is a direction it can hardly move in at all.

## Moving in a straight line

Now the other way round. The robot knows the speed it wants for the gripper, 0.1 m/s to the left, and needs the joint speeds. That means solving `v = J ω` for `ω`: multiply by the inverse of `J`. For a 2 by 2 matrix the inverse is easy to write out:

```text
J⁻¹ = (1 / det J) * |  J22  -J12 |
                    | -J21   J11 |
```

where `det J = J11 J22 - J12 J21` is its determinant (lesson 7.2). Every tick of the control loop: work out `J` at the current pose, solve for the joint speeds, turn the joints by them for one tick. The gripper follows a straight line, because at every moment it is moving exactly as asked.

```cpp
for (int tick = 0; tick < 200; ++tick) {                   // 2 s at 100 ticks a second
    Mat2 J = jacobian(t1, t2);
    double det = J.a * J.d - J.b * J.c;
    double vx = -0.1, vy = 0.0;                             // the wanted gripper speed
    double w1 = ( J.d * vx - J.b * vy) / det;
    double w2 = (-J.c * vx + J.a * vy) / det;
    t1 += w1 * 0.01;
    t2 += w2 * 0.01;
}
```

From (0.325, 0.391), this ends at (0.125, 0.391): 20 cm to the left, and off the straight line by less than half a millimetre, the small error of taking steps (lesson 8.6). Controlling an arm by working out joint speeds from the gripper's wanted speed is called **resolved-rate control**, and it is how a robot arm follows a line, wipes a table or traces a weld.

## Singularities

The inverse divides by `det J`. For this arm, multiplying out gives a tidy answer:

```text
det J = L1 L2 sin θ2
```

It is zero when `θ2` is 0 or 180 degrees: the arm fully stretched or fully folded, the edges of lesson 8.4's workspace. There the Jacobian cannot be inverted. Physically, both joints can only move the gripper along one line (at full stretch, both swing it sideways, and neither moves it straight outwards), so some speeds are impossible. Such a pose is a **singularity**.

Near one, it is worse than impossible: it is dangerous. `det J` is tiny, so dividing by it makes the joint speeds huge. Ask a nearly stretched arm to move its gripper outwards at a gentle 1 cm a second, and the formula demands joint speeds many times greater, swinging the arm violently. In the demo, straighten the elbow and watch the ellipse flatten into a line.

Robots handle singularities by keeping away from them (planning motions that avoid stretched poses), by limiting joint speeds so the arm slows down rather than whips round, and by using **damped least squares**, a version of the inverse that trades a little accuracy for staying calm near a singularity (lesson 14.2). Every arm has singularities; the tasks for this one are to know where they are and to never ask for speeds through them.

::: warn Common mistakes at this stage
- **Using an old Jacobian.** It depends on the pose; work it out again every tick.
- **Inverting near a singularity.** `det J` near zero means enormous joint speeds. Check it, and slow down or refuse.
- **Trusting a derivative you worked out by hand.** Check it with finite differences.
- **A finite-difference step that is too large or too small.** Too large and the curve is not straight over it; too small and rounding swamps the difference. Around 1e-6 works for most robot problems in metres and radians.
- **Mixing degrees in.** Joint speeds are in radians a second.
:::

## Tasks

::: task 5 The elbow alone
At shoulder 30 and elbow 45 degrees, the elbow turns at 1 rad/s and the shoulder is still. What is the gripper's speed? Why is it slower than when the shoulder turns?

::: solution
The second column: (-0.241, 0.065) m/s, a speed of 0.25 m/s, the length of link 2 times 1 rad/s. Turning the shoulder swings both links, with the gripper about 0.51 m away, so the same joint speed moves it about twice as fast. The joint nearest the base moves the gripper fastest.
:::
:::

::: task 5 Find the singularities by search
Sweep the elbow from -180 to 180 degrees and print where `det J` is closest to zero. Does the shoulder angle matter?

::: solution
`det J` is smallest, zero, at elbow 0 and plus or minus 180 degrees, for any shoulder angle: `L1 L2 sin θ2` has no `θ1` in it. Turning the whole arm round does not change whether it is stretched out. Searching numerically is how singularities are found for arms whose determinant is too long to simplify by hand.
:::
:::

::: task 4 Too close to straight
At elbow 2 degrees, nearly straight, ask the gripper to move outwards at 0.01 m/s along the arm. Work out the joint speeds with the inverse Jacobian. What happens?

::: solution
With the arm along x (shoulder 0, elbow 2°) and `v = (0.01, 0)`, `det J = 0.3 × 0.25 × sin 2° = 0.0026`, and the joint speeds come out at about 0.95 and -2.1 rad/s: the elbow whipping round at two radians a second to move the gripper a gentle centimetre a second, and it grows without limit as the elbow straightens. A safe controller caps joint speeds, or refuses to move outwards once `det J` falls below a threshold.
:::
:::

::: task 3 Which way is easy?
At full stretch along x, in which direction can the gripper move quickly, and in which can it not move at all? Use the columns of `J`.

::: solution
At shoulder 0, elbow 0, `J = | 0  0 ; 0.55  0.25 |`. Both columns point along y: turning either joint swings the gripper sideways. Neither has any x part, so the gripper cannot move along x, straight outwards or inwards, at all. That is the singularity, read straight off the Jacobian.
:::
:::

## Check yourself

::: check
Q: What does the Jacobian of an arm turn joint speeds into?
* The gripper's speed
- The gripper's position
- The joint angles
Why: `v = J ω`, for the pose the arm is in now.

Q: How can a Jacobian worked out by hand be checked?
- It cannot
* By turning each joint a tiny amount and measuring how far the gripper moves: finite differences
- By inverting it
Why: The trial and the formula must agree.

Q: What is `det J` for this two-link arm?
- `L1 + L2`
* `L1 L2 sin θ2`
- `cos θ1`
Why: It is zero when the elbow is straight or fully folded.

Q: Near a singularity, what happens to the joint speeds resolved-rate control asks for?
- They become zero
* They become very large
- Nothing changes
Why: The inverse divides by a determinant close to zero.
:::

## Key terms

| Term | Meaning |
|---|---|
| Jacobian | The matrix turning joint speeds into the gripper's speed, at the current pose. |
| Derivative | How fast one quantity changes as another does. |
| Finite difference | A derivative found by trying a very small change. |
| Determinant | `a d - b c`: zero when a 2 by 2 matrix cannot be inverted. |
| Resolved-rate control | Working out joint speeds from the gripper's wanted speed, every tick. |
| Singularity | A pose where the Jacobian cannot be inverted and the arm loses a direction. |
| Manipulability ellipse | Every gripper speed reachable with joint speeds of one: round is good, flat is near a singularity. |
| Damped least squares | A calmer inverse for use near singularities. |
