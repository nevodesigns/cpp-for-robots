title: Quaternions
minutes: 70
robot: The robot's IMU, its inertial measurement unit, has a gyroscope that reports how fast the robot is turning about each axis, a thousand times a second. Adding those turns up gives the robot's orientation. Kept as roll, pitch and yaw, it breaks at gimbal lock. Kept as a rotation matrix, it works, but it is nine numbers for three degrees of freedom, and rounding slowly bends it out of being a rotation. A quaternion is four numbers, easy to keep correct, and combines like a matrix. It is what IMUs, ROS 2, game engines and spacecraft all use.
can:
  - describe any 3D rotation as an angle about an axis
  - build a quaternion from an axis and an angle, and rotate a vector with it
  - combine quaternions, and undo one with its conjugate
  - keep track of an orientation by adding up a gyroscope's turns
  - turn a quaternion back into a yaw for people to read
  - blend smoothly between two orientations
---

## Before you start

::: check
Q: What goes wrong with roll, pitch and yaw at a pitch of 90 degrees (lesson 7.4)?
* Roll and yaw become the same turn, and one angle's worth of information is lost: gimbal lock
- The angles become too large to store
- The matrix becomes the identity
Why: Quaternions have no such point. This lesson shows how they work.
:::

## Every rotation is one turn about one axis

However an object has been turned, by any number of rotations in any order, there is a single axis and a single angle that take it from where it started to where it is. (This is Euler's rotation theorem.) Lesson 7.4's camera, turned 90 degrees left and tilted 30 degrees down, could have got there by one turn of some angle about some slanted axis.

That is the **axis-angle** description: a unit vector for the axis and an angle about it, turning anticlockwise as seen from the arrow's tip. It is four numbers, and it is how people often think of rotations. But it is awkward to combine. A quaternion stores the same information in a form that combines easily.

## A quaternion

A **quaternion** for a turn of angle `θ` about a unit axis `(ax, ay, az)` is four numbers:

```text
w = cos(θ/2)
x = ax * sin(θ/2),  y = ay * sin(θ/2),  z = az * sin(θ/2)
```

It always has length 1, `w² + x² + y² + z² = 1`, so it is called a **unit quaternion**. The half angle looks strange, and it does mean that `q` and `-q` describe the same rotation (a turn of `θ` about an axis, or of `360° - θ` the other way round). The half angle is what makes the arithmetic below come out right.

The identity, no turn at all, is `(1, 0, 0, 0)`: `cos 0 = 1`, and no axis part.

::: scene quat
azimuth: 0
elevation: 90
angle: 90
:::

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

struct Vec3 {
    double x = 0.0, y = 0.0, z = 0.0;
};

struct Quat {
    double w = 1.0, x = 0.0, y = 0.0, z = 0.0;     // starts as the identity
};

Vec3 cross(Vec3 a, Vec3 b) {
    return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}

Quat from_axis_angle(Vec3 axis, double angle_rad) {     // axis must have length 1
    double s = std::sin(angle_rad / 2);
    return {std::cos(angle_rad / 2), axis.x * s, axis.y * s, axis.z * s};
}

// rotate a vector: v + 2w (u x v) + 2 u x (u x v), with u the quaternion's x, y, z
Vec3 rotate(const Quat& q, Vec3 v) {
    Vec3 u{q.x, q.y, q.z};
    Vec3 t = cross(u, v);
    t = {2 * t.x, 2 * t.y, 2 * t.z};
    Vec3 c = cross(u, t);
    return {v.x + q.w * t.x + c.x, v.y + q.w * t.y + c.y, v.z + q.w * t.z + c.z};
}

// a * b: first b, then a, as with matrices
Quat operator*(const Quat& a, const Quat& b) {
    return {a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
            a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
            a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
            a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w};
}

void show(const char* name, Vec3 v) {
    auto r = [](double x) { return std::round(x * 1000) / 1000 + 0.0; };
    std::cout << name << " (" << r(v.x) << ", " << r(v.y) << ", " << r(v.z) << ")\n";
}

int main() {
    Quat yaw = from_axis_angle({0, 0, 1}, 90.0 * pi / 180.0);
    Quat tilt = from_axis_angle({0, 1, 0}, 30.0 * pi / 180.0);
    std::cout << "yaw 90: w " << yaw.w << ", z " << yaw.z << "\n";
    show("forward, after the yaw:", rotate(yaw, {1, 0, 0}));
    show("the camera of lesson 7.4:", rotate(yaw * tilt, {1, 0, 0}));
}
```

```output
yaw 90: w 0.707107, z 0.707107
forward, after the yaw: (0, 1, 0)
the camera of lesson 7.4: (0, 0.866, -0.5)
```

- A turn of 90 degrees about z is `w = cos 45° = 0.707` and `z = sin 45° = 0.707`.
- `rotate` uses a short formula built from two cross products (lesson 7.4). It is equivalent to the textbook form `q v q⁻¹`, and is the fastest way to turn a vector with a quaternion.
- `yaw * tilt` is the **quaternion product**, and it composes rotations exactly as matrix multiplication did: `yaw * tilt` means "tilt, then yaw", the one nearest the vector first. It gives the camera direction lesson 7.4 found with matrices, (0, 0.866, -0.5).

The product formula looks arbitrary. It comes from treating a quaternion as `w + x i + y j + z k` with `i² = j² = k² = ijk = -1`, the rules William Rowan Hamilton carved into a Dublin bridge in 1843, and multiplying out. You do not need to remember it; you need to know that it composes, and that order matters.

The demo turns the robot by one quaternion. Choose an axis, by its direction, and an angle: the robot turns about that axis, which is drawn through it, from any starting pose to any orientation in one turn.

## Undoing: the conjugate

The **conjugate** of a quaternion flips the sign of its axis part: `(w, -x, -y, -z)`. For a unit quaternion that is the turn about the same axis the other way: its inverse. `q * conjugate(q)` is the identity, as `R^T R` was for matrices (lesson 7.2), and just as cheap.

## Following a gyroscope

A gyroscope reports the robot's **angular velocity**: how fast it turns about each of its own axes, in radians a second, as a vector `ω`. Over a short time `dt`, the robot turns by angle `|ω| dt` about the axis `ω / |ω|`. Turn that into a small quaternion and multiply it onto the orientation, on the right, because the gyro measures turns about the robot's own axes:

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

struct Vec3 { double x = 0.0, y = 0.0, z = 0.0; };
struct Quat { double w = 1.0, x = 0.0, y = 0.0, z = 0.0; };

Quat operator*(const Quat& a, const Quat& b) {
    return {a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
            a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
            a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
            a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w};
}

Quat from_rotation_vector(Vec3 r) {                  // turn by |r| about r / |r|
    double angle = std::sqrt(r.x * r.x + r.y * r.y + r.z * r.z);
    if (angle < 1e-12) {
        return {};
    }
    double s = std::sin(angle / 2) / angle;
    return {std::cos(angle / 2), r.x * s, r.y * s, r.z * s};
}

void normalise(Quat& q) {
    double n = std::sqrt(q.w * q.w + q.x * q.x + q.y * q.y + q.z * q.z);
    q = {q.w / n, q.x / n, q.y / n, q.z / n};
}

double yaw_of(const Quat& q) {
    return std::atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z));
}

int main() {
    Quat orientation;                                 // starts facing along x
    Vec3 gyro{0.0, 0.0, 90.0 * pi / 180.0};           // turning left at 90 degrees a second
    const double dt = 0.001;                          // 1000 readings a second
    for (int i = 0; i < 1500; ++i) {                  // for 1.5 seconds
        orientation = orientation * from_rotation_vector({gyro.x * dt, gyro.y * dt, gyro.z * dt});
        normalise(orientation);
    }
    std::cout << "yaw after 1.5 s: " << yaw_of(orientation) * 180.0 / pi << " degrees\n";
}
```

```output
yaw after 1.5 s: 135 degrees
```

1500 small turns of 0.09 degrees add up to 135 degrees. Two details make this robust:

- **Normalising after each step.** Rounding makes the quaternion's length drift from 1 over thousands of multiplications. Dividing by its length puts it back. That is one square root and four divisions, far simpler than repairing a drifted rotation matrix (lesson 7.2's last section).
- **`yaw_of` only for people.** The orientation stays a quaternion; `yaw_of` turns it into a heading for a screen or a log. Doing the arithmetic in yaw, pitch and roll is what goes wrong at gimbal lock.

A real gyro is not perfect: it has a small constant error, its **bias**, which this loop adds up into a slowly growing heading error, called **drift**. Lesson 10.3 corrects drift by blending the gyro with sensors that do not drift, and lesson 10.6 does it with a Kalman filter.

## Blending orientations

To move a camera, or an arm's gripper, smoothly from one orientation to another, blend the quaternions with **slerp**, spherical linear interpolation. `slerp(a, b, t)` gives the orientation a fraction `t` of the way from `a` to `b`, turning at a steady rate about one fixed axis. Halfway from facing x to facing y is facing 45 degrees, exactly. Interpolating roll, pitch and yaw separately instead can swing the object the long way round, through orientations nobody asked for. Libraries provide slerp ready-made; lesson 14.3 uses it for an arm.

## Which to use

| Form | Numbers | Good for |
|---|---|---|
| Roll, pitch, yaw | 3 | showing to people, and setting by hand |
| Axis-angle | 4 (axis and angle) | thinking about a single turn, and turning gyro rates into a step |
| Rotation matrix | 9 | turning many points fast, and building 4 by 4 transforms |
| Quaternion | 4 | storing and combining orientations, following a gyro, blending |

Real code converts freely between them: a quaternion to store an orientation, a matrix when there are a thousand points to turn, angles when a person needs to read it. ROS 2's messages carry orientations as quaternions; its tools show them as roll, pitch and yaw.

::: warn Common mistakes at this stage
- **Forgetting the half angle.** `w = cos(θ/2)`, not `cos θ`.
- **An axis that is not unit length.** The result is not a unit quaternion and stretches what it turns. Normalise the axis first.
- **Not normalising after integrating.** The length drifts from 1, slowly scaling everything.
- **Multiplying in the wrong order.** As with matrices, `a * b` applies `b` first; gyro turns go on the right.
- **Comparing quaternions with `==`.** `q` and `-q` are the same rotation, and rounding does the rest. Compare by turning a test vector with each.
- **Doing arithmetic in roll, pitch and yaw.** Convert to them only to show them.
:::

## Tasks

::: task 5 A quarter turn about x
Build the quaternion for 90 degrees about x and rotate (0, 1, 0) with it. Where does the robot's left point after rolling 90 degrees?

::: solution
`from_axis_angle({1, 0, 0}, pi / 2)` is (0.707, 0.707, 0, 0). Rotating (0, 1, 0) gives (0, 0, 1): after a 90-degree roll, the robot's left points straight up, as if it had tipped onto its right side. This agrees with `Rx(90°)` from lesson 7.4.
:::
:::

::: task 5 The conjugate undoes it
Write `conjugate`, then check that `rotate(conjugate(q), rotate(q, v))` gives back `v` for the camera quaternion `yaw * tilt` and `v = (1, 2, 3)`.

::: solution
```cpp
Quat conjugate(const Quat& q) { return {q.w, -q.x, -q.y, -q.z}; }
```

The result is (1, 2, 3) to within about 1e-15. This round trip is the natural test for any rotation code.
:::
:::

::: task 4 A biased gyro
Add a bias of 0.5 degrees a second to the gyro's z reading in the integration loop, and run it for 60 seconds with the robot standing still (true rate 0). How far has the heading drifted?

::: solution
Set `gyro.z` to `0.5 * pi / 180` and loop 60,000 times. `yaw_of` gives 30 degrees: half a degree a second for a minute. A robot standing perfectly still believes it has turned 30 degrees. Gyro drift is why no robot trusts its gyro alone for heading for long; Part 10 fixes it.
:::
:::

::: task 3 Same rotation?
Why do `q` and `-q` describe the same rotation? Use the axis-angle meaning of a quaternion.

::: solution
`-q` has `w = -cos(θ/2) = cos(180° - θ/2)` and axis part `-axis * sin(θ/2) = -axis * sin(180° - θ/2)`. That is a turn of `360° - θ` about the opposite axis, which ends in exactly the same place as a turn of `θ` about the original axis (going the other way round). So two quaternions name every rotation; robot code that compares orientations must allow for both.
:::
:::

## Check yourself

::: check
Q: What is the quaternion for no rotation?
* (1, 0, 0, 0)
- (0, 0, 0, 0)
- (0, 0, 0, 1)
Why: `cos 0 = 1` and `sin 0 = 0`.

Q: What does `a * b` mean for quaternions?
- Apply `a`, then `b`
* Apply `b`, then `a`, as with matrices
- Add the two rotations' angles
Why: The one nearest the vector acts first.

Q: Why normalise a quaternion after each gyro step?
- To make it face forward
* Rounding makes its length drift from 1, and a non-unit quaternion stretches what it turns
- Because gyros report in degrees
Why: One square root keeps it a pure rotation.

Q: Why do robot programs store orientation as a quaternion but show it as roll, pitch and yaw?
* Quaternions combine safely with no gimbal lock; angles are easy for people to read
- Quaternions are easier for people to read
- Angles take less memory
Why: Use each form for what it is good at.
:::

## Key terms

| Term | Meaning |
|---|---|
| Axis-angle | A rotation as one turn by an angle about an axis. |
| Quaternion | Four numbers, `(cos θ/2, axis sin θ/2)`, describing a rotation. |
| Unit quaternion | A quaternion of length 1: a pure rotation. |
| Quaternion product | Composes two rotations; order matters. |
| Conjugate | `(w, -x, -y, -z)`: the inverse of a unit quaternion. |
| IMU | Inertial measurement unit: gyroscope and accelerometer together. |
| Angular velocity | How fast something turns about each axis, as a vector. |
| Bias | A gyro's small constant error. |
| Drift | Error that grows as a biased rate is added up. |
| Slerp | Smooth blending between two orientations. |
