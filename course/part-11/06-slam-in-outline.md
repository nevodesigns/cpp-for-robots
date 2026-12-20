title: SLAM, in outline
minutes: 80
robot: A robot in a new building has no map to find itself on (lesson 11.3), and no trustworthy poses to build a map from (lesson 11.4). Scan matching (lesson 11.5) drifts far more slowly than wheels, but it still drifts: once round a 20 by 12 m corridor, this lesson's robot is back at its start while believing it is 1.5 m away, and its map of the corridor bends. Then it recognises where it is. That one moment, a loop closure, says how wrong the whole lap was, and spreading the correction back along the path straightens the map. Building the map and finding the robot in it at the same time is called SLAM, and this is its outline.
can:
  - say what SLAM is, and why it is needed
  - describe a robot's path as a pose graph of poses and measured moves
  - explain what a loop closure is, and how a robot can notice one
  - spread a loop closure's correction along a path by relaxation
  - say what loop closures cannot fix, and why a false one is so damaging
---

## Before you start

::: check
Q: In lesson 11.5, scan matching ended lesson 11.4's lap 1.5 cm out. Why would it not stay that good over a few hundred metres?
* Each match has a small error, and chaining the matches adds the errors up
- The lidar wears out
- The walls move
Why: This lesson corrects the drift that remains.

Q: In lesson 11.5, what did `compose(pose, move)` do?
* Started at a pose and made a move measured from it, giving the new pose
- Added two poses' coordinates
- Found the move between two poses
Why: Here a path is a chain of composed moves, and correcting it means changing the poses.

Q: In lesson 11.3, how were headings averaged?
* By adding up their sines and cosines and taking one `atan2`, so that 179 and -179 degrees average to 180
- By adding them and dividing by how many there are
- By taking the largest
Why: This lesson averages headings the same way.
:::

## Mapping and localising at once

Lessons 11.3 and 11.4 each assumed the other was done. Localising needed a map; mapping needed the poses. **SLAM**, simultaneous localisation and mapping, does both at once, and it is what a robot does in a building it has never seen. It was one of the central problems of robotics for twenty years, and is now built into every serious mobile robot. ROS 2 robots typically use slam_toolbox or Cartographer for it.

Most lidar SLAM today works in two halves:

- **The front end** turns sensor data into measurements: scan matching between one pose and the next (lesson 11.5), and noticing when the robot has come back to somewhere it has been.
- **The back end** takes all the measurements and works out the set of poses that agrees with them best.

This lesson builds a small version of each.

## The pose graph

Draw the robot's path as dots joined by lines. Each dot is a **pose**: where the robot was when it took a scan. Each line is a **measurement**: the move between two poses, as scan matching measured it. That drawing is a **pose graph**: the poses are its nodes, the measurements its edges.

Each scan is kept, attached to its pose. The map is not stored separately: it is drawn by placing every scan at its pose, as lesson 11.4 did. So the map is only as straight as the poses; and if the poses are corrected, the map can simply be drawn again from the same scans, and it comes out corrected.

Adding up the moves, `compose` after `compose`, gives the first guess at every pose: dead reckoning, only with scan matching instead of wheels. Each pose is exactly where its one measurement from the pose before says it is; nothing disagrees, so there is nothing to correct. Until the robot comes back.

## The drift that remains

The building is a corridor 2 m wide round a block of rooms, 20 by 12 m outside. The robot drives once round it in 0.5 m moves, and on for another 6 m past its start: 124 poses. Its lidar reaches 4 m.

In long, plain corridors, scan matching is at its weakest (lesson 11.5, task 4), and turns are where a small error matters most. So in this program each measured move has errors of about 1 cm along and half that sideways, and each turn is measured 0.1 degrees too far to the left on average, give or take 0.3. These come from a random number generator, not from running lesson 11.5's matcher on simulated scans: that would make the program ten times slower, and this lesson is about what happens *after* the matching. The errors are of the size such a matcher makes here.

A tenth of a degree per move adds up: by the end of the lap the heading is 12 degrees out, and the map bends. When the robot is back at its start, it believes it is 1.5 m away from it.

## Loop closure

At pose 108, back near the start, the robot believes it is 76 cm from pose 1. If it really is near there, today's scan and pose 1's scan see the same walls, and matching them measures the move between pose 1 and pose 108 directly. That new measurement is a **loop closure**: an edge between two poses far apart along the path.

To find them, the program looks, at every new pose, for an old pose at least 60 poses back that it believes is within 1 m. Real systems do the same, then check: they match the two scans, and accept the closure only if the match is good (lesson 11.5's pairs and mean gap). Because the robot's guess may be a metre or more out by then, they match closures with a slower, wider search than they use from one pose to the next, such as the correlative matching of lesson 11.5. In this program, the closure's measurement comes from the same random stand-in as every other move.

Now the graph disagrees with itself. Following the moves round the lap from pose 1 to pose 108 says one thing; the closure says another, 1.3 m and about 11 degrees different. Both are measurements; neither is the truth. The back end's job is the set of poses that disagrees with all of them as little as possible.

## Spreading the correction

The simplest back end is **relaxation**. Leave pose 0 where it is: the map is drawn from it. For every other pose, ask each measurement that touches it where it should be (`compose` from the pose at the other end, or from the other end backwards, with the move turned round), and move the pose to the **average** of those answers. Positions are averaged normally; headings as in lesson 11.3. Do that for every pose, and that is one round. Repeat.

A pose in the middle of the chain, with one measurement either side, does not move in the first round: both its neighbours agree with it. The poses at the closure do, because there two measurements disagree. In the next round their neighbours move a little, and so on: the correction spreads along the path like heat along a bar, fastest at first, slower and slower as it evens out. With 124 poses, it takes thousands of rounds. Each round is cheap, so that is still a small fraction of a second.

## In C++

`PoseGraph` holds the poses, the measurements, and, for each pose, which measurements touch it. `add_pose` and `add_measurement` build it as the robot drives; `relax` does one round. Copying a `PoseGraph` copies everything (it is made of vectors), so the program keeps the graph as built and relaxes a copy.

`report` compares the poses with the truth. `draw_map` draws where the lidar's beams ended (every 5 degrees, from every second pose), placed using the poses given: `#` where any landed, in 40 cm squares. It is lesson 11.4's map without the free space, which is enough to see whether walls line up.

::: scene slam
bias: 0.1
closures: 1
:::

```cpp run
#include <cmath>
#include <iomanip>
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

struct Edge {               // "pose `to`, seen from pose `from`, is at `move`": one measurement
    int from, to;
    Pose move;
};

double wrap(double a) {
    return std::remainder(a, 2 * pi);
}

Pose compose(const Pose& a, const Pose& move) {     // lesson 11.5's
    double c = std::cos(a.heading), s = std::sin(a.heading);
    return {a.x + c * move.x - s * move.y, a.y + s * move.x + c * move.y, wrap(a.heading + move.heading)};
}

Pose between(const Pose& a, const Pose& b) {        // lesson 11.5's
    double c = std::cos(a.heading), s = std::sin(a.heading), dx = b.x - a.x, dy = b.y - a.y;
    return {c * dx + s * dy, -s * dx + c * dy, wrap(b.heading - a.heading)};
}

Pose inverse(const Pose& m) {                       // the same move, seen from the other end
    return between(m, {0, 0, 0});
}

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

// the robot's path as a graph: each pose a node, each measured move between two poses an edge
class PoseGraph {
public:
    int add_pose(const Pose& guess) {
        poses_.push_back(guess);
        touching_.emplace_back();
        return poses_.size() - 1;
    }
    void add_measurement(int from, int to, const Pose& move) {
        edges_.push_back({from, to, move});
        touching_[from].push_back(edges_.size() - 1);
        touching_[to].push_back(edges_.size() - 1);
    }
    // one round of relaxation: move each pose to the average of where its measurements say it should be
    void relax() {
        for (std::size_t i = 1; i < poses_.size(); ++i) {   // pose 0 stays put: the map is drawn from it
            double x = 0, y = 0, s = 0, c = 0;
            for (int e : touching_[i]) {
                const Edge& m = edges_[e];
                Pose said = m.to == static_cast<int>(i) ? compose(poses_[m.from], m.move) : compose(poses_[m.to], inverse(m.move));
                x += said.x; y += said.y; s += std::sin(said.heading); c += std::cos(said.heading);
            }
            double n = touching_[i].size();
            poses_[i] = {x / n, y / n, std::atan2(s, c)};   // headings averaged as in lesson 11.3
        }
    }
    const std::vector<Pose>& poses() const { return poses_; }
    std::size_t edge_count() const { return edges_.size(); }

private:
    std::vector<Pose> poses_;
    std::vector<Edge> edges_;
    std::vector<std::vector<int>> touching_;    // for each pose, the edges that touch it
};

void report(const std::string& name, const std::vector<Pose>& poses, const std::vector<Pose>& truth) {
    double worst = 0, total = 0;
    for (std::size_t i = 0; i < poses.size(); ++i) {
        double d = std::hypot(poses[i].x - truth[i].x, poses[i].y - truth[i].y);
        total += d;
        worst = std::max(worst, d);
    }
    std::cout << std::setw(20) << name << ": mean " << std::setw(5) << 100 * total / poses.size() << " cm out, worst " << std::setw(5) << 100 * worst
              << " cm, last pose " << std::setw(5) << 100 * std::hypot(poses.back().x - truth.back().x, poses.back().y - truth.back().y) << " cm\n";
}

// where the lidar's beams end, drawn from each believed pose: '#' where any landed
void draw_map(const std::vector<Wall>& walls, const std::vector<Pose>& poses, const std::vector<Pose>& truth) {
    const double cell = 0.4;
    const int cols = 52, rows = 32;
    std::vector<std::string> grid(rows, std::string(cols, ' '));
    for (std::size_t i = 0; i < poses.size(); i += 2) {
        for (int b = 0; b < 72; ++b) {
            double a = b * 5 * pi / 180, r = cast(walls, truth[i].x, truth[i].y, truth[i].heading + a, 4.0);
            if (r >= 4.0) continue;
            double x = poses[i].x + r * std::cos(poses[i].heading + a), y = poses[i].y + r * std::sin(poses[i].heading + a);
            int col = static_cast<int>(std::floor((x + 0.4) / cell)), row = static_cast<int>(std::floor((y + 0.4) / cell));
            if (col >= 0 && col < cols && row >= 0 && row < rows) grid[row][col] = '#';
        }
    }
    for (int row = rows - 1; row >= 0; --row) std::cout << grid[row] << "\n";
}

int main() {
    std::cout << std::fixed << std::setprecision(1);
    std::vector<Wall> building;
    add_box(building, 0, 0, 20, 12);                // a corridor 2 m wide, round a block of rooms
    add_box(building, 2, 2, 18, 10);

    std::vector<Pose> truth;                        // once round, and on past the start, in 0.5 m moves
    double corners[6][2] = {{1, 1}, {19, 1}, {19, 11}, {1, 11}, {1, 1}, {7, 1}};
    for (int k = 0; k < 5; ++k) {
        double dx = corners[k + 1][0] - corners[k][0], dy = corners[k + 1][1] - corners[k][1];
        int n = static_cast<int>(std::lround(std::hypot(dx, dy) / 0.5));
        for (int s = 0; s < n; ++s) truth.push_back({corners[k][0] + dx * s / n, corners[k][1] + dy * s / n, std::atan2(dy, dx)});
    }

    // what scan matching reports for the move from pose a to pose b: the truth, with small errors,
    // standing in for lesson 11.5's icp so that this program can concentrate on what happens next
    std::mt19937 gen(6);
    std::normal_distribution<double> along(0.0, 0.01), side(0.0, 0.005), turn(0.1 * pi / 180, 0.3 * pi / 180);
    auto match_scans = [&](int a, int b) {
        Pose m = between(truth[a], truth[b]);
        return Pose{m.x + along(gen), m.y + side(gen), wrap(m.heading + turn(gen))};
    };

    PoseGraph graph;
    graph.add_pose(truth[0]);
    int closures = 0;
    for (int k = 1; k < static_cast<int>(truth.size()); ++k) {
        Pose move = match_scans(k - 1, k);
        graph.add_pose(compose(graph.poses()[k - 1], move));
        graph.add_measurement(k - 1, k, move);
        // been here before? look for an old pose, at least 60 back, believed to be within 1 m
        int best = -1;
        double nearest = 1.0;
        for (int j = 0; j + 60 <= k; ++j) {
            double d = std::hypot(graph.poses()[j].x - graph.poses()[k].x, graph.poses()[j].y - graph.poses()[k].y);
            if (d < nearest) { nearest = d; best = j; }
        }
        if (best >= 0) {
            graph.add_measurement(best, k, match_scans(best, k));    // a loop closure: today's scan matched with an old one
            if (closures++ == 0) std::cout << "first loop closure: pose " << k << " matched with pose " << best << ", believed " << 100 * nearest << " cm apart\n";
        }
    }
    std::cout << truth.size() << " poses, " << graph.edge_count() << " measurements, " << closures << " of them loop closures\n\n";

    std::vector<Pose> chained = graph.poses();      // before relaxing: every move simply added up
    report("moves added up", chained, truth);
    PoseGraph relaxed = graph;
    for (int done = 0; done < 10000; ++done) {
        relaxed.relax();
        if (done + 1 == 10 || done + 1 == 100 || done + 1 == 1000 || done + 1 == 3000 || done + 1 == 10000) {
            report("relaxed " + std::to_string(done + 1) + " rounds", relaxed.poses(), truth);
        }
    }
    std::cout << "\nthe map from the moves added up:\n";
    draw_map(building, chained, truth);
    std::cout << "\nthe map after 10000 rounds:\n";
    draw_map(building, relaxed.poses(), truth);
}
```

```output
first loop closure: pose 108 matched with pose 1, believed 76.4 cm apart
124 poses, 137 measurements, 14 of them loop closures

      moves added up: mean  96.3 cm out, worst 163.1 cm, last pose  80.4 cm
   relaxed 10 rounds: mean  95.2 cm out, worst 163.1 cm, last pose  44.0 cm
  relaxed 100 rounds: mean  82.8 cm out, worst 146.3 cm, last pose  29.9 cm
 relaxed 1000 rounds: mean  51.1 cm out, worst 107.9 cm, last pose  15.4 cm
 relaxed 3000 rounds: mean  34.8 cm out, worst  65.4 cm, last pose  16.5 cm
relaxed 10000 rounds: mean  32.6 cm out, worst  60.7 cm, last pose  17.3 cm

the map from the moves added up:
                         ##########             #   
                 #########                      #   
          #########                             #   
   ########                               ##    #   
####                              ##########    #   
                          #########        #    #   
                  #########                #    #   
          #########                        #    ##  
    #######                                ##   ##  
    #                                       #    #  
    #                                       #    #  
    #                                       #    #  
    #                                       #    #  
    #                                       #    #  
#   ##                                      #    #  
#    #                                      #    #  
#    #                                      ##   ## 
#    #                                       #   ## 
#    #                                      ##    # 
##   ##                                      #    # 
##    #                                      #    # 
##   ##                                      #    # 
##    #                                      #    # 
##   ##                   #                 ##    # 
##   ###              ###     ################    ##
###  ############################ #               ##
###   ##### # ####                                 #
###    #  #####                                    #
###    ####                #                ########
####                  ## #    ################      
################################# #                 
 # ## # ##    #####                                 

the map after 10000 rounds:
                                        ##########  
##################################################  
#                          #                     #  
#                                                #  
#                                                #  
#                                                #  
#    ########################################    #  
#    #                     #                #    #  
#    #                                      #    #  
#    #                                      #    #  
#    #                                      #    #  
#    #                                      #    #  
#    #                                      #    #  
#    #                                      #    #  
#    #                                      #    #  
#    #                                      #    #  
#    #                                      #    #  
#    #                                      #    #  
#    #                                      #    #  
##   #                                      ##   ## 
#    #                                      ##   ## 
##   #                                       #    # 
#    #                                       #    # 
##   #                                       #    # 
##   #                        # ### ##########    # 
##   #########################################    # 
##    ### # #                                     # 
##                                                # 
##                                                # 
##                             ### ################ 
##################################################  
 #########                                          
```

## Reading the output

**The first loop closure** comes at pose 108, which believes it is 76 cm from pose 1. In truth, pose 108 is at (1, 3) and pose 1 at (1.5, 1), 2 m apart: the robot is further off than it thinks, which is exactly why the closure is needed. By the end of the overrun there are 14 closures, all made from pose 108 onwards, each with an early pose.

**Moves added up**, the poses are on average 96 cm out, the worst 1.6 m (at the top left corner), and the last pose 80 cm. The first map shows it: the top corridor is a sloping double line, the inner block does not close, and where the robot drove the bottom corridor a second time, its walls are drawn again, slanting across the first ones.

**Relaxed**, 10 rounds move only the poses near the closures: the last pose improves to 44 cm, and the mean hardly at all. After 100 rounds the mean is 83 cm; after 1,000, 51; after 3,000, 35; after 10,000, 33 cm with the worst 61 cm, and by then it has nearly stopped changing. The second map is a rectangle again: the top corridor level, the block closed, the bottom corridor drawn once. A few walls are a square thick, the residue of the remaining error.

**Why not zero?** One closure ties the ends of the lap together; it cannot know exactly where, along the way, each small error happened. Random errors in the middle of the loop stay, roughly; only the part that adds up to the disagreement at the closure is removed. More closures, from driving the same corridors again or from corridors that cross, pin down more of the path. A big building with many loops ends up very accurate.

## What real systems do

Relaxation gets most of the way, slowly. Real back ends solve the same problem as a least-squares problem, like lesson 7.6's fitting but with thousands of unknowns: the poses that make the sum of squared disagreements smallest, each measurement **weighted** by how much it is trusted (a sideways error of 0.5 cm counts more than an along-track error of 1 cm, and both are compared with angles in the right proportion). They use the Gauss-Newton method, which solves for a correction to every pose at once and repeats a few times. Run on this program's graph as a check, Gauss-Newton reaches 21 cm mean and 45 cm worst in 20 steps, against relaxation's 33 and 61 after 10,000 rounds. The libraries that do this are g2o, Ceres and GTSAM; slam_toolbox uses Ceres.

Real systems also differ in the front end. Cartographer matches each scan not with the previous scan but with a small local map, a **submap** built from the last few dozen scans, which is steadier; and it searches for loop closures continuously, in the background, against all the old submaps.

When the map is finished, it is drawn again from every scan at its corrected pose, as a proper occupancy grid (lesson 11.4), and saved. From then on, the robot can switch to localising on that map with a particle filter (lesson 11.3: amcl, in ROS 2) and plan routes across it, which is Part 12.

## What a loop cannot fix

- **Errors that cancel round the loop.** If every distance is measured 2% short, the whole rectangle shrinks by 2%, and it still closes. The closure sees nothing wrong (task 3). Calibrate distances some other way.
- **A false loop closure.** Two corridors that look the same can match well. A closure that says the robot is somewhere it is not drags the whole map to agree with it (task 2). Real systems check closures hard, and newer back ends can recognise and switch off a closure that disagrees with everything else.

::: warn Common mistakes at this stage
- **Storing the map instead of the scans.** The map must be redrawn when poses change, so keep each scan with its pose.
- **Moving pose 0.** Something has to stay fixed, or the whole map drifts while it straightens.
- **Averaging headings as plain numbers.** 179 and -179 degrees must average to 180, not 0.
- **Accepting every closure.** One false closure does more harm than all the drift.
- **Expecting relaxation to be quick.** It is simple and safe, but slow; real systems use least-squares solvers.
:::

## Tasks

::: task 2 A graph by hand
A robot drives round a square in four moves, ending where it started, then recognises its start. Draw the pose graph. How many poses and measurements are there? Which is the loop closure? If the moves are added up, which pose is wrong, and by how much does the closure say?

::: solution
Five poses: 0 at the start, then 1, 2, 3 at the corners, then 4 back at the start. Five measurements: the four moves (0 to 1, 1 to 2, 2 to 3, 3 to 4) and the closure, 0 to 4, measured as roughly no move at all. Added up, the moves put pose 4 wherever their errors took it; the closure says it should be at pose 0. The difference between the two is the total error of the four moves, and relaxation shares it out between poses 1 to 4.
:::
:::

::: task 3 No closures
Change `if (best >= 0)` to `if (false)`, so no loop closures are added. Run it. What does relaxation do, and why?

::: solution
Nothing: every line reads 96.6 cm mean, 163.1 cm worst, 81.0 cm last, from no rounds to 10,000. (The numbers differ slightly from the run with closures, because the closures' measurements no longer use up random numbers.) Every pose was put exactly where its measurement from the pose before says, so every measurement agrees with the poses: the average of what they say is where each pose already is. Without a second opinion, there is nothing to correct. Relaxation only spreads disagreements.
:::
:::

::: task 3 A false closure
Corridors look alike. Just before `std::vector<Pose> chained = graph.poses();`, add `graph.add_measurement(18, 74, Pose{0, 0, 0});`: a closure saying pose 74, in the middle of the top corridor facing left, is exactly where pose 18 was, in the middle of the bottom corridor facing right. Run it.

::: solution
The mean error after 10,000 rounds is 536 cm, the worst 10 m, against 33 cm without the false closure. Two poses 10 m apart and facing opposite ways have been told they are the same; relaxation folds the loop over to try to agree, and the map becomes a tangle. One false closure among 137 measurements destroys the map, which is why real systems check every closure before accepting it.
:::
:::

::: task 4 What the loop cannot see
In `match_scans`, change `m.x + along(gen)` to `0.98 * m.x + along(gen)`: every distance measured 2% short, as if the matcher's distances came from wheels 2% too big in plain corridors. Run it, and compare the relaxed result with the normal run.

::: solution
After 10,000 rounds the mean is 49.3 cm and the worst 95.2 cm, against 32.6 and 60.7. With every distance 2% short, the rectangle is 2% smaller everywhere: 40 cm short along the bottom corridor and 40 cm short along the top, which cancel. The lap still closes, so the closure sees almost nothing of it, and the map stays shrunk. A loop corrects errors that leave it open; it cannot correct errors that keep it closed. The cure is to calibrate (lesson 11.1), or to have measurements of absolute size, such as landmarks at known positions (lesson 11.2).
:::
:::

## Check yourself

::: check
Q: What are the nodes and the edges of a pose graph?
* Nodes are the robot's poses when it took scans; edges are measured moves between them
- Nodes are walls; edges are beams
- Nodes are grid cells; edges join neighbouring cells
Why: Correcting the graph means moving the nodes to agree better with the edges.

Q: Why does a SLAM system keep each scan with its pose, rather than just the finished map?
* When the poses are corrected, the map can be drawn again from the same scans
- Scans take less memory than maps
- The scans are needed for odometry
Why: A map drawn from wrong poses cannot be straightened afterwards without its scans.

Q: What is a loop closure?
- The moment the robot stops
* A measurement between the current pose and a much earlier one, made by recognising the place
- The last move of a lap
Why: It is the second opinion that shows how far the chain of moves has drifted.

Q: Relaxation with no loop closures leaves every pose where it was. Why?
* Each pose already agrees exactly with its measurements, so there is no disagreement to spread
- Relaxation only works on loops of more than 100 poses
- Pose 0 is fixed
Why: Corrections come from measurements that disagree.

Q: Every distance is measured 2% short. Why can a loop closure not fix that?
* A loop scaled down by 2% still closes, so the closure sees almost nothing wrong
- Loop closures only correct headings
- 2% is too small to matter
Why: A loop corrects errors that leave it open, not ones that keep it closed.
:::

## Key terms

| Term | Meaning |
|---|---|
| SLAM | Simultaneous localisation and mapping: building a map and finding the robot in it at the same time. |
| Front end | The part of SLAM that turns sensor data into measurements: scan matching and loop closure detection. |
| Back end | The part that finds the poses agreeing best with all the measurements. |
| Pose graph | Poses as nodes and measured moves between them as edges. |
| Loop closure | A measurement between the current pose and an earlier one, from recognising the place. |
| Relaxation | Repeatedly moving each pose to the average of where its measurements say it should be. |
| Least squares | Choosing the answer with the smallest sum of squared disagreements, each weighted by how much it is trusted. |
| Submap | A small local map built from a few dozen scans, used by Cartographer to match against. |
