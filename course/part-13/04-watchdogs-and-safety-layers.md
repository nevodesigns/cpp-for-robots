title: Watchdogs and safety layers
minutes: 75
robot: Lesson 13.3 ended with a warning: send a Gazebo rover `{x: 0.5}` and it drives until it hits a wall, because it keeps doing what it was last told. A real robot does the same. The planner can crash in the middle of a command, hang, or compute nonsense; the Wi-Fi to the laptop can drop; the whole computer can freeze. None of these is unusual, and each must end with the robot stopped, not driving on. This lesson builds the layers that see to it, each a small class that does one thing, chained between the planner and the motors: a watchdog, a guard, a smoother, a collision monitor, an emergency stop latch, and below them all, the motor board's own timeout. Then it runs a drive in which everything that can go wrong does, and shows which layer caught what.
can:
  - list what can go wrong between a planner and the motors, and which layer catches each
  - write a command watchdog, a limit guard, a velocity smoother, a collision monitor and a latching emergency stop as small classes behind one interface
  - explain why the order of the layers matters, and choose one
  - find a fault that comes from two correct layers working together
  - say what must be done below the software: a motor board timeout, and an emergency stop that cuts power
---

## Before you start

::: check
Q: In lesson 13.2, what did the stopper send before its first scan arrived?
* Zero: a safety layer that cannot see must not let the robot move
- The speed asked for
- Nothing at all
Why: That is the rule of this lesson in one line: when in doubt, stop.

Q: Lesson 6.7 had a `MotorGuard` class. What did its destructor do, and why?
* Set the motors' speed to zero, so the robot stops however the program leaves the scope
- Freed the motors' memory
- Logged the last speed
Why: RAII (lesson 4.3) as a safety measure. It helps when the program ends normally or by an exception, but not when it hangs or the computer freezes. This lesson covers those.
:::

## What can go wrong

| What goes wrong | What the motors would do | The layer that catches it |
|---|---|---|
| The planner hangs, or the link to it drops | carry on at the last speed | a **watchdog**: no new command for a while, stop |
| The planner sends nonsense: 3 m/s, or `NaN` | try to do it | a **guard**: limits, and `NaN` means stop (lesson 6.2's rule) |
| The command jumps from 0 to full speed | lurch, skid, tip a tall robot over | a **smoother**: changes speed gradually |
| Something steps into the path | hit it | a **collision monitor**: slow down, then stop (lesson 13.2) |
| A person sees danger | (nothing) | an **emergency stop** that stays stopped until someone resets it |
| The main computer freezes | carry on at the last speed | the **motor board's own timeout**, in its firmware |
| The software is wrong, or the computer is on fire | anything | an emergency stop **button that cuts the motors' power** |

Two rules run through the table. First, **fail safe**: every layer, when it is not sure, stops. Second, **independence**: each lower layer works however the layers above it fail. The watchdog does not trust the planner; the motor board does not trust the computer; the power switch does not trust any software at all.

## The layers in C++

Every layer except the watchdog takes a command and returns one, and says why if it changed it. That is one interface, `Layer` (lesson 3.5), and the layers go into a `std::vector<std::unique_ptr<Layer>>` (lesson 4.4) to be run in order. The watchdog is different: its input may be **no command at all**, so it takes a `std::optional<Cmd>` (lesson 5.4) and always returns a command.

- **Watchdog**: remembers the last command and when it came. If more than 0.5 s has passed since, it sends zero.
- **Guard**: a command that is not a number (`NaN` or infinity) becomes zero; any other is clamped to 0.5 m/s and 1.5 rad/s.
- **Smoother**: lets the speed rise by at most 0.5 m/s² and fall by at most 1.0 m/s², as Nav2's velocity smoother does.
- **CollisionMonitor**: lesson 13.2's stopper, with its zones: under 1.0 m it passes 0.4 of the speed, under 0.4 m it sends zero.
- **EStopLatch**: once the e-stop is pressed, it sends zero until someone presses reset, with the e-stop no longer pressed. Releasing the button alone does not restart the robot. Nobody should be surprised by a robot that moves again on its own.
- **MotorBoard**: not part of the computer's software at all. It stands for the motor board's firmware (lesson 6.6): if no command frame reaches it for 0.2 s it stops the motors itself, and the motors can change speed by at most 2 m/s² whatever they are told.

The planner wants 0.5 m/s all the way down a corridor, 20 times a second, but it has bugs: at 2 s it asks for 3 m/s for half a second; at 4 s it sends `NaN` for 0.2 s; from 6 s it hangs for 1.5 s and sends nothing. From 9 s to 13 s a person stands in the corridor at 4.8 m. At 15 s someone presses the e-stop on the dashboard, releases it at 16 s, and resets it at 18 s. At 21 s the main computer freezes, and nothing is sent at all.

The program prints a line whenever what the layers are doing changes, and every 2 s:

```cpp run
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <memory>
#include <optional>
#include <string>
#include <vector>

// A speed command: forward speed and turning rate, as in a Twist.
struct Cmd {
    double v = 0.0;   // m/s
    double w = 0.0;   // rad/s
};

// What the layers can see of the world at each tick.
struct Inputs {
    double t = 0.0;                // s
    double nearest_ahead = 1e9;    // m, from the lidar, as in lesson 13.2
    bool estop_pressed = false;    // the emergency stop button on the dashboard
    bool reset_pressed = false;    // someone deliberately clears the stop
};

// One safety layer: takes a command, passes it on, perhaps changed, and says why if it did.
class Layer {
public:
    virtual ~Layer() = default;
    virtual Cmd filter(const Cmd& in, const Inputs& now) = 0;
    virtual const char* name() const = 0;
    std::string why;   // empty if the layer let the command through untouched
};

// No command for too long: the sender has died or hung. Stop.
class Watchdog {
public:
    explicit Watchdog(double timeout) : timeout_(timeout) {}
    Cmd filter(const std::optional<Cmd>& in, double t, std::string& why) {
        if (in) { last_ = *in; last_t_ = t; }
        why.clear();
        if (t - last_t_ > timeout_) { why = "no command for " + std::to_string(int((t - last_t_) * 1000 + 0.5)) + " ms"; return {}; }
        return last_;
    }

private:
    double timeout_;
    Cmd last_;
    double last_t_ = -1e9;
};

// Nonsense in, stop out; and never faster than the robot is allowed to go.
class Guard : public Layer {
public:
    Guard(double v_max, double w_max) : v_max_(v_max), w_max_(w_max) {}
    Cmd filter(const Cmd& in, const Inputs&) override {
        why.clear();
        if (!std::isfinite(in.v) || !std::isfinite(in.w)) { why = "not a number"; return {}; }
        Cmd out{std::clamp(in.v, -v_max_, v_max_), std::clamp(in.w, -w_max_, w_max_)};
        if (out.v != in.v || out.w != in.w) why = "limited to " + fmt(out.v) + " m/s";
        return out;
    }
    const char* name() const override { return "guard"; }

private:
    static std::string fmt(double x) { char b[32]; std::snprintf(b, sizeof b, "%.2f", x); return b; }
    double v_max_, w_max_;
};

// Changes speed no faster than the limits allow, as Nav2's velocity smoother does.
class Smoother : public Layer {
public:
    Smoother(double accel, double decel, double dt) : accel_(accel), decel_(decel), dt_(dt) {}
    Cmd filter(const Cmd& in, const Inputs&) override {
        double v = std::clamp(in.v, out_.v - decel_ * dt_, out_.v + accel_ * dt_);
        why = std::abs(v - in.v) > 1e-9 ? "ramping" : "";
        out_ = {v, in.w};
        return out_;
    }
    const char* name() const override { return "smoother"; }

private:
    double accel_, decel_, dt_;
    Cmd out_;
};

// Slows down, then stops, when something is in the way: lesson 13.2's stopper, as Nav2's collision monitor.
class CollisionMonitor : public Layer {
public:
    CollisionMonitor(double stop, double slow, double ratio) : stop_(stop), slow_(slow), ratio_(ratio) {}
    Cmd filter(const Cmd& in, const Inputs& now) override {
        why.clear();
        if (in.v <= 0.0) return in;
        if (now.nearest_ahead < stop_) { why = "stop zone"; return {}; }
        if (now.nearest_ahead < slow_) { why = "slow zone"; return {in.v * ratio_, in.w}; }
        return in;
    }
    const char* name() const override { return "collision"; }

private:
    double stop_, slow_, ratio_;
};

// Once pressed, stays stopped until someone resets it on purpose, with the button no longer pressed.
class EStopLatch : public Layer {
public:
    Cmd filter(const Cmd& in, const Inputs& now) override {
        if (now.estop_pressed) latched_ = true;
        if (latched_ && now.reset_pressed && !now.estop_pressed) latched_ = false;
        why = latched_ ? (now.estop_pressed ? "pressed" : "latched until reset") : "";
        return latched_ ? Cmd{} : in;
    }
    const char* name() const override { return "e-stop"; }

private:
    bool latched_ = false;
};

// The motor board's own firmware: it stops the motors if no command reaches it for 0.2 s, whatever
// the computer above it is doing. And the motors themselves cannot change speed faster than 2 m/s^2.
struct MotorBoard {
    double v = 0.0;
    double last_frame = 0.0;
    bool timed_out = false;
    void receive(const Cmd& c, double t) { target = c.v; last_frame = t; }
    void step(double t, double dt) {
        timed_out = t - last_frame > 0.2;
        double want = timed_out ? 0.0 : target;
        v = std::clamp(want, v - 2.0 * dt, v + 2.0 * dt);
    }
    double target = 0.0;
};

int main() {
    const double dt = 0.05;   // 20 times a second
    Watchdog watchdog(0.5);
    std::string watchdog_why;
    std::vector<std::unique_ptr<Layer>> chain;
    chain.push_back(std::make_unique<Guard>(0.5, 1.5));
    chain.push_back(std::make_unique<Smoother>(0.5, 1.0, dt));
    chain.push_back(std::make_unique<CollisionMonitor>(0.4, 1.0, 0.4));
    chain.push_back(std::make_unique<EStopLatch>());
    MotorBoard board;

    double x = 0.0;                 // how far the robot has gone along the corridor
    const double person_x = 4.8;    // where a person steps into the corridor, from 9 s to 13 s
    std::string last_line;
    std::printf("    t  planner  sent   speed     x  what acted\n");
    for (int k = 0; k <= 460; ++k) {
        double t = k * dt;
        Inputs now;
        now.t = t;
        now.nearest_ahead = (t >= 9.0 && t < 13.0) ? person_x - x : 1e9;
        now.estop_pressed = t >= 15.0 && t < 16.0;
        now.reset_pressed = t >= 18.0 && t < 18.1;

        // The planner: 0.5 m/s, except for its bugs.
        std::optional<Cmd> planned = Cmd{0.5, 0.0};
        if (t >= 2.0 && t < 2.5) planned = Cmd{3.0, 0.0};             // a wild speed
        if (t >= 4.0 && t < 4.2) planned = Cmd{std::nan(""), 0.0};    // a calculation gone wrong
        if (t >= 6.0 && t < 7.5) planned.reset();                     // it hangs: nothing is sent

        bool computer_alive = t < 21.0;   // at 21 s the main computer freezes completely
        std::string acted;
        Cmd sent;
        if (computer_alive) {
            Cmd c = watchdog.filter(planned, t, watchdog_why);
            if (!watchdog_why.empty()) acted += "watchdog: " + watchdog_why + "; ";
            for (auto& layer : chain) {
                c = layer->filter(c, now);
                if (!layer->why.empty()) acted += std::string(layer->name()) + ": " + layer->why + "; ";
            }
            sent = c;
            board.receive(sent, t);
        }
        board.step(t, dt);
        if (board.timed_out) acted += "motor board: no command for " + std::to_string(int((t - board.last_frame) * 1000 + 0.5)) + " ms; ";
        if (!acted.empty()) acted.resize(acted.size() - 2);

        char plan[16];
        if (!planned) std::snprintf(plan, sizeof plan, "%7s", "-");
        else std::snprintf(plan, sizeof plan, "%7.2f", planned->v);
        char line[256];
        std::snprintf(line, sizeof line, "%s  %s", plan, acted.c_str());
        std::string key = (planned ? (std::isnan(planned->v) ? "nan" : std::to_string(planned->v)) : "-") + "|" + acted.substr(0, acted.find(" for "));
        if (key != last_line || k % 40 == 0) {
            char out[16];
            if (computer_alive) std::snprintf(out, sizeof out, "%5.2f", sent.v);
            else std::snprintf(out, sizeof out, "%5s", "-");
            std::printf("%5.2f  %s  %s  %5.2f  %5.2f  %s\n", t, plan, out, board.v, x, acted.c_str());
            last_line = key;
        }
        x += board.v * dt;
    }
}
```

```output
    t  planner  sent   speed     x  what acted
 0.00     0.50   0.03   0.03   0.00  smoother: ramping
 0.95     0.50   0.50   0.50   0.24  
 2.00     3.00   0.50   0.50   0.76  guard: limited to 0.50 m/s
 2.50     0.50   0.50   0.50   1.01  
 4.00      nan   0.45   0.45   1.76  guard: not a number; smoother: ramping
 4.20     0.50   0.33   0.33   1.84  smoother: ramping
 4.55     0.50   0.50   0.50   1.98  
 6.00        -   0.50   0.50   2.70  
 6.50        -   0.45   0.45   2.95  watchdog: no command for 550 ms; smoother: ramping
 7.50     0.50   0.03   0.03   3.06  smoother: ramping
 8.00     0.50   0.27   0.27   3.13  smoother: ramping
 8.45     0.50   0.50   0.50   3.30  
 9.45     0.50   0.20   0.40   3.80  collision: slow zone
10.00     0.50   0.20   0.20   3.93  collision: slow zone
12.00     0.50   0.20   0.20   4.33  collision: slow zone
12.40     0.50   0.00   0.10   4.41  collision: stop zone
13.00     0.50   0.50   0.10   4.41  
14.00     0.50   0.50   0.50   4.86  
15.00     0.50   0.00   0.40   5.36  e-stop: pressed
16.00     0.50   0.00   0.00   5.41  e-stop: latched until reset
18.00     0.50   0.50   0.10   5.41  
20.00     0.50   0.50   0.50   6.36  
21.20     0.50      -   0.40   6.96  motor board: no command for 250 ms
22.00     0.50      -   0.00   7.01  motor board: no command for 1050 ms
```

Read it from the top:

- **0 s**: the smoother ramps the speed up from rest at 0.5 m/s², reaching 0.5 m/s at 0.95 s.
- **2 s**: the planner asks for 3 m/s; the guard sends 0.5. The robot never notices.
- **4 s**: `NaN`. The guard turns it into a stop, and the smoother turns the stop into a gentle slowdown: 0.45 m/s, then 0.33 by the time the planner makes sense again at 4.2 s; back to 0.5 by 4.55 s.
- **6 s**: the planner goes silent. For half a second nothing changes: the watchdog waits, because a command can be a little late without anything being wrong. At 6.5 s it has heard nothing for 550 ms and sends zero; the smoother brings the robot down to 0.03 m/s by 7.5 s, when the planner comes back.
- **9.45 s**: the person is within 1.0 m: the collision monitor sends 0.4 of the speed, 0.2 m/s. At 12.4 s they are within 0.4 m: it sends zero, and the robot stops at 4.41 m, 0.39 m short of them. When they step away at 13 s it drives on.
- **15 s**: e-stop. The command drops to zero at once, and the wheels stop as fast as the motors can, by 16 s, 5 cm further on. At 16 s the button is released, but the latch holds; only the reset at 18 s lets the robot go.
- **21 s**: the computer freezes; the column `sent` shows `-`, nothing. Nothing in the software can act now. At 21.20 s the motor board has heard nothing for 250 ms (more than its 0.2 s, at its next tick) and stops the motors itself. The robot stops at 7.01 m.

### Where each layer goes

The order of the chain was chosen, and it matters:

- The watchdog and the guard come **before** the smoother, so their stops are gentle. A planner that hangs for half a second is not an emergency; a robot that slams on its brakes every time a message is late is a robot that tips over its load.
- The collision monitor and the e-stop come **after** the smoother, so their stops are immediate. A person in the stop zone, or a hand on the e-stop, is an emergency, and the only limit left is what the motors can do. Nav2 puts its collision monitor after its velocity smoother for this reason.
- The motor board is last because it is the only layer that works when the computer does not.

Notice the cost of the second rule, in the output. When the person steps away at 13 s, and when the e-stop is reset at 18 s, the `sent` speed jumps straight back to 0.5, and the wheels follow at the motors' 2 m/s², four times the smoother's limit. The smoother never knew the robot had stopped: it was still sending 0.5, and the layers after it cut that to zero. Task 2 is about this.

::: scene safety
:::

Play it, then change one thing at a time: a watchdog timeout of 2 s, the e-stop before the smoother, a smoother that starts from the measured speed, a slow zone that caps the speed. Each row of the chart is a layer; it is coloured while that layer is changing the command.

## In ROS 2

Every layer here has a counterpart in ROS 2, so on a ROS 2 robot you seldom write these from nothing:

| Here | In ROS 2 |
|---|---|
| Watchdog | `diff_drive_controller`'s `cmd_vel_timeout` (0.5 s by default): no command for that long, it stops the wheels |
| Guard | the controllers' speed and acceleration limits; also checked in the velocity smoother |
| Smoother | `nav2_velocity_smoother`, with `feedback: OPEN_LOOP` (from its own last output) or `CLOSED_LOOP` (from odometry) |
| Collision monitor | `nav2_collision_monitor`: polygons round the robot with actions `stop`, `slowdown`, and others |
| Choosing between senders | `twist_mux`: several command topics (joystick, planner, dashboard) with priorities, and "lock" topics that stop all of them, an e-stop among them |
| Heartbeats | Nav2's lifecycle manager keeps a **bond**, a heartbeat, with each server, and brings the system down if one stops answering |

**Lifecycle nodes** are ROS 2's answer to "is this node ready?": a managed node starts unconfigured, is configured (reads its parameters, opens its devices), then activated (starts publishing), and can be deactivated and cleaned up again, under control of a manager. A robot does not start driving until every node it needs reports that it is active.

## Below the software

Every layer so far is code, and code can be wrong. Robots that work near people have layers that are not code, or are code held to much stricter rules:

- **The emergency stop button** is wired so that pressing it **cuts power to the motors**, through a safety relay, not so that it asks the software to stop. The button's contacts open when pressed, so a cut wire also stops the robot: the wiring fails safe too. Motor drives often have an input for this called **Safe Torque Off**.
- **Safety-rated sensors**, such as safety laser scanners, check their own protective fields and switch an output that cuts the motors, without the robot's computer.
- **Standards** say how good these have to be: ISO 13850 for emergency stops, ISO 13849 and IEC 61508 for safety functions in general, and ISO 3691-4 for driverless industrial vehicles. Building to them is a field of its own, functional safety. The point here is only that the software layers of this lesson are **not** what makes a robot safe near people; they make it well behaved, and they stop most trouble before the hardware has to.

::: warn Common mistakes at this stage
- **No watchdog.** The robot does whatever it was last told, for ever. This is the most common fault in student robots, and lesson 13.3's rover had it.
- **A watchdog that watches the wrong thing.** If a hung planner's timer keeps re-sending its last command, messages keep arriving and the watchdog is happy. Check that commands are fresh: give them a time stamp (`geometry_msgs/msg/TwistStamped`) or a sequence number.
- **An e-stop that resets itself** when the button is released. Latch it.
- **Smoothing an emergency stop.** Put emergency layers after the smoother.
- **Trusting one layer to do everything.** Each catches different faults; together they overlap.
- **Calling software an emergency stop.** It is a stop. The emergency stop cuts power.
:::

## Tasks

::: task 2 A longer watchdog
Set the watchdog's timeout to 2 s. What happens while the planner is silent? Is that better or worse?

::: solution
Nothing catches the silence: the planner is quiet for 1.5 s, less than 2 s, so the robot drives on at 0.5 m/s, blind to whatever the planner would have done, and goes 0.75 m with nobody in charge. The rest of the run changes too: it reaches the person earlier, at 9.0 s, and stops at the same 4.41 m. A timeout must be longer than the gaps that happen when all is well (a few missed messages, a slow moment) and short enough that the distance covered in it is safe: 0.5 s at 0.5 m/s is 0.25 m. Faster robots need shorter timeouts.
:::
:::

::: task 3 The smoother that did not know
After the e-stop is reset at 18 s, the robot lurches back to full speed at 2 m/s². Make the smoother start from the robot's measured speed instead of its own last output (add `measured_v` to `Inputs`, set it from `board.v`, and use it in `Smoother::filter`). Does the lurch go? What new problem appears?

::: solution
The lurch goes: after the reset the robot ramps up at 0.5 m/s², 0.03 at 18.00 s to 0.50 at 18.95 s. But in the slow zone the robot now crawls: 0.30 m/s at 9.5 s, 0.02 m/s by 10 s, and it is still 0.9 m from the person, at 3.91 m, when they leave at 13 s. Each tick the smoother starts from the measured speed, which the collision monitor has already cut to 0.4 of what it was, and the monitor cuts it to 0.4 again: the speed shrinks every tick. Each layer is right on its own; together they are wrong. The fix is in the monitor: in the slow zone, cap the speed at 0.2 m/s instead of multiplying it by 0.4:

```cpp
if (now.nearest_ahead < slow_ && in.v > 0.5 * ratio_) { why = "slow zone"; return {0.5 * ratio_, in.w}; }
```

With both changes the robot slows to 0.2 m/s, stops 0.39 m from the person at 4.41 m, and ramps up gently after the person leaves and after the reset. Faults between layers are found only by running them together, which is why this lesson's program runs the whole chain, not each layer alone.
:::
:::

::: task 3 The e-stop before the smoother
Move the e-stop latch to just after the guard, before the smoother. What changes at 15 s, and at 18 s?

::: solution
At 15 s the smoother now ramps the e-stop's zero: the robot slows at 1 m/s² and stops at 15.45 s, 0.11 m after the button was pressed, against 0.05 m when the e-stop came last. At 18 s there is no lurch, because the smoother saw the stop and ramps up from it. A gentler restart is not worth twice the stopping distance in an emergency; the fix for the restart is task 2's, not this.
:::
:::

::: task 4 A stuck sender
The planner's thread hangs, but its timer keeps publishing the last command, 0.5 m/s, 20 times a second. Which layer notices? Design a change so that one does.

::: solution
None. Commands keep arriving, so the watchdog is satisfied, and they are sensible, so the guard is too. The robot drives on until the collision monitor or a wall stops it. The watchdog must check that commands are **new**, not just that messages arrive: the planner stamps each command with the time it was computed (ROS 2's `TwistStamped` has a header with a stamp), and the watchdog treats a command whose stamp is more than 0.5 s old like no command at all. A sequence number that must keep changing does the same. Heartbeats in general have this problem: they must come from the part of the program that does the work, not from a timer that runs whatever the work is doing.
:::
:::

## Check yourself

::: check
Q: The planner hangs and sends nothing. Which layer stops the robot?
* The watchdog, after its timeout
- The guard
- The collision monitor
Why: Only the watchdog notices that nothing is coming.

Q: Why does the e-stop latch stay stopped after the button is released?
* So the robot moves again only when someone deliberately resets it, not by surprise
- Because the button sticks
- To save power
Why: A machine that restarts on its own is dangerous to whoever is near it.

Q: Why does the collision monitor come after the smoother?
* So that its stop is immediate, limited only by the motors
- So that it can see the smoothed speed
- It does not matter
Why: Emergency layers must not be slowed down by comfort layers.

Q: The main computer freezes. What stops the robot?
* The motor board's own timeout, in its firmware
- The watchdog
- The e-stop latch
Why: Every software layer on the frozen computer is frozen with it.

Q: What makes an emergency stop button safe even if all the software is wrong?
* It cuts the motors' power, through a safety relay, and its contacts open when pressed
- It sends a message with a high priority
- It is red
Why: A software stop is useful, but it is not an emergency stop.
:::

## Key terms

| Term | Meaning |
|---|---|
| Fail safe | When a part is unsure or broken, the result is the safe state: stopped. |
| Watchdog | Stops the robot when commands stop coming for longer than a timeout. |
| Guard | Rejects commands that are not numbers and clamps the rest to limits. |
| Velocity smoother | Changes the speed no faster than set limits; open loop from its own output, closed loop from the measured speed. |
| Collision monitor | Slows or stops the robot when something is inside zones round it. |
| Latch | Stays in a state once triggered, until deliberately reset. |
| Emergency stop | A button that cuts the motors' power; in software, a latched stop. |
| Heartbeat | A regular message that says "still working"; its absence is the alarm. |
| Lifecycle node | A ROS 2 node with managed states: unconfigured, inactive, active, finalized. |
| twist_mux | Chooses between several speed command topics by priority, with lock topics that stop them all. |
| Safe Torque Off | A motor drive input that removes the motor's power when opened. |
| Functional safety | The discipline, and standards, of making safety functions reliable enough. |
