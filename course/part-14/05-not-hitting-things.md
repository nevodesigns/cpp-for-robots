title: Not hitting things
minutes: 90
robot: The arm can find the joint angles for a pose (lesson 14.2), time a move (14.3) and drive its joints there (14.4). None of that stops it sweeping its forearm through whatever is in the way. Before an arm moves, something must check that no part of it, at no moment of the move, touches the table, the things on it, or the arm itself. This lesson gives the arm a body that can be checked, checks whole motions so that nothing slips between the checks, and plans a way over a crate: first in a slice of the arm's joint space with A*, then in all six joints with RRT-Connect, and then with OMPL, the planning library MoveIt uses.
can:
  - model an arm's links as capsules, and work out their distance from boxes and from each other
  - check a whole motion, with checks close enough together to prove nothing is missed between them
  - say what configuration space is, and draw a slice of it
  - plan in a slice with A*, and say why grids are hopeless in six joints
  - plan with RRT-Connect, with random numbers that are the same on every computer, and shorten its path by shortcutting
  - plug your own collision checks into OMPL, and say what MoveIt adds around it
---

## Before you start

::: check
Q: In lesson 12.3, what does A* add to Dijkstra's search?
* An estimate of the distance still to go, so it searches towards the goal first
- A limit on how far it searches
- Random choices
Why: The same search works on any grid, including one whose cells are joint angles.

Q: In lesson 12.5, what did shortcutting do to a path?
* Joined two points on it directly whenever the straight line between them was free, dropping the points between
- Made it smoother by averaging
- Moved it away from walls
Why: This lesson does the same, with poses of the arm instead of points on a map.

Q: In lesson 8.4, a two-link arm could reach most points in two ways. What does that say about planning?
* The same tool position can be reached by poses far apart, and the arm must move between them without hitting anything
- Only one of the two can ever be used
- Planning is only needed for the tool
Why: Lesson 8.4 promised that arm motions would be checked for collisions; this is that lesson.
:::

## A body the arm can check

A collision check asks, for one pose of the arm, whether any part of it overlaps anything else. Real arms describe their links for this with simple shapes or with meshes, in the URDF's `<collision>` elements, often simpler than the `<visual>` ones that are drawn. This lesson uses the simplest shape that fits a link well: a **capsule**, every point within a radius `r` of a line segment, like a sausage. To find how far a capsule is from anything, find how far its segment is, and take off `r`. The arm is four capsules:

- the **base column**, from the table to the shoulder, radius 7 cm;
- the **upper arm**, from the shoulder to the elbow, 5 cm;
- the **forearm**, from the elbow to the wrist, 4.5 cm;
- the **gripper**, from the wrist to the tool point, 4 cm.

The world is two boxes with their sides along the axes: the **table**, its top at `z = 0`, and a **crate** 12 cm deep, 40 cm wide and 30 cm tall, its near side 30 cm in front of the base. The arm must take the gripper from beside the crate on the near side to beside it on the far side, keeping clear of everything by at least 5 mm. (A real system would pad more: the shapes only approximate the arm, and the world is only known as well as the sensors saw it.)

Three distances do all the work:

- **A point to a box.** Clamp each coordinate of the point into the box's range: that is the box's nearest point. The distance to it is the answer; inside the box, it is zero.
- **A segment to a box.** Along a segment, the distance to a box goes down, then up: it has a single valley, because a box is **convex** (any straight line between two of its points stays inside it). So a **ternary search** finds the lowest point: look at two points, a third and two thirds of the way along; the lowest point cannot be in the third beyond the higher one, so drop that third, and repeat. After 60 rounds the interval left is (2/3)⁶⁰, about 3 × 10⁻¹¹, of the segment's length.
- **A segment to a segment.** The closest points are at `s` along one and `t` along the other, and the squared distance between `p₁ + s d₁` and `p₂ + t d₂` is a quadratic in `s` and `t`. Setting its derivatives to zero gives two equations, a small least-squares problem (lesson 7.6), solved directly. If the answer falls off an end, clamp it to the end and solve again for the other.

The arm is checked against the boxes (the base column never moves, so only the other three), and against itself: links that are next to each other always touch at their joint, so only the pairs that are not are checked, the column against the forearm and the gripper, and the upper arm against the gripper. (MoveIt's configuration lists the same thing, the pairs never to check, in a file called the SRDF.)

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

```cpp file collide.hpp
// What the arm can hit: its links as capsules, the world as boxes, and the distances between them.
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

const char* const link_names[4] = {"base column", "upper arm", "forearm", "gripper"};

// The arm's four capsules, from its frames: the column up to the shoulder, the upper arm to the
// elbow, the forearm to the wrist, and the wrist, flange and gripper to the tool point.
std::array<Capsule, 4> arm_capsules(const Arm& arm, const Angles& q) {
    auto F = arm.frames(q);
    return {{{Eigen::Vector3d::Zero(), F[1].translation(), 0.07},
             {F[1].translation(), F[2].translation(), 0.05},
             {F[2].translation(), F[4].translation(), 0.045},
             {F[4].translation(), F[6].translation(), 0.04}}};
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

Clearance clearance(const Arm& arm, const std::vector<Box>& world, const Angles& q) {
    auto C = arm_capsules(arm, q);
    Clearance worst{1e9, ""};
    auto consider = [&](double d, const std::string& what) { if (d < worst.distance) worst = {d, what}; };
    // the moving links against the world (the column stands still, on the table)
    for (int i = 1; i < 4; ++i)
        for (const Box& box : world)
            consider(segment_box_distance(C[i].a, C[i].b, box) - C[i].r, std::string(link_names[i]) + " and " + box.name);
    // the arm against itself: links that are not next to each other
    const int pairs[3][2] = {{0, 2}, {0, 3}, {1, 3}};
    for (auto& p : pairs) {
        const Capsule &x = C[p[0]], &y = C[p[1]];
        consider(segment_distance(x.a, x.b, y.a, y.b) - x.r - y.r, std::string(link_names[p[0]]) + " and " + link_names[p[1]]);
    }
    return worst;
}

// Is the straight joint-space move from qa to qb free? Check it at points close enough together.
// No point on the arm is further from joint i's axis than the chain from joint i to the tool is
// long, plus the thickest capsule's radius, so a change dq in joint i moves no point more than
// reach[i] |dq|. Space the checks so nothing moves more than `step` between two, and every point
// in between is within step / 2 of where a check saw it: so ask each check for step / 2 to spare.
const double reach[6] = {1.05 + 0.07, 0.85 + 0.07, 0.50 + 0.07, 0.35 + 0.07, 0.20 + 0.07, 0.12 + 0.07};
long checks = 0;   // how many poses have been checked, to compare methods

bool pose_free(const Arm& arm, const std::vector<Box>& world, const Angles& q, double spare) {
    ++checks;
    return arm.within_limits(q) && clearance(arm, world, q).distance >= spare;
}

bool motion_free(const Arm& arm, const std::vector<Box>& world, const Angles& qa, const Angles& qb,
                 double step = 0.01) {
    double moves = 0;
    for (int i = 0; i < 6; ++i) moves += reach[i] * std::abs(qb[i] - qa[i]);
    int n = std::max(1, int(std::ceil(moves / step)));
    for (int k = 0; k <= n; ++k) {
        Angles q;
        for (int i = 0; i < 6; ++i) q[i] = qa[i] + (qb[i] - qa[i]) * k / n;
        if (!pose_free(arm, world, q, step / 2)) return false;
    }
    return true;
}
```

## Checking a motion, not just its ends

A move whose start and end are both free can hit something in between. The program below finds that the straight move in joint space, from the start pose to the goal, hits the crate a tenth of the way along. So a motion is checked at points along it. But how close together must they be? Too far apart, and a thin obstacle fits between two checks.

There is an answer that can be proved. When joint `i` turns by `Δqᵢ`, a point at distance `d` from its axis moves at most `d |Δqᵢ|`. No point of the arm beyond joint `i` is further from its axis than the chain from that joint to the tool point is long, plus the thickest capsule's radius: call that `reachᵢ`. So when all the joints move together, no point of the arm moves further than `Σ reachᵢ |Δqᵢ|`. Space the checks so that this is at most `step`, 1 cm, between one check and the next. A point between two checks is then within half a step, 5 mm, of where one of the checks saw it, so ask each check for 5 mm to spare: then nothing between the checks can be touching. That is `motion_free`: a safe check, not just a likely one.

## Configuration space

A pose of the arm is six numbers, so it is a point in a six-dimensional space: the arm's **configuration space**, or **C-space**. The arm becomes a single point there, and every obstacle becomes the set of points (poses) where the arm touches it. Those **C-space obstacles** have strange shapes even when the obstacles are boxes, but they turn planning into finding a route for a point, which is what Part 12 did.

Six dimensions cannot be drawn, but a **slice** can. Take the shoulder and the elbow, every 2°, set the wrist so the gripper always points straight down (shoulder + elbow + wrist = 180°), and leave the rest at zero. That is a grid of 121 by 151 poses, which the program checks one by one. A cell is blocked if its pose breaks a joint limit (here, mostly the wrist, which would need more than ±120°), or comes within 5 mm of anything. Then it searches the slice with A*, as lesson 12.3 did, with eight neighbours and distances in degrees.

## Random trees

For a grid in all six joints at 2°, there would be 1.17 × 10¹³ cells, 640 million times as many as the slice. Grids are hopeless beyond three or four dimensions. Planners for arms **sample** instead.

An **RRT**, rapidly-exploring random tree, grows a tree of free poses from the start. Each round, pick a random pose anywhere within the joint limits; find the tree's nearest node to it; take a step from that node towards it, at most 0.3 rad; if the step is free, add its end to the tree. Random poses are most likely to fall in the big empty regions, and the nearest node to an empty region is on the tree's edge, so the tree spreads fast into the unexplored space: that is what "rapidly-exploring" means.

A single tree reaches the goal only if a step happens to end near it, and in six dimensions that is rare (task 3). **RRT-Connect** grows two trees, one from the start and one from the goal. Each round, one tree takes a step towards a random pose, as before. Then the other tree grows towards the first tree's new node, step after step, for as long as the steps are free. If it gets there, the trees have met, and the path is the way back to the start through one tree and to the goal through the other. Then the trees swap roles, and the next round starts.

A random planner's paths are random too: a different seed gives a different path. To test it, and to check this lesson's output, it must give the same result every time on every computer. `std::mt19937` (lesson 10.1) is fixed by the C++ standard, number for number. `std::uniform_real_distribution` is not: each library turns the numbers into doubles its own way. So `Random` divides by 2³² itself.

RRT's paths zigzag, because every step went towards a random pose. Shortcutting, as in lesson 12.5, straightens them: pick two poses on the path at random, and if the straight move between them is free, drop the poses between. The program tries that 100 times.

```cpp file rrt.hpp
// RRT-Connect in the arm's six joints, and shortcutting the path it finds.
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
    const std::vector<Box>& world;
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
void shortcut(const Arm& arm, const std::vector<Box>& world, std::vector<Angles>& path, Random& rnd, int tries) {
    for (int t = 0; t < tries && path.size() > 2; ++t) {
        int i = rnd.below(int(path.size())), j = rnd.below(int(path.size()));
        if (i > j) std::swap(i, j);
        if (j - i < 2) continue;
        if (motion_free(arm, world, path[i], path[j])) path.erase(path.begin() + i + 1, path.begin() + j);
    }
}
```

```cpp file plan.cpp
// Reaching over a crate: the straight move, a slice of the arm's joint space searched with A*,
// and RRT-Connect in all six joints.
#include <cstdio>
#include <queue>
#include <tuple>
#include "rrt.hpp"

Angles degrees(double a, double b, double c, double d, double e, double f) {
    return {a * deg, b * deg, c * deg, d * deg, e * deg, f * deg};
}

int main() {
    Arm arm;
    const std::vector<Box> world = {{"table", {-0.30, -0.55, -0.04}, {1.00, 0.55, 0.0}},
                                    {"crate", {0.30, -0.20, 0.0}, {0.42, 0.20, 0.30}}};
    // Both poses point the gripper straight down: shoulder + elbow + wrist = 180°.
    const Angles start = degrees(0, 32, 144, 0, 4, 0), goal = degrees(0, 70, 44, 0, 66, 0);
    for (const Angles* q : {&start, &goal}) {
        Eigen::Vector3d p = arm.tool(*q).translation();
        Clearance c = clearance(arm, world, *q);
        std::printf("%s: tool at (%.3f, %.3f, %.3f), %.3f m clear (%s)\n", q == &start ? "start" : "goal ",
                    p.x(), p.y(), p.z(), c.distance, c.what.c_str());
    }
    // The straight move in joint space: where does it first hit something?
    for (int k = 0; k <= 100; ++k) {
        Angles q;
        for (int i = 0; i < 6; ++i) q[i] = start[i] + (goal[i] - start[i]) * k / 100.0;
        Clearance c = clearance(arm, world, q);
        if (c.distance < 0) { std::printf("straight move: hits at %d%% of the way (%s)\n\n", k, c.what.c_str()); break; }
    }

    // A slice of joint space: shoulder and elbow every 2°, the wrist keeping the gripper pointing
    // down, the other joints at zero. A cell is blocked if the pose breaks a limit or comes within
    // 5 mm of anything.
    const int NS = 121, NE = 151;   // shoulder -120..120, elbow -150..150
    auto pose_at = [&](int s, int e) { double S = -120 + 2 * s, E = -150 + 2 * e; return degrees(0, S, E, 0, 180 - S - E, 0); };
    std::vector<char> blocked(NS * NE);
    int limits = 0, hits = 0;
    for (int s = 0; s < NS; ++s)
        for (int e = 0; e < NE; ++e) {
            Angles q = pose_at(s, e);
            bool out = !arm.within_limits(q), hit = !out && clearance(arm, world, q).distance < 0.005;
            limits += out;
            hits += hit;
            blocked[s * NE + e] = out || hit;
        }
    std::printf("slice: %d poses, %d beyond a limit, %d hitting something, %d free\n", NS * NE, limits, hits, NS * NE - limits - hits);

    // A* on the slice (lesson 12.3): eight neighbours, distances in degrees.
    int s0 = (32 + 120) / 2, e0 = (144 + 150) / 2, s1 = (70 + 120) / 2, e1 = (44 + 150) / 2;
    auto h = [&](int s, int e) { return 2 * std::sqrt(double((s - s1) * (s - s1) + (e - e1) * (e - e1))); };
    std::vector<double> cost(NS * NE, 1e18);
    std::vector<int> came(NS * NE, -1);
    std::vector<char> done(NS * NE, 0);
    using Item = std::tuple<double, long, int>;   // estimate, order added, cell
    std::priority_queue<Item, std::vector<Item>, std::greater<Item>> open;
    long added = 0;
    int expanded = 0;
    cost[s0 * NE + e0] = 0;
    open.push({h(s0, e0), added++, s0 * NE + e0});
    while (!open.empty()) {
        int c = std::get<2>(open.top());
        open.pop();
        if (done[c]) continue;
        done[c] = 1;
        ++expanded;
        if (c == s1 * NE + e1) break;
        int s = c / NE, e = c % NE;
        for (int ds = -1; ds <= 1; ++ds)
            for (int de = -1; de <= 1; ++de) {
                int ns = s + ds, ne = e + de, n = ns * NE + ne;
                if ((ds == 0 && de == 0) || ns < 0 || ns >= NS || ne < 0 || ne >= NE || blocked[n] || done[n]) continue;
                double g = cost[c] + 2 * std::sqrt(double(ds * ds + de * de));
                if (g < cost[n]) { cost[n] = g; came[n] = c; open.push({g + h(ns, ne), added++, n}); }
            }
    }
    if (!done[s1 * NE + e1]) {
        std::printf("A* on the slice: no path (%d cells expanded)\n\n", expanded);
    } else {
        std::vector<Angles> slice_path;
        for (int c = s1 * NE + e1; c >= 0; c = came[c]) slice_path.insert(slice_path.begin(), pose_at(c / NE, c % NE));
        double highest = 0;
        for (const Angles& q : slice_path) highest = std::max(highest, arm.tool(q).translation().z());
        int bad = 0;   // check each step between cells as a motion, finely
        for (std::size_t k = 1; k < slice_path.size(); ++k) bad += !motion_free(arm, world, slice_path[k - 1], slice_path[k]);
        std::printf("A* on the slice: %d cells expanded, a path of %zu poses, %.2f rad\n",
                    expanded, slice_path.size(), path_length(slice_path));
        std::printf("  the tool rises to %.3f m; steps between poses that fail the finer check: %d\n\n", highest, bad);
    }

    // RRT-Connect in all six joints, from three seeds, then shortcut.
    Planner planner{arm, world};
    for (unsigned seed : {1u, 2u, 3u}) {
        Random rnd(seed);
        int samples = 0, nodes = 0;
        checks = 0;
        std::vector<Angles> path = planner.plan(start, goal, rnd, samples, nodes);
        if (path.empty()) { std::printf("RRT-Connect, seed %u: %s\n", seed, samples ? "no path" : "the start or the goal is not free"); continue; }
        std::printf("RRT-Connect, seed %u: met after %d samples, %d nodes, %ld poses checked\n", seed, samples, nodes, checks);
        std::printf("  path: %zu poses, %.2f rad", path.size(), path_length(path));
        shortcut(arm, world, path, rnd, 100);
        double base = 0, top = 0;
        for (std::size_t k = 1; k < path.size(); ++k)   // along each straight piece, every 1%
            for (int u = 0; u <= 100; ++u) {
                Angles q;
                for (int i = 0; i < 6; ++i) q[i] = path[k - 1][i] + (path[k][i] - path[k - 1][i]) * u / 100.0;
                base = std::max(base, std::abs(q[0]) / deg);
                top = std::max(top, arm.tool(q).translation().z());
            }
        std::printf("; shortcut: %zu poses, %.2f rad; base turns up to %.0f deg, tool rises to %.3f m\n",
                    path.size(), path_length(path), base, top);
    }
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 plan.cpp -o plan
./plan
```

```output
start: tool at (0.206, 0.000, 0.098), 0.049 m clear (forearm and crate)
goal : tool at (0.603, 0.000, 0.098), 0.027 m clear (forearm and crate)
straight move: hits at 10% of the way (forearm and crate)

slice: 18271 poses, 12600 beyond a limit, 3553 hitting something, 2118 free
A* on the slice: 444 cells expanded, a path of 61 poses, 3.40 rad
  the tool rises to 0.357 m; steps between poses that fail the finer check: 0

RRT-Connect, seed 1: met after 60 samples, 44 nodes, 2555 poses checked
  path: 24 poses, 6.74 rad; shortcut: 4 poses, 4.36 rad; base turns up to 50 deg, tool rises to 0.816 m
RRT-Connect, seed 2: met after 286 samples, 162 nodes, 8472 poses checked
  path: 31 poses, 8.81 rad; shortcut: 4 poses, 5.66 rad; base turns up to 98 deg, tool rises to 0.926 m
RRT-Connect, seed 3: met after 177 samples, 108 nodes, 5927 poses checked
  path: 21 poses, 5.83 rad; shortcut: 7 poses, 3.82 rad; base turns up to 43 deg, tool rises to 0.349 m
```

## What the planners found

The start pose is 49 mm clear and the goal 27 mm, both nearest the crate with the forearm. The straight move between them hits the crate after a tenth of the way.

The slice has 18 271 poses: 12 600 break a limit, 3553 hit something, 2118 are free. A* expands 444 of them and finds a path of 61 poses: up over the crate, with the tool at most 0.357 m high, and down the other side, 3.40 rad of joint travel. The cells were only checked at their centres, so the program then checks every step between them as a motion, with `motion_free`: none fails.

RRT-Connect meets after 60, 286 and 177 random samples for seeds 1, 2 and 3, with 44, 162 and 108 nodes, and 2555, 8472 and 5927 poses checked: checking, not searching, is where a sampling planner spends its time. Its raw paths are long, 6.74, 8.81 and 5.83 rad; shortcutting cuts them to 4.36, 5.66 and 3.82 rad. And they are not like A*'s at all. Seed 1 lifts the tool to 0.816 m and over the crate; seeds 2 and 3 turn the base, by up to 98° and 43°, and take the gripper round the crate's end. The slice could not do that: its base was fixed at zero. That is the other side of slicing: a slice can be searched completely, but only finds paths that lie in it.

None of the paths is the shortest. RRT-Connect stops at the first path it finds. Planners that keep improving it, such as RRT*, get closer to the shortest the longer they run; in practice, a quick path, shortcut and smoothed, is what most arms use.

::: scene cspace
:::

The demo runs A* on the same slice, in the same order, and replays the RRT-Connect trees recorded from the program. Watch A* fill in the slice from the start, and the two trees grow towards each other. In 3D the trees are drawn by where their poses put the tool, the start's tree and the goal's in two colours.

## The same in OMPL

**OMPL**, the Open Motion Planning Library, is the planning library MoveIt uses by default. It knows nothing about arms: it plans in a **state space** (here, six numbers between the joint limits), and asks two questions of the program using it. Is this state valid? Is the motion between these two states valid? Here the answers are `pose_free` and `motion_free`. Its RRTConnect is the same idea as above, and its path simplifier shortcuts and smooths.

```cpp file ompl_plan.cpp
// The same problem in OMPL, the planning library MoveIt uses, with our collision checks plugged in.
#include <cstdio>
#include <ompl/base/spaces/RealVectorStateSpace.h>
#include <ompl/geometric/SimpleSetup.h>
#include <ompl/geometric/planners/rrt/RRTConnect.h>
#include <ompl/util/Console.h>
#include <ompl/util/RandomNumbers.h>
#include "collide.hpp"

namespace ob = ompl::base;
namespace og = ompl::geometric;

const Arm arm;
const std::vector<Box> world = {{"table", {-0.30, -0.55, -0.04}, {1.00, 0.55, 0.0}},
                                {"crate", {0.30, -0.20, 0.0}, {0.42, 0.20, 0.30}}};

Angles angles(const ob::State* s) {
    const auto* v = s->as<ob::RealVectorStateSpace::StateType>();
    Angles q;
    for (int i = 0; i < 6; ++i) q[i] = v->values[i];
    return q;
}

// OMPL asks a motion validator whether the straight move between two states is free: use ours.
struct ArmMotions : ob::MotionValidator {
    using ob::MotionValidator::MotionValidator;
    bool checkMotion(const ob::State* a, const ob::State* b) const override {
        return motion_free(arm, world, angles(a), angles(b));
    }
    bool checkMotion(const ob::State* a, const ob::State* b, std::pair<ob::State*, double>&) const override {
        return checkMotion(a, b);
    }
};

int main() {
    ompl::RNG::setSeed(1);   // before OMPL makes any random numbers, so every run is the same
    ompl::msg::setLogLevel(ompl::msg::LOG_WARN);
    auto space = std::make_shared<ob::RealVectorStateSpace>(6);
    ob::RealVectorBounds bounds(6);
    for (int i = 0; i < 6; ++i) { bounds.setLow(i, arm.joint(i).lowest); bounds.setHigh(i, arm.joint(i).highest); }
    space->setBounds(bounds);

    og::SimpleSetup setup(space);
    setup.setStateValidityChecker([](const ob::State* s) { return pose_free(arm, world, angles(s), 0.005); });
    setup.getSpaceInformation()->setMotionValidator(std::make_shared<ArmMotions>(setup.getSpaceInformation()));
    setup.setPlanner(std::make_shared<og::RRTConnect>(setup.getSpaceInformation()));

    double from[6] = {0, 32, 144, 0, 4, 0}, to[6] = {0, 70, 44, 0, 66, 0};
    ob::ScopedState<> start(space), goal(space);
    for (int i = 0; i < 6; ++i) { start[i] = from[i] * deg; goal[i] = to[i] * deg; }
    setup.setStartAndGoalStates(start, goal);

    ob::PlannerStatus solved = setup.solve(5.0);   // give up after 5 s
    std::printf("OMPL's RRTConnect: %s\n", solved == ob::PlannerStatus::EXACT_SOLUTION ? "found a path" : "no path");
    if (solved != ob::PlannerStatus::EXACT_SOLUTION) return 1;
    setup.simplifySolution();   // shortcutting, and smoothing
    auto& path = setup.getSolutionPath();
    bool all_free = true;
    for (std::size_t k = 1; k < path.getStateCount(); ++k)
        all_free = all_free && motion_free(arm, world, angles(path.getState(k - 1)), angles(path.getState(k)));
    std::printf("simplified: %zu states, %.2f rad, every step free: %s\n", path.getStateCount(), path.length(),
                all_free ? "yes" : "no");
}
```

```bash run ros
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 -I /opt/ros/humble/include/ompl-1.7 ompl_plan.cpp -L /opt/ros/humble/lib/x86_64-linux-gnu -lompl -Wl,-rpath,/opt/ros/humble/lib/x86_64-linux-gnu -o ompl_plan
./ompl_plan
```

```output
OMPL's RRTConnect: found a path
simplified: 4 states, 5.11 rad, every step free: yes
```

A path of 5.11 rad, every step of it free by our own check. MoveIt wraps everything around this. It keeps a **planning scene**: the robot's collision shapes from its URDF, the pairs never to check from its SRDF, and the objects in the world, added by code or seen by a depth camera. It checks collisions with a library (FCL, by default) that handles meshes as well as simple shapes. It asks OMPL for a path, RRTConnect unless configured otherwise, then times it (lesson 14.3's time-optimal parameterisation) and sends it to the joint_trajectory_controller (lesson 14.3).

::: warn Common mistakes at this stage
- **Checking only the ends of a move.** The straight move here has two free ends and hits the crate in between.
- **Checks too far apart, with nothing to spare.** Space them by how far the arm can move, and ask each one for half a step of clearance.
- **Checking adjacent links against each other.** They touch at every joint, so every pose looks like a collision.
- **Not checking the start and the goal first.** A planner given a goal that collides searches until it gives up.
- **Random numbers from a distribution class in tests.** `std::uniform_real_distribution` gives different numbers with different libraries; convert the engine's numbers yourself.
- **Shapes that fit exactly.** The model is never exactly the arm, nor the world exactly what the sensors saw: pad the shapes.
:::

## Tasks

::: task 2 A taller crate
Make the crate 34 cm tall instead of 30. What do A* and RRT-Connect do?

::: solution
The goal pose itself now touches the crate: the program prints it as −0.009 m clear (forearm and crate). A* expands 1872 cells, every free cell it can reach, before it finds that there is no path: its goal cell is blocked, so it could never have reached it. RRT-Connect, which checks the start and the goal before anything else, says at once: "the start or the goal is not free". Check the ends first; then choose another goal, or another way of grasping.
:::
:::

::: task 3 Checks too far apart
Make `motion_free` check every 30 cm but still ask for only 5 mm to spare, then try checking only the two ends of each move. Then check the shortcut paths it gives properly, every 1 cm with 5 mm to spare.

::: solution
Every 30 cm: seeds 2 and 3 now find different paths, and each has a piece the proper check rejects: seed 2's comes −0.002 m from the crate, touching it, and seed 3's within 0.004 m. Only the two ends: shortcutting now joins the start straight to the goal, 2 poses and 2.16 rad, for every seed, through the crate, −0.045 m clear. Spacing the checks is only safe with the spare clearance that goes with it.
:::
:::

::: task 3 One tree
Plan with a single RRT from the start: each round, one step towards a random pose, and stop when a new node is within one step of the goal and the move to it is free. Then pick the goal itself, instead of a random pose, in 5%, 10% and 30% of rounds (a **goal bias**).

::: solution
With no goal bias, none of the three seeds reaches the goal in 20 000 samples. A random pose lands within 0.3 rad of the goal about once in 5.4 million tries: the joint limits enclose 20 327 rad⁶, and a six-dimensional ball of radius 0.3 rad has a volume of 0.0038 rad⁶. With a bias, seeds 1, 2 and 3 take 236, 99 and 202 samples at 5%, 225, 139 and 970 at 10%, and 275, 48 and 135 at 30%, against RRT-Connect's 60, 286 and 177; the paths are 3.89 to 12.66 rad. Growing a second tree from the goal is a better kind of goal bias: the goal's tree reaches out to meet the other one.
:::
:::

::: task 2 Why the slice was easy
Why was searching every cell of the slice possible, and searching every cell at 2° in all six joints not? What does the slice miss?

::: solution
The slice has 121 × 151 = 18 271 cells. Six joints at 2° have 171 × 121 × 151 × 171 × 121 × 181 = 1.17 × 10¹³, 640 million times as many: checking a million poses a second would take more than four months. And the slice only contains poses with the base, forearm and flange at zero and the gripper pointing down: seeds 2 and 3 went round the crate's end by turning the base, which no path in the slice can do.
:::
:::

## Check yourself

::: check
Q: Why does a ternary search find the distance from a segment to a box?
* Along the segment, the distance to a convex shape has a single valley
- The box has six faces
- It tries every point on the segment
Why: With one valley, the third beyond the higher of two points cannot hold the lowest point.

Q: Two poses are free. Is the straight move between them?
* Not necessarily: it must be checked at points close enough together, with clearance to spare
- Yes, always
- Yes, if they are close
Why: Here the straight move hits the crate a tenth of the way along.

Q: What is a point in configuration space?
* A whole pose of the arm: one value for every joint
- A point on the arm
- A point the tool can reach
Why: The arm becomes a point, and obstacles become the poses where it touches them.

Q: Why does RRT-Connect grow two trees?
* A single tree rarely lands a step near the goal in six joints; a tree from the goal reaches out to meet it
- To use two processor cores
- To find two paths and choose
Why: Without help, one random pose in millions lands near the goal.

Q: Why convert std::mt19937's numbers to doubles by hand?
* The engine's numbers are fixed by the standard, but uniform_real_distribution's are not
- It is faster
- mt19937 cannot make doubles
Why: The same seed then gives the same path everywhere.
:::

## Key terms

| Term | Meaning |
|---|---|
| Collision check | Whether a pose of the arm overlaps anything. |
| Capsule | Every point within a radius of a segment. |
| Convex | A shape in which the straight line between any two of its points stays inside it. |
| Self-collision | The arm touching itself. |
| Configuration space (C-space) | The space of the arm's poses, one dimension per joint. |
| C-space obstacle | The poses in which the arm touches an obstacle. |
| Slice | Part of C-space with some joints fixed or tied to others. |
| Sampling-based planner | A planner that tries random poses instead of a grid. |
| RRT | A tree grown by steps towards random poses. |
| RRT-Connect | Two RRTs, from the start and the goal, grown to meet. |
| Goal bias | Picking the goal itself as the random pose in some rounds. |
| Shortcutting | Joining two poses on a path directly when the move between them is free. |
| OMPL | The Open Motion Planning Library. |
| Planning scene | MoveIt's model of the robot and the world, for checking collisions. |
| SRDF | MoveIt's file of extra robot information, such as the link pairs never to check. |

