title: Occupancy grid maps
minutes: 80
robot: Lesson 11.3's robot found itself in the room because it had a map: a list of walls, typed in by hand. Real buildings do not come with one, and the furniture moves. This lesson's robot makes its own. It drives once round the room with its lidar spinning, and divides the floor into squares 20 cm across, keeping for each a number that says how sure it is that something is there. Every beam is evidence: the squares it passed through are probably empty, the square where it stopped probably is not. After one lap, the map has 140 of the room's 142 wall squares, the cabinet, a table and a pillar, and nothing that is not there, including a trolley that was parked in the room for a while and then wheeled away. But only because the robot knew exactly where it was at every scan. With a heading that drifts one degree a metre, the same lap draws every wall twice.
can:
  - describe a map as a grid of cells, each with a probability of being occupied
  - say what one lidar beam tells you about the cells along it
  - combine evidence by adding log odds, and turn log odds back into a probability
  - build an occupancy grid from scans taken at known poses
  - explain why a map needs good poses, and good poses need a map
---

## Before you start

::: check
Q: In lesson 11.3, what did the particle filter need, besides the lidar and odometry?
* A map of the room, to work out what each particle should see
- A list of landmarks
- Nothing else
Why: This lesson builds a map from scans.

Q: In lesson 11.3, why were weights handled as logarithms?
* Multiplying many probabilities underflows; adding their logarithms does not
- To make them negative
- Because logarithms are faster to compare
Why: This lesson keeps each cell's evidence as a logarithm too, for a related reason.
:::

## A map made of squares

Lesson 11.3's map was a list of walls, each a line segment. That is compact and exact, but someone has to measure and type it, and a lidar does not see lines: it sees points. A map a robot can build for itself, out of points, is a grid.

An **occupancy grid** divides the floor into square **cells**, here 20 cm across, and keeps for each the probability that something is in it:

- 0.5 means unknown: no evidence either way. Every cell starts there.
- Near 1 means occupied: a wall, a cabinet, a table leg.
- Near 0 means free: open floor the robot could drive over.

It is the map almost every mobile robot uses. The maps that ROS 2's navigation tools save and load are occupancy grids stored as images: white for free, black for occupied, grey for unknown.

## What one beam says

A lidar beam that travels 3.2 m and stops says two things:

- Every cell it passed through, for its first 3.2 m, was probably **free**: the light went straight through.
- The cell where it stopped is probably **occupied**: something reflected it.

It says nothing at all about the cells beyond, which it never reached. A beam that reaches the lidar's 6 m limit without hitting anything says only that its cells were free.

"Probably", because sensors are imperfect: a beam may pass through a gap narrower than a cell, or reflect off a speck of dust. So each beam nudges each cell's probability, rather than setting it: towards 0.4 for the cells it crossed, towards 0.7 for the cell where it stopped. Many beams, from many places, decide it.

## Log odds

How should evidence be combined? Bayes' rule, for evidence that is independent from beam to beam, multiplies the **odds**, `p / (1 - p)`. Multiplying is awkward, and repeated multiplication of small numbers is lesson 11.3's underflow again; so take logarithms, and the multiplying becomes **adding**. The **log odds** of a probability is

```text
l = ln(p / (1 - p))           and back again:   p = 1 - 1 / (1 + e^l)
```

| `p` | 0.1 | 0.4 | 0.5 | 0.7 | 0.9 |
|---|---|---|---|---|---|
| `l` | -2.2 | -0.41 | 0 | 0.85 | 2.2 |

So each cell keeps one number, starting at 0 (unknown). A beam passing through adds -0.4; a beam stopping in it adds 0.85. A cell hit three times and passed through twice has `3 × 0.85 - 2 × 0.4 = 1.75`, a probability of 0.85: probably occupied. To print the map, show `#` where `l > 0.6` (about 65% sure it is occupied), `.` where `l < -0.6`, and a space where it is still unsure.

One more detail: the log odds are **clamped** between -5 and 5 (probabilities 0.007 and 0.993). Without a limit, a wall seen ten thousand times would need ten thousand beams through it before the map believed it had gone. With it, the map stays willing to change its mind (task 2).

## Walking along a beam

To update the cells a beam crossed, step along it in small steps, a quarter of a cell each, and work out which cell each step is in, counting each cell once. That is simple and good enough here. There are exact methods that visit precisely the cells a line crosses (Bresenham's line algorithm, from drawing lines on screens, and its cousin for grids, Amanatides and Woo's), which a real mapper would use for speed.

## In C++

The program builds the room of lesson 11.3, now with a table and a pillar as well as the cabinet. The robot drives a loop round the room, scanning every 25 cm with a full-circle lidar (72 beams, every 5 degrees, up to 6 m). For a while a trolley is parked in the middle of the room, and then taken away. The map is built twice: once with the robot knowing exactly where it is at every scan, and once with lesson 11.1's problem, a heading that drifts by 1 degree for every metre driven.

::: scene ogrid
drift: 0
cell: 0.2
:::

```cpp run
#include <algorithm>
#include <cmath>
#include <iostream>
#include <random>
#include <string>
#include <vector>

const double pi = 3.14159265358979;

struct Pose {
    double x, y, heading;
};
struct Wall {
    double x0, y0, x1, y1;
};

double cross(double ax, double ay, double bx, double by) {
    return ax * by - ay * bx;
}

double cast(const std::vector<Wall>& walls, double x, double y, double angle, double max_range) {   // lesson 11.3's
    double dx = std::cos(angle), dy = std::sin(angle), nearest = max_range;
    for (const Wall& w : walls) {
        double ex = w.x1 - w.x0, ey = w.y1 - w.y0, denom = cross(dx, dy, ex, ey);
        if (std::abs(denom) < 1e-12) continue;
        double fx = w.x0 - x, fy = w.y0 - y;
        double t = cross(fx, fy, ex, ey) / denom, u = cross(fx, fy, dx, dy) / denom;
        if (t > 0 && u >= 0 && u <= 1 && t < nearest) nearest = t;
    }
    return nearest;
}

void add_box(std::vector<Wall>& walls, double x0, double y0, double x1, double y1) {
    walls.push_back({x0, y0, x1, y0});
    walls.push_back({x1, y0, x1, y1});
    walls.push_back({x1, y1, x0, y1});
    walls.push_back({x0, y1, x0, y0});
}

class OccupancyGrid {
public:
    OccupancyGrid(double x0, double y0, double width, double height, double cell)
        : x0_(x0), y0_(y0), cell_(cell), cols_(std::lround(width / cell)), rows_(std::lround(height / cell)),
          log_odds_(cols_ * rows_, 0.0) {}       // 0: probability one half, unknown

    // one lidar beam from (x, y): the cells it crossed are more likely free, the cell it stopped in more likely occupied
    void add_beam(double x, double y, double angle, double range, bool hit) {
        int last = -1;
        for (double s = 0; s < range - cell_ / 2; s += cell_ / 4) {     // walk the beam in quarter-cell steps
            int c = index(x + s * std::cos(angle), y + s * std::sin(angle));
            if (c < 0 || c == last) continue;       // off the grid, or already counted for this beam
            update(c, -0.4);                        // log odds of "free": p = 0.4
            last = c;
        }
        if (hit) {
            int c = index(x + range * std::cos(angle), y + range * std::sin(angle));
            if (c >= 0) update(c, 0.85);            // log odds of "occupied": p = 0.7
        }
    }

    char cell_char(int col, int row) const {
        double l = log_odds_[row * cols_ + col];
        if (l > 0.6) return '#';                    // more than 65% sure it is occupied
        if (l < -0.6) return '.';                   // more than 65% sure it is free
        return ' ';                                 // not sure either way
    }
    void print() const {
        for (int row = rows_ - 1; row >= 0; --row) {    // top of the room first
            std::string line;
            for (int col = 0; col < cols_; ++col) line += cell_char(col, row);
            std::cout << line << "\n";
        }
    }
    int cols() const { return cols_; }
    int rows() const { return rows_; }
    int index(double x, double y) const {
        int col = static_cast<int>(std::floor((x - x0_) / cell_)), row = static_cast<int>(std::floor((y - y0_) / cell_));
        if (col < 0 || col >= cols_ || row < 0 || row >= rows_) return -1;
        return row * cols_ + col;
    }

private:
    void update(int c, double change) {
        log_odds_[c] = std::clamp(log_odds_[c] + change, -5.0, 5.0);   // never completely certain
    }
    double x0_, y0_, cell_;
    int cols_, rows_;
    std::vector<double> log_odds_;
};

// how good is a map? compare it with the true walls, allowing one cell either way
void score(const OccupancyGrid& g, const std::vector<Wall>& room, const std::string& name) {
    int cols = g.cols(), rows = g.rows();
    std::vector<bool> wall(cols * rows, false);
    for (const Wall& w : room) {                    // mark every cell a true wall passes through
        double len = std::hypot(w.x1 - w.x0, w.y1 - w.y0);
        for (double s = 0; s <= len; s += 0.02) {
            int c = g.index(w.x0 + (w.x1 - w.x0) * s / len, w.y0 + (w.y1 - w.y0) * s / len);
            if (c >= 0) wall[c] = true;
        }
    }
    auto near = [&](int col, int row, auto test) {  // is test true for this cell or one next to it?
        for (int dr = -1; dr <= 1; ++dr)
            for (int dc = -1; dc <= 1; ++dc) {
                int c2 = col + dc, r2 = row + dr;
                if (c2 >= 0 && c2 < cols && r2 >= 0 && r2 < rows && test(c2, r2)) return true;
            }
        return false;
    };
    int found = 0, walls = 0, false_walls = 0, unknown = 0;
    for (int row = 0; row < rows; ++row) {
        for (int col = 0; col < cols; ++col) {
            char ch = g.cell_char(col, row);
            if (wall[row * cols + col]) {
                ++walls;
                if (near(col, row, [&](int c, int r) { return g.cell_char(c, r) == '#'; })) ++found;
            }
            if (ch == '#' && !near(col, row, [&](int c, int r) { return wall[r * cols + c]; })) ++false_walls;
            if (ch == ' ' && g.index(0.0, 0.0) <= row * cols + col && g.index(5.99, 4.99) >= row * cols + col &&
                col >= g.index(0.0, 0.0) % cols && col <= g.index(5.99, 0.0) % cols) ++unknown;
        }
    }
    std::cout << name << ": " << found << " of " << walls << " wall cells found, " << false_walls << " false walls, "
              << unknown << " cells inside the room unknown\n";
}

int main() {
    std::vector<Wall> room;
    add_box(room, 0, 0, 6, 5);                      // lesson 11.3's room and cabinet, with a table and a pillar
    add_box(room, 2.5, 4.4, 3.5, 5.0);
    add_box(room, 4.0, 2.0, 4.8, 2.6);
    add_box(room, 1.8, 2.9, 2.1, 3.2);

    std::vector<Pose> path;                         // a loop round the room, a scan every 25 cm
    double corners[5][2] = {{1.0, 1.0}, {5.2, 1.0}, {5.2, 3.8}, {1.0, 3.8}, {1.0, 1.0}};
    for (int k = 0; k < 4; ++k) {
        double dx = corners[k + 1][0] - corners[k][0], dy = corners[k + 1][1] - corners[k][1];
        int n = static_cast<int>(std::lround(std::hypot(dx, dy) / 0.25));
        for (int s = 0; s < n; ++s) {
            path.push_back({corners[k][0] + dx * s / n, corners[k][1] + dy * s / n, std::atan2(dy, dx)});
        }
    }

    std::mt19937 gen(4);
    std::normal_distribution<double> noise(0.0, 0.02);
    for (double drift_deg_per_m : {0.0, 1.0}) {
        OccupancyGrid grid(-0.4, -0.4, 6.8, 5.8, 0.2);  // 20 cm cells, a little bigger than the room
        Pose believed = path[0];
        double error = 0.0;                         // how far the believed heading has drifted
        for (std::size_t k = 0; k < path.size(); ++k) {
            const Pose& truth = path[k];
            if (k > 0) {                            // the pose the robot believes: each move turned by the drift so far
                double dx = truth.x - path[k - 1].x, dy = truth.y - path[k - 1].y;
                error += drift_deg_per_m * pi / 180 * std::hypot(dx, dy);
                believed.x += dx * std::cos(error) - dy * std::sin(error);
                believed.y += dx * std::sin(error) + dy * std::cos(error);
            }
            believed.heading = truth.heading + error;
            std::vector<Wall> world = room;
            if (k >= 4 && k <= 14) add_box(world, 2.7, 1.7, 3.3, 2.3);    // a trolley is parked in the room, then wheeled away
            for (int b = 0; b < 72; ++b) {          // a full-circle lidar, every 5 degrees, up to 6 m
                double a = b * 5 * pi / 180;
                double range = cast(world, truth.x, truth.y, truth.heading + a, 6.0);
                bool hit = range < 6.0;
                grid.add_beam(believed.x, believed.y, believed.heading + a, range + noise(gen), hit);
            }
            if (drift_deg_per_m == 0.0 && k == 14) score(grid, room, "while the trolley was there");
        }
        std::cout << "\nheading drift " << drift_deg_per_m << " deg per metre, ending " << 100 * std::hypot(believed.x - path.back().x, believed.y - path.back().y)
                  << " cm from where it really is:\n";
        grid.print();
        score(grid, room, "the finished map");
    }
}
```

```output
while the trolley was there: 131 of 142 wall cells found, 3 false walls, 74 cells inside the room unknown

heading drift 0 deg per metre, ending 0 cm from where it really is:
                                  
 ##############    ############## 
 ##...... . #.#    # .#........## 
 #............#    #............# 
 #............######............# 
 #..............................# 
 #..............................# 
 #..............................# 
 #..............................# 
 #.............................## 
 #..............................# 
 #.........##.................. # 
 #.........##...................# 
 #.............................## 
 #....................####......# 
 #....................#  #......# 
 # ...................####......# 
 #..............................# 
 #..............................# 
 #..............................# 
 #............................. # 
 # .............................# 
 #..............................# 
 #..............................# 
 #..............................# 
 #..............................# 
 ##............................## 
 ###############################  
                                  
the finished map: 140 of 142 wall cells found, 0 false walls, 17 cells inside the room unknown

heading drift 1 deg per metre, ending 56.6717 cm from where it really is:
                     # #.#.####   
   # #########    #########..##   
 ## ###  # #..   ###.........###  
  ......#####.   #............#   
##.#####....#.####............#   
## .........######............#   
 .............................#   
#.............................##  
#.............................##  
#.............................##  
#..............................#  
#..............................#  
##.........#...................#  
 #........##..........###......## 
 #...................##  #.....## 
 #....................#  #.....## 
 #....................## #.....## 
 ##............................###
 ##............................###
 ##............................ ##
 ##.............................##
 ##.............................# 
 ###............................# 
 ###............................##
 ###............................##
 ## ...........................## 
 ##.................############# 
 ####..........######### #        
  ###..... #####                  
the finished map: 124 of 142 wall cells found, 34 false walls, 22 cells inside the room unknown
```

Three maps' worth of numbers, and two maps. "Found" allows the wall to be one cell either side of where the true wall runs, since a wall exactly on the line between two cells can land in either; a "false wall" is a `#` with no true wall within a cell of it.

## Reading the maps

**The first map**, drawn with exact poses, is the room. The outer walls are a border of `#`, one cell outside the floor. The cabinet is the notch in the top wall; the table is the hollow rectangle to the right of the middle; the pillar the small block to the left. Their insides are blank, unknown: no beam ever got in. 140 of the 142 wall cells are found, and there are no false walls. The 17 unknown cells inside the room are in the shadows behind the table and pillar, and in the corners, where 5 degrees between beams leaves gaps.

**The trolley.** While it was parked, its near side, the side facing the robot's path, showed up as 3 wall cells where there is no wall; its far sides were never seen. Once it was wheeled away, later beams passed straight through those cells, each subtracting 0.4, and by the end of the lap there is no trace. The grid forgets what is no longer there, because evidence keeps arriving.

**The second map**, with the heading drifting 1 degree a metre, is the same lap, the same scans, and only the poses wrong: by the end, 57 cm wrong. Every scan was drawn from where the robot believed it was. Early scans, with little drift, put the walls in the right place; late scans put them further and further off. So the right wall is two or three cells thick, the bottom wall and the cabinet appear twice, the room's corners do not meet, and there are 34 false walls. A planner using this map (Part 12) would see walls where there is open floor.

## A circle

The finished map is only as good as the poses. A drift of 0.25 degrees a metre, ending 15 cm out, makes no difference at 20 cm cells; 0.5 degrees a metre, ending 29 cm out, already gives 19 false walls (task 3). And the poses, as lesson 11.1 showed, drift unless something outside the robot corrects them; lesson 11.3 corrected them, using a map.

Mapping needs poses; localisation needs a map. A robot in a new building has neither. Lesson 11.5 breaks into the circle from one side: comparing each scan with the one before measures how the robot moved, far better than its wheels. Lesson 11.6 closes it: building the map and finding the robot in it at the same time.

::: warn Common mistakes at this stage
- **Marking cells free beyond where the beam stopped.** The beam never got there; leave them alone.
- **Marking an occupied cell for a beam that hit nothing.** A beam that reached its maximum range only says its cells were free.
- **Setting cells instead of adding evidence.** One bad reading then overwrites a hundred good ones.
- **No clamp.** A map that has seen something too often can never forget it.
- **Building a map from poses you do not trust.** Every pose error is drawn into the map, for ever.
- **Cells too small for the beams.** With beams 5 degrees apart, at 5 m they are 44 cm apart; 5 cm cells between them stay unknown.
:::

## Tasks

::: task 2 Log odds by hand
A cell has been passed through by 4 beams and has stopped 2. What is its log odds, its probability, and what character does the map print?

::: solution
`2 × 0.85 - 4 × 0.4 = 0.1`, a probability of `1 - 1 / (1 + e^0.1) = 0.52`. Between -0.6 and 0.6, so a space: still unsure. Two hits are not enough to outweigh four misses.
:::
:::

::: task 3 How long to forget?
A box sits in one cell for 200 scans, hit once each scan, and is then removed. One beam a scan now passes through the cell. How many scans until the map shows it as free (`l < -0.6`), with the clamp at 5? And without a clamp?

::: solution
With the clamp, the cell stops at 5; 14 scans bring it down to exactly -0.6, so the 15th shows it free. Without one, it reaches `200 × 0.85 = 170` and needs `(170 + 0.6) / 0.4 ≈ 427` scans: the map would show a box that has gone for a very long time. The clamp is what keeps a map willing to change.
:::
:::

::: task 4 How much drift can a map take?
Build the map with a heading drift of 0.25 and of 0.5 degrees a metre. How far off is the robot at the end, and how many false walls are there?

::: solution
0.25 degrees a metre ends 15 cm out, and the map is as good as with no drift: 140 of 142 walls, no false walls. 0.5 degrees a metre ends 29 cm out, and gives 19 false walls. A map tolerates pose errors smaller than its cells; beyond that, walls start to appear twice.
:::
:::

::: task 4 Finer cells
Make the cells 10 cm instead of 20 cm, with exact poses and with 1 degree a metre of drift. What changes?

::: solution
With exact poses, 280 of 286 wall cells are found (there are twice as many cells along each wall), but 97 cells inside the room stay unknown instead of 17: the beams, 5 degrees apart, miss more of the smaller cells. With drift, it is much worse: only 194 of 286 found and 144 false walls, because the same 57 cm pose error is now nearly six cells instead of three. Finer maps need more beams and better poses.
:::
:::

## Check yourself

::: check
Q: A beam stops 3 m away. What does it say about a cell 4 m along the same direction?
- It is free
- It is occupied
* Nothing: the beam never reached it
Why: Only the cells it crossed, and the one where it stopped, get evidence.

Q: Why add log odds instead of multiplying probabilities?
* Independent evidence multiplies odds, and logarithms turn multiplying into adding, without underflow
- Log odds are always positive
- It makes the map smaller
Why: One number per cell, updated with a single addition per beam.

Q: The trolley was in the map while it was parked, and gone at the end. What removed it?
- A special rule for moving objects
* Later beams passing through those cells, each adding the "free" evidence
- The clamp
Why: The grid keeps collecting evidence, so it follows what changes.

Q: The map built with a drifting heading drew walls twice. Why?
* Scans were placed where the robot believed it was, and that belief drifted during the lap
- The lidar was noisy
- The cells were too big
Why: A map is only as good as the poses it was built from.
:::

## Key terms

| Term | Meaning |
|---|---|
| Occupancy grid | A map of square cells, each with a probability that something is there. |
| Cell | One square of the grid. |
| Inverse sensor model | What one reading says about the cells: free along the beam, occupied where it stopped. |
| Odds | `p / (1 - p)`: how much more likely something is than not. |
| Log odds | The logarithm of the odds; evidence is combined by adding it. |
| Clamping | Keeping log odds within limits, so the map can still change its mind. |
| Mapping with known poses | Building a map from scans when the robot's pose at each is known. |
