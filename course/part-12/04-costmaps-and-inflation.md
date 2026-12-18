title: Costmaps and inflation
minutes: 80
robot: Lesson 12.3's path ran beside the corridor's pillar through a gap 25 cm wide. The search treated the robot as a point, and a point fits anywhere. A real robot is about 40 cm across. This lesson gives the planner the robot's size: a finer map, the distance from every cell to the nearest wall, cells too close for the robot's centre marked as walls, and a price on passing close to things, so that the path keeps to the middle of corridors and doors. This is the costmap, the map almost every ground robot plans on, ROS 2's navigation stack included.
can:
  - explain why a planner can grow the walls by the robot's radius and then plan for a point
  - work out every cell's distance to the nearest wall with one search that starts from all the walls at once
  - build a costmap with ROS 2's values: wall, no room for the robot, and a cost that falls away from the walls
  - plan with A* on a costmap, and choose how much a path should pay to stay clear of walls
  - use `static constexpr` for a constant that belongs to a class
---

## Before you start

::: check
Q: In lesson 12.3, which cell does A* expand next?
* The one with the smallest distance so far plus guess of the distance still to go
- The one nearest the start
- The one with the fewest steps
Why: This lesson keeps A* and changes what a step costs.

Q: In lesson 12.2, Dijkstra's algorithm starts with one cell in the frontier. What would it find if every wall cell were put in the frontier at distance 0 instead?
* For every cell, the distance to the nearest wall
- The distance to the farthest wall
- Nothing useful
Why: That is this lesson's first search.

Q: What is `std::exp(-1.0)`, roughly?
- 0
* 0.37
- 2.72
Why: e to the power -1. Lesson 11.3's particle weights were built from `exp` of minus something; here it is how quickly cost fades away from a wall.
:::

## The robot is not a point

Every search so far has planned for a point: the robot's cell, moving to a neighbouring free cell. Lesson 12.3's best path to room C ran along the corridor and passed the pillar through the gap below it, one cell high: 25 cm. The robot of this part is 40 cm across. It would have hit the pillar.

Checking the whole robot against the walls at every step would be slow. There is a better trick. A round robot of radius `r` touches a wall exactly when its centre comes within `r` of the wall. So **grow every wall by `r`**, and plan for the centre as a point: wherever the point fits in the grown map, the robot fits in the real one. The space of places the centre can be is called the **configuration space**, and growing the walls is called **inflation**.

A round robot makes this exact, since it is the same width whichever way it faces. A long robot is usually treated as a circle round its middle that just fits inside it: anywhere that circle cannot go, the robot certainly cannot. Where it can, the robot might still clip a corner, and planners check the whole outline there.

## A finer map

Growing walls by 20 cm on a map of 25 cm cells does not work: a wall can only grow by whole cells, so 20 cm becomes either nothing or 25 cm. Map cells need to be several times smaller than the robot. ROS 2's navigation stack uses 5 cm cells by default, and so does this lesson: each 25 cm cell of the office becomes 5 by 5 cells of 5 cm, 200 by 120 cells in all, 24,000 of them.

At 5 cm the map can see what the coarse one could not: the gaps either side of the pillar are 25 cm, the narrow gaps in room B (left of the shelves, and between the shelves and the wall) 25 cm and 50 cm, room C's door 50 cm, and the opening from room B into room C 75 cm.

## How far to the nearest wall

Inflation needs, for every cell, its distance to the nearest wall. Doing that one cell at a time, by searching outwards from each, would take 24,000 searches. One search does it all.

Put **every wall cell** in the frontier, each at distance 0, and run lesson 12.2's Dijkstra. Cells come out in order of distance from the nearest wall, whichever wall that is: the walls' ripples spread outwards together and meet in the middle of each room. A search with many starting points like this is called a **multi-source** search.

One change makes the distances straight lines instead of grid steps. Each cell remembers which wall cell its ripple came from, its **source**, and its distance is the straight line to that wall cell, not the steps taken to get there. Each neighbour inherits the source. The result is very nearly the true distance to the nearest wall, and it is how ROS 2's inflation does it. Since nothing farther than the inflation distance matters, the search stops spreading there.

This map of distances is called a **distance transform**.

## Costs

ROS 2's costmaps give each cell a number from 0 to 255, and this lesson uses the same numbers:

| Cost | Meaning |
|---|---|
| 254 | A wall: occupied. |
| 253 | Within the robot's radius of a wall: no room for its centre. |
| 252 down to 1 | Free, but near a wall: costlier the closer. |
| 0 | Free, and far from everything. |
| 255 | Unknown (not used here). |

253 and 254 are the grown walls: the planner treats both as walls. Below that, the cost falls away from the edge of the grown wall:

```
cost = 252 × e^(−falloff × (distance − radius))
```

out to an **inflation radius**, beyond which it is 0. This lesson uses an inflation radius of 1 m and a falloff of 5 per metre, for a robot 0.2 m in radius. At 0.25 m from a wall, as in the middle of room C's door, the cost is 252 × e^(−5 × 0.05) = 196; in the middle of the 1 m corridor, 0.5 m from both walls, 252 × e^(−1.5) = 56; and at the robot's start, 0.8 m from the nearest wall, 12. ROS 2 calls the falloff `cost_scaling_factor`, and the inflation radius `inflation_radius`.

Why have costs at all, and not just the grown walls? A path that only avoids the grown walls touches them: it runs with the robot 1 mm from every wall and every door frame. Any error in where the robot thinks it is, and it hits. The cost is a reason to keep away when it can.

## A* on cost

The planner is lesson 12.3's A*, with two changes. Cells of 253 and 254 are walls. And a step into a cell costs its length times `1 + penalty × cost / 252`: at a cost of 0 the plain length, and right next to a grown wall up to `1 + penalty` times it. With penalty 0, the costs are ignored and only the grown walls matter. With penalty 2, a step beside a wall costs three times as much as one in the open, and the search will go a little further to avoid it. ROS 2's Smac 2D planner charges for cost in much this way.

The octile guess is still admissible: no step costs less than its length.

## In C++

`Grid` is lesson 12.3's, with three small members added to tell its size. `finer` turns each character of the office into a `k` by `k` block, so the map can still be typed at 25 cm.

`wall_distance` is the multi-source search: every wall cell pushed at distance 0, a `source` for each cell, and the straight line to it. To keep it to whole numbers until the end, it works out `dc * dc + dr * dr` in cells and takes the square root.

`Costmap` turns the distances into costs. Its constants are written:

```cpp
static constexpr int lethal = 254, inscribed = 253;
```

`static`, as in lesson 3.2, makes them belong to the class rather than to each object: there is one `Costmap::lethal`, used outside the class by that name. `constexpr` says the value is fixed when the program is compiled, so the compiler can use it like the number itself. It is the usual way to name a constant in a class.

`a_star` is lesson 12.3's at weight 1, with a `Costmap` and a `penalty`. `report` gives the path's length, how far from the walls it runs on average (over its cells) and at its nearest, and how many cells were expanded. `draw` shrinks the costmap back to one character per 25 cm square, so it fits on the screen: `#` a wall, `x` a square with no room anywhere for the robot's centre, `:` a costly square (over 100 at its middle), `.` a cheaper one, and `*` a square the path crosses.

::: scene costmap
radius: 0.2
penalty: 2
:::

```cpp run
#include <algorithm>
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

void report(const Grid& grid, const Costmap& map, const Result& r, const std::string& name) {
    std::cout << std::setw(22) << name << ": ";
    if (r.path.empty()) {
        std::cout << "no way, " << r.expanded << " cells expanded\n";
        return;
    }
    double metres = 0, closest = 1e9, total = 0;
    for (std::size_t i = 0; i < r.path.size(); ++i) {
        closest = std::min(closest, map.distance(r.path[i]));
        total += map.distance(r.path[i]);
        if (i == 0) continue;
        Cell a = grid.cell(r.path[i - 1]), b = grid.cell(r.path[i]);
        metres += grid.cell_size() * std::hypot(a.col - b.col, a.row - b.row);
    }
    std::cout << metres << " m, " << total / r.path.size() << " m from the walls on average, "
              << closest << " m at the nearest, " << r.expanded << " cells expanded\n";
}

// the costmap shrunk back to one character per 25 cm square: # wall, x no place for the robot's centre,
// : costly (over 100 in the middle of the square), . cheaper, * the path
void draw(const Grid& grid, const Costmap& map, const std::vector<int>& path, int k) {
    std::vector<bool> on_path(grid.size(), false);
    for (int id : path) on_path[id] = true;
    for (int R = grid.rows() / k - 1; R >= 0; --R) {
        for (int C = 0; C < grid.cols() / k; ++C) {
            bool wall = true, blocked = true, path_here = false;
            for (int r = R * k; r < R * k + k; ++r) {
                for (int c = C * k; c < C * k + k; ++c) {
                    int id = grid.id({c, r});
                    wall = wall && map.cost(id) == Costmap::lethal;
                    blocked = blocked && map.blocked(id);
                    path_here = path_here || on_path[id];
                }
            }
            int middle = map.cost(grid.id({C * k + k / 2, R * k + k / 2}));
            std::cout << (path_here ? '*' : wall ? '#' : blocked ? 'x' : middle > 100 ? ':' : '.');
        }
        std::cout << "\n";
    }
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
    const int k = 5;                                // 5 cm cells, five to each 25 cm square of the map
    Grid grid(finer(office, k), 0.25 / k);
    Cell start = grid.cell_at(1.0, 1.0), goal = grid.cell_at(8.5, 4.5);
    std::cout << std::fixed << std::setprecision(2);
    std::cout << grid.cols() << " by " << grid.rows() << " cells of " << grid.cell_size() << " m\n";

    Costmap map(grid, 0.2, 1.0, 5.0);
    std::cout << "\ndistance to the nearest wall, and cost, for a robot 0.2 m in radius:\n";
    struct Place { std::string name; double x, y; };
    for (const Place& p : std::vector<Place>{{"the robot", 1.0, 1.0}, {"middle of the corridor", 3.0, 3.0},
                                             {"middle of room C's door", 8.0, 3.62}, {"gap below the pillar", 5.75, 2.62}}) {
        int id = grid.id(grid.cell_at(p.x, p.y));
        std::cout << std::setw(24) << p.name << ": " << map.distance(id) << " m, cost " << map.cost(id) << "\n";
    }

    std::cout << "\nrobot 0.2 m in radius:\n";
    Result plain = a_star(grid, map, start, goal, 0.0), careful = a_star(grid, map, start, goal, 2.0);
    report(grid, map, plain, "walls only");
    report(grid, map, careful, "with cost, penalty 2");
    std::cout << "walls only:\n";
    draw(grid, map, plain.path, k);
    std::cout << "with cost:\n";
    draw(grid, map, careful.path, k);

    for (double radius : {0.1, 0.3}) {
        Costmap other(grid, radius, 1.0, 5.0);
        std::cout << "\nrobot " << radius << " m in radius:\n";
        report(grid, other, a_star(grid, other, start, goal, 0.0), "walls only");
        report(grid, other, a_star(grid, other, start, goal, 2.0), "with cost, penalty 2");
    }
}
```

```output
200 by 120 cells of 0.05 m

distance to the nearest wall, and cost, for a robot 0.2 m in radius:
               the robot: 0.80 m, cost 12
  middle of the corridor: 0.50 m, cost 56
 middle of room C's door: 0.25 m, cost 196
    gap below the pillar: 0.15 m, cost 253

robot 0.2 m in radius:
            walls only: 9.62 m, 0.43 m from the walls on average, 0.21 m at the nearest, 4074 cells expanded
  with cost, penalty 2: 10.33 m, 0.56 m from the walls on average, 0.21 m at the nearest, 6606 cells expanded
walls only:
########################################
#::::::::::::#::::::::::::#::::::::::::#
#:..........:#:..........:::..........:#
#:..........:#:.......................:#
#:..........:#:..........*****........:#
#:..........:#:::::::::::*#:.******...:#
#:..........:#x#########:*#:..........:#
#:..........:#::::::::::*:#:..........:#
#:::::.::::::#:::::..***::#::::::::::::#
#####:.:##########:.*:#########::#######
#:::::.::::::::::::*.:xx:::::::::::::::#
#:................*..:##:.............:#
#:..............**...:##:.............:#
#::::::::.*******:::::xx:::::.:::::::::#
########:**:################:.:#########
#:::::::**.:::::::::#::::::::.:::::::::#
#:.....**..........:#:..:::::::::::...:#
#:....*............:#:..:#########:...:#
#:...*.............:#:..:#########:...:#
#:..*..............:#:..:#########:...:#
#:.................:#:..:::::::::::...:#
#:.................:#:................:#
#:::::::::::::::::::#::::::::::::::::::#
########################################
with cost:
########################################
#::::::::::::#::::::::::::#::::::::::::#
#:..........:#:..........:::..........:#
#:..........:#:..........*****........:#
#:..........:#:.........**::.**.......:#
#:..........:#::::::::::*:#:...****...:#
#:..........:#x#########*:#:..........:#
#:..........:#::::::::::*:#:..........:#
#:::::.::::::#:::::.****::#::::::::::::#
#####:.:##########:.*:#########::#######
#:::::.::::::::::::**:xx:::::::::::::::#
#:................**.:##:.............:#
#:........********...:##:.............:#
#::::::::.*:::::::::::xx:::::.:::::::::#
########:.*:################:.:#########
#::::::::.*:::::::::#::::::::.:::::::::#
#:.......*.........:#:..:::::::::::...:#
#:......*..........:#:..:#########:...:#
#:.....*...........:#:..:#########:...:#
#:..***............:#:..:#########:...:#
#:.................:#:..:::::::::::...:#
#:.................:#:................:#
#:::::::::::::::::::#::::::::::::::::::#
########################################

robot 0.10 m in radius:
            walls only: 9.15 m, 0.30 m from the walls on average, 0.11 m at the nearest, 3945 cells expanded
  with cost, penalty 2: 10.12 m, 0.55 m from the walls on average, 0.21 m at the nearest, 7967 cells expanded

robot 0.30 m in radius:
            walls only: no way, 5408 cells expanded
  with cost, penalty 2: no way, 5408 cells expanded
```

## Reading the output

**The distances and costs** are the ones worked out above. The gap below the pillar is 0.15 m from the nearest wall at its middle, less than the robot's 0.2 m, so it costs 253: no room.

**Walls only.** The robot's 0.2 m radius closes both gaps beside the pillar (the `x` squares above and below `##` in the corridor) and the narrow gap left of room B's shelves. The way past the pillar is shut, so the path is completely different from lesson 12.3's: out of room D, up through room B's door, across the bottom of room B, up the 50 cm gap between the shelves and the wall, and into room C through the wide opening at the top. It is 9.62 m. With no reason to keep away from walls, it hugs them: it runs along the bottom of the corridor and the edges of doors, 0.43 m from a wall on average.

**With cost, penalty 2**, the same route, but along the middle of the corridor, the middle of room B's door and the middle of the opening into room C: 0.56 m from the walls on average. It is 10.33 m, 7% longer. Both paths still come within 0.21 m of a wall somewhere: the route has to pass the 50 cm gap beside the shelves, where nothing is more than 0.25 m from a wall, and there is no other way.

It expanded more cells, 6,606 against 4,074: the octile guess knows nothing about cost, so it is a weaker guess now.

**A smaller robot**, 0.1 m in radius, fits past the pillar. With walls only, it squeezes through: 9.15 m, 0.11 m from the pillar. With cost, it goes round through room B instead, 10.12 m, because the 25 cm gap is so costly that a metre more of open floor is cheaper.

**A bigger robot**, 0.3 m in radius, has no way at all. Room C's door, the gap by the shelves, and the gaps by the pillar are all 50 cm or less. The search ruled out 5,408 cells, all the robot's centre could reach, and stopped.

::: warn Common mistakes at this stage
- **Planning on the map the robot sees, not the inflated one.** The path then fits a point, not the robot.
- **Cells too big for the robot.** At 25 cm, the 25 cm gap by the pillar looks wide enough for a 40 cm robot (task 5).
- **Inflating by the wrong radius.** The radius that matters is from the robot's centre, the point being planned for, to its farthest edge.
- **Penalty 0 in a building.** The path touches every door frame; a small error in localisation, and the robot hits one.
- **A huge penalty.** The path weaves to stay in the middle of every room, much longer for little more clearance (task 2).
:::

## Tasks

::: task 2 Cost by hand
For the 0.2 m robot, with a falloff of 5, what is the cost of a cell 0.3 m from the nearest wall? Check it by adding a place at (3.0, 3.2) to the list.

::: solution
252 × e^(−5 × (0.3 − 0.2)) = 252 × e^(−0.5) = 252 × 0.607 = 152.8, and the program truncates it to **152**. The point (3.0, 3.2) is in the corridor, 0.30 m below the wall above it.
:::
:::

::: task 3 How much to pay
For the 0.2 m robot, run the planner with penalties 0, 0.5, 1, 2, 5 and 10. How do the length and the average distance from the walls change?

::: solution
| Penalty | Length | From the walls on average |
|---|---|---|
| 0 | 9.62 m | 0.43 m |
| 0.5 | 9.62 m | 0.51 m |
| 1 | 10.03 m | 0.54 m |
| 2 | 10.33 m | 0.56 m |
| 5 | 10.65 m | 0.58 m |
| 10 | 10.86 m | 0.59 m |

The first bit of penalty buys the most: at 0.5, the same length moves 8 cm further from the walls, because there are many equally short ways and the penalty picks the clearest. After 2, each step buys a centimetre or two for 20 or 30 cm more path. Real robots use a penalty in between: enough to keep off the walls, not so much that the path weaves.
:::
:::

::: task 3 The small robot and the pillar
For the 0.1 m robot, try penalties 0, 0.5, 1 and 2. Which squeeze past the pillar?

::: solution
Only penalty 0: 9.15 m, 0.11 m from a wall at the nearest. With 0.5 (9.36 m), 1 (9.53 m) and 2 (10.12 m), the path goes round through room B. At its middle the gap below the pillar is 0.15 m from the walls, which for this robot costs 252 × e^(−5 × 0.05) = 196, so each step there costs 1 + 0.5 × 196 / 252 = 1.39 times its length even at the smallest penalty, and the gap is long enough to make room B's way cheaper. The robot fits; the planner chooses not to risk it.
:::
:::

::: task 3 Just too big
The 0.3 m robot has no way. Try radius 0.25, then 0.24. Why is 0.25 not enough, when room C's door and the gap by the shelves are 50 cm wide?

::: solution
0.25 has no way; 0.24 finds 9.67 m. A 50 cm gap is 10 cells, and the middle cells' centres are 0.25 m from the nearest wall cell's centre. The rule is that a cell is too close if its distance is *at most* the radius, so at 0.25 the middle of the gap is shut. A robot exactly as wide as a gap does not fit through it, and real robots need more margin than this: localisation errors of a few centimetres.
:::
:::

::: task 4 Back to 25 cm cells
Set `k` to 1, so the costmap uses the office's 25 cm cells, and plan for the 0.2 m robot with walls only. What path do you get? Why is it wrong?

::: solution
9.24 m, past the pillar: lesson 12.3's way, through the 25 cm gap. On the coarse map, the gap's cell centre is 0.25 m from the pillar cell's centre, more than the robot's 0.2 m, so it looks free. The real gap is 25 cm wide and the robot 40 cm. With big cells, distances are measured between cell centres, and the walls' edges can be up to half a cell closer than that: here 12.5 cm. Costmap cells need to be small next to the robot.
:::
:::

## Check yourself

::: check
Q: Why can a planner grow the walls by the robot's radius and then plan for a point?
* A round robot touches a wall exactly when its centre comes within its radius of the wall
- Because the robot is small
- It cannot; it must check the whole robot at every step
Why: The grown map is the configuration space of the robot's centre.

Q: How does one search find every cell's distance to the nearest wall?
* It starts from all the wall cells at once, each at distance 0
- It searches from each cell in turn
- It starts from the robot
Why: A multi-source search: the ripples from every wall spread together.

Q: In a ROS 2 costmap, what does a cost of 253 mean?
- The cell is a wall
* The cell is free, but too close to a wall for the robot's centre
- The cell is unknown
Why: 254 is a wall, 255 unknown. The planner treats 253 and 254 alike.

Q: What does the penalty on cost change?
* How far the path will go out of its way to keep clear of walls
- Which cells the robot fits in
- How many cells are free
Why: The grown walls decide where the robot fits; the cost decides where it would rather be.

Q: What does `static constexpr int lethal = 254;` inside a class mean?
* A constant belonging to the class, not to each object, fixed when the program is compiled
- A variable each object can change
- A function that returns 254
Why: Used as `Costmap::lethal`.
:::

## Key terms

| Term | Meaning |
|---|---|
| Configuration space | The space of places the robot's reference point can be; with walls grown by the robot's radius, it can be planned in as for a point. |
| Inflation | Growing the walls of a map by the robot's size, and adding cost near them. |
| Distance transform | A map of every cell's distance to the nearest occupied cell. |
| Multi-source search | A search that starts from many cells at once. |
| Costmap | A grid whose cells hold how bad it is for the robot to be there, from free to occupied. |
| Inscribed radius | The radius of the largest circle that fits inside the robot; within it of a wall, there is no room for the robot's centre. |
| Inflation radius | How far from walls the cost reaches before it is 0. |
| `constexpr` | Fixed when the program is compiled. |
