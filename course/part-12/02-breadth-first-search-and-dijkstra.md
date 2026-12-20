title: Breadth-first search and Dijkstra
minutes: 75
robot: Lesson 12.1's flood fill said the robot in room D could reach room C. It did not say how. This lesson finds the way, and the shortest one: first by searching outwards from the robot in rings, which finds the way with the fewest steps, and then, because a diagonal step is longer than a straight one, by always continuing from whichever cell is nearest the start so far. That second search is Dijkstra's algorithm, from 1956, and it is still at the heart of how robots, satellite navigation and network routers find their way.
can:
  - search a grid breadth-first with `std::queue`, and rebuild the path from came-from links
  - explain why breadth-first search finds the fewest steps, and why that is not always the shortest way
  - use `std::priority_queue`, with `std::greater` to get the smallest item first
  - find the shortest path with Dijkstra's algorithm, and explain why it works
  - count how much of the map a search looks at
---

## Before you start

::: check
Q: In lesson 12.1's flood fill, what changes if the list of cells to visit is a queue (oldest first) instead of a stack (newest first)?
* Only the order the cells are reached; the same cells are reached either way
- Fewer cells are reached
- It stops working
Why: This lesson uses that order: a queue reaches cells in rings, nearest first.

Q: In lesson 12.1, what does a diagonal step on the grid cost, with 25 cm cells?
- 0.25 m, the same as a straight step
* 0.354 m, √2 times a straight step
- 0.5 m
Why: That difference is why this lesson needs a second search.

Q: In lesson 5.1, what does `std::queue` offer?
* `push` at the back, `front` to read the oldest, `pop` to remove it
- Reading any item by its index
- The largest item first
Why: Breadth-first search is built on it.
:::

## Searching in rings

Start at the robot's cell. Its neighbours are one step away. Their neighbours, not already found, are two steps away. And so on: the search spreads out in rings, like a ripple. The first time a ring touches the goal, the goal is that many steps from the start, and no fewer, since every cell closer was in an earlier ring.

That is **breadth-first search** (BFS), and its only difference from the flood fill is the list of cells waiting to be looked at, the **frontier**: it is a `std::queue`, so cells come out in the order they were found, nearest ring first.

To find the *path*, not just its length, each cell remembers which cell it was found from: its **came-from** link. When the search reaches the goal, follow the links back from the goal to the start, and turn the list round. Each cell has exactly one link, set the moment it is first found, so the walk back always arrives.

Taking a cell out of the frontier and looking at its neighbours is called **expanding** it. Counting the expanded cells measures how much work a search did.

## Fewest steps is not shortest

BFS counts steps. On an 8-connected grid, a diagonal step counts as one step but is 1.41 times as long. So BFS finds *a* way with the fewest steps, but if several ways have that many steps, it takes whichever it found first, diagonals and all.

In this lesson's first trip, to the far corner of room A, BFS's path and the shortest path both take 17 steps. BFS's zigzags out across the room and back; it is 5.60 m. The shortest is 4.77 m. On a 4-connected grid every step costs the same, and BFS's answer is always shortest (task 4); with diagonals, it needs a search that counts metres.

## Nearest first: Dijkstra

The fix is to change one thing: take out of the frontier not the oldest cell, but the one **nearest the start in metres**, so far. Each cell keeps `best`, the shortest distance found to it so far. Expanding a cell offers each neighbour a way in: `best[current] + step cost`. If that beats the neighbour's `best`, it is the new best, its came-from link points here, and it goes into the frontier with that distance.

Why is the answer shortest? When a cell comes out of the frontier, every cell still in the frontier is at least as far from the start, and steps never cost less than nothing, so no way round through them can arrive shorter. Its `best` is final. So the first time the goal comes out, its distance is the shortest there is. This is **Dijkstra's algorithm**, which Edsger Dijkstra worked out in 1956 and published in 1959.

## A priority queue

The frontier needs to give back its smallest item, again and again, while new items keep arriving. Sorting the whole list each time would be slow. `std::priority_queue`, from `<queue>`, does exactly this job: `push` adds an item, `top` reads the item that comes first, `pop` removes it. Inside, it keeps the items in a **heap**, a tree arrangement in which each `push` or `pop` takes about `log₂ n` steps: about 10 for a thousand items.

By default it gives back the **largest** item first. For the smallest, give it two more template arguments: the container it keeps the items in, and `std::greater`, the comparison that puts the smallest on top.

```cpp
std::priority_queue<int, std::vector<int>, std::greater<int>> smallest_first;
```

The frontier holds pairs: `(distance, cell)`. `std::pair` compares by its first item, and only if those are equal by its second, so pairs come out by distance.

One thing a priority queue cannot do is change an item already in it. When a shorter way to a cell is found, the program simply pushes the cell again with the new distance. The old entry is still in there, and will come out later with its old, larger distance: when it does, the program sees that it is larger than the cell's `best`, and skips it. This is called **lazy deletion**, and almost every real implementation does it.

## In C++

`Grid` is lesson 12.1's, with each cell also given a number, `id = row × cols + col`, so that `best`, `came_from` and `seen` can be plain vectors indexed by it. `breadth_first` and `dijkstra` have the same shape and return the same `Result`: the path, how many cells were expanded, and which were reached. `walk_back` follows the came-from links.

`auto [distance, current] = frontier.top();` unpacks the pair into two names at once, the structured binding of lesson 5.1.

The program shows the two orders of `std::priority_queue` first. Then it fetches something from room A's corner both ways, drawing both paths, and then plans the trip of this part, from room D to room C, drawing every cell Dijkstra reached.

::: scene dijkstra
method: 1
goal: 0
:::

```cpp run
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

// breadth-first search: cells in the order they were found, so the first way to reach the goal has the fewest steps
Result breadth_first(const Grid& grid, Cell start, Cell goal) {
    Result r;
    r.seen.assign(grid.size(), false);
    std::vector<int> came_from(grid.size(), -1);
    std::queue<int> frontier;
    frontier.push(grid.id(start));
    r.seen[grid.id(start)] = true;
    while (!frontier.empty()) {
        int current = frontier.front();
        frontier.pop();
        ++r.expanded;
        if (current == grid.id(goal)) break;
        for (const Step& s : grid.neighbours(grid.cell(current))) {
            int next = grid.id(s.to);
            if (r.seen[next]) continue;
            r.seen[next] = true;
            came_from[next] = current;
            frontier.push(next);
        }
    }
    r.path = walk_back(came_from, grid.id(start), grid.id(goal));
    return r;
}

// Dijkstra: always look around the cell nearest the start, by distance, so the first time the goal comes out it is by the shortest way
Result dijkstra(const Grid& grid, Cell start, Cell goal) {
    Result r;
    r.seen.assign(grid.size(), false);
    std::vector<int> came_from(grid.size(), -1);
    std::vector<double> best(grid.size(), 1e18);    // the shortest distance found so far to each cell
    using Entry = std::pair<double, int>;           // (distance, cell): pairs compare by their first item first
    std::priority_queue<Entry, std::vector<Entry>, std::greater<Entry>> frontier;   // smallest distance on top
    best[grid.id(start)] = 0;
    frontier.push({0.0, grid.id(start)});
    r.seen[grid.id(start)] = true;
    while (!frontier.empty()) {
        auto [distance, current] = frontier.top();
        frontier.pop();
        if (distance > best[current]) continue;     // an old entry: a shorter way to this cell was found later
        ++r.expanded;
        if (current == grid.id(goal)) break;
        for (const Step& s : grid.neighbours(grid.cell(current))) {
            int next = grid.id(s.to);
            double through_here = distance + s.cost;
            if (through_here < best[next]) {
                best[next] = through_here;
                came_from[next] = current;
                frontier.push({through_here, next});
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
    std::priority_queue<int> biggest_first;         // a priority queue gives back its largest item first
    std::priority_queue<int, std::vector<int>, std::greater<int>> smallest_first;
    for (int n : {5, 1, 4, 2, 3}) {
        biggest_first.push(n);
        smallest_first.push(n);
    }
    std::cout << "biggest first:";
    for (; !biggest_first.empty(); biggest_first.pop()) std::cout << " " << biggest_first.top();
    std::cout << "\nsmallest first:";
    for (; !smallest_first.empty(); smallest_first.pop()) std::cout << " " << smallest_first.top();
    std::cout << "\n";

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
    Cell start = grid.cell_at(1.0, 1.0);
    std::cout << std::fixed << std::setprecision(2);

    Cell corner = grid.cell_at(1.9, 5.4);           // something to fetch from the far corner of room A
    Result bfs = breadth_first(grid, start, corner), dij = dijkstra(grid, start, corner);
    std::cout << "\nto room A's corner:\n";
    report(grid, bfs, "breadth-first");
    report(grid, dij, "Dijkstra");
    draw(grid, {}, dij.path, '*', bfs.path);       // o: breadth-first's way, *: Dijkstra's (and both)

    Cell goal = grid.cell_at(8.5, 4.5);             // the trip every lesson of this part plans, to room C
    bfs = breadth_first(grid, start, goal);
    dij = dijkstra(grid, start, goal);
    std::cout << "\nto room C:\n";
    report(grid, bfs, "breadth-first");
    report(grid, dij, "Dijkstra");
    draw(grid, dij.seen, dij.path, '*');            // ,: every cell Dijkstra reached
}
```

```output
biggest first: 5 4 3 2 1
smallest first: 1 2 3 4 5

to room A's corner:
 breadth-first: 17 steps, 5.60 m, 336 cells expanded
      Dijkstra: 17 steps, 4.77 m, 299 cells expanded
########################################
#............#............#............#
#......*.....#.........................#
#.....o*.....#.........................#
#....o.*.....#.........................#
#...o..*.....#............#............#
#..o...*.....#.#########..#............#
#...o..*.....#............#............#
#....o.*.....#............#............#
#####o.*##########....#########..#######
#....o.*...............................#
#.....o.*.............##...............#
#......o*.............##...............#
#.......*..............................#
########*...################...#########
#.......*...........#..................#
#......*............#..................#
#.....*.............#....#########.....#
#....*..............#....#########.....#
#...*...............#....#########.....#
#...................#..................#
#...................#..................#
#...................#..................#
########################################

to room C:
 breadth-first: 32 steps, 9.24 m, 596 cells expanded
      Dijkstra: 32 steps, 9.24 m, 614 cells expanded
########################################
#,,,,,,,,,,,,#,,,,,,,,,,,,#,,,,,,,.....#
#,,,,,,,,,,,,#,,,,,,,,,,,,,,,,,,,,,....#
#,,,,,,,,,,,,#,,,,,,,,,,,,,,,,,,,,,....#
#,,,,,,,,,,,,#,,,,,,,,,,,,,,,,,,,,,....#
#,,,,,,,,,,,,#,,,,,,,,,,,,#,,,,,,,*,,..#
#,,,,,,,,,,,,#,#########,,#,,,,,,*,,,..#
#,,,,,,,,,,,,#,,,,,,,,,,,,#,,,,,*,,,,..#
#,,,,,,,,,,,,#,,,,,,,,,,,,#,,,,*,,,,,..#
#####,,,##########,,,,#########*,#######
#,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,*,,,,,,,#
#,,,,,,,,,,,,,,,,,,,,,##,,,,,,*,,,,,,,,#
#,,,,,,,,,,,,,,,,,,,,,##,,,,,*,,,,,,,,,#
#,,,,,,,,,,******************,,,,,,,,,,#
########,,*,################,,,#########
#,,,,,,,,*,,,,,,,,,,#,,,,,,,,,,,,,,,,,,#
#,,,,,,,*,,,,,,,,,,,#,,,,,,,,,,,,,,,,,,#
#,,,,,,*,,,,,,,,,,,,#,,,,#########,,,,,#
#,,,,,*,,,,,,,,,,,,,#,,,,#########,,,,.#
#,,,**,,,,,,,,,,,,,,#,,,,#########,,,,.#
#,,,,,,,,,,,,,,,,,,,#,,,,,........,,...#
#,,,,,,,,,,,,,,,,,,,#..,,,.............#
#,,,,,,,,,,,,,,,,,,,#..................#
########################################
```

## Reading the output

**The priority queues** give back 5 4 3 2 1 by default and 1 2 3 4 5 with `std::greater`.

**To room A's corner**, both searches take 17 steps, but BFS's way is 5.60 m and Dijkstra's 4.77 m. On the map, `o` is BFS's path and `*` Dijkstra's (and both, where they share cells). Through the doorway they agree; in room A, BFS wanders diagonally out to the left and back, because each of those diagonal steps was "one step", no worse than a straight one. Dijkstra goes straight up the room.

**To room C**, this time both find a way of 32 steps and 9.24 m: in this case the fewest steps happened to be the shortest. The route leaves room D by its door, runs along the corridor below the pillar, and goes in through room C's narrow door. (Whether the robot fits through a 0.5 m door is lesson 12.4's question; to a grid of points, it is just two free cells.)

**The cost.** Dijkstra expanded 614 cells to find that, of the 715 there are; the map shows `,` on every cell it reached, which is nearly all of them, including room A and room E, which are nowhere near the way. It searches in every direction equally, because it has no idea where the goal is: the goal is just a cell it hopes to meet. On a 2.4 million cell warehouse map, that is a great deal of looking. Lesson 12.3 gives the search a sense of direction.

::: warn Common mistakes at this stage
- **Using BFS when steps cost different amounts.** It finds the fewest steps, not the shortest way.
- **Forgetting `std::greater`.** The default priority queue gives back the *farthest* cell first.
- **Marking a cell finished when it is pushed, not when it is popped.** In Dijkstra, a cell's distance is only final when it comes out.
- **No check for old entries.** Without it, the answer is still right, but stale entries are expanded again for nothing (task 2).
- **Walking the came-from links forwards.** They point backwards, from the goal towards the start; turn the list round at the end.
:::

## Tasks

::: task 2 Pairs in a priority queue
A `std::priority_queue` of `std::pair<double, int>` with `std::greater` has `(0.5, 7)`, `(0.25, 3)` and `(0.5, 2)` pushed into it. In what order do they come out?

::: solution
`(0.25, 3)`, then `(0.5, 2)`, then `(0.5, 7)`. Pairs compare by their first items; `0.5` and `0.5` are equal, so those two compare by their second items, and `2` is smaller than `7`. In the search, that means cells at the same distance come out lowest id first.
:::
:::

::: task 3 Leave out the old-entry check
Delete the line `if (distance > best[current]) continue;` from `dijkstra`. Run it. Is the path different? How many cells are expanded?

::: solution
The paths are the same, 4.77 m and 9.24 m, but Dijkstra now expands 329 cells instead of 299 to reach room A, and 644 instead of 614 to reach room C. Each extra one is a stale entry, a cell already finished, being looked around again; its neighbours cannot improve, since this distance is worse than the one it was finished with. The check costs nothing and saves the work.
:::
:::

::: task 3 Room C's door is shut
Just after the grid is made, add `grid.set({31, 14}, '#'); grid.set({32, 14}, '#');` to close room C's door. What do the two searches find for the trip to room C?

::: solution
Dijkstra finds 9.45 m, still 32 steps: up through room B's door, across room B and through the opening at its far end into room C. It is only 21 cm longer than the way through the door. BFS finds 32 steps too, but 10.07 m. Dijkstra expanded 620 cells.
:::
:::

::: task 4 Four neighbours
Make the searches 4-connected: in `neighbours`, skip the diagonal steps. What do BFS and Dijkstra find now, for both trips? Why do they agree?

::: solution
Both find 22 steps and 5.50 m to room A's corner, and 44 steps and 11.00 m to room C. With every step costing 0.25 m, the fewest steps is also the shortest way, so BFS's answer is a shortest path, and Dijkstra can do no better. The paths are longer than with diagonals (11.00 m against 9.24 m) because they can only go in four directions: a staircase.
:::
:::

## Check yourself

::: check
Q: Why does breadth-first search find the way with the fewest steps?
* It reaches cells in rings: all cells one step away, then two, so the goal is reached in the first ring that touches it
- It tries every path and keeps the shortest
- It always moves towards the goal
Why: The queue keeps the rings in order.

Q: When is a breadth-first path not the shortest in metres?
* When steps cost different amounts, such as diagonals on an 8-connected grid
- Never
- When the grid is 4-connected
Why: BFS counts steps; with unequal steps that is a different question.

Q: What does Dijkstra's algorithm take out of the frontier next?
- The cell found first
- The cell nearest the goal
* The cell nearest the start, by the shortest distance found so far
Why: Then that distance is final when it comes out.

Q: What does `std::greater` do in `std::priority_queue<int, std::vector<int>, std::greater<int>>`?
* Makes the queue give back its smallest item first instead of its largest
- Makes it give back items in the order they were pushed
- Makes it larger
Why: The default is largest first.

Q: Why did Dijkstra expand cells in room A and room E on the way from room D to room C?
* It spreads out evenly in every direction, with no idea where the goal is
- Those rooms are on the shortest path
- Because of the pillar
Why: Lesson 12.3 gives it a sense of direction.
:::

## Key terms

| Term | Meaning |
|---|---|
| Breadth-first search | A search that reaches cells in order of how many steps away they are, using a queue. |
| Frontier | The cells found but not yet looked around. |
| Expanding | Taking a cell out of the frontier and looking at its neighbours. |
| Came-from link | For each cell, the cell it was reached from; followed backwards to rebuild the path. |
| Dijkstra's algorithm | A shortest path search that always expands the cell nearest the start. |
| Priority queue | A container that always gives back its most important item first; `std::priority_queue`. |
| Heap | The tree arrangement inside a priority queue that makes each push and pop take about log n steps. |
| Lazy deletion | Leaving old entries in the priority queue and skipping them when they come out. |
