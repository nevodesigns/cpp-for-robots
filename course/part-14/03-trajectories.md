title: Trajectories
minutes: 80
robot: Lesson 14.2 found the joint angles for a pose. A robot cannot jump to them: its motors have top speeds, and accelerating a heavy arm hard shakes it, the thing it carries, and the table it stands on. Between where the arm is and where it should be, it needs a trajectory: a smooth plan of every joint's angle at every moment, from rest to rest, within the limits. This lesson builds the common ones, carries the gripper from above one box to above another with each, compares them, and then hands the plan to ROS 2's trajectory controller, which runs it.
can:
  - say what a trajectory is: a path, and the timing along it
  - plan a move with a cubic, a quintic and a trapezoidal velocity profile, and work out the shortest time each needs within speed and acceleration limits
  - make all the joints start and finish together
  - choose between moving in joint space and moving the tool in a straight line, knowing what each costs
  - move the tool in a straight line with IK every tick, and slow it down until the joints keep within their limits
  - send a trajectory to ROS 2's joint_trajectory_controller and see it run on simulated hardware
---

## Before you start

::: check
Q: In lesson 9.4, why did the robot limit how fast its command could change?
* So the motors were never asked for more than they could give, and the robot did not lurch
- To save power
- To make the controller simpler
Why: A trajectory does the same for an arm, planned in advance for the whole move.

Q: In lesson 7.5, what did slerp do?
* Blended two orientations, turning steadily from one to the other
- Added two quaternions
- Turned a quaternion into a yaw
Why: It turns the gripper during a straight-line move.
:::

## Paths and trajectories

A **path** is the route: the joint angles, or the tool's poses, that the arm goes through, in order. A **trajectory** is a path with times: where the arm is at every moment, and so how fast each joint turns and how hard it accelerates. For each joint there are three curves against time: its angle `q(t)`, its speed `q̇(t)` and its acceleration `q̈(t)`. (A dot over a letter is a derivative with respect to time.) A good trajectory:

- **starts and ends at rest**, speed zero, so the arm does not jerk as it starts or crash into its stop;
- keeps every joint's **speed** and **acceleration** within limits: the motors' top speed, and the torque they can give (by lesson 8.6, torque goes with acceleration);
- is **smooth**: an acceleration that jumps makes the arm and its load ring and shake;
- is **as short** as the limits allow.

There are two places to plan. In **joint space**, each joint goes from its start angle to its end angle along a curve. That is simple and always possible, but nobody says where the tool goes in between. In **Cartesian space**, the tool follows a chosen path, usually a straight line, and IK finds the joints at every moment. The tool goes exactly where you want, at a cost this lesson measures.

## The move

The arm is above a box, 15 cm above lesson 14.1's pick pose, gripper down. It must carry the gripper to above a place 0.56 m away on its right, turning it a quarter turn clockwise on the way (so a box would be put down turned). IK (lesson 14.2) gives both ends, the second starting from the first:

```text
joint     at A     at B    change (deg)
base        30.0    -49.4    -79.4
shoulder    24.9     31.4      6.5
elbow       90.7     80.3    -10.4
forearm      0.0      0.0      0.0
wrist       64.5     68.4      3.9
flange       0.0     10.6     10.6
```

(These are the first lines of the program below.) The base does most of the work: it turns 79.4°, 1.386 rad. The flange turns only 10.6° for a quarter turn of the gripper, because the base turning right has done most of that already.

## Three curves from rest to rest

Every joint will follow the same curve `s(t)`, going from 0 to 1 in the move's time `T`: joint `i` is at `qᵢ(t) = Aᵢ + (Bᵢ − Aᵢ) s(t)`. So they all start together and finish together, and the tool's path does not depend on which curve is used: only the timing does. Three curves are common.

**Cubic.** With `u = t/T`, `s = 3u² − 2u³`. It is the simplest polynomial with `s = 0` and speed zero at the start, and `s = 1` and speed zero at the end: four conditions, four coefficients. Its speed peaks at the middle, at 1.5 times the average, and its acceleration is largest at the ends, `6Δ/T²` for a change `Δ`. But the acceleration jumps there from zero to that value at once: the motors are asked for full torque instantly.

**Quintic.** `s = 10u³ − 15u⁴ + 6u⁵`. Six coefficients meet six conditions: position, speed **and acceleration** zero at the start, and the same at the end. Its acceleration rises smoothly from zero, which is gentler on the arm. The price: its peak speed is 1.875 times the average and its peak acceleration `5.77Δ/T²`, so for the same limits it takes longer.

**Trapezoid.** Accelerate at the limit `a` until the speed reaches the limit `v`, cruise at `v`, then slow down at `a`: the speed plotted against time is a trapezoid. It uses the limits fully all the way, so it is the fastest of the three. Its acceleration jumps at four moments. If the distance is too short to reach `v` (shorter than `v²/a`), the speed is a triangle instead. Industrial controllers usually round off the trapezoid's corners (an **S-curve**, with a limit on the jerk, how fast the acceleration changes), and libraries such as Ruckig work these out.

`profiles.hpp` has all three. Each returns `s` and its first two derivatives:

```cpp file profiles.hpp
// Ways to go from 0 to 1 in time T, starting and ending at rest.
#pragma once
#include <algorithm>
#include <cmath>

// Where (0 to 1), how fast and how hard, at time t of a move taking T.
struct Sample { double s, ds, dds; };

// Cubic: s = 3u² − 2u³, with u = t/T. Speed 0 at both ends; acceleration jumps at the ends.
Sample cubic(double t, double T) {
    double u = std::clamp(t / T, 0.0, 1.0);
    return {3 * u * u - 2 * u * u * u, (6 * u - 6 * u * u) / T, (6 - 12 * u) / (T * T)};
}

// Quintic: s = 10u³ − 15u⁴ + 6u⁵. Speed and acceleration 0 at both ends.
Sample quintic(double t, double T) {
    double u = std::clamp(t / T, 0.0, 1.0), u2 = u * u, u3 = u2 * u;
    return {10 * u3 - 15 * u3 * u + 6 * u3 * u2, (30 * u2 - 60 * u3 + 30 * u3 * u) / T,
            (60 * u - 180 * u2 + 120 * u3) / (T * T)};
}

// Trapezoid: speed up at a constant acceleration, cruise, slow down at the same rate.
// Built for a distance D with a top speed v and acceleration a; then s = distance / D.
struct Trapezoid {
    double D, v, a, ramp, T;   // ramp: time spent speeding up (and again slowing down)
    Trapezoid(double D_, double v_, double a_) : D(D_), v(v_), a(a_) {
        if (D > v * v / a) { ramp = v / a; T = D / v + v / a; }      // reaches top speed
        else { ramp = std::sqrt(D / a); T = 2 * ramp; v = a * ramp; }   // a triangle: never does
    }
    Sample at(double t) const {
        t = std::clamp(t, 0.0, T);
        double d, sp, ac;
        if (t < ramp) { d = a * t * t / 2; sp = a * t; ac = a; }
        else if (t < T - ramp) { d = a * ramp * ramp / 2 + v * (t - ramp); sp = v; ac = 0; }
        else { double r = T - t; d = D - a * r * r / 2; sp = a * r; ac = -a; }
        return {d / D, sp / D, ac / D};
    }
};
```

## The shortest time within the limits

For a joint-space move, the joint with the biggest change has the highest speed and acceleration, so it sets the time. For a cubic, its peak speed `1.5Δ/T` must not pass the speed limit and its peak acceleration `6Δ/T²` must not pass the acceleration limit, so `T` is the larger of `1.5Δ/v` and `√(6Δ/a)`. The quintic is the same with its own numbers. The trapezoid's time is `Δ/v + v/a`. This lesson's arm keeps to 1.0 rad/s and 2.0 rad/s², half what its URDF allows: a gentle setting.

```cpp file arm.hpp folded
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

```cpp file ik.hpp folded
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

```cpp file traj.cpp
// Carrying the gripper from above one box to above another: four ways, within the same limits.
#include <cstdio>
#include <vector>
#include "ik.hpp"
#include "profiles.hpp"

const double speed_limit = 1.0;   // rad/s, for every joint
const double accel_limit = 2.0;   // rad/s²

double shown(double radians) { double d = radians / deg; return std::abs(d) < 0.05 ? 0.0 : d; }   // no "-0.0"

int main() {
    Arm arm;
    const Angles pick{30 * deg, 40 * deg, 100 * deg, 0, 40 * deg, 0};

    // A: 15 cm above the pick. B: above the place, 0.56 m away, the gripper turned a quarter turn
    // clockwise, seen from above.
    Eigen::Isometry3d A = arm.tool(pick);
    A.translation().z() += 0.15;
    Eigen::Isometry3d B = Eigen::Isometry3d::Identity();
    B.translation() = Eigen::Vector3d(0.30, -0.35, A.translation().z());
    B.linear() = Eigen::AngleAxisd(-90 * deg, Eigen::Vector3d::UnitZ()) * A.rotation();
    Angles qa = solve_ik(arm, A, pick, 0.05).q, qb = solve_ik(arm, B, qa, 0.05).q;

    std::printf("joint     at A     at B    change (deg)\n");
    double biggest = 0;
    for (int i = 0; i < 6; ++i) {
        std::printf("%-8s %7.1f  %7.1f  %7.1f\n", arm.joint(i).name.c_str(), shown(qa[i]), shown(qb[i]), shown(qb[i] - qa[i]));
        biggest = std::max(biggest, std::abs(qb[i] - qa[i]));
    }

    // 1. In joint space: every joint moves from its A angle to its B angle along the same curve
    //    s(t), so they start and stop together. The joint with the biggest change sets the time.
    double T_cubic = std::max(1.5 * biggest / speed_limit, std::sqrt(6 * biggest / accel_limit));
    double T_quintic = std::max(1.875 * biggest / speed_limit, std::sqrt(5.7735 * biggest / accel_limit));
    Trapezoid trap(biggest, speed_limit, accel_limit);
    std::printf("\nshortest time within the limits: cubic %.2f s, quintic %.2f s, trapezoid %.2f s\n", T_cubic, T_quintic, trap.T);

    // Where does the tool go? The same path for all three: only the timing differs.
    Eigen::Vector3d pa = A.translation(), pb = B.translation(), line = pb - pa;
    double off = 0;
    for (int k = 0; k <= 100; ++k) {
        Angles q;
        for (int i = 0; i < 6; ++i) q[i] = qa[i] + (qb[i] - qa[i]) * k / 100.0;
        Eigen::Vector3d p = arm.tool(q).translation();
        double along = (p - pa).dot(line) / line.squaredNorm();
        off = std::max(off, (p - (pa + along * line)).norm());
    }
    std::printf("in joint space the tool swings up to %.3f m off the straight line\n", off);

    // 2. A straight line: the tool's position along the line and its turn (slerp, lesson 7.5)
    //    follow a trapezoid in distance; IK every 10 ms, starting from the angles before.
    //    Tried at several tool speeds (the acceleration twice the speed, per second).
    Eigen::Quaterniond ra(A.rotation()), rb(B.rotation());
    std::printf("\nstraight line: tool speed  time    fastest joint  hardest acceleration\n");
    for (double v : {0.5, 0.3, 0.2, 0.15}) {
        Trapezoid along(line.norm(), v, 2 * v);
        std::vector<Angles> path;
        Angles q = qa;
        for (double t = 0; t < along.T + 0.005; t += 0.01) {
            double s = along.at(t).s;
            Eigen::Isometry3d want = Eigen::Isometry3d::Identity();
            want.translation() = pa + s * line;
            want.linear() = ra.slerp(s, rb).toRotationMatrix();
            q = solve_ik(arm, want, q, 0.05).q;
            path.push_back(q);
        }
        double top_speed = 0, top_accel = 0;
        for (std::size_t k = 1; k + 1 < path.size(); ++k)
            for (int i = 0; i < 6; ++i) {
                top_speed = std::max(top_speed, std::abs(path[k + 1][i] - path[k - 1][i]) / 0.02);
                top_accel = std::max(top_accel, std::abs(path[k + 1][i] - 2 * path[k][i] + path[k - 1][i]) / 1e-4);
            }
        std::printf("               %4.2f m/s  %4.2f s  %5.2f rad/s     %5.2f rad/s²%s\n", v, along.T, top_speed, top_accel,
                    top_speed <= speed_limit && top_accel <= accel_limit ? "" : "   too much");
    }
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 traj.cpp -o traj
./traj
```

```output
joint     at A     at B    change (deg)
base        30.0    -49.4    -79.4
shoulder    24.9     31.4      6.5
elbow       90.7     80.3    -10.4
forearm      0.0      0.0      0.0
wrist       64.5     68.4      3.9
flange       0.0     10.6     10.6

shortest time within the limits: cubic 2.08 s, quintic 2.60 s, trapezoid 1.89 s
in joint space the tool swings up to 0.102 m off the straight line

straight line: tool speed  time    fastest joint  hardest acceleration
               0.50 m/s  1.62 s   1.48 rad/s      3.82 rad/s²   too much
               0.30 m/s  2.37 s   0.89 rad/s      1.89 rad/s²
               0.20 m/s  3.31 s   0.59 rad/s      1.25 rad/s²
               0.15 m/s  4.25 s   0.45 rad/s      0.95 rad/s²
```

The trapezoid takes 1.89 s, the cubic 2.08 s, the quintic 2.60 s. The trapezoid is fastest because it spends the whole move at a limit, accelerating, cruising or braking. The quintic is slowest because it is gentlest. Which to use is a choice between time and smoothness, and between how hard the motors work and how much the load shakes.

## Where the tool goes

All three take the tool along the same path, and it is not straight: it swings 0.102 m off the line between A and B. The base turning makes the tool sweep round an arc about the base, like the end of a clock's hand, instead of crossing the chord. In open space that does not matter, and joint-space moves are what robots use most. But near an obstacle 10 cm matters, and some tasks need a line: wiping a table, pushing a peg into a hole, sliding a tray off a shelf.

## A straight line

For a straight line, plan the **tool's** motion and let IK find the joints. Each 10 ms, the program works out where the tool should be (a trapezoid in distance along the line, A to B) and how it should be turned (slerp from A's orientation to B's, by the same fraction), and solves IK for that pose, starting from the joints of 10 ms before. Starting from so close, IK needs a step or two, and it never jumps to a different one of the arm's answers. The joint speeds and accelerations are then worked out from the joint angles by finite differences. (That makes the accelerations a little ragged, as the demo's lower graph shows: IK stops within a millionth of a radian of the answer, and dividing a difference of differences by (0.01 s)² magnifies that. The ragged part is a few hundredths of a rad/s², small beside the limits.)

The table at the end of the output is the cost. At 0.5 m/s, the line needs a joint at 1.48 rad/s and an acceleration of 3.82 rad/s², beyond the limits. The tool's speed along a line says nothing directly about the joints: as the tool passes nearer the base, the base must turn faster for the same tool speed. Slowed to 0.3 m/s, the joints keep within the limits, and the move takes 2.37 s, against 1.89 s for the trapezoid in joint space. A straight line is slower, needs IK at every point (and IK can fail), and can pass through a singularity, where the joint speeds needed grow without bound (task 2).

::: scene traj
:::

## Via points

A real pick and place is several moves: down to the box, up, across, down, up. The points between them are **via points**. The simplest way through them is to stop at each, with one rest-to-rest move per stretch, as this lesson does. That is safe, but slow, and the arm visibly pauses. Blending, passing near a via point without stopping, is what motion planners do. MoveIt, for example, fits the whole path of joint angles with timing that keeps every joint within its speed and acceleration limits (time-optimal parameterisation).

## Running it in ROS 2

ROS 2 describes a trajectory as a `trajectory_msgs/msg/JointTrajectory`: the joints' names, then a list of points, each with the positions (and, if given, speeds and accelerations) and the time from the start at which to be there. A controller runs it. **ros2_control** is ROS 2's framework for that: a **controller manager** loads **controllers** and connects them to a **hardware interface**, the code that talks to the motors. Here the hardware is `mock_components/GenericSystem`, which ROS 2 provides for testing: it pretends to be an arm whose joints are exactly where they were told to be. The controller is **joint_trajectory_controller**. It takes a trajectory through an action, `control_msgs/action/FollowJointTrajectory`, interpolates between the points (with positions and speeds given, by a cubic between each pair), sends the joints their positions 100 times a second, and reports when it is done.

The URDF gets a `<ros2_control>` element, listing the hardware and each joint's **command interface** (what the controller sets, a position) and **state interfaces** (what it reads back):

```xml file arm_control.urdf
<?xml version="1.0"?>
<!-- The six-joint arm of Part 14. Lengths in metres, angles in radians. -->
<robot name="arm">
  <link name="base_link"/>
  <link name="link1"/>
  <link name="link2"/>
  <link name="link3"/>
  <link name="link4"/>
  <link name="link5"/>
  <link name="link6"/>
  <link name="tool0"/>
  <joint name="base" type="revolute">
    <parent link="base_link"/>
    <child link="link1"/>
    <origin xyz="0 0 0.10"/>
    <axis xyz="0 0 1"/>
    <limit lower="-2.9671" upper="2.9671" effort="20" velocity="2"/>
  </joint>
  <joint name="shoulder" type="revolute">
    <parent link="link1"/>
    <child link="link2"/>
    <origin xyz="0 0 0.20"/>
    <axis xyz="0 1 0"/>
    <limit lower="-2.0944" upper="2.0944" effort="20" velocity="2"/>
  </joint>
  <joint name="elbow" type="revolute">
    <parent link="link2"/>
    <child link="link3"/>
    <origin xyz="0 0 0.35"/>
    <axis xyz="0 1 0"/>
    <limit lower="-2.6180" upper="2.6180" effort="20" velocity="2"/>
  </joint>
  <joint name="forearm" type="revolute">
    <parent link="link3"/>
    <child link="link4"/>
    <origin xyz="0 0 0.15"/>
    <axis xyz="0 0 1"/>
    <limit lower="-2.9671" upper="2.9671" effort="20" velocity="2"/>
  </joint>
  <joint name="wrist" type="revolute">
    <parent link="link4"/>
    <child link="link5"/>
    <origin xyz="0 0 0.15"/>
    <axis xyz="0 1 0"/>
    <limit lower="-2.0944" upper="2.0944" effort="20" velocity="2"/>
  </joint>
  <joint name="flange" type="revolute">
    <parent link="link5"/>
    <child link="link6"/>
    <origin xyz="0 0 0.08"/>
    <axis xyz="0 0 1"/>
    <limit lower="-3.1416" upper="3.1416" effort="20" velocity="2"/>
  </joint>
  <joint name="tool" type="fixed">
    <parent link="link6"/>
    <child link="tool0"/>
    <origin xyz="0 0 0.12"/>
  </joint>
  <ros2_control name="arm" type="system">
    <hardware>
      <plugin>mock_components/GenericSystem</plugin>
    </hardware>
    <joint name="base">
      <command_interface name="position"/>
      <state_interface name="position"/>
      <state_interface name="velocity"/>
    </joint>
    <joint name="shoulder">
      <command_interface name="position"/>
      <state_interface name="position"/>
      <state_interface name="velocity"/>
    </joint>
    <joint name="elbow">
      <command_interface name="position"/>
      <state_interface name="position"/>
      <state_interface name="velocity"/>
    </joint>
    <joint name="forearm">
      <command_interface name="position"/>
      <state_interface name="position"/>
      <state_interface name="velocity"/>
    </joint>
    <joint name="wrist">
      <command_interface name="position"/>
      <state_interface name="position"/>
      <state_interface name="velocity"/>
    </joint>
    <joint name="flange">
      <command_interface name="position"/>
      <state_interface name="position"/>
      <state_interface name="velocity"/>
    </joint>
  </ros2_control>
</robot>
```

The controller manager's settings name two controllers: `joint_state_broadcaster`, which publishes the joints' states on `/joint_states`, and `arm_controller`, the trajectory controller for the six joints:

```yaml file controllers.yaml
controller_manager:
  ros__parameters:
    update_rate: 100
    joint_state_broadcaster:
      type: joint_state_broadcaster/JointStateBroadcaster
    arm_controller:
      type: joint_trajectory_controller/JointTrajectoryController

arm_controller:
  ros__parameters:
    joints: [base, shoulder, elbow, forearm, wrist, flange]
    command_interfaces: [position]
    state_interfaces: [position, velocity]
```

A C++ program writes the trapezoid move as the action's goal, a point every 0.1 s, in the text form `ros2 action send_goal` reads:

```cpp file write_goal.cpp
// Writes the trapezoid move from A to B as a FollowJointTrajectory goal, a point every 0.1 s.
#include <cstdio>
#include "ik.hpp"
#include "profiles.hpp"

int main() {
    Arm arm;
    const Angles pick{30 * deg, 40 * deg, 100 * deg, 0, 40 * deg, 0};
    Eigen::Isometry3d A = arm.tool(pick);
    A.translation().z() += 0.15;
    Eigen::Isometry3d B = Eigen::Isometry3d::Identity();
    B.translation() = Eigen::Vector3d(0.30, -0.35, A.translation().z());
    B.linear() = Eigen::AngleAxisd(-90 * deg, Eigen::Vector3d::UnitZ()) * A.rotation();
    Angles qa = solve_ik(arm, A, pick, 0.05).q, qb = solve_ik(arm, B, qa, 0.05).q;

    double biggest = 0;
    for (int i = 0; i < 6; ++i) biggest = std::max(biggest, std::abs(qb[i] - qa[i]));
    Trapezoid trap(biggest, 1.0, 2.0);

    std::printf("{trajectory: {joint_names: [base, shoulder, elbow, forearm, wrist, flange], points: [\n");
    int n = static_cast<int>(std::ceil(trap.T / 0.1));
    for (int k = 0; k <= n; ++k) {
        double t = std::min(k * 0.1, trap.T);
        Sample s = trap.at(t);
        std::printf("  {positions: [");
        for (int i = 0; i < 6; ++i) std::printf("%s%.6f", i ? ", " : "", qa[i] + (qb[i] - qa[i]) * s.s);
        std::printf("], velocities: [");
        for (int i = 0; i < 6; ++i) std::printf("%s%.6f", i ? ", " : "", (qb[i] - qa[i]) * s.ds);
        int sec = static_cast<int>(t), nsec = static_cast<int>(std::lround((t - sec) * 1e9));
        if (nsec >= 1000000000) { ++sec; nsec -= 1000000000; }
        std::printf("], time_from_start: {sec: %d, nanosec: %d}}%s\n", sec, nsec, k < n ? "," : "");
    }
    std::printf("]}}\n");
}
```

Then: start the controller manager with the URDF and the settings, start the two controllers with `spawner`, send the goal, and read where the joints ended up. (`ros2 topic echo` sometimes adds a note that a message was lost before the one it prints; `grep` keeps only the lines with the names and the numbers.)

```bash run ros
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 write_goal.cpp -o write_goal
./write_goal > goal.yaml
source /opt/ros/humble/setup.bash
timeout -s INT 15 ros2 run controller_manager ros2_control_node --ros-args -p robot_description:="$(cat arm_control.urdf)" --params-file controllers.yaml > manager.log 2>&1 &
sleep 2
ros2 run controller_manager spawner joint_state_broadcaster arm_controller > /dev/null 2>&1
ros2 action send_goal /arm_controller/follow_joint_trajectory control_msgs/action/FollowJointTrajectory "$(cat goal.yaml)" 2> /dev/null | grep status > ended.txt
ros2 topic echo --once /joint_states --field name 2> /dev/null | grep "^\[" >> ended.txt
ros2 topic echo --once /joint_states --field position 2> /dev/null | grep "^array" >> ended.txt
wait
cat ended.txt
```

```output
Goal finished with status: SUCCEEDED
['shoulder', 'elbow', 'forearm', 'wrist', 'base', 'flange']
array('d', [0.547203, 1.401138, 0.0, 1.193251, -0.86217, 0.185027])
```

The controller ran the move and reported success, and the joints are where the C++ program put B: base −0.862 rad (−49.4°), shoulder 0.547, and so on. `/joint_states` lists them in the hardware's order, not the URDF's, which is why messages carry names with their numbers. With a real arm, only the `<hardware>` plugin changes: the manufacturer's driver instead of the mock. (The controller manager warns that passing the URDF as a parameter is old-fashioned: newer setups have `robot_state_publisher` send it. It works in Humble.)

::: warn Common mistakes at this stage
- **Sending only the end point.** The controller then makes its own move, at whatever speed the time allows. Plan the trajectory.
- **Times that are too short.** A trajectory that asks for more than the limits is not refused by every controller; check the speeds and accelerations before sending.
- **Joints that do not finish together.** Give every joint the same time; the joint with the biggest change sets it.
- **Assuming a joint-space move goes straight.** It swings, here by 10 cm.
- **A straight line planned at a tool speed only.** Check the joint speeds it needs, especially near the base's axis and at full stretch.
:::

## Tasks

::: task 2 The URDF's limits
The URDF allows 2 rad/s. Set `speed_limit` to 2.0 and keep the acceleration at 2.0 rad/s². What are the three times now, and why does the quintic overtake the cubic?

::: solution
`shortest time within the limits: cubic 2.04 s, quintic 2.00 s, trapezoid 1.66 s`. All three are now limited by acceleration, not speed. The cubic's acceleration is 6Δ/T² at its ends against the quintic's 5.77Δ/T² at its peak, so when acceleration is what limits, the cubic must be the slower. The trapezoid becomes a triangle: 1.386 rad is less than v²/a = 2 rad, so it never reaches 2 rad/s, and T = 2√(Δ/a) = 1.66 s.
:::
:::

::: task 3 Straight past the base
Plan a straight line from A to `(−0.20, −0.10)` at the same height, behind and to the right of the base, at 0.3 m/s, then at 0.1 and 0.05 m/s. The line passes 9 mm from the base's axis. What do the joints need?

::: solution
At 0.3 m/s a joint needs 33.0 rad/s and 1526 rad/s²; at 0.1 m/s, 11.4 rad/s; at 0.05 m/s, still 5.7 rad/s, and IK fails along the way at every speed. As the wrist passes over the base's axis, the base has to turn half round almost at once to keep the tool on the line: this is the singularity of lesson 14.2 with the wrist centre above the base. However slow the tool, the base's turn takes no less time. The answer is to plan round it: move in joint space, or move the line.
:::
:::

::: task 3 Jerk
**Jerk** is how fast the acceleration changes. Work out the cubic's and the quintic's jerk at the start of the move. Which is kinder to the arm?

::: solution
The cubic's acceleration jumps from 0 (at rest before it starts) to 6Δ/T² at once: its jerk at that instant is infinite, a hammer blow. Inside the move it is a constant −12Δ/T³. The quintic's acceleration starts from 0 and rises smoothly; its jerk at the start, 60Δ/T³, is large but finite. That finite jerk is why the quintic moves the load without making it ring.
:::
:::

::: task 4 As fast as the limits allow
Find, by bisection (halve the gap between a speed that works and one that does not, 30 times), the fastest tool speed for the straight line from A to B whose joints keep within 1.0 rad/s and 2.0 rad/s², with the acceleration twice the speed as before.

::: solution
0.312 m/s: the move takes 2.30 s, its fastest joint reaches 0.93 rad/s, and its hardest acceleration is exactly the limit, 2.00 rad/s². Acceleration, not speed, was the limit that bound. Scaling the timing of a fixed path until the first limit is just met is called **time scaling**, and it is how planners turn a path into the fastest trajectory along it.
:::
:::

## Check yourself

::: check
Q: What does a trajectory add to a path?
* Times: where the arm is at every moment, and so its speeds and accelerations
- Obstacles
- The joint limits
Why: The same path can be run fast or slow, smoothly or roughly.

Q: Why does a quintic take longer than a trapezoid within the same limits?
* It keeps its acceleration smooth, so it spends less of the move at the limits
- It is a higher power of t
- It goes further
Why: The trapezoid is always at a limit; the quintic rarely.

Q: In a joint-space move, which joint sets the time?
* The one with the biggest change, so all can finish together within their limits
- The base, always
- The slowest motor
Why: Every joint follows the same s(t), scaled by its own change.

Q: The joint-space move took the tool 10 cm off the straight line. Why?
* The base turning sweeps the tool round an arc about the base
- IK was wrong
- The arm sagged
Why: Joint angles changing steadily do not move the tool steadily in a line.

Q: What does joint_trajectory_controller do with the points it is sent?
* Interpolates between them and sends the joints their positions many times a second
- Plans a path round obstacles
- Solves IK for each point
Why: It runs the trajectory; planning it is someone else's job.
:::

## Key terms

| Term | Meaning |
|---|---|
| Path | The poses the arm goes through, in order. |
| Trajectory | A path with times: angles, speeds and accelerations at every moment. |
| Joint space | Planning each joint's angle directly. |
| Cartesian space | Planning the tool's pose, with IK for the joints. |
| Cubic, quintic | Polynomial curves from rest to rest; the quintic also starts and ends with zero acceleration. |
| Trapezoidal profile | Accelerate, cruise, brake, each at a limit. |
| Jerk | How fast the acceleration changes. |
| Via point | A point a move passes through on the way. |
| Time scaling | Choosing the timing along a fixed path, usually the fastest within the limits. |
| JointTrajectory | ROS 2's message for a trajectory: joint names and timed points. |
| ros2_control | ROS 2's framework connecting controllers to hardware interfaces. |
| joint_trajectory_controller | The ros2_control controller that runs a JointTrajectory. |
| Mock hardware | A pretend arm that does exactly what it is told, for testing. |
