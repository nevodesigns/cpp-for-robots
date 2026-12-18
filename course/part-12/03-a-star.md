title: A*
minutes: 70
robot: Dijkstra's algorithm found the robot the shortest way to room C, but it looked at 614 of the 715 cells to do it, rooms nowhere near the way included. This lesson gives the search a sense of direction: a guess of how far each cell still is from the goal. With a guess that never overestimates, the search still finds the shortest way, and looks at a third as many cells. That is A*, from 1968, written for one of the first mobile robots, and still the search most robot planners are built on.
can:
  - explain what a heuristic is, and how A* uses one to choose which cell to expand next
  - work out the octile distance between two cells, by hand and in C++
  - explain why A* still finds the shortest way when its guess never overestimates
  - mark cells finished, so that each is expanded once
  - trade path length for speed with a weight on the guess, and say how much length it can cost
---

## Before you start

::: check
Q: In lesson 12.2, which cell does Dijkstra's algorithm expand next?
* The one nearest the start, by the shortest distance found so far
- The one nearest the goal
- The one found first
Why: A* changes exactly this choice.

Q: In lesson 12.2, why did Dijkstra expand cells in room A on the way from room D to room C?
* It spreads out evenly in every direction, with no idea where the goal is
- Room A is on the way
- To check the path was shortest
Why: That is the waste this lesson removes.

Q: On the grid of lesson 12.1, a diagonal step costs √2 × 0.25 m. About how long is a way of 3 diagonal steps and 2 straight ones?
- 1.25 m
* 1.56 m
- 1.75 m
Why: 3 × 0.354 + 2 × 0.25 = 1.56 m. This lesson's guess adds up steps the same way.
:::

## Dijkstra has no sense of direction

Dijkstra's algorithm expands cells in order of their distance from the start. The goal is not part of that choice at all: the search spreads out in every direction equally, and the goal is just a cell it hopes to meet. Sent from room D to room C, it searched room A, room E and most of room B too, because they were just as near the start.

You would not search like that. Asked to walk to room C, you would head towards it, and only look round the edges of the way if something blocked you. To search like that, the program needs to know, for every cell, roughly how far it still is from the goal.

## A guess of the distance still to go

For each cell, A* keeps two numbers:

- **g**, the distance from the start, the shortest found so far: exactly Dijkstra's `best`;
- **h**, a guess of the distance still to go, from this cell to the goal.

and expands the cell with the smallest **f = g + h**: its best guess of the whole length of a way from the start to the goal *through that cell*. A cell near the start but on the wrong side of the robot has a small g but a large h; a cell partway along the way has both moderate. A* expands the second first.

The guess h is called a **heuristic**, from the Greek for "find": a rule of thumb, quick to work out, that need not be exact. It cannot be the real distance still to go, since finding that is the whole problem. It has to be something the program can work out from the two cells alone.

That is the only change. With h = 0 for every cell, f = g, and A* is Dijkstra's algorithm exactly.

## The octile distance

A good guess for this grid is the length of the shortest way *if there were no walls*. With 8 neighbours, that way takes as many diagonal steps as it can, then goes straight. Between cells `dx` columns and `dy` rows apart, it takes `min(dx, dy)` diagonal steps and `max(dx, dy) − min(dx, dy)` straight ones:

```
octile = 0.25 × (√2 × min + (max − min))
       = 0.25 × (max + (√2 − 1) × min)
```

It is called the **octile distance**, after the eight directions. From the robot's cell, (4, 4), to the goal in room C, (34, 18), `dx` is 30 and `dy` is 14:

```
0.25 × (30 + 0.414 × 14) = 0.25 × 35.80 = 8.95 m
```

The real shortest way, round the walls, is 9.24 m. The guess is a little short, and that is the point.

## Why the answer is still shortest

A heuristic is **admissible** if it never overestimates: h is never more than the real distance still to go. The octile distance is admissible, because walls can only make a way longer, never shorter.

With an admissible guess, A* still finds the shortest way. The goal comes out of the frontier with f = g + 0 = its distance. Any shorter way would run through some cell still in the frontier, and that cell's f, its distance so far plus a guess that is not too big, would be smaller than the goal's. It would have come out first. So when the goal comes out, nothing shorter is left.

A guess that overestimates breaks this. A cell on the true shortest way can look worse than it is, sit in the frontier, and lose to a longer way that reaches the goal first (task 4).

The octile distance has a second, stronger property: it is **consistent**. Moving one step never changes the guess by more than the step costs, just as a straight-line distance cannot. With a consistent guess, as with Dijkstra, a cell's g is final when it comes out of the frontier. So each cell needs expanding only once, and the program marks it **finished** when it does. Old entries for that cell, still in the queue from before a shorter way was found, are skipped. Lesson 12.2 skipped them by comparing the entry's distance with `best`; here the entries hold f, not g, so a `std::vector<bool>` of finished cells is the plainer test.

## Trading length for speed

Multiply the guess by a **weight** greater than 1, and f = g + weight × h leans harder towards the goal: the search races towards it, and expands far fewer cells. The price is that the guess now overestimates, so the way it finds may not be the shortest. How much longer can it be? Never more than weight times the shortest, if the guess before weighting was admissible. With weight 2, at most twice as long; in practice usually only a little longer.

This is **weighted A***. A robot replanning ten times a second, on a map of millions of cells, often takes a path a few percent longer to get an answer in time. Weight 0 is Dijkstra, weight 1 is A*, and anything above 1 is weighted A*.

## In C++

`Grid`, `Result`, `walk_back`, `length`, `report` and `draw` are lesson 12.2's. `report` now also says when there is no way at all.

`octile` is the formula above, with `std::max` and `std::min` from `<algorithm>`. `a_star` is lesson 12.2's `dijkstra` with three changes: entries are pushed with `through_here + weight * octile(next, goal)` instead of `through_here`, the start is pushed with its guess, and the old-entry test is the `finished` flag. With `weight` 0 it is lesson 12.2's Dijkstra exactly, so one function gives all three searches.

The program prints the guess from the start, runs the trip to room C with weights 0, 1, 2 and 5, and draws the cells reached by A* and by the weight 5 search.

::: scene astar
weight: 1
goal: 0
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

class Grid {                                        // lesson 12.1's, with cells numbered for the searches
public:
    Grid(const std::vector<std::string>& lines, double cell_size)
        : cell_(cell_size), cols_(lines[0].size()), rows_(lines.size()) {
        for (int r = rows_ - 1; r >= 0; --r) cells_ += lines[r];
    }
    int size() const { return cols_ * rows_; }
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

struct Result {
    std::vector<int> path;      // cell ids from the start to the goal; empty if there is no way
    int expanded = 0;           // how many cells the search took out of its queue and looked around
    std::vector<bool> seen;     // which cells it ever reached
};

// follow the came-from links back from the goal, then turn the list round
std::vector<int> walk_back(const std::vector<int>& came_from, int start, int goal) {
    std::vector<int> path;
    if (came_from[goal] == -1 && goal != start) return path;
    for (int c = goal; c != start; c = came_from[c]) path.push_back(c);
    path.push_back(start);
    return {path.rbegin(), path.rend()};
}

// the octile distance: the length of the shortest way to the goal if there were no walls, diagonals included
double octile(Cell a, Cell b) {
    double dx = std::abs(a.col - b.col), dy = std::abs(a.row - b.row);
    return 0.25 * (std::max(dx, dy) + (std::sqrt(2.0) - 1) * std::min(dx, dy));
}

// A*: expand the cell with the smallest distance so far plus weight times the guess of the distance still to go.
// weight 0 is exactly lesson 12.2's Dijkstra
Result a_star(const Grid& grid, Cell start, Cell goal, double weight) {
    Result r;
    r.seen.assign(grid.size(), false);
    std::vector<int> came_from(grid.size(), -1);
    std::vector<double> best(grid.size(), 1e18);
    std::vector<bool> finished(grid.size(), false);   // cells already expanded: their distance is final
    using Entry = std::pair<double, int>;           // (distance so far + weight * guess, cell)
    std::priority_queue<Entry, std::vector<Entry>, std::greater<Entry>> frontier;
    best[grid.id(start)] = 0;
    frontier.push({weight * octile(start, goal), grid.id(start)});
    r.seen[grid.id(start)] = true;
    while (!frontier.empty()) {
        auto [priority, current] = frontier.top();
        frontier.pop();
        if (finished[current]) continue;            // an old entry for a cell already expanded
        finished[current] = true;
        ++r.expanded;
        if (current == grid.id(goal)) break;
        for (const Step& s : grid.neighbours(grid.cell(current))) {
            int next = grid.id(s.to);
            double through_here = best[current] + s.cost;
            if (through_here < best[next]) {
                best[next] = through_here;
                came_from[next] = current;
                frontier.push({through_here + weight * octile(s.to, goal), next});
                r.seen[next] = true;
            }
        }
    }
    r.path = walk_back(came_from, grid.id(start), grid.id(goal));
    return r;
}

double length(const Grid& grid, const std::vector<int>& path) {
    double metres = 0;
    for (std::size_t i = 1; i < path.size(); ++i) {
        Cell a = grid.cell(path[i - 1]), b = grid.cell(path[i]);
        metres += 0.25 * std::hypot(a.col - b.col, a.row - b.row);
    }
    return metres;
}

void report(const Grid& grid, const Result& r, const std::string& name) {
    if (r.path.empty()) {
        std::cout << std::setw(14) << name << ": no way, " << r.expanded << " cells expanded\n";
        return;
    }
    std::cout << std::setw(14) << name << ": " << r.path.size() - 1 << " steps, " << length(grid, r.path) << " m, "
              << r.expanded << " cells expanded\n";
}

// a copy of the map with paths and searched cells drawn on it
void draw(Grid drawn, const std::vector<bool>& seen, const std::vector<int>& path, char mark, const std::vector<int>& path2 = {}) {
    for (int id = 0; id < drawn.size(); ++id) if (!seen.empty() && seen[id]) drawn.set(drawn.cell(id), ',');
    for (int id : path2) drawn.set(drawn.cell(id), 'o');
    for (int id : path) drawn.set(drawn.cell(id), mark);
    drawn.print();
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
    Grid grid(office, 0.25);
    Cell start = grid.cell_at(1.0, 1.0), goal = grid.cell_at(8.5, 4.5);
    std::cout << std::fixed << std::setprecision(2);
    std::cout << "straight-line guess from the start: " << octile(start, goal) << " m\n";
    for (double weight : {0.0, 1.0, 2.0, 5.0}) {
        report(grid, a_star(grid, start, goal, weight), "weight " + std::to_string(static_cast<int>(weight)));
    }
    std::cout << "\nA*, weight 1:\n";
    Result a = a_star(grid, start, goal, 1.0);
    draw(grid, a.seen, a.path, '*');
    std::cout << "\nweight 5:\n";
    Result w5 = a_star(grid, start, goal, 5.0);
    draw(grid, w5.seen, w5.path, '*');
}
```

```output
straight-line guess from the start: 8.95 m
      weight 0: 32 steps, 9.24 m, 614 cells expanded
      weight 1: 32 steps, 9.24 m, 205 cells expanded
      weight 2: 32 steps, 9.45 m, 37 cells expanded
      weight 5: 32 steps, 9.45 m, 34 cells expanded

A*, weight 1:
########################################
#............#............#............#
#............#.........................#
#............#.........................#
#............#..........,,.............#
#............#..........,,#.....,,*,...#
#............#.#########,,#.....,*,,...#
#............#...,,,,,,,,,#...,,,*,,...#
#............#...,,,,,,,,,#...,,*,,....#
#####...##########,,,,#########*,#######
#........,,,,,,,,,,,,,,,,,,,,***,......#
#.......,,,,,,,,,,,,,,##,,,,*,,,,......#
#......,,,,,,,,,,,,,,,##,,,*,,,,.......#
#......,,,,****************,,,,........#
########,,*,################,,.#########
#...,,,,,*,,,,,,,,,,#..................#
#..,,,,,*,,,,,,,,,,,#..................#
#..,,,,*,,,,,,,,,,,,#....#########.....#
#..,,**,,,,,,,,,,,,,#....#########.....#
#..,*,,,,,,,,,,,,,,,#....#########.....#
#..,,,,,,,,,,,,,,,,,#..................#
#...,,,,,,,,,,,,,,,,#..................#
#...................#..................#
########################################

weight 5:
########################################
#............#............#............#
#............#.........................#
#............#..........,,,,,..........#
#............#..........,***,,,,,,,....#
#............#..........,*#,*******....#
#............#.#########,*#,,,,,,,,....#
#............#.....,,****,#............#
#............#....,,*,,,,,#............#
#####...##########,*,,#########..#######
#..........,,******,,..................#
#.........,,*,,,,,,,..##...............#
#........,,*,,........##...............#
#.......,,*,,..........................#
########,*,,################...#########
#.....,,*,,.........#..................#
#....,,*,,..........#..................#
#...,,*,,...........#....#########.....#
#..,,*,,............#....#########.....#
#..,*,,.............#....#########.....#
#..,,,..............#..................#
#...................#..................#
#...................#..................#
########################################
```

## Reading the output

**The guess** from the start is 8.95 m, as worked out by hand above.

**Weight 0** is Dijkstra: 32 steps, 9.24 m, and 614 cells expanded, the numbers of lesson 12.2.

**Weight 1**, A*, finds the same 9.24 m way, and expands 205 cells: a third as many. On its map, `,` marks every cell reached. Room A and room E are untouched. What A* did search is the area round the way: most of room D, the corridor, the lower part of room B and the part of room C by its door. Those cells lie near the straight line from the robot to the goal, so their g + h was nearly as small as the way's own, and A* had to rule them out before it could be sure of its answer.

**Weight 2** expands only 37 cells, and **weight 5** 34: barely more than the 33 cells on the path. Their way is 9.45 m, 21 cm (2%) longer, and it is a different way: out of room D, through room B's door, across room B, and into room C through the opening at its far end, which is the way that points most directly at the goal. The corridor route is a little shorter, but it starts by going away from the goal's row, and a search leaning hard on its guess never looks there. That is the trade: 2% more distance, for 18 times fewer cells expanded than Dijkstra.

**On the room A trip**, the guess is excellent: the goal is straight up from room D's door. A* expands 38 cells instead of Dijkstra's 299, and weights 2 and 5 expand 20, all with the same 4.77 m way (task 2).

## Where A* comes from

A* was published in 1968 by Peter Hart, Nils Nilsson and Bertram Raphael, at the Stanford Research Institute, to plan the moves of Shakey, one of the first mobile robots to reason about its own actions. Its name comes from their notation: their earlier versions were A1 and A2, and A* was the one shown to be the best of its kind.

Most grid planners in robots today, ROS 2's navigation stack among them, are A* or close relatives: A* on a costmap (lesson 12.4), or Hybrid A*, which searches over position *and* heading so the path suits a car that cannot turn on the spot.

::: warn Common mistakes at this stage
- **A guess that overestimates.** Manhattan distance (`dx + dy`) on an 8-connected grid counts a diagonal as two steps, and the path stops being shortest (task 4).
- **Ordering by h alone.** Expanding the cell nearest the goal, ignoring g, is called greedy best-first search: fast, but it can wander into long dead ends, and its path can be far from shortest.
- **Mixing units.** g in metres and h in cells means h is four times too big here: weighted A* by accident.
- **Expecting A* to save work when there is no way.** It must rule out every reachable cell first, just as Dijkstra must (task 5).
:::

## Tasks

::: task 2 Octile by hand
Work out the octile distance from the robot's cell, (4, 4), to room A's far corner, (7, 21). Then add `std::cout << octile(start, grid.cell_at(1.9, 5.4)) << "\n";` to the program to check.

::: solution
`dx` is 3 and `dy` is 17, so the way with no walls is 3 diagonal steps and 14 straight: 0.25 × (17 + 0.414 × 3) = 0.25 × 18.24 = **4.56 m**. The real shortest way, through room D's door, is 4.77 m: the walls add only 21 cm, because the door is almost on the straight line.
:::
:::

::: task 3 The trip to room A
Change `goal` to `grid.cell_at(1.9, 5.4)`, room A's far corner, and run the weights again. What does each expand, and how long is each way? Why does the weight cost nothing here?

::: solution
Weight 0: 299 cells. Weight 1: 38. Weight 2: 20. Weight 5: 20. Every one finds 17 steps and 4.77 m. The way that points most directly at the goal, straight up through room D's door and up room A, *is* the shortest way, so leaning on the guess finds it at once. Weighting only costs length when the shortest way starts by heading away from the goal, as the corridor route to room C does.
:::
:::

::: task 3 A smaller guess
Change `octile` to return the straight-line (Euclidean) distance, `0.25 * std::hypot(dx, dy)`. Is it admissible? What does A* (weight 1) find, and how many cells does it expand?

::: solution
It is admissible: no way on the grid, which moves in eight directions, can be shorter than the straight line. The guess from the start falls to 8.28 m. A* still finds the 9.24 m way, but expands 245 cells instead of 205. Admissible guesses all give the shortest way; the closer the guess is to the real distance, the fewer cells are expanded. The octile distance is the best guess that ignores the walls.
:::
:::

::: task 4 A guess that is too big
Change `octile` to return the Manhattan distance, `0.25 * (dx + dy)`, which counts a diagonal as two straight steps. What is the guess from the start? What does A* (weight 1) find?

::: solution
The guess is 11.00 m, more than the real 9.24 m, so it is not admissible. A* expands only 46 cells, but finds the 9.45 m way through room B: not the shortest. Manhattan distance is the right guess on a 4-connected grid, where it is exactly the way with no walls. On an 8-connected grid it overestimates, which is weighted A* by accident.
:::
:::

::: task 3 No way at all
Just after the grid is made, close room D's door: `for (int col = 8; col <= 11; ++col) grid.set({col, 9}, '#');`. What do weights 0 and 1 report?

::: solution
Both report no way, after expanding 152 cells: every cell of room D, as lesson 12.1's flood fill found. The guess decides the order the cells are expanded in, but when there is no way, the search must expand every cell it can reach before it can say so. A robot whose goal is unreachable pays the full price, which is one reason planners check reachability first, or give up after a set number of expansions.
:::
:::

## Check yourself

::: check
Q: Which cell does A* expand next?
- The one nearest the start
- The one nearest the goal
* The one with the smallest distance from the start plus guess of the distance still to go
Why: f = g + h: its best guess of a whole way through that cell.

Q: What makes a heuristic admissible?
* It never overestimates the real distance still to go
- It is never zero
- It is exact
Why: Then A* still finds the shortest way.

Q: With weight 0 on the guess, what is A*?
* Dijkstra's algorithm
- Breadth-first search
- Greedy best-first search
Why: f = g, exactly lesson 12.2's choice.

Q: With weight 2, how long can the path be at most, if the unweighted guess is admissible?
- The shortest
* Twice the shortest
- There is no limit
Why: In this lesson's trip it was only 2% longer, with 37 cells expanded instead of A*'s 205.

Q: Why is the octile distance a better guess than the straight-line distance on an 8-connected grid?
* Both are admissible, but octile is closer to the real distance, so fewer cells are expanded
- Octile overestimates, which is faster
- Straight-line distance is not admissible
Why: 205 cells against 245 for the trip to room C.
:::

## Key terms

| Term | Meaning |
|---|---|
| A* | A shortest path search that expands the cell with the smallest g + h. |
| g | The distance from the start to a cell, the shortest found so far. |
| Heuristic, h | A quick guess of the distance from a cell to the goal. |
| f | g + h: the guessed length of a whole way through a cell. |
| Octile distance | The length of the shortest way between two cells on an 8-connected grid if there were no walls. |
| Admissible | Never overestimating the real distance still to go. |
| Consistent | Changing by no more than the step cost from one cell to the next; then each cell needs expanding only once. |
| Finished | Already expanded, with its distance final. |
| Weighted A* | A* with the guess multiplied by a weight above 1: faster, with a path at most weight times the shortest. |
