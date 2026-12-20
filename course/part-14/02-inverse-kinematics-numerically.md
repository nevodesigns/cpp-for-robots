title: Inverse kinematics, numerically
minutes: 80
robot: Lesson 14.1 worked out where the gripper is from the six joint angles. A robot needs the opposite almost every time it moves: here is a box, put the gripper on it, pointing down; what should the six joints be? For lesson 8.4's two-joint arm, trigonometry gave the answer in a formula. For six joints in 3D the formulas are long and belong to one arm only. This lesson solves the problem the way most robot software does, for any arm: start from a guess, see how far off the gripper is, use the Jacobian to work out a small correction, and repeat. It also finds where that goes wrong: at singularities, out of reach, and when there is more than one answer.
can:
  - write the difference between two poses as six numbers: a move and a turn
  - work out the arm's Jacobian from its frames, and check it by nudging each joint
  - solve inverse kinematics by Newton's method, and say why it converges so fast when it works
  - say what a singularity is, find one from the Jacobian's singular values, and see what it does to Newton's method
  - use damped least squares to stay well behaved near singularities and out of reach
  - find the several answers an arm can have for one pose, and choose between them
  - run the same problem through KDL, the library ROS 2's tools use
---

## Before you start

::: check
Q: In lesson 8.4, how many ways could the two-joint arm put its gripper on a point it could reach?
* Two: elbow one way, or the other
- One
- Infinitely many
Why: A six-joint arm has more, as this lesson finds.

Q: In lesson 8.5, what did the Jacobian turn the joints' speeds into?
* The gripper's speed
- The joints' torques
- The gripper's position
Why: And its inverse turned a wanted gripper speed into joint speeds. This lesson uses it to turn a wanted small move into small joint changes.
:::

## The problem

**Inverse kinematics** (IK) is forward kinematics backwards: given the pose the tool should have, find joint angles that give it. Lesson 8.4 solved it for two joints with the law of cosines. Arms built like this one, with a spherical wrist, can be solved by formula too (lesson 14.1 showed why: the first three joints place the wrist, the last three turn the hand), but the formulas are long, a different set for every arm design, and they break if the arm is not built exactly as assumed.

The other way is **numerical**: work it out by steps. Start from some angles, the arm's current ones usually. Work out where the tool is (forward kinematics, which is easy). See how far that is from where it should be. Change the angles a little in the direction that shrinks the difference. Repeat until the difference is too small to matter. It works for any arm described joint by joint, which is why KDL, the kinematics library many ROS 2 tools use, does it this way, and why MoveIt's default IK does.

## How far off: the pose error

The difference between the pose the tool has and the pose it should have is six numbers. Three are easy: the move, the wanted position minus the current one. The other three describe a turn. The turn that takes the current orientation `R` to the wanted one `W` is `W Rᵀ` (lesson 7.2: undo `R`, then do `W`). Any turn is an angle about an axis (lesson 7.5), and the axis times the angle, a vector three numbers long, is the turn's size and direction together:

```cpp
Vec6 pose_error(const Eigen::Isometry3d& want, const Eigen::Isometry3d& have) {
    Vec6 e;
    e.head<3>() = want.translation() - have.translation();
    Eigen::AngleAxisd turn(want.rotation() * have.rotation().transpose());
    e.tail<3>() = turn.angle() * turn.axis();
    return e;
}
```

`Vec6` is `Eigen::Matrix<double, 6, 1>`, six numbers in a column; `head<3>()` is its first three, `tail<3>()` its last three. The pose is reached when both parts are near zero.

## The Jacobian in 3D

Lesson 8.5's Jacobian came from differentiating the two-link arm's formula. For a chain of turning joints there is a shortcut, the **geometric Jacobian**, built from the frames forward kinematics has already found. Turning joint `i` turns everything after it about the joint's axis, a line through the joint's position `oᵢ` in direction `zᵢ` (both in the base frame). Turned at 1 rad/s about that line, the tool point, at `p`, moves at `zᵢ × (p − oᵢ)` (the cross product of lesson 7.4: at right angles to both the axis and the arm, and faster the further out), and the tool turns at `zᵢ`, one radian a second about the axis. Those six numbers are the Jacobian's column `i`.

`arm.hpp` is lesson 14.1's, with this added and `<Eigen/Dense>` in place of `<Eigen/Geometry>` (for the matrix solvers below):

```cpp file arm.hpp
// The six-joint arm of Part 14: its joints, and forward kinematics.
#pragma once
#include <Eigen/Dense>
#include <array>
#include <string>
#include <vector>

constexpr double pi = 3.141592653589793;
constexpr double deg = pi / 180.0;

struct Joint {
    std::string name;
    Eigen::Vector3d origin;   // where the joint is, in the frame of the joint before it
    Eigen::Vector3d axis;     // what it turns about, in its own frame
    double lowest, highest;   // its limits, in radians
};

using Angles = std::array<double, 6>;

class Arm {
public:
    Arm()
        : joints_{{{"base",     {0, 0, 0.10}, Eigen::Vector3d::UnitZ(), -170 * deg, 170 * deg},
                   {"shoulder", {0, 0, 0.20}, Eigen::Vector3d::UnitY(), -120 * deg, 120 * deg},
                   {"elbow",    {0, 0, 0.35}, Eigen::Vector3d::UnitY(), -150 * deg, 150 * deg},
                   {"forearm",  {0, 0, 0.15}, Eigen::Vector3d::UnitZ(), -170 * deg, 170 * deg},
                   {"wrist",    {0, 0, 0.15}, Eigen::Vector3d::UnitY(), -120 * deg, 120 * deg},
                   {"flange",   {0, 0, 0.08}, Eigen::Vector3d::UnitZ(), -180 * deg, 180 * deg}}},
          tool_(0, 0, 0.12) {}

    // Every joint's frame, turned by its angle, then the tool's frame: seven in all,
    // each one relative to the base.
    std::vector<Eigen::Isometry3d> frames(const Angles& q) const {
        std::vector<Eigen::Isometry3d> out;
        Eigen::Isometry3d T = Eigen::Isometry3d::Identity();
        for (int i = 0; i < 6; ++i) {
            T = T * Eigen::Translation3d(joints_[i].origin) * Eigen::AngleAxisd(q[i], joints_[i].axis);
            out.push_back(T);
        }
        out.push_back(T * Eigen::Translation3d(tool_));
        return out;
    }
    Eigen::Isometry3d tool(const Angles& q) const { return frames(q).back(); }

    // The geometric Jacobian: column i says how the tool moves (top three rows, m/rad) and turns
    // (bottom three, rad/rad) when joint i turns. Joint i turns everything after it about its
    // axis z_i, through its position o_i: the tool moves at z_i x (tool - o_i) and turns at z_i.
    Eigen::Matrix<double, 6, 6> jacobian(const Angles& q) const {
        auto F = frames(q);
        Eigen::Vector3d tip = F[6].translation();
        Eigen::Matrix<double, 6, 6> J;
        for (int i = 0; i < 6; ++i) {
            Eigen::Vector3d z = F[i].rotation() * joints_[i].axis, o = F[i].translation();
            J.block<3, 1>(0, i) = z.cross(tip - o);
            J.block<3, 1>(3, i) = z;
        }
        return J;
    }

    const Joint& joint(int i) const { return joints_[i]; }
    bool within_limits(const Angles& q) const {
        for (int i = 0; i < 6; ++i)
            if (q[i] < joints_[i].lowest || q[i] > joints_[i].highest) return false;
        return true;
    }

private:
    std::array<Joint, 6> joints_;
    Eigen::Vector3d tool_;
};
```

`F[i].rotation() * joints_[i].axis` turns the joint's axis, given in its own frame, into the base frame. `block<3, 1>(0, i)` is the three numbers of column `i` starting at row 0. A formula worked out by hand needs checking. Nudge each joint by a millionth of a radian, see how the pose changes, and divide by the nudge: that is the Jacobian worked out numerically, by **finite differences**, and the two must agree. The program below does that first.

## Newton's method

The Jacobian says how the pose changes for small joint changes: a change `dq` moves the tool by about `J dq`. To remove the error `e`, solve `J dq = e` for `dq`, add `dq` to the angles, and repeat. This is **Newton's method**. Each step is exact for the straight-line version of the arm that the Jacobian describes, and the arm is not straight, so each step leaves some error. But the closer it gets, the straighter the arm looks over the distance left, and near the answer each step roughly squares the error: 10⁻³ becomes 10⁻⁶, then 10⁻¹².

Two guards make it safe to use on a real arm. A step of more than 0.3 rad on any joint is shortened, keeping its direction, because the straight-line view is only good for small changes. And every angle is kept within its joint's limits.

```cpp file ik.hpp
// Inverse kinematics by small steps: Newton's method, or damped least squares.
#pragma once
#include <algorithm>
#include <cmath>
#include "arm.hpp"

using Vec6 = Eigen::Matrix<double, 6, 1>;
using Mat6 = Eigen::Matrix<double, 6, 6>;

// How far the tool must move (top three) and turn (bottom three, as an axis times an angle)
// to get from the pose it has to the pose wanted, both in the base frame.
Vec6 pose_error(const Eigen::Isometry3d& want, const Eigen::Isometry3d& have) {
    Vec6 e;
    e.head<3>() = want.translation() - have.translation();
    Eigen::AngleAxisd turn(want.rotation() * have.rotation().transpose());
    e.tail<3>() = turn.angle() * turn.axis();
    return e;
}

struct IkResult {
    Angles q;
    int steps;
    bool reached;
    double position_error, turn_error;   // what was left, in m and rad
};

// damping 0 is Newton's method; above 0, damped least squares.
IkResult solve_ik(const Arm& arm, const Eigen::Isometry3d& want, Angles q, double damping,
                  std::vector<Vec6>* errors = nullptr) {
    const int most_steps = 100;
    const double close_enough = 1e-6;   // a micrometre, and a microradian
    const double biggest_step = 0.3;    // radians, for any one joint
    for (int step = 0;; ++step) {
        Vec6 e = pose_error(want, arm.tool(q));
        if (errors) errors->push_back(e);
        double pe = e.head<3>().norm(), te = e.tail<3>().norm();
        if (pe < close_enough && te < close_enough) return {q, step, true, pe, te};
        if (step == most_steps) return {q, step, false, pe, te};

        Mat6 J = arm.jacobian(q);
        Vec6 dq;
        if (damping == 0)
            dq = J.completeOrthogonalDecomposition().solve(e);   // J dq = e, as nearly as it can
        else
            dq = J.transpose() * (J * J.transpose() + damping * damping * Mat6::Identity()).ldlt().solve(e);

        double biggest = dq.cwiseAbs().maxCoeff();
        if (biggest > biggest_step) dq *= biggest_step / biggest;   // same direction, shorter
        for (int i = 0; i < 6; ++i)
            q[i] = std::clamp(q[i] + dq[i], arm.joint(i).lowest, arm.joint(i).highest);
    }
}
```

`J.completeOrthogonalDecomposition().solve(e)` solves `J dq = e` (lesson 7.6 met Eigen's solvers). It also copes when `J` cannot be inverted: then it gives the smallest `dq` that comes as close as possible. That case matters below. The `damping` lines are the subject of a later section. The program asks for the pick pose of lesson 14.1, from three different starts:

```cpp file ik.cpp
// Asking the arm to reach a pose, from different starts, by two methods.
#include <cstdio>
#include <vector>
#include "ik.hpp"

// Prints an error, or "0" for what is only rounding.
void print_error(double v) { if (v < 1e-12) std::printf("        0"); else std::printf("  %.1e", v); }

void report(const char* method, const char* start, const IkResult& r) {
    std::printf("%-12s %-17s %3d  %-11s (", method, start, r.steps, r.reached ? "reached" : "NOT reached");
    for (int i = 0; i < 6; ++i) {
        double d = r.q[i] / deg;
        std::printf("%s%.1f", i ? ", " : "", std::abs(d) < 0.05 ? 0.0 : d);
    }
    std::printf(")\n");
}

int main() {
    Arm arm;
    const Angles pick{30 * deg, 40 * deg, 100 * deg, 0, 40 * deg, 0};
    const Angles ready{0, 30 * deg, 60 * deg, 0, 90 * deg, 0};
    const Angles zero{0, 0, 0, 0, 0, 0};
    const Angles round{-150 * deg, -30 * deg, -90 * deg, 0, -50 * deg, 170 * deg};

    // 1. The Jacobian, checked against nudging each joint by a millionth of a radian.
    Mat6 J = arm.jacobian(pick), nudged;
    for (int i = 0; i < 6; ++i) {
        Angles q = pick;
        q[i] += 1e-6;
        nudged.col(i) = pose_error(arm.tool(q), arm.tool(pick)) / 1e-6;
    }
    std::printf("Jacobian against nudging: largest difference %.0e\n", (J - nudged).cwiseAbs().maxCoeff());

    // How close each pose is to a singularity: the Jacobian's smallest singular value.
    for (auto [name, q] : {std::pair{"pick", pick}, {"ready", ready}, {"all zero", zero}}) {
        double s = Eigen::JacobiSVD<Mat6>(arm.jacobian(q)).singularValues()(5);
        std::printf("smallest singular value at %-8s %.3f\n", name, s < 1e-12 ? 0.0 : s);
    }
    std::printf("\n");

    // 2. Newton's method from the ready pose, step by step.
    Eigen::Isometry3d want = arm.tool(pick);
    std::vector<Vec6> errors;
    solve_ik(arm, want, ready, 0, &errors);
    std::printf("step  position (m)  turn (rad)\n");
    for (std::size_t s = 0; s < errors.size(); ++s) {
        std::printf("%4zu   ", s);
        print_error(errors[s].head<3>().norm());
        std::printf("   ");
        print_error(errors[s].tail<3>().norm());
        std::printf("\n");
    }

    // 3. Both methods, from three starts; then a pose out of reach.
    std::printf("\nmethod       start            steps result      joints (deg)\n");
    report("Newton", "ready", solve_ik(arm, want, ready, 0));
    report("damped 0.05", "ready", solve_ik(arm, want, ready, 0.05));
    report("Newton", "all zero", solve_ik(arm, want, zero, 0));
    report("damped 0.05", "all zero", solve_ik(arm, want, zero, 0.05));
    report("damped 0.05", "base turned round", solve_ik(arm, want, round, 0.05));

    Eigen::Isometry3d far = want;
    far.translation() = Eigen::Vector3d(0.80, 0.0, 0.10);
    IkResult r = solve_ik(arm, far, ready, 0.05);
    report("damped 0.05", "ready, too far", r);
    Eigen::Vector3d got = arm.tool(r.q).translation();
    std::printf("asked for (0.800, 0.000, 0.100), got to (%.3f, %.3f, %.3f): %.3f m short\n",
                got.x(), got.y(), got.z(), r.position_error);
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 ik.cpp -o ik
./ik
```

```output
Jacobian against nudging: largest difference 2e-07
smallest singular value at pick     0.190
smallest singular value at ready    0.128
smallest singular value at all zero 0.000

step  position (m)  turn (rad)
   0     3.6e-01     5.2e-01
   1     2.8e-01     4.2e-01
   2     1.8e-01     2.6e-01
   3     6.0e-02     7.4e-02
   4     5.2e-03           0
   5     4.3e-05           0
   6     2.8e-09           0

method       start            steps result      joints (deg)
Newton       ready               6  reached     (30.0, 40.0, 100.0, 0.0, 40.0, 0.0)
damped 0.05  ready               7  reached     (30.0, 40.0, 100.0, 0.0, 40.0, 0.0)
Newton       all zero          100  NOT reached (-149.7, -120.0, 105.4, 170.0, 120.0, -5.1)
damped 0.05  all zero           17  reached     (30.0, 40.0, 100.0, 0.0, 40.0, 0.0)
damped 0.05  base turned round   5  reached     (-150.0, -40.0, -100.0, 0.0, -40.0, 180.0)
damped 0.05  ready, too far    100  NOT reached (0.0, 94.3, -9.2, 0.0, 93.5, -30.0)
asked for (0.800, 0.000, 0.100), got to (0.653, 0.000, 0.100): 0.147 m short
```

## Reading the output

The Jacobian agrees with nudging to 2 × 10⁻⁷: the size of the error that nudging itself makes. The formula is right.

From the **ready** pose, Newton's method reaches the pick in 6 steps. Look at the position column: 5.2 × 10⁻³, then 4.3 × 10⁻⁵, then 2.8 × 10⁻⁹. Each step roughly squares the error, as promised. (The turn is exact from step 4: by then the remaining error is a pure move, which the steps remove without turning.) The answer is the pick pose's own angles, `(30, 40, 100, 0, 40, 0)`, because that is the answer nearest to where it started.

From **all zero**, Newton's method fails: after 100 steps it is nowhere near, with joints thrown to their limits. The reason is in the second block of the output: at all zero, the Jacobian's smallest singular value is 0.

## Singularities

A matrix's **singular values** (lesson 7.6 met Eigen's SVD) say how much it stretches vectors in its strongest and weakest directions. For the Jacobian: how fast the tool can move or turn in each direction for one unit of joint movement. The smallest one is 0.190 at the pick and 0.128 at the ready pose: some movement is harder than others, but every direction is possible. At all zero it is 0. There is a direction the tool **cannot** move or turn at all, however the joints move: a **singularity**.

Look at the arm at zero to see why. It points straight up. The shoulder, elbow and wrist axes are parallel and the arm is straight, so all three can only swing the tool forwards and back, and nothing can move it straight up or down. The forearm joint and the flange joint lie on the same line, so they do the same thing, and one of them adds nothing. Near a singularity, Newton's method asks for huge joint changes to make small tool movements (dividing by a nearly zero singular value). Exactly at one, the answer it gives ignores the impossible direction, and the step limit and the joint limits then send it wandering. On a real arm moving through a singularity, the same thing appears as joints suddenly spinning fast: lesson 8.5 saw it for two joints.

Arms meet singularities often: when stretched out straight (the edge of the workspace), when the wrist is straight (forearm and flange lined up), and when the wrist centre passes over the base's axis. Good software notices them, by watching the smallest singular value, and stays away from them.

## Damped least squares

Newton's method solves `J dq = e` exactly. **Damped least squares** asks for something gentler: the `dq` that makes `J dq` close to `e` **and** keeps `dq` small, with a number λ, the **damping**, saying how much smallness matters. The answer is

```text
dq = Jᵀ (J Jᵀ + λ² I)⁻¹ e
```

In a direction where the arm moves easily (a singular value much bigger than λ), this is almost exactly Newton's step. In a direction where it cannot move (a singular value much smaller than λ), the step shrinks to nearly nothing instead of growing without bound. The `λ²I` keeps the matrix invertible at a singularity, so `ldlt()`, Eigen's solver for matrices like this one, always works. This is also called the Levenberg-Marquardt method, and KDL's solver below is a version of it.

The output shows the price and the gain. From the ready pose, damping 0.05 takes 7 steps instead of 6: near the answer it steps slightly short. From all zero, where Newton's method failed, it reaches the pick in 17 steps.

And out of reach: (0.8, 0, 0.1) is further than the arm can stretch. No method can reach it. Damped least squares does the sensible thing: it stretches towards the target and stops 0.147 m short, at (0.653, 0.000, 0.100), the gripper still pointing almost straight down. Every step it is asked to go further, and the damping keeps the steps from growing as the arm straightens into the singularity at full stretch.

The damping is a trade. Too small, and it behaves like Newton's method near singularities; too large, and every step is short, and it takes many of them. Task 1 measures it.

::: scene ik3d
:::

## More than one answer

The fifth line of the table asked for the same pick, but started with the base turned round. It found a different answer: `(−150, −40, −100, 0, −40, 180)`. The base faces away from the box, the arm leans back over the top, and the gripper arrives at exactly the same pose, the flange turned half round so the fingers line up the same way. Both are right. Which one the solver finds depends on where it starts.

An arm like this one has up to **eight** answers for one pose: base facing the target or turned round, elbow up or down, wrist flipped or not (2 × 2 × 2). Task 4 finds all eight for one pose. Some may be outside the joint limits, and some poses have fewer: lesson 8.4's two-joint arm had two. At a singularity there can be infinitely many (task 2).

So the starting point is a choice. A robot almost always starts from **its current angles**: the answer nearest to where the arm already is needs the least movement, and keeps the arm from swinging over the top to reach something just in front of it. When that fails, the usual trick is to try again from random starts. TRAC-IK, a popular IK library for ROS, runs a Newton-style solver and an optimiser side by side, restarting each until one succeeds.

## The same in KDL

KDL, the Kinematics and Dynamics Library from the Orocos project, comes with ROS 2. It describes an arm as a chain of segments, each a joint and then a fixed offset to the next, and has solvers for forward kinematics, Jacobians and numerical IK. Here is the arm in KDL, and its Levenberg-Marquardt IK solver, `ChainIkSolverPos_LMA`, on the same problem:

```cpp file kdl_ik.cpp
// The same arm in KDL, the kinematics library ROS 2 and MoveIt use, and its own numerical IK.
#include <cstdio>
#include <kdl/chain.hpp>
#include <kdl/chainfksolverpos_recursive.hpp>
#include <kdl/chainiksolverpos_lma.hpp>

int main() {
    using namespace KDL;
    const double deg = 3.141592653589793 / 180.0;
    // Each segment: a joint, then the fixed offset to the next one.
    Chain arm;
    arm.addSegment(Segment(Joint(Joint::None), Frame(Vector(0, 0, 0.10))));
    arm.addSegment(Segment(Joint(Joint::RotZ), Frame(Vector(0, 0, 0.20))));   // base
    arm.addSegment(Segment(Joint(Joint::RotY), Frame(Vector(0, 0, 0.35))));   // shoulder
    arm.addSegment(Segment(Joint(Joint::RotY), Frame(Vector(0, 0, 0.15))));   // elbow
    arm.addSegment(Segment(Joint(Joint::RotZ), Frame(Vector(0, 0, 0.15))));   // forearm
    arm.addSegment(Segment(Joint(Joint::RotY), Frame(Vector(0, 0, 0.08))));   // wrist
    arm.addSegment(Segment(Joint(Joint::RotZ), Frame(Vector(0, 0, 0.12))));   // flange, then the tool point

    JntArray pick(6), ready(6), found(6);
    double p[6] = {30, 40, 100, 0, 40, 0}, r[6] = {0, 30, 60, 0, 90, 0};
    for (int i = 0; i < 6; ++i) { pick(i) = p[i] * deg; ready(i) = r[i] * deg; }

    ChainFkSolverPos_recursive fk(arm);
    Frame want;
    fk.JntToCart(pick, want);
    std::printf("KDL's forward kinematics: tool at (%.3f, %.3f, %.3f)\n", want.p.x(), want.p.y(), want.p.z());

    ChainIkSolverPos_LMA ik(arm);
    int status = ik.CartToJnt(ready, want, found);
    std::printf("KDL's IK from the ready pose: %s, (", status >= 0 ? "solved" : "failed");
    for (int i = 0; i < 6; ++i) std::printf("%s%.1f", i ? ", " : "", found(i) / deg);
    std::printf(")\n");
}
```

```bash run ros
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 kdl_ik.cpp -lorocos-kdl -o kdl_ik
./kdl_ik
```

```output
KDL's forward kinematics: tool at (0.362, 0.209, 0.138)
KDL's IK from the ready pose: solved, (30.0, 40.0, 100.0, 0.0, 40.0, -0.0)
```

The same pose, and from the same start the same answer (KDL prints a −0.0, a zero that arrived from below). In ROS 2 you rarely build the chain by hand: `kdl_parser` reads it from the URDF. MoveIt calls IK through **plugins**, and its default plugin wraps KDL; others plug in TRAC-IK, or pick_ik, which searches more widely for an answer.

::: warn Common mistakes at this stage
- **Starting from all zero**, or any singular pose. Start from the arm's current angles.
- **No step limit.** Near a singularity a Newton step can be several radians: far outside where the straight-line view of the arm is any good.
- **Ignoring joint limits** while solving, then finding the answer cannot be used.
- **Adding angles that are not both turns of the same kind.** The pose error's turn is an axis times an angle in the base frame; roll, pitch and yaw differences are not a vector, and stepping with them goes wrong away from small angles.
- **Trusting "solved".** Check the forward kinematics of the answer, and its distance from the current angles: a correct but distant answer can swing the arm through the room.
:::

## Tasks

::: task 2 How much damping
Change the damping and count the steps from the two starts. Try 0.001, 0.01, 0.05, 0.1, 0.2, 0.5 and 1.0. What range works from both? Why does a large damping fail even from the ready pose?

::: solution
| Damping | From all zero | From ready |
|---|---|---|
| 0.001 | not reached in 100 | 6 |
| 0.01 | not reached in 100 | 6 |
| 0.05 | 17 | 7 |
| 0.1 | 19 | 9 |
| 0.2 | 26 | 19 |
| 0.5 | 94 | 92 |
| 1.0 | not reached in 100 | not reached in 100 |

From 0.05 to 0.2 both work. Below that, the steps from the singular start are still too wild. Above it, every step is short: with λ = 1, as large as the arm's bigger singular values, the steps are cut down in every direction, the easy ones too, each covers only a fraction of the distance left, and 100 steps are not enough. A common choice is a damping a little below the singular values met in normal work, here about 0.05; some solvers change it as they go, larger when the error is growing.
:::
:::

::: task 3 The wrist held straight
Ask for the pose of `(0, 20, 70, 0, 0, 0)`° (the wrist straight) from the ready pose, and then from `(0, 30, 60, 50, 10, 0)`°. Compare the answers. What is special about them?

::: solution
From the ready pose it finds `(0, 20, 70, 0, 0, 0)`; from the other start, after 5 steps, `(0, 20, 70, 22, 0, −22)`. With the wrist straight, the forearm joint and the flange joint turn about the same line, so only their sum matters: 22 + (−22) = 0. Any pair adding up to 0 is an answer, infinitely many. That is the wrist singularity, met from the other side: two joints doing one job. A solver given a choice like this should keep the joints near where they are, and it did.
:::
:::

::: task 3 The elbow that could not
Start from `(30, −20, −90, 0, −60, 0)`°, leaning back with the elbow bent the other way, and ask for the pick with damping 0.05. What happens, and why?

::: solution
It does not get there: after 100 steps it is 0.309 m and 2.684 rad away, at `(30, 97.5, −3.8, 0, −120, 0)`, with the wrist at its −120° limit. Leaning back, the gripper can only point down if shoulder + elbow + wrist = 180° the other way round, and with the shoulder and elbow back the wrist would have to bend past its limit. The solver walks into the limit and stays there. That answer does not exist for this arm, and a start in its direction leads nowhere: the limits cut the eight answers down. A solver used on a robot should report the failure plainly and let the caller try another start.
:::
:::

::: task 4 Find all the answers
Ask for the pose of `(−20, 60, 60, −40, −50, 20)`° from 300 random starts, damping 0.05, and collect the different answers. Use `std::mt19937` seeded with 7, and turn each number it gives into a fraction from 0 to 1 by dividing by 2³², so that every computer makes the same starts (`std::uniform_real_distribution` is allowed to differ between libraries).

::: solution
```cpp file all.cpp
// Every answer: solve from 300 random starts and keep the different poses that were reached.
#include <cstdio>
#include <random>
#include <set>
#include <string>
#include "ik.hpp"

int main() {
    Arm arm;
    Eigen::Isometry3d want = arm.tool({-20 * deg, 60 * deg, 60 * deg, -40 * deg, -50 * deg, 20 * deg});
    std::mt19937 random(7);
    std::set<std::string> found;
    int failed = 0;
    for (int k = 0; k < 300; ++k) {
        Angles start;
        for (int i = 0; i < 6; ++i) {
            double u = random() / 4294967296.0;   // 0 to 1, the same on every computer
            start[i] = arm.joint(i).lowest + u * (arm.joint(i).highest - arm.joint(i).lowest);
        }
        IkResult r = solve_ik(arm, want, start, 0.05);
        if (!r.reached) { ++failed; continue; }
        char text[100];
        std::snprintf(text, sizeof text, "(%4.0f, %4.0f, %4.0f, %4.0f, %4.0f, %4.0f)", r.q[0] / deg + 0.0,
                      r.q[1] / deg + 0.0, r.q[2] / deg + 0.0, r.q[3] / deg + 0.0, r.q[4] / deg + 0.0, r.q[5] / deg + 0.0);
        found.insert(text);
    }
    for (const auto& f : found) std::printf("%s\n", f.c_str());
    std::printf("%zu different answers; %d of 300 starts reached none\n", found.size(), failed);
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 all.cpp -o all
./all
```

```output
( -20,   60,   60,  -40,  -50,   20)
( -20,   60,   60,  140,   50, -160)
( -20,  115,  -60,   56,   37,  -58)
( -20,  115,  -60, -124,  -37,  122)
( 160,  -60,  -60,  -40,   50, -160)
( 160,  -60,  -60,  140,  -50,   20)
( 160, -115,   60,   56,  -37,  122)
( 160, -115,   60, -124,   37,  -58)
8 different answers; 150 of 300 starts reached none
```

All eight, in the four pairs the theory predicts. A base angle of −20° or 160° (turned round), the shoulder and elbow two ways for each (with the base at −20°: `60, 60` or `115, −60`), and for each of those the wrist two ways: forearm and flange each turned 180° and the wrist bent the other way (−40 becomes 140, −50 becomes 50). Half the starts reached none of them: they walked into a joint limit, as in task 3. Random restarts are wasteful, but they find answers that one start cannot.
:::
:::

## Check yourself

::: check
Q: What are the six numbers of the pose error?
* The move from the tool's position to the wanted one, and the turn between the two orientations as an axis times an angle
- The six joint angles' differences
- The differences in x, y, z, roll, pitch and yaw
Why: The turn has to be a vector in the base frame for the Jacobian step to work.

Q: Column `i` of the geometric Jacobian is `zᵢ × (p − oᵢ)` above `zᵢ`. What does it mean?
* How fast the tool moves and turns when joint `i` turns at 1 rad/s
- Where joint `i` is
- The force on joint `i`
Why: The joint turns everything beyond it about its axis.

Q: Newton's method reached the pick in 6 steps, with errors 5e-3, 4e-5, 3e-9 at the end. What is that pattern?
* Quadratic convergence: each step roughly squares the error
- Linear convergence
- Luck
Why: Near the answer, the straight-line view of the arm is almost exact.

Q: At all zero, the Jacobian's smallest singular value is 0. What does that mean for the arm?
* There is a direction the tool cannot move or turn, however the joints move: a singularity
- The arm cannot move at all
- The arm is out of reach
Why: Straight up, the parallel joints can only swing the tool, not lift it.

Q: What does damping do in damped least squares?
* Keeps steps small in directions the arm can hardly move, so they do not explode near singularities
- Slows the real arm down
- Makes the answer exact
Why: The price: each step falls a little short, so it takes more of them.
:::

## Key terms

| Term | Meaning |
|---|---|
| Inverse kinematics | Finding joint angles that give the tool a wanted pose. |
| Pose error | The move and the turn from the current pose to the wanted one: six numbers. |
| Geometric Jacobian | The Jacobian built from the frames: each column `zᵢ × (p − oᵢ)` and `zᵢ`. |
| Finite differences | Working out a derivative numerically, by nudging and dividing. |
| Newton's method | Repeatedly solving the straight-line version of the problem; fast near the answer. |
| Quadratic convergence | Each step roughly squares the error. |
| Singular values | How much a matrix stretches its strongest and weakest directions. |
| Singularity | A pose where the tool cannot move in some direction, whatever the joints do. |
| Damped least squares | Newton's step with small steps preferred; also called Levenberg-Marquardt. |
| Damping | How much damped least squares prefers small steps. |
| KDL | The Orocos Kinematics and Dynamics Library, used by ROS 2's kinematics tools. |
| IK plugin | How MoveIt lets different IK solvers be used, KDL's by default. |
