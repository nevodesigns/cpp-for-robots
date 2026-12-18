title: Smoothing a path
minutes: 75
robot: Lesson 12.4 planned a safe way across the office, but it is a staircase of 5 cm cells, turning only in steps of 45 degrees. A robot told to follow it exactly would jerk at every step. This lesson makes the path drivable in two ways: by shortcutting, which goes straight wherever the robot can see, and by smoothing, which pulls the points into a gentle curve without leaving the costmap's safe ground. Then it hands each path to lesson 9.5's pure pursuit and measures what the robot does with it.
can:
  - say why a path from a grid search is hard to drive, and measure a path's tightest bend
  - shortcut a path by line of sight through the costmap
  - smooth a path by pulling each point towards where it was planned and towards its neighbours, and choose the two weights
  - turn a path into evenly spaced waypoints with headings
  - drive a path with pure pursuit on a robot that turns by wheel speeds, and say what the lookahead costs in tight places
---

## Before you start

::: check
Q: In lesson 12.4, why did the path for the 0.2 m robot go round through room B?
* The gaps beside the corridor's pillar are 25 cm, too narrow for a 40 cm robot
- Room B is shorter
- Room C's door was shut
Why: This lesson smooths that path, and room B's 50 cm gaps are where it is tightest.

Q: In lesson 9.5, what does pure pursuit steer towards?
* A point on the path one lookahead distance ahead of the robot
- The nearest point on the path
- The goal
Why: It chases that point all the way down the path.

Q: In lesson 9.5, what does a longer lookahead do at a corner?
- Follows it more closely
* Cuts it: the robot starts turning before it gets there
- Nothing
Why: The point it chases is already round the corner. In a tight passage that matters.
:::

## A staircase

A grid search moves from cell centre to cell centre, so its path can only head in eight directions: along the grid or diagonally. Lesson 12.4's path for the 0.2 m robot runs from room D to room C in 181 cells, and it changes direction 22 times, each time by 45 degrees, at a single point.

A real robot cannot turn at a point while driving. It turns along an arc. The tightness of a bend is measured by its **radius**: the radius of the circle the robot would drive round it. The planned path's tightest bend has a radius of under 7 cm. A robot told to follow it exactly would lurch at every corner, and between corners it would be driving a zigzag where the room is open and a straight line would do.

The path is right about *where* the robot can go. Its shape is an accident of the grid. Two ways to fix the shape:

- **shortcutting**: wherever the robot can see further along the path, go straight there;
- **smoothing**: keep the path where it is, but bend it gently, like a flexible rod laid along the cells.

## Shortcutting by line of sight

Stand at the start of the path, and look along it. Find the farthest point of the path you can see in a straight line, with nothing in the way. Go straight there. Then do the same from that point, and so on to the goal.

"Nothing in the way" is checked on the costmap of lesson 12.4: walk along the straight line a centimetre at a time, and if any point lands in a cell where the robot does not fit (cost 253 or 254), the line is blocked. Because the walls are already grown by the robot's radius, a clear line for the centre means a clear sweep for the whole robot.

The result is the shortest path through the same gaps: a string pulled tight. Search methods that shortcut while they search, such as **Theta\***, find such paths directly.

A string pulled tight has a drawback. It runs straight from corner to corner, and every corner it bends round is a corner of a grown wall. The costmap's penalty worked to keep the path off the walls; the shortcut undoes it.

## Smoothing

Smoothing keeps every point and moves each one a little at a time. Call the planned points `p` and the smoothed ones `s`, starting as a copy. In each round, every point except the two ends moves by two pulls:

```
s[i] += keep × (p[i] − s[i]) + pull × (s[i−1] + s[i+1] − 2 s[i])
```

- **keep** pulls it back towards where it was planned. That holds the path in the costmap's safe middle.
- **pull** draws it towards the midpoint of its two neighbours: `s[i−1] + s[i+1] − 2 s[i]` is twice the gap from `s[i]` to that midpoint. A point at a sharp corner is far from its neighbours' midpoint, so it moves the most, and corners round off.

The rounds repeat until the points stop moving: until the total movement in a round is under a micrometre. Each point settles where the two pulls balance. With `keep` large, the path barely changes; with `keep` 0, nothing holds it, and it pulls tight like the shortcut (task 3). ROS 2's Simple Smoother works this way, with weights it calls `w_data` and `w_smooth`.

One more rule keeps it safe: a point only moves if the straight pieces to its two neighbours stay clear of the grown walls. Without that, the pull can drag a corner across the corner of a wall (task 4).

This is a form of **gradient descent**: each round takes a small step that makes the path a little less bent and a little closer to the plan, until no step improves it. Many problems in robotics are solved by small steps like these.

## Waypoints and headings

A controller wants points spaced evenly along the path, each with the direction to face. `resample` walks along the path and drops a point every `spacing` metres, measured along the path, carrying any leftover distance from one straight piece into the next. The heading at each point is the direction of the path there, `atan2` of the step to it.

## Driving it

Each path is then driven by lesson 9.5's pure pursuit at 0.4 m/s, with a lookahead of 0.15 m. Lesson 9.5's robot steered like a car. This one turns by driving its wheels at different speeds (lesson 8.1), so the curvature that pure pursuit asks for becomes a turning rate directly: **turning rate = speed × curvature**, limited to 1.5 rad/s, what its motors can do.

Three numbers say how the drive went: how far the robot strayed from the path, how near it came to a wall, and how much its turning rate changed, added up over the whole drive. That last one measures how jerky the steering was: a robot that holds a steady turn scores little; one that snaps left and right scores a lot.

The lookahead is short because of the tightest place on the way: the end of room B's shelves, where a 50 cm passage turns a right angle into another 50 cm passage. A 40 cm robot has 5 cm to spare on each side there, and pure pursuit cuts corners by more than that with a longer lookahead (task 2).

## In C++

The costmap and A* are lesson 12.4's. `Vec2` and its operators are lesson 9.5's, with `+` and multiplying by a number added.

`to_points` turns the path's cells into points at their centres. `line_clear` walks a straight line a centimetre at a time through the costmap. `shortcut` and `smooth` are the two methods above; `smooth` prints how many rounds it took. `resample` spaces points evenly.

`describe` measures a path: its length, its tightest bend, and how far it runs from the walls, on average and at the nearest, looking every centimetre. To judge every path's bends the same way, it first resamples the path every 5 cm and finds the largest turn per metre between neighbouring pieces. A turn of θ radians over a distance `d` is a bend of radius `d / θ`.

`drive` is lesson 9.5's `follow` for this robot.

::: scene smooth
path: 2
lookahead: 0.15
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

// shortcutting: from each point, go straight to the farthest point further along that it can see
std::vector<Vec2> shortcut(const Grid& grid, const Costmap& map, const std::vector<Vec2>& points) {
    std::vector<Vec2> out{points.front()};
    std::size_t i = 0;
    while (i + 1 < points.size()) {
        std::size_t j = points.size() - 1;
        while (j > i + 1 && !line_clear(grid, map, points[i], points[j])) --j;
        out.push_back(points[j]);
        i = j;
    }
    return out;
}

// smoothing: again and again, pull each point a little towards where it was planned (keep)
// and a little towards the middle of its two neighbours (pull), until nothing moves.
// The ends stay put, and a point only moves if the path through it stays clear.
std::vector<Vec2> smooth(const Grid& grid, const Costmap& map, const std::vector<Vec2>& planned, double keep, double pull) {
    std::vector<Vec2> s = planned;
    double moved = 1;
    int rounds = 0;
    while (moved > 1e-6) {
        moved = 0;
        for (std::size_t i = 1; i + 1 < s.size(); ++i) {
            Vec2 next = s[i] + keep * (planned[i] - s[i]) + pull * (s[i - 1] + s[i + 1] - 2 * s[i]);
            if (!line_clear(grid, map, s[i - 1], next) || !line_clear(grid, map, next, s[i + 1])) continue;
            moved += length(next - s[i]);
            s[i] = next;
        }
        ++rounds;
    }
    std::cout << "smoothing settled after " << rounds << " rounds\n";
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

// length, the tightest bend, and how far from the walls
void describe(const Grid& grid, const Costmap& map, const std::vector<Vec2>& path, const std::string& name) {
    double metres = 0, sharpest = 0, total = 0, nearest = 1e9;
    int looks = 0;
    for (std::size_t i = 1; i < path.size(); ++i) {
        double piece = length(path[i] - path[i - 1]);
        metres += piece;
        int n = static_cast<int>(piece / 0.01) + 1;             // look at the walls every centimetre
        for (int k = 0; k <= n; ++k) {
            double d = map.distance(cell_of(grid, path[i - 1] + (static_cast<double>(k) / n) * (path[i] - path[i - 1])));
            nearest = std::min(nearest, d);
            total += d;
            ++looks;
        }
    }
    std::vector<Vec2> p = resample(path, 0.05);                 // judge every path's bends at the same spacing
    for (std::size_t i = 1; i + 1 < p.size(); ++i) {
        double turn = std::fabs(turn_between(heading(p[i - 1], p[i]), heading(p[i], p[i + 1])));
        double spacing = 0.5 * (length(p[i] - p[i - 1]) + length(p[i + 1] - p[i]));
        sharpest = std::max(sharpest, turn / spacing);          // radians of turn per metre
    }
    std::cout << std::setw(10) << name << ": " << path.size() << " points, " << metres << " m, tightest bend "
              << 100 / sharpest << " cm radius, walls " << total / looks << " m away on average, " << nearest << " at the nearest\n";
}

// lesson 9.5's pure pursuit, for a robot that turns by driving its wheels at different speeds (lesson 8.1):
// turning rate = speed * curvature
void drive(const Grid& grid, const Costmap& map, const std::vector<Vec2>& path, const std::string& name, double lookahead) {
    const double speed = 0.4, max_turn = 1.5, dt = 0.02;
    double x = path[0].x, y = path[0].y, facing = heading(path[0], path[1]);
    std::size_t nearest = 0;
    double t = 0, nearest_wall = 1e9, worst_off = 0, last_turn = 0, steering = 0;
    while (t < 120) {
        Vec2 here{x, y};
        for (std::size_t j = nearest; j < path.size() && j < nearest + 50; ++j) {
            if (length(path[j] - here) < length(path[nearest] - here)) nearest = j;
        }
        if (length(path.back() - here) < 0.05) break;
        std::size_t g = nearest;
        while (g + 1 < path.size() && length(path[g] - here) < lookahead) ++g;
        Vec2 d = path[g] - here;
        double left = -std::sin(facing) * d.x + std::cos(facing) * d.y;
        double curvature = 2.0 * left / (d.x * d.x + d.y * d.y);
        double turn = std::clamp(speed * curvature, -max_turn, max_turn);
        x += speed * std::cos(facing) * dt;
        y += speed * std::sin(facing) * dt;
        facing += turn * dt;
        t += dt;
        nearest_wall = std::min(nearest_wall, map.distance(cell_of(grid, {x, y})));
        worst_off = std::max(worst_off, length(path[nearest] - Vec2{x, y}));
        steering += std::fabs(turn - last_turn);     // every change of turning rate, added up
        last_turn = turn;
    }
    std::cout << std::setw(10) << name << ": " << t << " s, up to " << worst_off * 100 << " cm off the path, "
              << nearest_wall << " m from a wall at the nearest, turning rate changed by " << steering << " rad/s in all\n";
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
    Costmap map(grid, 0.2, 1.0, 5.0);               // lesson 12.4's robot, 0.2 m in radius
    Cell start = grid.cell_at(1.0, 1.0), goal = grid.cell_at(8.5, 4.5);
    std::cout << std::fixed << std::setprecision(2);

    std::vector<Vec2> planned = to_points(grid, a_star(grid, map, start, goal, 2.0).path);
    std::vector<Vec2> cut = shortcut(grid, map, planned);
    std::vector<Vec2> smoothed = smooth(grid, map, planned, 0.1, 0.45);

    std::cout << "\nthe paths:\n";
    describe(grid, map, planned, "planned");
    describe(grid, map, cut, "shortcut");
    describe(grid, map, smoothed, "smoothed");

    std::cout << "\ndriven at 0.4 m/s by pure pursuit, looking 0.15 m ahead:\n";
    drive(grid, map, planned, "planned", 0.15);
    drive(grid, map, resample(cut, 0.05), "shortcut", 0.15);
    drive(grid, map, smoothed, "smoothed", 0.15);

    std::cout << "\nthe smoothed path as waypoints, one every metre:\n";
    std::vector<Vec2> way = resample(smoothed, 1.0);
    for (std::size_t i = 0; i < way.size(); ++i) {
        std::size_t a = i == 0 ? 0 : i - 1, b = i == 0 ? 1 : i;      // the heading arriving here (leaving, for the first)
        std::cout << "  (" << way[i].x << ", " << way[i].y << ") facing " << std::setw(6) << heading(way[a], way[b]) * 180 / pi << " degrees\n";
    }
}
```

```output
smoothing settled after 61 rounds

the paths:
   planned: 181 points, 10.33 m, tightest bend 6.61 cm radius, walls 0.57 m away on average, 0.21 at the nearest
  shortcut: 9 points, 9.39 m, tightest bend 3.53 cm radius, walls 0.47 m away on average, 0.21 at the nearest
  smoothed: 181 points, 9.88 m, tightest bend 16.56 cm radius, walls 0.56 m away on average, 0.21 at the nearest

driven at 0.4 m/s by pure pursuit, looking 0.15 m ahead:
   planned: 25.16 s, up to 4.75 cm off the path, 0.21 m from a wall at the nearest, turning rate changed by 41.14 rad/s in all
  shortcut: 23.28 s, up to 10.21 cm off the path, 0.21 m from a wall at the nearest, turning rate changed by 15.98 rad/s in all
  smoothed: 24.54 s, up to 4.19 cm off the path, 0.21 m from a wall at the nearest, turning rate changed by 19.92 rad/s in all

the smoothed path as waypoints, one every metre:
  (1.03, 1.03) facing  24.06 degrees
  (1.91, 1.42) facing  24.06 degrees
  (2.51, 2.19) facing  51.97 degrees
  (3.01, 2.96) facing  57.41 degrees
  (4.00, 2.98) facing   0.93 degrees
  (4.89, 3.31) facing  20.82 degrees
  (5.56, 3.97) facing  44.76 degrees
  (6.22, 4.49) facing  37.95 degrees
  (6.80, 5.12) facing  47.71 degrees
  (7.71, 4.81) facing -18.86 degrees
  (8.53, 4.53) facing -19.30 degrees
```

## Reading the output

**The planned path** is 10.33 m, as in lesson 12.4. Its tightest bend has a radius of 6.6 cm: a 45-degree step between two 5 cm cells. It runs 0.57 m from the walls on average.

**The shortcut** is 9 points: 8 straight lines. It is the shortest, 9.39 m, but its corners are sharp (a bend of 3.5 cm radius is a corner with a tiny round on it) and it runs only 0.47 m from the walls on average, 10 cm less than the plan, because it cuts close round every corner. Both come within 0.21 m of a wall somewhere, as lesson 12.4's path did.

**The smoothed path** keeps all 181 points. At 9.88 m it is shorter than the plan, since the zigzags are gone, but it is still 0.56 m from the walls on average: it stays where the costmap put it. Its tightest bend is 16.6 cm in radius, two and a half times gentler than the plan's.

**Driving them.** All three runs get through without coming nearer than 0.21 m to a wall. The planned path takes 25.2 s, and the robot's turning rate changes by 41 rad/s in all: it is snapping its steering back and forth along the staircase. The smoothed path takes 24.5 s, the robot stays within 4.2 cm of it, and its steering changes by 20 rad/s, half as much. The shortcut is quickest, 23.3 s, and its steering is the calmest, 16 rad/s, because it is mostly straight lines. But at each sharp corner the robot cannot turn on the spot while driving, swings wide, and is 10 cm off its path; and that path was already hugging the corners.

**The waypoints** are what a controller would be given: a point every metre, with the heading to face. They show the route: north-east out of room D, east along the corridor, north-east up through room B, and then a little south of east into room C.

None of the three is best at everything. Most robots smooth: the shape of the plan, which knows about cost, with the bends taken out. Shortcutting is used where the map is open and the plan has many needless zigzags, often followed by a gentle smoothing of its corners.

::: warn Common mistakes at this stage
- **Smoothing without checking the map.** The pull drags corners across walls (task 4).
- **Only `pull`, no `keep`.** The path pulls tight against every corner, and the costmap's work is lost (task 3).
- **Judging a path by its length alone.** The shortest one here hugs every corner.
- **A lookahead too long for the tightest place.** Pure pursuit cuts corners by roughly the lookahead's worth; in a 50 cm passage there is no room for that (task 2).
- **Driving faster than the robot can turn.** A turn of radius `r` at speed `v` needs a turning rate of `v / r`; past the motors' limit, the robot swings wide (task 5).
:::

## Tasks

::: task 2 Resample by hand
`resample` is given the points (0, 0), (0.3, 0) and (0.3, 0.4), with a spacing of 0.25 m. What points does it return? Check by calling it.

::: solution
(0, 0), (0.25, 0), (0.3, 0.2) and (0.3, 0.4). The first piece is 0.3 m long: a point at 0.25 m, with 0.05 m left over. The next point is due 0.25 m further along the path, so 0.2 m up the second piece, at (0.3, 0.2). The next would be at 0.45 m up a piece only 0.4 m long, so the last point is the end itself. The spacing is measured along the path, round the corner, not in a straight line from the last point.
:::
:::

::: task 3 A longer lookahead
Drive all three paths with a lookahead of 0.3 m. What happens?

::: solution
All three are quicker and steer less (the planned path's turning rate now changes by 17 rad/s in all, the smoothed one's by 12, the shortcut's by 9), but all three cut the corner at the end of room B's shelves: the planned and smoothed paths bring the robot to 0.18 m from the wall, and the shortcut to 0.16 m. The robot's radius is 0.2 m, so all three brush the shelves. Lesson 9.5 found that a longer lookahead cuts corners; in a passage with 5 cm to spare, a 0.3 m lookahead cuts more than that. Real followers shorten their lookahead, or slow down, near obstacles; ROS 2's Regulated Pure Pursuit does both.
:::
:::

::: task 3 The two weights
Smooth with `keep` 0 and `pull` 0.45, then with `keep` 0.3 and `pull` 0.1. Compare them with the program's 0.1 and 0.45.

::: solution
With `keep` 0, nothing holds the path to the plan. It takes 2,513 rounds to settle and pulls tight: 9.09 m, shorter even than the shortcut because its corners are rounded, but only 0.46 m from the walls on average, like the shortcut. With `keep` 0.3 and `pull` 0.1, it barely moves: 10.19 m, 0.57 m from the walls, and a tightest bend of 9.7 cm radius, hardly better than the plan's 6.6. The program's choice keeps the plan's distance from the walls (0.56 m) and the gentlest bend of the three (16.6 cm).
:::
:::

::: task 3 Without the safety rule
In `smooth`, delete the line that checks `line_clear` before a point moves. What changes?

::: solution
The smoothed path's tightest bend relaxes to 27.7 cm in radius and it is a little shorter, 9.86 m, but it now comes within 0.18 m of a wall, less than the robot's 0.2 m radius: at a corner, the pull dragged the path across the corner of a grown wall. Driven, the robot comes within 0.18 m too. A smoother that does not look at the map can make a safe path unsafe.
:::
:::

::: task 4 Twice as fast
Change `speed` in `drive` to 0.8 m/s and run all three again. Why do they do so differently?

::: solution
The planned path never arrives: after 120 s the robot has driven into a wall (0.00 m) and is 99 cm off its path. The shortcut arrives in 12.0 s but hits a wall on the way (0.00 m). The smoothed path arrives in 12.7 s, but swings 25 cm wide and comes within 0.15 m of a wall, so it brushes too. Turning rate is speed times curvature, and the motors are limited to 1.5 rad/s: at 0.8 m/s, the tightest arc the robot can drive has a radius of 0.8 / 1.5 = 53 cm. Every bend tighter than that, it swings wide. The staircase and the shortcut's corners are far tighter; the smoothed path's bends less so, which is why it does best. A robot must slow down for bends, and the gentler its path, the less it has to.
:::
:::

## Check yourself

::: check
Q: Why is a path from a grid search hard to drive as it is?
* It turns only in 45-degree steps, at single points, and zigzags where a straight line would do
- It is too long to follow
- It goes through walls
Why: Its shape comes from the grid, not from the robot.

Q: What does shortcutting by line of sight do?
* From each point, goes straight to the farthest point further along the path that it can see
- Removes every other point
- Moves points towards their neighbours
Why: It gives the tightest string through the same gaps.

Q: In smoothing, what does the `keep` weight do?
* Pulls each point back towards where it was planned
- Pulls each point towards its neighbours
- Stops the ends moving
Why: It holds the smoothed path to the plan, which knew about cost.

Q: Why does the smoothing step check that the path through a moved point stays clear?
* Pulling a corner round can drag it across the corner of a wall
- To make it faster
- To keep the path short
Why: Without the check, it brought the path to 0.18 m from a wall, closer than the robot's radius.

Q: A differential-drive robot at 0.5 m/s follows an arc of radius 0.25 m. What turning rate does it need?
- 0.125 rad/s
* 2 rad/s
- 0.5 rad/s
Why: Turning rate = speed × curvature = 0.5 × (1 / 0.25).
:::

## Key terms

| Term | Meaning |
|---|---|
| Bend radius | The radius of the circle a path follows round a bend; smaller is tighter. |
| Curvature | One over the bend radius: radians of turn per metre. |
| Line of sight | A straight line between two points that crosses nothing. |
| Shortcutting | Replacing stretches of a path by straight lines wherever the way is clear. |
| Smoothing | Moving a path's points into a gentler curve, while holding them near the plan. |
| Gradient descent | Improving something by many small steps, each in the direction that improves it most. |
| Resampling | Placing points at even spacing along a path. |
| Waypoint | A point on the path, often with the heading to face, given to a controller. |
