title: Building for the robot's computer
minutes: 70
robot: Every program in this course so far has run on the computer it was compiled on. A robot's computer is usually a small board, a Raspberry Pi or an NVIDIA Jetson, and its processor speaks a different language from your laptop's: ARM instead of x86. A program compiled on the laptop does not run on it. This lesson compiles for the board from the laptop, runs the result on the laptop through an emulator, and finds what really changes when the same source code runs on another processor: in this lesson's motor board decoder, one line that the compiler accepts without a warning makes the rover drive forwards at 2.4 m/s when it was told to back away at 0.16 m/s.
can:
  - say what an instruction set is, and why a program compiled for x86-64 does not run on an ARM board
  - cross-compile a program for aarch64 with g++ and with a CMake toolchain file, and check what a binary is for with `file`
  - run an ARM program on a laptop with qemu, and say what `-L` and binfmt do
  - name what changes between the two (the signedness of `char`, fused multiply-add, `long double`) and what does not (the sizes of `int`, `long` and pointers on 64-bit Linux, byte order)
  - deploy a program to a robot as a systemd service that starts on boot and restarts after a crash
  - choose how to build ROS 2 code for a board: on the board, in an arm64 container, or cross-compiled
---

## Before you start

::: check
Q: In lesson 6.6, what type held one raw byte from the serial port?
* `std::uint8_t`: exactly 8 bits, 0 to 255
- `char`
- `int`
Why: This lesson shows what goes wrong when code uses `char` instead.

Q: What does the compiler turn your C++ into?
* Machine code: instructions for one kind of processor
- A script that any computer can run
- Bytecode for a virtual machine
Why: Lesson 1.1. "One kind of processor" is what this lesson is about.
:::

## Two computers, two instruction sets

A processor does only what its **instructions** say: load a number from memory, multiply two numbers, jump to another instruction if a comparison came out true. Each kind of processor has its own list of instructions and its own way of writing each one as bytes: its **instruction set**, or architecture. A compiled program is a long list of these bytes. It means something only to processors of the instruction set it was compiled for.

Two instruction sets matter for robots:

| | x86-64 | aarch64 (64-bit ARM) |
|---|---|---|
| Where | most laptops and desktops, Intel and AMD | Raspberry Pi 4 and 5, NVIDIA Jetson, phones, Apple's M chips |
| Instruction length | 1 to 15 bytes, varying | always 4 bytes |
| Registers | 16 general, 16 for floating point (SSE) | 31 general, 32 for floating point |
| Also called | amd64, x64 | arm64, ARMv8-A |

A **register** is a small storage place inside the processor itself, where it keeps the numbers it is working on; reading memory is slow by comparison. The instruction set is not the whole story: a program is also built for an operating system, which loads it, gives it memory and lets it print. A Mac with an M chip is ARM, but its programs are macOS programs; they do not run on a Raspberry Pi running Linux. So a compiler names its target with a **target triple**, such as `aarch64-linux-gnu`: the processor, the operating system, and the system's C library and conventions (GNU's).

So there are two ways to build for the board. **Build on the board**: install the compiler there and build as you always have. It is simple, and it always matches, but a board is slow and short of memory, and big C++ projects take long on it. **Cross-compile**: build on the laptop with a compiler that runs on x86-64 and produces aarch64 code. It is fast, but it needs the right compiler and a copy of the board's libraries.

## The program

A motor board (lesson 6.6) sends frames of bytes. This one is three bytes: a start byte, `0xA5`; the speed the board asks for in centimetres a second; and a turn rate in degrees a second. Each of the last two is one byte holding a whole number from −128 to 127: `0xF0` is −16, back away slowly. The program decodes the frame and drives 10 s with lesson 8.1's motion, to see where the rover ends up.

```cpp file drive.cpp
// What the rover's computer does with a frame from its motor board: decode the speed and
// turn rate it asks for, then drive 10 s with them, working out where that leaves the rover.
#include <climits>
#include <cmath>
#include <cstdio>

struct Pose { double x, y, heading; };

// One step of lesson 8.1's motion: speed v (m/s), turn rate w (rad/s), for dt seconds.
Pose step(Pose p, double v, double w, double dt) {
    p.x += v * std::cos(p.heading) * dt;
    p.y += v * std::sin(p.heading) * dt;
    p.heading += w * dt;
    return p;
}

int main() {
    std::printf("this computer: char is %s, int %zu bytes, long %zu, pointer %zu\n",
                CHAR_MIN < 0 ? "signed" : "unsigned", sizeof(int), sizeof(long), sizeof(void*));

    // The frame: a start byte, then the speed in cm/s and the turn rate in degrees a second,
    // each one byte, -128 to 127. This one says: back up slowly, turning a little.
    const char frame[3] = {char(0xA5), char(0xF0), char(0x0A)};
    int speed_cm = frame[1];
    int turn_deg = frame[2];
    double v = speed_cm / 100.0;
    double w = turn_deg * 3.141592653589793 / 180.0;
    std::printf("frame A5 F0 0A: speed %d cm/s, turn %d deg/s\n", speed_cm, turn_deg);

    Pose p{0, 0, 0};
    for (int i = 0; i < 10000; ++i) p = step(p, v, w, 0.001);
    std::printf("after 10 s: (%.6f, %.6f) m, facing %.6f rad\n", p.x, p.y, p.heading);
    std::printf("every digit: (%.17g, %.17g)\n", p.x, p.y);
}
```

`CHAR_MIN`, from `<climits>`, is the smallest value a `char` can hold: below zero if `char` is signed. Build and run it on the laptop as usual:

```bash run
g++ -std=c++17 -O2 -Wall -Wextra drive.cpp -o drive
./drive
```

```output
this computer: char is signed, int 4 bytes, long 8, pointer 8
frame A5 F0 0A: speed -16 cm/s, turn 10 deg/s
after 10 s: (-0.902899, -1.075843) m, facing 1.745329 rad
every digit: (-0.90289913563230839, -1.0758426080650947)
```

It backs away 1.4 m along a gentle curve, as the frame asked. `file` reads the start of a program file and says what it is:

```bash run
g++ -std=c++17 -O2 -Wall -Wextra drive.cpp -o drive
file -b drive | cut -d, -f1-2
```

```output
ELF 64-bit LSB pie executable, x86-64
```

ELF is the format of programs on Linux; LSB means least significant byte first (little endian, below); PIE, a position independent executable, one that can be loaded anywhere in memory. And x86-64: on the board, Linux would refuse to start it.

## A cross-compiler

On Ubuntu, the cross-compiler for 64-bit ARM is a package, with the board's C and C++ libraries alongside:

```bash
sudo apt install g++-aarch64-linux-gnu qemu-user-static
```

It is g++ with the target triple in front of its name: `aarch64-linux-gnu-g++`. It takes the same options. The libraries an aarch64 program links with, and the headers that go with them, live in `/usr/aarch64-linux-gnu`, away from the laptop's own.

```bash run arm
aarch64-linux-gnu-g++ -std=c++17 -O2 -Wall -Wextra drive.cpp -o drive_arm
file -b drive_arm | cut -d, -f1-2
```

```output
ELF 64-bit LSB pie executable, ARM aarch64
```

The same source, compiled without a warning, now a program for the board. To see the difference, compile one line, the left wheel's speed for a differential drive (lesson 8.1), to an object file (`-c`: compile, do not link) and **disassemble** it: `objdump -d` turns the bytes back into the names of the instructions.

```cpp file left_wheel.cpp
double left_wheel(double v, double w) { return v - w * 0.2; }
```

```bash run
g++ -O2 -c left_wheel.cpp -o left_wheel.o
objdump -d -M intel left_wheel.o | sed -n '/<_Z/,$p'
```

```output
0000000000000000 <_Z10left_wheeldd>:
   0:	f3 0f 1e fa          	endbr64 
   4:	f2 0f 59 0d 00 00 00 	mulsd  xmm1,QWORD PTR [rip+0x0]        # c <_Z10left_wheeldd+0xc>
   b:	00 
   c:	f2 0f 5c c1          	subsd  xmm0,xmm1
  10:	c3                   	ret    
```

```bash run arm
aarch64-linux-gnu-g++ -O2 -c left_wheel.cpp -o left_wheel.o
aarch64-linux-gnu-objdump -d left_wheel.o | sed -n '/<_Z/,$p'
```

```output
0000000000000000 <_Z10left_wheeldd>:
   0:	90000000 	adrp	x0, 0 <_Z10left_wheeldd>
   4:	fd400002 	ldr	d2, [x0]
   8:	1f428020 	fmsub	d0, d1, d2, d0
   c:	d65f03c0 	ret
```

Each line is one instruction: where it starts, its bytes, its name and what it works on. (`_Z10left_wheeldd` is the function's name as the compiler stores it, with its parameter types, two `double`s, in the `dd`.)

- **x86-64.** `endbr64` marks a place a jump may land, a protection against some attacks. `mulsd` multiplies `w`, in register `xmm1`, by 0.2, read from memory (the zeros are filled in when the program is linked). `subsd` subtracts that from `v`, in `xmm0`, which is where a `double` result is returned. `ret` returns. The four instructions are 4, 8, 4 and 1 bytes long.
- **aarch64.** `adrp` and `ldr` load 0.2 from memory into register `d2`. `fmsub` does the whole calculation in one instruction: `d0 = d0 − d1 × d2`. `ret` returns. Every instruction is 4 bytes.

`fmsub` is a **fused multiply-add** (FMA): it multiplies and subtracts in one step and rounds the result once, where `mulsd` then `subsd` round twice. Remember that; it comes back below.

## Running it on the laptop: qemu

**qemu** is an emulator: a program that reads another processor's instructions and does what they say, using the laptop's. `qemu-aarch64-static` runs one Linux aarch64 program. The program needs the aarch64 C library, so `-L` tells qemu where the board's files are:

```bash run arm
aarch64-linux-gnu-g++ -std=c++17 -O2 -Wall -Wextra drive.cpp -o drive_arm
qemu-aarch64-static -L /usr/aarch64-linux-gnu ./drive_arm
```

```output
this computer: char is unsigned, int 4 bytes, long 8, pointer 8
frame A5 F0 0A: speed 240 cm/s, turn 10 deg/s
after 10 s: (13.543487, 16.137639) m, facing 1.745329 rad
every digit: (13.543487034484677, 16.137639120976431)
```

The same program, from the same source, asks for 240 cm/s: 2.4 m/s forwards, the opposite direction, fifteen times the speed. On the board, the rover would drive through the far wall of the room. And `-Wall -Wextra` said nothing.

::: scene crossbuild
:::

## What happened: char

The C++ standard has three character types: `signed char`, `unsigned char`, and plain `char`, which is one of the other two, and **the standard leaves it to each platform to say which**. On x86-64 Linux, plain `char` is signed: −128 to 127. On ARM Linux it is unsigned: 0 to 255. The byte `0xF0` is 11110000 in binary. As a signed byte it means −16; as an unsigned byte, 240. `int speed_cm = frame[1];` turns the `char` into an `int`, and keeps whichever meaning the platform gave it.

The code was wrong on both computers. It was only lucky on one. Lesson 6.6 used fixed-size types for bytes, and this is why: `std::uint8_t` is a raw byte everywhere, and `std::int8_t` is a signed byte everywhere. The fix says what the protocol says, a byte that holds a signed number:

```cpp file drive.cpp
// What the rover's computer does with a frame from its motor board: decode the speed and
// turn rate it asks for, then drive 10 s with them, working out where that leaves the rover.
#include <climits>
#include <cmath>
#include <cstdint>
#include <cstdio>

struct Pose { double x, y, heading; };

// One step of lesson 8.1's motion: speed v (m/s), turn rate w (rad/s), for dt seconds.
Pose step(Pose p, double v, double w, double dt) {
    p.x += v * std::cos(p.heading) * dt;
    p.y += v * std::sin(p.heading) * dt;
    p.heading += w * dt;
    return p;
}

int main() {
    std::printf("this computer: char is %s, int %zu bytes, long %zu, pointer %zu\n",
                CHAR_MIN < 0 ? "signed" : "unsigned", sizeof(int), sizeof(long), sizeof(void*));

    // The frame: a start byte, then the speed in cm/s and the turn rate in degrees a second,
    // each one byte, -128 to 127. This one says: back up slowly, turning a little.
    const std::uint8_t frame[3] = {0xA5, 0xF0, 0x0A};
    int speed_cm = std::int8_t(frame[1]);
    int turn_deg = std::int8_t(frame[2]);
    double v = speed_cm / 100.0;
    double w = turn_deg * 3.141592653589793 / 180.0;
    std::printf("frame A5 F0 0A: speed %d cm/s, turn %d deg/s\n", speed_cm, turn_deg);

    Pose p{0, 0, 0};
    for (int i = 0; i < 10000; ++i) p = step(p, v, w, 0.001);
    std::printf("after 10 s: (%.6f, %.6f) m, facing %.6f rad\n", p.x, p.y, p.heading);
    std::printf("every digit: (%.17g, %.17g)\n", p.x, p.y);
}
```

`std::int8_t(frame[1])` turns the byte 240 into the signed byte −16. (Before C++20 the standard left even this to the platform; every compiler in use does it this way, and C++20 made it the rule.) Build it for both, save what each prints, and show the last line of each file:

```bash run arm
g++ -std=c++17 -O2 -Wall -Wextra drive.cpp -o drive
aarch64-linux-gnu-g++ -std=c++17 -O2 -Wall -Wextra drive.cpp -o drive_arm
./drive > laptop.txt
qemu-aarch64-static -L /usr/aarch64-linux-gnu ./drive_arm > board.txt
sed -n 2,3p board.txt
```

```output
frame A5 F0 0A: speed -16 cm/s, turn 10 deg/s
after 10 s: (-0.902899, -1.075843) m, facing 1.745329 rad
```

The board now backs away, to the same place to the micrometre. Now every digit:

```bash run arm
g++ -std=c++17 -O2 -Wall -Wextra drive.cpp -o drive
aarch64-linux-gnu-g++ -std=c++17 -O2 -Wall -Wextra drive.cpp -o drive_arm
./drive > laptop.txt
qemu-aarch64-static -L /usr/aarch64-linux-gnu ./drive_arm > board.txt
tail -n 1 laptop.txt board.txt
```

```output
==> laptop.txt <==
every digit: (-0.90289913563230839, -1.0758426080650947)

==> board.txt <==
every digit: (-0.9028991356323085, -1.0758426080650947)
```

## What happened: fused multiply-add

The x coordinate differs in its sixteenth significant digit. That is the fused multiply-add. `p.x += v * std::cos(p.heading) * dt` is a multiply followed by an add, and on aarch64 GCC does it as one fused instruction, rounding once instead of twice. Each step's answer differs by at most a rounding, and over 10000 steps a few of those differences add up to the last digit. Neither answer is wrong. Both are within rounding of the true value, and fused is usually the closer of the two. They are just different, and a test that compares doubles exactly between laptop and board would fail.

x86-64 processors have had FMA instructions since about 2013, but GCC does not use them unless told to, because a program compiled for plain x86-64 must run on older processors as well. On aarch64, FMA is part of the base instruction set, so GCC uses it whenever it can, and this is GCC's choice, not something the standard requires. One option turns it off:

```bash run arm
g++ -std=c++17 -O2 -Wall -Wextra -ffp-contract=off drive.cpp -o drive
aarch64-linux-gnu-g++ -std=c++17 -O2 -Wall -Wextra -ffp-contract=off drive.cpp -o drive_arm
./drive > laptop.txt
qemu-aarch64-static -L /usr/aarch64-linux-gnu ./drive_arm > board.txt
tail -n 1 laptop.txt board.txt
```

```output
==> laptop.txt <==
every digit: (-0.90289913563230839, -1.0758426080650947)

==> board.txt <==
every digit: (-0.90289913563230839, -1.0758426080650947)
```

The same to the last bit. Here, with this compiler and these two maths libraries, that is all it took. But it is not a promise: `std::cos` and `std::sin` are not compiled here, they come ready-made from each system's maths library, and two libraries may round a hard case differently; another compiler, or another version, may order the same sums differently. Lesson 13.6 showed how one bit of difference can grow. So when a result must match between computers, compare with a tolerance (lesson 6.2), not digit for digit, and keep `-ffp-contract=off` for when you are hunting a difference. Here six digits agreed even with fusing on, and a micrometre is far below anything a wheel can measure.

## What does not change

Most of what you know carries over. On every 64-bit Linux, x86-64 or aarch64, the sizes are the same, a scheme called **LP64** (longs and pointers, 64 bits):

| Type | x86-64 Linux | aarch64 Linux |
|---|---|---|
| `char` | 1 byte, **signed** | 1 byte, **unsigned** |
| `short` | 2 | 2 |
| `int` | 4 | 4 |
| `long` | 8 | 8 |
| `long long` | 8 | 8 |
| pointer, `std::size_t` | 8 | 8 |
| `double` | 8 | 8 |
| `long double` | 16 bytes, 64 bits of precision | 16 bytes, 113 bits of precision |

(Each row was printed by the same program on both.) `long double` is the same size but a different number: on x86-64, 80-bit extended precision padded to 16 bytes; on aarch64, true 128-bit precision done in software, and slow. Do not use it in robot code that must run on both. And not every 64-bit system is LP64: on 64-bit Windows a `long` is 4 bytes. This is one more reason for the fixed-size types: `std::int32_t` is 4 bytes everywhere.

**Byte order** does not change either. A number bigger than one byte is stored least significant byte first on both (**little endian**, the LSB in `file`'s answer), so lesson 6.6's way of putting a 16-bit speed into two bytes gives the same bytes on both. Some network protocols and old processors send the most significant byte first (big endian); assembling numbers from bytes with shifts, as 6.6 did, is right whatever the processor does.

## A CMake toolchain file

Real projects are built with CMake (lesson 2.7). CMake learns that it is cross-compiling from a **toolchain file**: a few settings read before anything else.

```cmake file toolchain-aarch64.cmake
# Build for a 64-bit ARM Linux board, from an x86-64 Linux computer.
set(CMAKE_SYSTEM_NAME Linux)
set(CMAKE_SYSTEM_PROCESSOR aarch64)
set(CMAKE_C_COMPILER aarch64-linux-gnu-gcc)
set(CMAKE_CXX_COMPILER aarch64-linux-gnu-g++)

# Look for libraries and headers among the board's files, never the laptop's,
# but run programs (such as code generators) from the laptop.
set(CMAKE_FIND_ROOT_PATH /usr/aarch64-linux-gnu)
set(CMAKE_FIND_ROOT_PATH_MODE_PROGRAM NEVER)
set(CMAKE_FIND_ROOT_PATH_MODE_LIBRARY ONLY)
set(CMAKE_FIND_ROOT_PATH_MODE_INCLUDE ONLY)
set(CMAKE_FIND_ROOT_PATH_MODE_PACKAGE ONLY)

# Tests built for the board run on the laptop through qemu.
set(CMAKE_CROSSCOMPILING_EMULATOR qemu-aarch64-static -L /usr/aarch64-linux-gnu)
```

The `FIND_ROOT_PATH` lines matter. If `find_package` found the laptop's x86-64 copy of a library, the build would fail when linking, or worse, the program would be built against the wrong version of the library. The project's own CMakeLists.txt does not change at all; it says nothing about which processor it is for:

```cmake file CMakeLists.txt
cmake_minimum_required(VERSION 3.16)
project(rover_drive CXX)
set(CMAKE_CXX_STANDARD 17)
add_executable(drive drive.cpp)
```

One build folder for each target, the toolchain file given only for the board's:

```bash run arm
cmake -S . -B build-arm -DCMAKE_TOOLCHAIN_FILE=toolchain-aarch64.cmake > /dev/null
cmake --build build-arm > /dev/null
file -b build-arm/drive | cut -d, -f1-2
```

```output
ELF 64-bit LSB pie executable, ARM aarch64
```

## The board's libraries

A program uses libraries it does not contain: at least the C library, glibc, which holds `printf` and `cos`, and the C++ library. When the program starts on the board, the board's copies are loaded. So the copies you build against must be ones the board has, or older. glibc marks each function with the version that introduced it, and a program records the newest it needs:

```bash run arm
cmake -S . -B build-arm -DCMAKE_TOOLCHAIN_FILE=toolchain-aarch64.cmake > /dev/null
cmake --build build-arm > /dev/null
aarch64-linux-gnu-objdump -T build-arm/drive | grep -o "GLIBC_[0-9.]*" | sort -u -V
```

```output
GLIBC_2.17
GLIBC_2.34
```

This program needs glibc 2.34 or newer. Ubuntu 22.04 has 2.35 and Raspberry Pi OS (Debian 12) has 2.36, so it runs on both; on a board with an older system it would refuse to start, naming the version it is missing. glibc keeps old versions working, so build on the oldest system you must support, not the newest.

The cross-compiler's libraries are Ubuntu's. For anything beyond the basics, the libraries a robot program really uses (Eigen is only headers, but a camera driver or a YAML reader is not), the reliable source is the board itself: copy its `/usr` and `/lib` to the laptop, and point the compiler at the copy with `--sysroot`. That copy is called a **sysroot**. Keeping it in step with the board is the hard part of cross-compiling, and the reason many teams build in a container instead (below).

The other way out is a **static** program, with the libraries copied into it: `-static`. It runs on any aarch64 Linux whatever is installed, and qemu no longer needs `-L`. The cost is size: here 9 KB grew to 650 KB.

The `-L` matters because a normal (dynamic) ARM program starts by asking for the board's program loader, `/lib/ld-linux-aarch64.so.1`, and the laptop has none:

```bash run arm fails
aarch64-linux-gnu-g++ -std=c++17 -O2 drive.cpp -o drive_arm
qemu-aarch64-static ./drive_arm
```

qemu says it `Could not open '/lib/ld-linux-aarch64.so.1'`. Installing qemu-user-static also told the Linux kernel, through a feature called **binfmt_misc**, to hand any aarch64 program to qemu. So on this laptop `./drive_arm` on its own starts qemu, and fails the same way. A static program starts with a plain `./`.

## Deploying: copy, then a service

The program reaches the board over the network: `scp` copies files over SSH. A robot's program must also start when the board is switched on, with nobody logged in, and start again if it crashes. On Linux that is **systemd**'s job, the first program the kernel starts, which starts and watches all the others. A **unit file** describes the program:

```ini file rover.service
[Unit]
Description=Rover drive program
After=network-online.target

[Service]
ExecStart=/usr/local/bin/rover_drive
Restart=on-failure
RestartSec=2
User=rover

[Install]
WantedBy=multi-user.target
```

`ExecStart` is the program; `Restart=on-failure` starts it again, after 2 s, whenever it exits with an error or is killed by a crash; `User=rover` runs it as an ordinary user, not as root, so a fault in it cannot change the whole system; `WantedBy=multi-user.target` starts it at boot. On the board, once (these commands change the board, so they are shown, not run here):

```bash
scp build-arm/drive rover.service rover@rover.local:
ssh rover@rover.local
sudo install -m 755 drive /usr/local/bin/rover_drive
sudo cp rover.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now rover
journalctl -u rover -f
```

`enable --now` starts it now and at every boot; `journalctl -u rover -f` follows what it prints. A restart is not a fix: lesson 13.4's layers must stop the robot while its program is down, and the log says why it went down.

## ROS 2 on the board

ROS 2 Humble supports Ubuntu 22.04 on arm64 as fully as on amd64, so the usual way is to install Ubuntu 22.04 and ROS 2 on the board, copy the workspace's sources, and run `colcon build` there, as in lesson 13.2. On a Raspberry Pi a big workspace takes a long time and can run out of memory; `colcon build --parallel-workers 1` builds one package at a time, and `MAKEFLAGS=-j1` one file at a time.

The second way runs that same build on the laptop, in an **arm64 container**: a Docker image of Ubuntu with ROS 2 for arm64, run through qemu thanks to binfmt_misc:

```bash
docker run --rm --platform linux/arm64 -v "$PWD":/ws -w /ws ros:humble \
    bash -c "colcon build"
```

(Docker is not installed on the computer this course was checked on, so this is shown, not run.) Every instruction is emulated, so it is slower than a cross-compiler. But the libraries are exactly the board's and nothing needs setting up, and many teams build their robot software this way. The third way, cross-compiling the whole of ROS 2 with a sysroot and a toolchain file, is the fastest and the most work.

::: warn Common mistakes at this stage
- **Plain `char` for bytes.** Its sign depends on the platform. Use `std::uint8_t` for raw bytes and `std::int8_t` for small signed numbers.
- **Running the laptop's binary on the board.** Check with `file` what a program is for.
- **Linking against the laptop's libraries.** The toolchain file's `FIND_ROOT_PATH` settings keep the search among the board's.
- **Comparing doubles exactly** between computers, or even between compilers. Use a tolerance.
- **Building against a newer glibc than the board's.** Build on, or for, the oldest system you support.
- **Testing only on the laptop.** Run the tests on the board's instruction set too, at least through qemu, and on the board before it drives.
:::

## Tasks

::: task 2 Which bytes are safe?
Use the demo, or reason it out: for which values of the speed byte do the laptop and the board agree, with the original `char` code? What does that say about how such a bug hides?

::: solution
They agree for 0x00 to 0x7F (0 to 127), where the top bit is 0 and signed and unsigned mean the same. They disagree for 0x80 to 0xFF, every negative speed. A test that only drives forwards passes on both computers. The bug shows the first time the robot is told to back up, on the board, and nowhere else.
:::
:::

::: task 3 A compiler option instead
GCC has `-fsigned-char`, which makes plain `char` signed whatever the platform. Build the original `drive.cpp` for the board with it and run it. Why is the `std::int8_t` fix still the better one?

::: solution
With `-fsigned-char` the board reads `speed -16 cm/s, turn 10 deg/s` and backs away. But the fix is now in a build setting, not in the code: anyone who copies the file into another project, builds it with another compiler, or changes the CMakeLists.txt gets the bug back, and nothing in the source warns them. `std::int8_t` says what the protocol says, on every computer.
:::
:::

::: task 3 The laptop's turn to fuse
Build the fixed `drive.cpp` on the laptop with `-mfma`, which lets GCC use the laptop's FMA instructions. Compare its last line with the board's.

::: solution
`every digit: (-0.9028991356323085, -1.0758426080650947)`: the board's digits exactly. The difference was never x86 against ARM; it was fused against not fused. (`-march=native` would do the same on this laptop, along with other changes, and the program would then run only on processors as new as this one.)
:::
:::

::: task 4 Make the assumption loud
The original code assumes `char` is signed. Make it say so: add `static_assert(CHAR_MIN < 0, "...")` (lesson 5.7) above `main`, and build for both computers. What happens? When is this better than fixing the code?

::: solution
The laptop builds it as before. The board's build stops:

```text
drive.cpp:17:24: error: static assertion failed: this code reads bytes as char and needs char to be signed
```

A wrong assumption that stops the build is far better than one that drives the robot. Fixing the code is still better when you can. But in a large old codebase, where `char` bytes are everywhere and cannot all be fixed at once, the assertion makes sure the code never reaches a platform where it is wrong without someone noticing.
:::
:::

## Check yourself

::: check
Q: Why does a program compiled on an x86-64 laptop not run on a Raspberry Pi?
* Its machine code is x86-64 instructions, and the Pi's processor runs aarch64 instructions
- The Pi has less memory
- The Pi runs a different version of C++
Why: The same source has to be compiled again, for the other instruction set.

Q: What does `qemu-aarch64-static -L /usr/aarch64-linux-gnu ./drive_arm` do?
* Runs an aarch64 program on the laptop, emulating its instructions, with the board's libraries taken from that folder
- Copies the program to the board
- Converts the program to x86-64
Why: Emulation: qemu does what each ARM instruction says, using the laptop's processor.

Q: A byte `0xF0` read as plain `char` and turned into an `int` gives −16 on the laptop. What does it give on an ARM board?
* 240, because plain `char` is unsigned on ARM Linux
- −16
- It does not compile
Why: The standard leaves the sign of plain `char` to each platform.

Q: The same program gives different last digits on the laptop and the board. What is the right test?
* Compare with a tolerance
- Compare every digit
- Use `long double`
Why: Fused multiply-adds and different maths libraries change the last bits. Neither answer is wrong.

Q: What does `Restart=on-failure` in a systemd unit do?
* Starts the program again when it exits with an error or crashes
- Restarts the board
- Stops the robot
Why: It brings the program back, but the safety layers must stop the robot while it is down.
:::

## Key terms

| Term | Meaning |
|---|---|
| Instruction set | The instructions a kind of processor understands, and how each is written as bytes: x86-64, aarch64. |
| Register | A storage place inside the processor for the numbers it is working on. |
| Target triple | The processor, operating system and C library a program is built for: `aarch64-linux-gnu`. |
| Cross-compiler | A compiler that runs on one instruction set and produces programs for another. |
| Disassemble | Turn machine code back into the names of its instructions: `objdump -d`. |
| Fused multiply-add | One instruction that multiplies and adds with a single rounding. |
| Emulator | A program that runs another processor's programs: qemu. |
| binfmt_misc | A Linux feature that hands programs of a given format, such as aarch64, to a program that can run them. |
| LP64 | The type sizes of 64-bit Linux: `int` 4 bytes, `long` and pointers 8. |
| Little endian | Storing a number's least significant byte first, as both x86-64 and aarch64 Linux do. |
| Toolchain file | The CMake settings that say which compiler, processor and libraries to build for. |
| Sysroot | A copy of the board's libraries and headers on the laptop, to build against. |
| Static program | A program with its libraries copied into it, needing none on the computer it runs on. |
| systemd unit | A file that tells systemd how to start, watch and restart a program. |
