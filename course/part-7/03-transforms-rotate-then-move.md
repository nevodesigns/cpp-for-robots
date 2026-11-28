title: Transforms: rotate, then move
minutes: 65
robot: The lidar is not at the robot's centre. It sits on a bracket 15 cm forward, and on this robot it was mounted turned round, facing backwards, to watch behind. So a point the lidar sees is in the lidar's frame; to get it into the robot's frame takes one turn and one shift; to get it onto the map takes another turn and shift. Every robot has a chain like this, sensor to body to map, often many links long. A transform holds one turn-and-shift as a single thing, and chaining transforms is multiplying them.
can:
  - describe where one frame is relative to another as a transform: a rotation and a translation
  - apply a transform to a point, and chain transforms to go through several frames
  - name transforms so that chaining them cannot go wrong
  - invert a transform, to go back the other way
  - read the 3 by 3 matrix form that libraries use
---

## Before you start

::: check
Q: In lesson 7.2, why could the transpose not take a map point back into the robot's frame on its own?
* It undoes the rotation, but not the robot's position
- Transposes only work on 3D matrices
- It was the wrong way round
Why: A frame is turned *and* moved. This lesson puts the two together.
:::

## A transform

One frame, relative to another, is described by two things: how it is turned, a rotation `R`, and where its origin is, a translation `t`. Together they are a **transform**. Applying it to a point means: rotate, then move.

```text
p_out = R * p_in + t
```

That is lesson 3.3's `robot + rotate(seen, heading)` exactly: the robot's pose *is* a transform, from the robot's frame to the map's.

## Naming them

Transforms are easy to chain the wrong way round. A naming habit makes it impossible: call a transform `a_from_b` if it takes a point in frame `b` and gives it in frame `a`. Then:

- `world_from_robot` is the robot's pose on the map.
- `robot_from_lidar` is where the lidar is mounted on the robot.
- `world_from_robot * robot_from_lidar` is `world_from_lidar`: the inner names, `robot` and `robot`, meet and cancel, like fractions.

If the names in the middle do not match, the chain is wrong, and you can see it before running anything.

::: scene chain
heading: 90
mount: 180
seen: 1.0
:::

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

struct Vec2 {
    double x = 0.0;
    double y = 0.0;
};

struct Transform2 {
    double angle_rad = 0.0;       // the rotation
    Vec2 t;                       // the translation: where this frame's origin is
};

Vec2 rotate(Vec2 v, double a) {
    double c = std::cos(a), s = std::sin(a);
    return {c * v.x - s * v.y, s * v.x + c * v.y};
}

// a_from_b * p_b: rotate, then move
Vec2 operator*(const Transform2& T, Vec2 p) {
    Vec2 r = rotate(p, T.angle_rad);
    return {r.x + T.t.x, r.y + T.t.y};
}

// a_from_b * b_from_c = a_from_c
Transform2 operator*(const Transform2& A, const Transform2& B) {
    return {A.angle_rad + B.angle_rad, A * B.t};
}

void print(const char* name, Vec2 p) {
    std::cout << name << " (" << std::round(p.x * 1000) / 1000 << ", " << std::round(p.y * 1000) / 1000 << ")\n";
}

int main() {
    Transform2 robot_from_lidar{pi, {0.15, 0.0}};          // 15 cm forward, mounted facing backwards
    Transform2 world_from_robot{pi / 2, {2.0, 1.0}};       // the robot at (2, 1), facing along the map's y axis

    Vec2 p_lidar{1.0, 0.0};                                 // 1 m straight ahead of the lidar
    Vec2 p_robot = robot_from_lidar * p_lidar;
    Vec2 p_world = world_from_robot * p_robot;
    print("in the lidar frame:", p_lidar);
    print("in the robot frame:", p_robot);
    print("on the map:        ", p_world);

    Transform2 world_from_lidar = world_from_robot * robot_from_lidar;
    print("in one step:       ", world_from_lidar * p_lidar);
}
```

```output
in the lidar frame: (1, 0)
in the robot frame: (-0.85, 0)
on the map:         (2, 0.15)
in one step:        (2, 0.15)
```

Follow the point through. The lidar faces backwards, so 1 m ahead *of the lidar* is 1 m behind its mount point: 0.15 - 1 = -0.85 m on the robot's x axis. The robot faces the map's +y, so the robot's -x is the map's -y: 0.85 m below (2, 1), which is (2, 0.15). Composed into one transform first, `world_from_lidar`, the answer is the same.

Composing is worth it: a scan has 360 points, and the chain might be four links long (map, robot, the arm the camera is on, the camera). Multiply the chain once per scan, then apply one transform to each point.

How composition works, in `operator*(A, B)`: the angles add, as two rotations do in 2D (lesson 7.2), and the new translation is where `B`'s origin ends up after `A`, which is `A * B.t`. Order matters here even in 2D, because of the translations: `world_from_robot * robot_from_lidar` makes sense; `robot_from_lidar * world_from_robot` does not, and its names say so.

The demo shows the three frames, each with its own x and y axes: the map's at the corner, the robot's at its centre, the lidar's on its bracket. Turn the robot, turn the lidar on its mount, and move the point it sees; the point's position in each frame is in the readout.

## Going back: the inverse

The robot wants to know where a goal on the map is *from its own point of view*: it has `world_from_robot`, and needs `robot_from_world`. That is the **inverse**. To undo "rotate, then move", undo each step in reverse order: move back, then rotate back:

```text
p_robot = R^T * (p_world - t)
```

As a transform: rotation by minus the angle, and translation `-(R^T * t)`.

```cpp
Transform2 inverse(const Transform2& T) {
    Vec2 back = rotate(T.t, -T.angle_rad);
    return {-T.angle_rad, {-back.x, -back.y}};
}
```

With it, `inverse(world_from_robot) * goal_world` gives `goal_robot`, and `world_from_robot * inverse(world_from_robot)` is the **identity transform**: no turn, no move. The names work too: the inverse of `world_from_robot` is `robot_from_world`.

## The 3 by 3 matrix

Libraries, and books, write a 2D transform as a single 3 by 3 matrix, with the rotation in the top left and the translation in the right-hand column:

```text
| c  -s  tx |   | x |   | c x - s y + tx |
| s   c  ty | * | y | = | s x + c y + ty |
| 0   0   1 |   | 1 |   |       1        |
```

The trick is the extra 1 under the point. Multiplying out the rows gives rotate-then-move in one matrix multiplication. These are called **homogeneous coordinates**. The payoff is that composing transforms becomes plain matrix multiplication, and a 3D transform is the same idea one size bigger, 4 by 4, which is what lessons 7.4 and 14.1 use and what ROS 2's `tf2` library computes for every frame in a robot.

A vector, as opposed to a point (lesson 7.1), gets a 0 instead of the 1. Then the translation column is multiplied by 0 and ignored: a direction is turned, but not moved, which is exactly right.

## Every robot is a tree of frames

A real robot has many frames: the map, the robot's base, each wheel, the lidar, the camera, each joint of an arm. Each is defined relative to one other, its **parent**, by one transform, making a tree. To get from any frame to any other, multiply along the path between them, inverting the links walked backwards.

In ROS 2 this tree is called **tf**, and every node can ask it "give me `map_from_camera` at this time". Underneath it is this lesson's arithmetic, done with care about *when* each transform was true, because the robot moves while the camera's picture travels through the program.

::: warn Common mistakes at this stage
- **Moving, then rotating.** A transform rotates first, then moves. `R * (p + t)` is a different, wrong, answer.
- **Chaining in the wrong order.** Name transforms `a_from_b` and check that the middle names match.
- **Inverting by negating everything.** The inverse's translation is `-(R^T t)`, not `-t`, unless there is no rotation.
- **Translating a direction.** Vectors (directions) are rotated, not moved. Only points get the translation.
- **Forgetting the sensor's mount.** A lidar 15 cm forward, or mounted backwards, misplaces every point if `robot_from_lidar` is left out.
:::

## Tasks

::: task 5 Through the chain by hand
Using the program's transforms, where on the map is a point the lidar sees 2 m away at 90 degrees in its own frame (2 m to the lidar's left)? Work it out step by step, then check.

::: solution
In the lidar frame: (0, 2). The lidar faces backwards, so its left is the robot's right: in the robot frame, rotating by 180 degrees gives (0, -2), plus the mount (0.15, 0): (0.15, -2). The robot faces +y, so rotating by 90 degrees gives (2, 0.15), plus (2, 1): (4, 1.15). The program agrees.
:::
:::

::: task 5 The goal from the robot
The robot is at (2, 1) facing 90 degrees; the goal is at (2, 4) on the map. Use `inverse` to find the goal in the robot's frame. Which way should the robot drive?

::: solution
`inverse(world_from_robot) * Vec2{2.0, 4.0}` is (3, 0): 3 m straight ahead. Drive forward. The same answer as lesson 7.1's dot and cross products (ahead by 3, side 0); the inverse transform gives both numbers at once, as the goal's x and y in the robot's frame.
:::
:::

::: task 4 Check the identity
Compose `world_from_robot` with its inverse both ways round, and check that each gives an angle of 0 and a translation of (0, 0), to within 1e-12.

::: solution
```cpp
Transform2 a = world_from_robot * inverse(world_from_robot);
Transform2 b = inverse(world_from_robot) * world_from_robot;
```

Both have `angle_rad` 0 and `t` within about 1e-16 of (0, 0). Checking that a transform times its inverse is the identity is a standard test for any transform code, and belongs in its test program (lesson 6.2).
:::
:::

::: task 3 Spot the bug
This puts every lidar point in the wrong place. What is wrong?

```cpp
Transform2 world_from_lidar = robot_from_lidar * world_from_robot;
```

::: solution
The names do not chain: `robot_from_lidar * world_from_robot` has `lidar` next to `world`, which do not match. It should be `world_from_robot * robot_from_lidar`, where the two `robot`s meet. This is exactly the mistake the naming habit exists to catch.
:::
:::

## Check yourself

::: check
Q: What does a transform do to a point?
* Rotates it, then moves it
- Moves it, then rotates it
- Only rotates it
Why: `p_out = R * p_in + t`.

Q: Which product gives `world_from_lidar`?
- `robot_from_lidar * world_from_robot`
* `world_from_robot * robot_from_lidar`
- `lidar_from_robot * robot_from_world`
Why: The inner names, `robot` and `robot`, must meet.

Q: What is the inverse of `world_from_robot`?
* `robot_from_world`: rotate by minus the angle, with translation `-(R^T t)`
- `world_from_robot` with `t` negated
- `world_from_robot` itself
Why: Undo the move first, then the rotation.

Q: In homogeneous coordinates, why does a direction vector get a 0 where a point gets a 1?
- To save memory
* So the translation is multiplied by 0: directions turn but do not move
- Because directions are smaller
Why: Moving a direction makes no sense; turning it does.
:::

## Key terms

| Term | Meaning |
|---|---|
| Transform | A rotation and a translation: where one frame is relative to another. |
| Translation | The shift part of a transform: where the frame's origin is. |
| `a_from_b` | A naming habit: takes points in frame `b` to frame `a`. |
| Composition | Chaining transforms into one by multiplying them. |
| Inverse transform | The transform that undoes another: `b_from_a` from `a_from_b`. |
| Identity transform | No rotation, no translation. |
| Homogeneous coordinates | Points with an extra 1, so a transform is one matrix multiplication. |
| Frame tree | A robot's frames, each defined relative to a parent. |
| tf | ROS 2's frame tree library. |
