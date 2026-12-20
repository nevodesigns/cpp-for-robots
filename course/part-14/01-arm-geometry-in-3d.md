title: Arm geometry in 3D
minutes: 75
robot: Lesson 8.3's arm had two joints and worked flat on a table. A real arm picks a cup up from any side, turns it, and puts it down upright somewhere else: it needs to place its gripper anywhere near it, pointing any way. That takes six joints. This lesson describes a six-joint arm the way ROS 2 does, joint by joint, and works out where every part of it is from its six angles. The same arm is used for the rest of Part 14: lesson 14.2 asks it to reach, 14.3 to move smoothly, 14.4 to hold still against gravity, 14.5 to miss things, and 14.6 to pick up a box.
can:
  - say why an arm that must place and turn its gripper freely needs six joints
  - describe an arm as a chain of joints, each a fixed offset and then a turn about an axis
  - work out every frame of the arm from its joint angles with Eigen, and read the tool's position and direction from the result
  - explain what a spherical wrist is and why arms are built with one
  - find the part of a table an arm can reach, by trying its joint angles
  - write the arm as a URDF file, check it, and get the same answer from ROS 2's robot_state_publisher
  - read a Denavit-Hartenberg table
---

## Before you start

::: check
Q: In lesson 8.3, how was the gripper's position worked out as a chain of transforms?
* base to link 1, times link 1 to link 2, times link 2 to the gripper: each turned by its joint's angle
- By adding the joint angles
- By inverse kinematics
Why: This lesson does exactly that, with six joints and in 3D.

Q: In lesson 7.6, what does `Eigen::Isometry3d` hold?
* A rotation and a translation: where one frame is relative to another
- A 3D point
- A quaternion only
Why: Every frame of the arm will be one of these.
:::

## Six numbers, six joints

To pick up a cup you must put your hand in the right **place**, three numbers (x, y, z), and turn it the right **way**, three more (roll, pitch and yaw, lesson 7.4). Six numbers make the hand's **pose**. Each joint gives the arm one number it can change, one **degree of freedom**, so an arm that must reach any pose in front of it needs at least six joints. Lesson 8.3's arm had two: it could place its gripper on a flat table, but not lift it or turn it.

Many arms have exactly six. Some have seven (Franka's arms and KUKA's LBR iiwa, for example): the extra joint lets the elbow move while the hand stays still, as yours can, to reach round things. An arm with more joints than its task needs is called **redundant**. This part uses six.

## Joints and links

A **joint** is where two parts of the arm move against each other. A **revolute** joint turns, as a hinge or a wheel does; a **prismatic** joint slides, as a drawer does. Between the joints are **links**, the rigid parts. Every joint has a **parent** link, the one nearer the base, and a **child**, the one it moves.

Fix a frame (lesson 7.1) to every link. Then the whole arm is described by saying, for each joint, two things:

1. where the joint is, and how it is turned, **in its parent's frame**, when its angle is zero; this never changes;
2. which **axis** it turns about.

Turning the joint by its angle `q` turns the child's frame about that axis by `q`. Going from the base outwards, each frame is the one before it, times a fixed offset, times a turn (lesson 7.3). That chain is the arm's **forward kinematics**, as in lesson 8.3.

## The arm

The arm of this part stands on a table. With every angle at zero it points straight up. Each joint's origin is straight above the one before, in that one's frame:

| Joint | From the joint before | Turns about | Limits | What it does |
|---|---|---|---|---|
| base | 0.10 m up, from the table | z | ±170° | turns the whole arm round |
| shoulder | 0.20 m | y | ±120° | tips the upper arm forwards and back |
| elbow | 0.35 m (the upper arm) | y | ±150° | bends the arm |
| forearm | 0.15 m | z | ±170° | turns the front half of the forearm about its length |
| wrist | 0.15 m | y | ±120° | bends the hand |
| flange | 0.08 m | z | ±180° | turns the gripper about its length |
| tool | 0.12 m | (fixed) | | the point between the gripper's fingers |

Axes follow the robot convention (lesson 7.4): x forwards, y left, z up. A positive angle turns by the right-hand rule: point your right thumb along the axis, and your fingers curl the positive way. A positive turn about y tips z towards x, so a positive shoulder angle leans the arm forwards.

The **tool point**, also called the **tool centre point**, is the point the arm's software steers: here, the middle of the gap between the gripper's fingers. When this part says where "the tool" is, it means that point.

## Forward kinematics in C++

`arm.hpp` holds the arm: its joints, in the order of the table, and a function that returns every frame.

```cpp file arm.hpp
// The six-joint arm of Part 14: its joints, and forward kinematics.
#pragma once
#include <Eigen/Geometry>
#include <array>
#include <string>
#include <vector>

constexpr double pi = 3.141592653589793;
constexpr double deg = pi / 180.0;

struct Joint {
    std::string name;
    Eigen::Vector3d origin;   // where the joint is, in the frame of the joint before it
    Eigen::Vector3d axis;     // what it turns about, in its own frame
    double lowest, highest;   // its limits, in radians
};

using Angles = std::array<double, 6>;

class Arm {
public:
    Arm()
        : joints_{{{"base",     {0, 0, 0.10}, Eigen::Vector3d::UnitZ(), -170 * deg, 170 * deg},
                   {"shoulder", {0, 0, 0.20}, Eigen::Vector3d::UnitY(), -120 * deg, 120 * deg},
                   {"elbow",    {0, 0, 0.35}, Eigen::Vector3d::UnitY(), -150 * deg, 150 * deg},
                   {"forearm",  {0, 0, 0.15}, Eigen::Vector3d::UnitZ(), -170 * deg, 170 * deg},
                   {"wrist",    {0, 0, 0.15}, Eigen::Vector3d::UnitY(), -120 * deg, 120 * deg},
                   {"flange",   {0, 0, 0.08}, Eigen::Vector3d::UnitZ(), -180 * deg, 180 * deg}}},
          tool_(0, 0, 0.12) {}

    // Every joint's frame, turned by its angle, then the tool's frame: seven in all,
    // each one relative to the base.
    std::vector<Eigen::Isometry3d> frames(const Angles& q) const {
        std::vector<Eigen::Isometry3d> out;
        Eigen::Isometry3d T = Eigen::Isometry3d::Identity();
        for (int i = 0; i < 6; ++i) {
            T = T * Eigen::Translation3d(joints_[i].origin) * Eigen::AngleAxisd(q[i], joints_[i].axis);
            out.push_back(T);
        }
        out.push_back(T * Eigen::Translation3d(tool_));
        return out;
    }
    Eigen::Isometry3d tool(const Angles& q) const { return frames(q).back(); }

    const Joint& joint(int i) const { return joints_[i]; }
    bool within_limits(const Angles& q) const {
        for (int i = 0; i < 6; ++i)
            if (q[i] < joints_[i].lowest || q[i] > joints_[i].highest) return false;
        return true;
    }

private:
    std::array<Joint, 6> joints_;
    Eigen::Vector3d tool_;
};
```

`Eigen::Translation3d(origin) * Eigen::AngleAxisd(q, axis)` is one joint: move to where the joint is, then turn about its axis by its angle. (`AngleAxisd` is lesson 7.6's angle-axis rotation.) Multiplying it onto `T` adds the joint to the chain, so after joint `i`, `T` is where joint `i`'s frame is in the base's frame. Each frame's `translation()` is the joint's position; its `rotation()` says which way its axes point. The order of the multiplication matters, as in lesson 7.3: the first joint is on the left.

```cpp file fk.cpp
// Where every frame of the arm is, for two sets of joint angles.
#include <cstdio>
#include "arm.hpp"

void show(const Arm& arm, const Angles& q) {
    auto F = arm.frames(q);
    for (int i = 0; i < 7; ++i) {
        Eigen::Vector3d p = F[i].translation();
        std::printf("  %-9s (%6.3f, %6.3f, %6.3f)\n", i < 6 ? arm.joint(i).name.c_str() : "tool",
                    p.x(), p.y(), p.z());
    }
    Eigen::Matrix3d R = F[6].rotation();
    std::printf("  tool's x axis (%6.3f, %6.3f, %6.3f)\n", R(0, 0), R(1, 0), R(2, 0));
    std::printf("  tool's z axis (%6.3f, %6.3f, %6.3f)\n", R(0, 2), R(1, 2), R(2, 2));
}

int main() {
    Arm arm;
    std::printf("all joints at zero:\n");
    show(arm, {0, 0, 0, 0, 0, 0});
    std::printf("reaching down to the table:\n");
    show(arm, {30 * deg, 40 * deg, 100 * deg, 0, 40 * deg, 0});
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 fk.cpp -o fk
./fk
```

```output
all joints at zero:
  base      ( 0.000,  0.000,  0.100)
  shoulder  ( 0.000,  0.000,  0.300)
  elbow     ( 0.000,  0.000,  0.650)
  forearm   ( 0.000,  0.000,  0.800)
  wrist     ( 0.000,  0.000,  0.950)
  flange    ( 0.000,  0.000,  1.030)
  tool      ( 0.000,  0.000,  1.150)
  tool's x axis ( 1.000,  0.000,  0.000)
  tool's z axis ( 0.000,  0.000,  1.000)
reaching down to the table:
  base      ( 0.000,  0.000,  0.100)
  shoulder  ( 0.000,  0.000,  0.300)
  elbow     ( 0.195,  0.112,  0.568)
  forearm   ( 0.278,  0.161,  0.453)
  wrist     ( 0.362,  0.209,  0.338)
  flange    ( 0.362,  0.209,  0.258)
  tool      ( 0.362,  0.209,  0.138)
  tool's x axis (-0.866, -0.500, -0.000)
  tool's z axis ( 0.000,  0.000, -1.000)
```

With every joint at zero, the positions just add up the table: the tool is 1.15 m above the table. The second pose leans the arm forwards and bends it, and turns the base by 30°, so everything after the base moves off to the left of the x axis: `(0.362, 0.209)` is 0.418 m out at 30°.

The tool's **rotation** is a 3 by 3 matrix, and its columns are the tool frame's three axes, written in the base frame (lesson 7.2). The z column, `(0, 0, −1)`, says the gripper points straight down: the shoulder (40°), elbow (100°) and wrist (40°) all tip about the same horizontal axis, and 40 + 100 + 40 = 180°, upside down. The x column says which way the fingers' gap is turned: at −150°, the base's 30° plus the half turn the arm made going over.

::: scene arm3d
:::

## The wrist

Look at where the arm's last three axes are. The forearm joint turns about the forearm's length; the wrist joint's axis crosses that line at the wrist; the flange joint turns about the line through the wrist to the tool. All three axes meet at one point, the **wrist centre**. A wrist built like that is called a **spherical wrist**, because the hand can turn every way about that point, as on a ball.

The consequence: the last three joints turn the tool, but cannot move the wrist centre. Only the first three move it.

```cpp file reach.cpp
// What the arm can reach: its wrist, and the table in front of it.
#include <algorithm>
#include <cstdio>
#include "arm.hpp"

int main() {
    Arm arm;

    // 1. The last three joints turn the tool, but do not move the wrist.
    Angles q{30 * deg, 40 * deg, 100 * deg, 0, 40 * deg, 0};
    for (Angles w : {Angles{0, 0, 0}, Angles{90 * deg, -60 * deg, 45 * deg}, Angles{-150 * deg, 100 * deg, 180 * deg}}) {
        q[3] = w[0]; q[4] = w[1]; q[5] = w[2];
        auto F = arm.frames(q);
        Eigen::Vector3d c = F[4].translation(), t = F[6].translation();
        std::printf("wrist joints (%4.0f, %4.0f, %4.0f) deg: wrist (%.3f, %.3f, %.3f)  tool (%6.3f, %6.3f, %6.3f)\n",
                    w[0] / deg, w[1] / deg, w[2] / deg, c.x(), c.y(), c.z(), t.x(), t.y(), t.z());
    }

    // 2. Every shoulder and elbow angle, half a degree apart, with the wrist set so that the
    //    tool points straight down. Where can the tool touch the table top, z = 0?
    double nearest = 1e9, farthest = 0;
    int tried = 0, touching = 0;
    for (double s = -120; s <= 120; s += 0.5)
        for (double e = -150; e <= 150; e += 0.5) {
            Angles a{0, s * deg, e * deg, 0, (180 - s - e) * deg, 0};
            ++tried;
            if (!arm.within_limits(a)) continue;
            Eigen::Vector3d t = arm.tool(a).translation();
            if (std::abs(t.z()) > 0.002) continue;   // within 2 mm of the table
            ++touching;
            nearest = std::min(nearest, t.x());
            farthest = std::max(farthest, t.x());
        }
    std::printf("%d poses tried, %d touch the table pointing down\n", tried, touching);
    std::printf("it can pick from %.3f m to %.3f m in front of its base\n", nearest, farthest);
}
```

```bash run
g++ -std=c++17 -O2 -Wall -Wextra -I /usr/include/eigen3 reach.cpp -o reach
./reach
```

```output
wrist joints (   0,    0,    0) deg: wrist (0.362, 0.209, 0.338)  tool ( 0.473,  0.273,  0.185)
wrist joints (  90,  -60,   45) deg: wrist (0.362, 0.209, 0.338)  tool ( 0.504,  0.091,  0.262)
wrist joints (-150,  100,  180) deg: wrist (0.362, 0.209, 0.338)  tool ( 0.505,  0.178,  0.475)
289081 poses tried, 413 touch the table pointing down
it can pick from 0.143 m to 0.642 m in front of its base
```

The first three lines are part 1: three very different settings of the wrist joints, the tool in three different places, and the wrist centre exactly where it was. Most industrial arms are built this way, because it splits the problem in two: the first three joints place the wrist, and the last three turn the hand. Lesson 14.2 uses this, and so does the formula that solves such arms exactly, which Part 14 does not need.

## The workspace

Part 2 of `reach.cpp` answers a practical question: where on the table can the arm pick something up, gripper pointing straight down? It tries every shoulder and elbow angle half a degree apart with the base at zero, sets the wrist so that the tool points down (shoulder + elbow + wrist = 180°), and keeps the poses within the limits whose tool is within 2 mm of the table top. The nearest and farthest of those are the answer: from 0.143 m to 0.642 m in front of the base. Since the base turns ±170°, that is a ring round the arm, all but a 20° slice behind it, and the 2D view of the demo shades it.

Both ends make sense. Farthest: with the wrist centre 0.20 m above the table (the flange and tool point below it), it is 0.10 m below the shoulder, and the arm reaches it straight, 0.35 + 0.30 = 0.65 m from the shoulder: √(0.65² − 0.10²) = 0.642 m out. Nearest: the elbow's limit of 150° stops the arm folding further, and leaves the wrist at least 0.175 m from the shoulder. Trying the joints like this, called **sampling**, is crude but it is how a workspace is usually mapped: it needs only forward kinematics, and it respects every limit.

## The arm for ROS 2: URDF

ROS 2 describes robots in **URDF**, the Unified Robot Description Format: an XML file that lists links and joints exactly as the table above does. This is the arm:

```xml file arm.urdf
<?xml version="1.0"?>
<!-- The six-joint arm of Part 14. Lengths in metres, angles in radians. -->
<robot name="arm">
  <link name="base_link"/>
  <link name="link1"/>
  <link name="link2"/>
  <link name="link3"/>
  <link name="link4"/>
  <link name="link5"/>
  <link name="link6"/>
  <link name="tool0"/>
  <joint name="base" type="revolute">
    <parent link="base_link"/>
    <child link="link1"/>
    <origin xyz="0 0 0.10"/>
    <axis xyz="0 0 1"/>
    <limit lower="-2.9671" upper="2.9671" effort="20" velocity="2"/>
  </joint>
  <joint name="shoulder" type="revolute">
    <parent link="link1"/>
    <child link="link2"/>
    <origin xyz="0 0 0.20"/>
    <axis xyz="0 1 0"/>
    <limit lower="-2.0944" upper="2.0944" effort="20" velocity="2"/>
  </joint>
  <joint name="elbow" type="revolute">
    <parent link="link2"/>
    <child link="link3"/>
    <origin xyz="0 0 0.35"/>
    <axis xyz="0 1 0"/>
    <limit lower="-2.6180" upper="2.6180" effort="20" velocity="2"/>
  </joint>
  <joint name="forearm" type="revolute">
    <parent link="link3"/>
    <child link="link4"/>
    <origin xyz="0 0 0.15"/>
    <axis xyz="0 0 1"/>
    <limit lower="-2.9671" upper="2.9671" effort="20" velocity="2"/>
  </joint>
  <joint name="wrist" type="revolute">
    <parent link="link4"/>
    <child link="link5"/>
    <origin xyz="0 0 0.15"/>
    <axis xyz="0 1 0"/>
    <limit lower="-2.0944" upper="2.0944" effort="20" velocity="2"/>
  </joint>
  <joint name="flange" type="revolute">
    <parent link="link5"/>
    <child link="link6"/>
    <origin xyz="0 0 0.08"/>
    <axis xyz="0 0 1"/>
    <limit lower="-3.1416" upper="3.1416" effort="20" velocity="2"/>
  </joint>
  <joint name="tool" type="fixed">
    <parent link="link6"/>
    <child link="tool0"/>
    <origin xyz="0 0 0.12"/>
  </joint>
</robot>
```

Each `<joint>` names its parent and child links, its `<origin>` in the parent's frame (an `rpy` for a turn could follow the `xyz`; this arm needs none), its `<axis>`, and its `<limit>`s in radians, with the most torque (`effort`, newton metres) and speed (`velocity`, radians a second) it may use. The `tool` joint is `fixed`: it never moves, but gives the tool point a frame of its own, by convention called `tool0`. The links here are empty. A real URDF gives each one a `<visual>` (a shape or a mesh to draw), a `<collision>` (a simpler shape to check for collisions) and an `<inertial>` (its mass and inertia); lessons 14.4 and 14.5 need those.

ROS 2 comes with a checker:

```bash run ros
source /opt/ros/humble/setup.bash
check_urdf arm.urdf
```

```output
robot name is: arm
---------- Successfully Parsed XML ---------------
root Link: base_link has 1 child(ren)
    child(1):  link1
        child(1):  link2
            child(1):  link3
                child(1):  link4
                    child(1):  link5
                        child(1):  link6
                            child(1):  tool0
```

On a running robot, two nodes turn this file into frames. `joint_state_publisher` (on a real arm, the arm's driver) publishes the joints' angles as `sensor_msgs/msg/JointState` on `/joint_states`. `robot_state_publisher` reads the URDF and the angles, does this lesson's forward kinematics, and publishes every link's frame on `/tf` (the transform tree that RViz and every other node use). `tf2_echo` prints one frame relative to another. Here are all three, with the second pose of `fk.cpp` (in radians: 30° is 0.5235987755982988). The first two run in the background for 12 s; `tf2_echo` prints the frame once a second until it is stopped, so after 4 s `timeout` stops it with the signal Ctrl+C sends (`-s INT`), and `--preserve-status` makes the command count as a success if `tf2_echo` then exits cleanly:

```bash run ros
source /opt/ros/humble/setup.bash
timeout 12 ros2 run robot_state_publisher robot_state_publisher --ros-args -p robot_description:="$(cat arm.urdf)" > /dev/null 2>&1 &
timeout 12 ros2 run joint_state_publisher joint_state_publisher --ros-args -p zeros.base:=0.5235987755982988 -p zeros.shoulder:=0.6981317007977318 -p zeros.elbow:=1.7453292519943295 -p zeros.wrist:=0.6981317007977318 > /dev/null 2>&1 &
sleep 3
timeout --preserve-status -s INT 4 ros2 run tf2_ros tf2_echo base_link tool0 > tf.txt 2>&1
wait
grep -m 1 Translation tf.txt
```

```output
- Translation: [0.362, 0.209, 0.138]
```

The same place as `fk.cpp`'s, to the millimetre. `tf2_echo` also prints the rotation; on this computer its matrix had the columns `(−0.866, −0.500, 0)`, `(−0.500, 0.866, 0)` and `(0, 0, −1)`: `fk.cpp`'s tool axes again.

## Denavit-Hartenberg parameters

Textbooks, datasheets and older code often describe an arm differently: by four numbers for each joint, its **Denavit-Hartenberg** (DH) parameters. Each joint's frame is placed by strict rules (its z axis along the joint's axis, its x axis along the shortest line to the next joint's axis), and then each step from one frame to the next is: turn by θ about z, move d along z, move a along x, turn by α about x. For a revolute joint θ is its angle plus a fixed offset. This arm's DH table:

| Joint | θ | d (m) | a (m) | α |
|---|---|---|---|---|
| base | q1 | 0.30 | 0 | −90° |
| shoulder | q2 − 90° | 0 | 0.35 | 0 |
| elbow | q3 + 90° | 0 | 0 | 90° |
| forearm | q4 | 0.30 | 0 | −90° |
| wrist | q5 | 0 | 0 | 90° |
| flange | q6 | 0.20 | 0 | 0 |

It is compact, 24 numbers for any six-joint arm. The price is that its frames are not the ones you would choose (the shoulder's frame sits at the shoulder, not on the base, and the offsets of 90° come from the rules, not from the arm), and that there are two versions of the rules in use (this is the "standard" one; Craig's textbook uses a "modified" one), so a DH table must say which. URDF lets each frame sit where it is useful. When a datasheet gives a DH table, task 3 shows how to check that you have read it right.

::: warn Common mistakes at this stage
- **Degrees where radians are wanted.** Eigen, URDF and ROS 2 use radians. Convert once, where people type numbers in.
- **Multiplying the chain in the wrong order.** Base first, on the left; each joint's offset before its turn.
- **Assuming another arm's zero pose.** Every arm has its own: some point up at zero, some out sideways. Read its URDF.
- **Forgetting the limits.** A pose that forward kinematics can work out may be one the arm cannot reach: check `within_limits`.
- **Steering the flange instead of the tool point.** The gripper adds 0.12 m here; a pick will miss by that much.
:::

## Tasks

::: task 2 Which joints turn the hand only?
In the demo, set the reaching pose (30, 40, 100, 0, 40, 0) and move one slider at a time, watching the wrist's position in the readout. Which joints move the wrist, and which only turn the hand? Why does the elbow change the tool's direction as well as the wrist's place?

::: solution
Base, shoulder and elbow move the wrist; forearm, wrist and flange leave it exactly where it is and only turn the hand (and move the tool point round the wrist centre, 0.20 m away). The elbow tips everything after it, the hand included, so it changes the tool's direction too: that is why the wrist angle had to be 180° minus the shoulder and the elbow to keep the gripper pointing down.
:::
:::

::: task 2 A longer forearm
Make the forearm 5 cm longer: the forearm joint's origin becomes `{0, 0, 0.20}`. Run `reach.cpp` again. How much further can the arm pick from, and why does the nearest point move too?

::: solution
`it can pick from 0.150 m to 0.693 m in front of its base`. The farthest grows by about the 5 cm added (0.70 m of arm from the shoulder, so √(0.70² − 0.10²) = 0.693). The nearest grows a little, from 0.143 m: with links of 0.35 and 0.35 m, folding the elbow to its 150° limit leaves the wrist a little further from the shoulder than with 0.35 and 0.30. A longer arm reaches further but cannot fold as close.
:::
:::

::: task 3 Check a DH table
Write `dh_tool(q)`, which works out the tool's frame from the DH table above: for each row, `AngleAxisd(q[i] + offset, UnitZ()) * Translation3d(a, 0, d) * AngleAxisd(alpha, UnitX())`, multiplied onto the frame so far. Compare it with `Arm::tool` over many different angles.

::: solution
```cpp
struct DH { double theta_offset, d, a, alpha; };

Eigen::Isometry3d dh_tool(const Angles& q) {
    const DH table[6] = {{0, 0.30, 0, -90 * deg},
                         {-90 * deg, 0, 0.35, 0},
                         {90 * deg, 0, 0, 90 * deg},
                         {0, 0.30, 0, -90 * deg},
                         {0, 0, 0, 90 * deg},
                         {0, 0.20, 0, 0}};
    Eigen::Isometry3d T = Eigen::Isometry3d::Identity();
    for (int i = 0; i < 6; ++i) {
        const DH& r = table[i];
        T = T * Eigen::AngleAxisd(q[i] + r.theta_offset, Eigen::Vector3d::UnitZ())
              * Eigen::Translation3d(r.a, 0, r.d)
              * Eigen::AngleAxisd(r.alpha, Eigen::Vector3d::UnitX());
    }
    return T;
}
```

(The move along z and the move along x can be one `Translation3d(a, 0, d)`: two moves in a row add up whichever comes first.) Over 1000 sets of angles between −2 and 2 radians, the largest difference between any entry of the two 4 by 4 matrices was 5.8 × 10⁻¹⁶: rounding only. The two descriptions are the same arm, and even the tool's frame comes out the same, because the table's last row was chosen to make it so.
:::
:::

::: task 3 Picking at an angle
Some things are easier to grip from the side. Change `reach.cpp` so that the tool points 45° below the horizontal, forwards, instead of straight down: the wrist is then set to 135° minus the shoulder and the elbow. Where can it pick now?

::: solution
`it can pick from 0.211 m to 0.772 m in front of its base`. Tilted forwards, the gripper reaches out beyond the wrist instead of hanging straight down below it. The far edge moves out by 0.13 m (the tool point is 0.20 m from the wrist centre, and 0.20 × sin 45° = 0.14 m of that now points forwards); the near edge moves out by 0.07 m. An arm that points its gripper forwards picks further away, and cannot pick as close to itself.
:::
:::

## Check yourself

::: check
Q: Why does an arm need six joints to place and turn its gripper freely?
* A pose has six numbers, three for the place and three for the turn, and each joint changes one
- Because motors come in sixes
- Five would do, with a longer arm
Why: Fewer joints leave some poses out of reach, however long the arm.

Q: One joint of a URDF says `<origin xyz="0 0 0.35"/>` and `<axis xyz="0 1 0"/>`. What does that mean?
* The joint is 0.35 m along its parent's z axis, and turns about its own y axis
- The joint is 0.35 m long and points along y
- The child link is 0.35 m from the base
Why: The origin is in the parent's frame; the axis in the joint's own.

Q: In the frame `fk.cpp` printed for the tool, what does the rotation matrix's third column say?
* Which way the tool's z axis points, in the base frame: where the gripper points
- How far the tool is from the base
- The third joint's angle
Why: A rotation matrix's columns are the turned frame's axes (lesson 7.2).

Q: What is special about a spherical wrist?
* Its three axes meet at one point, so the last three joints turn the hand without moving the wrist
- It can turn all the way round
- It is round
Why: Placing the wrist and turning the hand become separate problems.

Q: What does `robot_state_publisher` do?
* Reads the URDF and the joint angles, works out every link's frame, and publishes them on `/tf`
- Moves the robot's joints
- Checks the URDF for mistakes
Why: Forward kinematics as a ROS 2 node.
:::

## Key terms

| Term | Meaning |
|---|---|
| Pose | Where something is and which way it is turned: six numbers in 3D. |
| Degree of freedom | One number a mechanism can change; each joint gives one. |
| Redundant arm | One with more joints than its task needs, such as seven for a 3D pose. |
| Revolute joint | A joint that turns. |
| Prismatic joint | A joint that slides. |
| Parent and child link | The links on the base side and the far side of a joint. |
| Forward kinematics | Working out where every part of the arm is from its joint angles. |
| Tool centre point | The point on the tool that the arm's software steers. |
| Spherical wrist | A wrist whose three axes meet at one point, the wrist centre. |
| Workspace | Everything the tool can reach; found here by sampling the joints. |
| URDF | The XML format ROS 2 uses to describe a robot's links and joints. |
| robot_state_publisher | The ROS 2 node that publishes every link's frame from the URDF and the joint angles. |
| Denavit-Hartenberg parameters | Four numbers per joint (θ, d, a, α) that describe an arm by fixed rules. |
