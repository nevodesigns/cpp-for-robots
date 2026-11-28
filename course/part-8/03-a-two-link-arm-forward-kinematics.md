title: A two-link arm: forward kinematics
minutes: 60
robot: A small arm on a table has two joints: a shoulder, where it is fixed to its base, and an elbow, halfway along. Each joint has a motor that turns it to an angle, and an encoder that reports the angle. Where, then, is the gripper at the end? Working that out from the joint angles is called forward kinematics, and it is the first thing any robot arm's software does, hundreds of times a second. For two joints on a table it is lesson 7.3's chain of transforms, with the joints as the rotations.
can:
  - describe an arm by its links and joints
  - work out where the elbow and the gripper are from the joint angles
  - write the same calculation as a chain of transforms
  - work out the arm's workspace: every point it can reach
  - see how joint limits cut the workspace down
---

## Before you start

::: check
Q: In lesson 7.3, what did `world_from_robot * robot_from_lidar` give?
* `world_from_lidar`: a point seen by the lidar, put on the map in one step
- The inverse of the lidar's mount
- Nothing: transforms cannot be multiplied
Why: An arm is the same idea: base to first link to second link to gripper.
:::

## Links and joints

An arm is a chain of rigid **links** joined by **joints**. Each joint here is a **revolute** joint, one that turns, like a hinge; its angle is the arm's **joint variable**. This arm works flat on a table, in the table's x-y plane, like the SCARA arms used to place parts in factories:

- the **shoulder** is at the base, at the origin; its angle `θ1` is measured from the x axis;
- link 1, of length `L1 = 0.3` m, runs from the shoulder to the elbow;
- the **elbow** joint's angle `θ2` is measured *relative to link 1*: 0 means straight on;
- link 2, of length `L2 = 0.25` m, runs from the elbow to the gripper.

## Forward kinematics

The elbow is at the end of link 1, pointing at angle `θ1`. The gripper is at the end of link 2, which points at `θ1 + θ2`, because the elbow's angle is added on to the shoulder's:

```text
elbow   = (L1 cos θ1,  L1 sin θ1)
gripper = elbow + (L2 cos(θ1 + θ2),  L2 sin(θ1 + θ2))
```

::: scene arm
shoulder: 30
elbow: 45
:::

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

struct Vec2 {
    double x = 0.0, y = 0.0;
};

struct Arm {
    double l1 = 0.30, l2 = 0.25;
};

Vec2 elbow(const Arm& a, double t1) {
    return {a.l1 * std::cos(t1), a.l1 * std::sin(t1)};
}

Vec2 gripper(const Arm& a, double t1, double t2) {
    Vec2 e = elbow(a, t1);
    return {e.x + a.l2 * std::cos(t1 + t2), e.y + a.l2 * std::sin(t1 + t2)};
}

void show(const Arm& a, double t1_deg, double t2_deg) {
    Vec2 g = gripper(a, t1_deg * pi / 180.0, t2_deg * pi / 180.0);
    std::cout << "shoulder " << t1_deg << ", elbow " << t2_deg << ": gripper at ("
              << std::round(g.x * 1000) / 1000 + 0.0 << ", " << std::round(g.y * 1000) / 1000 + 0.0 << ")\n";
}

int main() {
    Arm arm;
    show(arm, 0, 0);         // stretched out along x
    show(arm, 90, 0);        // stretched out along y
    show(arm, 0, 90);        // elbow bent left
    show(arm, 30, 45);
    show(arm, 0, 180);       // folded back on itself
}
```

```output
shoulder 0, elbow 0: gripper at (0.55, 0)
shoulder 90, elbow 0: gripper at (0, 0.55)
shoulder 0, elbow 90: gripper at (0.3, 0.25)
shoulder 30, elbow 45: gripper at (0.325, 0.391)
shoulder 0, elbow 180: gripper at (0.05, 0)
```

Check each against a picture. Stretched out, the gripper is 0.55 m away, the two lengths added. With the elbow bent 90 degrees, link 2 points along y from the end of link 1. Folded back, the gripper is 0.3 - 0.25 = 0.05 m from the shoulder. The demo shows the arm on its table: turn either joint and watch the gripper move, with its position and the reachable area drawn on the table.

This is also why the elbow angle is relative. A motor at the elbow is fixed to link 1 and turns link 2 *relative to link 1*; its encoder measures exactly `θ2`. To know where link 2 points in the world, the shoulder's angle must be added.

## As a chain of transforms

Lesson 7.3's transforms give the same answer, in a form that grows to any number of joints. Each joint contributes a rotation by its angle; each link a translation by its length along its own x axis:

```text
base_from_link1 = Rot(θ1)
link1_from_link2 = Trans(L1, 0) * Rot(θ2)
link2_from_gripper = Trans(L2, 0)

base_from_gripper = base_from_link1 * link1_from_link2 * link2_from_gripper
```

The names chain: `base`, `link1`, `link2`, `gripper`. Multiplied out, it is exactly the formula above. For an arm of six joints in 3D (lesson 14.1) the formula would be too long to write by hand, but the chain is just six links long: one transform per joint, multiplied in order. That is how every robot arm library computes forward kinematics.

## The workspace

The **workspace** is every point the gripper can reach. Stretched out, it reaches `L1 + L2` = 0.55 m; folded back, the nearest it gets is `|L1 - L2|` = 0.05 m. With joints that turn all the way round, it can reach every point between, in every direction: the workspace is a ring, between circles of radius 0.05 m and 0.55 m.

Real joints have **limits**: cables, the arm's own shape, or the motor's travel stop them. Suppose the shoulder can only turn from -90 to +90 degrees and the elbow from -150 to +150. Then part of the ring is out of reach, behind the base. Finding the workspace with limits is easiest by trying: sweep both joints through their ranges, compute the gripper position for each pair, and see where they land. The tasks do it.

Inside the workspace, most points can be reached two ways: elbow bent left, or elbow bent right (like your own arm reaching for a cup, elbow up or elbow down). Lesson 8.4 finds both.

::: warn Common mistakes at this stage
- **Using `θ2` as an absolute angle.** The elbow's angle is relative to link 1. The second link points at `θ1 + θ2`.
- **Degrees in `cos` and `sin`.** Radians, as always.
- **Forgetting joint limits.** The arm cannot reach everywhere its lengths suggest.
- **Multiplying transforms in the wrong order.** Base first, gripper last, with the names chaining.
- **Mixing up the arm's base frame with the world.** If the arm is on a robot, its base frame has a transform of its own (lesson 7.3).
:::

## Tasks

::: task 5 Elbow to the right
Where is the gripper with the shoulder at 60 degrees and the elbow at -60 degrees? Work it out by hand first.

::: solution
The elbow is at (0.3 cos 60°, 0.3 sin 60°) = (0.15, 0.26). Link 2 points at 60 - 60 = 0 degrees, along x, so the gripper is at (0.15 + 0.25, 0.26) = (0.4, 0.26). Bending the elbow right by exactly the shoulder's angle left makes the second link horizontal.
:::
:::

::: task 5 The chain, in code
Using lesson 7.3's `Transform2`, write `base_from_gripper` for the arm and check it against `gripper()` at shoulder 30, elbow 45.

::: solution
```cpp
Transform2 base_from_link1{t1, {0.0, 0.0}};
Transform2 link1_from_link2{t2, {arm.l1, 0.0}};
Transform2 link2_from_gripper{0.0, {arm.l2, 0.0}};
Vec2 g = base_from_link1 * link1_from_link2 * link2_from_gripper * Vec2{0.0, 0.0};
```

It gives (0.325, 0.391), as `gripper()` does. `link1_from_link2` is "move L1 along link 1, then turn by θ2": in `Transform2`, a translation of (L1, 0) and an angle of θ2, because a transform rotates and then moves, and here the rotation happens at the elbow, after the move along the link.
:::
:::

::: task 4 Map the workspace
Sweep the shoulder from -90 to 90 and the elbow from -150 to 150, in steps of 5 degrees, and find the gripper position furthest to the left (smallest x) the arm can reach. Is any point with x below -0.3 reachable?

::: solution
Loop over both angles, compute `gripper()`, and keep the smallest x. It is about -0.25: with the shoulder at 90 degrees (pointing along y) and the elbow at 90 (link 2 pointing back along -x), the gripper reaches (−0.25, 0.3). Points further left than about -0.25 are out of reach with these limits, though the arm's lengths alone would allow -0.55. Sweeping like this is how arm designers check that a workspace covers the jobs the arm must do.
:::
:::

::: task 3 Reaching your mouth
Your own arm is a two-link arm: upper arm and forearm. Your shoulder joint has three ways to turn, not one. What does that change, compared with this lesson's arm?

::: solution
Your arm works in 3D, not flat on a table, so it needs 3D rotations (lesson 7.4) and more joints: a shoulder that turns about three axes, an elbow, and a wrist. The idea is the same chain, base to upper arm to forearm to hand, just with more links and 3D transforms. Lesson 14.1 describes such arms joint by joint.
:::
:::

## Check yourself

::: check
Q: In this arm, what is `θ2` measured relative to?
- The x axis of the table
* Link 1
- Link 2
Why: The elbow's motor is fixed to link 1 and turns link 2 relative to it.

Q: At which angle does link 2 point, in the table's frame?
* `θ1 + θ2`
- `θ2`
- `θ1 - θ2`
Why: The elbow's angle is added on top of the shoulder's.

Q: With links of 0.3 m and 0.25 m and no joint limits, what shape is the workspace?
- A circle of radius 0.55 m
* A ring between radius 0.05 m and 0.55 m
- A square
Why: Fully stretched gives the outer edge; fully folded the inner one.

Q: How is forward kinematics computed for an arm with many joints?
- With one formula per arm, worked out by hand
* By multiplying one transform per joint and link, in order from the base
- It cannot be computed
Why: The chain of transforms grows to any length.
:::

## Key terms

| Term | Meaning |
|---|---|
| Link | A rigid part of an arm. |
| Joint | Where two links meet and move relative to each other. |
| Revolute joint | A joint that turns, like a hinge. |
| Joint variable | A joint's angle (or, for a sliding joint, its position). |
| Forward kinematics | Working out where the gripper is from the joint variables. |
| SCARA | A kind of arm that moves flat, in a horizontal plane. |
| Workspace | Every point the gripper can reach. |
| Joint limit | The furthest a joint can turn. |
