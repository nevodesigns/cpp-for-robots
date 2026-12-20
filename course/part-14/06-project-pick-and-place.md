title: Project: pick and place
minutes: 120
robot: This project puts Part 14 together. A box lies somewhere on the table, turned some unknown way, and a crate stands in the middle. A depth camera above the table sees only a cloud of points. The program must find the table in the points, find the box, work out where it is and which way it is turned, decide how to grasp it, reach it, pick it up, carry it past the crate without the arm or the box touching anything, and put it down on a mark, turned the way the mark says. And when it cannot, it must say why, before it moves if it can.
can:
  - simulate a depth camera, and say what its points do and do not tell you
  - find a plane in a point cloud with RANSAC, and group what is left into objects
  - measure a box's position, turn and size from its points with principal component analysis
  - turn a box's pose into a grasp for a two-finger gripper, using the gripper's symmetry
  - plan a whole task before moving: every pose by IK, every motion checked, with the held object part of the arm
  - run a task as a state machine that stops with a reason, and map each part onto ROS 2 and MoveIt
---

## Before you start

::: check
Q: In lesson 2.4, what made a state machine a good way to run a robot's task?
* Each state does one thing and says which state comes next, so the whole task can be followed, and a failure lands in one known place
- It runs faster
- It needs no if statements
Why: This project's task has eleven steps, and several ways to fail.

Q: In lesson 10.1, what did averaging many noisy measurements do?
* Made the error of the average smaller, by the square root of how many there were
- Removed the noise exactly
- Made the noise larger
Why: A box is measured here from about 150 noisy points.

Q: In lesson 14.5, what did RRT-Connect need from the program using it?
* A check of whether a pose is free, and of whether a motion between two poses is free
- A map of the whole joint space
- The shortest path
Why: Here those checks gain a box held in the gripper.
:::

## The task

The table and the crate are lesson 14.5's. The box is 10 cm long, 5 cm wide and 6 cm tall. In the main run it lies at (0.20, 0.16), turned 30°, on the near side of the crate. The **mark** where it must go is at (0.45, −0.32), beside the crate's far end, turned 90°. The arm starts at a home pose high above the near side, the gripper pointing down.

The program knows the table and the crate, as a robot cell's planning model usually does, but not the box: that it must find with the camera. It runs eleven steps, each a state (lesson 2.4): **look**, **find**, **plan grasp**, **approach**, **descend**, **close**, **lift**, **carry**, **lower**, **open**, **retreat**, then **done**, or **failed** with a reason.

## A depth camera

A **depth camera** measures, for every pixel, how far away the thing it sees is. Some project a pattern and see how it is distorted; some time a flash of light. Either way, each pixel's depth along its ray gives a point in space: a **point cloud**.

Here the camera is simulated. It hangs 1 m above the table at (0.40, 0), looking straight down, 160 by 120 pixels with a focal length of 150 pixels, so it sees 56° by 44°. That is the **pinhole** model of a camera: the ray through a pixel u pixels right of the image's centre goes u / 150 to the right for every 1 it goes ahead. For each pixel the program follows the ray through its centre, finds the first box the ray meets, and adds noise of 2 mm, the size a good depth camera gives at a metre. To meet a box, it uses the **slab method**: between the two planes of each pair of opposite sides, the ray is inside for one interval of its length; it is in the box where all three intervals overlap, and it meets the box where they start to. The box to pick is turned, so the ray is first moved into the box's own frame, where its sides are along the axes.

The noise comes from the course's portable `Random` (lesson 14.5), through the **Box-Muller** method, which turns two uniform numbers into one with a normal distribution, so that every computer makes the same cloud.

The camera cannot see the bottom or far side of anything, and it cannot see what is hidden behind something taller (task 3). It also sees the arm, if the arm is in view; real systems remove the arm's own points using its model. Here the camera simply does not see the arm.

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

```cpp file profiles.hpp folded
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

The collision code is lesson 14.5's with one addition: a `World` holds the boxes and, while the gripper holds something, that thing, as a capsule given in the tool's frame. `arm_capsules` moves it with the tool and adds it to the arm, and `clearance` checks it against the world and against the column and the upper arm. While the box is being picked up or put down it is allowed to touch the table, which it is sitting on. The motion check's step bound grows with it: the held box reaches further from the tool point than any capsule's radius. `rrt.hpp` is 14.5's with `World` in place of a list of boxes.

```cpp file collide.hpp
// What the arm can hit: its links as capsules, the world as boxes, and the distances between them.
// Lesson 14.5's, with one change: the world can include something held in the gripper.
#pragma once
#include <algorithm>
#include <cmath>
#include <string>
#include <vector>
#include "arm.hpp"

// A capsule: every point within r of the segment from a to b. A link, rounded at both ends.
struct Capsule { Eigen::Vector3d a, b; double r; };
// A box with its sides along the axes, from its lowest corner to its highest.
struct Box { std::string name; Eigen::Vector3d lo, hi; };

const char* const link_names[5] = {"base column", "upper arm", "forearm", "gripper", "held box"};

// Everything a pose is checked against: the boxes, and what the gripper holds, if anything, as a
// capsule given in the tool's frame. While the held thing is being picked up or put down, it is
// allowed to touch the table.
struct World {
    std::vector<Box> boxes;
    bool holding = false;
    Capsule held{};
    bool held_may_touch_table = false;
};

// The arm's capsules, from its frames: the column up to the shoulder, the upper arm to the
// elbow, the forearm to the wrist, and the wrist, flange and gripper to the tool point; and a
// fifth for what it holds, moved with the tool.
std::vector<Capsule> arm_capsules(const Arm& arm, const World& world, const Angles& q) {
    auto F = arm.frames(q);
    std::vector<Capsule> C = {{Eigen::Vector3d::Zero(), F[1].translation(), 0.07},
                              {F[1].translation(), F[2].translation(), 0.05},
                              {F[2].translation(), F[4].translation(), 0.045},
                              {F[4].translation(), F[6].translation(), 0.04}};
    if (world.holding) C.push_back({F[6] * world.held.a, F[6] * world.held.b, world.held.r});
    return C;
}

// From a point to a box: clamp the point into the box, and measure to that. Zero inside.
double point_box_distance(const Eigen::Vector3d& p, const Box& box) {
    Eigen::Vector3d nearest = p.cwiseMax(box.lo).cwiseMin(box.hi);
    return (p - nearest).norm();
}

// From a segment to a box. Along the segment the distance to a box (any convex shape) has a
// single valley, so ternary search finds its lowest point: compare two points a third of the
// way in from each end, and drop the third beyond the higher one.
double segment_box_distance(const Eigen::Vector3d& a, const Eigen::Vector3d& b, const Box& box) {
    double lo = 0, hi = 1;
    for (int k = 0; k < 60; ++k) {
        double t1 = lo + (hi - lo) / 3, t2 = hi - (hi - lo) / 3;
        if (point_box_distance(a + t1 * (b - a), box) < point_box_distance(a + t2 * (b - a), box)) hi = t2;
        else lo = t1;
    }
    return point_box_distance(a + (lo + hi) / 2 * (b - a), box);
}

// From a segment to a segment: the closest points are at s on the first and t on the second.
// Minimise |p1 + s d1 - (p2 + t d2)|² (a least-squares problem, lesson 7.6), then keep s and t
// within 0..1: clamp one, solve again for the other, clamp that.
double segment_distance(const Eigen::Vector3d& p1, const Eigen::Vector3d& q1,
                        const Eigen::Vector3d& p2, const Eigen::Vector3d& q2) {
    Eigen::Vector3d d1 = q1 - p1, d2 = q2 - p2, r = p1 - p2;
    double a = d1.dot(d1), e = d2.dot(d2), b = d1.dot(d2), c = d1.dot(r), f = d2.dot(r);
    double denom = a * e - b * b;   // zero when the segments are parallel
    double s = denom > 1e-12 ? std::clamp((b * f - c * e) / denom, 0.0, 1.0) : 0.0;
    double t = (b * s + f) / e;
    if (t < 0) { t = 0; s = std::clamp(-c / a, 0.0, 1.0); }
    else if (t > 1) { t = 1; s = std::clamp((b - c) / a, 0.0, 1.0); }
    return (p1 + s * d1 - (p2 + t * d2)).norm();
}

// How far the arm is from touching anything, and what comes closest. Negative means overlapping.
struct Clearance { double distance; std::string what; };

Clearance clearance(const Arm& arm, const World& world, const Angles& q) {
    auto C = arm_capsules(arm, world, q);
    Clearance worst{1e9, ""};
    auto consider = [&](double d, const std::string& what) { if (d < worst.distance) worst = {d, what}; };
    // the moving links, and what they hold, against the world (the column stands still)
    for (int i = 1; i < int(C.size()); ++i)
        for (const Box& box : world.boxes) {
            if (i == 4 && world.held_may_touch_table && box.name == "table") continue;
            consider(segment_box_distance(C[i].a, C[i].b, box) - C[i].r, std::string(link_names[i]) + " and " + box.name);
        }
    // the arm against itself, and against what it holds: pairs that are not next to each other
    std::vector<std::array<int, 2>> pairs = {{0, 2}, {0, 3}, {1, 3}};
    if (world.holding) { pairs.push_back({0, 4}); pairs.push_back({1, 4}); }
    for (auto& p : pairs) {
        const Capsule &x = C[p[0]], &y = C[p[1]];
        consider(segment_distance(x.a, x.b, y.a, y.b) - x.r - y.r, std::string(link_names[p[0]]) + " and " + link_names[p[1]]);
    }
    return worst;
}

// Is the straight joint-space move from qa to qb free? Check it at points close enough together.
// No point on the arm is further from joint i's axis than the chain from joint i to the tool is
// long, plus the most anything reaches out from the tool point or a link (the thickest radius,
// or the held thing's far end), so a change dq in joint i moves no point more than
// (chain[i] + beyond) |dq|.
// Space the checks so nothing moves more than `step` between two, and every point in between is
// within step / 2 of where a check saw it: so ask each check for step / 2 to spare.
const double chain[6] = {1.05, 0.85, 0.50, 0.35, 0.20, 0.12};
long checks = 0;   // how many poses have been checked, to compare methods

bool pose_free(const Arm& arm, const World& world, const Angles& q, double spare) {
    ++checks;
    return arm.within_limits(q) && clearance(arm, world, q).distance >= spare;
}

bool motion_free(const Arm& arm, const World& world, const Angles& qa, const Angles& qb,
                 double step = 0.01) {
    double beyond = 0.07;
    if (world.holding) beyond = std::max(beyond, std::max(world.held.a.norm(), world.held.b.norm()) + world.held.r);
    double moves = 0;
    for (int i = 0; i < 6; ++i) moves += (chain[i] + beyond) * std::abs(qb[i] - qa[i]);
    int n = std::max(1, int(std::ceil(moves / step)));
    for (int k = 0; k <= n; ++k) {
        Angles q;
        for (int i = 0; i < 6; ++i) q[i] = qa[i] + (qb[i] - qa[i]) * k / n;
        if (!pose_free(arm, world, q, step / 2)) return false;
    }
    return true;
}
```

```cpp file rrt.hpp folded
// RRT-Connect in the arm's six joints, and shortcutting the path it finds. Lesson 14.5's, with
// World in place of a list of boxes.
#pragma once
#include <random>
#include "collide.hpp"

// Random numbers the same on every computer: std::mt19937's numbers are fixed by the C++
// standard, but std::uniform_real_distribution is not (libraries turn them into doubles in
// different ways). So turn them into numbers from 0 up to 1 by hand.
struct Random {
    std::mt19937 engine;
    explicit Random(unsigned seed) : engine(seed) {}
    double uniform() { return engine() / 4294967296.0; }   // 2³²
    int below(int n) { return int(uniform() * n); }
};

double distance(const Angles& a, const Angles& b) {
    double s = 0;
    for (int i = 0; i < 6; ++i) s += (a[i] - b[i]) * (a[i] - b[i]);
    return std::sqrt(s);
}

double path_length(const std::vector<Angles>& path) {
    double L = 0;
    for (std::size_t k = 1; k < path.size(); ++k) L += distance(path[k - 1], path[k]);
    return L;
}

// A tree of poses: each node remembers the node it grew from.
struct Tree {
    std::vector<Angles> q;
    std::vector<int> parent;
    int add(const Angles& p, int from) { q.push_back(p); parent.push_back(from); return int(q.size()) - 1; }
    int nearest(const Angles& p) const {
        int best = 0;
        for (int k = 1; k < int(q.size()); ++k)
            if (distance(q[k], p) < distance(q[best], p)) best = k;
        return best;
    }
    std::vector<Angles> path_to_root(int k) const {
        std::vector<Angles> out;
        for (; k >= 0; k = parent[k]) out.push_back(q[k]);
        return out;
    }
};

struct Planner {
    const Arm& arm;
    const World& world;
    double reach_step = 0.3;   // the longest step a tree grows by, in radians
    int most_samples = 5000;

    // Grow the tree from its nearest node towards p, by one step at most.
    // Returns the new node, or -1 if the step would hit something.
    int extend(Tree& T, const Angles& p) const {
        int k = T.nearest(p);
        double d = distance(T.q[k], p);
        Angles to = p;
        if (d > reach_step)
            for (int i = 0; i < 6; ++i) to[i] = T.q[k][i] + (p[i] - T.q[k][i]) * reach_step / d;
        if (!motion_free(arm, world, T.q[k], to)) return -1;
        return T.add(to, k);
    }

    // RRT-Connect: two trees, one from each end. Each round, one tree grows a step towards a
    // random pose, then the other grows towards that new node, step after step, until it reaches
    // it (the trees have met) or hits something. Then they swap roles.
    std::vector<Angles> plan(const Angles& start, const Angles& goal, Random& rnd, int& samples, int& nodes) const {
        samples = nodes = 0;
        if (!pose_free(arm, world, start, 0.005) || !pose_free(arm, world, goal, 0.005)) return {};   // check the ends first
        Tree a, b;
        a.add(start, -1);
        b.add(goal, -1);
        bool a_is_start = true;
        for (samples = 1; samples <= most_samples; ++samples) {
            Angles p;
            for (int i = 0; i < 6; ++i) p[i] = arm.joint(i).lowest + rnd.uniform() * (arm.joint(i).highest - arm.joint(i).lowest);
            int k = extend(a, p);
            if (k >= 0) {
                int m;
                do m = extend(b, a.q[k]);
                while (m >= 0 && distance(b.q[m], a.q[k]) > 1e-9);
                if (m >= 0) {   // met: join the two paths
                    nodes = int(a.q.size() + b.q.size());
                    auto from_a = a.path_to_root(k), from_b = b.path_to_root(m);
                    std::vector<Angles> path(from_a.rbegin(), from_a.rend());
                    path.insert(path.end(), from_b.begin() + 1, from_b.end());
                    if (!a_is_start) std::reverse(path.begin(), path.end());
                    return path;
                }
            }
            std::swap(a, b);
            a_is_start = !a_is_start;
        }
        nodes = int(a.q.size() + b.q.size());
        return {};
    }
};

// Shortcutting (lesson 12.5's idea, in joints): pick two poses on the path at random; if the
// straight move between them is free, drop everything between.
void shortcut(const Arm& arm, const World& world, std::vector<Angles>& path, Random& rnd, int tries) {
    for (int t = 0; t < tries && path.size() > 2; ++t) {
        int i = rnd.below(int(path.size())), j = rnd.below(int(path.size()));
        if (i > j) std::swap(i, j);
        if (j - i < 2) continue;
        if (motion_free(arm, world, path[i], path[j])) path.erase(path.begin() + i + 1, path.begin() + j);
    }
}
```

```cpp file camera.hpp
// A depth camera over the table, simulated: a ray through every pixel, the distance to the first
// thing it meets, and noise. It gives what a real one gives: a cloud of points, unlabelled.
#pragma once
#include <limits>
#include "rrt.hpp"

// The box to pick up: its centre, its turn about the vertical, and its size (length, width, height).
struct PlacedBox { Eigen::Vector3d centre; double yaw; Eigen::Vector3d size; };

// Normally distributed noise from two uniform numbers (the Box-Muller method), so it is the same
// on every computer: std::normal_distribution, like uniform_real_distribution, is not.
double gaussian(Random& rnd) {
    double u1 = 1.0 - rnd.uniform(), u2 = rnd.uniform();   // u1 in (0, 1], so its log is finite
    return std::sqrt(-2 * std::log(u1)) * std::cos(2 * pi * u2);
}

// How far along the ray o + t d it first meets a box with sides along the axes, or infinity.
// The slab method: between the two planes of each pair of sides, the ray is inside for an
// interval of t; it is inside the box where all three intervals overlap.
double ray_box(const Eigen::Vector3d& o, const Eigen::Vector3d& d, const Eigen::Vector3d& lo, const Eigen::Vector3d& hi) {
    const double none = std::numeric_limits<double>::infinity();
    double enter = 0, leave = none;
    for (int i = 0; i < 3; ++i) {
        if (std::abs(d[i]) < 1e-12) {
            if (o[i] < lo[i] || o[i] > hi[i]) return none;   // parallel to these sides, and outside
            continue;
        }
        double a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i];
        enter = std::max(enter, std::min(a, b));
        leave = std::min(leave, std::max(a, b));
        if (enter > leave) return none;
    }
    return enter;
}

struct DepthCamera {
    Eigen::Vector3d at{0.40, 0.0, 1.0};                  // 1 m above the table, looking straight down
    Eigen::Vector3d right{0, -1, 0}, down{-1, 0, 0}, ahead{0, 0, -1};   // its axes, in the world
    int width = 160, height = 120;                        // pixels
    double focal = 150;                                   // in pixels: a 56° by 44° view
    double noise = 0.002;                                 // m, on each depth

    std::vector<Eigen::Vector3d> capture(const std::vector<Box>& boxes, const PlacedBox& target, Random& rnd) const {
        Eigen::Matrix3d R = Eigen::AngleAxisd(target.yaw, Eigen::Vector3d::UnitZ()).toRotationMatrix();
        std::vector<Eigen::Vector3d> points;
        for (int v = 0; v < height; ++v)
            for (int u = 0; u < width; ++u) {
                // the ray through the pixel's centre; its component along `ahead` is 1, so t is the depth
                Eigen::Vector3d d = ahead + (u + 0.5 - width / 2.0) / focal * right + (v + 0.5 - height / 2.0) / focal * down;
                double t = std::numeric_limits<double>::infinity();
                for (const Box& b : boxes) t = std::min(t, ray_box(at, d, b.lo, b.hi));
                // the target is turned: meet it in its own frame, where its sides are along the axes
                t = std::min(t, ray_box(R.transpose() * (at - target.centre), R.transpose() * d, -target.size / 2, target.size / 2));
                if (t == std::numeric_limits<double>::infinity()) continue;   // nothing there
                points.push_back(at + (t + noise * gaussian(rnd)) * d);
            }
        return points;
    }
};
```

## Finding the table

Most of the points are on the table. To find them, fit a plane; but an ordinary least-squares fit to all the points would be pulled up by the crate's and the box's. **RANSAC**, random sample consensus, ignores what does not fit. Pick three points at random; they define a plane; count how many points lie within a small distance of it (here 6 mm, three times the noise). Do that 100 times and keep the plane with the most. Here 88% of the points are on the table, so a single try picks three table points with a chance of 0.67, and all 100 tries miss with a chance of about 10⁻⁴⁹.

Then fit the plane properly, to just the points that agreed. The least-squares plane through a set of points goes through their mean, square to the direction in which they spread least. That direction is an eigenvector of their **covariance**, the 3 by 3 matrix of how their coordinates vary together. Its eigenvectors point along the directions of most, middle and least spread, and its eigenvalues say how much. This is **principal component analysis** (PCA), and Eigen's `SelfAdjointEigenSolver` does it.

## Grouping what is left

The points more than 1 cm above the table are something else: the crate, the box, and perhaps a stray point or two. To separate them, **cluster** them: two points belong to the same group if a chain of points, each within 1.5 cm of the next, joins them. A breadth-first search (lesson 12.2) through near points finds each group. Finding the points near a point by checking all of them would take a while; instead, the points are put in a grid of 1.5 cm cells (an `unordered_map` from a cell's three numbers to the points in it), and a point's neighbours can only be in its own cell or the 26 around it.

A group is the box if it is less than 15 cm tall and 20 cm long. Groups of fewer than 20 points are taken to be noise.

## Measuring the box

From above, the camera sees mostly the box's top face. The program takes the group's points within 15 mm of its highest point, and finds, with PCA again, the direction in which they spread most: the box's length. In two dimensions there is a formula: with the covariance `[[a, b], [b, c]]`, that direction is at the angle `atan2(2b, a − c) / 2`. Across it is the width. The box's length and width are how far its points reach along the two directions, its centre is midway, and its height is the top face's height above the table.

A box turned by 180° looks the same, so the angle is kept within ±90°.

```cpp file perceive.hpp
// From a cloud of points to a box: find the table, take it away, group what is left, and measure
// the group that is the right size.
#pragma once
#include <unordered_map>
#include "camera.hpp"

// A plane: the points p with normal · p = offset.
struct Plane { Eigen::Vector3d normal; double offset; };

// The plane through a set of points by least squares: through their mean, square to the
// direction in which they spread least (the eigenvector of their covariance with the smallest
// eigenvalue; Eigen gives them smallest first).
Plane fit_plane(const std::vector<Eigen::Vector3d>& P) {
    Eigen::Vector3d mean = Eigen::Vector3d::Zero();
    for (auto& p : P) mean += p;
    mean /= double(P.size());
    Eigen::Matrix3d cov = Eigen::Matrix3d::Zero();
    for (auto& p : P) cov += (p - mean) * (p - mean).transpose();
    Eigen::Vector3d n = Eigen::SelfAdjointEigenSolver<Eigen::Matrix3d>(cov).eigenvectors().col(0);
    if (n.z() < 0) n = -n;   // pointing up
    return {n, n.dot(mean)};
}

// RANSAC (random sample consensus): try planes through three random points, keep the one most
// points lie within `within` of, then fit it again to all of those points.
Plane find_table(const std::vector<Eigen::Vector3d>& P, Random& rnd, double within, int& count) {
    int best = -1;
    Plane plane{Eigen::Vector3d::UnitZ(), 0};
    for (int k = 0; k < 100; ++k) {
        int i = rnd.below(int(P.size())), j = rnd.below(int(P.size())), l = rnd.below(int(P.size()));
        Eigen::Vector3d n = (P[j] - P[i]).cross(P[l] - P[i]);
        if (n.norm() < 1e-9) continue;   // the same point twice, or three in a line
        n.normalize();
        int c = 0;
        for (auto& p : P) c += std::abs(n.dot(p - P[i])) < within;
        if (c > best) { best = c; plane = {n, n.dot(P[i])}; }
    }
    std::vector<Eigen::Vector3d> on;
    for (auto& p : P) if (std::abs(plane.normal.dot(p) - plane.offset) < within) on.push_back(p);
    count = int(on.size());
    return fit_plane(on);
}

// Group points into clusters: two points are in the same cluster if a chain of points, each
// within `gap` of the next, joins them. A grid of cells `gap` wide finds the near ones quickly:
// a point's neighbours are all in its own cell or the 26 around it.
std::vector<std::vector<int>> clusters(const std::vector<Eigen::Vector3d>& P, double gap) {
    auto key = [&](int x, int y, int z) { return (long long)(x + 1000) * 4000000 + (long long)(y + 1000) * 2000 + (z + 1000); };
    auto cell = [&](const Eigen::Vector3d& p, int k) { return int(std::floor(p[k] / gap)); };
    std::unordered_map<long long, std::vector<int>> grid;
    for (int i = 0; i < int(P.size()); ++i) grid[key(cell(P[i], 0), cell(P[i], 1), cell(P[i], 2))].push_back(i);
    std::vector<char> seen(P.size(), 0);
    std::vector<std::vector<int>> out;
    for (int i = 0; i < int(P.size()); ++i) {
        if (seen[i]) continue;
        std::vector<int> group{i};   // a breadth-first search (lesson 12.2) through near points
        seen[i] = 1;
        for (std::size_t k = 0; k < group.size(); ++k) {
            const Eigen::Vector3d& p = P[group[k]];
            for (int dx = -1; dx <= 1; ++dx)
                for (int dy = -1; dy <= 1; ++dy)
                    for (int dz = -1; dz <= 1; ++dz) {
                        auto it = grid.find(key(cell(p, 0) + dx, cell(p, 1) + dy, cell(p, 2) + dz));
                        if (it == grid.end()) continue;
                        for (int j : it->second)
                            if (!seen[j] && (P[j] - p).norm() < gap) { seen[j] = 1; group.push_back(j); }
                    }
        }
        out.push_back(group);
    }
    return out;
}

// A box seen from above: the points of its top face, and principal component analysis of where
// they are. The direction they spread most is the box's length; across it, its width.
struct SeenBox { Eigen::Vector3d centre; double yaw, length, width, height; };

SeenBox measure_box(const std::vector<Eigen::Vector3d>& P, const std::vector<int>& group, const Plane& table) {
    double top = -1e9;
    for (int i : group) top = std::max(top, P[i].z());
    std::vector<Eigen::Vector2d> face;   // within 15 mm of the highest point: the top face
    double z = 0;
    for (int i : group)
        if (P[i].z() > top - 0.015) { face.push_back(P[i].head<2>()); z += P[i].z(); }
    z /= double(face.size());
    Eigen::Vector2d mean = Eigen::Vector2d::Zero();
    for (auto& f : face) mean += f;
    mean /= double(face.size());
    // For two dimensions the direction of most spread has a formula: with the covariance
    // [[a, b], [b, c]], it is at the angle atan2(2b, a − c) / 2.
    double a = 0, b = 0, c = 0;
    for (auto& f : face) { Eigen::Vector2d r = f - mean; a += r.x() * r.x(); b += r.x() * r.y(); c += r.y() * r.y(); }
    double angle = std::atan2(2 * b, a - c) / 2;   // within ±90°: a box turned by 180° is the same box
    Eigen::Vector2d along(std::cos(angle), std::sin(angle));
    Eigen::Vector2d across(-along.y(), along.x());
    double lo1 = 1e9, hi1 = -1e9, lo2 = 1e9, hi2 = -1e9;
    for (auto& f : face) {
        lo1 = std::min(lo1, along.dot(f)); hi1 = std::max(hi1, along.dot(f));
        lo2 = std::min(lo2, across.dot(f)); hi2 = std::max(hi2, across.dot(f));
    }
    double height = z - table.offset;   // the table is level, so its offset is its height
    Eigen::Vector2d middle = (lo1 + hi1) / 2 * along + (lo2 + hi2) / 2 * across;
    return {{middle.x(), middle.y(), table.offset + height / 2}, angle, hi1 - lo1, hi2 - lo2, height};
}
```

## A grasp

The gripper has two fingers that close along the tool's y axis. To hold the box across its width, the gripper points straight down with its x axis along the box's length; its y axis is then across the box. The tool point goes 12 mm below the box's top: the gripper's capsule reaches 4 cm below the tool point, and much lower it would touch the table.

Two fingers are symmetric: turned half a turn, the gripper makes the same grasp. That matters here. For the main run's box, turned 30°, the flange would have to turn to beyond its 180° limit, and IK fails; turned half a turn more, the flange needs only 8.3°. So `reach_down` tries both and keeps the one the arm reaches sooner.

## Plan before moving

The **plan grasp** step finds all four poses of the task before the arm moves at all: above the box (12 cm up), at the box, above the mark and at the mark, each by IK from the one before, and each checked for clearance. If the box is out of reach, or the grasp would hit something, the program says so while the arm is still at home (task 2). A robot that discovers halfway that it cannot finish has a box in its hand and nowhere to put it.

Then each step plans its own motion from where the arm is:

- **approach**: a joint-space move from home to above the box, straight if `motion_free` says so, otherwise RRT-Connect with shortcutting (lesson 14.5);
- **descend**, **lift**, **lower** and **retreat**: straight lines of the tool (lesson 14.3), with IK every centimetre and every step checked, at most 0.1 m/s;
- **close**: from here until **open**, the box is part of the arm, a capsule along its length with a radius that covers its width and height, sized from what the camera saw;
- **carry**: a joint-space move from above the box to above the mark, the box held, nothing allowed to touch.

Joint moves are timed as in lesson 14.3: rest to rest, the joint with most to turn at 1 rad/s and 2 rad/s². The gripper takes half a second to close or open.

The simulation also keeps the real box. When the gripper closes, the program records where the real box is relative to the gripper (if the tool point is not inside the real box, the fingers have closed on nothing, which a real gripper notices because they close all the way: task 4). From then on the real box moves with the gripper until it is let go, so the run ends by saying where the box really is.

```cpp file pick.cpp
// Project: find a box with the camera, pick it up, carry it over the crate and put it down.
#include <cstdio>
#include "ik.hpp"
#include "perceive.hpp"
#include "profiles.hpp"

// Where the box really is (the program only learns it through the camera), and where it must go.
const PlacedBox real_box{{0.20, 0.16, 0.03}, 30 * deg, {0.10, 0.05, 0.06}};
const double place_x = 0.45, place_y = -0.32, place_yaw = 90 * deg;
const double camera_noise = 0.002;   // m

// A motion: poses to pass through, and how long it takes.
struct Motion { std::vector<Angles> poses; double seconds = 0; std::string how; };

// Rest to rest between two poses, the joint with the most to do at 1 rad/s and 2 rad/s² (14.3).
double joint_seconds(const Angles& a, const Angles& b) {
    double most = 0;
    for (int i = 0; i < 6; ++i) most = std::max(most, std::abs(b[i] - a[i]));
    return most < 1e-12 ? 0 : Trapezoid(most, 1.0, 2.0).T;
}

// The tool along a straight line (lesson 14.3): IK every centimetre from the pose before, each
// step checked as a motion. 0.1 m/s at most, 0.2 m/s² to start and stop.
bool line_move(const Arm& arm, const World& world, const Angles& from, const Eigen::Isometry3d& to,
               Motion& m, std::string& why) {
    Eigen::Isometry3d A = arm.tool(from);
    Eigen::Vector3d d = to.translation() - A.translation();
    Eigen::Quaterniond ra(A.rotation()), rb(to.rotation());
    int n = std::max(1, int(std::ceil(d.norm() / 0.01 - 1e-3)));   // IK stops within 1e-6 m: 0.1200001 m is 12 steps
    m.poses = {from};
    for (int k = 1; k <= n; ++k) {
        Eigen::Isometry3d want = Eigen::Isometry3d::Identity();
        want.translation() = A.translation() + d * k / double(n);
        want.linear() = ra.slerp(k / double(n), rb).toRotationMatrix();
        IkResult r = solve_ik(arm, want, m.poses.back(), 0.05);
        if (!r.reached) { why = "IK fails along the line"; return false; }
        if (!motion_free(arm, world, m.poses.back(), r.q)) { why = "the line hits " + clearance(arm, world, r.q).what; return false; }
        m.poses.push_back(r.q);
    }
    m.seconds = Trapezoid(d.norm(), 0.10, 0.20).T;
    m.how = "straight line, " + std::to_string(n) + " IK solutions";
    return true;
}

// Between two poses in joint space: straight if that is free, otherwise RRT-Connect (14.5).
bool joint_move(const Arm& arm, const World& world, const Angles& from, const Angles& to,
                Motion& m, std::string& why) {
    if (motion_free(arm, world, from, to)) {
        m.poses = {from, to};
        m.how = "straight in joint space";
    } else {
        Planner planner{arm, world};
        Random rnd(1);
        int samples = 0, nodes = 0;
        m.poses = planner.plan(from, to, rnd, samples, nodes);
        if (m.poses.empty()) { why = samples ? "no path found" : "the start or the goal is not free"; return false; }
        shortcut(arm, world, m.poses, rnd, 100);
        m.how = "RRT-Connect, " + std::to_string(m.poses.size() - 1) + " pieces";
    }
    m.seconds = 0;
    for (std::size_t k = 1; k < m.poses.size(); ++k) m.seconds += joint_seconds(m.poses[k - 1], m.poses[k]);
    return true;
}

// The tool pointing straight down at (x, y, z), its x axis turned to `yaw`: the fingers, which
// close along the tool's y axis, then close across that direction.
Eigen::Isometry3d gripper_down(double x, double y, double z, double yaw) {
    Eigen::Matrix3d R;
    R.col(0) << std::cos(yaw), std::sin(yaw), 0;
    R.col(1) << std::sin(yaw), -std::cos(yaw), 0;
    R.col(2) << 0, 0, -1;
    Eigen::Isometry3d T = Eigen::Isometry3d::Identity();
    T.linear() = R;
    T.translation() << x, y, z;
    return T;
}

// IK for the gripper pointing down. Two fingers are symmetric: turned half a turn, the grasp is the
// same. So try both, and keep the one the arm gets to soonest from `from`.
bool reach_down(const Arm& arm, double x, double y, double z, double yaw, const Angles& from, Angles& out) {
    bool found = false;
    for (double turn : {0.0, pi}) {
        IkResult r = solve_ik(arm, gripper_down(x, y, z, yaw + turn), from, 0.05);
        if (r.reached && (!found || joint_seconds(from, r.q) < joint_seconds(from, out))) { out = r.q; found = true; }
    }
    return found;
}

enum class Step { Look, Find, PlanGrasp, Approach, Descend, Close, Lift, Carry, Lower, Open, Retreat, Done, Failed };
const char* const step_names[] = {"look", "find", "plan grasp", "approach", "descend", "close", "lift",
                                  "carry", "lower", "open", "retreat", "done", "failed"};

int main() {
    Arm arm;
    World world{{{"table", {-0.30, -0.55, -0.04}, {1.00, 0.55, 0.0}}, {"crate", {0.30, -0.20, 0.0}, {0.42, 0.20, 0.30}}}};
    DepthCamera camera;
    camera.noise = camera_noise;
    Random rnd(1);

    Angles q = {0, -10 * deg, 130 * deg, 0, 60 * deg, 0};   // home: high, the gripper pointing down
    std::vector<Eigen::Vector3d> points;
    Plane table{};
    SeenBox box{};
    Angles above_box{}, at_box{}, above_place{}, at_place{};
    Eigen::Isometry3d box_in_hand = Eigen::Isometry3d::Identity(), box_at = Eigen::Isometry3d::Identity();
    double grip_depth = 0.012;   // the tool point this far below the box's top
    double clock = 0;
    std::string why;

    Step step = Step::Look;
    while (step != Step::Done && step != Step::Failed) {
        Motion m;
        Step next = Step::Failed;
        switch (step) {
        case Step::Look:
            points = camera.capture(world.boxes, real_box, rnd);
            std::printf("look: %zu points\n", points.size());
            next = Step::Find;
            break;

        case Step::Find: {
            int on = 0;
            table = find_table(points, rnd, 3 * camera.noise, on);
            std::vector<Eigen::Vector3d> above;
            for (auto& p : points) if (table.normal.dot(p) - table.offset > 0.01) above.push_back(p);
            auto groups = clusters(above, 0.015);
            std::printf("find: the table at %.3f m (%d points); above it, %zu groups\n", table.offset, on, groups.size());
            int found = -1;
            for (std::size_t g = 0; g < groups.size(); ++g) {
                if (groups[g].size() < 20) continue;   // a few stray points: noise
                SeenBox b = measure_box(above, groups[g], table);
                bool fits = b.height < 0.15 && b.length < 0.20;
                std::printf("  %4zu points, %.3f m tall, %.3f by %.3f m: %s\n", groups[g].size(), b.height, b.length, b.width,
                            fits ? "the box" : "too big to pick");
                if (fits && found < 0) { found = int(g); box = b; }
            }
            if (found < 0) { why = "no box found"; break; }
            Eigen::Vector2d off = box.centre.head<2>() - real_box.centre.head<2>();
            std::printf("  seen at (%.3f, %.3f), yaw %.1f deg, %.3f x %.3f x %.3f m; %.1f mm and %.1f deg from where it is\n",
                        box.centre.x(), box.centre.y(), box.yaw / deg, box.length, box.width, box.height,
                        off.norm() * 1000, std::remainder(box.yaw - real_box.yaw, pi) / deg);
            next = Step::PlanGrasp;
            break;
        }

        case Step::PlanGrasp: {   // every pose of the task, before moving at all
            if (box.width > 0.07) { why = "the box is wider than the gripper opens"; break; }
            double grip_z = table.offset + box.height - grip_depth;
            double place_z = table.offset + 0.005 + box.height - grip_depth;   // the box 5 mm above the table
            struct Goal { const char* name; double x, y, z, yaw; Angles* q; };
            Goal goals[4] = {{"above the box", box.centre.x(), box.centre.y(), grip_z + 0.12, box.yaw, &above_box},
                             {"at the box", box.centre.x(), box.centre.y(), grip_z, box.yaw, &at_box},
                             {"above the place", place_x, place_y, place_z + 0.12, place_yaw, &above_place},
                             {"at the place", place_x, place_y, place_z, place_yaw, &at_place}};
            Angles from = q;
            bool ok = true;
            for (Goal& g : goals) {
                if (!reach_down(arm, g.x, g.y, g.z, g.yaw, from, *g.q)) { why = std::string("cannot reach ") + g.name; ok = false; break; }
                Clearance c = clearance(arm, world, *g.q);
                if (c.distance < 0.005) { why = std::string(g.name) + ", the " + c.what + " touch"; ok = false; break; }
                from = *g.q;
            }
            if (!ok) break;
            std::printf("plan grasp: all four poses reached and clear\n");
            next = Step::Approach;
            break;
        }

        case Step::Approach:
            if (joint_move(arm, world, q, above_box, m, why)) next = Step::Descend;
            break;
        case Step::Descend:
            if (line_move(arm, world, q, arm.tool(at_box), m, why)) next = Step::Close;
            break;
        case Step::Close: {   // hold the box: from now on it is part of the arm, as a capsule
            double r = std::sqrt(box.width * box.width + box.height * box.height) / 2;
            double down = box.height / 2 - grip_depth;   // the box's centre, below the tool point
            world.holding = true;
            world.held = {{-box.length / 2, 0, down}, {box.length / 2, 0, down}, r};
            world.held_may_touch_table = true;
            Eigen::Isometry3d real = Eigen::Isometry3d::Identity();   // where the box really is
            real.translation() = real_box.centre;
            real.linear() = Eigen::AngleAxisd(real_box.yaw, Eigen::Vector3d::UnitZ()).toRotationMatrix();
            box_in_hand = arm.tool(q).inverse() * real;   // it moves with the gripper now
            // A real gripper knows if its fingers met nothing: they close all the way. Here, the
            // tool point must really be inside the box.
            Eigen::Vector3d inside = box_in_hand.inverse().translation();   // the tool point, in the box's frame
            if ((inside.cwiseAbs() - real_box.size / 2).maxCoeff() > 0) { why = "the fingers closed on nothing"; world.holding = false; break; }
            m.poses = {q};
            m.seconds = 0.5;
            m.how = "fingers closed";
            next = Step::Lift;
            break;
        }
        case Step::Lift:
            if (line_move(arm, world, q, arm.tool(above_box), m, why)) next = Step::Carry;
            break;
        case Step::Carry:
            world.held_may_touch_table = false;
            if (joint_move(arm, world, q, above_place, m, why)) next = Step::Lower;
            break;
        case Step::Lower:
            world.held_may_touch_table = true;
            if (line_move(arm, world, q, arm.tool(at_place), m, why)) next = Step::Open;
            break;
        case Step::Open:
            box_at = arm.tool(q) * box_in_hand;   // it drops the last 5 mm, and stays
            world.holding = false;
            m.poses = {q};
            m.seconds = 0.5;
            m.how = "fingers opened";
            next = Step::Retreat;
            break;
        case Step::Retreat:
            if (line_move(arm, world, q, arm.tool(above_place), m, why)) next = Step::Done;
            break;
        default:
            break;
        }
        if (next != Step::Failed && !m.poses.empty()) {   // carry the motion out
            q = m.poses.back();
            clock += m.seconds;
            std::printf("%-11s %-30s %5.2f s\n", step_names[int(step)], m.how.c_str(), m.seconds);
        }
        if (next == Step::Failed) std::printf("failed at \"%s\": %s\n", step_names[int(step)], why.c_str());
        step = next;
    }
    if (step == Step::Done) {
        Eigen::Vector2d off = box_at.translation().head<2>() - Eigen::Vector2d(place_x, place_y);
        double yaw = std::atan2(box_at.linear()(1, 0), box_at.linear()(0, 0));
        std::printf("done in %.2f s: the box is at (%.3f, %.3f), yaw %.1f deg, %.1f mm and %.1f deg from where it should be\n",
                    clock, box_at.translation().x(), box_at.translation().y(), yaw / deg, off.norm() * 1000, std::remainder(yaw - place_yaw, pi) / deg);   // a box turned 180° is the same
    }
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 pick.cpp -o pick
./pick
```

```output
look: 19200 points
find: the table at 0.000 m (16831 points); above it, 5 groups
  2150 points, 0.300 m tall, 0.399 by 0.113 m: too big to pick
   153 points, 0.060 m tall, 0.100 by 0.050 m: the box
  seen at (0.200, 0.160), yaw 30.3 deg, 0.100 x 0.050 x 0.060 m; 0.3 mm and 0.3 deg from where it is
plan grasp: all four poses reached and clear
approach    straight in joint space         1.17 s
descend     straight line, 12 IK solutions  1.70 s
close       fingers closed                  0.50 s
lift        straight line, 12 IK solutions  1.70 s
carry       RRT-Connect, 4 pieces           4.39 s
lower       straight line, 12 IK solutions  1.70 s
open        fingers opened                  0.50 s
retreat     straight line, 12 IK solutions  1.70 s
done in 13.37 s: the box is at (0.450, -0.320), yaw -90.3 deg, 0.3 mm and -0.3 deg from where it should be
```

## What happened

The camera gave 19 200 points, one for every pixel. RANSAC put 16 831 of them on the table, whose plane it found at height 0.000 m. Above the table were five groups: the crate (2150 points, 0.300 m tall, too big), the box (153 points), and three stray points. The box was seen at (0.200, 0.160), turned 30.3°, 0.100 by 0.050 by 0.060 m: 0.3 mm and 0.3° from where it really is. Averaging is why that is better than the 2 mm noise and the almost 7 mm between pixels on the table: 153 points, each a little wrong, give a mean and a spread much less wrong.

All four poses were reachable and clear. The approach was a straight joint-space move; the carry was not, since the straight move would take the box through the crate, so RRT-Connect found a way in 4 pieces after shortcutting. The whole task took 13.37 s, and the box ended 0.3 mm and 0.3° from the mark (its yaw prints as −90.3°: the same as 90°, for a box). The error at the mark is the error of the measurement: the arm put the box exactly where it meant to, and where it meant to was where it thought the box was.

::: scene pick
:::

The demo replays this run and three others from the program: the box turned −60°, the box against the crate, and the box out of reach (tasks 1 to 3). It shows the camera's points first, coloured by what they were found to be, then the arm carrying out the steps.

## In ROS 2 and MoveIt

Each part of this program has a counterpart that real systems use:

- **The camera.** A depth camera's driver publishes a depth image and a `sensor_msgs/msg/PointCloud2` on topics (lesson 13.1). MoveIt can also build an occupancy map from the cloud, leaving out the points on the robot itself.
- **Finding the table and the box.** The Point Cloud Library (PCL) has RANSAC plane segmentation and Euclidean cluster extraction: the same methods as `find_table` and `clusters`.
- **The box in the world.** The box is added to MoveIt's planning scene as a collision object. Grasping it **attaches** it to the gripper, with a list of links it is allowed to touch: `World::holding` and `held_may_touch_table`.
- **The grasp and the task.** The MoveIt Task Constructor describes a pick and place as stages (approach, grasp, lift, carry, place, retreat), and plans them all before any is carried out, as **plan grasp** does here.
- **The motions.** OMPL for the free moves (lesson 14.5), `computeCartesianPath` for the straight lines, time-optimal parameterisation for the timing (lesson 14.3), joint_trajectory_controller to run them (lesson 14.3), and a gripper controller for the fingers.

::: warn Common mistakes at this stage
- **Fitting the table to all the points.** The objects on it pull a least-squares plane up; find it with RANSAC first.
- **Trusting what the camera cannot see.** The far side and the hidden parts of an object are guesses.
- **Ignoring the gripper's symmetry.** Half the grasps fail IK for no good reason.
- **Planning as you go.** Find every pose first, so a task that cannot finish never starts.
- **Forgetting the held object.** Once it is gripped it is part of the arm, and the motion checks must include it.
- **Thresholds that ignore the noise.** "1 cm above the table" means nothing to a camera with 1 cm of noise (task 4).
:::

## Tasks

::: task 2 Turned the other way
Turn the box to −60°. What changes?

::: solution
The box is seen 1.1° off (−58.9°), from 141 points. The approach takes 1.94 s instead of 1.17 s: the base turns to face the box in both runs (38.6° and 38.7°), but the flange must now turn 82.4° (the other grasp would need 97.6°) instead of 8.3°, and at 1 rad/s and 2 rad/s² that takes 1.94 s. The carry needs 3 pieces, 3.86 s. Done in 13.60 s, the box 0.2 mm and 1.1° from the mark.
:::
:::

::: task 3 Out of reach
Put the box at (0.70, 0.30).

::: solution
The box is seen 0.6 mm and 0.6° off, but the program stops at **plan grasp**: "cannot reach above the box", with the arm still at home. The box is 0.76 m from the base; with the gripper pointing down, the wrist must be 0.20 m above the tool point, and from the shoulder that is further than the upper arm and forearm together, 0.65 m. Planning every pose first is what makes it stop before moving.
:::
:::

::: task 4 Hidden by the crate
Put the box at (0.25, 0.05), turned 0°, right against the crate.

::: solution
Only 88 points are found, and the box is seen as 0.063 by 0.044 m, its centre 16.3 mm off. The camera, at x = 0.40, sees the box's far end only along rays that pass through the crate, so that part of the box is hidden: the camera cannot see behind things. The grasp is planned and carried out, but the lift fails: "the line hits held box and crate". Real fixes: look from another place (a camera on the arm), push the box away from the crate first, or know the box's size from a list of the objects expected.
:::
:::

::: task 4 A noisier camera
Make the camera's noise 1 cm. What goes wrong, and what fixes it?

::: solution
At 5 mm everything still works (seen 0.9 mm and 2.1° off; done in 13.82 s). At 1 cm, the table's noise puts many table points more than 1 cm above it, and they form small groups of 20 or more points: the first of them passes as the box, at (0.738, −0.249), and "cannot reach above the box". Cutting at 4σ above the table, 4 cm, and ignoring groups under 50 points finds the real box, but measures it 0.074 m tall: the top face is taken from the highest point, and the highest of many noisy points is far above the true top. The gripper closes 2 mm above the real box: "the fingers closed on nothing". Taking the top face around the median height of the group, within 3 cm of it, measures 0.060 m: the box is seen 0.8 mm and 1.7° off, and placed in 13.37 s, 0.8 mm and 1.7° from the mark. Every threshold in a perception program depends on the noise; the median, unlike the highest point, is hardly moved by it.
:::
:::

## Part 14 in one paragraph

An arm is a chain of joints, each a fixed offset and a turn, and forward kinematics multiplies them (14.1). Inverse kinematics runs that backwards by small steps with the Jacobian, damped near singularities (14.2). A trajectory gives every joint a smooth, timed path within its limits (14.3). Each joint's motor holds it there against gravity, best with the arm's weight fed forward (14.4). Before any motion, the arm's shape is checked against the world at points close enough together to be sure, and planners find a way when the straight one is blocked (14.5). And a task joins them: see, measure, grasp, plan everything, then move, and say why if it cannot (14.6). Part 15 turns from arms to robots that must keep their balance, and to controllers found by learning.

## Check yourself

::: check
Q: Why find the table with RANSAC instead of least squares on all the points?
* The points on objects would pull a least-squares plane towards them; RANSAC keeps only the points that agree
- RANSAC is always more accurate
- Least squares cannot fit planes
Why: Least squares is used afterwards, on the table's points only.

Q: What does PCA of the box's top-face points give?
* The direction in which they spread most, the box's length, and across it, its width
- The box's colour
- Its height
Why: The eigenvector of the covariance with the largest eigenvalue.

Q: Why try a grasp turned half a turn as well?
* A two-finger grasp is the same turned 180°, and one of the two may be beyond a joint's limit
- To grip harder
- To check the camera
Why: Here the first needed the flange past 180°; the second, 8.3°.

Q: Why plan all four poses before moving?
* So that a task that cannot be finished is refused before the arm moves, not halfway with a box in the gripper
- It is faster to compute
- IK needs all four at once
Why: The box out of reach was refused at home.

Q: Why was the box placed 0.3 mm from the mark?
* That was the camera's error in measuring it: the arm put it exactly where it believed it to be
- The arm's joints are 0.3 mm loose
- The trajectory was too fast
Why: In this simulation the arm is perfect; the measurement is not.
:::

## Key terms

| Term | Meaning |
|---|---|
| Depth camera | A camera that measures how far away each pixel's point is. |
| Point cloud | The points a depth camera's pixels give. |
| Pinhole model | A camera as a point that every pixel's ray passes through; the focal length, in pixels, sets how far the rays spread. |
| Slab method | Finding where a ray meets a box from the intervals between its pairs of sides. |
| Box-Muller method | Turning two uniform random numbers into a normally distributed one. |
| RANSAC | Fitting a model to random small samples and keeping the one most points agree with. |
| Covariance | How a set of points' coordinates vary together, as a matrix. |
| Principal component analysis (PCA) | Finding the directions of most and least spread from the covariance's eigenvectors. |
| Clustering | Grouping points that are near each other into objects. |
| Occlusion | Something hidden from the camera behind something else. |
| Grasp | Where and how the gripper holds an object. |
| Attached object | An object held by the arm, checked for collisions as part of it. |
| MoveIt Task Constructor | MoveIt's way of describing and planning a task as stages. |

