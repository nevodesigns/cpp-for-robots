title: Rotation in 2D as a matrix
minutes: 60
robot: Ten times a second the lidar delivers 360 points, measured from the robot, in the robot's own frame. To put them on the map, every one must be turned by the robot's heading. Lesson 3.3's `rotate` did that for one point, working out a sine and a cosine each time. A rotation matrix holds the turn itself as four numbers, worked out once and applied to all 360 points, and two turns combine into one matrix. It is the first step to the transforms every robot program is full of.
can:
  - turn a lidar reading, a distance and an angle, into a point
  - write a 2D rotation as a matrix, and multiply it by a vector
  - rotate a whole scan with one matrix
  - combine two rotations by multiplying their matrices
  - undo a rotation with the transpose
  - say why a rotation never changes a length
---

## Before you start

::: check
Q: In lesson 3.3, what did `rotate(v, angle)` return?
* `(c x - s y, s x + c y)`, with `c` and `s` the cosine and sine of the angle
- `(x + angle, y + angle)`
- `(c x, s y)`
Why: That formula is a matrix in disguise. This lesson takes the disguise off.
:::

## From a reading to a point

A lidar reports each reading as a distance and an angle, called **polar** form. To do arithmetic with it, turn it into x and y, **Cartesian** form, in the robot's frame:

```cpp
Vec2 from_polar(double range_m, double angle_rad) {
    return {range_m * std::cos(angle_rad), range_m * std::sin(angle_rad)};
}
```

A reading of 2 m at 90 degrees is (0, 2): 2 m to the robot's left. Every reading becomes a point this way; the whole scan becomes a `std::vector<Vec2>`.

## The rotation matrix

Look again at `rotate`:

```text
x' = c * x - s * y
y' = s * x + c * y
```

Write the four numbers that multiply x and y in a grid, and that grid is the **rotation matrix** for the angle:

```text
R = | c  -s |
    | s   c |
```

Multiplying a matrix by a vector means: each row of the matrix, dotted with the vector (lesson 7.1's dot product), gives one part of the answer. Row one, `(c, -s)`, dotted with `(x, y)`, gives `c x - s y`: x'. Row two gives y'. So `R * v` is exactly `rotate(v, angle)`.

::: scene rotate
heading: 40
apply: 1
:::

```cpp run
#include <cmath>
#include <iostream>
#include <vector>

const double pi = 3.14159265358979;

struct Vec2 {
    double x = 0.0;
    double y = 0.0;
};

struct Mat2 {
    double a = 1.0, b = 0.0;      // first row
    double c = 0.0, d = 1.0;      // second row
};

Mat2 rotation(double angle_rad) {
    double co = std::cos(angle_rad), si = std::sin(angle_rad);
    return {co, -si, si, co};
}

Vec2 operator*(const Mat2& m, Vec2 v) {
    return {m.a * v.x + m.b * v.y, m.c * v.x + m.d * v.y};
}

Vec2 from_polar(double range_m, double angle_rad) {
    return {range_m * std::cos(angle_rad), range_m * std::sin(angle_rad)};
}

int main() {
    // four readings in the robot's frame: ahead, left, behind, right
    std::vector<Vec2> scan = {from_polar(2.0, 0.0), from_polar(1.0, pi / 2), from_polar(3.0, pi), from_polar(1.5, -pi / 2)};

    Mat2 r = rotation(90.0 * pi / 180.0);          // the robot faces along the map's y axis
    for (Vec2 p : scan) {
        Vec2 q = r * p;
        std::cout << "(" << std::round(p.x * 1000) / 1000 << ", " << std::round(p.y * 1000) / 1000 << ") -> ("
                  << std::round(q.x * 1000) / 1000 << ", " << std::round(q.y * 1000) / 1000 << ")\n";
    }
}
```

```output
(2, 0) -> (0, 2)
(0, 1) -> (-1, 0)
(-3, 0) -> (-0, -3)
(0, -1.5) -> (1.5, 0)
```

The robot faces along the map's y axis, so its "ahead" is the map's +y and its "left" is the map's -x, and the four readings land accordingly. The cosine and sine were worked out once, in `rotation`; each point then costs four multiplications and two additions. (`std::round(v * 1000) / 1000` rounds to three places for printing, hiding the tiny leftovers of `cos(90°)`; the `-0` on the third line is one of them, a negative number too small to show.)

The demo turns the robot in the room. Its scan, in its own frame, is always the same shape relative to the robot; multiplied by the rotation matrix, it lines up with the room's walls. Switch the rotation off, and the points land where the robot *would* see them if it faced along x: wrong, and turning wronger as the heading grows.

## Two rotations make one

Rotating by one angle and then another is a rotation by their sum. With matrices, "one, then the other" is **matrix multiplication**: each entry of the product is a row of the left matrix dotted with a column of the right one.

```cpp
Mat2 operator*(const Mat2& m, const Mat2& n) {
    return {m.a * n.a + m.b * n.c, m.a * n.b + m.b * n.d,
            m.c * n.a + m.d * n.c, m.c * n.b + m.d * n.d};
}
```

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

struct Mat2 {
    double a = 1.0, b = 0.0;
    double c = 0.0, d = 1.0;
};

Mat2 rotation(double angle_rad) {
    double co = std::cos(angle_rad), si = std::sin(angle_rad);
    return {co, -si, si, co};
}

Mat2 operator*(const Mat2& m, const Mat2& n) {
    return {m.a * n.a + m.b * n.c, m.a * n.b + m.b * n.d,
            m.c * n.a + m.d * n.c, m.c * n.b + m.d * n.d};
}

Mat2 transpose(const Mat2& m) { return {m.a, m.c, m.b, m.d}; }

double angle_of(const Mat2& m) { return std::atan2(m.c, m.a) * 180.0 / pi; }

int main() {
    Mat2 thirty = rotation(30.0 * pi / 180.0), fifty = rotation(50.0 * pi / 180.0);
    std::cout << "30 then 50: " << angle_of(fifty * thirty) << " degrees\n";
    std::cout << "the transpose of 30: " << angle_of(transpose(thirty)) << " degrees\n";
    Mat2 back = transpose(thirty) * thirty;
    std::cout << "30, then its transpose: " << angle_of(back) << " degrees, diagonal " << back.a << " and " << back.d << "\n";
}
```

```output
30 then 50: 80 degrees
the transpose of 30: -30 degrees
30, then its transpose: 0 degrees, diagonal 1 and 1
```

- `fifty * thirty` is "rotate by 30, then by 50": the matrix nearest the vector acts first, because `fifty * (thirty * v)` is `(fifty * thirty) * v`. In 2D the order of rotations does not matter, but in 3D it will (lesson 7.4), so read products right to left from now on.
- `angle_of` reads the angle back out of a rotation matrix: its first column is `(cos, sin)`, so `atan2(c, a)` gives the angle.
- The **transpose** swaps rows and columns, which for a rotation flips the sign of the sine: it is the rotation by minus the angle. So the transpose *undoes* a rotation, and multiplying the two gives the **identity matrix**, `1 0 / 0 1`, which changes nothing. For rotation matrices the transpose is the **inverse**, which is cheap: no division, just a swap.

## A rotation keeps lengths

A rotation turns things without stretching or shrinking them: the 2 m reading is still 2 m from the robot after turning. You can see it in the matrix: each column has length 1 (`cos² + sin² = 1`) and the two columns are at right angles (their dot product is 0). A matrix with those two properties is called **orthonormal**, and every rotation matrix is one.

This gives a free check. If a matrix that is supposed to be a rotation has columns whose lengths drift away from 1, after thousands of multiplications have added up rounding errors, it is starting to stretch the world, and should be rebuilt from its angle. Robot code that keeps multiplying rotations together, tick after tick, does exactly this check.

::: warn Common mistakes at this stage
- **The sign of the sine in the wrong place.** `| c -s ; s c |` turns anticlockwise. With the minus sign in the bottom row, it turns the other way.
- **Reading a matrix product left to right.** `A * B * v` applies `B` first.
- **Inverting a rotation by dividing.** Use the transpose.
- **Degrees into `rotation`.** It wants radians, like every function in `<cmath>` (lesson 1.5).
- **Comparing points with `==` after rotating.** Rounding leaves tiny differences, like the `-0` above. Compare with a tolerance (lesson 1.7).
:::

## Tasks

::: task 5 Rotate a scan
Make a scan of 8 readings, all 2 m, at 0, 45, 90, ..., 315 degrees, and rotate it by 22.5 degrees. Print the angle of each rotated point with `std::atan2`. What do you expect?

::: solution
```cpp
std::vector<Vec2> scan;
for (int i = 0; i < 8; ++i) {
    scan.push_back(from_polar(2.0, i * 45.0 * pi / 180.0));
}
Mat2 r = rotation(22.5 * pi / 180.0);
for (Vec2 p : scan) {
    Vec2 q = r * p;
    std::cout << std::atan2(q.y, q.x) * 180.0 / pi << " ";
}
```

Each angle goes up by 22.5: 22.5, 67.5, 112.5, 157.5, -157.5, -112.5, -67.5, -22.5 (atan2 reports between -180 and 180). And every point is still 2 m from the robot.
:::
:::

::: task 5 Check it is a rotation
Write `bool is_rotation(const Mat2& m)` that checks, with a tolerance of 1e-9, that both columns have length 1, that they are at right angles, and that `m.a * m.d - m.b * m.c` (the determinant) is 1. Test it on `rotation(1.0)` and on `{2, 0, 0, 1}`.

::: solution
```cpp
bool is_rotation(const Mat2& m) {
    auto near = [](double v, double want) { return std::abs(v - want) < 1e-9; };
    return near(m.a * m.a + m.c * m.c, 1.0) && near(m.b * m.b + m.d * m.d, 1.0)
        && near(m.a * m.b + m.c * m.d, 0.0) && near(m.a * m.d - m.b * m.c, 1.0);
}
```

`rotation(1.0)` passes; `{2, 0, 0, 1}` stretches x and fails. The determinant check catches a mirror: `{1, 0, 0, -1}` has unit columns at right angles, but flips the world, and its determinant is -1. Lengths are squared here to avoid a square root; comparing a squared length with 1 is the same test.
:::
:::

::: task 4 Back to the robot frame
A point on the map is (3, 4); the robot is at the origin facing 60 degrees. Use the transpose to find the point in the robot's frame, and check by rotating it forward again.

::: solution
```cpp
Mat2 r = rotation(60.0 * pi / 180.0);
Vec2 seen = transpose(r) * Vec2{3.0, 4.0};
Vec2 again = r * seen;
```

`seen` is about (4.964, -0.598): nearly 5 m ahead and a little to the right, as the robot sees it, and `again` is (3, 4) once more, to rounding. Lesson 7.3 adds the robot's position, which the transpose alone cannot handle.
:::
:::

::: task 3 Order
In 2D, `rotation(a) * rotation(b)` equals `rotation(b) * rotation(a)`. Why? Will that stay true in 3D?

::: solution
In 2D every rotation is about the same point and the same axis (out of the floor), so turning by `a` then `b` and by `b` then `a` both turn by `a + b`. In 3D, rotations can be about different axes, and order matters: tilt a camera down and then turn it left, and it points somewhere different from turning it left and then tilting it. Lesson 7.4 shows it.
:::
:::

## Check yourself

::: check
Q: What does a reading of 2 m at 90 degrees become, in the robot's frame?
* (0, 2): 2 m to the left
- (2, 0): 2 m ahead
- (2, 90)
Why: `(r cos a, r sin a)` with a = 90 degrees.

Q: In `A * B * v`, which matrix acts on `v` first?
- `A`
* `B`
- Both at once
Why: It is `A * (B * v)`: the one nearest the vector acts first.

Q: How do you undo a rotation matrix?
- Divide by it
* Take its transpose
- Negate every entry
Why: For a rotation, the transpose is the inverse.

Q: A rotation matrix's columns both have length 1 and are at right angles. What does that mean?
- It is the identity
* It turns things without stretching them
- It is in degrees
Why: An orthonormal matrix keeps lengths and angles.
:::

## Key terms

| Term | Meaning |
|---|---|
| Polar form | A point as a distance and an angle. |
| Cartesian form | A point as x and y. |
| Matrix | A grid of numbers that transforms vectors. |
| Rotation matrix | `c -s ; s c`: turns a vector by an angle. |
| Matrix multiplication | Combining two transforms into one; rows dotted with columns. |
| Identity matrix | The matrix that changes nothing: `1 0 ; 0 1`. |
| Transpose | A matrix with rows and columns swapped. |
| Inverse | The matrix that undoes another; for a rotation, its transpose. |
| Orthonormal | Columns of length 1 at right angles: keeps lengths and angles. |
| Determinant | `a d - b c`: 1 for a rotation, -1 for a mirror. |
