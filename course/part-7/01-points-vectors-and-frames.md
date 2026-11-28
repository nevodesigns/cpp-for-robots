title: Points, vectors and frames
minutes: 65
robot: The robot is at one place on the map, facing one way. Its goal is somewhere else. Before it can move, it has to answer three questions, many times a second: is the goal ahead of me or behind? Is it to my left or my right, and by how much should I turn? And how far am I from the path I am meant to be on? Each one is a few lines of arithmetic on vectors. Robotics begins here.
can:
  - tell a point from a vector, and say which operations make sense on each
  - find a vector's length, and a unit vector in its direction
  - use the dot product to tell whether something is ahead, and how far along a path it is
  - use the 2D cross product to tell whether something is to the left or right
  - find the signed angle to turn towards a goal with `std::atan2`
  - measure how far the robot is from a path
---

## Before you start

::: check
Q: In lesson 3.3, how was a point seen 1.5 m ahead of the robot turned into a point on the map?
* Rotate it by the robot's heading, then add the robot's position
- Add the robot's position, then rotate
- Multiply it by the heading
Why: That was the robot frame and the world frame. This part of the course builds everything on them.
:::

## Points and vectors

Lesson 3.3's `Vec2` held two numbers, and they were used for two different things:

- A **point** is a place: the robot is at (2, 1); the dock is at (4, 4.5).
- A **vector** is a displacement, a step with a direction and a length: "3 m along x and 3.5 m along y". It has no place of its own.

They are written the same way, but they obey different rules:

| Operation | Gives | Makes sense? |
|---|---|---|
| point minus point | the vector from one to the other | yes: `dock - robot` is the way to the dock |
| point plus vector | another point | yes: where you are after the step |
| vector plus vector | a vector | yes: two steps, one after another |
| number times vector | a vector | yes: a longer or shorter step |
| point plus point | nothing meaningful | no: what is "the robot plus the dock"? |

Many robotics libraries use separate types for points and vectors so that the compiler refuses the meaningless ones. This course uses one `Vec2` for both, for simplicity, and keeps the rules in mind.

## Length and direction

```cpp run
#include <cmath>
#include <iostream>

struct Vec2 {
    double x = 0.0;
    double y = 0.0;
};

Vec2 operator-(Vec2 a, Vec2 b) { return {a.x - b.x, a.y - b.y}; }
Vec2 operator*(double k, Vec2 v) { return {k * v.x, k * v.y}; }

double length(Vec2 v) { return std::hypot(v.x, v.y); }

Vec2 normalised(Vec2 v) {
    double len = length(v);
    return len > 0.0 ? (1.0 / len) * v : Vec2{};
}

Vec2 direction(double heading_rad) { return {std::cos(heading_rad), std::sin(heading_rad)}; }

int main() {
    Vec2 robot{1.0, 0.5}, dock{4.0, 4.5};
    Vec2 to_dock = dock - robot;
    Vec2 unit = normalised(to_dock);
    std::cout << "to the dock: (" << to_dock.x << ", " << to_dock.y << "), " << length(to_dock) << " m\n";
    std::cout << "unit vector: (" << unit.x << ", " << unit.y << "), length " << length(unit) << "\n";
    Vec2 facing = direction(0.0);
    std::cout << "a robot with heading 0 faces (" << facing.x << ", " << facing.y << ")\n";
}
```

```output
to the dock: (3, 4), 5 m
unit vector: (0.6, 0.8), length 1
a robot with heading 0 faces (1, 0)
```

- The **length** of a vector is Pythagoras, as in lesson 1.5.
- A **unit vector** has length 1. Dividing a vector by its length keeps its direction and throws away its size. `normalised` returns a zero vector for a zero vector, rather than dividing by zero (lesson 1.10).
- `direction(heading)` is the unit vector the robot is facing: `(cos h, sin h)`, the same pair lesson 2.3's `move_forward` used.

## The dot product: is it ahead?

The **dot product** of two vectors multiplies them part by part and adds:

```text
dot(a, b) = a.x * b.x + a.y * b.y
```

It also equals the two lengths multiplied by the cosine of the angle between them. So its *sign* says how the two directions relate: positive if they point roughly the same way (less than 90 degrees apart), zero if they are at right angles, negative if they point roughly opposite ways.

That answers the first question. Take the robot's facing direction and the vector to the goal: a positive dot product means the goal is ahead; negative, behind.

When one of the two is a unit vector, the dot product is something even more useful: how far the other reaches *along* it, called the **projection**. With the facing direction as the unit vector, `dot(facing, to_goal)` is how far ahead of the robot the goal is, measured straight forwards.

## The cross product: left or right?

In 2D, the **cross product** of two vectors is a single number:

```text
cross(a, b) = a.x * b.y - a.y * b.x
```

It equals the two lengths times the *sine* of the angle from `a` to `b`, measured anticlockwise. So its sign says which side: positive if `b` is to the **left** of `a` (anticlockwise from it), negative if to the **right**, zero if they point the same way or opposite.

That answers the second question: `cross(facing, to_goal)` positive means turn left; negative, turn right. (In 3D the cross product is a whole vector; this number is its z part, which is all a robot on a flat floor needs. Lesson 7.4 uses the full one.)

## Together: the signed angle to turn

The dot product is length times length times cosine; the cross product, length times length times sine. Give both to `std::atan2` (lesson 1.5), and the lengths cancel, leaving the angle itself, with its sign:

::: scene vectors
heading: 0
gx: 4.5
gy: 3.5
:::

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

struct Vec2 {
    double x = 0.0;
    double y = 0.0;
};

Vec2 operator-(Vec2 a, Vec2 b) { return {a.x - b.x, a.y - b.y}; }
double dot(Vec2 a, Vec2 b) { return a.x * b.x + a.y * b.y; }
double cross(Vec2 a, Vec2 b) { return a.x * b.y - a.y * b.x; }
Vec2 direction(double heading_rad) { return {std::cos(heading_rad), std::sin(heading_rad)}; }

void describe(Vec2 robot, double heading_deg, Vec2 goal) {
    Vec2 facing = direction(heading_deg * pi / 180.0);
    Vec2 to_goal = goal - robot;
    double ahead = dot(facing, to_goal);
    double side = cross(facing, to_goal);
    double turn_deg = std::atan2(side, ahead) * 180.0 / pi;
    std::cout << "goal " << (ahead > 0 ? "ahead" : "behind") << " by " << ahead << " m, "
              << (side > 0 ? "to the left" : "to the right") << "; turn " << turn_deg << " degrees\n";
}

int main() {
    describe({1.0, 1.0}, 0.0, {4.0, 2.0});
    describe({1.0, 1.0}, 0.0, {0.0, 0.0});
    describe({1.0, 1.0}, 90.0, {4.0, 2.0});
}
```

```output
goal ahead by 3 m, to the left; turn 18.4349 degrees
goal behind by -1 m, to the right; turn -135 degrees
goal ahead by 1 m, to the right; turn -71.5651 degrees
```

The same goal, (4, 2), is ahead and slightly left of a robot facing along x, but mostly to the right of one facing along y. `std::atan2(cross, dot)` gives the angle from the facing direction to the goal, between -180 and 180 degrees, positive for left: exactly the turn a controller needs (lesson 3.2's `turn_to` found the same angle from headings; this finds it straight from positions). The demo draws all of it: the facing direction, the vector to the goal, the projection, and the turn.

## How far off the path?

The robot is meant to drive along the line from A to B. How far from that line is it? The cross product answers this too. With `u` the unit vector from A to B, `cross(u, robot - A)` is the robot's distance from the line, positive on the left of the direction of travel and negative on the right. This is called the **cross-track error**, and lesson 9.5's path follower steers to make it zero.

```cpp
Vec2 a{0.0, 0.0}, b{10.0, 0.0};
Vec2 u = normalised(b - a);
double off = cross(u, robot - a);          // +0.3 means 30 cm to the left of the path
double along = dot(u, robot - a);           // how far along the path, from A
```

The dot product, in the same two lines, says how far along the path the robot has got: when `along` passes `length(b - a)`, it has reached B.

::: warn Common mistakes at this stage
- **Adding two points.** It means nothing. Subtract points to get a vector; add vectors to points.
- **Normalising a zero vector.** It divides by zero. Check the length first, as `normalised` does.
- **Forgetting which way the cross product goes.** `cross(a, b)` is positive when `b` is anticlockwise from `a`. Swap them and the sign flips.
- **Using `std::acos(dot)` for the angle.** It loses the sign (left or right) and is inaccurate near 0 and 180 degrees. Use `std::atan2(cross, dot)`.
- **Mixing frames.** Every vector in one calculation must be in the same frame (lesson 3.3).
:::

## Tasks

::: task 5 Behind me?
A robot at (2, 2) faces 180 degrees. Is a person at (3, 2.2) ahead or behind, and on which side? Work it out with `dot` and `cross`, then check with the program.

::: solution
Facing is (-1, 0) (to rounding), and the vector to the person is (1, 0.2). `dot` is -1: behind, 1 m back. `cross` is (-1)(0.2) - (0)(1) = -0.2: negative, to the right. A robot facing the other way sees the world mirrored: what is to the left of the map's x direction is to its right.
:::
:::

::: task 5 Reached the end?
Write `bool past_end(Vec2 a, Vec2 b, Vec2 robot)` that is true once the robot has gone past B along the line from A to B, using the projection.

::: solution
```cpp
bool past_end(Vec2 a, Vec2 b, Vec2 robot) {
    Vec2 ab = b - a;
    return dot(normalised(ab), robot - a) >= length(ab);
}
```

This works even if the robot is a little to one side of the line, which a test like `robot == b` (lesson 1.7) never would. Path followers use exactly this to know when to move on to the next waypoint.
:::
:::

::: task 4 Which obstacle is in the way?
The robot at (0, 0) faces along x and is 0.5 m wide. Of the obstacles (2, 0.1), (1.5, 0.6), (3, -0.2) and (-1, 0), which are in its way: ahead, and less than 0.25 m to either side of its path?

::: solution
For each, `ahead = dot(facing, p)` and `side = cross(facing, p)` with facing (1, 0): (2, 0.1) is ahead 2, side 0.1: in the way. (1.5, 0.6) is to the left by 0.6: clear. (3, -0.2): ahead 3, right 0.2: in the way. (-1, 0): behind: not in the way. So `ahead > 0 && std::abs(side) < 0.25` is a complete "is it in my lane?" test, and the dot and cross products did all the work.
:::
:::

::: task 3 Why atan2?
Two goals are 90 degrees from the robot's facing direction, one on each side. What do `std::acos(dot / (len_a * len_b))` and `std::atan2(cross, dot)` give for each?

::: solution
`acos` gives +90 degrees for both: it cannot tell left from right. `atan2` gives +90 for the left one and -90 for the right one. A robot using `acos` would turn the same way for both, and away from one of them.
:::
:::

## Check yourself

::: check
Q: What is `dock - robot`, if both are points?
* The vector from the robot to the dock
- A new point halfway between them
- Nothing meaningful
Why: Subtracting points gives the displacement between them.

Q: `dot(facing, to_goal)` is negative. Where is the goal?
- Ahead
* Behind
- Exactly to the side
Why: The dot product is negative when the directions are more than 90 degrees apart.

Q: `cross(facing, to_goal)` is positive. Which way should the robot turn?
* Left
- Right
- Neither
Why: Positive means `to_goal` is anticlockwise from `facing`.

Q: Which gives the signed turn angle to a goal?
- `std::acos(dot)`
* `std::atan2(cross, dot)`
- `dot / cross`
Why: The sine and cosine parts together give the angle with its sign, in the full range.
:::

## Key terms

| Term | Meaning |
|---|---|
| Point | A place. |
| Vector | A displacement: a direction and a length. |
| Unit vector | A vector of length 1, giving only a direction. |
| Normalise | Divide a vector by its length to make a unit vector. |
| Dot product | `a.x b.x + a.y b.y`: positive when two directions agree; with a unit vector, a projection. |
| Projection | How far a vector reaches along a direction. |
| Cross product (2D) | `a.x b.y - a.y b.x`: positive when `b` is to the left of `a`. |
| Signed angle | An angle with a direction: positive for left, negative for right. |
| Cross-track error | How far the robot is to the side of the path it should be on. |
