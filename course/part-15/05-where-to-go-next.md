title: Where to go next
minutes: 60
robot: Fifteen parts ago, a robot was something that did what it was told, in order. Since then you have written the code that counts its wheel turns, filters its sensors, knows where it is, plans where to go, holds an arm against gravity, keeps a body upright and learns from a person and from trial. This last lesson puts those pieces together as the layers of one robot's software, says plainly what the course simplified and why, and maps the paths that lead on from here: the books, the software and the projects that turn what you can now do into what robotics engineers do every day.
can:
  - draw the layers of a robot's software and name the lessons that built each one
  - say what this course simplified, and what a real robot adds at each point
  - choose a direction to study next, with a book and a piece of software to start from
  - plan a first real robot project in stages, each one testable on its own
---

## Before you start

::: check
Q: In lesson 13.1, how do the parts of a ROS 2 robot talk to each other?
* As separate nodes, publishing and subscribing to named topics
- By calling each other's functions directly
- Through one shared global variable
Why: The layers in this lesson are, on a real robot, mostly separate nodes.

Q: In lesson 6.2, why test the speed limiter before it drives anything?
* So a mistake is found by a test that fails, not by a robot that hits something
- Because tests make the program faster
- Because the compiler requires it
Why: Every path beyond this course depends on code that can be trusted.
:::

## The layers of one robot

A working robot is many programs, each doing one job, each trusting the ones below it. Drawn from the motors up, a mobile robot's software looks like this, and every layer is one this course built.

| Layer | What it does | Where you built it |
|---|---|---|
| The language | Types, memory, classes, the standard library, building and testing | Parts 1 to 5; 6.1 to 6.3 |
| Hardware and drivers | Bytes to and from motors and sensors, on time, on threads, without leaking a port | 4.3, 6.4 to 6.6, 13.5 |
| Geometry | Points, frames, rotations and transforms between sensor, robot and world | Part 7 |
| Models of motion | How wheels, cars, arms and bodies move when driven | Part 8; 14.1; 15.1, 15.2 |
| Sensing and estimation | Turning noisy readings into a best guess and how much to trust it | 5.2; Part 10 |
| Localisation and mapping | Where the robot is, and what the world around it looks like | Part 11 |
| Planning | A path from here to there that the robot can follow without hitting anything | Part 12; 14.5 |
| Control | Forces and speeds that make the robot follow the plan, now | Part 9; 14.4; 15.1 |
| Behaviour | What the robot is doing and what it does next: states, tasks, recovery | 2.4, 6.7, 13.6, 14.6 |
| Safety | What stops the robot when everything above has gone wrong | 1.7, 13.4 |
| Communication | Each layer as a node; messages between them; the same code in simulation and on the robot | 13.1 to 13.3 |
| Learning | Behaviour fitted from a person's examples, or found by trial | 15.3, 15.4 |

Lesson 13.6's rover used nearly every row at once: a map of an office (made in real life by Part 11's methods), a costmap and A* from Part 12, pure pursuit from Part 9, a safety layer from 13.4, all as ROS 2 nodes in a simulated world. Lesson 14.6 did the same for an arm. If you can explain each row of the table, with an example from your own code, you understand how a robot's software is put together. That is the main thing this course set out to teach.

## What was simplified, on purpose

Every lesson made choices so that one idea could be seen clearly. A real robot undoes those choices, and knowing which ones were made is what stops a working simulation from becoming a surprise in a corridor.

- **The physics was simple.** Most simulations were stepped with semi-implicit Euler (8.6) on a flat floor, wheels did what they were told, and nothing touched anything except in Gazebo (13.3). Real robots slip, bounce, wear their tyres and meet carpet. Contact, the hardest part of physics to simulate, was left out almost entirely: the legs of 15.2 were kinematic, and nothing in this course pushed on anything it had to feel.
- **The noise was polite.** Sensor errors were Gaussian, independent and drawn from a fixed seed, so every run could be checked. Real sensors also give outliers, biases that drift with temperature, readings that arrive late or twice, and errors that are correlated with each other and with the robot's own motion.
- **Time was free.** Most programs ran as fast as they could in simulated time. On a robot, the loop has a deadline, and missing it is a bug. Lesson 15.4 showed what 30 ms of delay does to gains designed without it. Real systems measure their timing, and the ones that must not miss a deadline run on real-time operating systems.
- **Estimation stopped at the start of the hard part.** The Kalman filters were linear; the extended Kalman filter was named, not built. SLAM was relaxation on a pose graph (11.6). Real systems use the extended or unscented Kalman filter, factor graphs solved by nonlinear least squares, and cameras alongside or instead of lidar.
- **Control was classical.** PID, pure pursuit and LQR are the foundation and they are everywhere, but legged robots and fast vehicles today also use **model predictive control**, which solves an optimisation every few milliseconds over the next second of motion, and arms that touch things use **force and impedance control**, which this course did not reach.
- **The hardware was imaginary.** No lesson wired a motor driver, sized a battery, or chased electrical noise into a sensor line, and none met a robot's safety standards (ISO 10218 for industrial robots, ISO/TS 15066 for robots working beside people). These are as much a part of a robot as its code, and they are engineering disciplines of their own.
- **The learning was small.** Five lidar ranges and four gains, so the ideas could be seen in a page of code. Real learned policies have millions of weights, are trained in Python with GPU libraries, and are usually run on the robot from C++.

None of these simplifications changes what the lessons taught. They mark where the next layer of difficulty starts.

## Paths beyond

No one learns all of robotics. Most engineers go deep in one or two of the directions below and know enough of the rest to work with the people who went deep there. Each path names what to read, what to use, and a first step.

**Robot software with ROS 2.** Part 13 was the entry. Next: work through the official ROS 2 tutorials, then **Nav2** (the navigation stack 13.6 imitated) and **ros2_control** (the hardware interface 14.3 used). Learn to record and replay with `ros2 bag`, and to read a robot's state with RViz. First step: take 13.6's rover and run it with Nav2's own planners and controllers instead of yours, then compare their behaviour with yours in the same world.

**Manipulation.** Part 14 was the entry. Read *Modern Robotics* by Kevin Lynch and Frank Park (Cambridge, 2017; free online with video lectures), which teaches arm kinematics and dynamics with screw theory, a more powerful form of 14.1's transforms. Then **MoveIt 2**, which plans and executes arm motions with OMPL (14.5) underneath. Grasping and force control come after. First step: the MoveIt 2 tutorials, with the arm of 14.1 described in your own URDF.

**Estimation and SLAM.** Parts 10 and 11 were the entry. Read *Probabilistic Robotics* by Sebastian Thrun, Wolfram Burgard and Dieter Fox (MIT Press, 2005), the standard text, and *State Estimation for Robotics* by Timothy Barfoot (Cambridge, second edition 2024; free online). Libraries: **GTSAM**, **g2o** and **Ceres Solver** for the optimisation at the heart of modern SLAM. First step: build an extended Kalman filter for 10.6's robot, so its heading and position are estimated together, and compare it with the particle filter of 11.3.

**Control.** Part 9 and 15.1 were the entry. Read *Feedback Systems* by Karl Åström and Richard Murray (Princeton, second edition 2021; free online) for the theory under PID and LQR, then Russ Tedrake's *Underactuated Robotics* (MIT course notes, free online) for balancing, walking and trajectory optimisation, and *Model Predictive Control: Theory, Computation, and Design* by James Rawlings, David Mayne and Moritz Diehl (Nob Hill, second edition 2017; free online). First step: control 15.1's balancer with model predictive control and compare it with LQR at the 10 N limit, where MPC's ability to plan around a limit shows.

**Motion planning.** Part 12 and 14.5 were the entry. Read *Planning Algorithms* by Steven LaValle (Cambridge, 2006; free online). Then planners that respect how a robot can move: lattice planners, the hybrid A* in Nav2's Smac planner, and trajectory optimisation. First step: make 12.5's smoother respect lesson 8.2's car, and plan with the car's real turning circle.

**Learning for robots.** Lessons 15.3 and 15.4 were the entry. Read *Reinforcement Learning: An Introduction* by Richard Sutton and Andrew Barto (MIT Press, second edition 2018; free online). Learn Python and PyTorch, because that is where learning is done; simulators such as **MuJoCo** and **Isaac Lab** are where robot policies are trained. Then learn to run a trained network from C++ (ONNX Runtime and LibTorch both do), because that is where it meets the robot. First step: replace 15.4's four gains with a small neural network, train it with PPO in a simulator, and see how many more episodes it needs.

**Embedded and real-time C++.** Part 4 and lessons 5.5 and 6.4 to 6.6 were the entry. Much of a robot runs on microcontrollers: motor drivers, IMUs, battery monitors. There, memory is measured in kilobytes, the heap is often banned, and a missed deadline is a fault. Read *Making Embedded Systems* by Elecia White (O'Reilly, second edition 2024). Learn a microcontroller board's tools, **micro-ROS** to connect it to ROS 2, and Linux with real-time scheduling for the main computer. First step: move 6.6's serial protocol onto a microcontroller that reads a real encoder, and measure how steady its loop's timing is.

**Vision.** The course used lidar almost everywhere, but most robots also see with cameras. Read *Computer Vision: Algorithms and Applications* by Richard Szeliski (Springer, second edition 2022; free online), and use **OpenCV**. Camera calibration, measuring a real lens's focal length and distortion so that 14.6's pinhole model fits it, is the first skill. First step: calibrate a webcam and measure the distance to a printed marker of known size.

**Better C++.** This course taught the C++ a robot needs; there is more. Read *A Tour of C++* by Bjarne Stroustrup (third edition 2022) for the language as its designer sees it, *Effective Modern C++* by Scott Meyers (2014) for the reasons behind its rules, and *C++ Concurrency in Action* by Anthony Williams (second edition 2019) before writing more threads than 6.4's. Keep the **C++ Core Guidelines** (free online) to hand, and compile with warnings and the sanitizers on, as 6.1 and 6.4 did, always.

## Projects to build

Reading takes you only part of the way. The fastest way forward is one real robot, built in stages, each tested on its own before the next is added. Three outlines follow, each from the course's own lessons.

**A rover that maps a room.** Two DC motors with encoders, a motor driver, a small Linux computer, an IMU, and a low-cost 2D lidar.

1. Drive each wheel at a commanded speed with a PID loop (9.3, 9.4) on a microcontroller, talking to the computer over 6.6's protocol. Test: a wheel holds its speed under your hand's drag.
2. Odometry (8.1), fused with the IMU's heading (10.6). Test: drive a 2 m square and measure how far from the start it ends.
3. Wrap the driver, odometry and lidar as ROS 2 nodes (13.2), with a watchdog that stops the motors when commands stop (13.4). Test: kill the controlling node and see the robot stop.
4. Map a room with `slam_toolbox`, then navigate it with Nav2. Test: send it to five places and count the arrivals.

**A balancing robot.** Lesson 15.1, for real. Two geared motors with encoders, an IMU, a microcontroller, a frame you can change the height of.

1. The tilt from a complementary filter (10.3), printed while you tilt the robot by hand. Test: it reads 0 upright and does not drift.
2. Measure the masses and heights, write the model of 15.1, design LQR, and measure the loop's delay (15.4). Test: does it stand for a minute?
3. Shove it, and find the biggest push it survives. Raise the body and see how the gains must change.

**A desktop arm.** Four hobby servos, a camera above the table.

1. Forward and inverse kinematics for your arm's real link lengths (8.3, 8.4, 14.2). Test: command a point on the table and measure where the tip goes.
2. Smooth moves (14.3), with the servos' speed limits respected.
3. Find a coloured block with the camera (the calibration above), compute where it is in the arm's frame (Part 7), and pick it up (14.6). Test: ten blocks, ten places, and count.

Each project will fail at first in ways no simulation showed, and finding out why is the skill the whole course has been building towards. Keep a log, as lesson 5.6 did, of every run that went wrong. Read other people's code: the ROS 2 and Nav2 sources are open, and their issue trackers list problems marked for newcomers. Contributing a fix to software that real robots run is a good way to learn how professionals work.

## Final check

The last check covers the whole course, a question or two from each part. If one is hard, the lesson it names is the one to read again.

::: check
Q: (1.8, 5.5) A control loop must run 100 times a second. What does it do each time round?
* Reads its sensors, computes, commands its motors, then waits until the next 10 ms boundary
- Runs as fast as it can, and the robot slows it down
- Sleeps for exactly 10 ms after its work, however long the work took
Why: Sleeping a fixed time after the work makes the loop late by however long the work took.

Q: (2.5, 4.5) Why pass a lidar scan to a function as `const std::vector<double>&`?
* It is not copied, and the function cannot change it
- It makes the scan smaller
- It is required for vectors
Why: A reference avoids the copy; const promises not to change what was lent.

Q: (3.5) What does an interface with virtual functions let a robot program do?
* Use any kind of distance sensor through the same calls, choosing which at run time
- Run faster than with ordinary functions
- Avoid writing a class for each sensor
Why: The rest of the program depends on what a sensor does, not which one it is.

Q: (4.3) What does RAII guarantee for a serial port?
* It is closed when the object that owns it goes out of scope, even after an error
- It never fails to open
- It is opened only once in the whole program
Why: Cleanup that the language does for you cannot be forgotten.

Q: (6.3) Why test motor code against a fake motor?
* To test the logic on any computer, repeatably, with no hardware and no risk
- Because real motors cannot be tested
- To make the program smaller
Why: The fake shows the code exactly the situations you choose.

Q: (7.3) A point is seen by a lidar mounted on a robot. How is it found in the world frame?
* Transform it from the lidar's frame to the robot's, then from the robot's to the world's
- Add the robot's position to it
- Rotate it by the lidar's angle only
Why: Chained transforms, rotate then move, one frame at a time.

Q: (8.1, 11.1) Why does odometry alone drift without bound?
* Each small error in the wheel turns is added to all the later poses, and nothing corrects it
- Encoders lose counts over time
- The robot's wheels shrink
Why: Something outside the robot, a landmark or a map, is needed to correct it.

Q: (9.3, 9.4) What does integral windup do, and what prevents it?
* The integral grows while the motor is at its limit, then overshoots; stop integrating at the limit
- The derivative grows too large; filter it
- The proportional gain changes by itself; fix it
Why: A controller must know when its command is not being obeyed.

Q: (10.4) What does a Kalman filter's gain balance?
* How much it trusts its prediction against how much it trusts the new measurement
- The speed of the robot against its heading
- The sensor's range against its resolution
Why: Each is weighted by how uncertain it is.

Q: (11.3) Why can a particle filter hold several guesses at once, where a Kalman filter cannot?
* Its belief is a set of weighted samples, not a single mean and spread
- It uses more sensors
- It runs more often
Why: A robot in one of two identical corridors needs two guesses until something tells them apart.

Q: (12.3, 12.4) What makes A* faster than Dijkstra, and what does inflating a costmap add?
* A* searches towards the goal first; inflation keeps the path a robot's width from the walls
- A* uses a finer grid; inflation makes the map bigger
- A* skips walls; inflation removes small obstacles
Why: The heuristic guides the search; the inflation makes a point's path safe for a robot with a size.

Q: (13.4) Why does a watchdog stop the motors when commands stop arriving?
* A silent controller may have crashed, and a robot moving on its last command is not under control
- To save the battery
- Because ROS 2 requires it
Why: The safety layer assumes the layers above it can fail.

Q: (14.2) Why use damped least squares for inverse kinematics near a singularity?
* The plain inverse asks for huge joint speeds there; damping trades a little accuracy for calm motion
- It is faster to compute
- It finds every solution at once
Why: Near a singularity, some directions of the hand need impossible joint motion.

Q: (15.1) Why must a balancing robot roll backwards briefly before it can set off forwards?
* The body must first lean forwards, and only moving the base backwards under it makes it lean that way
- The motors can only start in reverse
- To build up speed
Why: Non-minimum phase: the first move is the wrong way.

Q: (15.3, 15.4) A learned controller scores well in testing and then fails on the robot. Name two reasons from Part 15.
* It met states its examples never showed, or the robot differs from the simulation it learned in
- It had too many examples, or its reward was too simple
- Its learning rate was too high, or it learned too fast
Why: Distribution shift and the reality gap are the two classic failures.
:::

## Tasks

::: task 2 Your own table
Take the table of layers and fill in a third column for a robot you know or want to build: for each layer, what that robot would use. Mark each entry as something you have built in this course, something you could build now, or something you would need to learn.

::: solution
There is no single answer. A good table is specific (not "a planner" but "A* on a 5 cm costmap, inflated by the robot's radius", 12.3 and 12.4), and honest about the third mark. For most first robots, the entries needing new learning are in the hardware and drivers row (a real motor driver, its wiring and power) and the sensing row (a real sensor's quirks): this course's simulations are kind there. Those are the best places to start the project, not the last.
:::
:::

::: task 3 One simplification, undone
Pick one simplification from this lesson and undo it in one of the course's programs. For example: give 11.3's lidar outliers (one reading in twenty replaced by a random range), or add 30 ms of delay to 9.5's pure pursuit, or a bias that drifts slowly to 10.6's gyro. Measure what breaks, then fix it.

::: solution
What breaks depends on the choice, which is the point: you will find out from a run, not from this text. Some outcomes to expect, as directions rather than results: outliers pull a particle filter's weights hard towards wrong particles unless the measurement model allows for them (a small floor on each reading's likelihood is the usual fix); delay makes pure pursuit weave, and a longer look-ahead calms it; a gyro bias that drifts is what the complementary filter and the Kalman filter's bias state of Part 10 are for. Write down the number that got worse and the number after the fix, as every lesson in this course has done.
:::
:::

::: task 4 A plan for the first project
Choose one of the three projects, or your own, and write its plan: the stages, what each stage's test is, what you need to buy or install, and which lesson each stage leans on. Keep each stage small enough to finish in a weekend.

::: solution
A plan is good when every stage ends in a test with a number (a wheel holds 0.5 m/s within 5%; the robot ends a 2 m square within 0.1 m of its start) and when no stage depends on a later one working. The rover's first stage should not need the lidar; the arm's first stage should not need the camera. If a stage fails its test, the plan tells you which lesson to reread. Expect the first two stages to take longer than all the rest, because they are where the real hardware is.
:::
:::

## Key terms

| Term | Meaning |
|---|---|
| Software stack | The layers of a robot's software, each relying on the ones below it. |
| Reality gap | Everything a real robot does that its simulation did not. |
| Extended Kalman filter | A Kalman filter for nonlinear motion and measurements, linearised around the current estimate at each step. |
| Factor graph | A pose graph's generalisation: unknowns linked by measurements, solved together by nonlinear least squares. |
| Model predictive control | Control that solves an optimisation over the next stretch of time at every step, and applies only its first move. |
| Force and impedance control | Controlling how hard an arm pushes, or how stiffly it gives, rather than where it is. |
| Real-time system | One in which a result that is late is wrong, however correct its value. |
| Microcontroller | A small computer on one chip that runs one program, close to the hardware, often without an operating system. |
