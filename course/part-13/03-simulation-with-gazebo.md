title: Simulation with Gazebo
minutes: 85
robot: Every simulation in this course so far moved the robot by its equations: speed times time, the bicycle model, lesson 13.2's `World`. The robot did exactly what it was told, because nothing else was there. A real rover has mass, so it cannot stop at once; its wheels grip the floor, or do not; its lidar sees the walls because light bounces off them. A physics simulator puts all of that back in, so code can meet those problems on a laptop, before it meets them on a robot. This lesson builds the office of Part 12 as a world for Gazebo, the simulator that goes with ROS 2, puts a rover with a lidar in it, and drives a square. Then it compares where the rover's wheels say it went with where the simulator says it really is.
can:
  - say what a physics simulator adds to the simulations of earlier parts, and what it still leaves out
  - write a world and a robot in SDF: links, joints, mass and inertia, collision and visual shapes, plugins, sensors
  - generate a world file from a map with a C++ program
  - run Gazebo without a window, list and read its topics, and drive a robot in it from C++ with gz-transport
  - step simulated time exactly, and explain simulated time, the real time factor and use_sim_time
  - say how ROS 2 nodes connect to Gazebo
---

## Before you start

::: check
Q: In lesson 13.2, why did the ROS 2 run stop the robot a centimetre or two differently each time, when the plain program always stopped it at 0.39 m?
* The nodes ran on their own timers, so each acted on data up to a tick old
- The lidar was noisy
- colcon builds differently each time
Why: Timing. This lesson runs Gazebo one exact step at a time, so its results are the same every run.

Q: Lesson 8.1 worked out a differential drive's pose from its wheels. What is that estimate called, and what makes it go wrong?
* Odometry; wheel slip, and small errors that add up
- SLAM; noisy lidar
- A Kalman filter; a bad model
Why: Lesson 11.1 watched odometry drift. Here the simulator knows the true pose too, so the two can be compared.
:::

## What a physics simulator adds

| | Lessons 8 to 13.2 | A physics simulator |
|---|---|---|
| Motion | the pose moves by the commanded speed | forces turn the wheels; the wheels push on the floor; the body has mass and inertia |
| Stopping | at once, or with a limit we wrote | the motors' limits, and whatever the grip on the floor allows |
| Contact | a test: is the point inside a wall? | bodies collide, push, slide and bounce |
| Sensors | a ray cast we wrote, against the map | the lidar and cameras are drawn from the same 3D world, by graphics code |
| Time | a loop variable | simulated time, which can run faster or slower than real time, or be paused |

What it still leaves out is just as important. The floor is perfectly flat, friction is a single number, motors do not heat up, the battery never sags, and the sensors are as noisy as you tell them to be, which by default is not at all. A robot that works in simulation has passed a useful test, not the real one. Roboticists call the difference the **sim-to-real gap**.

**Gazebo** is the simulator most used with ROS 2. It is made of libraries (physics, rendering, sensors, transport, a file format) with two programs on top: a **server** that runs the simulation, and a **GUI** that shows it and lets you click around. The version here is Gazebo **Harmonic** (`gz sim` version 8). Older tutorials use "Gazebo Classic" (versions up to 11, retired in January 2025) or "Ignition"; the commands differ, but the ideas are the same.

## Worlds and models in SDF

Gazebo reads worlds and robots in **SDF**, the Simulation Description Format: XML that describes things as **links** (rigid bodies) joined by **joints**.

A link has:

- a **pose**, relative to its model, as x y z roll pitch yaw (lesson 7.4's angles);
- an **inertial**: its mass and its **inertia**, how hard it is to turn about each axis. A box of mass m and sides a, b, c has ixx = m(b² + c²)/12, and the same with the sides swapped for the other two; a solid cylinder about its axis has mr²/2;
- **collision** shapes, which the physics uses, and **visual** shapes, which are drawn. They are often the same simple shape. A detailed robot looks detailed and collides as a few boxes, because colliding detailed shapes is slow.

A joint joins a parent link to a child: `revolute` turns about an axis (a wheel), `prismatic` slides along one (a lift), `fixed` does not move at all. **Plugins** add behaviour: physics, a differential drive controller, a sensor's processing. ROS 2 describes robots in **URDF**, an older format with the same ideas (lesson 13.6 names it again); Gazebo converts URDF to SDF when it loads one.

### The office, from the map

The office of Part 12 is a map of 0.25 m cells. Writing its walls into SDF by hand would be slow, and wrong the first time the map changes. A program does it. One box per wall cell would be 245 boxes; this one first joins wall cells into runs along each row, then joins identical runs in the rows below, and turns each rectangle into an SDF link with a collision box and a visual box, 0.5 m high:

```cpp file world.cpp
#include <cstdio>
#include <string>
#include <vector>

// A wall block: columns c0..c1-1 and rows r0..r1-1 of the map, all wall.
struct Block {
    int c0, c1, r0, r1;
};

// Covers the map's walls with as few rectangles as this simple method finds: first the runs of wall
// along each row, then runs that are the same in the rows below are joined to them.
std::vector<Block> wall_blocks(const std::vector<std::string>& map) {
    std::vector<Block> done, open;   // open: blocks that may still grow downwards
    for (int r = 0; r < static_cast<int>(map.size()); ++r) {
        std::vector<Block> runs;
        const std::string& row = map[r];
        for (int c = 0; c < static_cast<int>(row.size());) {
            if (row[c] != '#') { ++c; continue; }
            int start = c;
            while (c < static_cast<int>(row.size()) && row[c] == '#') ++c;
            runs.push_back({start, c, r, r + 1});
        }
        std::vector<Block> next;
        for (Block& run : runs) {
            bool joined = false;
            for (Block& b : open) {
                if (b.c0 == run.c0 && b.c1 == run.c1 && b.r1 == r) {
                    b.r1 = r + 1;
                    next.push_back(b);
                    b.c0 = -1;   // moved on to next
                    joined = true;
                    break;
                }
            }
            if (!joined) next.push_back(run);
        }
        for (const Block& b : open) if (b.c0 >= 0) done.push_back(b);
        open = next;
    }
    for (const Block& b : open) done.push_back(b);
    return done;
}

// One block as SDF: a box for collisions and the same box to be seen. The map's top row is the
// largest y, as in lesson 12.1.
std::string sdf_box(const Block& b, int index, int rows, double cell, double height) {
    double sx = (b.c1 - b.c0) * cell, sy = (b.r1 - b.r0) * cell;
    double x = b.c0 * cell + sx / 2, y = (rows - b.r1) * cell + sy / 2;
    char buf[1024];
    std::snprintf(buf, sizeof buf,
        "      <link name=\"wall_%d\">\n"
        "        <pose>%.3f %.3f %.3f 0 0 0</pose>\n"
        "        <collision name=\"c\"><geometry><box><size>%.3f %.3f %.3f</size></box></geometry></collision>\n"
        "        <visual name=\"v\"><geometry><box><size>%.3f %.3f %.3f</size></box></geometry></visual>\n"
        "      </link>\n",
        index, x, y, height / 2, sx, sy, height, sx, sy, height);
    return buf;
}

int main(int argc, char**) {
    const std::vector<std::string> office{
        "########################################",
        "#............#............#............#",
        "#............#.........................#",
        "#............#.........................#",
        "#............#.........................#",
        "#............#............#............#",
        "#............#.#########..#............#",
        "#............#............#............#",
        "#............#............#............#",
        "#####...##########....#########..#######",
        "#......................................#",
        "#.....................##...............#",
        "#.....................##...............#",
        "#......................................#",
        "########....################...#########",
        "#...................#..................#",
        "#...................#..................#",
        "#...................#....#########.....#",
        "#...................#....#########.....#",
        "#...................#....#########.....#",
        "#...................#..................#",
        "#...................#..................#",
        "#...................#..................#",
        "########################################",
    };
    const double cell = 0.25, height = 0.5;
    std::vector<Block> blocks = wall_blocks(office);
    int cells = 0;
    for (const std::string& row : office) for (char ch : row) cells += ch == '#';
    int covered = 0;
    for (const Block& b : blocks) covered += (b.c1 - b.c0) * (b.r1 - b.r0);

    bool whole = argc > 1;   // any argument: print the whole world file
    if (!whole) {
        std::printf("%d wall cells, covered by %d boxes (%d cells)\n\n", cells, static_cast<int>(blocks.size()), covered);
        std::printf("the first two, as SDF:\n%s%s", sdf_box(blocks[0], 0, 24, cell, height).c_str(),
                    sdf_box(blocks[1], 1, 24, cell, height).c_str());
        return 0;
    }
    std::printf("<?xml version=\"1.0\"?>\n<sdf version=\"1.9\">\n  <world name=\"office\">\n");
    std::printf("    <physics name=\"1ms\" type=\"ignored\">\n"
                "      <max_step_size>0.001</max_step_size>\n      <real_time_factor>1.0</real_time_factor>\n"
                "    </physics>\n");
    std::printf("    <plugin filename=\"gz-sim-physics-system\" name=\"gz::sim::systems::Physics\"/>\n"
                "    <plugin filename=\"gz-sim-user-commands-system\" name=\"gz::sim::systems::UserCommands\"/>\n"
                "    <plugin filename=\"gz-sim-scene-broadcaster-system\" name=\"gz::sim::systems::SceneBroadcaster\"/>\n"
                "    <plugin filename=\"gz-sim-sensors-system\" name=\"gz::sim::systems::Sensors\">\n"
                "      <render_engine>ogre2</render_engine>\n    </plugin>\n");
    std::printf("    <light type=\"directional\" name=\"sun\">\n      <direction>-0.5 0.3 -0.9</direction>\n    </light>\n");
    std::printf("    <model name=\"ground\">\n      <static>true</static>\n      <link name=\"floor\">\n"
                "        <collision name=\"c\"><geometry><plane><normal>0 0 1</normal><size>20 20</size></plane></geometry></collision>\n"
                "        <visual name=\"v\"><geometry><plane><normal>0 0 1</normal><size>20 20</size></plane></geometry></visual>\n"
                "      </link>\n    </model>\n");
    std::printf("    <include>\n      <uri>rover.sdf</uri>\n    </include>\n");
    std::printf("    <model name=\"walls\">\n      <static>true</static>\n");
    for (std::size_t i = 0; i < blocks.size(); ++i) std::printf("%s", sdf_box(blocks[i], static_cast<int>(i), 24, cell, height).c_str());
    std::printf("    </model>\n  </world>\n</sdf>\n");
}
```

Without an argument it says what it found and prints the first two boxes; with one, it prints the whole world file:

```bash run
g++ -std=c++17 -o world world.cpp
./world
```

```output
245 wall cells, covered by 22 boxes (245 cells)

the first two, as SDF:
      <link name="wall_0">
        <pose>5.000 5.875 0.250 0 0 0</pose>
        <collision name="c"><geometry><box><size>10.000 0.250 0.500</size></box></geometry></collision>
        <visual name="v"><geometry><box><size>10.000 0.250 0.500</size></box></geometry></visual>
      </link>
      <link name="wall_1">
        <pose>6.625 5.625 0.250 0 0 0</pose>
        <collision name="c"><geometry><box><size>0.250 0.250 0.500</size></box></geometry></collision>
        <visual name="v"><geometry><box><size>0.250 0.250 0.500</size></box></geometry></visual>
      </link>
```

22 boxes cover the 245 wall cells exactly, with no gaps and no overlaps. The first is the whole top wall; the second is a single cell, the end of the wall between the two rooms at the top right, above the opening that joins them. The map's top row is the largest y, as in lesson 12.1, so the y of a box is counted from the bottom.

The whole world file also sets the physics step (1 ms), loads Gazebo's world plugins (physics; user commands, which let programs move and create things; the scene broadcaster, which tells the GUI what to draw; sensors, which render the lidar with the `ogre2` graphics engine), adds a sun, a ground plane, and the rover, read from its own file.

### The rover

```xml file rover.sdf
<?xml version="1.0"?>
<sdf version="1.9">
  <model name="rover">
    <pose>1.0 0.8 0 0 0 0</pose>
    <link name="chassis">
      <pose>0 0 0.12 0 0 0</pose>
      <inertial>
        <mass>8.0</mass>
        <inertia><ixx>0.0696</ixx><iyy>0.1763</iyy><izz>0.2267</izz></inertia>
      </inertial>
      <collision name="c"><geometry><box><size>0.5 0.3 0.12</size></box></geometry></collision>
      <visual name="v"><geometry><box><size>0.5 0.3 0.12</size></box></geometry></visual>
      <sensor name="lidar" type="gpu_lidar">
        <pose>0.1 0 0.1 0 0 0</pose>
        <topic>/scan</topic>
        <update_rate>10</update_rate>
        <lidar>
          <scan><horizontal><samples>360</samples><resolution>1</resolution><min_angle>-3.14159</min_angle><max_angle>3.14159</max_angle></horizontal></scan>
          <range><min>0.12</min><max>8.0</max><resolution>0.01</resolution></range>
        </lidar>
      </sensor>
    </link>
    <link name="left_wheel">
      <pose>0 0.2 0.1 -1.5708 0 0</pose>
      <inertial>
        <mass>0.5</mass>
        <inertia><ixx>0.0014</ixx><iyy>0.0014</iyy><izz>0.0025</izz></inertia>
      </inertial>
      <collision name="c"><geometry><cylinder><radius>0.1</radius><length>0.05</length></cylinder></geometry></collision>
      <visual name="v"><geometry><cylinder><radius>0.1</radius><length>0.05</length></cylinder></geometry></visual>
    </link>
    <link name="right_wheel">
      <pose>0 -0.2 0.1 -1.5708 0 0</pose>
      <inertial>
        <mass>0.5</mass>
        <inertia><ixx>0.0014</ixx><iyy>0.0014</iyy><izz>0.0025</izz></inertia>
      </inertial>
      <collision name="c"><geometry><cylinder><radius>0.1</radius><length>0.05</length></cylinder></geometry></collision>
      <visual name="v"><geometry><cylinder><radius>0.1</radius><length>0.05</length></cylinder></geometry></visual>
    </link>
    <link name="caster_front">
      <pose>0.2 0 0.03 0 0 0</pose>
      <inertial><mass>0.1</mass><inertia><ixx>0.00004</ixx><iyy>0.00004</iyy><izz>0.00004</izz></inertia></inertial>
      <collision name="c">
        <geometry><sphere><radius>0.03</radius></sphere></geometry>
        <surface><friction><ode><mu>0</mu><mu2>0</mu2></ode></friction></surface>
      </collision>
      <visual name="v"><geometry><sphere><radius>0.03</radius></sphere></geometry></visual>
    </link>
    <link name="caster_back">
      <pose>-0.2 0 0.03 0 0 0</pose>
      <inertial><mass>0.1</mass><inertia><ixx>0.00004</ixx><iyy>0.00004</iyy><izz>0.00004</izz></inertia></inertial>
      <collision name="c">
        <geometry><sphere><radius>0.03</radius></sphere></geometry>
        <surface><friction><ode><mu>0</mu><mu2>0</mu2></ode></friction></surface>
      </collision>
      <visual name="v"><geometry><sphere><radius>0.03</radius></sphere></geometry></visual>
    </link>
    <joint name="left_wheel_joint" type="revolute">
      <parent>chassis</parent><child>left_wheel</child>
      <axis><xyz>0 0 1</xyz><limit><lower>-1e16</lower><upper>1e16</upper></limit></axis>
    </joint>
    <joint name="right_wheel_joint" type="revolute">
      <parent>chassis</parent><child>right_wheel</child>
      <axis><xyz>0 0 1</xyz><limit><lower>-1e16</lower><upper>1e16</upper></limit></axis>
    </joint>
    <joint name="caster_front_joint" type="fixed"><parent>chassis</parent><child>caster_front</child></joint>
    <joint name="caster_back_joint" type="fixed"><parent>chassis</parent><child>caster_back</child></joint>
    <plugin filename="gz-sim-diff-drive-system" name="gz::sim::systems::DiffDrive">
      <left_joint>left_wheel_joint</left_joint>
      <right_joint>right_wheel_joint</right_joint>
      <wheel_separation>0.4</wheel_separation>
      <wheel_radius>0.1</wheel_radius>
      <topic>/cmd_vel</topic>
      <odom_topic>/odom</odom_topic>
      <odom_publish_frequency>1000</odom_publish_frequency>
      <max_linear_acceleration>1.0</max_linear_acceleration>
      <max_angular_acceleration>3.0</max_angular_acceleration>
      <min_linear_acceleration>-1.0</min_linear_acceleration>
      <min_angular_acceleration>-3.0</min_angular_acceleration>
    </plugin>
    <plugin filename="gz-sim-pose-publisher-system" name="gz::sim::systems::PosePublisher">
      <publish_link_pose>false</publish_link_pose>
      <publish_model_pose>true</publish_model_pose>
      <use_pose_vector_msg>false</use_pose_vector_msg>
      <update_frequency>1000</update_frequency>
    </plugin>
  </model>
</sdf>
```

The rover is lesson 6.7's in shape: a body 0.5 by 0.3 m and 8 kg, two driven wheels of radius 0.1 m, 0.4 m apart, and a ball caster front and back with no friction (`mu` 0), so they slide in any direction as a real caster rolls. The wheels' cylinders are turned by −90° about x so their axes point sideways, and each is joined to the body by a revolute joint about that axis, with limits so large they mean "none".

Two plugins drive and report:

- **DiffDrive** subscribes to `/cmd_vel` (a speed and a turning rate, as in ROS 2), works out each wheel's speed (lesson 8.1, backwards), and turns the joints. It limits acceleration and deceleration to 1 m/s² and 3 rad/s², as lesson 12.6's robot did. It also publishes **odometry** on `/odom`: the pose worked out from how far each wheel has turned, starting from (0, 0) where the rover started, a thousand times a simulated second.
- **PosePublisher** publishes where the simulator has the rover, its **true pose**, on `/model/rover/pose`. A real robot has no such thing. In simulation it is the answer sheet.

The lidar is a `gpu_lidar` sensor on the body: 360 beams all round, 0.12 to 8 m, ten scans a second, published on `/scan`. It works by drawing the world from the sensor's point of view and reading the depth of each pixel, with the same graphics code that draws the GUI.

Gazebo checks a file before it runs it:

```bash run gz
g++ -std=c++17 -o world world.cpp
./world all > office.sdf
gz sdf -k office.sdf
```

```output
Valid.
```

## Running Gazebo

`gz sim office.sdf` opens the GUI with the world in it, paused; the play button starts it. On a robot, on a server, or here, there is no screen, and the server runs alone:

```text
gz sim -s -r office.sdf                       the server only (-s), running at once (-r)
gz sim -s --headless-rendering office.sdf     the same, paused, able to render sensors without a screen
```

Like ROS 2, Gazebo is a set of programs that talk by topics, with its own transport library, **gz-transport**, and its own messages (`gz.msgs.Twist`, `gz.msgs.LaserScan`, ...). The `gz topic` command does what `ros2 topic` does:

```text
gz topic -l                                   list the topics
gz topic -e -t /odom                          print each message on /odom
gz topic -t /cmd_vel -m gz.msgs.Twist -p 'linear: {x: 0.5}'      publish one message
```

The last line would make the rover drive off at 0.5 m/s, and keep going until it hit a wall, because the DiffDrive plugin keeps doing what it was last told. (Lesson 13.4 is about what should stop it.)

### Simulated time

Gazebo keeps its own clock, **simulated time**, which moves forward by one physics step (here 1 ms) each time the physics runs. Run freely, the server tries to keep simulated time in step with real time; the **real time factor** says how well it manages: 1.0 is real time, 0.5 means a simulated second takes two real ones, because the computer is too slow for the world. That matters for code under test. A controller that runs on the computer's clock, like lesson 13.2's timers, sees the robot move half as fast as it expects whenever the factor drops.

ROS 2 nodes deal with this with the parameter every node has, `use_sim_time`. Set it to true and the node's clock (`now()`, its timers) follows the simulator's time, published on the topic `/clock`, rather than the computer's. Everything then happens at the right simulated moment, however fast or slow the simulation runs.

For a lesson whose output must be the same every run, this program goes further: it keeps the simulation **paused**, and steps it a given number of physics steps at a time, through the world's `control` service. Nothing happens between steps, however long the program takes over its part.

## Driving it from C++

The program below talks to Gazebo with gz-transport. It subscribes to the odometry, the true pose and the scan; it publishes speed commands; and it calls the world's control service to step the physics. It drives a square: 2 s at 0.5 m/s, then a quarter turn at 1 rad/s for π/2 s, four times. With no limits that would be a square of 1 m sides.

```cpp file drive.cpp
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstdio>
#include <cstring>
#include <mutex>
#include <thread>

#include <gz/msgs/boolean.pb.h>
#include <gz/msgs/laserscan.pb.h>
#include <gz/msgs/odometry.pb.h>
#include <gz/msgs/pose.pb.h>
#include <gz/msgs/twist.pb.h>
#include <gz/msgs/world_control.pb.h>
#include <gz/transport/Node.hh>

const double pi = 3.14159265358979323846;

// What the simulator last said. Messages arrive on gz-transport's own threads, so a mutex guards
// it (lesson 6.5), and a condition variable lets the main thread wait for news.
struct Latest {
    std::mutex m;
    std::condition_variable changed;
    double odom_t = -1, odom_x = 0, odom_y = 0, odom_yaw = 0;   // from the wheels
    double true_x = 0, true_y = 0, true_yaw = 0;                // where the simulator has it
    gz::msgs::LaserScan scan;
};

double yaw_of(const gz::msgs::Quaternion& q) {
    return std::atan2(2 * (q.w() * q.z() + q.x() * q.y()), 1 - 2 * (q.y() * q.y() + q.z() * q.z()));
}

double degrees(double rad) { return std::remainder(rad, 2 * pi) * 180 / pi; }

int main(int argc, char** argv) {
    bool trace = argc > 1 && std::strcmp(argv[1], "trace") == 0;   // print the true path as it goes
    gz::transport::Node node;
    Latest latest;

    auto cmd = node.Advertise<gz::msgs::Twist>("/cmd_vel");
    node.Subscribe<gz::msgs::Odometry>("/odom", [&](const gz::msgs::Odometry& o) {
        std::lock_guard<std::mutex> lock(latest.m);
        latest.odom_t = o.header().stamp().sec() + o.header().stamp().nsec() * 1e-9;
        latest.odom_x = o.pose().position().x();
        latest.odom_y = o.pose().position().y();
        latest.odom_yaw = yaw_of(o.pose().orientation());
        latest.changed.notify_all();
    });
    node.Subscribe<gz::msgs::Pose>("/model/rover/pose", [&](const gz::msgs::Pose& p) {
        std::lock_guard<std::mutex> lock(latest.m);
        latest.true_x = p.position().x();
        latest.true_y = p.position().y();
        latest.true_yaw = yaw_of(p.orientation());
    });
    node.Subscribe<gz::msgs::LaserScan>("/scan", [&](const gz::msgs::LaserScan& s) {
        std::lock_guard<std::mutex> lock(latest.m);
        latest.scan = s;
    });
    std::this_thread::sleep_for(std::chrono::seconds(1));   // let the simulator find us

    double sim_t = 0.0;
    // Runs the paused simulator for `steps` physics steps of 1 ms, and waits until it has.
    auto run = [&](long steps) {
        gz::msgs::WorldControl step;
        step.set_pause(true);
        step.set_multi_step(static_cast<unsigned>(steps));
        gz::msgs::Boolean ok;
        bool result = false;
        node.Request("/world/office/control", step, 5000, ok, result);
        sim_t += steps * 0.001;
        std::unique_lock<std::mutex> lock(latest.m);
        latest.changed.wait(lock, [&] { return latest.odom_t >= sim_t - 1e-6; });
    };
    // Asks for a speed and a turning rate, then lets `seconds` of simulated time pass.
    auto drive = [&](double v, double w, double seconds) {
        gz::msgs::Twist t;
        t.mutable_linear()->set_x(v);
        t.mutable_angular()->set_z(w);
        cmd.Publish(t);
        std::this_thread::sleep_for(std::chrono::milliseconds(200));   // wall time; the simulation is paused
        long steps = std::lround(seconds * 1000);
        while (steps > 0) {   // a tenth of a second at a time, to trace the path
            long now = steps < 100 ? steps : 100;
            run(now);
            steps -= now;
            if (trace) {
                std::this_thread::sleep_for(std::chrono::milliseconds(50));
                std::lock_guard<std::mutex> lock(latest.m);
                std::printf("%.3f %.4f %.4f %.4f\n", sim_t, latest.true_x, latest.true_y, latest.true_yaw);
            }
        }
    };
    auto show = [&] {
        if (trace) return;
        std::this_thread::sleep_for(std::chrono::milliseconds(300));   // let the last true pose arrive
        std::lock_guard<std::mutex> lock(latest.m);
        std::printf("%6.1f   %8.3f %6.3f %7.1f   %8.3f %6.3f %7.1f\n", sim_t, latest.odom_x, latest.odom_y,
                    degrees(latest.odom_yaw), latest.true_x, latest.true_y, degrees(latest.true_yaw));
    };
    // The lidar's readings straight ahead, to the left, to the right and behind.
    auto look = [&](const char* when) {
        if (trace) return;
        std::lock_guard<std::mutex> lock(latest.m);
        const gz::msgs::LaserScan& s = latest.scan;
        auto at = [&](double deg) {
            int i = static_cast<int>(std::lround((deg * pi / 180 - s.angle_min()) / s.angle_step()));
            return s.ranges(i);
        };
        std::printf("lidar %s: ahead %.2f, left %.2f, right %.2f, behind %.2f (%d beams)\n", when, at(0), at(90),
                    at(-90), at(179), s.ranges_size());
    };

    if (!trace) std::printf("  sim t   odometry: x      y heading      true: x      y heading\n");
    drive(0.0, 0.0, 0.1);
    show();
    look("at the start");
    for (int side = 0; side < 4; ++side) {
        drive(0.5, 0.0, 2.0);       // 1 m, if it could start and stop at once
        show();
        drive(0.0, 1.0, pi / 2);    // a quarter turn, if it could
        show();
    }
    drive(0.0, 0.0, 1.0);
    show();
    look("at the end");
}
```

Messages arrive on gz-transport's own threads, while `main` waits for them, so the latest values are kept behind a mutex, with a condition variable to wait on (lessons 6.4 and 6.5). The program asks for 1 s of real time at the start to let discovery happen, as ROS 2 needs, and 200 ms after each command, so that the command reaches the plugin before the simulation moves; the simulation is paused all the while, so the waits change nothing in it. Then it builds the world, starts the server, and runs:

```bash run gz
g++ -std=c++17 -o world world.cpp
./world all > office.sdf
g++ -std=c++17 -o drive drive.cpp $(pkg-config --cflags --libs gz-transport13 gz-msgs10)
timeout -s INT 60 gz sim -s --headless-rendering office.sdf > server.txt 2>&1 &
sleep 8
./drive
```

```output
  sim t   odometry: x      y heading      true: x      y heading
   0.1     -0.000  0.000    -0.0      1.000  0.800    -0.0
lidar at the start: ahead 3.90, left 1.45, right 0.55, behind 0.85 (360 beams)
   2.1      0.875 -0.000    -0.0      1.875  0.800    -0.0
   3.7      0.999  0.008    80.4      2.024  0.828    80.4
   5.7      1.001  0.882    90.0      2.026  1.707    90.0
   7.2      0.993  1.007   170.4      1.997  1.857   170.4
   9.2      0.118  1.008  -180.0      1.118  1.858  -180.0
  10.8     -0.006  1.001   -99.5      0.969  1.830   -99.5
  12.8     -0.007  0.126   -90.0      0.968  0.951   -90.0
  14.4      0.000  0.001    -9.5      0.996  0.801    -9.5
  15.4      0.000  0.001     0.0      1.000  0.801     0.0
lidar at the end: ahead 3.90, left 1.45, right 0.55, behind 0.85 (360 beams)
```

(`pkg-config` gives the compiler the flags for Gazebo's libraries; a CMake project would use `find_package(gz-transport13)` instead. `-0.000` is a very small negative number, printed to three places.)

Read it as a story:

- **The lidar** sees 3.90 m ahead, 1.45 m to the left, 0.55 m to the right, 0.85 m behind. The rover's lidar is at (1.1, 0.8); the map's walls are at x = 5.0, y = 2.25, y = 0.25 and x = 0.25. The rendered scan agrees with the map to the centimetre.
- **The first side**: the wheels say 0.875 m, not 1 m. The rover spent 0.5 s reaching 0.5 m/s (at 1 m/s²), covering 0.125 m instead of 0.25, then 1.5 s at full speed.
- **The first turn**: 80.4°, not 90°. Turning up to 1 rad/s at 3 rad/s² took a third of a second. But the rover also slowed from 0.5 m/s to 0 while it started turning, so it went 0.124 m further and curved a little: y is 0.008 at the corner.
- **The second side** ends at 90.0°: the turn finished slowing down while the rover drove on.
- **At the end** the rover is back at (1.000, 0.801), heading 0.0°, and the lidar reads exactly what it read at the start. The limits ramp up and down symmetrically, so what each ramp loses the next gives back.
- **Odometry against the truth**: add the start, (1.0, 0.8), to the odometry and compare. The two agree on the heading throughout, but not on the position. At the first corner the true x is 2.024 against the wheels' 1.999: as the rover braked, its body ran on 2.5 cm further than its wheels turned. That is slip, which the wheels cannot see. The gap grows to 5.0 cm by the third corner (true y 1.858 against 1.808), and on the way back the same happens the other way, so at the end the errors have cancelled.

## The ideal rover, for comparison

The rover with no physics at all, lesson 8.1's equations with lesson 12.6's limits, stepped every millisecond:

```cpp run
#include <algorithm>
#include <cmath>
#include <cstdio>

const double pi = 3.14159265358979323846;

// The rover as lessons 8.1 and 12.6 drew it: a speed and a turning rate, each changed by at most
// its limit each step, and the pose moved by them. No mass, no wheels, no ground: nothing can slip.
struct Rover {
    double x = 0, y = 0, heading = 0;   // m, m, rad, from where it started
    double v = 0, w = 0;                // what it is doing now
    double accel = 1.0, decel = 1.0;              // m/s^2, speeding up and slowing down
    double turn_accel = 3.0, turn_decel = 3.0;    // rad/s^2
    double v_cmd = 0, w_cmd = 0;        // the command it is working towards

    // One physics step. Like Gazebo's DiffDrive, it acts on the command it had at the start of the
    // step, so a new command takes effect one step after it arrives.
    void step(double new_v, double new_w, double dt) {
        v = std::clamp(v_cmd, v - decel * dt, v + accel * dt);
        w = std::clamp(w_cmd, w - turn_decel * dt, w + turn_accel * dt);
        v_cmd = new_v;
        w_cmd = new_w;
        x += v * std::cos(heading) * dt;
        y += v * std::sin(heading) * dt;
        heading += w * dt;
    }
};

int main() {
    Rover r;
    double t = 0;
    const double dt = 0.001;   // Gazebo's physics step
    auto drive = [&](double v, double w, double seconds) {
        long steps = std::lround(seconds / dt);
        for (long i = 0; i < steps; ++i) r.step(v, w, dt);
        t += steps * dt;
        std::printf("%6.1f   %8.3f %6.3f %7.1f\n", t, r.x, r.y, std::remainder(r.heading, 2 * pi) * 180 / pi);
    };
    std::printf("  sim t        x      y heading\n");
    drive(0.0, 0.0, 0.1);
    for (int side = 0; side < 4; ++side) {
        drive(0.5, 0.0, 2.0);
        drive(0.0, 1.0, pi / 2);
    }
    drive(0.0, 0.0, 1.0);
}
```

```output
  sim t        x      y heading
   0.1      0.000  0.000     0.0
   2.1      0.875  0.000     0.0
   3.7      0.999  0.008    80.4
   5.7      1.001  0.882    90.0
   7.2      0.993  1.007   170.4
   9.2      0.118  1.008  -180.0
  10.8     -0.006  1.001   -99.5
  12.8     -0.007  0.126   -90.0
  14.4      0.000  0.001    -9.5
  15.4      0.000  0.001     0.0
```

It matches Gazebo's odometry to every digit printed. That is a check that the simulator's wheels do what we think, and it is how the comment in `step` was found: the first version used each new command at once, and came out 0.1° and 1 mm different in places; acting on a command one step after it arrives, as Gazebo's DiffDrive does, makes the two agree exactly. Odometry is the ideal model, fed by the wheels. The difference between the odometry and the true pose is what the physics adds: here, a few centimetres of slip under braking.

::: scene gzworld
:::

Play it. The solid path is the true one, recorded from Gazebo every 0.1 s by `drive.cpp` (run with the argument `trace`); the dashed path and the outlined rover are where the wheels say it is. Then switch the deceleration limits off.

## ROS 2 and Gazebo together

So far no ROS 2. On a ROS 2 robot the simulated rover should look exactly like the real one to the nodes: the same topics, the same message types. Three pieces join them:

- **ros_gz_bridge** copies messages between the two transports and converts their types. Each topic is given as `name@ROS type` followed by `]` (ROS 2 to Gazebo), `[` (Gazebo to ROS 2) or `@` (both ways), then the Gazebo type:

```text
ros2 run ros_gz_bridge parameter_bridge \
    /cmd_vel@geometry_msgs/msg/Twist]gz.msgs.Twist \
    /odom@nav_msgs/msg/Odometry[gz.msgs.Odometry \
    /scan@sensor_msgs/msg/LaserScan[gz.msgs.LaserScan \
    /clock@rosgraph_msgs/msg/Clock[gz.msgs.Clock
```

  With this running, lesson 13.2's stopper could subscribe to the simulated lidar on `/scan` and publish on `/cmd_vel` to the simulated wheels, unchanged, and run with `use_sim_time` set to true, following `/clock`.
- **ros_gz_sim** starts Gazebo from a ROS 2 launch file and puts robots into a running world (`ros2 run ros_gz_sim create -file rover.sdf -name rover`).
- **gz_ros2_control** runs ros2_control, ROS 2's framework for motor controllers, inside Gazebo, so the same controller configuration drives the simulated motors and the real ones.

Which Gazebo goes with which ROS 2 is fixed: ROS 2 Humble's own packages pair with Gazebo Fortress, and ROS 2 Jazzy's with Gazebo Harmonic. Humble with Harmonic, as on the computer these lessons were checked on, needs the `ros-humble-ros-gzharmonic` packages from Gazebo's own package server; they were not installed here, so the bridge commands above are shown, not run. On Jazzy, `sudo apt install ros-jazzy-ros-gz` installs them all.

::: warn Common mistakes at this stage
- **Inertia that does not match the shape**, or none at all. Gazebo then uses a mass of 1 kg and inertia of 1 for each link, and a small wheel that is as hard to turn as a car tyre makes the robot behave strangely. Work it out from the formulas, or let a tool do it.
- **Wheels turned the wrong way.** A cylinder's axis is its z axis; without the −90° roll the wheel stands like a coin on its face and the robot drags. Check one wheel at a time.
- **Casters with friction.** A ball caster in SDF is a sphere that cannot roll on its own; give it no friction, or the robot will not turn.
- **No deceleration limit.** A plugin that limits only speeding up lets the robot stop at once, which real motors cannot do without the wheels skidding.
- **A controller on the computer's clock driving a simulation that runs slower than real time.** Set `use_sim_time`.
- **Trusting the simulator.** It is a model of the world, with its own errors. Results that matter are checked on the robot.
:::

## Tasks

::: task 2 Ramps
Work out, with no program, how far the rover goes on the first side while it speeds up, and how far it goes while it slows down at the start of the turn. Do they add up to the 0.999 m the odometry shows at 3.7 s?

::: solution
Speeding up from 0 to 0.5 m/s at 1 m/s² takes 0.5 s and covers ½ × 1 × 0.5² = 0.125 m; then 1.5 s at 0.5 m/s is 0.75 m: 0.875 m at 2.1 s. Slowing down takes 0.5 s and covers another 0.125 m: 1.0 m. The odometry shows 0.999 m along x and 0.008 m sideways, because the rover was already turning while it slowed. Along the curve, it went 1.0 m.
:::
:::

::: task 3 No deceleration limits
Delete the two `min_..._acceleration` lines from `rover.sdf` and drive the square again in Gazebo. Where does the rover end up, and how far is its odometry from the truth? Then do the same to the ideal rover (set `decel` and `turn_decel` to `1e9`): does it still match the odometry?

::: solution
Gazebo prints:

```text
  sim t   odometry: x      y heading      true: x      y heading
   0.1     -0.000  0.000    -0.0      1.000  0.800    -0.0
lidar at the start: ahead 3.90, left 1.45, right 0.55, behind 0.85 (360 beams)
   2.1      0.875 -0.000    -0.0      1.875  0.800    -0.0
   3.7      0.875 -0.000    80.4      1.914  0.821    80.2
   5.7      1.020  0.863    80.5      2.056  1.684    80.6
   7.2      1.020  0.863   160.9      2.040  1.726   161.0
   9.2      0.193  1.148   161.0      1.211  2.004   161.4
  10.8      0.192  1.148  -118.6      1.175  1.958  -122.3
  12.8     -0.225  0.380  -118.5      0.712  1.216  -121.9
  14.4     -0.226  0.379   -38.1      0.712  1.173   -41.6
  15.4     -0.226  0.379   -38.0      0.712  1.173   -41.2
lidar at the end: ahead 1.31, left 1.53, right 0.82, behind 0.73 (360 beams)
```

The square does not close: each turn stops at 80.4° (the wheels stop turning at once, so nothing gives the lost 9.6° back), and the rover ends 0.47 m from its start, heading −41°. Worse, the wheels are now wrong about where it is: the odometry puts it at (0.774, 1.179), about 6 cm from the truth and 3.2° off, and on the way it was out by as much as 7.3 cm (the demo, with the deceleration limits off, shows the gap growing). Stopping at once made the 8 kg body slide on with the wheels stopped, and the wheels cannot see a slide. The ideal rover still matches the odometry to the last digit: the odometry is still exactly the wheel equations, but the wheels are no longer telling the truth. On a real robot only the lidar (lesson 11.5) could notice; here it reads 1.31 m ahead at the end, not 3.90.
:::
:::

::: task 3 Fewer boxes
How many boxes does `wall_blocks` make if it never joins a run to the one above it? Why does the number matter?

::: solution
76, one per run of wall along each row (make the `if` that joins them never true). Joining them down gives 22, and one box per cell would be 245. Every collision shape is checked against the robot's at every physics step, and every visual is drawn, so fewer, larger boxes make the simulation faster. Physics engines sort shapes so they do not test every pair, but a world of a few hundred thousand cells, a real building, needs this kind of merging, or a mesh made once from the map.
:::
:::

::: task 4 A point-and-shoot command
Change `drive.cpp` to drive one straight line instead of the square: `drive(0.5, 0.0, 3.0)`, then `drive(0.0, 0.0, 1.0)`. Before you run it, predict the odometry with the ideal rover. Then predict where the rover would be if a program on the computer's clock had sent `{x: 0.5}` and then, 3 s of wall time later, `{x: 0}`, while Gazebo ran at a real time factor of 0.5.

::: solution
The ideal rover: 0.125 m speeding up, 2.5 s at 0.5 m/s (1.25 m), and 0.125 m slowing down once the command goes back to 0: 1.375 m when the 3 s are up and 1.5 m once stopped. Gazebo printed exactly that, 1.375 and then 1.500 for the odometry, and 2.375 and 2.500 for the true x, starting from 1.0: no slip at these limits. At a real time factor of 0.5, 3 s of wall time is only 1.5 s of simulated time: the rover would go 0.125 + 1.0 × 0.5 + 0.125 = 0.75 m, half as far, and the program would not know. That is the mistake `use_sim_time`, or stepping as `drive.cpp` does, prevents.
:::
:::

## Check yourself

::: check
Q: What is the difference between a link's collision and its visual?
* Collision is the shape the physics uses; visual is the shape that is drawn
- Collision is for walls, visual for robots
- They are two names for the same thing
Why: They are often the same box, but a detailed robot keeps a detailed visual and simple collision shapes, because collisions are checked at every step.

Q: The odometry from Gazebo's DiffDrive plugin matches the ideal rover exactly. What does it not know?
* Where the robot really is when its wheels slip
- How far each wheel turned
- The wheel radius
Why: Odometry is worked out from the wheels; a slide moves the robot without turning them.

Q: Gazebo runs at a real time factor of 0.5 and a node uses the computer's clock. What goes wrong?
* The robot appears to move at half the speed the node expects, and timeouts happen too early in simulated time
- Nothing
- Gazebo crashes
Why: Set `use_sim_time` to true, so the node's clock follows `/clock`.

Q: What does `ros_gz_bridge` do?
* Copies messages between Gazebo's topics and ROS 2's, converting their types
- Starts Gazebo
- Converts URDF to SDF
Why: With it, ROS 2 nodes see a simulated robot on the same topics as a real one.

Q: Why does the rover's turn stop at 80.4° when it was told to turn at 1 rad/s for π/2 s?
* It takes a third of a second to reach 1 rad/s, so it turns less than 1 rad/s × π/2 s
- The wheels slip
- Gazebo rounds the angle
Why: With deceleration limits, the turn's slowing down gives the angle back in the next 0.33 s; without them it never comes back.
:::

## Key terms

| Term | Meaning |
|---|---|
| Physics simulator | Software that moves bodies by forces, mass and contact, step by step. |
| Gazebo | The simulator most used with ROS 2: a server, a GUI and libraries. |
| SDF | Simulation Description Format: XML describing worlds and robots as links and joints. |
| URDF | ROS's older robot description format, with the same ideas. |
| Link | A rigid body: pose, mass and inertia, collision and visual shapes. |
| Joint | What joins two links: revolute, prismatic, fixed and others. |
| Inertia | How hard a body is to turn about each axis. |
| Plugin | Code loaded by Gazebo to add behaviour: physics, a drive, a sensor. |
| Ground truth | Where the simulator has the robot: the answer real robots never get. |
| Simulated time | The simulator's own clock, moved on by each physics step. |
| Real time factor | Simulated seconds per real second. |
| `use_sim_time` | The ROS 2 parameter that makes a node's clock follow `/clock`. |
| gz-transport | Gazebo's publish and subscribe library. |
| ros_gz_bridge | Copies and converts messages between Gazebo and ROS 2. |
| Sim-to-real gap | Everything that differs between the simulation and the robot. |
