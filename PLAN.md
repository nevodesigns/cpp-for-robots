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
| 6.1 | Several files and CMake | Splitting the robot's code into motors, sensors and control |
| 6.2 | Using a debugger | Stopping the control loop at the moment it goes wrong |
| 6.3 | Testing | Proving the speed limiter works before it drives anything |
| 6.4 | Fakes | Testing motor code with no motor attached |
| 6.5 | Threads | A sensor read on its own thread while control runs |
| 6.6 | Sharing data safely | Two threads and one latest reading |
| 6.7 | Talking to hardware | Bytes over a serial port, framed and checked |
| 6.8 | Project: a robot controller | Everything so far, in one small robot program |

### Part 7 onward. Robotics with your C++

Planned after Part 6 is written and checked, in this order: the maths of position and rotation, how an arm moves (kinematics), control loops (PID), sensors and filtering, knowing where the robot is (estimation), planning a path, driving a wheeled robot, then arms, legged robots and robots that learn. These follow the robotics course in robotics-cpp-from-scratch, rewritten in this course's teaching style.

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
