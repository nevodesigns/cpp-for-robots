title: Structs
minutes: 55
robot: Where a robot is takes three numbers: its x and y on the map, and which way it is facing. Together they are called its pose. In lesson 1.9, `distance_to` needed four separate numbers for two points, and it was easy to pass them in the wrong order. A struct keeps values that belong together in one named bundle, so a pose can be passed, returned and stored as a single thing.
can:
  - define a `struct` with named members and default values
  - make one, and read and change its members
  - pass structs to functions and return them
  - put structs inside structs, and in a `std::vector`
  - explain why `==` does not work on a struct you defined
---

## Before you start

::: check
Q: `distance_to(1.0, 0.5, 4.0, 4.5)` from lesson 1.9 takes four numbers. What goes wrong if two are swapped?
- It does not compile
* It compiles and gives a wrong answer
- It crashes
Why: Four `double`s look the same to the compiler. A struct gives each value a name and makes "a point" one thing that cannot be half-passed.
:::

## A struct of your own

```cpp run
#include <iostream>

struct Pose {
    double x = 0.0;            // metres
    double y = 0.0;            // metres
    double heading_rad = 0.0;  // 0 is along the x axis, anticlockwise is positive
};

int main() {
    Pose start{1.0, 0.5, 0.0};
    Pose here;                 // every member at its default, 0
    here.x = 2.5;
    std::cout << "start: " << start.x << ", " << start.y << ", " << start.heading_rad << "\n";
    std::cout << "here: " << here.x << ", " << here.y << ", " << here.heading_rad << "\n";
}
```

```output
start: 1, 0.5, 0
here: 2.5, 0, 0
```

`struct Pose { ... };` defines a new type called `Pose`. It does not make a pose; it describes what every pose has: three `double`s called `x`, `y` and `heading_rad`, its **members**. The `= 0.0` after each is the value a member gets when nothing else is given. Note the semicolon after the closing brace: a struct definition needs one, unlike a function.

Once defined, `Pose` is a type like `double`:

- `Pose start{1.0, 0.5, 0.0};` makes one, giving the members their values in the order they are written in the struct.
- `Pose here;` makes one with every member at its default.
- `here.x` is one member, read and changed with a dot, just like `scan.size()` in lesson 2.1.

Always give members default values. Without them, `Pose here;` would leave `x`, `y` and `heading_rad` holding whatever was in memory, and reading them is undefined behaviour.

## Functions that take and give poses

The real gain is that a function can now take and return a pose as one value:

::: scene pose
x: 1.5
y: 1.5
heading: 30
d: 1.5
:::

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

struct Pose {
    double x = 0.0;
    double y = 0.0;
    double heading_rad = 0.0;
};

Pose move_forward(Pose p, double distance_m) {
    p.x += std::cos(p.heading_rad) * distance_m;
    p.y += std::sin(p.heading_rad) * distance_m;
    return p;
}

Pose turn(Pose p, double degrees) {
    p.heading_rad += degrees * pi / 180.0;
    return p;
}

void print_pose(Pose p) {
    std::cout << "(" << p.x << ", " << p.y << ") facing "
              << p.heading_rad * 180.0 / pi << " degrees\n";
}

int main() {
    Pose p;
    p = move_forward(p, 2.0);
    p = turn(p, 90.0);
    p = move_forward(p, 1.0);
    print_pose(p);
}
```

```output
(2, 1) facing 90 degrees
```

Each function takes a pose, works on its own copy (lesson 1.9), and returns the changed copy, which `main` stores back with `p = ...`. The robot drove 2 m along x, turned left, and drove 1 m, so it is at (2, 1) facing 90 degrees.

`move_forward` is the most important formula in mobile robotics: moving `d` metres while facing angle `h` changes x by `cos(h) * d` and y by `sin(h) * d`. The demo shows it: set a pose and a distance, and see where `move_forward` puts the robot.

## Copies

Assigning one struct to another copies every member. Afterwards they are separate:

```cpp run
#include <iostream>

struct Pose {
    double x = 0.0;
    double y = 0.0;
    double heading_rad = 0.0;
};

int main() {
    Pose planned{1.0, 2.0, 0.0};
    Pose actual = planned;    // a copy of all three members
    actual.x = 1.08;          // the wheels slipped a little
    std::cout << "planned x " << planned.x << ", actual x " << actual.x << "\n";
}
```

```output
planned x 1, actual x 1.08
```

Robots keep exactly these two side by side: where they meant to be and where they measured themselves to be. The difference is the error that the control lessons later in the course learn to correct.

## Structs inside structs

A member can be any type, including another struct, a `std::string` or a `std::vector`:

```cpp run
#include <cmath>
#include <iostream>
#include <string>
#include <vector>

struct Point {
    double x = 0.0;
    double y = 0.0;
};

struct Robot {
    std::string name;
    Point position;
    double battery_volts = 12.6;
};

double distance(Point a, Point b) {
    return std::hypot(b.x - a.x, b.y - a.y);
}

int main() {
    Robot r{"Rover", {1.0, 2.0}, 12.1};
    r.position.x += 0.5;
    std::cout << r.name << " at (" << r.position.x << ", " << r.position.y << "), "
              << r.battery_volts << " V\n";

    std::vector<Point> route = {{0.0, 0.0}, {3.0, 4.0}, {3.0, 10.0}, {0.0, 10.0}};
    double total_m = 0.0;
    for (std::size_t i = 1; i < route.size(); ++i) {
        total_m += distance(route[i - 1], route[i]);
    }
    std::cout << "Route of " << route.size() << " points, " << total_m << " m\n";
}
```

```output
Rover at (1.5, 2), 12.1 V
Route of 4 points, 14 m
```

- `{1.0, 2.0}` inside the braces makes the `Point` member.
- `r.position.x` reads left to right: the robot's position's x.
- `std::vector<Point>` is a list of points. Each element is a whole `Point`, so `route[i].x` is the x of point `i`. This is how a robot keeps a route, a map's landmarks, or a list of detected obstacles.

The route loop starts at 1 because each step needs the point before it, `route[i - 1]`. It is the same route as lesson 1.10's project, now as data.

## Comparing structs

```cpp run fails
#include <iostream>

struct Point {
    double x = 0.0;
    double y = 0.0;
};

int main() {
    Point a{1.0, 2.0}, b{1.0, 2.0};
    std::cout << (a == b) << "\n";
}
```

C++17 does not know what "equal" means for a type you made up, so `==` does not compile:

```text
error: no match for 'operator==' (operand types are 'Point' and 'Point')
```

That is reasonable: for points measured by a robot, "equal" should mean "close enough" (lesson 1.7). Write the function that says what you mean:

```cpp
bool same_place(Point a, Point b) {
    return distance(a, b) < 0.001;     // within a millimetre
}
```

Lesson 3.3 shows how to teach `==` and `<<` what to do for your own types.

## A forgotten semicolon

```cpp run fails
struct Point {
    double x = 0.0;
    double y = 0.0;
}

int main() {
    Point p;
}
```

```text
error: expected ';' after struct definition
```

GCC names the problem exactly. With other compilers, or in longer files, the message can be confusing and point at the next line, so remember: a struct's closing brace needs a semicolon.

::: warn Common mistakes at this stage
- **No semicolon after the struct.**
- **Members without default values.** They hold rubbish until set. Give every member a default.
- **Values in the wrong order.** `Pose p{0.0, 1.0, 2.0}` fills `x`, `y`, `heading_rad` in the order the struct lists them, whatever you meant.
- **Calling a function and dropping the result.** `move_forward(p, 2.0);` returns the moved pose and throws it away; `p` has not changed. Write `p = move_forward(p, 2.0);`.
- **`==` on a struct.** Write a function that says what equal means.
:::

## Tasks

::: task 5 Drive a square
Using `Pose`, `move_forward` and `turn` from the lesson, drive the robot round a 1 m square (forward 1, turn 90, four times) and print where it ends. It should be back at the start. Is it exactly?

::: solution
```cpp
int main() {
    Pose p;
    for (int side = 0; side < 4; ++side) {
        p = move_forward(p, 1.0);
        p = turn(p, 90.0);
    }
    print_pose(p);
}
```

It prints `(-3.07028e-15, 3.33067e-15) facing 360 degrees`: back at the start to within about 0.000000000000003 m, far smaller than an atom, and facing all the way round. The tiny leftovers are rounding (lesson 1.4). A real robot ends much further off, because its wheels slip; that is a problem for the robotics parts of the course.
:::
:::

::: task 5 The nearest reading
Make a struct `Reading` with an `int angle_deg` and a `double distance_m`. Put five readings in a `std::vector<Reading>`, and write a function that returns the nearest `Reading` (the whole struct, so the angle comes with it).

::: solution
```cpp
#include <cstddef>
#include <iostream>
#include <vector>

struct Reading {
    int angle_deg = 0;
    double distance_m = 0.0;
};

Reading nearest(std::vector<Reading> readings) {
    Reading best = readings[0];
    for (std::size_t i = 1; i < readings.size(); ++i) {
        if (readings[i].distance_m < best.distance_m) {
            best = readings[i];
        }
    }
    return best;
}

int main() {
    std::vector<Reading> scan = {{0, 2.1}, {45, 1.4}, {90, 0.7}, {135, 1.9}, {180, 3.0}};
    Reading r = nearest(scan);
    std::cout << r.distance_m << " m at " << r.angle_deg << " degrees\n";
}
```

It prints 0.7 m at 90 degrees. Returning the struct keeps the two values together; there is no way to get the angle of one reading and the distance of another.
:::
:::

::: task 4 Drain the battery
Give `Robot` from the lesson a function `void drive(Robot& r, double metres)` that moves its position along x by `metres` and takes 0.004 V per metre off the battery. Drive 100 m and print the robot.

::: solution
```cpp
void drive(Robot& r, double metres) {
    r.position.x += metres;
    r.battery_volts -= 0.004 * metres;
}
```

After `drive(r, 100.0);` the robot from the lesson is at x = 101.5 with 11.7 V. The `&` matters: without it the function would change a copy, and `r` in `main` would not move.
:::
:::

::: task 4 Route length as a function
Turn the route loop from the lesson into `double route_length(std::vector<Point> route)`. What should it return for a route of one point, and for an empty route? Make sure it does.

::: solution
```cpp
double route_length(std::vector<Point> route) {
    double total_m = 0.0;
    for (std::size_t i = 1; i < route.size(); ++i) {
        total_m += distance(route[i - 1], route[i]);
    }
    return total_m;
}
```

Both should be 0, and this already gives 0: for size 0 or 1 the loop's condition `1 < route.size()` is false from the start. Checking the edge cases is the habit; here the loop happened to handle them.
:::
:::

::: task 3 Find the bug
This should print `(2, 0)`, but prints `(0, 0)`. Why?

```cpp
Pose p;
move_forward(p, 2.0);
std::cout << "(" << p.x << ", " << p.y << ")\n";
```

::: solution
`move_forward` returns the moved pose, and the call throws it away. `p` was passed by value, so it is unchanged. Write `p = move_forward(p, 2.0);`.
:::
:::

## Check yourself

::: check
Q: What does `struct Pose { ... };` make?
- A pose
* A new type, describing what every pose contains
- A function
Why: It defines the type. `Pose p;` then makes a value of that type.

Q: `Point a{1.0, 2.0}; Point b = a; b.y = 5.0;` What is `a.y`?
* 2
- 5
- It does not compile
Why: `b` is a copy. Changing it does not change `a`.

Q: Why does `a == b` not compile for two `Point`s?
- Structs can never be compared
* C++ does not know what equal means for a type you made, until you tell it
- Points must be compared with `=`
Why: You can write a function such as `same_place`, or teach `==` (lesson 3.3).

Q: In `Robot r{"Rover", {1.0, 2.0}, 12.1};`, what is `{1.0, 2.0}`?
- The battery
* The robot's `position`, a `Point`
- Two separate members
Why: Members are filled in the order the struct lists them: `name`, then `position`, then `battery_volts`.
:::

## Key terms

| Term | Meaning |
|---|---|
| `struct` | Defines a new type made of named members. |
| Member | One named value inside a struct, reached with a dot: `p.x`. |
| Default member value | The value a member has when none is given: `double x = 0.0;`. |
| Pose | Where a robot is and which way it faces: x, y and heading. |
| Aggregate initialisation | Making a struct with values in braces, in member order: `Pose p{1.0, 0.5, 0.0};`. |
