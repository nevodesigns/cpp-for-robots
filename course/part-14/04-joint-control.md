title: Joint control
minutes: 80
robot: Lesson 14.3 planned where every joint should be at every moment. Something has to make the joints go there: a motor at each joint, and a controller deciding how hard it pushes. An arm is harder to control than a wheel on a flat floor, because gravity pulls on it all the time: harder in some poses than in others, and harder still once the gripper is holding something. This lesson works out the torque each joint needs to hold the arm up, then simulates the shoulder, elbow and wrist under three controllers, and watches each one hold a pose, follow a move and take the weight of a 0.5 kg box.
can:
  - work out the torque each joint needs to hold an arm still, from its pose and its masses
  - say why a gearbox makes each joint feel much the same to its motor whatever the rest of the arm does, and why that lets every joint have a controller of its own
  - predict how far a PD controller lets an arm sag under gravity, and remove the sag with an integral term or with gravity compensation
  - say what gravity compensation cannot know, and what happens when the arm picks something up
  - find the heaviest load a pose can hold within the motors' torque limit
  - describe the current, speed and position loops inside a real joint drive, and where ros2_control's command interfaces fit
---

## Before you start

::: check
Q: In lesson 9.2, why did a P controller stop short of its target?
* Near the target, Kp times the error was too small to overcome the steady push against it
- The target moved
- Its gain was negative
Why: An arm joint has a steady push against it that never goes away: gravity.

Q: In lesson 8.6, what does a torque do to a joint?
* It gives it an angular acceleration: the torque divided by the moment of inertia
- It sets its speed directly
- It sets its angle directly
Why: The simulation in this lesson steps exactly that, for three joints at once.

Q: In lesson 9.4, what is windup?
* The integral growing while the output is stuck at its limit, then overshooting once it is not
- The motor overheating
- The error growing without bound
Why: An arm's motors have torque limits, so its integral needs the same care.
:::

## The weight of an arm

Lesson 7.4 defined the torque of a force `F` applied at an offset `r` from a point: `τ = r × F`, a vector along the axis the force tries to turn things about. A joint can only turn about its own axis, so of that vector only the part along the axis matters; the bearings take the rest. For a joint whose axis is the unit vector `z` and passes through the point `o`, a mass `m` with its centre at `c` contributes

    z · ((c − o) × w),   where w = (0, 0, −9.81 m)

the weight, pointing down. Every mass beyond a joint pulls on it, so the joint's motor must give the sum of these for all of them, the other way round, just to keep the arm still. That sum is the joint's **holding torque**, or **gravity torque**.

The arm needs masses. Each link's mass is spread through it, but for the torque only two things count: how much, and where its centre is (a weight acts as if it all hung from the centre of mass). This lesson gives the arm three:

- the **upper arm**, 1.2 kg, its centre halfway along, 0.175 m beyond the shoulder;
- the **forearm**, 0.8 kg, 0.15 m beyond the elbow, halfway to the forearm roll;
- the **wrist and gripper**, 0.5 kg, 0.10 m beyond the wrist joint.

There is a link with the Jacobian of lesson 14.2. By the rules of the triple product, `z · ((c − o) × w) = w · (z × (c − o))`, and `z × (c − o)` is how fast the point `c` moves when joint `i` turns: the Jacobian's column for that joint, for the point `c`. So for each mass the torques are `Jᵀw`: the transpose of the point's Jacobian times its weight. The same rule, **τ = Jᵀ F**, turns any force at the tool into the torques the joints feel, and it is how an arm with a force sensor at its wrist, or with torque sensors in its joints, works out what it is pushing against.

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

```cpp file dynamics.hpp
// The arm's weight: where its masses are, the torque each joint needs to hold it up, and how
// heavy each joint feels to its motor.
#pragma once
#include "arm.hpp"

using Vec6 = Eigen::Matrix<double, 6, 1>;

// Each link's mass, as a point at its centre of mass, in the frame of the joint that moves it.
struct Mass { int frame; Eigen::Vector3d at; double kg; };
const Mass arm_masses[3] = {{1, {0, 0, 0.175}, 1.2},   // upper arm, moved by the shoulder
                            {2, {0, 0, 0.15}, 0.8},    // forearm, moved by the elbow
                            {4, {0, 0, 0.10}, 0.5}};   // wrist and gripper, moved by the wrist

// The torque each joint's motor must give to hold the arm still: for every mass, every joint
// before it holds up the turning effect of its weight, z · ((c − o) × weight), the other way.
// A payload hangs at the tool point.
Vec6 holding_torque(const Arm& arm, const Angles& q, double payload_kg) {
    auto F = arm.frames(q);
    Vec6 tau = Vec6::Zero();
    auto hold_up = [&](const Eigen::Vector3d& c, double kg, int last_joint) {
        Eigen::Vector3d weight(0, 0, -9.81 * kg);
        for (int i = 0; i <= last_joint; ++i) {
            Eigen::Vector3d z = F[i].rotation() * arm.joint(i).axis, o = F[i].translation();
            tau[i] -= z.dot((c - o).cross(weight));
        }
    };
    for (const Mass& m : arm_masses) hold_up(F[m.frame] * m.at, m.kg, m.frame);
    if (payload_kg > 0) hold_up(F[6].translation(), payload_kg, 5);
    return tau;
}

// How heavy joint i feels to its motor: its motor's own inertia through the gearbox (ratio²
// times), plus every mass beyond it times its distance from the joint's axis, squared.
const double gear_ratio = 100, motor_inertia = 3e-5;   // kg m²
double felt_inertia(const Arm& arm, const Angles& q, int i) {
    auto F = arm.frames(q);
    Eigen::Vector3d z = F[i].rotation() * arm.joint(i).axis, o = F[i].translation();
    double I = gear_ratio * gear_ratio * motor_inertia;
    for (const Mass& m : arm_masses)
        if (m.frame >= i) {
            Eigen::Vector3d r = F[m.frame] * m.at - o;
            I += m.kg * (r - r.dot(z) * z).squaredNorm();
        }
    return I;
}
```

`holding_torque` runs through the three masses; for each, every joint up to the one that moves it holds up its weight. A payload, something in the gripper, hangs at the tool point and pulls on every joint. (`F[m.frame] * m.at` turns the mass's position in its joint's frame into the base frame, as lesson 14.1's frames do for the tool.) The other function, `felt_inertia`, is the next section.

## How heavy a joint feels

An electric motor is fast and weak: it turns thousands of times a minute with a torque of a fraction of a newton metre. A **gearbox** trades the speed for torque. With a ratio `r` of 100, the joint turns a hundredth as fast as the motor and gets a hundred times its torque, less what the gears lose to friction.

The gearbox also changes how heavy the motor's own rotor feels. To give the joint an angular acceleration `α`, the rotor must accelerate at `r α`, which takes a torque `J_m r α` at the motor, and that is `r` times bigger again at the joint. So the rotor's inertia `J_m` is felt at the joint as `r² J_m`, its **reflected inertia**. A small rotor, 3 × 10⁻⁵ kg m², through a 100:1 gearbox feels like 0.3 kg m² at the joint: more than the whole upper arm.

The links add their own: each mass `m` beyond the joint, times the square of its distance `d` from the joint's axis, `m d²` (the moment of inertia of a point mass, lesson 8.6). That changes with the pose. For the shoulder, the links give 0.100 kg m² with the elbow folded (at 150°), 0.249 at the pose this lesson starts in, and 0.518 with the arm stretched out level: five times as much. With the 0.3 of the motor added, the shoulder feels 0.400, 0.549 and 0.818: only twice as much.

This is why most industrial arms can give each joint a controller of its own, with no knowledge of the others, which is called **independent joint control**. When the joints move, each pushes on the others, as the shoulder must hold back the forearm swinging round. Through a high gear ratio the motor's own inertia is most of what each joint feels, and the rest of the arm is a disturbance that changes slowly, which a feedback loop rejects like any other. Direct-drive arms, with no gearbox, and fast, light arms need the whole model, joint by joint and together: that is **computed-torque control**, named here and not built. The simulation below makes the simplification plain: each joint's inertia is fixed at its value in the starting pose, and gravity is the only thing that passes between them.

## Three controllers, one move

The arm starts in **pose 1**, joints (0, 30, 90, 0, 60, 0)°, the gripper pointing down at a table, the tool at (0.435, 0, 0.253). The plan holds that pose for 1 s, then moves in 1.5 s (a quintic, lesson 14.3) to **pose 2**, (0, 50, 60, 0, 70, 0)°, the tool 0.115 m further out at (0.550, 0, 0.222). At 4 s the gripper closes on a 0.5 kg box, whose weight the arm must take at once, and the run ends at 6 s.

Only the shoulder, elbow and wrist are simulated: the plan does not move the base, forearm roll or flange, and in these poses gravity does not turn them (the base's and the flange's axes are vertical, and every mass sits in the upright plane that holds the forearm's axis). Each joint is lesson 8.6's simulation, stepped every millisecond with semi-implicit Euler:

    acceleration = (motor's torque − friction × speed − holding torque) / felt inertia

where the holding torque is the real arm's, with the box once it has been picked up. Each motor can give at most 20 N m at its joint. Friction is 0.5 N m per rad/s.

Every controller here starts from **PD**: `Kp × (angle error) + Kd × (speed error)`, where the speed error is the plan's speed (from the quintic) less the joint's. `Kp` is 300 N m/rad and `Kd` 30 N m s/rad. For the shoulder, that makes the loop's natural frequency `√(Kp / I)` = 23.4 rad/s, 3.72 Hz, and its damping ratio `(Kd + friction) / (2√(Kp I))` = 1.19: a little more than the critical damping of 1, so it settles without overshooting. The three controllers are PD alone; **PID**, adding `Ki` = 1500 N m per rad s, with lesson 9.4's anti-windup; and **PD + gravity**, adding the holding torque worked out from the model of the arm, at the angles the joints are at. The model knows the arm's masses but not the box.

What matters is where the tool is, so the program measures the distance between where the tool is and where the plan says it should be, in millimetres: just before the move, the worst during it, settled before the box, the worst after it, and at the end.

```cpp file hold.cpp
// Three controllers holding the arm against gravity, moving it, then given a payload to carry.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include "dynamics.hpp"

double quintic(double u) { u = std::clamp(u, 0.0, 1.0); return u * u * u * (10 - 15 * u + 6 * u * u); }
double quintic_rate(double u) { return u <= 0 || u >= 1 ? 0 : 30 * u * u * (1 - u) * (1 - u); }

double tidy(double x) { return std::abs(x) < 0.005 ? 0.0 : x; }   // no "-0.00"

enum class Control { PD, PID, PD_gravity };
const char* name(Control c) { return c == Control::PD ? "PD" : c == Control::PID ? "PID" : "PD + gravity"; }

int main() {
    Arm arm;
    const Angles P1{0, 30 * deg, 90 * deg, 0, 60 * deg, 0}, P2{0, 50 * deg, 60 * deg, 0, 70 * deg, 0};
    const int pitch[3] = {1, 2, 4};   // shoulder, elbow, wrist: the joints gravity pulls on

    Vec6 h1 = holding_torque(arm, P1, 0), h2 = holding_torque(arm, P2, 0), h2p = holding_torque(arm, P2, 0.5);
    std::printf("torque to hold (N m)   shoulder  elbow  wrist\n");
    std::printf("pose 1                  %6.2f  %6.2f  %5.2f\n", tidy(h1[1]), tidy(h1[2]), tidy(h1[4]));
    std::printf("pose 2                  %6.2f  %6.2f  %5.2f\n", tidy(h2[1]), tidy(h2[2]), tidy(h2[4]));
    std::printf("pose 2, 0.5 kg held     %6.2f  %6.2f  %5.2f\n", tidy(h2p[1]), tidy(h2p[2]), tidy(h2p[4]));
    double inertia[3];
    for (int n = 0; n < 3; ++n) inertia[n] = felt_inertia(arm, P1, pitch[n]);
    std::printf("inertia felt (kg m²)    %6.3f  %6.3f  %5.3f\n\n", inertia[0], inertia[1], inertia[2]);

    const double Kp = 300, Kd = 30, Ki = 1500;   // N m/rad, N m s/rad, N m/(rad s)
    const double friction = 0.5, most_torque = 20, dt = 0.001;

    std::printf("tool's error (mm)   held at 0.9 s  worst moving  held at 3.9 s  worst with load  at 6.0 s\n");
    for (Control c : {Control::PD, Control::PID, Control::PD_gravity}) {
        Angles q = P1;
        double speed[6] = {}, integral[6] = {}, worst_moving = 0, worst_loaded = 0, at09 = 0, at39 = 0, at60 = 0;
        for (int k = 0; k <= 6000; ++k) {
            double t = k * dt, payload = t >= 4.0 ? 0.5 : 0.0, u = (t - 1.0) / 1.5;
            // the plan: hold pose 1, move to pose 2 in 1.5 s from t = 1 s (a quintic), hold
            Angles want;
            double want_speed[6];
            for (int i = 0; i < 6; ++i) {
                want[i] = P1[i] + (P2[i] - P1[i]) * quintic(u);
                want_speed[i] = (P2[i] - P1[i]) * quintic_rate(u) / 1.5;
            }
            double error = (arm.tool(q).translation() - arm.tool(want).translation()).norm() * 1000;
            if (k == 900) at09 = error;
            if (k == 3900) at39 = error;
            if (k == 6000) at60 = error;
            if (t >= 1.0 && t <= 3.0) worst_moving = std::max(worst_moving, error);
            if (t >= 4.0) worst_loaded = std::max(worst_loaded, error);

            Vec6 gravity = holding_torque(arm, q, payload);   // the real arm, with what it carries
            Vec6 model = holding_torque(arm, q, 0.0);         // what the controller knows
            for (int n = 0; n < 3; ++n) {
                int i = pitch[n];
                double e = want[i] - q[i];
                double tau = Kp * e + Kd * (want_speed[i] - speed[i]);
                if (c == Control::PID) tau += Ki * integral[i];
                if (c == Control::PD_gravity) tau += model[i];
                double sent = std::clamp(tau, -most_torque, most_torque);
                if (c == Control::PID && sent == tau) integral[i] += e * dt;   // no windup (lesson 9.4)
                // the joint: its motor's torque, less friction, less what gravity takes to hold
                double accel = (sent - friction * speed[i] - gravity[i]) / inertia[n];
                speed[i] += accel * dt;
                q[i] += speed[i] * dt;
            }
        }
        std::printf("%-14s %13.2f %13.2f %14.2f %16.2f %9.2f\n", name(c), at09, worst_moving, at39, worst_loaded, at60);
    }
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 hold.cpp -o hold
./hold
```

```output
torque to hold (N m)   shoulder  elbow  wrist
pose 1                   -5.56   -2.29   0.00
pose 2                   -7.49   -2.49   0.00
pose 2, 0.5 kg held     -10.18   -3.87   0.00
inertia felt (kg m²)     0.549   0.383  0.305

tool's error (mm)   held at 0.9 s  worst moving  held at 3.9 s  worst with load  at 6.0 s
PD                     10.64         16.87          16.68            23.08     23.08
PID                     0.20          1.16           0.00             4.60      0.00
PD + gravity            0.00          0.59           0.00             6.54      6.54
```

The first table is the holding torques. The shoulder needs 5.56 N m in pose 1, 7.49 N m in pose 2, which reaches further out, and 10.18 N m with the box. (Negative is the direction that lifts: positive turns tip the arm forward and down.) The wrist needs none, because in both poses the gripper hangs straight down below it. The felt inertias are 0.549, 0.383 and 0.305 kg m²; of the wrist's, all but 0.005 is its motor.

## PD sags

PD alone holds the tool 10.64 mm low before the move starts. Once the arm is still, the speed error is zero, and the only torque the controller gives is `Kp × error`. That must equal the holding torque, so the error settles at

    error = holding torque / Kp

For the shoulder, 5.56 / 300 = 0.0185 rad, 1.06°, and for the elbow 2.29 / 300 = 0.0076 rad, 0.44°. Small angles, but the tool is half a metre out, and they add up to 10.64 mm. In pose 2, with more to hold, it sags 16.68 mm, and with the box 23.08 mm, to the end. This is lesson 9.2's steady-state error, with gravity as the push. A larger `Kp` makes it smaller, never zero (task 1).

## PID: an integral that learns the weight

The I term adds up the error for as long as there is any, so its torque grows until it supplies the holding torque by itself, and the error goes to zero: 0.20 mm left of the sag at 0.9 s and still shrinking, then 0.00 before the box and at the end. But the integral learns slowly. During the move, gravity's pull changes as the arm reaches out, and the integral lags behind it: 1.16 mm at worst. When the box arrives, its weight is a surprise, and the tool drops 4.60 mm before the integral catches up.

The program pauses the integral whenever the torque it asks for is beyond the 20 N m the motor can give, lesson 9.4's anti-windup. Without it, a joint held against something, or a load too heavy to lift, winds the integral up, and the arm leaps when it is let go.

## Gravity compensation

The arm's weight is not a surprise: the program knows the masses and the angles, and `holding_torque` works it out. Adding it to the controller's torque, before any error appears, is **gravity compensation**. It is **feed-forward**: a torque worked out from what is known, rather than fed back from an error. The PD then has only the leftovers to deal with. Before the move and before the box, the error is 0.00 mm. During the move it is at most 0.59 mm, the torque to accelerate the arm and to overcome friction, which nothing has fed forward. (Feeding forward the plan's acceleration times the inertia as well is the next step, and doing it for the whole arm at once is computed-torque control.)

Feed-forward is only as good as its model. The model has no box in it, so once the gripper closes, the PD is back to holding the box's weight alone, by sagging: 6.54 mm, to the end. That is the sag the box's own holding torque makes, 10.18 − 7.49 = 2.69 N m at the shoulder and 3.87 − 2.49 = 1.38 N m at the elbow, each divided by `Kp`. The cure is either to tell the model (task 3), or to keep an integral as well to learn what the model got wrong (task 2). Real arm controllers ask for the mass and centre of the gripper and of what it carries for exactly this reason.

::: scene jointctl
:::

The demo runs the same simulation. Choose the controller, the box's mass and `Kp` (`Kd` rises with it to keep the damping the same), then play the run: the dashed arm is where the plan says, the solid one where the arm is, and the bars are each joint's torque against its 20 N m limit. Make the box 3 kg.

## The same in KDL

KDL (lesson 14.2) has a dynamics solver, `ChainDynParam`, which works out the holding torques of a chain from the masses of its segments. KDL gives each segment's mass relative to the segment's tip, the start of the next joint, so the upper arm's centre, 0.175 m beyond the shoulder on a 0.35 m link, is at −0.175 from the tip. Its `JntToGravity` returns the torque gravity needs held back at every joint:

```cpp file kdl_gravity.cpp
// The torques that hold the arm up, from KDL's dynamics solver, with the same masses.
#include <cmath>
#include <cstdio>
#include <kdl/chain.hpp>
#include <kdl/chaindynparam.hpp>

double tidy(double x) { return std::abs(x) < 0.005 ? 0.0 : x; }   // no "-0.00"

int main() {
    using namespace KDL;
    const double deg = 3.141592653589793 / 180.0;
    // A point mass: no inertia of its own about its centre, so only its mass and where it is.
    auto point = [](double kg, double z) { return RigidBodyInertia(kg, Vector(0, 0, z), RotationalInertia(0, 0, 0, 0, 0, 0)); };
    // Each segment's mass is given relative to the segment's tip, the start of the next joint.
    Chain arm;
    arm.addSegment(Segment(Joint(Joint::None), Frame(Vector(0, 0, 0.10))));
    arm.addSegment(Segment(Joint(Joint::RotZ), Frame(Vector(0, 0, 0.20))));                         // base
    arm.addSegment(Segment(Joint(Joint::RotY), Frame(Vector(0, 0, 0.35)), point(1.2, 0.175 - 0.35)));  // shoulder: upper arm
    arm.addSegment(Segment(Joint(Joint::RotY), Frame(Vector(0, 0, 0.15)), point(0.8, 0.15 - 0.15)));   // elbow: forearm
    arm.addSegment(Segment(Joint(Joint::RotZ), Frame(Vector(0, 0, 0.15))));                         // forearm roll
    arm.addSegment(Segment(Joint(Joint::RotY), Frame(Vector(0, 0, 0.08)), point(0.5, 0.10 - 0.08)));   // wrist: wrist and gripper
    arm.addSegment(Segment(Joint(Joint::RotZ), Frame(Vector(0, 0, 0.12))));                         // flange, to the tool point

    ChainDynParam dynamics(arm, Vector(0, 0, -9.81));
    double poses[2][6] = {{0, 30, 90, 0, 60, 0}, {0, 50, 60, 0, 70, 0}};
    for (int p = 0; p < 2; ++p) {
        JntArray q(6), g(6);
        for (int i = 0; i < 6; ++i) q(i) = poses[p][i] * deg;
        dynamics.JntToGravity(q, g);   // the torque gravity needs held back, at every joint
        std::printf("KDL, pose %d: shoulder %.2f, elbow %.2f, wrist %.2f N m\n", p + 1, g(1), g(2), tidy(g(4)));
    }
}
```

```bash run ros
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 kdl_gravity.cpp -lorocos-kdl -o kdl_gravity
./kdl_gravity
```

```output
KDL, pose 1: shoulder -5.56, elbow -2.29, wrist 0.00 N m
KDL, pose 2: shoulder -7.49, elbow -2.49, wrist 0.00 N m
```

The same torques as `holding_torque`, to the hundredth. In ROS 2 the masses come from the URDF: each link's `<inertial>` element gives its mass, the position of its centre and its inertia tensor (how its mass is spread, which matters once it turns), and `kdl_parser` builds the chain from it.

## Inside a real joint

The simulation's controller decides a torque. A real motor makes torque from current: `τ = kₜ i`, where `kₜ`, the **torque constant**, comes from the motor's datasheet. A motor with `kₜ` = 0.05 N m/A, through the 100:1 gearbox, gives 5 N m per amp at the joint. Holding pose 2 takes 7.49 / 5 = 1.50 A, and the 20 N m limit is 4.0 A: a current limit is a torque limit.

So a joint's drive, the electronics beside its motor, is lesson 9.6's cascade. Innermost, a **current loop** many thousands of times a second makes the current, and so the torque, what it is asked for. Around it a **speed loop**, then a **position loop**, each slower than the one inside it. A drive can be sent a position, a speed or a torque, and runs whichever loops lie inside that. Many also take a torque to add as feed-forward, which is where gravity compensation goes.

In ros2_control (lesson 14.3), a joint's hardware offers **command interfaces** named `position`, `velocity` and `effort` (effort meaning torque, or force for a sliding joint). Lesson 14.3's joint_trajectory_controller sent positions, which suits drives that run their own position loops, the usual case. Configured for effort, it runs a PID for each joint itself, from the gains in its parameters, and sends torques. It has no model of the arm, so gravity compensation, where wanted, lives in the drive or in the hardware interface.

::: warn Common mistakes at this stage
- **Tuning with the gripper empty, in a folded pose.** Gravity's torque is largest with the arm stretched out and loaded: test there (lesson 9.4's advice, now with numbers).
- **An integral without anti-windup.** A joint pressed against something, or too weak for its load, winds it up.
- **Gravity compensation with the wrong sign, or the wrong masses.** The wrong sign doubles the sag instead of removing it. Check it by switching off the PD and watching whether the arm stays put.
- **Gains in degrees where the code uses radians.** A `Kp` tuned per degree is 57.3 times too small per radian.
- **Forgetting what the gearbox costs.** The torque limit at the joint is the motor's times the ratio, less the gears' losses; and an encoder on the motor's side of the gearbox cannot see the gears' play.
:::

## Tasks

::: task 2 Stiffer
Double `Kp` to 600, and raise `Kd` to 42 to keep the damping ratio about the same (it goes with `Kd / √Kp`). What happens to each controller's errors?

::: solution
```text
PD                      5.32          8.44           8.34            11.58     11.58
PID                     0.52          0.92           0.00             2.69      0.01
PD + gravity            0.00          0.30           0.00             3.28      3.28
```
PD's sag halves everywhere, as `error = torque / Kp` says: 10.64 to 5.32 mm, 23.08 to 11.58 mm. Gravity compensation's leftover sag from the box halves too, 6.54 to 3.28 mm. The PID's drop when the box arrives falls from 4.60 to 2.69 mm, but at 0.9 s it is further from done, 0.52 mm: `Ki` was not raised with `Kp`, so the integral's time, `Kp / Ki`, has doubled from 0.2 to 0.4 s. A stiffer joint is not free: a larger `Kp` amplifies the encoder's noise into torque, makes the motor buzz, and on a real arm can shake the links, which bend a little, into ringing.
:::
:::

::: task 3 Gravity and an integral
Give the PD + gravity controller an integral too, `Ki` = 1500 with the same anti-windup. Compare it with PID and with PD + gravity.

::: solution
`0.00, 0.36, 0.00, 4.60, 0.00`. It holds still exactly, and moves better than either (0.36 mm against 1.16 and 0.59), because the integral also takes up some of the lag the model leaves. The box still drops it 4.60 mm, the same as PID: in both, the box is a surprise of the same size, and only the PD and the integral can answer it. Gravity compensation for what is known, an integral for what is not, is the usual combination.
:::
:::

::: task 3 Tell the model
When the gripper closes, the robot knows it is holding something, and the task says how heavy. Give the model the box from 4 s: `holding_torque(arm, q, payload)`. What changes?

::: solution
`0.00, 0.59, 0.00, 0.00, 0.00`. The box is no longer a surprise, so nothing sags when it arrives. In real systems the mass may not be known; then it can be estimated from the joints: once a PID has settled, its integral's torque is exactly what the model is missing, here the box's 2.69 N m at the shoulder. That is how arms weigh what they pick up.
:::
:::

::: task 4 Too heavy
How heavy a box can pose 2 hold within the 20 N m limit? Work out the shoulder's holding torque with 2, 2.5, 2.6 and 3 kg, then run the simulation with 2 kg and with 3 kg.

::: solution
Holding torques at the shoulder: 2 kg 18.28 N m (and the elbow 8.02), 2.5 kg 20.98, 2.6 kg 21.52, 3 kg 23.67 (elbow 10.79). Above 2.32 kg (found by bisection, as in lesson 14.3's task 4) the shoulder cannot hold pose 2 at all. With 2 kg the run's last two columns are PD 41.68 and 41.68 mm, PID 18.16 and 0.00, PD + gravity 25.53 and 25.53: the PID's integral needs time, but gets there. With 3 kg every controller fails: PD 471.24 and 387.72 mm, PID 490.85 and 409.21, PD + gravity 480.07 and 394.60. The shoulder, at its limit, cannot stop the arm swinging down. (Here it falls through the table, which the simulation does not have.) No controller can give more torque than the motor has. A pose closer in needs less: an arm's rated payload is for a stated reach, and lifting near the limit means keeping the load close to the base.
:::
:::

## Check yourself

::: check
Q: Which part of a weight's torque must a joint's motor hold?
* Only the part along the joint's own axis: z · ((c − o) × w)
- All of r × F
- Only the vertical part
Why: The bearings take the parts about other directions.

Q: A PD joint holds 6 N m of gravity with Kp = 300 N m/rad. Where does it settle?
* 0.02 rad short of where it should be, because Kp × error must equal the 6 N m
- Exactly at the target, once it stops moving
- It never settles
Why: With the speed at zero, only the P term pushes, so it needs an error to push.

Q: Why can a geared arm give each joint its own controller?
* The gearbox makes the motor's own inertia most of what each joint feels, so the rest of the arm is a slow disturbance
- The joints do not affect each other
- Gravity is the same in every pose
Why: The reflected inertia r² J_m is the same whatever the arm does.

Q: Gravity compensation held the arm exactly until the gripper picked up a box. Why did it then sag?
* The model it works from has no box, so the box's weight is left to the PD
- The integral wound up
- The torque limit was reached
Why: Feed-forward is only as good as the model behind it.

Q: What does a joint drive's innermost loop control?
* The motor's current, and so its torque
- The joint's angle
- The tool's position
Why: Torque is current times the torque constant; speed and position loops sit around it.
:::

## Key terms

| Term | Meaning |
|---|---|
| Holding torque | The torque a joint must give to keep the arm still against gravity. |
| τ = Jᵀ F | Turning a force at a point on the arm into the torques the joints feel. |
| Gearbox ratio | How many turns of the motor make one turn of the joint; it multiplies the torque by as much. |
| Reflected inertia | A motor's rotor felt at the joint through its gearbox: r² times its own inertia. |
| Independent joint control | A controller for each joint, treating the rest of the arm as a disturbance. |
| Gravity compensation | Adding the model's holding torque to the controller's output. |
| Feed-forward | Output worked out from what is known in advance, not from an error. |
| Payload | What the arm carries. |
| Computed-torque control | Working out every joint's torque from the whole arm's model. |
| Torque constant | A motor's torque per amp of current. |
| Command interface | What ros2_control can send a joint: position, velocity or effort. |
