title: ROS 2: nodes, topics and messages
minutes: 75
robot: In lesson 6.7 the controller called the sensor's `latest()` and the motor driver's `set_speed()` directly, all inside one program. A real robot is not built like that. The lidar's driver comes from the lidar's maker, the planner from Part 12, the motor board's driver from lesson 6.6, the map from Part 11, and a dashboard runs on a laptop across the room. They are separate programs, sometimes on separate computers, written by different people, started and restarted on their own. Something has to carry a reading from one to the others. On most robots built today that something is ROS 2. This lesson takes lesson 6.7's parts apart and wires them back together through named topics, first with a small publish and subscribe system of our own that you can read in full, then with ROS 2 itself.
can:
  - say why a robot's software is split into separate programs, and what they need from each other
  - explain nodes, topics, messages, publishers and subscribers, and draw the graph of a small robot
  - read a message type and know the units and directions ROS 2 uses
  - choose a queue depth, reliability and durability for a topic, and say what goes wrong with the wrong ones
  - list, inspect, publish to and listen to topics with the `ros2` command
---

## Before you start

::: check
Q: In lesson 6.7, how did `SafetyController` get a distance reading?
* It called `latest()` on a `DistanceSensor` it was given a reference to
- It read a file the sensor wrote
- It received a message on a topic
Why: A direct call. It works when both are in one program. This lesson is about what to do when they are not.

Q: In lesson 6.3, what made it possible to test the controller without a robot?
* It only knew the interfaces, so fakes could stand in for the real parts
- It was written in a header
- It had no state
Why: Keep that idea in mind. Topics take it one step further: a node does not even know which program is on the other end.
:::

## Why many programs

Put everything a delivery robot does into one program and think about what happens when one part fails. The lidar driver hits a bug in the vendor's code and crashes: the whole program dies, and the motors stop being told anything. The planner takes two seconds over a hard path: unless it runs on its own thread, nothing else runs meanwhile. Someone wants to watch the robot's speed from a laptop: the program needs a network server added. Someone wants to try a different planner: the whole program is rebuilt and restarted.

Split it into separate programs and each of these gets easier. A crashing driver takes down only itself, and can be restarted. A slow planner slows only planning. A dashboard is one more program that listens. A new planner replaces one program. And programs can run on different computers: the drivers on a small board on the robot, the planner on a faster one, the dashboard on a laptop.

What they lose is the direct call. The controller can no longer call `sensor.latest()`, because the sensor is in another process, maybe on another computer. They need a way to send each other data, and to find each other without being told where everyone is. Software that does this is called **middleware**. ROS 2, the Robot Operating System, is the middleware most robots use today. Despite its name it is not an operating system: it is a set of libraries and command line tools that run on Linux (and on Windows and macOS), with thousands of ready-made packages on top: drivers, the planners and costmaps of Part 12 (Nav2), SLAM (slam_toolbox), arm planning (MoveIt), simulation links and more.

## The graph

ROS 2 describes a robot's software as a graph.

| Word | What it is | In lesson 6.7's robot |
|---|---|---|
| **Node** | One part that does one job. Usually one program, though one program can hold several nodes. | the sensor driver, the controller, the motor driver, a logger |
| **Topic** | A named channel that carries one type of message. | `front/range`, `cmd_vel` |
| **Message** | One piece of data sent on a topic, of a fixed type. | a range of 1.75 m; drive at 0.5 m/s |
| **Publisher** | A node's way of sending on a topic. | the sensor publishes on `front/range` |
| **Subscriber** | A node's way of receiving from a topic: it gives a function to call with each message. | the controller subscribes to `front/range` |

The rule that makes this work: **a publisher does not know who subscribes, and a subscriber does not know who publishes**. They agree only on the topic's name and its message type. The controller publishes speed commands on `cmd_vel`. The motor driver subscribes. Add a logger that also subscribes to `cmd_vel` and neither the controller nor the motor driver changes, or even notices. Replace the real motor driver with a simulator (lesson 13.3) that subscribes to `cmd_vel` and the controller cannot tell. This is lesson 6.3's fakes, made into the architecture of the whole robot.

Messages flow one way, from publisher to subscribers, whenever the publisher has something new. That suits data that keeps coming: readings, commands, positions. ROS 2 has two other ways to talk, for the times that does not fit; they are below, after topics.

## Message types

A message type is declared in a small `.msg` file: a list of fields with their types. ROS 2 turns each one into a C++ struct (and a Python class) when it is built. These are the speed command every mobile robot in ROS 2 takes, `geometry_msgs/msg/Twist`, and the type of one of its fields:

```bash run ros
source /opt/ros/humble/setup.bash
ros2 interface show geometry_msgs/msg/Twist
```

```output
# This expresses velocity in free space broken into its linear and angular parts.

Vector3  linear
	float64 x
	float64 y
	float64 z
Vector3  angular
	float64 x
	float64 y
	float64 z
```

A twist is a velocity: how fast the robot moves along each axis (`linear`) and how fast it turns about each axis (`angular`). A robot on wheels uses two of the six numbers: `linear.x`, forward speed, and `angular.z`, turning rate. A drone uses all six. One type serves every robot that moves, so a teleoperation program or a planner written for one robot drives another.

The units and directions are fixed for every ROS 2 package by a short standard, REP 103: lengths in metres, angles in radians, times in seconds; x forward, y left, z up; positive turning is anticlockwise seen from above. These are the conventions this course has used since lesson 7.1, which is why the numbers from Parts 8 to 12 can go into ROS 2 messages as they are.

The packages that define messages are named for what the messages describe: `std_msgs` (plain numbers and strings), `geometry_msgs` (points, poses, twists), `sensor_msgs` (`Range`, `LaserScan`, `Imu`, `Image`, `JointState`), `nav_msgs` (`Odometry`, `Path`, `OccupancyGrid`, the grid map of lesson 11.4). A robot built from standard types can use other people's tools: a laser scan in `sensor_msgs/msg/LaserScan` can be drawn by RViz, recorded, mapped by slam_toolbox, avoided by Nav2, without any of them having been written for that robot.

## A publish and subscribe system you can read

ROS 2 is large, and most of what it does happens in libraries below your code. Before using it, here is the same idea in about 200 lines: a `Bus` that keeps topics by name, publishers that put messages on a topic, and subscribers that give a function to call with each one. It runs all the nodes in one program, but no node calls another: everything goes by topic.

It wires up lesson 6.7's robot: a sensor publishes the distance to a wall ten times a second; a controller subscribes, applies lesson 6.7's rule (stop closer than 0.5 m, otherwise 0.5 m/s) and publishes on `cmd_vel`; the motors subscribe and obey. Two loggers also subscribe to `cmd_vel`, both slow: they get the processor only one cycle in five, so messages wait for them in a queue. One keeps up to 10 messages waiting, the other only 1. At start-up the robot publishes a description of itself on `robot_description`, once, and two dashboards start 4 s later and ask for it.

```cpp run
#include <cmath>
#include <cstdio>
#include <deque>
#include <functional>
#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

// Messages: plain structs, each with the name ROS 2 gives its type.
struct Range {
    static constexpr const char* type = "sensor_msgs/msg/Range";
    double range = 0.0;   // m
    double stamp = 0.0;   // s, when it was measured
};
struct Twist {
    static constexpr const char* type = "geometry_msgs/msg/Twist";
    double linear_x = 0.0;   // m/s forward
    double angular_z = 0.0;  // rad/s, turning left
};
struct Description {
    static constexpr const char* type = "std_msgs/msg/String";
    std::string text;
};

// Quality of service: how many messages wait for a subscriber, and
// whether the last ones are kept for subscribers who join later.
struct QoS {
    std::size_t depth = 10;
    bool keep_for_late = false;
};

class TopicBase {
public:
    explicit TopicBase(std::string type) : type_(std::move(type)) {}
    virtual ~TopicBase() = default;
    virtual int deliver(int cycle) = 0;   // hands queued messages to callbacks
    const std::string& type() const { return type_; }

private:
    std::string type_;
};

template <typename M>
class Topic : public TopicBase {
public:
    Topic() : TopicBase(M::type) {}

    struct Subscription {
        std::string node;
        QoS qos;
        int runs_every;   // a slow node gets the processor only every n cycles
        std::function<void(const M&)> callback;
        std::deque<M> queue;
        int received = 0;
        int dropped = 0;
    };

    void publish(const M& msg) {
        for (auto& s : subs_) {
            s->queue.push_back(msg);
            if (s->queue.size() > s->qos.depth) {   // full: the oldest is lost
                s->queue.pop_front();
                ++s->dropped;
            }
        }
        if (publisher_qos_.keep_for_late) {
            kept_.push_back(msg);
            if (kept_.size() > publisher_qos_.depth) kept_.pop_front();
        }
    }

    Subscription& add(std::string node, QoS qos, int runs_every, std::function<void(const M&)> cb) {
        subs_.push_back(std::make_unique<Subscription>(
            Subscription{std::move(node), qos, runs_every, std::move(cb), {}, 0, 0}));
        Subscription& s = *subs_.back();
        if (qos.keep_for_late) {
            for (const M& m : kept_) s.queue.push_back(m);   // what it missed
        }
        return s;
    }

    void set_publisher_qos(QoS qos) { publisher_qos_ = qos; }

    int deliver(int cycle) override {
        int n = 0;
        for (auto& s : subs_) {
            if (cycle % s->runs_every != 0) continue;
            while (!s->queue.empty()) {
                M m = s->queue.front();
                s->queue.pop_front();
                ++s->received;
                ++n;
                s->callback(m);
            }
        }
        return n;
    }

private:
    std::vector<std::unique_ptr<Subscription>> subs_;
    std::deque<M> kept_;
    QoS publisher_qos_;
};

template <typename M>
class Publisher {
public:
    explicit Publisher(Topic<M>& topic) : topic_(&topic) {}
    void publish(const M& msg) { topic_->publish(msg); }

private:
    Topic<M>* topic_;
};

class Bus {
public:
    template <typename M>
    Publisher<M> advertise(const std::string& name, QoS qos = {}) {
        Topic<M>& t = find<M>(name);
        t.set_publisher_qos(qos);
        return Publisher<M>(t);
    }

    template <typename M>
    typename Topic<M>::Subscription& subscribe(const std::string& node, const std::string& name, QoS qos,
                                               std::function<void(const M&)> cb, int runs_every = 1) {
        return find<M>(name).add(node, qos, runs_every, std::move(cb));
    }

    // Delivers until nothing is waiting that can be delivered this cycle.
    void spin_once() {
        int n = 1;
        while (n > 0) {
            n = 0;
            for (auto& [name, t] : topics_) n += t->deliver(cycle_);
        }
        ++cycle_;
    }

private:
    template <typename M>
    Topic<M>& find(const std::string& name) {
        auto it = topics_.find(name);
        if (it == topics_.end()) {
            it = topics_.emplace(name, std::make_unique<Topic<M>>()).first;
        } else if (it->second->type() != M::type) {
            throw std::runtime_error("topic '" + name + "' carries " + it->second->type() +
                                     ", not " + M::type);
        }
        return static_cast<Topic<M>&>(*it->second);
    }

    std::map<std::string, std::unique_ptr<TopicBase>> topics_;
    int cycle_ = 0;
};

int main() {
    Bus bus;
    const double dt = 0.1;      // the sensor reads ten times a second
    const double wall = 2.0;    // m ahead of the sensor at the start
    double x = 0.0;             // how far the robot has gone
    double speed = 0.0;         // what the motors are doing

    // The robot says what it is, once, at start-up, and keeps it for latecomers.
    auto about = bus.advertise<Description>("robot_description", {1, true});
    about.publish({"rover, wheel base 0.30 m"});

    // controller: reads the range, decides the speed (lesson 6.7's rule)
    auto cmd = bus.advertise<Twist>("cmd_vel");
    bus.subscribe<Range>("controller", "front/range", {}, [&](const Range& r) {
        double v = r.range < 0.5 ? 0.0 : 0.5;
        cmd.publish({v, 0.0});
    });
    // motors: do what cmd_vel says
    auto& motors = bus.subscribe<Twist>("motors", "cmd_vel", {}, [&](const Twist& t) { speed = t.linear_x; });
    // two loggers on the same topic; neither the controller nor the motors know about them
    auto& log_deep = bus.subscribe<Twist>("slow_logger_depth_10", "cmd_vel", {10, false},
                                          [](const Twist&) {}, 5);
    auto& log_shallow = bus.subscribe<Twist>("slow_logger_depth_1", "cmd_vel", {1, false},
                                             [](const Twist&) {}, 5);

    auto range = bus.advertise<Range>("front/range");
    std::printf("   t  range  cmd_vel  travelled\n");
    for (int k = 0; k <= 40; ++k) {
        double t = k * dt;
        double measured = std::round((wall - x) * 1000.0) / 1000.0;   // to the mm, as sensors do
        range.publish({measured, t});   // sensor node
        bus.spin_once();                // range -> controller -> cmd_vel -> motors
        if (k % 5 == 0) std::printf("%4.1f  %5.2f  %7.2f  %9.2f\n", t, measured, speed, x);
        x += speed * dt;                // the world moves
    }

    std::printf("\nthe motors got %d cmd_vel messages\n", motors.received);
    std::printf("slow logger, depth 10: got %d, lost %d\n", log_deep.received, log_deep.dropped);
    std::printf("slow logger, depth 1:  got %d, lost %d\n", log_shallow.received, log_shallow.dropped);

    // Two dashboards start late, after the description was published.
    std::string seen_volatile = "(nothing)", seen_kept = "(nothing)";
    bus.subscribe<Description>("dashboard_a", "robot_description", {1, false},
                               [&](const Description& d) { seen_volatile = d.text; });
    bus.subscribe<Description>("dashboard_b", "robot_description", {1, true},
                               [&](const Description& d) { seen_kept = d.text; });
    bus.spin_once();
    std::printf("\nlate dashboard, volatile:        %s\n", seen_volatile.c_str());
    std::printf("late dashboard, transient local: %s\n", seen_kept.c_str());

    try {
        bus.subscribe<Range>("confused", "cmd_vel", {}, [](const Range&) {});
    } catch (const std::runtime_error& e) {
        std::printf("\n%s\n", e.what());
    }
}
```

```output
   t  range  cmd_vel  travelled
 0.0   2.00     0.50       0.00
 0.5   1.75     0.50       0.25
 1.0   1.50     0.50       0.50
 1.5   1.25     0.50       0.75
 2.0   1.00     0.50       1.00
 2.5   0.75     0.50       1.25
 3.0   0.50     0.50       1.50
 3.5   0.45     0.00       1.55
 4.0   0.45     0.00       1.55

the motors got 41 cmd_vel messages
slow logger, depth 10: got 41, lost 0
slow logger, depth 1:  got 17, lost 24

late dashboard, volatile:        (nothing)
late dashboard, transient local: rover, wheel base 0.30 m

topic 'cmd_vel' carries geometry_msgs/msg/Twist, not sensor_msgs/msg/Range
```

The robot drives at 0.5 m/s, sees the wall come closer 5 cm a tick, and stops when the reading drops below 0.5 m, at 0.45 m: just as in lesson 6.7, though no part calls another. Look at what each part knows:

- The controller knows two topic names and two message types. It does not know that motors exist.
- The motors know one topic name. Whether the commands come from this controller, a joystick or a planner, they cannot tell.
- The loggers were added without changing either of them.

That is the decoupling topics buy. The rest of the output is what they cost, and what ROS 2 calls **quality of service**.

### Queue depth: a slow subscriber

A message is put in a queue for each subscriber, and taken out when that subscriber's node gets to run. A slow node finds several waiting. How many it may find is the queue's **depth**: when a message arrives to a full queue, the oldest is thrown away. The logger with depth 10 never had more than 4 waiting, and got all 41. The logger with depth 1 kept only the newest: on each turn it found one message, then got that cycle's own, and 24 of the 41 were lost.

Neither is wrong. For a speed command or a sensor reading the newest is what matters, and an old one is worse than none: a controller that works through 10 stale distance readings is driving on the past. Depth 1 to 10 is usual for such topics. For a log, every message counts, and a deep queue (or a faster logger) is right.

### Durability: a late subscriber

Topics carry messages from now on. A subscriber that starts after a message was published never sees it, like the first dashboard. That is the default, **volatile**. But some messages are sent once and must reach everyone, whenever they start: the robot's description, the map of lesson 11.4, a planned path. For these the publisher keeps its last messages, and a subscriber that asks for them gets them on joining: **transient local** durability. The second dashboard did, and got the description 4 s late.

### Types: a mistake caught early

The last line is a node subscribing to `cmd_vel` and expecting a range. The bus refuses: the topic already carries `Twist`. ROS 2 does the same; nodes with different types on one topic do not connect, and `ros2 topic info` (below) shows the type every endpoint uses.

::: scene rosgraph
:::

Run it, then make the slow logger's queue deeper, or let it run more often, and watch the lost count. Set the dashboard to volatile and it starts to an empty topic.

## Reliability, and the rest of quality of service

Our bus never loses a message on the way: it is all one program. Between computers, over Wi-Fi, messages are lost. ROS 2 lets each topic choose:

- **Reliable**: the publisher keeps each message until each subscriber confirms it, and sends it again if not. Nothing is lost, but a lost packet delays everything behind it. Right for commands, events, maps.
- **Best effort**: each message is sent once. If it is lost, it is lost, and the next one is newer anyway. Right for sensor data at a high rate: a camera at 30 frames a second, a lidar at 10 to 20 scans a second.

A subscriber can only ask for what the publisher offers: a best effort subscriber gets messages from a reliable publisher, but a **reliable subscriber and a best effort publisher do not connect at all**, and no message passes. The same goes for durability: a transient local subscriber does not connect to a volatile publisher. ROS 2 drivers for sensors usually publish best effort, and a node that subscribes to a scan with the default (reliable) gets nothing, with no error. It is the most common surprise in ROS 2, and `ros2 topic info -v` shows each endpoint's settings, so you can see it.

| Kind of topic | Reliability | Durability | Depth |
|---|---|---|---|
| Sensor readings (scans, images, IMU) | best effort | volatile | small, 1 to 5 |
| Commands (`cmd_vel`) | reliable | volatile | 1 to 10 |
| Robot description, map, other things sent once | reliable | transient local | 1 |
| Logs, events that must all arrive | reliable | volatile | deep |

ROS 2 names the first row's settings `SensorDataQoS`, and its default for everything else is reliable, volatile, depth 10.

## Underneath: discovery and DDS

Our bus finds topics in a `std::map`. ROS 2 nodes are separate programs, so how does a subscriber started on a laptop find a publisher on the robot? ROS 2 is built on **DDS**, the Data Distribution Service, a standard for publish and subscribe used in aircraft, ships and factories. Each node announces on the network which topics it publishes and subscribes to, with what types and quality of service, and the others match them up: **discovery**. There is no central server to start first, and nothing to fail in the middle.

Two settings decide who can discover whom:

- `ROS_DOMAIN_ID`, a number from 0 to 101: nodes only see nodes with the same number. Two robots in one lab, or two students on one Wi-Fi, use different numbers so they do not drive each other.
- `ROS_LOCALHOST_ONLY=1`: nodes only talk to nodes on the same computer.

Every command in this lesson was checked with `ROS_LOCALHOST_ONLY=1` and `ROS_DOMAIN_ID=42`, so that they could not reach a robot on the same network.

Between computers, messages are turned into bytes (**serialised**) in a standard format, as lesson 6.6 turned speeds into frames for the motor board, sent, and turned back. Between nodes in one process ROS 2 can pass a pointer instead, which matters for images and point clouds of several megabytes.

## The real thing

Everything from here on needs ROS 2 installed. The commands were run on Ubuntu 22.04 with ROS 2 **Humble**, the long-term release that runs until 2027; they work the same on **Jazzy**, its successor, on Ubuntu 24.04. To install it, follow the official guide at docs.ros.org: "Installation", then "Ubuntu (deb packages)", and install `ros-humble-desktop`. If you cannot install it, read on: every output below is real.

ROS 2 is not on your path until you **source** its setup file, in every new terminal:

```text
source /opt/ros/humble/setup.bash
```

Forget it and every `ros2` command says `command not found`. Many people add the line to the end of their `~/.bashrc` so that every terminal has it.

### A node and its topics

ROS 2 comes with demonstration nodes. `talker` publishes "Hello World" with a count on the topic `chatter`, once a second. Normally you start it in one terminal and explore from another. Here it runs in the background for 8 s (`timeout -s INT 8` stops it with the signal Ctrl+C sends), and three commands look at the graph while it runs:

```bash run ros
source /opt/ros/humble/setup.bash
timeout -s INT 8 ros2 run demo_nodes_cpp talker > talker.txt &
sleep 3
ros2 node list --no-daemon
ros2 topic list --no-daemon -t
ros2 topic info --no-daemon /chatter
wait
```

```output
/talker
/chatter [std_msgs/msg/String]
/parameter_events [rcl_interfaces/msg/ParameterEvent]
/rosout [rcl_interfaces/msg/Log]
Type: std_msgs/msg/String
Publisher count: 1
Subscription count: 0
```

`ros2 run PACKAGE PROGRAM` starts a program from a package. `ros2 node list` shows one node, `/talker`. `ros2 topic list -t` shows its topics and their types: `/chatter`, and two that every node has: `/rosout`, where its log lines go, and `/parameter_events`, about its settings. `ros2 topic info` shows one publisher on `/chatter` and nobody listening. (`--no-daemon` asks the command to look at the network itself rather than ask the ROS 2 daemon, a background program that remembers the graph to make the commands faster. Without it the commands work too.)

### Publishing and listening from the command line

`ros2 topic echo` subscribes to a topic and prints what arrives. `ros2 topic pub` publishes. Together they are how you poke at a robot without writing code. Here one speed command is published on `/cmd_vel` and a listener prints it:

```bash run ros
source /opt/ros/humble/setup.bash
timeout 20 ros2 topic echo --once --no-daemon /cmd_vel geometry_msgs/msg/Twist > got.txt &
ros2 topic pub -w 1 --once --keep-alive 2 /cmd_vel geometry_msgs/msg/Twist "{linear: {x: 0.5}, angular: {z: 0.2}}" > /dev/null
wait
cat got.txt
```

```output
linear:
  x: 0.5
  y: 0.0
  z: 0.0
angular:
  x: 0.0
  y: 0.0
  z: 0.2
---
```

The message is written in YAML, `{field: value}`, and fields left out are zero. `-w 1` waits until one subscriber has matched before publishing. Without it, a message published the moment the publisher starts usually goes nowhere, because discovery has not finished: the same late subscriber problem, between programs that start together. `--keep-alive 2` keeps the publisher running for 2 s after it publishes: a reliable message is only sure to arrive if its publisher is still there to send it again, and without this the listener occasionally waited for ever. (`timeout 20` makes sure it cannot.) On a real robot, `/cmd_vel` is the topic the motor driver listens to, and this one line makes it drive forward at 0.5 m/s while turning left at 0.2 rad/s. That is why the commands in this lesson ran with `ROS_LOCALHOST_ONLY=1`.

### Durability, for real

The bus's two dashboards, with ROS 2. A publisher sends the description once, keeps it with transient local durability, and stays alive for 12 s. Three seconds later two subscribers start, one volatile and one transient local, each given 5 s to receive something:

```bash run ros
source /opt/ros/humble/setup.bash
ros2 topic pub -w 0 --once --keep-alive 12 --qos-durability transient_local --qos-reliability reliable /robot_description std_msgs/msg/String "{data: 'rover, wheel base 0.30 m'}" > /dev/null &
sleep 3
timeout 5 ros2 topic echo --once --no-daemon --qos-durability volatile --qos-reliability reliable /robot_description std_msgs/msg/String || echo "volatile: nothing"
timeout 5 ros2 topic echo --once --no-daemon --qos-durability transient_local --qos-reliability reliable /robot_description std_msgs/msg/String || echo "transient local: nothing"
wait
```

```output
volatile: nothing
data: rover, wheel base 0.30 m
---
```

Exactly the bus's result. ROS 2's own `robot_state_publisher` publishes the robot's real description, `/robot_description`, this way.

## Services, actions and parameters

Topics are one way, and nobody answers. Three other parts of ROS 2 cover the rest:

| | What it is | Use it for | Example |
|---|---|---|---|
| **Service** | a request and one reply, like a function call to another node | something quick that needs an answer | "save the map to this file", "reset the odometry" |
| **Action** | a goal, progress reports while it runs, a result at the end, and a way to cancel | something that takes a while | "drive to the kitchen" (Nav2's `NavigateToPose`), "move the arm here" |
| **Parameter** | a named setting of a node, read at start-up and changeable while it runs | numbers you tune | the controller's stop distance, a planner's `penalty` from lesson 12.4 |

Lesson 13.2 uses parameters; lesson 13.6's rover takes its goal as a topic, and names the action Nav2 uses instead.

::: warn Common mistakes at this stage
- **Not sourcing ROS 2** in a new terminal. `ros2: command not found`, or packages that cannot be found.
- **Mismatched quality of service.** A reliable subscriber to a best effort sensor gets nothing, silently. Check with `ros2 topic info -v`.
- **Publishing before anyone has subscribed**, and the message is gone. Wait for subscribers, publish repeatedly, or use transient local.
- **Two robots, or two people, on one domain.** Your commands drive someone else's robot. Give each its own `ROS_DOMAIN_ID`.
- **A queue that is too deep for control.** A controller that works through old readings acts on the past. Keep sensor and command queues short.
:::

## Tasks

::: task 2 Deep enough
The slow logger runs one cycle in five. What is the smallest depth at which it loses nothing? Why is it not 5? Try 2 and 3: how many does it lose?

::: solution
Depth 4. Between its turns, four messages arrive (cycles 1 to 4 after a turn), and they all fit. On its turn it takes those four first, and only then does that cycle's own message arrive, so it never has five waiting. Depth 3 loses 8 of the 41 (one in each of its eight waits), depth 2 loses 16. A queue must hold what arrives while the node is busy, which depends on both the message rate and how often the node runs: here 10 messages a second, a node that runs twice a second.
:::
:::

::: task 3 A speed limiter, added by renaming
Without changing the motors, put a new node between the controller and them that never lets the speed go above 0.3 m/s. Hint: the controller can publish on another topic, `cmd_vel_raw`. Run it for 6 s (61 cycles). When does the robot stop, and where?

::: solution
Make the controller publish on `cmd_vel_raw`, and add a node that subscribes to it and publishes on `cmd_vel`:

```cpp
auto cmd = bus.advertise<Twist>("cmd_vel_raw");
auto limited = bus.advertise<Twist>("cmd_vel");
bus.subscribe<Twist>("limiter", "cmd_vel_raw", {}, [&](const Twist& t) {
    limited.publish({std::min(t.linear_x, 0.3), t.angular_z});
});
```

(and `#include <algorithm>`). The robot drives at 0.3 m/s, sees 0.50 m at 5.0 s, and stops with 0.47 m to go, 1.53 m from where it started, at 5.5 s. It stops closer to the 0.5 m line than before (0.47 m against 0.45 m) because it goes less far in a tick. Neither the controller's rule nor the motors changed: in ROS 2 the renaming is done when a node starts, without touching its code, and is called **remapping**. Nav2 puts its velocity smoother between the planner and the motors in just this way, and lesson 13.4 adds more such layers.
:::
:::

::: task 2 The wrong type
A node subscribes to `front/range` expecting a `Twist`. What does the bus say? And what does ROS 2 do with a subscriber of the wrong type?

::: solution
`topic 'front/range' carries sensor_msgs/msg/Range, not geometry_msgs/msg/Twist`. ROS 2 does not refuse to create it, but it never connects to the publishers of the other type, and receives nothing. `ros2 topic info -v` lists each endpoint's type, and `ros2 topic list -t` shows the types in use; when a topic has more than one, something is wrong.
:::
:::

::: task 3 Read a laser scan's type
Run `ros2 interface show sensor_msgs/msg/LaserScan`. Which fields would you need to turn one scan into points, as lesson 11.4 did with its rays? How would you know the angle of reading number `i`?

::: solution
`angle_min` (the angle of the first reading), `angle_increment` (between readings), `ranges` (the distances, a `float32[]`), and `range_min`, `range_max` (readings outside these are not real). Reading `i` is at angle `angle_min + i * angle_increment`, in the frame named in `header.frame_id`, and the point is `(r cos a, r sin a)`, as in lesson 11.4. `intensities` is how strongly each beam came back, if the lidar reports it. Lesson 13.2 publishes scans of this type.
:::
:::

## Check yourself

::: check
Q: What does a publisher on `cmd_vel` know about its subscribers?
* Nothing: not how many, not who, not where
- Their names
- Their addresses on the network
Why: Publishers and subscribers agree only on a topic name and a message type. That is what lets parts be added, swapped or simulated without changing the others.

Q: A subscriber's queue has depth 1 and the node is busy while three messages arrive. What does it get when it runs?
* The newest one; the two older ones were thrown away
- All three
- The oldest one
Why: A full queue drops its oldest message to make room. For a sensor or a command, the newest is the one that matters.

Q: A lidar driver publishes scans best effort. Your node subscribes with the default settings and receives nothing. Why?
* The default is reliable, and a reliable subscriber does not connect to a best effort publisher
- The node needs a deeper queue
- Lidars cannot be subscribed to
Why: Subscribe with `SensorDataQoS` (best effort), and check with `ros2 topic info -v`.

Q: Which durability does a map need, so that a planner started later still gets it?
* Transient local
- Volatile
- Best effort
Why: Transient local keeps the last messages for subscribers that join later; best effort is about reliability, not durability.

Q: When should a node use an action rather than a topic or a service?
* For a goal that takes time, with progress along the way and a way to cancel it
- For sensor data
- For a setting
Why: "Drive to the kitchen" is an action. A scan is a topic. "Save the map" is a service.
:::

## Key terms

| Term | Meaning |
|---|---|
| Middleware | Software that lets separate programs send each other data and find each other. |
| ROS 2 | The Robot Operating System, version 2: middleware, tools and packages for robots. Not an operating system. |
| Node | One part of a robot's software, with one job. |
| Topic | A named channel for messages of one type. |
| Message | One piece of data on a topic, of a fixed type declared in a `.msg` file. |
| Publisher, subscriber | A node's way of sending on, and receiving from, a topic. |
| Quality of service (QoS) | A topic's queue depth, reliability and durability. |
| Reliable, best effort | Messages resent until received; or sent once. |
| Volatile, transient local | Messages only for those already listening; or kept for those who join later. |
| DDS | The Data Distribution Service, the standard ROS 2 is built on. |
| Discovery | Nodes finding each other's topics on the network, without a central server. |
| `ROS_DOMAIN_ID` | A number that separates groups of nodes on one network. |
| Sourcing | Running a setup file so the shell can find ROS 2 and its packages. |
| Remapping | Renaming a node's topics when it starts, without changing its code. |
| Service, action, parameter | A request with a reply; a long goal with feedback; a node's named setting. |
