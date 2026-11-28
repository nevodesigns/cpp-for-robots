title: RAII
minutes: 60
robot: The robot talks to its motor controller over a serial port. The port must be closed when the program is done with it, or the next program cannot open it. Worse, if the control loop fails halfway, say because the lidar stops sending, the motors must be stopped, whatever else happens. Code that remembers to tidy up on the normal path, and forgets on the one path nobody tested, is how robots end up driving into walls. This lesson makes tidying up automatic.
can:
  - say what a resource is, and why giving one back by hand goes wrong
  - write a class whose constructor takes a resource and whose destructor gives it back
  - stop a motor automatically when the code driving it ends, however it ends
  - forbid copying a class that owns a resource
  - recognise the standard library classes that already work this way
---

## Before you start

::: check
Q: When does a local object's destructor run (lesson 4.1)?
- Only when the program ends
* When its block ends, however the block is left
- When the variable is assigned
Why: That rule, which C++ keeps without exception, is what this whole lesson is built on.
:::

## Resources

A **resource** is anything a program takes and must give back: heap memory, an open file, a serial port, a network connection, a lock (lesson 6.5). On a robot, the motors count too: a motor that has been told to drive must be told to stop.

The obvious way is to give it back by hand:

```cpp run
#include <iostream>
#include <string>

void open_port() { std::cout << "  port opened\n"; }
void close_port() { std::cout << "  port closed\n"; }

bool send_command(const std::string& command) {
    open_port();
    if (command.empty()) {
        std::cout << "  empty command, giving up\n";
        return false;                     // returns without closing the port
    }
    std::cout << "  sent " << command << "\n";
    close_port();
    return true;
}

int main() {
    std::cout << "first:\n";
    send_command("MOVE 1.5");
    std::cout << "second:\n";
    send_command("");
}
```

```output
first:
  port opened
  sent MOVE 1.5
  port closed
second:
  port opened
  empty command, giving up
```

The second call opened the port and never closed it. Every early `return`, every `break`, and every error is another path out of the function, and each must remember to close. Sooner or later one does not.

## RAII

C++ already runs code on every path out of a block: destructors. So put the giving back in a destructor. A class that takes a resource in its constructor and gives it back in its destructor makes forgetting impossible:

```cpp run
#include <iostream>
#include <string>

class SerialPort {
public:
    explicit SerialPort(const std::string& device) : device_(device) {
        std::cout << "  opened " << device_ << "\n";
    }
    ~SerialPort() {
        std::cout << "  closed " << device_ << "\n";
    }
    SerialPort(const SerialPort&) = delete;
    SerialPort& operator=(const SerialPort&) = delete;

    void send(const std::string& text) {
        std::cout << "  sent " << text << "\n";
    }

private:
    std::string device_;
};

bool send_command(const std::string& command) {
    SerialPort port("/dev/ttyUSB0");
    if (command.empty()) {
        std::cout << "  empty command, giving up\n";
        return false;                     // the port closes here too
    }
    port.send(command);
    return true;
}

int main() {
    std::cout << "first:\n";
    send_command("MOVE 1.5");
    std::cout << "second:\n";
    send_command("");
}
```

```output
first:
  opened /dev/ttyUSB0
  sent MOVE 1.5
  closed /dev/ttyUSB0
second:
  opened /dev/ttyUSB0
  empty command, giving up
  closed /dev/ttyUSB0
```

`send_command` no longer closes anything. `port` is a local object, so its destructor runs at the end of the function, whichever `return` is taken. (`/dev/ttyUSB0` is what Linux usually calls the first USB serial adapter; this class only prints, but a real one would open the device in its constructor and close it in its destructor in exactly this shape.)

This pattern has a clumsy name: **RAII**, Resource Acquisition Is Initialisation. It means: taking a resource *is* making an object, so giving it back *is* destroying the object. It is the most important idea in C++. Everything in this lesson, and most of the standard library, is built on it.

## Stopping the motor, whatever happens

Here is the robot case. A control loop drives a motor. On the third tick, the lidar stops sending, and the code reports an error with `throw` (lesson 3.2). Whatever happens next, the motor must stop.

::: scene guard
guard: 1
:::

```cpp run
#include <iostream>
#include <stdexcept>

class Motor {
public:
    void set_speed(double mps) {
        speed_mps_ = mps;
        std::cout << "  motor speed " << mps << "\n";
    }
private:
    double speed_mps_ = 0.0;
};

class MotorGuard {
public:
    explicit MotorGuard(Motor& motor) : motor_(motor) {}
    ~MotorGuard() {
        motor_.set_speed(0.0);
        std::cout << "  guard: motor stopped\n";
    }
    MotorGuard(const MotorGuard&) = delete;
    MotorGuard& operator=(const MotorGuard&) = delete;
private:
    Motor& motor_;
};

void drive(Motor& motor) {
    MotorGuard guard(motor);
    for (int tick = 1; tick <= 5; ++tick) {
        motor.set_speed(0.5);
        if (tick == 3) {
            throw std::runtime_error("lidar stopped sending");
        }
    }
}

int main() {
    Motor motor;
    try {
        drive(motor);
    } catch (const std::runtime_error& e) {
        std::cout << "error: " << e.what() << "\n";
    }
}
```

```output
  motor speed 0.5
  motor speed 0.5
  motor speed 0.5
  motor speed 0
  guard: motor stopped
error: lidar stopped sending
```

When the error is thrown, `drive` is left at once, partway through the loop. As it is left, its local objects are destroyed, so `guard`'s destructor runs and stops the motor, *before* `main` even hears about the error. This leaving of blocks and destroying of their objects on the way out is called **stack unwinding**.

`try { ... } catch (...) { ... }` is how `main` hears about the error: if anything inside the `try` throws a `std::runtime_error`, the `catch` block runs, and `e.what()` is the message. Part 5 covers errors properly. What matters here is that `drive` did not need to know about the error to be safe: the guard did the right thing on its own.

The demo is this code on a real robot, driving towards a wall. A fault happens partway. With the guard, the motor is stopped and the robot brakes; set the slider to 0 to remove the guard, and the motor keeps the last speed it was given. Nothing in the control loop changed, only whether a destructor was there to stop it.

## No copies

`SerialPort(const SerialPort&) = delete;` deletes the **copy constructor**, the constructor C++ uses to make an object as a copy of another. The next line deletes copy assignment. Why? If a port could be copied, there would be two `SerialPort` objects for one port, and each destructor would close it: once properly, and once on a port that is already closed, or worse, on another port that has been opened since with the same number.

```cpp run fails
#include <string>

class SerialPort {
public:
    explicit SerialPort(const std::string& device) : device_(device) {}
    SerialPort(const SerialPort&) = delete;
    SerialPort& operator=(const SerialPort&) = delete;
private:
    std::string device_;
};

int main() {
    SerialPort a("/dev/ttyUSB0");
    SerialPort b = a;
}
```

```text
error: use of deleted function 'SerialPort::SerialPort(const SerialPort&)'
```

A class that owns something that must be given back exactly once should not be copyable. Passing one to a function by reference is still fine, because a reference is not a copy. Lesson 4.5 shows how ownership can be handed on from one object to another without copying.

## You have been using it all along

The standard library is RAII through and through:

| Class | Takes | Gives back in its destructor |
|---|---|---|
| `std::vector`, `std::string` | a block of heap memory | the memory (lesson 4.1) |
| `std::unique_ptr` | an object on the heap | the object (lesson 4.4) |
| `std::ofstream` | an open file | closes the file (lesson 5.6) |
| `std::lock_guard` | a lock | unlocks it (lesson 6.5) |

This is why this course has not needed a single `delete`, and why lessons 2.1 to 3.5 never had to free any memory. It also gives a rule for your own classes, often called the **rule of zero**: if every member already looks after itself (vectors, strings, smart pointers), write no destructor and no copy functions at all, and C++ does the right thing. Only a class that directly owns a resource, like `SerialPort` and `MotorGuard`, needs its own.

::: warn Common mistakes at this stage
- **Giving back resources by hand.** Every early return and error is a path that can forget. Wrap the resource in a class.
- **A resource-owning class that can be copied.** Delete the copy constructor and copy assignment.
- **Making the guard and throwing it away.** `MotorGuard{motor};` without a name makes a temporary that is destroyed at the end of that very line, stopping the motor at once and guarding nothing after it. Give it a name: `MotorGuard guard(motor);`.
- **A destructor that can fail.** Destructors should never throw. If closing can fail, log it and carry on.
- **Writing destructors you do not need.** If the members manage themselves, leave the destructor out.
:::

## Tasks

::: task 5 A log file guard
Write `class LogSession` whose constructor prints `log started` and whose destructor prints `log finished`, with copying deleted. Use it in a function with two early returns, and check that `log finished` is printed on every path.

::: solution
```cpp
class LogSession {
public:
    LogSession() { std::cout << "log started\n"; }
    ~LogSession() { std::cout << "log finished\n"; }
    LogSession(const LogSession&) = delete;
    LogSession& operator=(const LogSession&) = delete;
};

int check(double volts) {
    LogSession log;
    if (volts < 11.0) {
        return 1;
    }
    if (volts > 13.0) {
        return 2;
    }
    return 0;
}
```

Whatever `check` returns, `log finished` is printed as it leaves. Lesson 5.6 makes this a real file.
:::
:::

::: task 5 Guard on every path
Change `drive` so that it returns early, without throwing, if the speed it is given is above 1 m/s. Show that the guard still stops the motor.

::: solution
```cpp
void drive(Motor& motor, double speed) {
    MotorGuard guard(motor);
    if (speed > 1.0) {
        std::cout << "  refusing: too fast\n";
        return;
    }
    for (int tick = 1; tick <= 3; ++tick) {
        motor.set_speed(speed);
    }
}
```

`drive(motor, 2.0)` prints `refusing: too fast`, then `motor speed 0` and `guard: motor stopped`. A normal return, an early return and an error are all the same to a destructor.
:::
:::

::: task 4 A brake that releases
Some robots hold a brake on when parked. Write `class BrakeRelease` that releases the brake in its constructor and puts it back on in its destructor (both just print). In what order do things happen if a function makes a `BrakeRelease` and then a `MotorGuard`?

::: solution
They are made in the order written, brake released and then the guard, and destroyed in reverse: the guard stops the motor first, then the brake goes back on. That is the right order: stop driving, then hold. Getting it the other way round, braking while the motor still drives, would be wrong, and the reverse order of destruction (lesson 4.1) makes the natural way of writing it correct.
:::
:::

::: task 3 Find the bug
The guard's message, `guard: motor stopped`, is printed before the motor has ever driven, and if an error is thrown in the loop the motor is left running. Why?

```cpp
void drive(Motor& motor) {
    MotorGuard{motor};
    for (int tick = 1; tick <= 5; ++tick) {
        motor.set_speed(0.5);
    }
}
```

::: solution
`MotorGuard{motor};` has no variable name, so it makes a temporary object that is destroyed at the end of that same statement: the guard stops the motor straight away, and the loop then drives with no guard at all. It compiles without a warning. Always name a guard: `MotorGuard guard(motor);`. (Written with round brackets, `MotorGuard(motor);`, C++ reads it as declaring a new variable called `motor`, and it does not compile, which is luckier.)
:::
:::

## Check yourself

::: check
Q: What does RAII mean in practice?
* A resource is taken in a constructor and given back in the destructor
- Resources are given back by calling a function at the end
- Resources are never given back
Why: Then the destructor gives it back on every path out of the block.

Q: An error is thrown in the middle of a function holding a `MotorGuard`. What happens to the motor?
- It keeps its speed
* The guard's destructor runs as the function is left, and stops it
- The program stops before anything else runs
Why: Leaving a block by an error still destroys its objects: stack unwinding.

Q: Why delete the copy constructor of `SerialPort`?
- Copying is slow
* Two copies would both close the same port
- Ports cannot be passed to functions
Why: A resource given back exactly once must be owned by exactly one object.

Q: Which of these gives back its resource in its destructor?
- `int`
* `std::vector`
- A raw pointer
Why: The vector frees its heap block. A raw pointer owns nothing, which is why it is not used for owning.
:::

## Key terms

| Term | Meaning |
|---|---|
| Resource | Something a program takes and must give back: memory, a file, a port, a lock. |
| RAII | Resource Acquisition Is Initialisation: own a resource with an object, and give it back in the destructor. |
| Guard | A small RAII object whose destructor undoes something, such as stopping a motor. |
| Stack unwinding | Leaving blocks because of an error, destroying their objects on the way. |
| `try`, `catch` | Run code, and handle an error it throws. |
| Copy constructor | The constructor that makes an object as a copy of another. |
| `= delete` | Removes a function, so using it does not compile. |
| Rule of zero | If every member manages itself, write no destructor or copy functions. |
