title: Scan matching
minutes: 80
robot: Lesson 11.4 ended in a circle: a map needs good poses, and good poses need a map. This lesson breaks into it from one side. The robot's lidar sees the same room from two places a moment apart; the walls in the second scan are shifted and turned compared with the first, by exactly the robot's move. Line the two scans up, and you have measured the move with the room itself as the ruler: no wheel slip, no wheel size, no drift of 1 degree a metre. Over lesson 11.4's lap, the wheels end 60 cm out; lining up scans ends 1.5 cm out.
can:
  - explain how lining up two scans measures the robot's move
  - work out the rotation and shift that best line up matched pairs of points
  - describe iterative closest point (ICP), and why it needs a starting guess
  - say why matching to the outline, and leaving out unseen points, matter
  - recognise when scan matching fails, and when it fails without warning
---

## Before you start

::: check
Q: A point at (1, 0) is turned by 90 degrees about the origin. Where does it go?
* (0, 1)
- (1, 1)
- (0, -1)
Why: Turning by an angle `a` takes `(x, y)` to `(x cos a - y sin a, x sin a + y cos a)`. This lesson turns whole scans that way.

Q: In lesson 11.3, what does the 2D cross product `ax * by - ay * bx` tell you about two directions?
* How far, and which way, you turn from the first to the second: positive anticlockwise
- The length of their sum
- Whether they have the same length
Why: Here it measures how much one set of points is turned compared with another.

Q: In lesson 11.4, why did the map with a drifting heading draw walls twice?
* Each scan was placed where the robot believed it was, and that belief had drifted
- The lidar was noisy
- The grid cells were too large
Why: This lesson measures the move from the scans, instead of believing the wheels.
:::

## Two scans of one room

Stand in a room, look around, take two steps and turn a little, and look again. Everything you see has moved the opposite way: the wall in front is closer, and the door has slid round to one side. If you could slide and turn your second view until it lay exactly on your first, the slide and turn would be your two steps.

A robot does exactly that with its lidar. Each scan is a set of points, measured in the robot's own frame: `(r cos a, r sin a)` for a beam at angle `a` that went `r` metres. The robot takes a scan, moves, takes another. **Scan matching** finds the move that, applied to the second scan's points, lays them on the first scan's.

The answer is a transform, as in lesson 7.3: a turn and a shift, here forward `x`, sideways `y` and a turn, all measured from where the robot was for the first scan. Three helper functions handle these moves:

- `apply(move, p)` turns a point by the move's turn and shifts it by its `x` and `y`: a point the robot saw from its second place, placed in the first place's frame.
- `compose(pose, move)` chains them, as lesson 7.3 did: start at a pose, make a move measured from it, and get the new pose. Composing every move in turn gives the whole path, the way lesson 8.1's odometry did.
- `between(a, b)` uses lesson 7.3's inverse: the move that takes pose `a` to pose `b`, measured from `a`. The program uses it to know the true move, to check its answers.

Unlike odometry, nothing here depends on the wheels. A wheel that slips, or is 0.1% too small, or a gyro that drifts, does not change what the lidar sees.

## If you knew which point matched which

Suppose you knew, for each point `a[i]` in the second scan, the point `b[i]` in the first scan that it should land on. What turn and shift carry all the `a`s onto their `b`s as nearly as possible, in the sense of the smallest sum of squared gaps? There is an exact answer, in three steps.

**1. The centroids.** Average the `a`s, and average the `b`s. The shift must carry one average onto the other, whatever the turn, so the turn can be found from the points measured from their own averages. Call those `p[i]` and `q[i]`.

**2. The turn.** For one pair alone, the turn from `p` to `q` is the angle between them: `atan2(cross(p, q), dot(p, q))`, the 2D cross product (lesson 11.3) for the sine part and the dot product for the cosine part. For many pairs, add up all the cross products and all the dot products first, then take one `atan2`:

```text
angle = atan2( sum of cross(p[i], q[i]),  sum of dot(p[i], q[i]) )
```

Points far from the centroid have bigger cross and dot products, so they count for more; rightly, since a small turn moves them further, which makes them better at showing it. This is exactly the turn with the smallest sum of squared gaps.

**3. The shift.** Turn the `a` centroid by that angle, and the shift is whatever carries it onto the `b` centroid.

That is `best_fit` in the program, about fifteen lines. In 3D the same problem is solved with a matrix factorisation called the singular value decomposition (it is often called the Kabsch or Umeyama method, and Eigen's `JacobiSVD` does it); in 2D one `atan2` is enough.

## Not knowing: guess, solve, repeat

A lidar does not say which point matches which. Beam 37 in the second scan has nothing to do with beam 37 in the first: the robot has moved. So guess:

1. Place every point of the second scan using the current guess of the move.
2. Pair each with the **nearest** point of the first scan.
3. Solve `best_fit` for those pairs: a new guess.
4. Repeat until the guess stops changing.

This is **iterative closest point**, **ICP**, published by Besl and McKay in 1992 and still the basis of most scan matchers. The first pairings are partly wrong, because the guess is wrong; but most points are near their true partners, so the new guess is better, so the pairings improve, and so on. Each round lowers the mean gap, and it settles.

Where it starts matters. From a guess close to the truth, the nearest points are nearly the right ones. From a guess far away, say 60 degrees out, the nearest point to a wall is often a different wall, and ICP settles on an answer where those wrong pairs fit best: a **local minimum**, wrong, but stable. This is why robots start ICP from the odometry's guess: wrong by centimetres and a degree or two, and close enough.

## Two things that make it work

A first version of this program did exactly the four steps above. It found a 10-degree turn as 9.70 degrees, and over the lap below it ended 47 cm out: better than the wheels' 60, and far worse than it should be. Two causes, and two fixes.

**The beams hit different spots.** With one beam a degree, points on a wall 4 m away are 7 cm apart, and after the robot moves, the second scan's beams hit the wall between the first scan's points, not on them. So even the perfect move leaves gaps of up to 3.5 cm to the nearest point, and they do not cancel out: they pull the answer off. The fix is to pair each point not with the nearest *point* of the first scan, but with the nearest point on its **outline**: the lines joining neighbouring points that are less than 20 cm apart, and so probably on the same surface. A point on a wall then pairs with a spot on the wall itself.

**Each scan sees things the other did not.** From its second place, the robot sees bits of wall that the pillar hid from its first place, and the reverse. Those points have no true partner. Their nearest point on the outline is the end of a surface the first scan did see, the edge of the shadow, and pairing them drags the answer towards that edge. With the outline but not this fix, the turn comes out at 9.785 degrees and the lap ends 58 cm out, no better than the wheels. The fix: **leave out** a point whose nearest outline point is the end of a surface, or that is more than 30 cm from any outline at all (probably something that has moved, or appeared).

With both, the program below finds the turn to 0.05 degrees and ends the lap 1.5 cm out. Task 2 asks you to take each fix out and see.

One more detail, for speed. Searching all 360 points of the first scan for every point of the second, in every round, is 130,000 distances a round; the lap below does it about 2,000 times. But the partner of a point is always seen in about the same direction from the first pose. So the program works out each point's direction, finds the first scan's point at that direction, and searches only 20 beams either side. Finding it uses `std::lower_bound`, from `<algorithm>`: given a sorted range and a value, it returns the first element that is not less than the value. It does that by a **binary search**, checking the middle and throwing away the half that cannot hold the answer, again and again, so it needs about 9 checks for 360 points. The range is sorted because the first scan's points are stored in beam order. That is nine times less work, and here it gives exactly the same answers.

## In C++

The program uses lesson 11.4's room and a 360-beam lidar, one beam a degree, out to 8 m, with 1 cm of noise. First, two scans: one from (1, 1) facing along x, one from 30 cm further on, 10 cm to the left and turned 10 degrees. It runs ICP from three starting guesses: what odometry might say (25 cm, no sideways move, 6 degrees), no move at all, and a 60-degree turn. Each round it prints how many points were paired, their mean gap, and the move so far.

Then it drives lesson 11.4's lap of 56 moves of 25 cm, with odometry whose heading drifts 1 degree a metre. It adds up the odometry's moves, and separately the moves ICP finds when started from each odometry guess, and compares both with the truth every 14 moves.

::: scene icp
heading: 20
shift: 0.2
method: 2
:::

```cpp run
#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <random>
#include <vector>

const double pi = 3.14159265358979;

struct Point {
    double x, y;
};

struct Pose {               // a position and heading; also "a move": where pose B is, seen from pose A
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

double wrap(double a) {
    return std::remainder(a, 2 * pi);
}

Point apply(const Pose& t, const Point& p) {        // turn p by the heading, then shift it
    double c = std::cos(t.heading), s = std::sin(t.heading);
    return {t.x + c * p.x - s * p.y, t.y + s * p.x + c * p.y};
}

Pose compose(const Pose& a, const Pose& move) {     // start at a, then make a move measured from a
    Point p = apply(a, {move.x, move.y});
    return {p.x, p.y, wrap(a.heading + move.heading)};
}

Pose between(const Pose& a, const Pose& b) {        // the move that takes a to b, measured from a
    double c = std::cos(a.heading), s = std::sin(a.heading), dx = b.x - a.x, dy = b.y - a.y;
    return {c * dx + s * dy, -s * dx + c * dy, wrap(b.heading - a.heading)};
}

// a 360-beam lidar, one beam per degree: the points it sees, in the robot's own frame
std::vector<Point> scan(const std::vector<Wall>& walls, const Pose& p, std::mt19937& gen) {
    std::normal_distribution<double> noise(0.0, 0.01);
    std::vector<Point> points;
    for (int b = 0; b < 360; ++b) {
        double a = b * pi / 180, r = cast(walls, p.x, p.y, p.heading + a, 8.0);
        if (r >= 8.0) continue;
        r += noise(gen);
        points.push_back({r * std::cos(a), r * std::sin(a)});
    }
    return points;
}

// the closed-form answer: the rotation and shift that best carry each a[i] onto b[i]
Pose best_fit(const std::vector<Point>& a, const std::vector<Point>& b) {
    double n = a.size(), ax = 0, ay = 0, bx = 0, by = 0;
    for (std::size_t i = 0; i < a.size(); ++i) { ax += a[i].x; ay += a[i].y; bx += b[i].x; by += b[i].y; }
    ax /= n; ay /= n; bx /= n; by /= n;                 // the two centroids
    double dots = 0, crosses = 0;
    for (std::size_t i = 0; i < a.size(); ++i) {
        double px = a[i].x - ax, py = a[i].y - ay, qx = b[i].x - bx, qy = b[i].y - by;
        dots += px * qx + py * qy;
        crosses += cross(px, py, qx, qy);
    }
    double angle = std::atan2(crosses, dots);
    double c = std::cos(angle), s = std::sin(angle);
    return {bx - (c * ax - s * ay), by - (s * ax + c * ay), angle};   // the shift that lands a's centroid on b's
}

struct Match {
    Pose move;                  // where the robot was for the second scan, seen from where it was for the first
    int iterations, pairs;
    double mean_gap;            // how far, on average, each paired point is from the earlier scan's outline
};

// iterative closest point: pair each point with the nearest point of the earlier scan, solve, repeat
Match icp(const std::vector<Point>& before, const std::vector<Point>& now, Pose guess, bool show) {
    Match m{guess, 0, 0, 0.0};
    std::size_t n = before.size();
    std::vector<bool> joined(n);                    // is before[i] on the same surface as before[i + 1]?
    std::vector<double> bearing(n);                 // the direction each point was seen in, 0 to 2 pi, in beam order
    for (std::size_t i = 0; i < n; ++i) {
        const Point& r0 = before[i];
        const Point& r1 = before[(i + 1) % n];
        joined[i] = std::hypot(r1.x - r0.x, r1.y - r0.y) < 0.2;
        bearing[i] = std::atan2(r0.y, r0.x);
        if (bearing[i] < 0) bearing[i] += 2 * pi;
    }
    for (int iteration = 1; iteration <= 50; ++iteration) {
        std::vector<Point> from, to;
        double total = 0;
        for (const Point& p : now) {
            Point q = apply(guess, p);                  // this point, placed using the current guess
            double best = 1e9;
            Point nearest{};
            bool at_edge = false;
            double direction = std::atan2(q.y, q.x);
            if (direction < 0) direction += 2 * pi;
            int middle = std::lower_bound(bearing.begin(), bearing.end(), direction) - bearing.begin();
            for (int k = middle - 20; k <= middle + 20; ++k) {  // the nearest point on the earlier scan's outline,
                std::size_t i = (k + n) % n;                    // among the points seen in about the same direction
                const Point& r0 = before[i];
                const Point& r1 = before[(i + 1) % n];
                double ex = r1.x - r0.x, ey = r1.y - r0.y, t = 0;
                if (joined[i]) t = std::clamp(((q.x - r0.x) * ex + (q.y - r0.y) * ey) / (ex * ex + ey * ey), 0.0, 1.0);
                double d = std::hypot(q.x - (r0.x + t * ex), q.y - (r0.y + t * ey));
                if (d < best) {
                    best = d;
                    nearest = {r0.x + t * ex, r0.y + t * ey};
                    at_edge = !joined[i] || (t == 0 && !joined[(i + n - 1) % n]) || (t == 1 && !joined[(i + 1) % n]);   // the end of a surface it saw
                }
            }
            if (best < 0.3 && !at_edge) {               // too far, or past the end of what the earlier scan saw: leave it out
                from.push_back(p);
                to.push_back(nearest);
                total += best;
            }
        }
        Pose next = best_fit(from, to);
        double change = std::hypot(next.x - guess.x, next.y - guess.y) + std::abs(wrap(next.heading - guess.heading));
        m = {next, iteration, static_cast<int>(from.size()), total / from.size()};
        if (show && (iteration <= 4 || iteration % 8 == 0)) {
            std::cout << "  iteration " << std::setw(2) << iteration << ": " << std::setw(3) << m.pairs << " pairs, mean gap "
                      << std::setw(6) << 100 * m.mean_gap << " cm, move (" << next.x << ", " << next.y << ") turned "
                      << next.heading * 180 / pi << " deg\n";
        }
        guess = next;
        if (change < 1e-5) break;               // it has stopped moving
    }
    return m;
}

void report(const Match& m) {
    std::cout << "  stopped after " << m.iterations << " iterations: " << m.pairs << " pairs, mean gap " << 100 * m.mean_gap
              << " cm, move (" << m.move.x << ", " << m.move.y << ") turned " << m.move.heading * 180 / pi << " deg\n";
}

int main() {
    std::vector<Wall> room;
    add_box(room, 0, 0, 6, 5);                      // lesson 11.4's room
    add_box(room, 2.5, 4.4, 3.5, 5.0);
    add_box(room, 4.0, 2.0, 4.8, 2.6);
    add_box(room, 1.8, 2.9, 2.1, 3.2);
    std::mt19937 gen(5);
    std::cout << std::fixed << std::setprecision(3);

    Pose a{1.0, 1.0, 0.0}, b{1.3, 1.1, 10 * pi / 180};
    std::vector<Point> before = scan(room, a, gen), now = scan(room, b, gen);
    Pose truth = between(a, b);
    std::cout << "the true move: (" << truth.x << ", " << truth.y << ") turned " << truth.heading * 180 / pi << " deg\n";
    for (Pose guess : {Pose{0.25, 0.0, 6 * pi / 180}, Pose{0, 0, 0}, Pose{0, 0, 60 * pi / 180}}) {
        std::cout << "\nstarting from (" << guess.x << ", " << guess.y << ") turned " << guess.heading * 180 / pi << " deg:\n";
        report(icp(before, now, guess, guess.x != 0));   // every few iterations shown for the first start only
    }

    // lesson 11.4's lap, with odometry whose heading drifts 1 degree a metre
    std::vector<Pose> path;
    double corners[5][2] = {{1.0, 1.0}, {5.2, 1.0}, {5.2, 3.8}, {1.0, 3.8}, {1.0, 1.0}};
    for (int k = 0; k < 4; ++k) {
        double dx = corners[k + 1][0] - corners[k][0], dy = corners[k + 1][1] - corners[k][1];
        int n = static_cast<int>(std::lround(std::hypot(dx, dy) / 0.25));
        for (int s = 0; s < n; ++s) path.push_back({corners[k][0] + dx * s / n, corners[k][1] + dy * s / n, std::atan2(dy, dx)});
    }
    path.push_back({1.0, 1.0, -pi / 2});            // back where it started

    std::cout << "\nthe lap, " << path.size() - 1 << " moves:\n";
    Pose by_odometry = path[0], by_icp = path[0];
    std::vector<Point> last = scan(room, path[0], gen);
    for (std::size_t k = 1; k < path.size(); ++k) {
        Pose move = between(path[k - 1], path[k]);
        Pose odometry = move;
        odometry.heading += 1.0 * pi / 180 * std::hypot(move.x, move.y);    // the wheels' drift
        std::vector<Point> current = scan(room, path[k], gen);
        by_odometry = compose(by_odometry, odometry);
        by_icp = compose(by_icp, icp(last, current, odometry, false).move);       // odometry is the starting guess
        last = current;
        if (k % 14 == 0 || k == path.size() - 1) {
            std::cout << "after move " << std::setw(2) << k << ": odometry " << std::setw(6) << 100 * std::hypot(by_odometry.x - path[k].x, by_odometry.y - path[k].y)
                      << " cm out, scan matching " << std::setw(5) << 100 * std::hypot(by_icp.x - path[k].x, by_icp.y - path[k].y)
                      << " cm out, heading " << std::setw(6) << wrap(by_icp.heading - path[k].heading) * 180 / pi << " deg out\n";
        }
    }
}
```

```output
the true move: (0.300, 0.100) turned 10.000 deg

starting from (0.250, 0.000) turned 6.000 deg:
  iteration  1: 318 pairs, mean gap  9.442 cm, move (0.258, 0.061) turned 6.691 deg
  iteration  2: 336 pairs, mean gap  6.592 cm, move (0.267, 0.095) turned 7.359 deg
  iteration  3: 338 pairs, mean gap  4.558 cm, move (0.273, 0.109) turned 7.893 deg
  iteration  4: 339 pairs, mean gap  3.556 cm, move (0.277, 0.114) turned 8.302 deg
  iteration  8: 340 pairs, mean gap  1.765 cm, move (0.290, 0.110) turned 9.257 deg
  iteration 16: 341 pairs, mean gap  0.880 cm, move (0.298, 0.103) turned 9.842 deg
  iteration 24: 341 pairs, mean gap  0.811 cm, move (0.299, 0.102) turned 9.941 deg
  iteration 32: 341 pairs, mean gap  0.807 cm, move (0.299, 0.102) turned 9.952 deg
  stopped after 32 iterations: 341 pairs, mean gap 0.807 cm, move (0.299, 0.102) turned 9.952 deg

starting from (0.000, 0.000) turned 0.000 deg:
  stopped after 39 iterations: 341 pairs, mean gap 0.807 cm, move (0.299, 0.102) turned 9.952 deg

starting from (0.000, 0.000) turned 60.000 deg:
  stopped after 50 iterations: 109 pairs, mean gap 12.760 cm, move (0.219, 0.235) turned 71.870 deg

the lap, 56 moves:
after move 14: odometry  9.693 cm out, scan matching 0.409 cm out, heading  0.003 deg out
after move 28: odometry 30.085 cm out, scan matching 0.590 cm out, heading  0.152 deg out
after move 42: odometry 44.958 cm out, scan matching 0.913 cm out, heading  0.130 deg out
after move 56: odometry 59.861 cm out, scan matching 1.455 cm out, heading  0.181 deg out
```

## Reading the output

**From the odometry's guess**, the first round pairs 318 points with a mean gap of 9.4 cm, and moves the guess most of the way. The gap shrinks round by round, fast at first and slowly at the end, and after 32 rounds the move is (0.299, 0.102) turned 9.952 degrees: within 2 mm and 0.05 degrees of the truth. The mean gap of 0.8 cm is the lidar's own noise; it can get no smaller. 341 of 360 points were paired: the other 19 were things only one scan could see.

**From no move at all**, it takes 39 rounds and finds the same answer. A 10-degree, 32 cm move is well within its reach.

**From 60 degrees**, it ends at 71.9 degrees: wrong. But look at the numbers: only 109 points paired, and a mean gap of 12.8 cm, not 0.8. A match that has gone wrong usually says so, and a robot should check: too few pairs, or too big a gap, and it should throw the answer away and trust the odometry for that step. (The 50 rounds were the most the program allows; it had not settled either.)

**The lap.** After 56 moves and 14 m, the wheels' heading is 14 degrees out and their position 60 cm. The scan-matched position is 1.5 cm out and 0.18 degrees. Every move was measured against the walls, so the heading never drifts away.

It is not perfect, and over a long run it would not stay at 1.5 cm. Each match has a small error, a few millimetres and a few hundredths of a degree, and chaining them adds the errors up, as lesson 11.1's did, only far more slowly. In a large building, after a few hundred metres, that is a map with a corridor that does not join up with itself. Lesson 11.6 deals with that.

## When it fails

- **A bad starting guess.** With this room and these two scans, ICP finds the right answer from starting headings between about -20 and 45 degrees (the true turn is 10), and from guesses up to 30 cm too far, though not 40. Beyond that it settles on a wrong answer (task 3). A robot that is picked up and carried has no good guess; that is lesson 11.3's job.
- **Nothing to fix a direction.** In a long, plain corridor, the walls look the same wherever you are along it. ICP finds the sideways position and heading perfectly, and keeps whatever along-the-corridor guess it was given, with a perfect mean gap. This failure does not announce itself (task 4).
- **Things that move.** A person walking past shows up in one scan in one place and in the next somewhere else. The 30 cm limit and the edge rule throw some of those points out; a crowd can still drag the answer.
- **Too little overlap.** Turn too far, or move too fast, between scans, and they share too little to match. Scan often.

Real scan matchers build on these ideas. Many use **point-to-line** ICP, which pairs a point with the line through its two nearest neighbours, as this one does, and solves for the move in a way that converges in a few rounds instead of thirty. Others, like the one in ROS 2's slam_toolbox, use **correlative** scan matching: try every move on a fine grid near the guess and score each against an occupancy grid (lesson 11.4), which is slower but cannot get trapped in a local minimum near the guess.

::: warn Common mistakes at this stage
- **Matching beam `i` to beam `i`.** After a move, the same beam number sees a different spot.
- **Turning about the wrong point.** Solve the turn from points measured from their centroids, and the shift afterwards.
- **Averaging the angles of the pairs.** Add up the cross and dot products, then take one `atan2`; averaging angles breaks at ±180 degrees and weighs every point the same.
- **Starting from zero when odometry is available.** It wastes rounds, and a big move may not converge.
- **Trusting every answer.** Check the number of pairs and the mean gap; reject matches that look wrong.
- **Pairing points the other scan never saw.** They pull the answer towards the edge of the shadow.
:::

## Tasks

::: task 2 Best fit by hand
Two pairs of points: `a` is (1, 0) and (-1, 0); `b` is (2, 1) and (2, -1), with `a[0]` meant to land on `b[0]`. Work through the three steps of `best_fit`: centroids, angle, shift.

::: solution
The centroids are (0, 0) and (2, 0). Measured from them, `p` is (1, 0) and (-1, 0), and `q` is (0, 1) and (0, -1). The cross products are `1 × 1 - 0 × 0 = 1` and `(-1) × (-1) - 0 × 0 = 1`, adding to 2; the dot products are both 0. So the angle is `atan2(2, 0)`, 90 degrees. Turning the `a` centroid (0, 0) by 90 degrees leaves it at (0, 0), so the shift is (2, 0). Check: (1, 0) turned 90 degrees is (0, 1), shifted is (2, 1). Right.
:::
:::

::: task 3 Take the fixes out
In `icp`, first change `if (joined[i]) t = ...` to `if (false) t = ...`, so each point pairs with the nearest point, not the outline. Run it. Then put that back, and instead change `best < 0.3 && !at_edge` to `best < 0.3`. What happens to the 10-degree turn, and to the lap?

::: solution
Nearest points only: the turn comes out at 9.776 degrees from both good starts, and the lap ends 22.6 cm out, with the heading 4.1 degrees out. Without the edge rule: 9.785 degrees, and the lap ends 57.6 cm out with the heading 11.3 degrees out, barely better than the wheels. Each error is a fifth of a degree per match, but it is a bias, the same way every time, so it adds up over 56 matches instead of averaging out. Both fixes are needed for the 1.5 cm.
:::
:::

::: task 3 How good a guess does it need?
Replace the three starting guesses with a loop over starting headings from -60 to 60 degrees in steps of 5, all with no move, and print the turn each one finds, the pairs and the mean gap. Where does it stop finding 10 degrees? Then try guesses of the right turn but `x` too big by 0.1, 0.2, up to 1 m.

::: solution
It finds about 10 degrees from every start between -20 and 45 degrees (from -25 it ends at 9.1 after 50 rounds, not quite settled), and fails outside that: from -30 it ends at -3 degrees, from 50 at 51.6. Every failure shows itself, with fewer than about 240 pairs and a mean gap of over 2 cm. For `x`, it recovers from up to 30 cm too far; from 40 cm it ends at 0.668 with only 180 pairs. It reaches further one way than the other because the room is not symmetrical: which wrong wall is nearest depends on where the furniture is.
:::
:::

::: task 4 The corridor
Make a corridor: two walls, `{-30, 0, 30, 0}` and `{30, 2, -30, 2}`, 2 m apart and much longer than the lidar's 8 m. Take a scan at (0, 1) facing along it, and another at (0.5, 1). Run ICP from guesses of 0.4, 0.5, 0.6 and 0 m forward. What does it find? What do the pairs and the mean gap say?

::: solution
It finds 0.401, 0.497, 0.600 and -0.008: whatever it was given, give or take a few millimetres, with no sideways error and no turn. The pairs (about 290) and the mean gap (about 0.7 cm) look perfect every time. Every point lies on a wall wherever along the corridor you put the robot, so the scans contain no information about that direction, and ICP has nothing to correct the guess with. This is called a **degenerate** case, and the danger is that nothing in the result warns you. Real systems detect it from the shape of the match: how much the gap would grow if the move changed in each direction. Here it would not grow at all along the corridor. A door frame or an alcove gives it something to hold on to.
:::
:::

## Check yourself

::: check
Q: Why does lining up two scans measure the robot's move better than its wheels?
* The walls do not move, so the scans show the robot's true move, whatever its wheels did
- The lidar is faster than the encoders
- Scans have more points
Why: Slip, wheel size and gyro drift do not affect where the walls appear.

Q: In `best_fit`, why are the points measured from their centroids before finding the turn?
* Then the turn can be found without knowing the shift; the shift is found afterwards
- To make the numbers smaller
- Because `atan2` only works near zero
Why: The shift must carry one centroid onto the other whatever the turn, so the two can be separated.

Q: Why does ICP need a starting guess, usually from odometry?
- To decide how many rounds to run
* Pairing each point with its nearest neighbour only finds the right partners when the guess is close; from far away it settles on a wrong answer
- Because `best_fit` needs one
Why: ICP finds the nearest local minimum, not the best one.

Q: ICP returns a move with only 109 of 360 points paired and a mean gap of 13 cm. What should the robot do?
* Distrust it: a good match pairs most points with a gap close to the lidar's noise
- Use it, since ICP always converges
- Run it again from the same guess
Why: A failed match usually shows in these numbers; the corridor is the exception.

Q: Why does scan matching on its own still drift, slowly?
* Each match has a small error, and chaining the matches adds them up
- The walls move
- The lidar gets less accurate with time
Why: Lesson 11.6 uses the moment the robot returns somewhere it has been to correct this.
:::

## Key terms

| Term | Meaning |
|---|---|
| Scan matching | Finding the move between two scans by lining them up. |
| Correspondence | A pairing of a point in one scan with the point it should match in the other. |
| Centroid | The average of a set of points. |
| ICP | Iterative closest point: pair each point with its nearest neighbour, solve for the best move, repeat. |
| Local minimum | An answer that no small change improves, but that is not the best one. |
| Outlier | A point with no true partner, such as something only one scan saw; it is left out. |
| Degenerate | A scene, like a plain corridor, that does not fix every direction of the move. |
| Binary search | Finding a value in a sorted range by halving it each step; `std::lower_bound` does it. |
