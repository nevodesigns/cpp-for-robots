# C++ for Robots: the plan

A free course that teaches C++ from the very beginning, using robots as the reason for every example. A reader who has never written a program should be able to start at lesson one. A reader who finishes should be able to write the software inside a real robot.

## What we learned from other open teaching projects

We read five well-known open-source courses before deciding how this one should work.

| Project | What it does well | What we take |
|---|---|---|
| javascript.info | Teaches a whole language on its own pages. One idea per section, a small example for each, examples you can run in the page, graded tasks with worked solutions under every chapter. | The teaching rhythm, runnable examples, tasks with solutions. |
| ai-engineering-from-scratch | Learning objectives at the top of every lesson, a short check before you start, a clear "build it yourself first" spine, a three-column reading layout, progress you can see. | Objectives, the check before and after, the layout. |
| The Odin Project | Plain lessons: an introduction, what you will be able to do, the lesson, an assignment, a knowledge check. | The plain structure and the honest assignments. |
| Web-Dev-For-Beginners | A quiz before and after every lesson, small tasks inside the lesson. | The before-and-after quiz. Not its emoji headings and filler, which get in a beginner's way. |
| rustlings | Small exercises that fail until you fix them. | Local exercises with tests, for the larger tasks. |

## How a lesson teaches

Every lesson follows the same shape, so a reader always knows where they are.

1. **The robot problem.** One concrete situation from a real robot: a battery that must not run flat, a wheel whose turns must become metres, a sensor reading that arrives as text.
2. **By the end you can.** Three to five things the reader will be able to do, written so they can check themselves.
3. **Before you start.** Two or three quick questions, to wake up what they already know.
4. **The lesson.** Short sections, one idea each. Every idea gets a plain explanation, a picture or analogy where it helps, and a small example. Examples marked as runnable have a Run button that compiles them and shows what they print, with nothing to install. The output recorded when the lesson was written is shown too, so the page still teaches with no connection.
5. **Common mistakes.** The errors beginners actually make with this idea, the message the compiler prints, and what it means.
6. **Tasks.** Three to six tasks, from easy to harder, each marked with how important it is. Every task has a worked solution, hidden until the reader asks for it.
7. **Check yourself.** A short quiz whose explanations teach, not just mark.
8. **Key terms.** The new words of the lesson, each in one sentence.

Writing rules, so the course reads like a person teaching, not like a machine:

- Plain words. A term is explained the first time it is used.
- Short sentences. No filler, no hype, no emoji, no em dashes.
- Every number in an example is one a real robot could have.
- Nothing sends the reader away to learn the topic somewhere else. Reference links are allowed at the end of a lesson, never in place of teaching.

## The curriculum

C++ comes first, because everything later is written in it. Every lesson in the C++ part uses a robot scenario. The robotics part comes after and uses the C++ the reader now has.

### Part 1. Your first programs (no install needed: every example runs in the page)

| # | Lesson | The robot problem |
|---|---|---|
| 1.1 | What a program is | A robot only does what it is told, in order |
| 1.2 | Your first program | Make the robot report that it is ready |
| 1.3 | Variables | What the robot remembers: its battery voltage, its speed |
| 1.4 | Types | Why a wheel count is a whole number and a voltage is not |
| 1.5 | Arithmetic | Turning wheel turns into metres travelled |
| 1.6 | Reading input | Taking a target distance from the operator |
| 1.7 | Decisions | Stop when an obstacle is too close |
| 1.8 | Loops | Doing the same check fifty times a second |
| 1.9 | Functions | One place that turns a wheel speed into a robot speed |
| 1.10 | Errors you will see | Reading what the compiler is telling you |

### Part 2. Organising data

| # | Lesson | The robot problem |
|---|---|---|
| 2.1 | Arrays and std::vector | A lidar scan: 360 distances, one per degree |
| 2.2 | Strings | A command from the operator arrives as text: "MOVE 1.5" |
| 2.3 | Structs | A pose: x, y and heading kept together |
| 2.4 | Enums and state | A robot is idle, driving or stopped, never two at once |
| 2.5 | References and const | Passing a big scan to a function without copying it |
| 2.6 | Splitting a program into files | A motor module and a sensor module |
| 2.7 | Building with CMake | One command that builds the whole robot program |

### Part 3. Classes

| # | Lesson | The robot problem |
|---|---|---|
| 3.1 | Classes and objects | A Motor that keeps its own speed and limits |
| 3.2 | Constructors and invariants | A motor that can never be created with a negative limit |
| 3.3 | Operators | Adding two 2D vectors as naturally as two numbers |
| 3.4 | Composition | A robot made of two motors and a sensor |
| 3.5 | Interfaces and virtual functions | Any kind of distance sensor behind one interface |

### Part 4. Memory and resources

| # | Lesson | The robot problem |
|---|---|---|
| 4.1 | The stack and the heap | Where the robot's data actually lives |
| 4.2 | Pointers | Pointing at a sensor that may not be connected |
| 4.3 | RAII | A serial port that always closes, even on an error |
| 4.4 | unique_ptr and shared_ptr | Who owns the camera driver |
| 4.5 | Moving instead of copying | Handing a camera frame on without copying a megabyte |

### Part 5. The standard library

| # | Lesson | The robot problem |
|---|---|---|
| 5.1 | Containers | Keeping the last 100 readings |
| 5.2 | Algorithms | The median of a noisy sensor |
| 5.3 | Lambdas | Filtering a scan with a rule written in one line |
| 5.4 | std::optional and errors | A reading that may not have arrived |
| 5.5 | Time with std::chrono | Running a loop at exactly 100 times a second |
| 5.6 | Files | Logging a run so it can be replayed |
| 5.7 | Templates | One filter for any kind of reading |

### Part 6. Programs that run for real

| # | Lesson | The robot problem |
|---|---|---|
| 6.1 | Using a debugger | Stopping the control loop at the moment it goes wrong |
| 6.2 | Testing | Proving the speed limiter works before it drives anything |
| 6.3 | Fakes | Testing motor code with no motor attached |
| 6.4 | Threads | A sensor read on its own thread while control runs |
| 6.5 | Sharing data safely | Two threads and one latest reading |
| 6.6 | Talking to hardware | Bytes over a serial port, framed and checked |
| 6.7 | Project: a robot controller | Everything so far, in one small robot program |

### Parts 7 to 15. Robotics, with your C++

Planned in detail once Parts 1 to 6 were written and checked (29 November 2026). They follow the robotics phases of robotics-cpp-from-scratch (06, 13 to 16, 17 to 21, 22 to 39), rewritten in this course's teaching style: a robot problem first, everything taught on the page, runnable examples checked by the checker, and a 2D/3D demo wherever the idea is something a robot does in space. Lessons that need tools the checker does not have (ROS 2, Gazebo, a cross-compiler) show their commands and output as text, and say so.

### Part 7. The maths of moving things

Where things are and which way they face, in 2D and 3D, as code you write yourself.

| # | Lesson | The robot problem |
|---|---|---|
| 7.1 | Points, vectors and frames | A lidar point, the robot and the map: three frames, one point |
| 7.2 | Rotation in 2D as a matrix | Turning a whole scan by the robot's heading at once |
| 7.3 | Transforms: rotate, then move | Chaining sensor to robot to world in one 3 by 3 matrix |
| 7.4 | Rotations in 3D | A camera tilted down, on a robot turned left |
| 7.5 | Quaternions | An IMU's orientation, without gimbal lock |
| 7.6 | A small maths library, then Eigen | Writing Vec3 and Mat3 yourself, then using the library robots use |

### Part 8. How robots move: kinematics

From wheel speeds and joint angles to where the robot goes and where the hand ends up.

| # | Lesson | The robot problem |
|---|---|---|
| 8.1 | Odometry for a differential drive | Adding up encoder ticks into a pose |
| 8.2 | Car-like robots: the bicycle model | Why a car cannot turn on the spot |
| 8.3 | A two-link arm: forward kinematics | Where the gripper is, from two joint angles |
| 8.4 | A two-link arm: inverse kinematics | Which angles put the gripper on the cup |
| 8.5 | Velocities and the Jacobian | How fast the hand moves when the joints turn |
| 8.6 | Simulating motion over time | Mass, force and integrating step by step |

### Part 9. Control

Making a robot do what it is told, and keep doing it when the world pushes back.

| # | Lesson | The robot problem |
|---|---|---|
| 9.1 | Open loop and closed loop | Why driving blind for 2 seconds does not give 1 metre |
| 9.2 | Proportional control | Steering towards a line, harder the further off |
| 9.3 | PI and PID | Removing the error a P controller leaves, without overshooting |
| 9.4 | Tuning, limits and windup | A controller that behaves when the motor is at full power |
| 9.5 | Following a path: pure pursuit | Chasing a point a little way ahead on the path |
| 9.6 | Cascaded control | A speed loop inside a position loop |

### Part 10. Sensors and filtering

What sensors really report, and how to get the truth out of noisy numbers.

| # | Lesson | The robot problem |
|---|---|---|
| 10.1 | Noise, mean and variance | How much to trust a reading |
| 10.2 | Encoders, gyros and accelerometers | Why a gyro drifts and an accelerometer shakes |
| 10.3 | Low-pass and complementary filters | A steady tilt angle from two imperfect sensors |
| 10.4 | The Kalman filter in one dimension | Blending a prediction with a measurement |
| 10.5 | A Kalman filter with matrices | Position and velocity, from position readings alone |
| 10.6 | Fusing odometry and an IMU | A heading better than either sensor alone |

### Part 11. Knowing where you are

Localisation and mapping: from dead reckoning to a robot that builds its own map.

| # | Lesson | The robot problem |
|---|---|---|
| 11.1 | Dead reckoning and drift | How odometry error grows, and why it cannot be fixed by itself |
| 11.2 | Landmarks | Correcting the pose from a beacon of known position |
| 11.3 | Particle filters | Hundreds of guesses, weighted by what the lidar sees |
| 11.4 | Occupancy grid maps | Building a map from scans and a known pose |
| 11.5 | Scan matching | Lining up two scans to measure how far the robot moved |
| 11.6 | SLAM, in outline | Mapping and localising at the same time |

### Part 12. Planning a path

Finding a way from here to there, around what is in the way.

| # | Lesson | The robot problem |
|---|---|---|
| 12.1 | Grids and graphs | Turning a map into something a search can walk |
| 12.2 | Breadth-first search and Dijkstra | The shortest way, square by square |
| 12.3 | A* | Searching towards the goal first |
| 12.4 | Costmaps and inflation | Keeping a robot's width away from walls |
| 12.5 | Smoothing a path | From a staircase of squares to a path a robot can drive |
| 12.6 | Avoiding what moves | A local planner that dodges a person in the corridor |

### Part 13. Robot software for real

The tools real robots are built with: ROS 2, simulators, and getting code onto the robot safely.

| # | Lesson | The robot problem |
|---|---|---|
| 13.1 | ROS 2: nodes, topics and messages | How the parts of lesson 6.7 talk in a real robot |
| 13.2 | A ROS 2 node in C++ | Publishing a scan and subscribing to speed commands |
| 13.3 | Simulation with Gazebo | The lesson 6.7 rover in a simulated world |
| 13.4 | Watchdogs and safety layers | What stops the robot when the software does not |
| 13.5 | Building for the robot's computer | Cross-compiling for an ARM board |
| 13.6 | Project: an autonomous rover | Mapping, planning and driving, in simulation |

### Part 14. Robot arms

Arms in three dimensions: geometry, motion, and picking things up.

| # | Lesson | The robot problem |
|---|---|---|
| 14.1 | Arm geometry in 3D | Describing any arm joint by joint |
| 14.2 | Inverse kinematics, numerically | Solving for six joints by small steps |
| 14.3 | Trajectories | Moving smoothly from one pose to another |
| 14.4 | Joint control | Holding a joint still against gravity |
| 14.5 | Not hitting things | Checking a motion against obstacles before making it |
| 14.6 | Project: pick and place | Finding a box, reaching it, moving it |

### Part 15. Legs and learning

Robots that balance, walk, and get better by trying.

| # | Lesson | The robot problem |
|---|---|---|
| 15.1 | Balance: the inverted pendulum | Why standing still is a control problem |
| 15.2 | Gaits | How four legs take turns |
| 15.3 | Learning from demonstrations | Copying a person's driving |
| 15.4 | Learning by trial | Rewards, and a controller found by search |
| 15.5 | Where to go next | What this course gave you, and the paths beyond it |

## The website

- Built from the lesson files by a small script with no dependencies. The output is plain files that any static host can serve.
- Three columns on a wide screen: the part's lessons, the lesson, and an outline of the lesson. One column on a phone.
- Light by default, dark if the reader prefers it.
- Progress is kept in the reader's browser. No accounts.
- Runnable examples use the public Compiler Explorer service to compile and run, and show the recorded output when it cannot be reached.
- Visual demos, wherever a picture teaches better than words: a robot driving, an arm reaching, a sensor scanning, a loop correcting. Every demo has a **2D** view (flat and exact, for reading values off) and a **3D** view the reader can turn with the mouse and zoom (to see the robot as it really is), with a switch between them, sliders for the numbers that matter, and a Play button where something moves. The 3D drawing is a few hundred lines of our own code, so the site needs no library and works offline. Each demo shows the same formula the lesson's C++ computes, so the picture and the code always agree.

## Order of work

1. This plan, the site builder, and the first three lessons of Part 1, to settle the look and the teaching voice.
2. The rest of Part 1, then Parts 2 to 6, one part at a time, each read through before the next starts.
3. The robotics parts, planned in detail once Part 6 is done.
