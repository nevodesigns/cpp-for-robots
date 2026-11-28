title: A small maths library, then Eigen
minutes: 65
robot: Part 7 wrote `Vec2`, `Mat2`, `Transform2`, `Vec3`, `Mat3` and `Quat` by hand, to see how each works inside. Real robot code does not keep writing its own. It uses Eigen, the C++ library for vectors, matrices, rotations and transforms that ROS 2, MoveIt, most SLAM systems and much of the robotics world are built on. This lesson gathers what Part 7 wrote, then does the same jobs with Eigen, and adds the one Eigen can do that hand-written code rarely does well: solving a system of equations, here to calibrate a sensor.
can:
  - say what a maths library needs, from what Part 7 built
  - use Eigen's vectors, matrices, angle-axis rotations and quaternions
  - chain 3D transforms with `Eigen::Isometry3d`
  - calibrate a sensor from measurements by least squares
  - avoid Eigen's one famous trap with `auto`
  - build a CMake project that uses Eigen
---

## Before you start

::: check
Q: In lesson 7.4, how did the camera's direction come out of the rotations?
* `Rz(yaw) * Ry(pitch) * (1, 0, 0)`
- `Ry(pitch) * Rz(yaw) * (1, 0, 0)`
- `yaw + pitch`
Why: The tilt is about the camera's own axis, so its matrix is nearest the vector. Eigen gives the same answer in one line.
:::

## What Part 7 built

| Lesson | Type | What it does |
|---|---|---|
| 7.1 | `Vec2` | points, vectors, dot and cross products |
| 7.2 | `Mat2` | 2D rotation, multiplying, transpose |
| 7.3 | `Transform2` | rotate then move, composing, inverting |
| 7.4 | `Vec3`, `Mat3` | 3D rotations about each axis |
| 7.5 | `Quat` | orientation, gyro integration |

Each is a few dozen lines, and each was worth writing once: you now know what a rotation matrix, a transform and a quaternion *are*, which no library can teach. But writing them for a real robot means writing all the parts the lessons skipped (inverses of general matrices, 4 by 4 transforms, conversions between every form, careful handling of rounding) and testing all of it. A library has done that, and been tested by thousands of projects.

## Eigen

Eigen, from `<Eigen/Dense>` (and `<Eigen/Geometry>` for rotations, included by `Dense`), is a library made only of headers: there is nothing to link, only to include (on Linux, install `libeigen3-dev`). Its core types:

| Eigen | Is | Part 7's |
|---|---|---|
| `Eigen::Vector3d` | 3 `double`s | `Vec3` |
| `Eigen::Matrix3d` | 3 by 3 `double`s | `Mat3` |
| `Eigen::AngleAxisd` | an angle about an axis | axis-angle |
| `Eigen::Quaterniond` | a quaternion | `Quat` |
| `Eigen::Isometry3d` | a rotation and a translation, 4 by 4 | `Transform2`, in 3D |

The `d` at the end means `double`; `Vector3f` holds `float`s. Sizes known when compiling (lesson 5.7's templates) mean no heap and no slowness: `Matrix3d` is nine `double`s in the object, as `std::array` was.

```cpp run
#include <Eigen/Dense>
#include <iostream>

int main() {
    const double pi = 3.14159265358979;
    Eigen::Matrix3d yaw = Eigen::AngleAxisd(90.0 * pi / 180.0, Eigen::Vector3d::UnitZ()).toRotationMatrix();
    Eigen::Matrix3d tilt = Eigen::AngleAxisd(30.0 * pi / 180.0, Eigen::Vector3d::UnitY()).toRotationMatrix();

    Eigen::Vector3d look = yaw * tilt * Eigen::Vector3d::UnitX();
    std::cout << "the camera looks along " << look.transpose() << "\n";
    std::cout << "length " << look.norm() << ", dot with up " << look.dot(Eigen::Vector3d::UnitZ()) << "\n";
    std::cout << "x cross y = " << Eigen::Vector3d::UnitX().cross(Eigen::Vector3d::UnitY()).transpose() << "\n";
}
```

```output
the camera looks along 1.3991e-15   0.866025       -0.5
length 1, dot with up -0.5
x cross y = 0 0 1
```

Lesson 7.4's camera, in four lines. `AngleAxisd(angle, axis)` is a rotation; `.toRotationMatrix()` gives its matrix. `Vector3d::UnitX()` is (1, 0, 0). Matrices multiply with `*`, right to left as always. `.norm()` is the length, `.dot()` and `.cross()` are lesson 7.1's and 7.4's products, and `.transpose()` prints a column vector as a row. Eigen prints in columns, and shows the tiny leftover of `cos 90°` as `1.3991e-15`: zero, as before.

## Transforms with Isometry3d

```cpp run
#include <Eigen/Dense>
#include <iostream>

int main() {
    const double pi = 3.14159265358979;

    Eigen::Isometry3d world_from_robot = Eigen::Isometry3d::Identity();
    world_from_robot.translate(Eigen::Vector3d(2.0, 1.0, 0.0));
    world_from_robot.rotate(Eigen::AngleAxisd(pi / 2, Eigen::Vector3d::UnitZ()));

    Eigen::Isometry3d robot_from_lidar = Eigen::Isometry3d::Identity();
    robot_from_lidar.translate(Eigen::Vector3d(0.15, 0.0, 0.3));
    robot_from_lidar.rotate(Eigen::AngleAxisd(pi, Eigen::Vector3d::UnitZ()));

    Eigen::Isometry3d world_from_lidar = world_from_robot * robot_from_lidar;
    Eigen::Vector3d p = world_from_lidar * Eigen::Vector3d(1.0, 0.0, 0.0);
    std::cout << "on the map: " << p.transpose() << "\n";

    Eigen::Vector3d back = world_from_lidar.inverse() * p;
    std::cout << "and back in the lidar frame: " << back.transpose() << "\n";
}
```

```output
on the map:    2 0.15  0.3
and back in the lidar frame: 1 0 0
```

Lesson 7.3's lidar, mounted 15 cm forward and facing backwards, now also 0.3 m up: the same point, (2, 0.15), now at a height of 0.3 m. An `Isometry3d` is a rotation and a translation (no stretching, hence the name: "same measure"). `translate` then `rotate` builds "rotate, then move" (each call adds a step on the right, nearer the point, so the rotation written second acts first). `*` composes, with lesson 7.3's `a_from_b` naming checking the order, and `.inverse()` uses the cheap rotation inverse because Eigen knows an isometry has no stretch. Underneath it is the 4 by 4 matrix of lesson 7.4.

## Quaternions

```cpp
Eigen::Quaterniond q(Eigen::AngleAxisd(pi / 2, Eigen::Vector3d::UnitZ()));
Eigen::Quaterniond half = Eigen::Quaterniond::Identity().slerp(0.5, q);   // halfway: 45 degrees
q.normalize();                                                              // after integrating a gyro
Eigen::Vector3d turned = q * Eigen::Vector3d::UnitX();                       // rotates a vector
```

Lesson 7.5's quaternion, with slerp built in. Eigen stores the four numbers as x, y, z, w in memory, but its constructor takes `(w, x, y, z)`; mixing up the order is a classic mistake when copying numbers between libraries.

## Calibrating a sensor by least squares

A cheap infrared distance sensor reports a raw number that is roughly, but not exactly, a straight line of the real distance: `distance = a * raw + b`, with `a` and `b` unknown. To find them, put the robot at measured distances from a wall and record the raw readings. Five measurements, two unknowns: no straight line goes through all five noisy points exactly. The best line, the one that makes the squares of the errors as small as possible, is the **least squares** fit, and Eigen finds it in one line:

```cpp run
#include <Eigen/Dense>
#include <iostream>

int main() {
    // raw readings at measured distances from a wall
    Eigen::VectorXd raw(5), dist(5);
    raw << 102, 198, 305, 395, 502;
    dist << 0.20, 0.40, 0.61, 0.79, 1.01;

    // each row says: a * raw + b = dist
    Eigen::MatrixXd A(5, 2);
    A.col(0) = raw;
    A.col(1) = Eigen::VectorXd::Ones(5);

    Eigen::Vector2d ab = A.colPivHouseholderQr().solve(dist);
    std::cout << "distance = " << ab(0) << " * raw + " << ab(1) << "\n";
    std::cout << "a raw reading of 250 means " << ab(0) * 250 + ab(1) << " m\n";
}
```

```output
distance = 0.00201602 * raw + -0.00361311
a raw reading of 250 means 0.500392 m
```

- `Eigen::VectorXd` and `MatrixXd` have sizes set while running (the `X`): five measurements today, fifty tomorrow. These do use the heap, like `std::vector`, so make them before the control loop (lesson 4.1).
- `raw << 102, 198, ...` fills a vector in order, Eigen's comma initialiser.
- Each row of `A` and entry of `dist` is one equation, `a * raw + b = dist`. Five equations, two unknowns.
- `colPivHouseholderQr().solve(dist)` finds the `a` and `b` that fit best. The name is the method Eigen uses inside (a QR decomposition, with column pivoting for accuracy). You do not need its workings; you need to know that this is how to solve "more equations than unknowns" reliably. Writing `(AᵀA)⁻¹Aᵀb` by hand, the formula in many books, gives the same answer here but loses accuracy on harder problems.

Least squares is everywhere in robotics: calibrating sensors and cameras, fitting a line to a wall in a lidar scan, the inverse kinematics of lesson 14.2, and inside the Kalman filter of Part 10.

## Eigen's trap: auto

Eigen does not compute `a + b` when you write it. It returns a small object that *describes* the sum, and computes it when it is assigned to a real vector; this lets it fuse long expressions into one fast loop. So:

```cpp
Eigen::Vector3d v = a + b;      // fine: computed into v
auto w = a + b;                 // w is the description, holding references to a and b
```

`w` is not a vector; it refers to `a` and `b`. If they change, or were temporaries that are gone (lesson 2.5's dangling reference), `w` gives wrong answers or undefined behaviour. With Eigen, write the type out instead of `auto` for results, or call `.eval()`.

## Eigen in a CMake project

```cmake
find_package(Eigen3 3.3 REQUIRED NO_MODULE)
target_link_libraries(robot_core PUBLIC Eigen3::Eigen)
```

`find_package` finds the installed library, and linking to `Eigen3::Eigen` adds its include path. Nothing is compiled or linked from Eigen itself: it is all headers. `PUBLIC` (lesson 2.7), because `robot_core`'s own headers will include Eigen's.

::: warn Common mistakes at this stage
- **`auto` with Eigen results.** It keeps the unevaluated expression. Write `Eigen::Vector3d`, or use `.eval()`.
- **Mixing up the quaternion order.** The constructor is `(w, x, y, z)`; some other libraries and file formats use `(x, y, z, w)`.
- **Dynamic sizes in a control loop.** `MatrixXd` uses the heap. Use fixed sizes (`Matrix3d`) where the size is known, or make dynamic ones before the loop.
- **Inverting a matrix to solve equations.** Use a solver such as `colPivHouseholderQr().solve()`; it is faster and more accurate than `inverse() *`.
- **Degrees.** `AngleAxisd` takes radians, as everything does.
:::

## Tasks

::: task 5 The gyro, with Eigen
Redo lesson 7.5's gyro integration with `Eigen::Quaterniond`: start at the identity, multiply on the right by `Eigen::Quaterniond(Eigen::AngleAxisd(rate * dt, Eigen::Vector3d::UnitZ()))` 1500 times with a rate of 90 degrees a second and `dt` of 0.001 s, normalising each time. Then read the yaw from `q.toRotationMatrix()` with `std::atan2(m(1, 0), m(0, 0))`.

::: solution
```cpp
Eigen::Quaterniond q = Eigen::Quaterniond::Identity();
for (int i = 0; i < 1500; ++i) {
    q = q * Eigen::Quaterniond(Eigen::AngleAxisd(90.0 * pi / 180.0 * 0.001, Eigen::Vector3d::UnitZ()));
    q.normalize();
}
Eigen::Matrix3d m = q.toRotationMatrix();
std::cout << std::atan2(m(1, 0), m(0, 0)) * 180.0 / pi << "\n";
```

It prints 135, as in lesson 7.5. `m(1, 0)` reads row 1, column 0: the matrix's first column is the robot's forward direction, so its x and y give the heading.
:::
:::

::: task 5 How good is the fit?
For the calibration, work out the error at each of the five measurements, `A * ab - dist`, and print the largest one in millimetres.

::: solution
```cpp
Eigen::VectorXd err = A * ab - dist;
std::cout << err.cwiseAbs().maxCoeff() * 1000.0 << " mm\n";
```

The largest error is about 4.4 mm. `cwiseAbs()` takes each element's absolute value, and `maxCoeff()` the largest. If it were large, the sensor would not be a straight line at all, and a curve (`a raw² + b raw + c`, three columns in `A`) would fit better: least squares works the same way for any number of unknowns.
:::
:::

::: task 4 A camera on a mast, in 3D
Build `world_from_camera` for lesson 7.4's robot: the robot at (1, 2, 0) facing 90 degrees, a mast at (-0.1, 0, 0.4) on the robot, and the camera on the mast tilted down 30 degrees. Transform the point 1 m straight ahead of the camera into the world.

::: solution
```cpp
Eigen::Isometry3d world_from_robot = Eigen::Isometry3d::Identity();
world_from_robot.translate(Eigen::Vector3d(1, 2, 0));
world_from_robot.rotate(Eigen::AngleAxisd(pi / 2, Eigen::Vector3d::UnitZ()));
Eigen::Isometry3d robot_from_camera = Eigen::Isometry3d::Identity();
robot_from_camera.translate(Eigen::Vector3d(-0.1, 0, 0.4));
robot_from_camera.rotate(Eigen::AngleAxisd(pi / 6, Eigen::Vector3d::UnitY()));
Eigen::Vector3d p = world_from_robot * robot_from_camera * Eigen::Vector3d(1, 0, 0);
```

`p` is (1, 2.766, -0.1): the robot faces +y, the mast is 0.1 m behind its centre, and the point 1 m along the tilted camera axis is 0.866 m further along y and 0.5 m below the camera's 0.4 m, so 0.1 m below the floor. The camera's axis meets the floor before reaching 1 m, at 0.4 / 0.5 = 0.8 m along it.
:::
:::

::: task 3 Why not auto?
What is wrong with `auto total = scan_a + scan_b;` when `scan_a` and `scan_b` are `Eigen::VectorXd` returned by functions, as in `auto total = read_a() + read_b();`?

::: solution
`total` holds the unevaluated sum, with references to the two temporary vectors that `read_a()` and `read_b()` returned. Those temporaries are destroyed at the end of the line, so using `total` afterwards reads destroyed memory: a dangling reference. `Eigen::VectorXd total = read_a() + read_b();` computes the sum at once and is safe.
:::
:::

## Check yourself

::: check
Q: Why use Eigen rather than Part 7's own types in a real robot?
- Part 7's types are wrong
* Eigen has all the parts the lessons skipped, is fast, and has been tested by thousands of projects
- Eigen does not use matrices
Why: Writing them once taught how they work; a library is how to use them for real.

Q: What does the `d` in `Eigen::Vector3d` mean?
* The elements are `double`s
- It is dynamic in size
- It is a direction
Why: `f` would be `float`; `X` in a name means the size is set while running.

Q: Five measurements, two unknowns, and no line fits them all exactly. What finds the best line?
- Picking two of the measurements
* Least squares: `A.colPivHouseholderQr().solve(b)`
- Averaging the measurements
Why: It makes the sum of the squared errors as small as possible.

Q: Why is `auto w = a + b;` risky with Eigen?
- It does not compile
* `w` is an unevaluated expression that refers to `a` and `b`, not a vector of its own
- It is slower
Why: Write the type out, or call `.eval()`.
:::

## Key terms

| Term | Meaning |
|---|---|
| Eigen | The C++ library for vectors, matrices, rotations and transforms. |
| Header-only library | A library used by including its headers, with nothing to link. |
| `Vector3d`, `Matrix3d` | Fixed-size Eigen types of `double`s. |
| `VectorXd`, `MatrixXd` | Eigen types whose size is set while running. |
| `AngleAxisd` | A rotation as an angle about an axis. |
| `Isometry3d` | A 3D rotation and translation, as a 4 by 4 transform. |
| Least squares | The fit that makes the sum of squared errors smallest. |
| Calibration | Finding the numbers that turn a sensor's raw readings into real units. |
| Expression template | Eigen's unevaluated description of a sum or product. |
