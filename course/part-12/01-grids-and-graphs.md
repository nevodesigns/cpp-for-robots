title: Grids and graphs
minutes: 65
robot: Part 11 ended with a map: an occupancy grid of the building, every cell free or occupied. Now the robot is in one room and has been asked to fetch something from another. Which way should it go? Before a program can search for a way, the map has to be turned into something a search can walk: places, and which places you can step to from each. That is a graph, and this lesson turns the grid into one.
can:
  - say what a graph is: nodes, edges and weights
  - treat an occupancy grid as a graph, with 4 or 8 neighbours per cell
  - convert between metres and grid cells, both ways
  - explain why a diagonal step costs more, and why it must not cut a corner
  - flood fill a grid to find everywhere the robot can reach
---

## Before you start

::: check
Q: In lesson 11.4, what did an occupancy grid store for each cell?
* How likely it was that something occupied it
- The robot's speed there
- The colour of the floor
Why: This part plans on such a map, with each cell decided as free or occupied.

Q: A `std::vector` called `v` has items added with `push_back`. Which item do `v.back()` and then `v.pop_back()` read and remove?
* The one added most recently
- The one added first
- The smallest
Why: Used this way, a vector is a **stack**: last in, first out. This lesson's flood fill keeps its list of cells to visit as one.

Q: In lesson 11.4, how was a point in metres turned into a cell?
* Divide by the cell size and round down, with `std::floor`
- Round to the nearest whole metre
- Multiply by the cell size
Why: This lesson does the same, and the reverse.
:::

## A graph

A **graph** is a set of **nodes** (places, things) and **edges** joining some pairs of them. That is all. A building is a graph: the rooms are nodes, and each doorway is an edge joining two rooms. A road map is a graph: junctions and roads. So is a network of computers, or the bones and joints of a robot arm.

Edges can have **weights**: a number for each, usually what it costs to cross it. For a road map, its length in kilometres, or the minutes it takes to drive.

Most path planning is one question: *what is the cheapest way through a graph from one node to another*? The next two lessons answer it. This lesson builds the graph.

The simplest way to store a graph in C++ is an **adjacency list**: for each node, a list of the nodes its edges lead to. For six rooms:

```cpp
std::vector<std::string> room{"corridor", "A", "B", "C", "D", "E"};
std::vector<std::vector<int>> doors{{1, 2, 3, 4, 5}, {0}, {0, 3}, {0, 2}, {0}, {0}};
```

`doors[2]` is `{0, 3}`: room B opens onto the corridor and into room C. A graph of rooms is too coarse to steer a robot by (where in the corridor? round which side of the pillar?), but it is how people give directions, and some robots plan this way first and fill in the detail afterwards.

## The grid as a graph

An occupancy grid is a graph already, with very small rooms. Each free cell is a node. Its edges go to the free cells next to it.

Which cells count as "next to"? Two choices:

- **4-connected**: up, down, left and right. Paths can only go in those four directions, so they look like staircases, and are longer than they need be.
- **8-connected**: the diagonals too. A diagonal step goes `√2 = 1.414` cell widths, so its weight is 1.414 times a straight step's. With 25 cm cells, straight steps cost 0.25 m and diagonal ones 0.354 m.

The weights matter: if every step cost the same, a search would happily zigzag diagonally, since two diagonal steps would be "as short" as two straight ones.

One more rule for diagonals: **no cutting corners**. A diagonal step from one cell to the next passes exactly through the corner where four cells meet. If either of the two cells beside it is occupied, the robot would clip that wall's corner. So a diagonal step is allowed only if both of the cells beside it are free.

And unknown cells, ones lesson 11.4's robot never saw, count as **occupied**. A planner that drives into the unknown can drive into anything.

## Metres and cells

The robot thinks in metres; the grid in cells. Going from metres to a cell divides by the cell size and rounds down: `col = floor(x / 0.25)`. Going back gives the *centre* of the cell: `x = (col + 0.5) × 0.25`. They are not inverses: every point in a cell maps to the same cell, and back to the middle of it. A plan on a grid is only as fine as its cells.

Rows count upwards from the bottom of the map, so `y` grows upwards as it has everywhere in this course. Printed text goes the other way, top line first, so `Grid` turns the map round as it loads it and again as it prints.

## Can it get there at all?

Before searching for the *best* way, a simpler question: is there *any* way? Start at the robot's cell, mark it, and keep a list of cells to visit. Take a cell off the list; every free, unmarked neighbour gets marked and added to the list. When the list is empty, every marked cell is one the robot can reach. This is a **flood fill**, the paint bucket of a drawing program.

The list here is a stack (take the newest first), but it would work as well with a queue (oldest first): it only changes the *order* the cells are marked, not which ones. Next lesson, that order is the whole point.

## In C++

The office is 10 by 6 m, 40 by 24 cells of 25 cm: a corridor 1 m wide across the middle with a pillar in it, rooms A, B and C above and D and E below, with doorways of different widths. Room C's door from the corridor is just two cells, 0.5 m; room B also opens into room C at its far end. There are shelves in room B and a table in room E. The robot is in room D at (1, 1) m; it has been sent to (8.5, 4.5) m in room C. Every lesson of this part plans this same trip.

`Grid` stores the cells as one `std::string`, row after row, bottom row first: the cell in column `c` and row `r` is character `r * cols + c`. `neighbours` returns the cells one step away, with what each step costs, following the corner rule. `flood_fill` marks what it reaches with `+`, which `free` does not count as free, so no cell is visited twice.

The program prints the rooms graph, then counts the free cells, lists the neighbours of four cells, flood fills from the robot, and does it again with room D's doorway closed.

::: scene grid
connect: 8
door: 0
:::

```cpp run
#include <cmath>
#include <iomanip>
#include <iostream>
#include <string>
#include <vector>

struct Cell {
    int col, row;               // row 0 is the bottom of the map, so y grows upwards as in every lesson so far
};

struct Step {
    Cell to;
    double cost;                // metres: one cell straight, sqrt(2) cells diagonally
};

class Grid {
public:
    Grid(const std::vector<std::string>& lines, double cell_size)  // lines as printed: the top row first
        : cell_(cell_size), cols_(lines[0].size()), rows_(lines.size()) {
        for (int r = rows_ - 1; r >= 0; --r) cells_ += lines[r];   // stored bottom row first
    }
    int cols() const { return cols_; }
    int rows() const { return rows_; }
    bool inside(Cell c) const { return c.col >= 0 && c.col < cols_ && c.row >= 0 && c.row < rows_; }
    bool free(Cell c) const { return inside(c) && cells_[c.row * cols_ + c.col] == '.'; }   // unknown counts as blocked
    void set(Cell c, char what) { cells_[c.row * cols_ + c.col] = what; }
    char at(Cell c) const { return cells_[c.row * cols_ + c.col]; }
    Cell cell_at(double x, double y) const {        // metres to a cell
        return {static_cast<int>(std::floor(x / cell_)), static_cast<int>(std::floor(y / cell_))};
    }
    double centre_x(Cell c) const { return (c.col + 0.5) * cell_; }   // and back: the middle of the cell
    double centre_y(Cell c) const { return (c.row + 0.5) * cell_; }

    // the cells the robot can move to in one step, and what each step costs
    std::vector<Step> neighbours(Cell c, bool diagonals) const {
        std::vector<Step> out;
        for (int dr = -1; dr <= 1; ++dr) {
            for (int dc = -1; dc <= 1; ++dc) {
                if (dr == 0 && dc == 0) continue;
                bool diagonal = dr != 0 && dc != 0;
                if (diagonal && !diagonals) continue;
                Cell n{c.col + dc, c.row + dr};
                if (!free(n)) continue;
                if (diagonal && (!free({c.col + dc, c.row}) || !free({c.col, c.row + dr}))) continue;   // no cutting a corner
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

// every free cell the robot could reach from `start`, marked with '+': a flood fill
int flood_fill(Grid& grid, Cell start) {
    std::vector<Cell> to_visit{start};
    grid.set(start, '+');
    int reached = 1;
    while (!to_visit.empty()) {
        Cell c = to_visit.back();
        to_visit.pop_back();
        for (const Step& s : grid.neighbours(c, false)) {   // free() is false for '+', so each cell is visited once
            grid.set(s.to, '+');
            to_visit.push_back(s.to);
            ++reached;
        }
    }
    return reached;
}

void show(const Grid& grid, Cell c, const std::string& name) {
    std::cout << name << " (" << c.col << ", " << c.row << "), centre (" << grid.centre_x(c) << ", " << grid.centre_y(c) << ") m:";
    for (const Step& s : grid.neighbours(c, true)) std::cout << " (" << s.to.col << "," << s.to.row << ") " << s.cost;
    std::cout << "\n";
}

int main() {
    // a building as a graph: rooms are nodes, doorways are edges
    std::vector<std::string> room{"corridor", "A", "B", "C", "D", "E"};
    std::vector<std::vector<int>> doors{{1, 2, 3, 4, 5}, {0}, {0, 3}, {0, 2}, {0}, {0}};
    for (std::size_t i = 0; i < room.size(); ++i) {
        std::cout << std::setw(8) << room[i] << " leads to:";
        for (int j : doors[i]) std::cout << " " << room[j];
        std::cout << "\n";
    }

    // the same building as an occupancy grid: 25 cm cells, '#' occupied, '.' free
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
    int free_cells = 0;
    for (int r = 0; r < grid.rows(); ++r)
        for (int c = 0; c < grid.cols(); ++c) free_cells += grid.free({c, r});
    std::cout << "\n" << grid.cols() << " by " << grid.rows() << " cells, " << free_cells << " of them free\n";
    std::cout << std::fixed << std::setprecision(3);

    Cell start = grid.cell_at(1.0, 1.0), goal = grid.cell_at(8.5, 4.5);
    show(grid, start, "the robot's cell");
    show(grid, goal, "the goal's cell");
    show(grid, grid.cell_at(5.4, 3.1), "beside the pillar");
    show(grid, grid.cell_at(7.9, 3.6), "in room C's door");

    Grid open = grid;                               // a copy, so the original stays unmarked
    std::cout << "\nreachable from the robot: " << flood_fill(open, start) << " cells\n";

    Grid closed = grid;
    for (int col = 8; col <= 11; ++col) closed.set({col, 9}, '#');   // close room D's door
    std::cout << "\nwith room D's door closed: " << flood_fill(closed, start) << " cells; can it reach the goal? "
              << (closed.at(goal) == '+' ? "yes" : "no") << "\n";
    closed.print();
}
```

```output
corridor leads to: A B C D E
       A leads to: corridor
       B leads to: corridor C
       C leads to: corridor B
       D leads to: corridor
       E leads to: corridor

40 by 24 cells, 715 of them free
the robot's cell (4, 4), centre (1.125, 1.125) m: (3,3) 0.354 (4,3) 0.250 (5,3) 0.354 (3,4) 0.250 (5,4) 0.250 (3,5) 0.354 (4,5) 0.250 (5,5) 0.354
the goal's cell (34, 18), centre (8.625, 4.625) m: (33,17) 0.354 (34,17) 0.250 (35,17) 0.354 (33,18) 0.250 (35,18) 0.250 (33,19) 0.354 (34,19) 0.250 (35,19) 0.354
beside the pillar (21, 12), centre (5.375, 3.125) m: (20,11) 0.354 (21,11) 0.250 (20,12) 0.250 (20,13) 0.354 (21,13) 0.250
in room C's door (31, 14), centre (7.875, 3.625) m: (31,13) 0.250 (32,13) 0.354 (32,14) 0.250 (31,15) 0.250 (32,15) 0.354

reachable from the robot: 715 cells

with room D's door closed: 152 cells; can it reach the goal? no
########################################
#............#............#............#
#............#.........................#
#............#.........................#
#............#.........................#
#............#............#............#
#............#.#########..#............#
#............#............#............#
#............#............#............#
#####...##########....#########..#######
#......................................#
#.....................##...............#
#.....................##...............#
#......................................#
############################...#########
#+++++++++++++++++++#..................#
#+++++++++++++++++++#..................#
#+++++++++++++++++++#....#########.....#
#+++++++++++++++++++#....#########.....#
#+++++++++++++++++++#....#########.....#
#+++++++++++++++++++#..................#
#+++++++++++++++++++#..................#
#+++++++++++++++++++#..................#
########################################
```

## Reading the output

**The robot's cell** is (4, 4), whose centre is (1.125, 1.125) m: the 1 m point is the corner of the cell, and its centre is 12.5 cm further in. In open floor it has all eight neighbours, four at 0.25 m and four at 0.354 m. The goal's cell is the same.

**Beside the pillar**, cell (21, 12) is just left of the pillar's top row. It has five neighbours, not eight: the three to its right include two pillar cells, and the third, (22, 13), is diagonal past the pillar's corner, so the corner rule removes it. Below and to its left are corridor cells.

**In room C's door**, cell (31, 14) has five: the cell beside it in the doorway, two straight on either side, and two diagonals. The walls take the rest.

**Reachable**: all 715 free cells. With room D's door closed, 152: exactly room D, 19 by 8 cells. The map shows them marked, and the goal is not among them. A planner that skipped this check would search all 152 cells before giving up, which on a real map of a million cells is a long wait; robots often flood fill once, when a map loads, to label which parts connect.

## How big is the graph?

The 715 free cells are joined by 1,262 edges if 4-connected, and 2,350 if 8-connected (task 2). A real map is far bigger: a warehouse 100 by 60 m in 5 cm cells is 2.4 million cells. That is why the next lessons care about how much of the graph a search has to look at, and why the grid is stored as compact as possible: one byte a cell, here.

::: warn Common mistakes at this stage
- **Mixing up rows and columns**, or `x` and `y`. Columns go with `x`, rows with `y`; write it down once and keep to it.
- **Forgetting which way rows run.** Printed maps put the top first; the robot's `y` grows upwards.
- **Diagonals costing 1.** Then paths zigzag, and lengths are wrong.
- **Cutting corners.** A diagonal past an occupied cell clips its corner.
- **Treating unknown as free.** The robot plans through space it has never seen.
- **Reading outside the grid.** Check `inside` before indexing, or the program reads memory that is not the map.
:::

## Tasks

::: task 2 Metres to a cell, and back
Which cell is the point (2.6, 4.9) m in, with 25 cm cells? What is that cell's centre? Which room is it in?

::: solution
Column `floor(2.6 / 0.25) = floor(10.4) = 10`, row `floor(4.9 / 0.25) = floor(19.6) = 19`: cell (10, 19). Its centre is `(10.5 × 0.25, 19.5 × 0.25) = (2.625, 4.875)` m. Row 19 counted from the bottom is the fifth line from the top of the printed map, and column 10 is in the left-hand room: room A.
:::
:::

::: task 3 Count the edges
Add a loop over every free cell that adds up how many neighbours each has, with diagonals and without. Each edge is counted twice, once from each end, so halve the total. How many edges does the office have each way?

::: solution
1,262 edges 4-connected, 2,350 8-connected. In open floor a cell has 4 or 8 neighbours, but cells beside walls have fewer, and the corner rule removes more diagonals, so the 8-connected graph has a little under twice as many edges.
:::
:::

::: task 3 Close room C's narrow door
Instead of room D's door, close room C's 0.5 m door: cells (31, 14) and (32, 14). How many cells can the robot reach, and can it still reach the goal?

::: solution
713 cells: everything but the two door cells. It can still reach the goal, through room B and the wide opening at the far end of the wall between B and C. A graph of rooms would say the same: C is joined to the corridor and to B. Lesson 12.4 closes this door in a subtler way, by making the robot too wide for it.
:::
:::

::: task 4 A bigger building
A warehouse is 100 by 60 m. How many cells does its map have with 25 cm cells, and with 5 cm cells? At one byte a cell, how much memory is each? Why might a robot still choose 5 cm?

::: solution
400 by 240 = 96,000 cells, 96 kB, at 25 cm; 2,000 by 1,200 = 2.4 million cells, 2.4 MB, at 5 cm. The memory is no problem for a computer, but a search may have to look at much of it, 25 times more cells. A robot chooses 5 cm (ROS 2's Nav2 commonly uses 5 cm) because a 25 cm cell makes a 0.6 m gap look like two cells or three, depending on where the cells happen to fall: too coarse to tell whether the robot fits.
:::
:::

## Check yourself

::: check
Q: In a graph of a building's rooms, what are the edges?
- The walls
* The doorways, each joining two rooms
- The rooms
Why: Nodes are the places; edges are the ways between them.

Q: Why does a diagonal step on the grid cost √2 times a straight one?
* It really is that much further, from the centre of one cell to the centre of the diagonal one
- To make the search slower
- Because diagonals are less safe
Why: With equal costs, a search would treat a zigzag as as short as a straight line.

Q: When is a diagonal step not allowed?
* When either of the two cells beside it is occupied, since it would cut that corner
- Never; diagonals are always allowed
- When the target cell is unknown, but not when it is occupied
Why: The step passes exactly through the shared corner.

Q: The point (1.0, 1.0) m is in cell (4, 4). Converting that cell back to metres gives (1.125, 1.125). Why not (1.0, 1.0)?
* Every point in a cell maps to the cell, and the cell back to its centre
- A rounding error
- The map is shifted
Why: Plans on a grid are only as fine as its cells.

Q: What does a flood fill tell you?
- The shortest path
* Every cell the robot can reach at all
- How far each cell is
Why: It answers "is there any way?" before anything searches for the best one.
:::

## Key terms

| Term | Meaning |
|---|---|
| Graph | A set of nodes and the edges joining some pairs of them. |
| Node | One place in a graph: a room, or a grid cell. |
| Edge | A connection between two nodes: a doorway, or a step to a neighbouring cell. |
| Weight | The cost of crossing an edge, such as its length. |
| Adjacency list | A graph stored as, for each node, the list of nodes its edges lead to. |
| 4-connected, 8-connected | A grid whose cells neighbour only up, down, left and right; or the diagonals too. |
| Corner cutting | A diagonal step past an occupied cell, clipping its corner. |
| Flood fill | Marking every cell reachable from a start, by repeatedly marking free neighbours. |
