title: Rotations in 3D
minutes: 70
robot: The robot has a camera on a mast 0.4 m up, tilted down 30 degrees to watch the floor ahead. The robot has turned 90 degrees left. Where on the floor is the camera looking? On a flat floor, one angle was enough to say which way something faced. In 3D it takes three, and the order you apply them in changes the answer. This lesson builds 3D rotations from three simple ones, finds where the camera looks, and meets the full cross product.
can:
  - use the robot convention for 3D axes: x forward, y left, z up
  - write rotations about x, y and z as 3 by 3 matrices
  - combine them, and show that the order matters in 3D
  - describe an orientation by roll, pitch and yaw
  - find where a tilted camera's view meets the floor
  - use the 3D cross product, and check a rotation matrix with it
---

## Before you start

::: check
Q: In lesson 7.2, why did the order of two rotations not matter?
* In 2D, every rotation is about the same axis, so they simply add
- Matrices never depend on order
- Because the angles were small
Why: In 3D, rotations can be about different axes, and then order matters. This lesson shows it.
:::

## Three axes

Robots use one convention almost everywhere (ROS calls it REP 103): **x forward, y left, z up**. It extends the floor convention of Part 7 so far, with z pointing at the ceiling. It is **right-handed**: point your right hand's fingers along x, curl them towards y, and your thumb points along z.

Turning about each axis has a name, borrowed from boats and aircraft:

| Turn about | Name | On the robot |
|---|---|---|
| z (up) | **yaw** | turning left or right on the floor: lesson 7.2's heading |
| y (left) | **pitch** | nose down or up: a camera tilting |
| x (forward) | **roll** | leaning to one side: driving across a slope |

A positive turn is anticlockwise when you look along the axis towards its origin, from its positive end. So positive yaw turns left, and, because y points left, positive pitch tips the nose *down*.

## A matrix for each axis

Each basic rotation is lesson 7.2's 2D matrix, placed in the two axes being turned, with a 1 for the axis that stays put:

```text
Rz(a) = | c -s  0 |     Ry(a) = |  c  0  s |     Rx(a) = | 1  0  0 |
        | s  c  0 |             |  0  1  0 |             | 0  c -s |
        | 0  0  1 |             | -s  0  c |             | 0  s  c |
```

`Rz` turns x towards y and leaves z alone: it is the floor rotation. `Ry` turns z towards x, which, with a positive angle, tips x downwards, towards -z. Its signs look swapped compared with the other two because of the order the axes come round in: z, then x.

## Where is the camera looking?

The camera looks along its own x axis. Tilted down by a pitch and turned by the robot's yaw, its axis in the world is `R * (1, 0, 0)`, where `R` combines the two. Which order? Think of building the robot: first tilt the camera on its mast (pitch, in the robot's frame), then the whole robot turns (yaw, about the world's up). Applying the tilt first and the turn second means the tilt's matrix is nearest the vector:

```text
R = Rz(yaw) * Ry(pitch)
```

::: scene camera
yaw: 90
pitch: 30
order: 0
:::

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

struct Vec3 {
    double x = 0.0, y = 0.0, z = 0.0;
};

struct Mat3 {
    double m[3][3] = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}};
};

Vec3 operator*(const Mat3& a, Vec3 v) {
    return {a.m[0][0] * v.x + a.m[0][1] * v.y + a.m[0][2] * v.z,
            a.m[1][0] * v.x + a.m[1][1] * v.y + a.m[1][2] * v.z,
            a.m[2][0] * v.x + a.m[2][1] * v.y + a.m[2][2] * v.z};
}

Mat3 operator*(const Mat3& a, const Mat3& b) {
    Mat3 r;
    for (int i = 0; i < 3; ++i) {
        for (int j = 0; j < 3; ++j) {
            r.m[i][j] = 0.0;
            for (int k = 0; k < 3; ++k) {
                r.m[i][j] += a.m[i][k] * b.m[k][j];
            }
        }
    }
    return r;
}

Mat3 rot_z(double a) { double c = std::cos(a), s = std::sin(a); return {{{c, -s, 0}, {s, c, 0}, {0, 0, 1}}}; }
Mat3 rot_y(double a) { double c = std::cos(a), s = std::sin(a); return {{{c, 0, s}, {0, 1, 0}, {-s, 0, c}}}; }

void show(const char* name, Vec3 v) {
    auto r = [](double x) { return std::round(x * 1000) / 1000 + 0.0; };
    std::cout << name << " (" << r(v.x) << ", " << r(v.y) << ", " << r(v.z) << ")\n";
}

int main() {
    double yaw = 90.0 * pi / 180.0, pitch = 30.0 * pi / 180.0;
    Vec3 forward{1.0, 0.0, 0.0};

    Vec3 right_way = rot_z(yaw) * rot_y(pitch) * forward;      // tilt on the mast, then the robot turns
    Vec3 wrong_way = rot_y(pitch) * rot_z(yaw) * forward;      // the same two turns, the other order
    show("tilt, then turn:", right_way);
    show("turn, then tilt:", wrong_way);

    double height = 0.4;                                        // the camera is 0.4 m above the floor
    double t = height / -right_way.z;                           // how far along the axis to reach the floor
    show("it looks at the floor at", Vec3{t * right_way.x, t * right_way.y, height + t * right_way.z});
}
```

```output
tilt, then turn: (0, 0.866, -0.5)
turn, then tilt: (0, 1, 0)
it looks at the floor at (0, 0.693, 0)
```

The right order gives (0, 0.866, -0.5): pointing along the world's y (the robot turned left, to face +y), and tipped down by 30 degrees (`sin 30° = 0.5` down, `cos 30° = 0.866` along). The camera, 0.4 m up, looks at the floor 0.693 m ahead of the robot, which is 0.4 / tan(30°).

The wrong order gives (0, 1, 0): no tilt at all. Turning first pointed the camera along y, and then "pitch" turned it about the *world's* y axis, which the camera is now pointing along, so it did nothing. Same two rotations, different order, different answer. In 3D, always ask: about which frame's axis is each turn made?

The rule that follows from the example: when a turn is made about the moving object's own axis (the camera tilts on the robot), its matrix goes on the right, nearer the vector; a turn about the fixed world's axis goes on the left. The demo shows both orders: tilt the camera, turn the robot, and switch the order to see the wrong one look somewhere else entirely.

`std::round(x * 1000) / 1000 + 0.0` rounds for printing; the `+ 0.0` turns a `-0` into `0` (lesson 7.2 met the `-0`).

## Roll, pitch and yaw

Any orientation can be described by three angles: roll, pitch and yaw. The usual convention, and the one ROS uses, applies them roll first, then pitch, then yaw, each about the axes of the frame as it is after the previous turn, which as a product is:

```text
R = Rz(yaw) * Ry(pitch) * Rx(roll)
```

A robot crossing a slope, nose up and leaning, is described by its roll and pitch; its heading on the map is its yaw. These three numbers are easy for people to read, which is why tools show them. But they have a flaw: when pitch is exactly 90 degrees (pointing straight up), roll and yaw turn the same way, and one angle's worth of information is lost. This is called **gimbal lock**, and it is why robot software stores orientations as rotation matrices or as quaternions (lesson 7.5) and only turns them into roll, pitch and yaw for showing to people.

## The cross product in 3D

Lesson 7.1's cross product was one number, the z part of something bigger. In 3D, the cross product of two vectors is a vector:

```text
a × b = (a.y b.z - a.z b.y,  a.z b.x - a.x b.z,  a.x b.y - a.y b.x)
```

It is at right angles to both `a` and `b`, and its length is the area of the parallelogram they span (zero if they point the same way). Its direction follows the right-hand rule: fingers along `a`, curl towards `b`, thumb along `a × b`. The third part, `a.x b.y - a.y b.x`, is exactly lesson 7.1's 2D cross product.

```cpp
Vec3 cross(Vec3 a, Vec3 b) {
    return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
```

Three robot uses:

- **x × y = z.** In a right-handed frame, the first axis crossed with the second gives the third. A rotation matrix's columns are its frame's axes, so `cross(column 0, column 1)` must equal column 2; if it equals minus column 2, the "rotation" is a mirror (the determinant check of lesson 7.2's task, in 3D).
- **The normal to a surface.** Two edges of a patch of floor, crossed, give the direction straight out of it. A robot on a slope works out which way is "up" for its body this way.
- **Torque.** Force applied at a distance from a joint turns it with a torque of `r × F`. Lesson 14.4 uses it to hold an arm still against gravity.

## 4 by 4 transforms

Lesson 7.3's 3 by 3 homogeneous matrix becomes 4 by 4 in 3D: the 3 by 3 rotation in the top left, the translation (x, y, z) in the right-hand column, and `0 0 0 1` along the bottom. Points get a fourth coordinate of 1, directions a 0. Everything else, `a_from_b` naming, composing by multiplying, inverting as `R^T` with `-(R^T t)`, works exactly as in 2D. The camera's full transform, `world_from_camera`, is `world_from_robot * robot_from_mast * mast_from_camera`, each a 4 by 4.

::: warn Common mistakes at this stage
- **Rotations in the wrong order.** Turns about the object's own axes go nearer the vector; turns about the world's axes go further away. Check with a case you can picture, as above.
- **The sign of the sine in `Ry`.** It is the odd one out: `+s` in the top right, `-s` in the bottom left.
- **Mixing conventions.** Some fields use y up, or z forward (cameras often do: z out of the lens, x right, y down). Know which convention each library uses, and convert at the boundary.
- **Storing orientation as roll, pitch, yaw.** Gimbal lock and awkward combining. Store matrices or quaternions; show angles.
- **Forgetting that a 3D cross product is a vector.** Only on a flat floor does its z part alone suffice.
:::

## Tasks

::: task 5 A lower camera
The camera is moved down to 0.25 m and tilted down 20 degrees, on a robot facing along x (yaw 0). Where does it look at the floor?

::: solution
The axis is `rot_z(0) * rot_y(20°) * (1, 0, 0)` = (cos 20°, 0, -sin 20°) = (0.940, 0, -0.342). It reaches the floor after 0.25 / 0.342 = 0.731 along the axis, at (0.687, 0, 0): 0.687 m ahead, which is 0.25 / tan(20°). A lower, flatter camera sees further ahead along the floor, but with less of the floor close by.
:::
:::

::: task 5 Check x × y = z
Write `cross` and use it on the columns of `rot_z(0.7) * rot_y(0.3)`: is column 0 crossed with column 1 equal to column 2? Then try a matrix with column 2 negated.

::: solution
Take the columns as `Vec3`s, `{m[0][0], m[1][0], m[2][0]}` and so on. For the rotation, `cross(c0, c1)` matches `c2` to about 1e-16. With column 2 negated it is the opposite, `-c2`: a mirror, not a rotation. This one-line check, run on every orientation a robot's code builds, catches sign mistakes in rotation code immediately.
:::
:::

::: task 4 Roll on a slope
A robot drives across a slope facing along x, leaning 10 degrees so that its top tips to its right. Is that a positive or a negative roll, and where does the body's "up", its z axis, point in the world? Use `R = Rx(roll)` and `R * (0, 0, 1)`.

::: solution
`Rx(a) * (0, 0, 1)` is `(0, -sin a, cos a)`. The robot's right is -y, so for its top to tip right, the y part must be negative, which needs `sin a > 0`: a positive roll of 10 degrees. Up then points along (0, -0.174, 0.985). Check it with your right hand: thumb forward along x, fingers curl from up towards your right as the angle grows. Signs in 3D are easy to get backwards; check every one with a picture or your hand before trusting it.
:::
:::

::: task 3 Which order?
A drone first yaws to face north-east, then pitches its nose down 15 degrees to fly forward. Write the product, and say which matrix is nearest the vector.

::: solution
`R = Rz(45°) * Ry(15°)`. The pitch is about the drone's own y axis after it has yawed, so its matrix goes on the right, nearest the vector, as with the camera. (Equivalently: apply the pitch to the vector first, then the yaw.)
:::
:::

## Check yourself

::: check
Q: In the robot convention, which way does z point?
- Forward
- Left
* Up
Why: x forward, y left, z up: right-handed.

Q: The robot turns left by 90 degrees and its camera is tilted down 30 degrees on its mast. Which product gives the camera's orientation?
* `Rz(90°) * Ry(30°)`
- `Ry(30°) * Rz(90°)`
- Either; they are the same
Why: The tilt is about the camera's own axis, so it goes nearest the vector. The other order gives a different direction.

Q: What is `a × b` in 3D?
- A number
* A vector at right angles to both
- The angle between them
Why: Its length is the area they span; its direction follows the right-hand rule.

Q: Why do robots store orientations as matrices or quaternions rather than roll, pitch and yaw?
- Angles take more memory
* Roll, pitch and yaw suffer gimbal lock and are awkward to combine
- Angles cannot describe 3D orientations
Why: At 90 degrees of pitch, roll and yaw become the same turn.
:::

## Key terms

| Term | Meaning |
|---|---|
| REP 103 | The robot convention: x forward, y left, z up. |
| Right-handed | x, y, z arranged so that x crossed with y gives z. |
| Yaw, pitch, roll | Turns about z, y and x. |
| `Rx`, `Ry`, `Rz` | The rotation matrices about each axis. |
| Gimbal lock | When two of the three angles turn the same way, losing one. |
| Cross product (3D) | A vector at right angles to two others. |
| Normal | The direction straight out of a surface. |
| 4 by 4 transform | A 3D rotation and translation in one homogeneous matrix. |
