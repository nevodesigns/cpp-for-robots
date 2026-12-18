title: Avoiding what moves
minutes: 80
robot: The path of lessons 12.4 and 12.5 was planned on a map of walls. Walls stay put. People do not. As the robot sets off across room D, someone walks across the room in front of it. The global planner does not know, and replanning the whole trip ten times a second would be slow and pointless. This lesson adds the second planner every mobile robot has: a local one, which ten times a second tries every move the motors can make in the next tenth of a second, looks 1.5 s ahead along each, throws out those that hit anything, and picks the best of the rest. It is the Dynamic Window Approach, from 1997, and it is still how many robots, ROS 2's included, get past people.
can:
  - explain why a robot has a global planner and a local one, and what each is for
  - work out the dynamic window: the speeds and turning rates the motors can reach in one control step
  - predict where each choice of speed and turning rate takes the robot, and reject those that hit something, moving things included
  - score the rest, and choose, again and again, a step at a time
  - say what a local planner cannot do, and what the global planner must do then
---

## Before you start

::: check
Q: In lesson 8.1, how does a differential-drive robot drive an arc?
* Its two wheels turn at different speeds; a steady speed and turning rate trace a circle
- It steers its front wheels
- It cannot; it must stop and turn on the spot
Why: This lesson predicts the robot's path by driving those arcs forward in time.

Q: In lesson 12.4, what does a cost of 253 or more mean for the robot's centre?
- The cell is expensive but allowed
* The robot does not fit there
- The cell is unknown
Why: The local planner rejects any move that takes the robot's centre into such a cell.

Q: In lesson 4.2, what does a pointer hold when it points at nothing?
* `nullptr`
- 0.0
- An empty object
Why: This lesson passes the person as a pointer, `nullptr` when there is nobody there.
:::

## Two planners

Lessons 12.2 to 12.5 built a **global planner**: given a map, find and smooth a way from here to the goal. It is thorough and fairly slow: on a big building it can take a second or more. It plans on what the map knew when it ran.

The robot also needs something fast, that looks only at the next second or two, and sees what the map does not: a person, a trolley, a door that has just closed. That is the **local planner**, also called the **controller**. It is given the global path and asked one question, ten or twenty times a second: *what speed and turning rate should the motors have right now, to get on along the path without hitting anything?*

In ROS 2, the global planner usually runs about once a second, and the local planner twenty times a second. Lesson 12.5's pure pursuit was a local planner, but a blind one: it steered at a point on the path and assumed the way was clear.

## The dynamic window

A robot cannot do anything at all next. Its speed can only change as fast as its motors allow. This robot's speed can change by 1 m/s each second, and its turning rate by 3 rad/s each second; its speed is at most 0.5 m/s, and its turning rate at most 1.5 rad/s either way. It chooses every **tick** of 0.1 s.

So from a speed of 0.3 m/s and a turning rate of 0.5 rad/s, in the next tick it can reach any speed from 0.2 to 0.4 m/s and any turning rate from 0.2 to 0.8 rad/s, and nothing else. That small rectangle of reachable choices is the **dynamic window**. It moves with the robot: a robot going fast cannot choose to be stopped a tenth of a second later.

The program tries 11 speeds and 21 turning rates spread evenly across the window: 231 choices.

## Looking ahead

For each choice, the program asks: if the robot held this speed and turning rate, where would it go? Lesson 8.1's motion, a step at a time:

```
x += speed × cos(facing) × 0.1
y += speed × sin(facing) × 0.1
facing += turning × 0.1
```

repeated 15 times: 1.5 s ahead. A steady speed and turning rate trace an arc of a circle, so the 231 choices fan out in front of the robot like the ribs of a fan.

An arc is thrown out if, anywhere along it, the robot's centre lands in a cell of cost 253 or more, or comes within 10 cm of the person: their edges closer than 10 cm, with the person 0.25 m in radius and the robot 0.2 m. To check the person, the program needs to know where the person will *be* at each moment of the arc, not where they are now. It assumes they keep walking as they are walking: **constant velocity prediction**. A real robot gets the person's position and velocity from its sensors, tracking them from scan to scan with a filter like Part 10's; here the program is simply told.

Why 1.5 s? A robot at 0.5 m/s needs 0.5 s to stop. Looking further ahead than it takes to stop means it always has a way out: an arc that slows down before trouble. Look too short a way ahead, and by the time a danger shows, it is too late to avoid it.

## Choosing

Each arc that survives gets a score, lower is better, made of five parts:

| Part | Weight | Asks |
|---|---|---|
| Distance from the arc's end to a point 1 m further along the path | 1.0 | does it get on? |
| Distance from the arc's end to the path | 1.0 | does it stay near the path? |
| The highest cost along the arc, out of 252 | 0.3 | does it keep off the walls? |
| How much slower than the top speed | 0.3 | is it quick? |
| How far inside 0.6 m of the person it comes | 2.0 | does it give them room? |

The best arc's speed and turning rate go to the motors for one tick. Then the robot has moved, the person has moved, and the whole thing is done again, from the new place, with a new window. The arc is never driven to its end; only its first tenth of a second is. Planning a long way ahead but acting only on the first step, then planning again, is called a **receding horizon**, and it is the idea behind most modern controllers.

If every arc hits something, the robot brakes as hard as its window allows.

ROS 2 calls the parts of the score **critics**, and its DWB controller is this method with a dozen of them. Its MPPI controller is a descendant: instead of 231 steady arcs, it tries thousands of random wiggling ones and blends the best.

## In C++

The costmap, A*, smoothing and resampling are lessons 12.4 and 12.5's. The global path is the smoothed path resampled every 5 cm; the program drives its first 101 points, 5 m, out of room D and along the corridor.

`Pose` is where the robot is and which way it faces. `Person` walks in a straight line at a steady speed for a while, then stands still; its member function `at(t)` says where they are at time `t`. `move` is the motion above. `nearest_on` finds the path point nearest the robot, searching forward from the last one, as lesson 9.5's follower did.

`choose` is one tick of the local planner: the window, the 231 arcs, the checks and the scores. It takes the person as `const Person* person`, a pointer that is `nullptr` when the robot sees nobody, and only checks for a person when there is one. `drive` calls `choose` every tick, moves the robot, and keeps the records: the time, the slowest speed (not counting the end of the stretch, where it slows to stop), how far it strayed from the path, and how near it came to a wall and to the person. The last argument of `drive` says whether to print where everything is, once a second.

The program drives three times: with nobody there; with the person crossing room D but the robot blind to them; and with the robot seeing them.

::: scene dwa
who: 1
sees: 1
:::

```cpp run
#include <algorithm>
#include <cstddef>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <queue>
#include <string>
#include <utility>
#include <vector>

struct Cell {
    int col, row;
};

struct Step {
    Cell to;
    double cost;
};

class Grid {                                        // lesson 12.3's, which tells its size
public:
    Grid(const std::vector<std::string>& lines, double cell_size)
        : cell_(cell_size), cols_(lines[0].size()), rows_(lines.size()) {
        for (int r = rows_ - 1; r >= 0; --r) cells_ += lines[r];
    }
    int size() const { return cols_ * rows_; }
    int cols() const { return cols_; }
    int rows() const { return rows_; }
    double cell_size() const { return cell_; }
    int id(Cell c) const { return c.row * cols_ + c.col; }         // each cell's number, 0 to size() - 1
    Cell cell(int id) const { return {id % cols_, id / cols_}; }
    bool inside(Cell c) const { return c.col >= 0 && c.col < cols_ && c.row >= 0 && c.row < rows_; }
    bool free(Cell c) const { return inside(c) && cells_[id(c)] != '#'; }
    void set(Cell c, char what) { cells_[id(c)] = what; }
    Cell cell_at(double x, double y) const {
        return {static_cast<int>(std::floor(x / cell_)), static_cast<int>(std::floor(y / cell_))};
    }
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
    void print() const {
        for (int r = rows_ - 1; r >= 0; --r) std::cout << cells_.substr(r * cols_, cols_) << "\n";
    }

private:
    double cell_;
    int cols_, rows_;
    std::string cells_;
};

// the same map with every cell cut into k by k smaller ones
std::vector<std::string> finer(const std::vector<std::string>& lines, int k) {
    std::vector<std::string> out;
    for (const std::string& line : lines) {
        std::string wide;
        for (char c : line) wide += std::string(k, c);
        for (int i = 0; i < k; ++i) out.push_back(wide);
    }
    return out;
}

// for every cell, the distance in metres to the nearest occupied cell, up to max_distance.
// Every occupied cell starts the search at once; each cell found remembers which occupied cell
// it came from, and its distance is the straight line to that one.
std::vector<double> wall_distance(const Grid& grid, double max_distance) {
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
        if (d > distance[current]) continue;        // an old entry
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

// the costs ROS 2's navigation stack uses: 254 a wall, 253 too close for the robot's centre,
// then falling away from 252 the further from the walls, 0 beyond the inflation radius
class Costmap {
public:
    static constexpr int lethal = 254, inscribed = 253;
    Costmap(const Grid& grid, double robot_radius, double inflation_radius, double falloff)
        : cost_(grid.size(), 0) {
        std::vector<double> d = wall_distance(grid, inflation_radius);
        for (int id = 0; id < grid.size(); ++id) {
            if (d[id] == 0) cost_[id] = lethal;
            else if (d[id] <= robot_radius) cost_[id] = inscribed;
            else if (d[id] < inflation_radius) cost_[id] = static_cast<int>(252 * std::exp(-falloff * (d[id] - robot_radius)));
        }
        distance_ = d;
    }
    int cost(int id) const { return cost_[id]; }
    double distance(int id) const { return distance_[id]; }
    bool blocked(int id) const { return cost_[id] >= inscribed; }

private:
    std::vector<int> cost_;
    std::vector<double> distance_;
};

struct Result {
    std::vector<int> path;
    int expanded = 0;
};

std::vector<int> walk_back(const std::vector<int>& came_from, int start, int goal) {
    std::vector<int> path;
    if (came_from[goal] == -1 && goal != start) return path;
    for (int c = goal; c != start; c = came_from[c]) path.push_back(c);
    path.push_back(start);
    return {path.rbegin(), path.rend()};
}

double octile(Cell a, Cell b, double cell) {
    double dx = std::abs(a.col - b.col), dy = std::abs(a.row - b.row);
    return cell * (std::max(dx, dy) + (std::sqrt(2.0) - 1) * std::min(dx, dy));
}

// lesson 12.3's A*, on a costmap: blocked cells are walls, and each step costs its length
// times (1 + penalty * cost / 252), so a step beside a wall costs up to 1 + penalty times as much
Result a_star(const Grid& grid, const Costmap& map, Cell start, Cell goal, double penalty) {
    Result r;
    std::vector<int> came_from(grid.size(), -1);
    std::vector<double> best(grid.size(), 1e18);
    std::vector<bool> finished(grid.size(), false);
    using Entry = std::pair<double, int>;
    std::priority_queue<Entry, std::vector<Entry>, std::greater<Entry>> frontier;
    if (map.blocked(grid.id(start)) || map.blocked(grid.id(goal))) return r;
    best[grid.id(start)] = 0;
    frontier.push({octile(start, goal, grid.cell_size()), grid.id(start)});
    while (!frontier.empty()) {
        int current = frontier.top().second;
        frontier.pop();
        if (finished[current]) continue;
        finished[current] = true;
        ++r.expanded;
        if (current == grid.id(goal)) break;
        for (const Step& s : grid.neighbours(grid.cell(current))) {
            int next = grid.id(s.to);
            if (map.blocked(next)) continue;
            double through_here = best[current] + s.cost * (1 + penalty * map.cost(next) / 252.0);
            if (through_here < best[next]) {
                best[next] = through_here;
                came_from[next] = current;
                frontier.push({through_here + octile(s.to, goal, grid.cell_size()), next});
            }
        }
    }
    r.path = walk_back(came_from, grid.id(start), grid.id(goal));
    return r;
}

struct Vec2 {                                       // lesson 9.5's
    double x, y;
};
Vec2 operator+(Vec2 a, Vec2 b) { return {a.x + b.x, a.y + b.y}; }
Vec2 operator-(Vec2 a, Vec2 b) { return {a.x - b.x, a.y - b.y}; }
Vec2 operator*(double k, Vec2 a) { return {k * a.x, k * a.y}; }
double length(Vec2 a) { return std::hypot(a.x, a.y); }

const double pi = 3.14159265358979;

// the path's cells as points in metres, at the cells' centres
std::vector<Vec2> to_points(const Grid& grid, const std::vector<int>& path) {
    std::vector<Vec2> points;
    for (int id : path) {
        Cell c = grid.cell(id);
        points.push_back({(c.col + 0.5) * grid.cell_size(), (c.row + 0.5) * grid.cell_size()});
    }
    return points;
}

int cell_of(const Grid& grid, Vec2 p) { return grid.id(grid.cell_at(p.x, p.y)); }

// is the straight line from a to b clear of the grown walls? look every centimetre
bool line_clear(const Grid& grid, const Costmap& map, Vec2 a, Vec2 b) {
    int n = static_cast<int>(length(b - a) / 0.01) + 1;
    for (int k = 0; k <= n; ++k) {
        if (map.blocked(cell_of(grid, a + (static_cast<double>(k) / n) * (b - a)))) return false;
    }
    return true;
}

// smoothing: again and again, pull each point a little towards where it was planned (keep)
// and a little towards the middle of its two neighbours (pull), until nothing moves.
// The ends stay put, and a point only moves if the path through it stays clear.
std::vector<Vec2> smooth(const Grid& grid, const Costmap& map, const std::vector<Vec2>& planned, double keep, double pull) {
    std::vector<Vec2> s = planned;
    double moved = 1;
    while (moved > 1e-6) {
        moved = 0;
        for (std::size_t i = 1; i + 1 < s.size(); ++i) {
            Vec2 next = s[i] + keep * (planned[i] - s[i]) + pull * (s[i - 1] + s[i + 1] - 2 * s[i]);
            if (!line_clear(grid, map, s[i - 1], next) || !line_clear(grid, map, next, s[i + 1])) continue;
            moved += length(next - s[i]);
            s[i] = next;
        }
    }
    return s;
}

// points every `spacing` metres along a path of straight pieces
std::vector<Vec2> resample(const std::vector<Vec2>& points, double spacing) {
    std::vector<Vec2> out{points.front()};
    double carried = 0;                             // how far past the last point out the previous piece ended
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

double heading(Vec2 from, Vec2 to) { return std::atan2(to.y - from.y, to.x - from.x); }

double turn_between(double a, double b) {          // the turn from heading a to heading b, -pi to pi
    double d = b - a;
    while (d > pi) d -= 2 * pi;
    while (d < -pi) d += 2 * pi;
    return d;
}

struct Pose {
    double x, y, facing;
};

struct Person {                                     // walks in a straight line at a steady speed, then stops
    Vec2 from, velocity;
    double walks_for, radius;
    Vec2 at(double t) const { return from + std::min(t, walks_for) * velocity; }
};

const double robot_radius = 0.2, max_speed = 0.5, max_turn = 1.5;
const double max_accel = 1.0, max_turn_accel = 3.0;    // how fast speed (m/s per s) and turning rate (rad/s per s) can change
const double tick = 0.1, horizon = 1.5;                // choose every 0.1 s, looking 1.5 s ahead

Pose move(Pose p, double v, double w, double dt) {
    return {p.x + v * std::cos(p.facing) * dt, p.y + v * std::sin(p.facing) * dt, p.facing + w * dt};
}

// the nearest point of the path to p, searching from `from` onwards
std::size_t nearest_on(const std::vector<Vec2>& path, Vec2 p, std::size_t from) {
    std::size_t best = from;
    for (std::size_t j = from; j < path.size() && j < from + 60; ++j) {
        if (length(path[j] - p) < length(path[best] - p)) best = j;
    }
    return best;
}

struct Choice {
    double v, w, score;
};

// the dynamic window: every speed and turning rate the robot can reach within one tick, each tried 1.5 s ahead
Choice choose(const Grid& grid, const Costmap& map, const std::vector<Vec2>& path, std::size_t along,
              Pose now, double v_now, double w_now, double t_now, const Person* person) {
    Choice best{std::max(0.0, v_now - max_accel * tick), 0, 1e18};   // if every choice hits something: brake as hard as it can
    Vec2 target = path[std::min(path.size() - 1, along + 20)];         // a point 1 m further along the path
    for (int i = 0; i <= 10; ++i) {
        double v = std::clamp(v_now - max_accel * tick + i * (2 * max_accel * tick / 10), 0.0, max_speed);
        for (int j = 0; j <= 20; ++j) {
            double w = std::clamp(w_now - max_turn_accel * tick + j * (2 * max_turn_accel * tick / 20), -max_turn, max_turn);
            Pose p = now;
            double worst_cost = 0, closest_person = 1e9;
            bool hits = false;
            for (int k = 1; k <= static_cast<int>(horizon / tick + 0.5); ++k) {
                p = move(p, v, w, tick);
                int c = map.cost(cell_of(grid, {p.x, p.y}));
                if (c >= Costmap::inscribed) { hits = true; break; }
                worst_cost = std::max(worst_cost, static_cast<double>(c));
                if (person) {
                    double gap = length(Vec2{p.x, p.y} - person->at(t_now + k * tick)) - robot_radius - person->radius;
                    if (gap < 0.1) { hits = true; break; }    // 10 cm to spare, at the least
                    closest_person = std::min(closest_person, gap);
                }
            }
            if (hits) continue;
            Vec2 end{p.x, p.y};
            double to_target = length(target - end);
            double off_path = length(path[nearest_on(path, end, along)] - end);
            double score = 1.0 * to_target                                  // get on: end near a point 1 m along the path
                         + 1.0 * off_path                                   // stay near the path
                         + 0.3 * worst_cost / 252                           // keep off the walls (lesson 12.4's cost)
                         + 0.3 * (max_speed - v)                            // prefer going fast
                         + (closest_person < 0.6 ? 2.0 * (0.6 - closest_person) : 0);   // and well clear of people
            if (score < best.score) best = {v, w, score};
        }
    }
    return best;
}

struct Run {
    double time = 0, nearest_wall = 1e9, nearest_person = 1e9, worst_off = 0, slowest = 1e9;
    bool arrived = false;
};

// drive the path, choosing every tick; `sees` says whether the robot knows the person is there
Run drive(const Grid& grid, const Costmap& map, const std::vector<Vec2>& path, const Person* person, bool sees, bool print) {
    Run r;
    Pose pose{path[0].x, path[0].y, std::atan2(path[1].y - path[0].y, path[1].x - path[0].x)};
    double v = 0, w = 0;
    std::size_t along = 0;
    for (int step = 0; step < 400; ++step) {
        double t = step * tick;
        along = nearest_on(path, {pose.x, pose.y}, along);
        if (length(path.back() - Vec2{pose.x, pose.y}) < 0.1) { r.arrived = true; r.time = t; break; }
        Choice c = choose(grid, map, path, along, pose, v, w, t, sees ? person : nullptr);
        v = c.v;
        w = c.w;
        if (print && step % 10 == 0) {
            std::cout << std::setw(5) << t << " s  (" << pose.x << ", " << pose.y << ")  speed " << v << "  turning " << std::setw(5) << w;
            if (person) std::cout << "  person at (" << person->at(t).x << ", " << person->at(t).y << ")";
            std::cout << "\n";
        }
        pose = move(pose, v, w, tick);
        r.time = t + tick;
        Vec2 here{pose.x, pose.y};
        r.nearest_wall = std::min(r.nearest_wall, map.distance(cell_of(grid, here)));
        r.worst_off = std::max(r.worst_off, length(path[nearest_on(path, here, along)] - here));
        if (step > 10 && length(path.back() - here) > 0.5) r.slowest = std::min(r.slowest, v);
        if (person) r.nearest_person = std::min(r.nearest_person, length(here - person->at(t + tick)) - robot_radius - person->radius);
    }
    return r;
}

void report(const Run& r, const std::string& name, bool person) {
    std::cout << std::setw(16) << name << ": " << (r.arrived ? "arrived in " : "not there after ") << r.time << " s, slowest " << r.slowest
              << " m/s, up to " << r.worst_off * 100 << " cm off the path, " << r.nearest_wall << " m from a wall";
    if (person) std::cout << ", " << r.nearest_person << " m from the person";
    std::cout << "\n";
}

int main() {
    const std::vector<std::string> office{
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
    const int k = 5;
    Grid grid(finer(office, k), 0.25 / k);
    Costmap map(grid, robot_radius, 1.0, 5.0);
    Cell start = grid.cell_at(1.0, 1.0), goal = grid.cell_at(8.5, 4.5);
    std::cout << std::fixed << std::setprecision(2);

    // lessons 12.4 and 12.5: the global path, planned once and smoothed; this lesson drives its first 5 m
    std::vector<Vec2> planned = to_points(grid, a_star(grid, map, start, goal, 2.0).path);
    std::vector<Vec2> global = resample(smooth(grid, map, planned, 0.1, 0.45), 0.05);
    std::vector<Vec2> first(global.begin(), global.begin() + 101);
    std::cout << "the first 5 m of the global path ends at (" << first.back().x << ", " << first.back().y << ")\n\n";

    Person person{{3.5, 1.75}, {-0.5, 0.0}, 5.5, 0.25};  // walks west across room D at 0.5 m/s for 5.5 s; 0.25 m in radius
    report(drive(grid, map, first, nullptr, false, false), "nobody there", false);
    report(drive(grid, map, first, &person, false, false), "doesn't see them", true);
    std::cout << "\nsees them, every second:\n";
    report(drive(grid, map, first, &person, true, true), "sees them", true);
}
```

```output
the first 5 m of the global path ends at (4.89, 3.31)

    nobody there: arrived in 11.20 s, slowest 0.38 m/s, up to 13.22 cm off the path, 0.32 m from a wall
doesn't see them: arrived in 11.20 s, slowest 0.38 m/s, up to 13.22 cm off the path, 0.32 m from a wall, -0.39 m from the person

sees them, every second:
 0.00 s  (1.03, 1.03)  speed 0.10  turning -0.03  person at (3.50, 1.75)
 1.00 s  (1.23, 1.16)  speed 0.10  turning -0.06  person at (3.00, 1.75)
 2.00 s  (1.25, 1.17)  speed 0.10  turning -1.50  person at (2.50, 1.75)
 3.00 s  (1.37, 1.07)  speed 0.04  turning -0.30  person at (2.00, 1.75)
 4.00 s  (1.50, 0.88)  speed 0.50  turning  1.50  person at (1.50, 1.75)
 5.00 s  (1.96, 0.94)  speed 0.50  turning  0.75  person at (1.00, 1.75)
 6.00 s  (2.23, 1.36)  speed 0.50  turning  0.09  person at (0.75, 1.75)
 7.00 s  (2.41, 1.83)  speed 0.50  turning  0.15  person at (0.75, 1.75)
 8.00 s  (2.55, 2.31)  speed 0.50  turning -0.33  person at (0.75, 1.75)
 9.00 s  (2.81, 2.73)  speed 0.50  turning -0.57  person at (0.75, 1.75)
10.00 s  (3.24, 2.97)  speed 0.50  turning -0.33  person at (0.75, 1.75)
11.00 s  (3.74, 3.03)  speed 0.50  turning -0.06  person at (0.75, 1.75)
12.00 s  (4.24, 3.06)  speed 0.48  turning  0.30  person at (0.75, 1.75)
13.00 s  (4.58, 3.15)  speed 0.24  turning  0.15  person at (0.75, 1.75)
14.00 s  (4.74, 3.22)  speed 0.12  turning  0.06  person at (0.75, 1.75)
       sees them: arrived in 14.90 s, slowest 0.00 m/s, up to 43.47 cm off the path, 0.32 m from a wall, 0.35 m from the person
```

## Reading the output

**Nobody there.** The robot drives the 5 m in 11.2 s, mostly at its top speed of 0.5 m/s, slowing to 0.38 m/s at the bends, and stays within 13 cm of the path.

**Blind to the person.** It does exactly the same, and drives into them: "−0.39 m" means the robot and the person overlap by 39 cm. Neither the global planner nor a blind follower could have done anything else.

**Seeing them.** The person starts at (3.5, 1.75), walking west at 0.5 m/s, straight across the robot's way. Read the lines a second at a time:

- At **1 s**, every arc that keeps going towards the door passes too close to where the person will be, so the robot creeps at 0.10 m/s. Between 1 and 2 s it stops altogether, and at **2 s** it is turning hard to the right (−1.50 rad/s), having moved 2 cm in a second.
- At **3 s** the person is at (2.0, 1.75), almost in front of it. The robot has turned away and edges south-east, *behind* where they are going.
- By **4 s** the person is walking away to the west. The robot is at full speed again, turning hard left (1.50 rad/s) to get back towards the path; at the worst it was 43 cm from it.
- By **8 s** it is back on the path, in room D's door, and from there it drives the corridor as it did with nobody there.

It arrives in 14.9 s, 3.7 s later than with nobody there, and was never nearer than 0.35 m to the person. Nobody told it to wait, or to go behind: those came from trying 231 moves ten times a second and keeping the best.

::: warn Common mistakes at this stage
- **Checking against where the person is, not where they will be.** A move that misses them now can hit them in a second.
- **A horizon shorter than the stopping distance.** The robot sees trouble when it can no longer avoid it.
- **Choices the motors cannot make.** Without the window, the planner picks a full-speed swerve from standstill, and the real robot does something else.
- **Weights that make one part win every time.** With the person's weight too small the robot skims past them; too large, and it will not pass anyone in a corridor.
- **Expecting the local planner to find a new way.** It only looks 1.5 s ahead along the path it was given (task 5).
:::

## Tasks

::: task 2 The window by hand
The robot is going at 0.3 m/s and turning at 0.5 rad/s. What speeds and turning rates can it choose from next tick? And from 0.45 m/s and −1.4 rad/s?

::: solution
Speed can change by 1 m/s each second, so by 0.1 m/s in a tick: 0.2 to 0.4 m/s. Turning rate can change by 3 rad/s each second, 0.3 in a tick: 0.2 to 0.8 rad/s. From 0.45 m/s, speeds 0.35 to 0.55 are reachable, but the top speed is 0.5, so 0.35 to 0.5. From −1.4 rad/s, −1.7 to −1.1, but no lower than −1.5: −1.5 to −1.1. The program does this with `std::clamp`, so several of the 11 or 21 choices can land on the same limit.
:::
:::

::: task 3 Forget the path
Set the weight on the distance to the path (the second line of the score) to 0. What changes, with nobody there and with the person?

::: solution
With nobody there it arrives a little sooner, 11.0 s, but strays further from the path (15 cm against 13) and closer to the walls (0.28 m against 0.32). With the person it arrives in 15.1 s and passes only 0.24 m from them, against 0.35 m. Nothing pulls it back to the path, which kept to the middle of room D, so it cuts corners and takes the closer way round the person. The path term is what makes the robot follow the global plan rather than just aim at a point.
:::
:::

::: task 3 Look only 0.5 s ahead
Change `horizon` to 0.5. What does the robot do with and without the person?

::: solution
With nobody there it is quicker and more exact: 10.1 s, never slower than 0.5 m/s, within 2.5 cm of the path. Its short arcs end close to it, so staying near the path dominates the score. With the person it arrives in 15.3 s but comes within 0.14 m of them, against 0.35 m: it sees them only half a second ahead, when there is just time to stop, not to go round with room to spare.
:::
:::

::: task 3 A faster walker
Make the person walk at 1 m/s, `{-1.0, 0.0}`, for 2.75 s, so that they stop at the same place. What happens?

::: solution
The robot still gets past, arriving in 14.8 s, and the blind robot still hits them (−0.12 m). But the seeing robot comes within 0.17 m: a person twice as fast is twice as far along in the same 1.5 s look-ahead, and the robot has less time to react. Robots that work among people limit their own speed for this reason, and keep a bigger margin from anyone moving fast.
:::
:::

::: task 4 Someone stops in the way
Make the person walk for only 2 s, so they stop at (2.5, 1.75), between the robot and room D's door, and stand there. What does the robot do? What would fix it?

::: solution
It never arrives: after 40 s it is still at (1.58, 1.25), stopped and turning on the spot. Every arc that gets on along the path passes within 10 cm of the person, and every other arc scores worse than staying put, so it waits for a person who is not moving. Whether there is a way round them to the door, the local planner cannot tell: it only looks 1.5 s along the path it was given. This is a **local minimum**, and the fix is above it: mark the person on the costmap as an obstacle, and have the global planner plan again, round them if there is room, or report that the way is blocked. Real robots do just that. ROS 2 replans about once a second, and when the robot makes no progress for some seconds it runs recovery steps: wait, back up, turn, clear the costmap, plan again.
:::
:::

## Check yourself

::: check
Q: Why does a robot have a local planner as well as a global one?
* The global one plans on the map, too slowly to react to things that move; the local one chooses the motors' next move many times a second
- To find the shortest path
- The global planner only works outdoors
Why: Global: where to go. Local: what to do now.

Q: What is the dynamic window?
* The speeds and turning rates the robot can reach in the next control step, given its acceleration limits
- The part of the map the robot can see
- The time the robot looks ahead
Why: It is small and it moves with the robot.

Q: Why does the planner check each arc against where the person *will be*?
* The robot takes time to drive the arc, and the person moves meanwhile
- To save time
- The person's position now is unknown
Why: Constant velocity prediction: they keep walking as they are walking.

Q: The planner looks 1.5 s ahead. How much of the best arc does the robot drive before choosing again?
- All of it
* 0.1 s of it
- Half of it
Why: A receding horizon: plan far, act on the first step, plan again.

Q: The person stops in the way and the robot waits for ever. What should happen?
* The global planner should plan again, with the person on the costmap
- The local planner should look further ahead
- The robot should push past
Why: A local planner cannot leave the path it was given; that is the global planner's job.
:::

## Key terms

| Term | Meaning |
|---|---|
| Global planner | Plans the whole way to the goal on the map, every second or so. |
| Local planner | Chooses the motors' next move many times a second, following the global path and avoiding what it sees; also called the controller. |
| Dynamic window | The speeds and turning rates reachable in the next control step. |
| Constant velocity prediction | Assuming something keeps moving as it is moving. |
| Horizon | How far ahead in time a planner looks. |
| Receding horizon | Planning ahead, acting on the first step only, then planning again. |
| Critic | One part of a local planner's score. |
| Local minimum | A place where every small move looks worse than staying, though a better way exists further off. |
