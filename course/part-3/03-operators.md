title: Operators
minutes: 55
robot: Robot maths is full of 2D vectors: a position, a velocity, the offset from the robot to an obstacle. Written with functions, the next position is `add(position, scale(dt, velocity))`. Written as maths, it is `position + dt * velocity`. C++ lets you teach `+`, `*`, `==` and `<<` what to do with a type you made, so robot code can read like the maths it comes from.
can:
  - define `+`, `-` and `*` for a type of your own
  - define `+=` as a member function
  - define `==` and `!=`, and say why "equal" needs care for measured values
  - make `std::cout <<` print your own types, including enums
  - turn a point seen by the robot into a point on the map
  - say when an operator should not be given a meaning
---

## Before you start

::: check
Q: Why did `a == b` fail to compile for two `Point`s in lesson 2.3?
- `==` only works on numbers
* C++ did not know what equal means for a type you made
- Points cannot be compared at all
Why: Lessons 2.3 and 2.4 promised this lesson would show how to tell it.
:::

## Teaching + to a type

An operator is a function with a special name. `a + b` for two `Vec2`s calls a function called `operator+`, if you write one:

```cpp run
#include <iostream>

struct Vec2 {
    double x = 0.0;
    double y = 0.0;
};

Vec2 operator+(Vec2 a, Vec2 b) {
    return {a.x + b.x, a.y + b.y};
}

Vec2 operator-(Vec2 a, Vec2 b) {
    return {a.x - b.x, a.y - b.y};
}

Vec2 operator*(double k, Vec2 v) {
    return {k * v.x, k * v.y};
}

int main() {
    Vec2 position{1.0, 2.0};
    Vec2 velocity{0.5, -0.25};      // metres per second, in x and y
    double dt = 2.0;
    Vec2 next = position + dt * velocity;
    std::cout << "next: " << next.x << ", " << next.y << "\n";
    Vec2 moved = next - position;
    std::cout << "moved: " << moved.x << ", " << moved.y << "\n";
}
```

```output
next: 2, 1.5
moved: 1, -0.5
```

- `Vec2 operator+(Vec2 a, Vec2 b)` is an ordinary function. Only its name is special: C++ calls it when it sees `+` between two `Vec2`s.
- `return {a.x + b.x, a.y + b.y};` makes the `Vec2` to return straight from braces, in member order, as in lesson 2.3. The function's return type tells C++ what the braces make.
- `dt * velocity` calls `operator*(double, Vec2)`, because the `double` is on the left. `velocity * dt` would need a second function, `operator*(Vec2, double)`, since C++ does not assume the order does not matter.

`position + dt * velocity` follows the usual order of operations (lesson 1.5): the `*` first, then the `+`. Operators you define keep the precedence of the symbol.

## Printing with <<

`std::cout << next` calls `operator<<` with the stream on the left and your value on the right:

```cpp run
#include <iostream>

struct Vec2 {
    double x = 0.0;
    double y = 0.0;
};

std::ostream& operator<<(std::ostream& out, Vec2 v) {
    out << "(" << v.x << ", " << v.y << ")";
    return out;
}

int main() {
    Vec2 dock{4.0, 4.5};
    std::cout << "dock at " << dock << ", robot at " << Vec2{1.0, 0.5} << "\n";
}
```

```output
dock at (4, 4.5), robot at (1, 0.5)
```

`std::ostream` is the type of `std::cout` (and of `std::cerr` and `std::ostringstream`, lesson 2.2, so this works for all of them). The stream is taken by reference, because printing changes it, and returned by reference. Returning it is what makes chaining work: `std::cout << "dock at " << dock` gives back `std::cout`, and the next `<< ", robot at "` is applied to that.

## += as a member

`+=` changes the left side, so it is usually written as a member function:

```cpp run
#include <iostream>

struct Vec2 {
    double x = 0.0;
    double y = 0.0;

    Vec2& operator+=(Vec2 other) {
        x += other.x;
        y += other.y;
        return *this;
    }
};

Vec2 operator*(double k, Vec2 v) {
    return {k * v.x, k * v.y};
}

int main() {
    Vec2 position{0.0, 0.0};
    Vec2 velocity{0.4, 0.3};
    for (int tick = 0; tick < 5; ++tick) {
        position += 0.5 * velocity;      // one tick of 0.5 s
    }
    std::cout << position.x << ", " << position.y << "\n";
}
```

```output
1, 0.75
```

As a member, the left side is the object itself, so `operator+=` takes only the right side. `*this` means "this object"; returning it by reference lets `+=` be used inside a bigger expression, as the built-in `+=` can. (`this` is a pointer, which Part 4 explains. For now, `return *this;` is the standard last line of a `+=`.)

This is the control loop of lesson 1.8 again, in two dimensions: each tick, the position moves on by the velocity times `dt`.

## == and !=

```cpp run
#include <cmath>
#include <iostream>

struct Vec2 {
    double x = 0.0;
    double y = 0.0;
};

bool operator==(Vec2 a, Vec2 b) {
    return a.x == b.x && a.y == b.y;
}

bool operator!=(Vec2 a, Vec2 b) {
    return !(a == b);
}

bool near(Vec2 a, Vec2 b, double tolerance) {
    return std::hypot(a.x - b.x, a.y - b.y) < tolerance;
}

int main() {
    Vec2 goal{0.3, 0.0};
    Vec2 reached{0.1 + 0.2, 0.0};
    std::cout << std::boolalpha;
    std::cout << "== says " << (reached == goal) << "\n";
    std::cout << "near says " << near(reached, goal, 0.001) << "\n";
}
```

```output
== says false
near says true
```

`==` should mean what it means for numbers: exactly equal. Then `0.1 + 0.2` is not `0.3`, as lesson 1.4 showed. For values that come from sensors or sums, ask the question you really mean with a function like `near`, with the tolerance written where everyone can see it. Do not hide a tolerance inside `==`: nobody reading `a == b` would guess it.

In C++17, `!=` must be written separately; it is nearly always "not `==`", as here. (C++20 writes it for you.)

## Printing an enum

Lesson 2.4 needed a `to_string` to print a `RobotState`. With `operator<<` it prints directly:

```cpp run
#include <iostream>

enum class RobotState { Idle, Driving, EStop };

std::ostream& operator<<(std::ostream& out, RobotState s) {
    switch (s) {
        case RobotState::Idle:    return out << "Idle";
        case RobotState::Driving: return out << "Driving";
        case RobotState::EStop:   return out << "EStop";
    }
    return out << "?";
}

int main() {
    RobotState s = RobotState::Driving;
    std::cout << "state: " << s << "\n";
}
```

```output
state: Driving
```

`return out << "Idle";` prints and returns the stream in one line, because `<<` itself gives back the stream.

## From the robot's view to the map's

Here is why vectors matter in robotics. The lidar reports an obstacle in the robot's own terms: 1.5 m ahead and 0.5 m to the left. That is a vector in the **robot frame**, where x points out of the robot's front. To mark the obstacle on the map, it must be turned into the **world frame**, the map's x and y. Two steps: rotate the vector by the robot's heading, then add the robot's position.

::: scene frames
heading: 90
ahead: 1.5
left: 0.5
:::

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

struct Vec2 {
    double x = 0.0;
    double y = 0.0;
};

Vec2 operator+(Vec2 a, Vec2 b) {
    return {a.x + b.x, a.y + b.y};
}

std::ostream& operator<<(std::ostream& out, Vec2 v) {
    return out << "(" << v.x << ", " << v.y << ")";
}

Vec2 rotate(Vec2 v, double angle_rad) {
    double c = std::cos(angle_rad), s = std::sin(angle_rad);
    return {c * v.x - s * v.y, s * v.x + c * v.y};
}

int main() {
    Vec2 robot{2.0, 1.0};
    double heading = 90.0 * pi / 180.0;          // facing along the map's y axis
    Vec2 seen{1.5, 0.5};                         // 1.5 m ahead, 0.5 m to the left
    Vec2 on_map = robot + rotate(seen, heading);
    std::cout << "obstacle on the map at " << on_map << "\n";
}
```

```output
obstacle on the map at (1.5, 2.5)
```

The robot faces up the map's y axis, so "ahead" is +y and "left" is -x: 1.5 m ahead and 0.5 m left is (-0.5, 1.5) from the robot, which is at (2, 1), so the obstacle is at (1.5, 2.5). `rotate` is the standard formula for turning a vector anticlockwise by an angle; you will use it in every robotics part of this course. The demo shows both frames: move the robot's heading and the point it sees, and watch the same point found on the map.

`rotate` is a function, not an operator. There is no symbol everyone agrees means "rotate", so a name is clearer.

## When not to use an operator

Give a type an operator only when the meaning is the one everybody expects. `+` on vectors adds them, as in any maths book. But should `*` between two vectors give the dot product, the cross product, or multiply x by x and y by y? Mathematicians use all three. Write `dot(a, b)` instead, and nobody has to guess.

The same goes for keeping the usual behaviour. `a + b` must not change `a` or `b`; `==` must be exact; `<<` must return the stream. Code that breaks these is harder to read than plain function calls.

::: warn Common mistakes at this stage
- **An `operator+` that changes its left side.** Take the parameters by value (or `const &`) and return a new value.
- **`operator<<` that does not return the stream.** `std::cout << a << b` then stops after `a`.
- **Only one order for `*`.** `2.0 * v` and `v * 2.0` are different functions.
- **A tolerance hidden inside `==`.** Keep `==` exact, and write `near` for measured values.
- **Mixing frames.** A point in the robot frame added to a position in the world frame without rotating first gives an answer in no frame at all. Name variables by frame: `seen_robot`, `obstacle_world`.
:::

## Tasks

::: task 5 Both orders, and minus
Add `Vec2 operator*(Vec2 v, double k)` so `velocity * dt` works, and the unary minus `Vec2 operator-(Vec2 v)` so `-velocity` points the other way. Test both.

::: solution
```cpp
Vec2 operator*(Vec2 v, double k) {
    return k * v;                 // reuse the other order
}

Vec2 operator-(Vec2 v) {
    return {-v.x, -v.y};
}
```

The unary minus takes one parameter, which is how C++ tells it apart from the subtraction `operator-(Vec2, Vec2)`.
:::
:::

::: task 5 Length and distance
Write `double length(Vec2 v)`, and use it with `operator-` to give the distance between two points: `length(dock - robot)`. For the robot at (1, 0.5) and the dock at (4, 4.5) it should be 5.

::: solution
```cpp
double length(Vec2 v) {
    return std::hypot(v.x, v.y);
}
```

`dock - robot` is the vector from the robot to the dock, and its length is the distance. Lesson 1.5's Pythagoras is now one readable line.
:::
:::

::: task 4 Print a pose
Write `operator<<` for lesson 2.3's `Pose` so that `std::cout << p` prints `(2, 1) facing 90 degrees`.

::: solution
```cpp
std::ostream& operator<<(std::ostream& out, Pose p) {
    return out << "(" << p.x << ", " << p.y << ") facing "
               << p.heading_rad * 180.0 / pi << " degrees";
}
```

It replaces lesson 2.3's `print_pose`, and works with any stream, so it can write a pose into a log file (lesson 5.6) as easily as to the screen.
:::
:::

::: task 4 The other way round
Write `Vec2 to_robot_frame(Vec2 world_point, Vec2 robot, double heading_rad)`, the reverse of the lesson: take away the robot's position, then rotate by minus the heading. Check that it turns (1.5, 2.5) back into (1.5, 0.5).

::: solution
```cpp
Vec2 to_robot_frame(Vec2 world_point, Vec2 robot, double heading_rad) {
    return rotate(world_point - robot, -heading_rad);
}
```

The steps are undone in the opposite order: the last step forward, adding the position, is undone first. The robot needs this direction too, to ask "where is the dock, from where I stand?".
:::
:::

::: task 3 Find the bug
After `Vec2 c = a + b;`, the value of `a` has changed. Why?

```cpp
Vec2 operator+(Vec2& a, Vec2 b) {
    a.x += b.x;
    a.y += b.y;
    return a;
}
```

::: solution
`a` is taken by reference, and the function adds into it. `+` must not change its operands. Take `a` by value (or `const Vec2&`) and return a new `Vec2`, as in the lesson. Changing the left side is the job of `+=`.
:::
:::

## Check yourself

::: check
Q: What does C++ do with `a + b` when `a` and `b` are `Vec2`s?
* Calls a function named `operator+` that takes two `Vec2`s
- Adds them member by member by itself
- Refuses to compile, always
Why: An operator for your own type is a function with a special name.

Q: Why does `operator<<` return the stream?
- It has to return something
* So that several `<<` can be chained in one statement
- So the stream is copied
Why: Each `<<` hands the stream on to the next.

Q: Two measured positions differ by a millionth of a millimetre. What should `a == b` give?
* `false`; use a separate `near` with a tolerance for "close enough"
- `true`, because they are close
- It depends on the compiler
Why: `==` means exactly equal. Hidden tolerances surprise people.

Q: The lidar sees a point 1 m ahead of a robot at (0, 0) facing 180 degrees. Where is it on the map?
- (1, 0)
* (-1, 0)
- (0, 1)
Why: Rotating (1, 0) by 180 degrees gives (-1, 0); adding the robot's position, (0, 0), changes nothing.
:::

## Key terms

| Term | Meaning |
|---|---|
| Operator overloading | Giving an operator such as `+` a meaning for your own type. |
| `operator+` | The function C++ calls for `+`. |
| `std::ostream` | The type of output streams such as `std::cout`. |
| `*this` | The object a member function was called on. |
| Unary operator | An operator with one operand, such as `-v`. |
| Robot frame | Directions as the robot sees them: x out of its front, y to its left. |
| World frame | Directions on the map. |
| Rotation | Turning a vector by an angle: `(c x - s y, s x + c y)`. |
