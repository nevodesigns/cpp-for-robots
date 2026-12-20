title: Project: an autonomous rover
minutes: 150
robot: The pieces are all built. Lesson 12.1 drew the office, lessons 12.3 to 12.5 planned a way across it and smoothed it, lessons 9.5 and 12.5 followed a path, lesson 13.4 built a safety layer that trusts nobody, and lessons 13.1 and 13.2 showed how ROS 2 joins programs together. This project puts them into one rover that crosses the office on its own while people come and go: first as one plain C++ program, then as four ROS 2 nodes that print the same trip to the last digit, then as four separate programs, the way they would run on a robot. Most of the work turned out to be in the joins. Pieces that worked alone did not quite work together, and the lesson shows each place where they did not, what the trouble was, and what was changed.
can:
  - split a robot's software into nodes, choose the topics between them, and say which lesson each node comes from
  - keep the logic in plain classes, so that the same code runs as a plain program, as nodes in one process, and as separate programs
  - make a system of nodes give the same result every run, by stepping simulated time and acting on time stamps
  - explain footprint padding, replanning and a controller's own collision check, and the problem each one solves
  - say what changes, and what does not, when the simulator is replaced by a real robot
---

## Before you start

::: check
Q: In lesson 12.4, what does the costmap's "inscribed" cost on a cell mean?
* The robot's centre there would put part of the robot into a wall
- The cell is a wall
- The cell is near a wall but safe
Why: The costmap grows the walls by the robot's radius, so the planner can treat the robot as a point. This lesson finds that "the robot's radius" needs a little more care than that.

Q: In lesson 13.2, why did the stopper's logic live in a plain class, with the ROS 2 node only a thin wrapper?
* So that it could be tested and run without ROS 2, and the node kept small
- Because ROS 2 nodes cannot contain logic
- To make it faster
Why: This whole project is built that way. Every number in it comes first from a plain program that uses the same classes as the nodes.

Q: In lesson 13.4, what did the watchdog do when no command had come for 0.5 s?
* Sent zero, so the robot stopped
- Sent the last command again
- Restarted the planner
Why: A robot keeps doing what it was last told. This project has a controller that hangs, and the watchdog catches it.
:::

## The plan

The rover is the 0.3 m round robot of Part 12's office, with a lidar on top. Somebody asks it to go from (1.0, 1.0), in the room at the bottom left, to (8.5, 4.5), across the office. Two people are about: one stands in the first room the whole time, and one comes out of the room at the top left at 2 s, stands in the corridor on the phone, and at 10 s walks off through the door to room B.

Four nodes do the work, with the topic names Nav2, ROS 2's navigation stack, uses for the same jobs:

| Node | Subscribes to | Publishes | What it does | From |
|---|---|---|---|---|
| `sim` | `cmd_vel` | `scan`, `odom` | the office, the people, the wheels and the lidar | lessons 8.1, 11.4, 12.6 |
| `planner` | `goal_pose`, `scan`, `odom` | `plan` | every second, A* on a costmap with what the lidar sees marked on it, then smoothing | lessons 12.3 to 12.5 |
| `controller` | `plan`, `scan`, `odom` | `cmd_vel_nav` | every tick (0.1 s), a speed and turning rate that follow the plan | lessons 9.5, 12.5 |
| `safety` | `cmd_vel_nav`, `scan` | `cmd_vel` | a watchdog, and a collision check that does not trust the controller | lesson 13.4 |

```text
goal_pose  ->  planner  --plan-->  controller  --cmd_vel_nav-->  safety  --cmd_vel-->  sim
sim  --scan, odom-->  planner, controller, safety (scan only)
```

The messages are ROS 2's standard ones: `geometry_msgs/PoseStamped` for the goal (what RViz sends when you click "2D Goal Pose"), `nav_msgs/Path` for the plan, `sensor_msgs/LaserScan` and `nav_msgs/Odometry` from the robot, and `geometry_msgs/Twist` to the wheels. Between the controller and the safety layer the command is a `geometry_msgs/TwistStamped`, a Twist with a time stamp, for the reason lesson 13.4's task 4 found: a watchdog can only tell a stuck sender from a live one by the time on its messages.

The map is known: it is lesson 12.1's office, given to every node that needs it. Making the map was Part 11's work; on a real robot it would come from a SLAM node such as `slam_toolbox`, built in an earlier drive round the office, as the last section describes.

## The classes

All the logic is in six headers, in namespace `office_rover`, and no header includes anything from ROS 2. Most of the code is Part 12's, unchanged. What changed, and why, comes after the code.

`office.hpp` is lesson 12.1's office and lesson 12.4's grid, distances to the walls and costmap:

```cpp file src/office_rover/include/office_rover/office.hpp
#pragma once

#include <cmath>
#include <functional>
#include <queue>
#include <string>
#include <utility>
#include <vector>

namespace office_rover {

struct Vec2 {                                       // lesson 9.5's
    double x, y;
};
inline Vec2 operator+(Vec2 a, Vec2 b) { return {a.x + b.x, a.y + b.y}; }
inline Vec2 operator-(Vec2 a, Vec2 b) { return {a.x - b.x, a.y - b.y}; }
inline Vec2 operator*(double k, Vec2 a) { return {k * a.x, k * a.y}; }
inline double length(Vec2 a) { return std::hypot(a.x, a.y); }

const double pi = 3.14159265358979;

// lesson 12.1's office: 10 m by 6 m in 0.25 m cells, the top line the north wall
inline const std::vector<std::string>& office() {
    static const std::vector<std::string> lines{
        "########################################",
        "#............#............#............#",
        "#............#.........................#",
        "#............#.........................#",
        "#............#.........................#",
        "#............#............#............#",
        "#............#.#########..#............#",
        "#............#............#............#",
        "#............#............#............#",
        "#####...##########....#########..#######",
        "#......................................#",
        "#.....................##...............#",
        "#.....................##...............#",
        "#......................................#",
        "########....################...#########",
        "#...................#..................#",
        "#...................#..................#",
        "#...................#....#########.....#",
        "#...................#....#########.....#",
        "#...................#....#########.....#",
        "#...................#..................#",
        "#...................#..................#",
        "#...................#..................#",
        "########################################",
    };
    return lines;
}

// the same map with every cell cut into k by k smaller ones
inline std::vector<std::string> finer(const std::vector<std::string>& lines, int k) {
    std::vector<std::string> out;
    for (const std::string& line : lines) {
        std::string wide;
        for (char c : line) wide += std::string(k, c);
        for (int i = 0; i < k; ++i) out.push_back(wide);
    }
    return out;
}

struct Cell {
    int col, row;
};

struct Step {
    Cell to;
    double cost;
};

class Grid {                                        // lesson 12.3's
public:
    Grid(const std::vector<std::string>& lines, double cell_size)
        : cell_(cell_size), cols_(lines[0].size()), rows_(lines.size()) {
        for (int r = rows_ - 1; r >= 0; --r) cells_ += lines[r];
    }
    int size() const { return cols_ * rows_; }
    int cols() const { return cols_; }
    int rows() const { return rows_; }
    double cell_size() const { return cell_; }
    int id(Cell c) const { return c.row * cols_ + c.col; }
    Cell cell(int id) const { return {id % cols_, id / cols_}; }
    bool inside(Cell c) const { return c.col >= 0 && c.col < cols_ && c.row >= 0 && c.row < rows_; }
    bool free(Cell c) const { return inside(c) && cells_[id(c)] != '#'; }
    Cell cell_at(double x, double y) const {
        return {static_cast<int>(std::floor(x / cell_)), static_cast<int>(std::floor(y / cell_))};
    }
    bool free_at(Vec2 p) const { return free(cell_at(p.x, p.y)); }
    void set(Cell c, char what) { if (inside(c)) cells_[id(c)] = what; }
    std::vector<Step> neighbours(Cell c) const {    // 8-connected, no cutting corners
        std::vector<Step> out;
        for (int dr = -1; dr <= 1; ++dr) {
            for (int dc = -1; dc <= 1; ++dc) {
                if (dr == 0 && dc == 0) continue;
                Cell n{c.col + dc, c.row + dr};
                if (!free(n)) continue;
                bool diagonal = dr != 0 && dc != 0;
                if (diagonal && (!free({c.col + dc, c.row}) || !free({c.col, c.row + dr}))) continue;
                out.push_back({n, cell_ * (diagonal ? std::sqrt(2.0) : 1.0)});
            }
        }
        return out;
    }

private:
    double cell_;
    int cols_, rows_;
    std::string cells_;
};

// lesson 12.4's distance to the nearest wall, for every cell, up to max_distance
inline std::vector<double> wall_distance(const Grid& grid, double max_distance) {
    std::vector<double> distance(grid.size(), max_distance);
    std::vector<int> source(grid.size(), -1);
    using Entry = std::pair<double, int>;
    std::priority_queue<Entry, std::vector<Entry>, std::greater<Entry>> frontier;
    for (int id = 0; id < grid.size(); ++id) {
        if (!grid.free(grid.cell(id))) {
            distance[id] = 0;
            source[id] = id;
            frontier.push({0.0, id});
        }
    }
    while (!frontier.empty()) {
        auto [d, current] = frontier.top();
        frontier.pop();
        if (d > distance[current]) continue;
        Cell wall = grid.cell(source[current]);
        for (const Step& s : grid.neighbours(grid.cell(current))) {
            int next = grid.id(s.to);
            int dc = s.to.col - wall.col, dr = s.to.row - wall.row;
            double through = grid.cell_size() * std::sqrt(dc * dc + dr * dr);
            if (through < distance[next]) {
                distance[next] = through;
                source[next] = source[current];
                frontier.push({through, next});
            }
        }
    }
    return distance;
}

// lesson 12.4's costmap: 254 a wall, 253 too close for the robot's centre, then falling away
class Costmap {
public:
    static constexpr int lethal = 254, inscribed = 253;
    Costmap(const Grid& grid, double robot_radius, double inflation_radius, double falloff)
        : grid_(grid), cost_(grid.size(), 0), distance_(wall_distance(grid, inflation_radius)) {
        for (int id = 0; id < grid.size(); ++id) {
            double d = distance_[id];
            if (d == 0) cost_[id] = lethal;
            else if (d <= robot_radius) cost_[id] = inscribed;
            else if (d < inflation_radius) cost_[id] = static_cast<int>(252 * std::exp(-falloff * (d - robot_radius)));
        }
    }
    const Grid& grid() const { return grid_; }
    int id_at(Vec2 p) const { return grid_.id(grid_.cell_at(p.x, p.y)); }
    int cost(int id) const { return cost_[id]; }
    int cost_at(Vec2 p) const { return grid_.inside(grid_.cell_at(p.x, p.y)) ? cost_[id_at(p)] : lethal; }
    double distance_at(Vec2 p) const { return grid_.inside(grid_.cell_at(p.x, p.y)) ? distance_[id_at(p)] : 0.0; }
    bool blocked(int id) const { return cost_[id] >= inscribed; }

private:
    Grid grid_;
    std::vector<int> cost_;
    std::vector<double> distance_;
};

}  // namespace office_rover
```

`robot.hpp` holds what the nodes pass about: a pose, a speed command and a scan, each matching a ROS 2 message, and lesson 8.1's motion. `hits` turns a scan into points in the office, and `not_on_map` keeps those more than 15 cm from any wall: people, and anything else that is not on the map. The quaternion functions turn a heading into what `nav_msgs/Odometry` carries (lesson 7.5) and back:

```cpp file src/office_rover/include/office_rover/robot.hpp
#pragma once

#include <cmath>
#include <vector>

#include "office_rover/office.hpp"

namespace office_rover {

struct Pose {
    double x, y, facing;
};

struct Cmd {                                        // what a geometry_msgs/Twist carries for this robot
    double v = 0.0;   // m/s forward
    double w = 0.0;   // rad/s, anticlockwise
};

struct Scan {                                       // what a sensor_msgs/LaserScan carries
    float angle_min = 0.0f, angle_increment = 0.0f;
    float range_min = 0.0f, range_max = 0.0f;
    std::vector<float> ranges;
};

const double robot_radius = 0.15;   // this rover is 0.3 m across

// a differential drive for dt seconds at speed v and turning rate w (lesson 8.1)
inline Pose move(Pose p, double v, double w, double dt) {
    return {p.x + v * std::cos(p.facing) * dt, p.y + v * std::sin(p.facing) * dt, p.facing + w * dt};
}

// where each reading of a scan taken at pose p hit something, in the office's frame
inline std::vector<Vec2> hits(const Scan& s, Pose p) {
    std::vector<Vec2> out;
    for (std::size_t i = 0; i < s.ranges.size(); ++i) {
        float r = s.ranges[i];
        if (!(r >= s.range_min && r < s.range_max)) continue;   // nothing there, or not a real reading
        double a = p.facing + s.angle_min + i * s.angle_increment;
        out.push_back({p.x + r * std::cos(a), p.y + r * std::sin(a)});
    }
    return out;
}

// the points of a scan that are not walls on the map: more than 15 cm from any wall
inline std::vector<Vec2> not_on_map(const Costmap& map, const Scan& s, Pose p) {
    std::vector<Vec2> out;
    for (Vec2 h : hits(s, p)) {
        if (map.distance_at(h) > 0.15) out.push_back(h);
    }
    return out;
}

// A heading as nav_msgs/Odometry carries it, a quaternion turned about z, and back again. The
// plain program does this too, so that its numbers match the nodes' to the last bit.
struct Quaternion {
    double z, w;
};
inline Quaternion to_quaternion(double facing) { return {std::sin(facing / 2), std::cos(facing / 2)}; }
inline double to_facing(Quaternion q) { return 2 * std::atan2(q.z, q.w); }

}  // namespace office_rover
```

`planner.hpp` is lessons 12.3 to 12.5: A* on a costmap, then smoothing, then points every 5 cm. What is new is that each plan starts from a fresh copy of the walls with every point the lidar sees marked on it as a wall, so the costmap grows them too:

```cpp file src/office_rover/include/office_rover/planner.hpp
#pragma once

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <functional>
#include <queue>
#include <utility>
#include <vector>

#include "office_rover/office.hpp"

namespace office_rover {

// Lessons 12.3 to 12.5: A* on a costmap, then the path smoothed and cut into points 5 cm apart.
// Each plan starts from the map of the walls, with whatever the lidar sees now marked on it.
class Planner {
public:
    Planner(const Grid& walls, double inscribed_radius, double penalty = 2.0)
        : walls_(walls), radius_(inscribed_radius), penalty_(penalty) {}

    // the path from `from` to `to`, points 5 cm apart; empty if there is no way
    std::vector<Vec2> plan(Vec2 from, Vec2 to, const std::vector<Vec2>& seen = {}) const {
        Grid marked = walls_;
        for (Vec2 p : seen) marked.set(marked.cell_at(p.x, p.y), '#');
        Costmap map(marked, radius_, 1.0, 5.0);
        const Grid& g = map.grid();
        std::vector<int> cells = a_star(map, nearest_free(map, g.cell_at(from.x, from.y)), g.cell_at(to.x, to.y));
        if (cells.empty()) return {};
        std::vector<Vec2> points{from};                 // from where the robot really is
        for (int id : cells) {
            Cell c = g.cell(id);
            points.push_back({(c.col + 0.5) * g.cell_size(), (c.row + 0.5) * g.cell_size()});
        }
        return resample(smooth(map, points, 0.1, 0.45), 0.05);
    }

private:
    // the robot may be a little too close to something already: start from the nearest cell
    // within 10 cm that is not, as ROS 2's planners do
    static Cell nearest_free(const Costmap& map, Cell c) {
        const Grid& g = map.grid();
        if (!g.inside(c) || !map.blocked(g.id(c))) return c;
        Cell best = c;
        int best_d2 = 1 << 30;
        for (int dr = -2; dr <= 2; ++dr) {
            for (int dc = -2; dc <= 2; ++dc) {
                Cell n{c.col + dc, c.row + dr};
                if (g.inside(n) && !map.blocked(g.id(n)) && dc * dc + dr * dr < best_d2) {
                    best = n;
                    best_d2 = dc * dc + dr * dr;
                }
            }
        }
        return best;
    }

    static double octile(Cell a, Cell b, double cell) {
        double dx = std::abs(a.col - b.col), dy = std::abs(a.row - b.row);
        return cell * (std::max(dx, dy) + (std::sqrt(2.0) - 1) * std::min(dx, dy));
    }

    std::vector<int> a_star(const Costmap& map, Cell start, Cell goal) const {
        const Grid& g = map.grid();
        if (!g.inside(start) || !g.inside(goal) || map.blocked(g.id(start)) || map.blocked(g.id(goal))) return {};
        std::vector<int> came_from(g.size(), -1);
        std::vector<double> best(g.size(), 1e18);
        std::vector<bool> finished(g.size(), false);
        using Entry = std::pair<double, int>;
        std::priority_queue<Entry, std::vector<Entry>, std::greater<Entry>> frontier;
        best[g.id(start)] = 0;
        frontier.push({octile(start, goal, g.cell_size()), g.id(start)});
        while (!frontier.empty()) {
            int current = frontier.top().second;
            frontier.pop();
            if (finished[current]) continue;
            finished[current] = true;
            if (current == g.id(goal)) break;
            for (const Step& s : g.neighbours(g.cell(current))) {
                int next = g.id(s.to);
                if (map.blocked(next)) continue;
                double through_here = best[current] + s.cost * (1 + penalty_ * map.cost(next) / 252.0);
                if (through_here < best[next]) {
                    best[next] = through_here;
                    came_from[next] = current;
                    frontier.push({through_here + octile(s.to, goal, g.cell_size()), next});
                }
            }
        }
        int s = g.id(start), e = g.id(goal);
        if (came_from[e] == -1 && e != s) return {};
        std::vector<int> path;
        for (int c = e; c != s; c = came_from[c]) path.push_back(c);
        path.push_back(s);
        return {path.rbegin(), path.rend()};
    }

    static bool line_clear(const Costmap& map, Vec2 a, Vec2 b) {         // clear of the grown walls? look every centimetre
        int n = static_cast<int>(length(b - a) / 0.01) + 1;
        for (int k = 0; k <= n; ++k) {
            if (map.blocked(map.id_at(a + (static_cast<double>(k) / n) * (b - a)))) return false;
        }
        return true;
    }

    static std::vector<Vec2> smooth(const Costmap& map, const std::vector<Vec2>& planned, double keep, double pull) {
        std::vector<Vec2> s = planned;
        double moved = 1;
        while (moved > 1e-6) {
            moved = 0;
            for (std::size_t i = 1; i + 1 < s.size(); ++i) {
                Vec2 next = s[i] + keep * (planned[i] - s[i]) + pull * (s[i - 1] + s[i + 1] - 2 * s[i]);
                if (!line_clear(map, s[i - 1], next) || !line_clear(map, next, s[i + 1])) continue;
                moved += length(next - s[i]);
                s[i] = next;
            }
        }
        return s;
    }

    static std::vector<Vec2> resample(const std::vector<Vec2>& points, double spacing) {
        std::vector<Vec2> out{points.front()};
        double carried = 0;
        for (std::size_t i = 1; i < points.size(); ++i) {
            Vec2 a = points[i - 1], b = points[i];
            double piece = length(b - a), at = spacing - carried;
            while (at <= piece) {
                out.push_back(a + (at / piece) * (b - a));
                at += spacing;
            }
            carried = piece - (at - spacing);
        }
        if (length(out.back() - points.back()) > 1e-9) out.push_back(points.back());
        return out;
    }

    Grid walls_;
    double radius_, penalty_;
};

inline double path_length(const std::vector<Vec2>& path) {
    double total = 0;
    for (std::size_t i = 1; i < path.size(); ++i) total += length(path[i] - path[i - 1]);
    return total;
}

}  // namespace office_rover
```

`controller.hpp` is lesson 12.5's pure pursuit, with the rules ROS 2's Regulated Pure Pursuit controller adds, and a check before each command:

```cpp file src/office_rover/include/office_rover/controller.hpp
#pragma once

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <vector>

#include "office_rover/robot.hpp"

namespace office_rover {

// Lesson 12.5's pure pursuit, regulated as ROS 2's Regulated Pure Pursuit is: slower on tight
// curves and near the goal, turning on the spot when the path is far off to one side, and never
// changing speed faster than the motors can. Before each command it plays it forward for a second, and if
// that would come within 10 cm of anything the lidar sees off the map, it brakes and waits:
// the planner, not the controller, finds the way round.
class Controller {
public:
    enum class State { idle, driving, arrived };

    void set_path(std::vector<Vec2> path) {
        path_ = std::move(path);
        along_ = 0;
        if (state_ != State::arrived) state_ = path_.size() >= 2 ? State::driving : State::idle;
    }

    // a command for the next tick, from where the robot is, how it is moving and what is around it
    Cmd update(Pose now, double v_now, double w_now, const std::vector<Vec2>& obstacles) {
        if (state_ != State::driving) return {};
        Vec2 here{now.x, now.y};
        for (std::size_t j = along_; j < path_.size() && j < along_ + 50; ++j) {
            if (length(path_[j] - here) < length(path_[along_] - here)) along_ = j;
        }
        if (length(path_.back() - here) < 0.1) {
            state_ = State::arrived;
            return {};
        }

        // the point to steer for, one lookahead along the path, and how much it is off to the left
        std::size_t g = along_;
        while (g + 1 < path_.size() && length(path_[g] - here) < lookahead) ++g;
        Vec2 d = path_[g] - here;
        double left = -std::sin(now.facing) * d.x + std::cos(now.facing) * d.y;
        double ahead = std::cos(now.facing) * d.x + std::sin(now.facing) * d.y;
        double curvature = 2.0 * left / (d.x * d.x + d.y * d.y);

        double v, w;
        double off = std::atan2(left, ahead);               // rad, how far round it would have to turn
        if (off > 0.8 || off < -0.8) {
            v = 0;                                          // more than 0.8 rad (46 degrees): turn on the spot first
            w = left > 0 ? max_turn : -max_turn;
        } else {
            v = max_speed;
            if (std::abs(curvature) > 1 / 0.9) v *= 1 / (0.9 * std::abs(curvature));   // tighter than 0.9 m: slower
            double to_goal = length(path_.back() - here);
            if (to_goal < 0.5) v = std::min(v, std::max(0.05, to_goal - 0.05));        // the last half metre: arrive at a crawl
            w = v * curvature;
        }
        w = std::clamp(w, w_now - max_turn_accel * tick, w_now + max_turn_accel * tick);
        w = std::clamp(w, -max_turn, max_turn);
        if (v > 0 && std::abs(curvature) > 1e-9) {
            v = std::min(v, std::abs(w / curvature));       // if it cannot turn as fast as the curve needs, go slower
        }
        v = std::clamp(v, v_now - max_accel * tick, v_now + max_accel * tick);   // but no faster than the motors allow
        v = std::clamp(v, 0.0, max_speed);

        // play it forward for a second: would it come within 10 cm of something?
        Pose p = now;
        for (int k = 1; k <= 10; ++k) {
            p = move(p, v, w, tick);
            for (Vec2 o : obstacles) {
                if (length(Vec2{p.x, p.y} - o) < robot_radius + 0.1) return {std::max(0.0, v_now - max_accel * tick), 0.0};
            }
        }
        return {v, w};
    }

    State state() const { return state_; }
    const std::vector<Vec2>& path() const { return path_; }

    static constexpr double max_speed = 0.5, max_turn = 1.5;          // m/s, rad/s
    static constexpr double max_accel = 1.0, max_turn_accel = 3.0;    // per second
    static constexpr double lookahead = 0.25;                         // m
    static constexpr double tick = 0.1;                               // s

private:
    std::vector<Vec2> path_;
    std::size_t along_ = 0;
    State state_ = State::idle;
};

inline const char* name(Controller::State s) {
    switch (s) {
        case Controller::State::idle: return "idle";
        case Controller::State::driving: return "driving";
        case Controller::State::arrived: return "arrived";
    }
    return "?";
}

}  // namespace office_rover
```

`safety.hpp` is lesson 13.4's watchdog and collision monitor, with a different collision check, and a small class that decides what is worth writing in the log:

```cpp file src/office_rover/include/office_rover/safety.hpp
#pragma once

#include <cmath>
#include <string>
#include <vector>

#include "office_rover/robot.hpp"

namespace office_rover {

// Lesson 13.4's last line of defence, between the controller and the wheels: a watchdog, then a
// collision check that does not trust the controller. It plays the command forward, as Nav2's
// collision monitor does in its "approach" mode, and asks when the robot would touch something
// the lidar can see now. Too soon: stop. Soon: slow down, on the same curve.
class Safety {
public:
    Safety(double timeout, double stop_within, double slow_within, double ratio)
        : timeout_(timeout), stop_within_(stop_within), slow_within_(slow_within), ratio_(ratio) {}

    void command(Cmd c, double t) {                 // a command arrived from the controller at time t
        last_ = c;
        last_t_ = t;
    }

    // seconds until the robot, driven at c, would touch a point of the scan; infinity if not within `limit`
    static double time_to_contact(Cmd c, const Scan& scan, double limit) {
        std::vector<Vec2> points = hits(scan, {0, 0, 0});   // in the robot's own frame
        Pose p{0, 0, 0};
        for (int k = 1; k * 0.05 <= limit + 1e-9; ++k) {
            p = move(p, c.v, c.w, 0.05);
            for (Vec2 q : points) {
                if (length(q - Vec2{p.x, p.y}) < robot_radius) return k * 0.05;
            }
        }
        return INFINITY;
    }

    bool timed_out(double t) const { return t - last_t_ > timeout_; }

    // what to send to the wheels at time t, with the latest scan; `why` says what acted, if anything
    Cmd output(double t, const Scan& scan) {
        why.clear();
        if (timed_out(t)) {
            why = "watchdog";
            return {};
        }
        Cmd out = last_;
        if (out.v > 0) {
            double contact = time_to_contact(out, scan, slow_within_);
            if (contact <= stop_within_) { why = "stop"; out.v = 0; }   // turning on the spot is safe for a round robot
            else if (contact <= slow_within_) { why = "slow"; out = {out.v * ratio_, out.w * ratio_}; }
        }
        return out;
    }

    std::string why;

private:
    double timeout_, stop_within_, slow_within_, ratio_;
    Cmd last_;
    double last_t_ = -1e9;
};

// What to log about the safety layer, so that the log stays readable: a line when it starts to
// act, or acts more firmly, and "clear" once it has let everything through for a whole second.
class SafetyLog {
public:
    // something to log at time t, or an empty string
    std::string update(double t, const std::string& why) {
        if (!why.empty()) {
            last_acted_ = t;
            if (rank(why) > rank(shown_)) return shown_ = why;
        } else if (shown_ != "clear" && t - last_acted_ >= 1.0 - 1e-9) {
            return shown_ = "clear";
        }
        return "";
    }

private:
    static int rank(const std::string& s) { return s == "watchdog" ? 3 : s == "stop" ? 2 : s == "slow" ? 1 : 0; }
    std::string shown_ = "clear";
    double last_acted_ = -1e9;
};

}  // namespace office_rover
```

`sim.hpp` is the office itself: the people, the wheels, and a lidar that steps along each of its 360 beams a centimetre at a time until it meets a wall, and meets a person exactly, as a circle. Time is counted in whole ticks, so that 3 ticks is exactly 0.3 s and not 0.1 + 0.1 + 0.1 (lesson 1.4: that is 0.30000000000000004):

```cpp file src/office_rover/include/office_rover/sim.hpp
#pragma once

#include <algorithm>
#include <cmath>
#include <vector>

#include "office_rover/office.hpp"
#include "office_rover/robot.hpp"

namespace office_rover {

// Someone who is at given places at given times, and walks in straight lines between them.
struct Person {
    struct Keyframe {
        double t;
        Vec2 at;
    };
    std::vector<Keyframe> track;                    // in order of time
    double radius = 0.2;
    Vec2 at(double t) const {
        if (t <= track.front().t) return track.front().at;
        for (std::size_t i = 1; i < track.size(); ++i) {
            if (t < track[i].t) {
                double k = (t - track[i - 1].t) / (track[i].t - track[i - 1].t);
                return track[i - 1].at + k * (track[i].at - track[i - 1].at);
            }
        }
        return track.back().at;
    }
};

// The two people in the office for this lesson's trip.
inline std::vector<Person> office_people() {
    return {
        Person{{{0.0, {2.2, 1.3}}}},                                     // stands in the first room
        Person{{{2.0, {1.6, 4.0}}, {3.0, {1.6, 3.05}}, {5.4, {4.0, 3.0}},   // comes out of a room into the corridor,
                {10.0, {4.0, 3.0}}, {11.25, {5.0, 3.05}},                  // stands there on the phone,
                {12.45, {5.0, 4.0}}, {13.45, {4.2, 4.0}}}},                // then walks off through a door
    };
}

// The simulated office: the robot moves as commanded, and a lidar on it sees the walls and people.
class World {
public:
    World(Pose start, std::vector<Person> people)
        : walls_(office(), 0.25), pose_(start), people_(std::move(people)) {}

    static constexpr double dt = 0.1;               // s, one tick

    void step(Cmd c) {                              // the wheels do exactly as told, for one tick
        for (const Person& p : people_) {
            nearest_ = std::min(nearest_, length(p.at(time()) - Vec2{pose_.x, pose_.y}) - robot_radius - p.radius);
        }
        pose_ = move(pose_, c.v, c.w, dt);
        v_ = c.v;
        w_ = c.w;
        ++tick_;
    }

    // 360 readings a degree apart, the first straight behind; float, as in a LaserScan
    Scan scan() const {
        Scan s;
        s.angle_min = static_cast<float>(-pi);
        s.angle_increment = static_cast<float>(2 * pi / 360);
        s.range_min = 0.05f;
        s.range_max = 8.0f;
        for (int i = 0; i < 360; ++i) {
            double a = pose_.facing + s.angle_min + i * s.angle_increment;
            s.ranges.push_back(static_cast<float>(cast(std::cos(a), std::sin(a), s.range_max)));
        }
        return s;
    }

    int tick() const { return tick_; }
    double time() const { return tick_ / 10.0; }
    double nearest_person() const { return nearest_; }      // m between the robot and anyone, so far
    Pose pose() const { return pose_; }
    Pose odometry() const { return {pose_.x, pose_.y, to_facing(to_quaternion(pose_.facing))}; }   // as the message carries it
    double speed() const { return v_; }
    double turning() const { return w_; }
    const std::vector<Person>& people() const { return people_; }

private:
    // how far a ray from the robot goes before it hits a wall or a person: a wall in steps
    // of 1 cm, a person exactly, as a circle; infinity if nothing within max
    double cast(double dx, double dy, double max) const {
        double best = INFINITY;
        for (const Person& p : people_) {
            Vec2 c = p.at(time()) - Vec2{pose_.x, pose_.y};
            double along = c.x * dx + c.y * dy, off2 = c.x * c.x + c.y * c.y - along * along;
            double r2 = p.radius * p.radius;
            if (along > 0 && off2 < r2) best = std::min(best, along - std::sqrt(r2 - off2));
        }
        for (int k = 0; k * 0.01 < std::min(best, max); ++k) {
            double r = k * 0.01;
            if (!walls_.free_at({pose_.x + r * dx, pose_.y + r * dy})) return r;
        }
        return best < max ? best : INFINITY;
    }

    Grid walls_;
    Pose pose_;
    double v_ = 0, w_ = 0, nearest_ = 1e9;
    int tick_ = 0;
    std::vector<Person> people_;
};

}  // namespace office_rover
```

## What had to change

Each piece worked in its own lesson. Put together, four things went wrong, each measured with the program in the next section.

### The gap by the shelf

The route passes the end of room B's shelf, where a 50 cm passage turns a corner (lesson 12.5 found it the tightest place on the way). Lesson 12.4's costmap let Part 12's 0.4 m robot through with "5 cm to spare on each side". But the costmap measures distances between the centres of 5 cm cells, and a centre can be up to half a cell from the edge of its wall. The true room can be less than the costmap says.

The safety layer, which measures from where the lidar beams really hit to the robot's real outline, is not fooled. With Part 12's robot and costmap, the planner plans a way and the controller drives it: through the first doorway 1 mm from the frame, and at 18.1 s the safety layer stops it by the shelf, at (5.90, 4.03), where it still is at 40 s.

So this project's rover is smaller, 0.3 m across. On a costmap grown by its own radius, 0.15 m, it gets through, but it passes the corner of the shelf 5 mm away. The fix is **footprint padding**: the costmap is made for a robot a little bigger than the real one, here by one cell, 5 cm, so the planner keeps to Part 12's margins and the real robot has the room the grid promised. With it the rover's nearest approach to any wall, on the whole trip, is 2.3 cm, at the same corner. Nav2's costmaps have a setting of that name for this reason. (Part 12's 0.4 m robot with padding cannot get through at all: task 1.)

### The controller that would not turn

A first version used lesson 12.6's dynamic window, unchanged, as the controller. On the whole trip, with nobody about and no safety layer, it took 39.6 s to cover the 9.88 m path at 0.5 m/s, most of the extra time spent creeping and turning back and forth by the shelf. In a 50 cm passage almost every arc it tries runs into a wall within its 1.5 s look ahead, and when it stands still every turn scores the same, because turning on the spot does not change where the robot ends up.

Pure pursuit follows the path closely, and the path was planned with the walls in mind, so it gets through. Three rules from ROS 2's Regulated Pure Pursuit, and the motors' limits, make it drivable:

- On a curve tighter than 0.9 m in radius it slows down in proportion, so it does not overshoot.
- If the point it steers for is more than 0.8 rad to one side, it stops and turns on the spot first.
- Over the last half metre it slows, to arrive at a crawl rather than stop dead from full speed.
- Speed and turning rate change no faster than the motors can (1.0 m/s² and 3.0 rad/s²), as lesson 12.6's window did.

Nav2 has both kinds of controller, and others; which suits a robot depends on the robot and the place.

### Somebody in the way

Pure pursuit does not look where it is going: it steers for a point on the path. So before each command, the controller plays the command forward for a second, and if the robot would come within 10 cm of anything the lidar sees off the map, it brakes instead. It does not try to find a way round: in a 1 m corridor there is usually none, and a controller that swerves about looking for one is how lesson 12.6's window got stuck. **Finding the way round is the planner's job.**

So the planner plans again every second, with what the lidar sees marked on the map, as Nav2's planner does, by default about once a second. If someone stands in the way and there is no way round, the planner says so and the controller keeps the plan it has, and waits. When they move, the next plan goes on. Task 2 plans only once.

The planner may also find the robot already a little too close to something (inside the grown walls), when someone walks up to it. It then starts from the nearest cell within 10 cm that is not, rather than giving up.

### The box that blocked the doors

Lesson 13.4's collision monitor looked at a box in front of the robot as wide as the robot, and stopped for anything in it closer than 0.4 m. In this office that stopped the rover in room B's doorway every time: turning through a door, the door frame is in the box. The safety layer here asks a different question, as Nav2's collision monitor does in its "approach" mode: **if the robot carries on with this command, how soon would it touch something the lidar can see?** Within 0.5 s, it stops (turning on the spot is still allowed: a round robot cannot hit anything that way). Within 1.0 s, it halves the command, speed and turning rate together, so that the robot keeps to the same curve, only slower. Halving the speed alone would tighten the curve, which in a doorway turns the robot towards the frame.

## The whole trip, without ROS 2

Before any node exists, one plain program calls the classes in the order the messages will call them, ten times a second, and prints what each node will log. It runs the trip three times: as it should be, with a controller that gets no scans (a typing mistake in a topic name does this), and with a controller that hangs at 15 s:

```cpp file trip.cpp
// The whole rover in one plain program, no ROS 2: the classes the nodes use, called in the order
// the messages call them, ten times a second, with what each node would log.
#include <cstdio>
#include <string>
#include <vector>

#include "office_rover/controller.hpp"
#include "office_rover/office.hpp"
#include "office_rover/planner.hpp"
#include "office_rover/robot.hpp"
#include "office_rover/safety.hpp"
#include "office_rover/sim.hpp"

using namespace office_rover;

struct Faults {
    bool blind = false;          // the controller gets no scans
    double hangs_at = 1e9;       // the controller stops sending commands at this time
};

void trip(const Faults& faults, bool every_second) {
    const Vec2 goal{8.5, 4.5};
    Grid walls(finer(office(), 5), 0.05);
    Costmap map(walls, robot_radius + 0.05, 1.0, 5.0);   // one cell of padding: see "The gap by the shelf"
    Planner planner(walls, robot_radius + 0.05);
    Controller controller;
    Safety safety(0.5, 0.5, 1.0, 0.5);
    SafetyLog safety_log;
    World world({1.0, 1.0, 0.0}, office_people());
    std::string planner_said;
    std::vector<Vec2> plan_in_the_post;                 // made this tick, reaches the controller for the next
    Cmd wheels;                                         // what the wheels were last told

    while (controller.state() != Controller::State::arrived && world.time() < 40.0) {
        int tick = world.tick();
        double t = world.time();
        Scan scan = world.scan();                       // the sim publishes the scan and the odometry
        Pose odom = world.odometry();
        if (every_second && tick % 10 == 0) std::printf("[sim] %5.1f s  (%.2f, %.2f)  %.2f m/s\n", t, odom.x, odom.y, world.speed());

        // the planner: every second, with what the lidar sees marked on the map
        std::vector<Vec2> plan;
        if (tick % 10 == 0) {
            plan = planner.plan({odom.x, odom.y}, goal, not_on_map(map, scan, odom));
            std::string said = plan.empty() ? "no way to the goal" : "planned";
            if (said != planner_said) {
                if (plan.empty()) std::printf("[planner] %5.1f s  %s\n", t, said.c_str());
                else std::printf("[planner] %5.1f s  planned %.2f m\n", t, path_length(plan));
                planner_said = said;
            }
        }

        // the controller: takes up the plan from the last tick, then chooses a command
        if (!plan_in_the_post.empty()) controller.set_path(plan_in_the_post);
        plan_in_the_post = plan;
        Cmd cmd = controller.update(odom, world.speed(), world.turning(),
                                    faults.blind ? std::vector<Vec2>{} : not_on_map(map, scan, odom));
        if (controller.state() == Controller::State::arrived) std::printf("[controller] %5.1f s  arrived at (%.2f, %.2f)\n", t, odom.x, odom.y);

        // the safety layer: passes the command on, or not; with no command, the wheels keep
        // doing what they were last told until the watchdog sees that it has been too long
        bool sent = tick < faults.hangs_at * 10;
        if (sent) safety.command(cmd, t);
        if (sent || safety.timed_out(t)) {
            wheels = safety.output(t, scan);
            std::string said = safety_log.update(t, safety.why);
            if (!said.empty()) std::printf("[safety] %5.1f s  %s\n", t, said.c_str());
        }

        world.step(wheels);                             // and the wheels turn for 0.1 s
    }
    if (controller.state() != Controller::State::arrived) std::printf("not there at %.1f s: at (%.2f, %.2f)\n", world.time(), world.pose().x, world.pose().y);
    std::printf("nearest anyone came: %.2f m\n", world.nearest_person());
}

int main() {
    std::printf("---- the trip ----\n");
    trip({}, true);
    std::printf("\n---- the controller gets no scans ----\n");
    trip({true, 1e9}, false);
    std::printf("\n---- the controller hangs at 15 s ----\n");
    trip({false, 15.0}, false);
}
```

Two details of the order matter later. A plan made in one tick is taken up by the controller in the next, because a message published during a tick arrives after the controller has already acted on that tick's scan. And when no command comes, the safety layer sends nothing new, so the wheels carry on with the last command they had until the watchdog acts, as real motor drivers do.

Make a folder `workspace`, put every file of this lesson in it as shown (the headers under `src/office_rover/include/office_rover`, `trip.cpp` in `workspace` itself), and in `workspace`:

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I src/office_rover/include trip.cpp -o trip
./trip
```

```output
---- the trip ----
[sim]   0.0 s  (1.00, 1.00)  0.00 m/s
[planner]   0.0 s  planned 9.79 m
[sim]   1.0 s  (1.08, 1.02)  0.15 m/s
[sim]   2.0 s  (1.26, 1.20)  0.50 m/s
[sim]   3.0 s  (1.54, 1.59)  0.50 m/s
[sim]   4.0 s  (1.96, 1.87)  0.50 m/s
[sim]   5.0 s  (2.38, 2.13)  0.50 m/s
[planner]   5.0 s  no way to the goal
[sim]   6.0 s  (2.71, 2.50)  0.50 m/s
[sim]   7.0 s  (3.09, 2.82)  0.50 m/s
[sim]   8.0 s  (3.32, 2.94)  0.17 m/s
[sim]   9.0 s  (3.40, 2.97)  0.00 m/s
[sim]  10.0 s  (3.45, 2.98)  0.00 m/s
[sim]  11.0 s  (3.73, 2.98)  0.50 m/s
[sim]  12.0 s  (4.23, 2.98)  0.50 m/s
[planner]  12.0 s  planned 5.82 m
[sim]  13.0 s  (4.69, 2.99)  0.50 m/s
[sim]  14.0 s  (4.89, 3.05)  0.16 m/s
[sim]  15.0 s  (5.03, 3.38)  0.50 m/s
[sim]  16.0 s  (5.15, 3.76)  0.32 m/s
[sim]  17.0 s  (5.36, 3.93)  0.29 m/s
[sim]  18.0 s  (5.79, 4.00)  0.50 m/s
[sim]  19.0 s  (6.07, 4.08)  0.21 m/s
[sim]  20.0 s  (6.20, 4.25)  0.26 m/s
[sim]  21.0 s  (6.25, 4.66)  0.50 m/s
[sim]  22.0 s  (6.33, 4.91)  0.25 m/s
[sim]  23.0 s  (6.53, 5.08)  0.28 m/s
[sim]  24.0 s  (6.95, 5.14)  0.50 m/s
[sim]  25.0 s  (7.42, 5.02)  0.50 m/s
[sim]  26.0 s  (7.85, 4.77)  0.50 m/s
[sim]  27.0 s  (8.26, 4.67)  0.28 m/s
[sim]  28.0 s  (8.41, 4.61)  0.10 m/s
[controller]  28.6 s  arrived at (8.45, 4.59)
nearest anyone came: 0.20 m

---- the controller gets no scans ----
[planner]   0.0 s  planned 9.79 m
[planner]   5.0 s  no way to the goal
[safety]   7.3 s  slow
[safety]   9.3 s  stop
[safety]  11.4 s  clear
[planner]  12.0 s  planned 5.72 m
[controller]  28.8 s  arrived at (8.46, 4.59)
nearest anyone came: 0.07 m

---- the controller hangs at 15 s ----
[planner]   0.0 s  planned 9.79 m
[planner]   5.0 s  no way to the goal
[planner]  12.0 s  planned 5.82 m
[safety]  15.5 s  watchdog
not there at 40.0 s: at (5.06, 3.63)
nearest anyone came: 0.20 m
```

## Reading the output

**The trip.** The first plan, at 0 s, is 9.79 m: it goes round the person in the first room, who is in the first scan. The robot drives at up to 0.5 m/s. At 5.0 s the planner finds no way to the goal: the second person is standing in the corridor, and a 1 m corridor less a person leaves no room for a 0.3 m robot and its margins. The controller keeps the plan it has. From 7.0 s its look ahead sees the person and it brakes; from 8.7 s it edges forward a centimetre at a time, braking whenever a second ahead would bring it within 10 cm, until 20 cm separate them (the nearest anyone came). At 10 s the person walks off, the robot follows them to the door, and at 12.0 s the planner has a way again, 5.82 m from where the robot is. Through room B, slowly past the shelf, slowing over the last half metre, and it arrives at 28.6 s, within the controller's 10 cm of the goal.

**No scans.** The controller cannot see the person in the corridor and drives on. The planner can see her, so the plans are the same, but the controller does not brake. At 7.3 s the safety layer starts halving its commands, at 9.3 s it stops the robot, and it comes no nearer than 7 cm. By 11.4 s the person has walked off and the safety layer has let everything through for a second, so it logs "clear". The robot arrives at 28.8 s, 0.2 s after the trip that could see: the safety layer turned what would have been a collision into a pause. It is not a way to run a robot: a controller that cannot see, held back only by the last layer, comes within 7 cm of a person.

**The hang.** At 15 s the controller stops sending. The wheels keep the last command, 0.5 m/s, for half a second, 25 cm, until at 15.5 s the watchdog sees that nothing has come for more than 0.5 s and stops the robot, at (5.06, 3.63), in room B's doorway. That half second is the price of the watchdog's timeout.

## The trip, replayed

The scene replays the three runs, recorded from this program: the robot, the people, the plan the controller is following, and the lidar's beams. On the right, the four nodes, and the messages between them each tick: a plan goes from the planner each second it finds one, and the log below is the program's.

::: scene rover
:::

## The nodes

The nodes are in one header, `nodes.hpp`, each a class, so that they can run either in a program of their own or together in one process. Each is thin: it turns messages into the plain types, calls a class, and turns the answer into a message.

```cpp file src/office_rover/include/office_rover/nodes.hpp
#pragma once

#include <chrono>
#include <cmath>
#include <memory>
#include <optional>
#include <string>
#include <vector>

#include "geometry_msgs/msg/pose_stamped.hpp"
#include "geometry_msgs/msg/twist.hpp"
#include "geometry_msgs/msg/twist_stamped.hpp"
#include "nav_msgs/msg/odometry.hpp"
#include "nav_msgs/msg/path.hpp"
#include "rclcpp/rclcpp.hpp"
#include "sensor_msgs/msg/laser_scan.hpp"

#include "office_rover/controller.hpp"
#include "office_rover/office.hpp"
#include "office_rover/planner.hpp"
#include "office_rover/robot.hpp"
#include "office_rover/safety.hpp"
#include "office_rover/sim.hpp"

namespace office_rover {

using geometry_msgs::msg::PoseStamped;
using geometry_msgs::msg::Twist;
using geometry_msgs::msg::TwistStamped;
using nav_msgs::msg::Odometry;
using nav_msgs::msg::Path;
using sensor_msgs::msg::LaserScan;
using Stamp = builtin_interfaces::msg::Time;

// Simulated time travels in the messages' stamps, a tick (0.1 s) at a time.
inline Stamp stamp_of(int tick) {
    Stamp s;
    s.sec = tick / 10;
    s.nanosec = static_cast<std::uint32_t>(tick % 10) * 100000000u;
    return s;
}
inline int tick_of(const Stamp& s) { return s.sec * 10 + static_cast<int>(std::lround(s.nanosec / 1e8)); }

inline Scan from_msg(const LaserScan& m) {
    return {m.angle_min, m.angle_increment, m.range_min, m.range_max, m.ranges};
}
inline Pose from_msg(const Odometry& m) {
    return {m.pose.pose.position.x, m.pose.pose.position.y,
            to_facing({m.pose.pose.orientation.z, m.pose.pose.orientation.w})};
}

// The latest message of each of two kinds, and whether both are of the same tick: a node that
// needs both acts once per tick, whichever comes second, whatever order they come in.
template <typename A, typename B>
struct Pair {
    std::optional<A> a;
    std::optional<B> b;
    int done = -1;
    bool ready() const { return a && b && tick_of(a->header.stamp) == tick_of(b->header.stamp) && tick_of(a->header.stamp) != done; }
    int tick() const { return tick_of(a->header.stamp); }
};

const rclcpp::QoS qos(10);   // reliable, the last 10 kept: nothing is lost on this computer

// ---- the world: publishes the scan and the odometry every tick, and obeys cmd_vel ----
class SimNode : public rclcpp::Node {
public:
    explicit SimNode(const rclcpp::NodeOptions& options = rclcpp::NodeOptions())
        : Node("sim", options), world_({1.0, 1.0, 0.0}, office_people()) {
        scan_out_ = create_publisher<LaserScan>("scan", qos);
        odom_out_ = create_publisher<Odometry>("odom", qos);
        cmd_in_ = create_subscription<Twist>("cmd_vel", qos, [this](const Twist& m) { wheels_ = {m.linear.x, m.angular.z}; });
        if (declare_parameter("own_clock", true)) {     // run on its own, ten times a second
            timer_ = create_wall_timer(std::chrono::milliseconds(100), [this] { tick(); });
        }
    }

    // one tick: the wheels turn for 0.1 s as last told (not before the first), then it publishes
    void tick() {
        if (started_) world_.step(wheels_);
        started_ = true;
        int tick = world_.tick();
        Pose p = world_.pose();
        if (tick % 10 == 0) RCLCPP_INFO(get_logger(), "%5.1f s  (%.2f, %.2f)  %.2f m/s", world_.time(), p.x, p.y, world_.speed());

        Scan s = world_.scan();
        LaserScan scan;
        scan.header.stamp = stamp_of(tick);
        scan.header.frame_id = "base_link";
        scan.angle_min = s.angle_min;
        scan.angle_increment = s.angle_increment;
        scan.angle_max = s.angle_min + (s.ranges.size() - 1) * s.angle_increment;
        scan.scan_time = 0.1f;
        scan.range_min = s.range_min;
        scan.range_max = s.range_max;
        scan.ranges = s.ranges;
        scan_out_->publish(scan);

        Odometry odom;
        odom.header.stamp = stamp_of(tick);
        odom.header.frame_id = "odom";
        odom.child_frame_id = "base_link";
        odom.pose.pose.position.x = p.x;
        odom.pose.pose.position.y = p.y;
        Quaternion q = to_quaternion(p.facing);
        odom.pose.pose.orientation.z = q.z;
        odom.pose.pose.orientation.w = q.w;
        odom.twist.twist.linear.x = world_.speed();
        odom.twist.twist.angular.z = world_.turning();
        odom_out_->publish(odom);
    }

    const World& world() const { return world_; }

private:
    World world_;
    Cmd wheels_;
    bool started_ = false;
    rclcpp::Publisher<LaserScan>::SharedPtr scan_out_;
    rclcpp::Publisher<Odometry>::SharedPtr odom_out_;
    rclcpp::Subscription<Twist>::SharedPtr cmd_in_;
    rclcpp::TimerBase::SharedPtr timer_;
};

// ---- the planner: on every whole second, a plan to the goal, with what the lidar sees ----
class PlannerNode : public rclcpp::Node {
public:
    explicit PlannerNode(const rclcpp::NodeOptions& options = rclcpp::NodeOptions())
        : Node("planner", options), walls_(finer(office(), 5), 0.05),
          map_(walls_, robot_radius + 0.05, 1.0, 5.0), planner_(walls_, robot_radius + 0.05) {
        plan_out_ = create_publisher<Path>("plan", qos);
        goal_in_ = create_subscription<PoseStamped>("goal_pose", qos, [this](const PoseStamped& m) {
            goal_ = Vec2{m.pose.position.x, m.pose.position.y};
            RCLCPP_INFO(get_logger(), "goal (%.2f, %.2f)", goal_->x, goal_->y);
        });
        scan_in_ = create_subscription<LaserScan>("scan", qos, [this](const LaserScan& m) { in_.a = m; act(); });
        odom_in_ = create_subscription<Odometry>("odom", qos, [this](const Odometry& m) { in_.b = m; act(); });
    }

private:
    void act() {
        if (!in_.ready()) return;
        int tick = in_.tick();
        in_.done = tick;
        if (!goal_ || tick % 10 != 0) return;
        Pose odom = from_msg(*in_.b);
        std::vector<Vec2> plan = planner_.plan({odom.x, odom.y}, *goal_, not_on_map(map_, from_msg(*in_.a), odom));
        std::string said = plan.empty() ? "no way to the goal" : "planned";
        if (said != said_) {
            if (plan.empty()) RCLCPP_INFO(get_logger(), "%5.1f s  %s", tick / 10.0, said.c_str());
            else RCLCPP_INFO(get_logger(), "%5.1f s  planned %.2f m", tick / 10.0, path_length(plan));
            said_ = said;
        }
        if (plan.empty()) return;                       // the controller keeps the last one
        Path msg;
        msg.header.stamp = stamp_of(tick);
        msg.header.frame_id = "map";
        for (Vec2 p : plan) {
            PoseStamped ps;
            ps.header = msg.header;
            ps.pose.position.x = p.x;
            ps.pose.position.y = p.y;
            msg.poses.push_back(ps);
        }
        plan_out_->publish(msg);
    }

    Grid walls_;
    Costmap map_;
    Planner planner_;
    std::optional<Vec2> goal_;
    Pair<LaserScan, Odometry> in_;
    std::string said_;
    rclcpp::Publisher<Path>::SharedPtr plan_out_;
    rclcpp::Subscription<PoseStamped>::SharedPtr goal_in_;
    rclcpp::Subscription<LaserScan>::SharedPtr scan_in_;
    rclcpp::Subscription<Odometry>::SharedPtr odom_in_;
};

// ---- the controller: every tick, a command along the latest plan ----
class ControllerNode : public rclcpp::Node {
public:
    explicit ControllerNode(const rclcpp::NodeOptions& options = rclcpp::NodeOptions())
        : Node("controller", options), map_(Grid(finer(office(), 5), 0.05), robot_radius + 0.05, 1.0, 5.0) {
        cmd_out_ = create_publisher<TwistStamped>("cmd_vel_nav", qos);
        plan_in_ = create_subscription<Path>("plan", qos, [this](const Path& m) { plan_ = m; });
        scan_in_ = create_subscription<LaserScan>("scan", qos, [this](const LaserScan& m) { in_.a = m; act(); });
        odom_in_ = create_subscription<Odometry>("odom", qos, [this](const Odometry& m) { in_.b = m; act(); });
    }

    Controller::State state() const { return controller_.state(); }

private:
    void act() {
        if (!in_.ready()) return;
        int tick = in_.tick();
        in_.done = tick;
        if (plan_ && tick_of(plan_->header.stamp) < tick) {   // a plan made on an earlier tick: take it up
            std::vector<Vec2> path;
            for (const PoseStamped& ps : plan_->poses) path.push_back({ps.pose.position.x, ps.pose.position.y});
            controller_.set_path(path);
            plan_.reset();
        }
        bool was_driving = controller_.state() == Controller::State::driving;
        Pose odom = from_msg(*in_.b);
        Cmd c = controller_.update(odom, in_.b->twist.twist.linear.x, in_.b->twist.twist.angular.z,
                                   not_on_map(map_, from_msg(*in_.a), odom));
        if (was_driving && controller_.state() == Controller::State::arrived) {
            RCLCPP_INFO(get_logger(), "%5.1f s  arrived at (%.2f, %.2f)", tick / 10.0, odom.x, odom.y);
        }
        TwistStamped out;
        out.header.stamp = stamp_of(tick);
        out.twist.linear.x = c.v;
        out.twist.angular.z = c.w;
        cmd_out_->publish(out);
    }

    Costmap map_;
    Controller controller_;
    std::optional<Path> plan_;
    Pair<LaserScan, Odometry> in_;
    rclcpp::Publisher<TwistStamped>::SharedPtr cmd_out_;
    rclcpp::Subscription<Path>::SharedPtr plan_in_;
    rclcpp::Subscription<LaserScan>::SharedPtr scan_in_;
    rclcpp::Subscription<Odometry>::SharedPtr odom_in_;
};

// ---- the safety layer: between the controller and the wheels ----
class SafetyNode : public rclcpp::Node {
public:
    explicit SafetyNode(const rclcpp::NodeOptions& options = rclcpp::NodeOptions())
        : Node("safety", options), safety_(0.5, 0.5, 1.0, 0.5) {
        cmd_out_ = create_publisher<Twist>("cmd_vel", qos);
        cmd_in_ = create_subscription<TwistStamped>("cmd_vel_nav", qos, [this](const TwistStamped& m) { in_.a = m; act(); });
        scan_in_ = create_subscription<LaserScan>("scan", qos, [this](const LaserScan& m) {
            in_.b = m;
            int tick = tick_of(m.header.stamp);
            if (in_.a && safety_.timed_out(tick / 10.0)) send(tick);   // commands have stopped coming: the watchdog
            act();
        });
    }

private:
    void act() {
        if (!in_.ready()) return;
        int tick = in_.tick();
        in_.done = tick;
        safety_.command({in_.a->twist.linear.x, in_.a->twist.angular.z}, tick / 10.0);
        send(tick);
    }

    void send(int tick) {
        Cmd c = safety_.output(tick / 10.0, from_msg(*in_.b));
        std::string said = log_.update(tick / 10.0, safety_.why);
        if (!said.empty()) RCLCPP_INFO(get_logger(), "%5.1f s  %s", tick / 10.0, said.c_str());
        Twist out;
        out.linear.x = c.v;
        out.angular.z = c.w;
        cmd_out_->publish(out);
    }

    Safety safety_;
    SafetyLog log_;
    Pair<TwistStamped, LaserScan> in_;
    rclcpp::Publisher<Twist>::SharedPtr cmd_out_;
    rclcpp::Subscription<TwistStamped>::SharedPtr cmd_in_;
    rclcpp::Subscription<LaserScan>::SharedPtr scan_in_;
};

}  // namespace office_rover
```

Three things in it are new.

- **Time travels in the stamps.** The sim stamps every scan and odometry message with the tick it was made, and every node works out the time from the stamps, never from a clock of its own. (Gazebo does the same thing another way: it publishes the simulated time on a topic, `/clock`, and nodes started with `use_sim_time` read their clock from it.)
- **`Pair`.** The controller needs a scan and an odometry message of the same tick before it can act, and they may come in either order. `Pair` keeps the latest of each and says when both are from the same tick and that tick has not been acted on: whichever message arrives second, the node acts once. The planner does the same, and the safety layer pairs a command with the scan of its tick.
- **A plan waits for the next tick.** The controller takes up a plan only on a later tick than the one it was made on, whatever order the messages come in; that is the order the plain program used.

Each node's own program is four lines:

```cpp file src/office_rover/src/sim.cpp
#include <memory>

#include "office_rover/nodes.hpp"

int main(int argc, char** argv) {
    rclcpp::init(argc, argv);
    rclcpp::spin(std::make_shared<office_rover::SimNode>());
    rclcpp::shutdown();
}
```

```cpp file src/office_rover/src/planner.cpp
#include <memory>

#include "office_rover/nodes.hpp"

int main(int argc, char** argv) {
    rclcpp::init(argc, argv);
    rclcpp::spin(std::make_shared<office_rover::PlannerNode>());
    rclcpp::shutdown();
}
```

```cpp file src/office_rover/src/controller.cpp
#include <memory>

#include "office_rover/nodes.hpp"

int main(int argc, char** argv) {
    rclcpp::init(argc, argv);
    rclcpp::spin(std::make_shared<office_rover::ControllerNode>());
    rclcpp::shutdown();
}
```

```cpp file src/office_rover/src/safety.cpp
#include <memory>

#include "office_rover/nodes.hpp"

int main(int argc, char** argv) {
    rclcpp::init(argc, argv);
    rclcpp::spin(std::make_shared<office_rover::SafetyNode>());
    rclcpp::shutdown();
}
```

## All of them in one process

An **executor** is what runs a node's callbacks: the `rclcpp::spin` in each node's own program is an executor that runs one node until Ctrl+C. `run_all` makes the four nodes, and one more that stands in for you clicking a goal, and adds them all to one executor, whose `spin_some` runs every callback that is waiting and returns. It switches off the sim's own timer and steps it by hand: each tick, the sim publishes, then the executor runs every callback waiting, several times over, until the scan and odometry have reached the planner and the controller, the command has gone through the safety layer, and `cmd_vel` is back at the sim. With `use_intra_process_comms`, messages between nodes in one process are handed over as pointers and are waiting the moment they are published. Nothing depends on how long anything takes:

```cpp file src/office_rover/src/run_all.cpp
// All four nodes in one process, with the simulated clock stepped by hand: each tick, the sim
// publishes, then the executor runs every callback that is waiting, until the command for the
// wheels is back. Nothing depends on timing, so the trip is the same every time.
#include <cstdio>
#include <memory>

#include "office_rover/nodes.hpp"

using namespace office_rover;

int main(int argc, char** argv) {
    rclcpp::init(argc, argv);
    rclcpp::NodeOptions options;
    options.use_intra_process_comms(true);           // messages passed as pointers, delivered at once
    rclcpp::NodeOptions sim_options = options;
    sim_options.parameter_overrides({rclcpp::Parameter("own_clock", false)});

    auto sim = std::make_shared<SimNode>(sim_options);
    auto planner = std::make_shared<PlannerNode>(options);
    auto controller = std::make_shared<ControllerNode>(options);
    auto safety = std::make_shared<SafetyNode>(options);
    auto you = std::make_shared<rclcpp::Node>("you", options);   // stands in for someone clicking a goal in RViz
    auto goal_out = you->create_publisher<PoseStamped>("goal_pose", qos);

    rclcpp::executors::SingleThreadedExecutor executor;
    for (auto node : std::vector<rclcpp::Node::SharedPtr>{sim, planner, controller, safety, you}) executor.add_node(node);

    PoseStamped goal;
    goal.header.frame_id = "map";
    goal.pose.position.x = 8.5;
    goal.pose.position.y = 4.5;
    goal.pose.orientation.w = 1.0;
    goal_out->publish(goal);
    executor.spin_some();

    while (controller->state() != Controller::State::arrived && sim->world().time() < 40.0) {
        sim->tick();
        for (int i = 0; i < 8; ++i) executor.spin_some();   // scan and odom, then plan and command, then cmd_vel
    }
    std::printf("nearest anyone came: %.2f m\n", sim->world().nearest_person());
    rclcpp::shutdown();
}
```

The package needs ROS 2's message packages for the paths, scans and odometry. `foreach` makes the five programs from their sources in one go, and `install(DIRECTORY launch ...)` copies the package's **launch file** where `ros2 launch` looks for it. A launch file is a short Python script that lists the programs to start together; this one is used in the next section, and `colcon build` needs it to be there now:

```python file src/office_rover/launch/rover.launch.py
# Starts the four nodes, each in its own process, as they would run on the robot.
from launch import LaunchDescription
from launch_ros.actions import Node


def generate_launch_description():
    return LaunchDescription([
        Node(package="office_rover", executable=name, output="screen")
        for name in ["sim", "planner", "controller", "safety"]
    ])
```

The build file and the package description:

```cmake file src/office_rover/CMakeLists.txt
cmake_minimum_required(VERSION 3.8)
project(office_rover)

set(CMAKE_CXX_STANDARD 17)
find_package(ament_cmake REQUIRED)
find_package(rclcpp REQUIRED)
find_package(geometry_msgs REQUIRED)
find_package(nav_msgs REQUIRED)
find_package(sensor_msgs REQUIRED)

foreach(program sim planner controller safety run_all)
  add_executable(${program} src/${program}.cpp)
  target_include_directories(${program} PRIVATE include)
  target_compile_options(${program} PRIVATE -O2 -Wall -Wextra)
  ament_target_dependencies(${program} rclcpp geometry_msgs nav_msgs sensor_msgs)
  install(TARGETS ${program} DESTINATION lib/${PROJECT_NAME})
endforeach()

install(DIRECTORY launch DESTINATION share/${PROJECT_NAME})

ament_package()
```

```xml file src/office_rover/package.xml
<?xml version="1.0"?>
<package format="3">
  <name>office_rover</name>
  <version>0.1.0</version>
  <description>A rover that crosses a simulated office: planner, controller, safety layer and simulator as ROS 2 nodes.</description>
  <maintainer email="you@example.com">You</maintainer>
  <license>MIT</license>

  <buildtool_depend>ament_cmake</buildtool_depend>
  <depend>rclcpp</depend>
  <depend>geometry_msgs</depend>
  <depend>nav_msgs</depend>
  <depend>sensor_msgs</depend>
  <exec_depend>launch_ros</exec_depend>

  <export>
    <build_type>ament_cmake</build_type>
  </export>
</package>
```

In `workspace`:

```bash run ros
source /opt/ros/humble/setup.bash
colcon build
source install/setup.bash
export RCUTILS_CONSOLE_OUTPUT_FORMAT="[{name}] {message}"
export RCUTILS_LOGGING_BUFFERED_STREAM=0
ros2 run office_rover run_all 2>&1
```

```output
[planner] goal (8.50, 4.50)
[sim]   0.0 s  (1.00, 1.00)  0.00 m/s
[planner]   0.0 s  planned 9.79 m
[sim]   1.0 s  (1.08, 1.02)  0.15 m/s
[sim]   2.0 s  (1.26, 1.20)  0.50 m/s
[sim]   3.0 s  (1.54, 1.59)  0.50 m/s
[sim]   4.0 s  (1.96, 1.87)  0.50 m/s
[sim]   5.0 s  (2.38, 2.13)  0.50 m/s
[planner]   5.0 s  no way to the goal
[sim]   6.0 s  (2.71, 2.50)  0.50 m/s
[sim]   7.0 s  (3.09, 2.82)  0.50 m/s
[sim]   8.0 s  (3.32, 2.94)  0.17 m/s
[sim]   9.0 s  (3.40, 2.97)  0.00 m/s
[sim]  10.0 s  (3.45, 2.98)  0.00 m/s
[sim]  11.0 s  (3.73, 2.98)  0.50 m/s
[sim]  12.0 s  (4.23, 2.98)  0.50 m/s
[planner]  12.0 s  planned 5.82 m
[sim]  13.0 s  (4.69, 2.99)  0.50 m/s
[sim]  14.0 s  (4.89, 3.05)  0.16 m/s
[sim]  15.0 s  (5.03, 3.38)  0.50 m/s
[sim]  16.0 s  (5.15, 3.76)  0.32 m/s
[sim]  17.0 s  (5.36, 3.93)  0.29 m/s
[sim]  18.0 s  (5.79, 4.00)  0.50 m/s
[sim]  19.0 s  (6.07, 4.08)  0.21 m/s
[sim]  20.0 s  (6.20, 4.25)  0.26 m/s
[sim]  21.0 s  (6.25, 4.66)  0.50 m/s
[sim]  22.0 s  (6.33, 4.91)  0.25 m/s
[sim]  23.0 s  (6.53, 5.08)  0.28 m/s
[sim]  24.0 s  (6.95, 5.14)  0.50 m/s
[sim]  25.0 s  (7.42, 5.02)  0.50 m/s
[sim]  26.0 s  (7.85, 4.77)  0.50 m/s
[sim]  27.0 s  (8.26, 4.67)  0.28 m/s
[sim]  28.0 s  (8.41, 4.61)  0.10 m/s
[controller]  28.6 s  arrived at (8.45, 4.59)
nearest anyone came: 0.20 m
```

Apart from the first line, the planner noting the goal it was sent, this is the first part of the plain program's output, line for line and digit for digit: the log format `[{name}] {message}` was chosen so that it would be. It is the same every run. Four nodes passing messages give the same answer as one plain program because they do the same arithmetic on the same numbers in the same order. That is why the odometry's heading goes through a quaternion and back in the plain program too: `2 * atan2(sin(h / 2), cos(h / 2))` is not always exactly `h`, and one bit of difference in a heading can, a few hundred ticks later, be a robot on the other side of a doorway.

## As separate programs

On a robot each node is its own program, started together by the launch file above. Normally you would `ros2 launch office_rover rover.launch.py` in one terminal and, in another, send the goal, by clicking "2D Goal Pose" in RViz or from the command line. The block below does both, waits for the trip, and picks the two lines that do not depend on timing out of the log:

```bash run ros
source /opt/ros/humble/setup.bash
colcon build
source install/setup.bash
export RCUTILS_CONSOLE_OUTPUT_FORMAT="[{name}] {message}"
export RCUTILS_LOGGING_BUFFERED_STREAM=0
timeout -s INT 50 ros2 launch office_rover rover.launch.py > trip.log 2>&1 &
sleep 3
ros2 topic pub -w 1 --once --keep-alive 1 /goal_pose geometry_msgs/msg/PoseStamped "{header: {frame_id: map}, pose: {position: {x: 8.5, y: 4.5}, orientation: {w: 1.0}}}" > /dev/null
wait
grep -o "goal (8.50, 4.50)\|arrived" trip.log
```

```output
goal (8.50, 4.50)
arrived
```

The rest of the log differs from run to run. Now the sim ticks on its own clock, ten times a second of real time, from the moment it starts, and the goal reaches the planner a few seconds in, so the people are somewhere else when the robot sets off. In one run here the first plan came at 4.0 s of the sim's time; at 5.0 s and again at 10.0 s the planner found no way, and the robot arrived at 29.8 s. And each node now acts on messages that may be a tick old, as on a real robot. Lesson 13.2 found the same: the exact trip belongs to the simulation in one process; the real robot only promises to arrive, safely, and the margins in the controller and the safety layer are what make that promise.

## On a real robot

Take the robot out of the simulator and three of the four nodes do not change at all. What changes is round the edges.

- **The sim goes**, and two drivers take its place. The lidar's driver publishes `scan`. The motor board's driver, usually `ros2_control` with its `diff_drive_controller`, subscribes to `cmd_vel`, turns it into wheel speeds, and publishes `odom` from the encoders (lessons 8.1 and 10.2). The topics and messages are the same, so the planner, controller and safety layer cannot tell.
- **The map comes from SLAM.** Before the robot can plan across an office, someone drives it round once with `slam_toolbox` running, which does Part 11's work and saves a map. In daily use a localisation node (AMCL, a particle filter, lesson 11.3) finds where the robot is on that saved map, because odometry drifts (lesson 11.1).
- **Frames, with tf2.** Here every position is in the office's frame. On a robot the lidar's points are in the lidar's frame, the odometry in the `odom` frame, the plan in the `map` frame, and ROS 2's tf2 library keeps track of how they relate (lessons 7.1 and 7.3, kept up to date by every node that knows how two frames relate).
- **Nav2 does the rest.** Its planner server, controller server, velocity smoother and collision monitor are these nodes, bigger and configurable, and a behaviour tree decides when to replan and what to do when stuck. This project is a small Nav2, small enough to read in one sitting.
- **And below it all**, lesson 13.4's last two layers: the motor board's own timeout, and an emergency stop button that cuts the motors' power.

::: warn Common mistakes at this stage
- **Trusting the costmap's margins to the centimetre.** A grid can only say "about": distances between cell centres can be half a cell out at each end. Pad the footprint by a cell, or measure from the real outline.
- **Making the controller find the way round.** A controller sees a second or two ahead; the planner sees the whole map. Let the controller follow and brake, and replan.
- **A safety layer that fights the controller.** If the safety layer stops the robot in places the controller is right to go, such as doorways, it will be switched off, which is worse than having a weaker one. Test it on the real route.
- **Timing in the numbers.** Separate nodes on their own clocks never give exactly the same trip twice. Check behaviour (arrived, did not come within 10 cm), or step the time yourself, as `run_all` does.
- **A topic name typed wrong.** Nothing fails: the controller just never hears the scan. `ros2 topic info /scan` lists who publishes and who subscribes, and is the first thing to check.
:::

## Tasks

::: task 2 A bigger robot
In `robot.hpp`, make the rover Part 12's size, `robot_radius = 0.2`, and run the plain program. What does the trip do, and why?

::: solution
The trip prints only

```text
[planner]   0.0 s  no way to the goal
not there at 40.0 s: at (1.00, 1.00)
```

and the robot never moves. The costmaps are now grown by 0.2 + 0.05 = 0.25 m, and the passage by the shelf is 0.5 m wide, measured between cell edges; there is no cell in it more than 0.25 m from both sides, so A* finds no way at all. Without the padding the planner found a way, and the safety layer stopped the robot halfway along it ("The gap by the shelf"). With the padding the planner says no at the start, which is the better of the two: a robot that says "I cannot get there" is more use than one that gets stuck halfway.
:::
:::

::: task 3 Planning once
Make the planner plan only at the start, and only from the walls: in `trip.cpp`, plan when `tick == 0` instead of `tick % 10 == 0`, and call `planner.plan({odom.x, odom.y}, goal)` without the lidar's points. Run it. What happens, and which part of the system would you blame?

::: solution
The first plan is 9.91 m, the plan for an empty office, and it passes nearer the person in the first room than the controller's 10 cm allow:

```text
not there at 40.0 s: at (1.67, 1.29)
nearest anyone came: 0.18 m
```

The controller drives towards her, its look ahead sees her, and it stops 18 cm away and waits for good: it keeps the plan it has, and the plan passes too close to her. Nothing is broken in the controller; it did exactly its job, which is to follow and brake. What is missing is the planner's job: noticing that the world is not the map, and planning again. With the lidar's points marked on the map each second, the very first plan goes round her.
:::
:::

::: task 3 A later stop
Change the safety layer to stop when contact is 0.2 s away instead of 0.5 s: `Safety safety(0.5, 0.2, 1.0, 0.5)`. Run the "no scans" trip. How near does the robot come to the person now, and what does that say about choosing the number?

::: solution
It still stops, but later: `slow` at 7.3 s as before, `stop` at 9.9 s instead of 9.3 s, and it comes within 4 cm of her, against 7 cm. The robot is crawling by then, and at a crawl, contact within 0.2 s means very close indeed. Both numbers kept it off her in this trip, but the 0.5 s stop kept three more centimetres, and the margin is there for the trips that are not this one: a person stepping in faster, a scan a tick late. A stop zone is chosen for the worst case, not the usual one.
:::
:::

::: task 4 The wrong topic name
Suppose the launch file started the controller with its scan topic misspelt, so that it subscribes to `scna`. Without running anything: what does each node do, and does the robot move?

::: solution
The controller never has a scan, so its `Pair` is never ready and it never acts: it sends no commands at all (this is different from the "no scans" trip, where it acted with an empty list of obstacles). The safety layer's watchdog only starts once a first command has come, so it sends nothing either. The sim's wheels keep what they were last told, which is nothing, zero, so the robot stays where it is. That is the right outcome, and it is not luck: each node does nothing until it has everything it needs, and doing nothing means standing still. `ros2 topic info /scna` would show a subscriber and no publisher, which is how you would find it.
:::
:::

## Check yourself

::: check
Q: Why does the planner, and not the controller, find a way round a person?
* The planner sees the whole map and can find a different way; the controller only sees a second ahead and would swerve about
- The controller is too slow
- ROS 2 does not let controllers change the path
Why: Each does what it can see enough to do well. The controller follows and brakes; the planner, every second, decides the way.

Q: What is footprint padding, and why was it needed here?
* Growing the costmap's walls for a robot a little bigger than the real one, because distances on a grid can be half a cell out
- Adding a bumper to the robot
- Making the robot smaller
Why: The planner said there was room by the shelf; the safety layer, measuring from the real outline, said there was not, and it was right.

Q: How can four nodes passing messages give exactly the same trip as one plain program?
* They do the same arithmetic on the same numbers in the same order: time comes from stamps, each node acts once per tick whatever order messages come in, and the executor is stepped by hand
- ROS 2 always delivers messages in the same order
- Because the nodes are in C++
Why: As separate programs on their own clocks, the same nodes give a slightly different trip every time.

Q: When the controller hung at 15 s, why did the robot go on for 25 cm?
* The wheels keep the last command until the watchdog's 0.5 s timeout runs out
- The safety layer sent the last command again
- The planner sent a new plan
Why: A shorter timeout stops sooner but may stop a robot whose controller is only a little late. Lesson 13.4's motor board timeout, 0.2 s, catches a frozen computer the same way.

Q: Why does the safety layer halve the turning rate as well as the speed?
* So the robot keeps to the same curve; halving only the speed makes the curve tighter
- To save battery
- Because Twist messages require it
Why: Turning rate over speed is the curve's curvature (lessons 8.1 and 9.5). Halve one and not the other, and in a doorway the robot turns into the frame.
:::

## Key terms

| Term | Meaning |
|---|---|
| Footprint padding | Growing the costmap for a robot a little bigger than the real one, to allow for the grid's coarseness. |
| Replanning | Planning again, here every second, with what the robot sees now. |
| Regulated Pure Pursuit | ROS 2's pure pursuit controller, which slows on tight curves and turns on the spot when far off. |
| Approach check | A collision check that asks how soon the current command would touch something. |
| Simulated time | Time counted by the simulation, carried in message stamps, rather than read from a clock. |
| Launch file | A script that starts several nodes together: `ros2 launch package file`. |
| Nav2 | ROS 2's navigation stack: planner, controller, smoother, collision monitor and the logic between them. |
| `slam_toolbox` | A ROS 2 package that builds a map while the robot drives, as in Part 11. |
| `ros2_control` | ROS 2's framework for motor drivers; its `diff_drive_controller` turns `cmd_vel` into wheel speeds and publishes `odom`. |
