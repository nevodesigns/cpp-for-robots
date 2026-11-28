title: Classes and objects
minutes: 60
robot: A motor has rules. Its speed must stay within what it can do, and it cannot jump from stopped to full speed in an instant, or the wheels spin and the robot lurches. With a struct, any line anywhere in the program can write `motor.speed = 50;` and break both rules. A class puts the data and its rules together, and lets only the class's own functions touch the data. This lesson writes a Motor class.
can:
  - define a class with public member functions and private data
  - make objects of a class and call their member functions
  - mark member functions that only read as `const`
  - say when to use a `struct` and when a `class`
  - define member functions in a source file, outside the class
---

## Before you start

::: check
Q: In lesson 2.3, what could stop a line of code from setting `pose.x = -1000.0;`?
- The struct checks it
* Nothing: every member of a struct can be changed by any code
- A `const` on the struct
Why: That is fine for a pose, which has no rules. A motor has rules, and needs a type that can enforce them.
:::

## The problem

```cpp
struct Motor {
    double speed_mps = 0.0;
};

Motor left;
left.speed_mps = 50.0;     // the motor's limit is 1 m/s; nothing stops this
```

You could write a `clamp_speed` function (lesson 1.9) and ask everyone to call it before setting the speed. But "everyone remembers" is not a safety system. Somebody, one day, will write `left.speed_mps = ...` directly.

## A class

```cpp run
#include <iostream>

class Motor {
public:
    void set_speed(double requested_mps) {
        if (requested_mps > max_mps_) {
            requested_mps = max_mps_;
        }
        if (requested_mps < -max_mps_) {
            requested_mps = -max_mps_;
        }
        speed_mps_ = requested_mps;
    }

    double speed() const {
        return speed_mps_;
    }

private:
    double speed_mps_ = 0.0;
    double max_mps_ = 1.0;
};

int main() {
    Motor left;
    Motor right;
    left.set_speed(0.6);
    right.set_speed(50.0);
    std::cout << "left " << left.speed() << ", right " << right.speed() << "\n";
}
```

```output
left 0.6, right 1
```

A class is a struct that can have functions inside it and can hide its data:

- **Member functions**, here `set_speed` and `speed`, are written inside the class and called with a dot: `left.set_speed(0.6)`. Inside one, the members `speed_mps_` and `max_mps_` mean *this* motor's own: `left.set_speed` changes `left`'s speed and nobody else's.
- Everything after `public:` can be used by any code.
- Everything after `private:` can be used only by the class's own member functions.

So the only way to change a motor's speed is `set_speed`, and `set_speed` always applies the limit. Asked for 50 m/s, `right` set itself to 1. The rule cannot be forgotten, because there is no other way in.

`left` and `right` are two **objects** of the class `Motor`: each has its own `speed_mps_` and `max_mps_`. The class is the design; the objects are the motors built from it.

The trailing `_` on `speed_mps_` is a common naming habit, not a rule of C++. It marks a private data member, so inside a member function you can tell at a glance which names are the object's own data.

## Private means private

```cpp run fails
class Motor {
public:
    double speed() const { return speed_mps_; }
private:
    double speed_mps_ = 0.0;
};

int main() {
    Motor left;
    left.speed_mps_ = 50.0;
}
```

```text
error: 'double Motor::speed_mps_' is private within this context
```

The compiler refuses. The mistake that the struct allowed now cannot be made at all, and the error appears the moment someone tries, not on the robot weeks later.

Hiding data behind member functions is called **encapsulation**. It also means the inside of the class can change later, for example to store the speed in encoder ticks per second, without changing a single line of the code that uses it, because that code only ever called `set_speed` and `speed`.

## const member functions

`speed()` has `const` after its brackets. That means it does not change the object, and the compiler checks it. It also means it can be called on a `const` object, such as one passed by `const &` (lesson 2.5):

```cpp
void report(const Motor& m) {
    std::cout << m.speed() << " m/s\n";    // allowed: speed() is const
}
```

Leave the `const` off `speed()`, and that call fails, because the compiler cannot be sure `speed()` leaves `m` alone:

```text
error: passing 'const Motor' as 'this' argument discards qualifiers [-fpermissive]
```

"Discards qualifiers" means "this would throw away the `const`". Make every member function that only reads `const`. It is a promise to the reader as much as to the compiler.

## A motor that ramps

The second rule was that a motor cannot change speed instantly. Real motor controllers limit the **acceleration**, how quickly the speed may change. The class can do that too: the operator sets a target, and every tick of the control loop (lesson 1.8) the motor moves its speed towards the target by no more than its acceleration allows.

::: scene ramp
target: 1
accel: 2
:::

```cpp run
#include <iostream>

class Motor {
public:
    void set_target(double mps) {
        if (mps > max_mps_) {
            mps = max_mps_;
        }
        if (mps < -max_mps_) {
            mps = -max_mps_;
        }
        target_mps_ = mps;
    }

    void update(double dt_s) {
        double step = target_mps_ - speed_mps_;
        double max_step = max_accel_ * dt_s;
        if (step > max_step) {
            step = max_step;
        }
        if (step < -max_step) {
            step = -max_step;
        }
        speed_mps_ += step;
    }

    double speed() const { return speed_mps_; }

private:
    double speed_mps_ = 0.0;
    double target_mps_ = 0.0;
    double max_mps_ = 1.0;
    double max_accel_ = 2.0;    // m/s per second
};

int main() {
    Motor m;
    m.set_target(1.0);
    for (int tick = 1; tick <= 6; ++tick) {
        m.update(0.1);
        std::cout << "t = " << tick * 0.1 << " s: " << m.speed() << " m/s\n";
    }
}
```

```output
t = 0.1 s: 0.2 m/s
t = 0.2 s: 0.4 m/s
t = 0.3 s: 0.6 m/s
t = 0.4 s: 0.8 m/s
t = 0.5 s: 1 m/s
t = 0.6 s: 1 m/s
```

With an acceleration of 2 m/s per second and ticks of 0.1 s, the speed can change by at most 0.2 each tick, so it takes 0.5 s to reach 1 m/s, and then stays there. The demo shows the same motor: the target, the speed tick by tick, and the robot moving with it. Try a lower acceleration, or a target of -1 to see it slow down and reverse.

Everything about how this motor behaves is now inside `Motor`. The code using it says what it wants, `set_target(1.0)`, and calls `update` once a tick. It cannot make the motor jump.

## struct or class?

In C++, `struct` and `class` are almost the same thing. The only difference is the default: members of a `struct` are public unless you say otherwise, and members of a `class` are private. Programmers use them to say different things:

- A **struct** for plain data with no rules, where any combination of values makes sense: `Pose`, `Point`, `Reading`.
- A **class** when the data has rules that must always hold, and so must be protected: `Motor`, a battery, a map.

The rules a class protects have a name, its **invariants**. "The speed is never beyond the limit" is an invariant of `Motor`. Lesson 3.2 makes sure an object starts life with its invariants true.

## Member functions in their own files

A class's definition goes in a header like a struct's (lesson 2.6). The member functions can be declared in it and defined in the source file, with the class name and `::` in front of each:

```cpp file motor.h
#pragma once

class Motor {
public:
    void set_speed(double requested_mps);
    double speed() const;

private:
    double speed_mps_ = 0.0;
    double max_mps_ = 1.0;
};
```

```cpp file motor.cpp
#include "motor.h"

void Motor::set_speed(double requested_mps) {
    if (requested_mps > max_mps_) {
        requested_mps = max_mps_;
    }
    if (requested_mps < -max_mps_) {
        requested_mps = -max_mps_;
    }
    speed_mps_ = requested_mps;
}

double Motor::speed() const {
    return speed_mps_;
}
```

```cpp file main.cpp
#include <iostream>

#include "motor.h"

int main() {
    Motor left;
    left.set_speed(-3.0);
    std::cout << "left " << left.speed() << " m/s\n";
}
```

```bash run
g++ -std=c++17 -Wall main.cpp motor.cpp -o robot
./robot
```

```output
left -1 m/s
```

`Motor::set_speed` reads "the `set_speed` that belongs to `Motor`", the same `::` as in `std::cout` and `motors::clamp_speed`. The `const` must be written in both places for `speed`. Short member functions are often left inside the class in the header; that is allowed, unlike ordinary functions in headers, because a function defined inside a class counts as `inline`, which tells the linker that the copies in different files are the same function.

::: warn Common mistakes at this stage
- **Forgetting the semicolon after the class's closing brace**, as with a struct.
- **Data left public.** If a member has rules, it must be private, with member functions to change it.
- **A missing `const` on a function that only reads.** It cannot then be called through a `const &`.
- **Forgetting `Motor::`** when defining a member function outside the class. Without it, you have defined an ordinary function called `set_speed`, and the linker reports `undefined reference to Motor::set_speed`.
- **Writing a "setter" for every member.** `set_speed_mps_(double)` that just assigns would undo the point of making it private. Member functions should do what the object is *for*, and keep its rules.
:::

## Tasks

::: task 5 A battery
Write a class `Battery` with a private voltage starting at 12.6 V, a member function `void use(double volts)` that lowers it but never below 0, `double volts() const`, and `bool low() const` that is true below 11.0 V. Use 1.0 V four times and print the voltage and whether it is low after each.

::: solution
```cpp
#include <iostream>

class Battery {
public:
    void use(double volts) {
        volts_ -= volts;
        if (volts_ < 0.0) {
            volts_ = 0.0;
        }
    }
    double volts() const { return volts_; }
    bool low() const { return volts_ < 11.0; }

private:
    double volts_ = 12.6;
};

int main() {
    Battery b;
    for (int i = 0; i < 4; ++i) {
        b.use(1.0);
        std::cout << b.volts() << " V" << (b.low() ? " (low)" : "") << "\n";
    }
}
```

It prints 11.6, 10.6 (low), 9.6 (low) and 8.6 (low).
:::
:::

::: task 5 Stop
Add a member function `void stop()` to the ramping `Motor` that sets the target to 0. After driving at 1 m/s, call `stop()` and run ticks until the speed is 0. How long does stopping take?

::: solution
```cpp
void stop() {
    target_mps_ = 0.0;
}
```

At 2 m/s per second it takes 0.5 s, five ticks of 0.1 s, to come down from 1 m/s. A real robot might also have an emergency stop that sets the speed to 0 at once, ignoring the ramp, because an emergency is the one time a lurch is better than a collision.
:::
:::

::: task 4 An encoder
Write a class `Encoder` with `void add_ticks(int ticks)`, `double distance_m() const` (using 1024 ticks a turn and a 0.05 m wheel, as in lesson 1.4) and `void reset()`. Keep the tick count private as a `long long` (lesson 2.1).

::: solution
```cpp
class Encoder {
public:
    void add_ticks(int ticks) { ticks_ += ticks; }
    double distance_m() const {
        const double pi = 3.14159265358979;
        return static_cast<double>(ticks_) / ticks_per_turn_ * 2.0 * pi * wheel_radius_m_;
    }
    void reset() { ticks_ = 0; }

private:
    long long ticks_ = 0;
    int ticks_per_turn_ = 1024;
    double wheel_radius_m_ = 0.05;
};
```

After `add_ticks(1024)`, `distance_m()` is 0.314159. The ticks are private, so nobody can set the count to a negative number of their own choosing; they can only add what the hardware reported.
:::
:::

::: task 4 A settable limit
Give `Motor` a member function `bool set_max(double mps)` that changes the limit only if `mps` is greater than 0, returns whether it did, and clamps the current speed if it is now over the new limit. Why should a negative limit be refused?

::: solution
```cpp
bool set_max(double mps) {
    if (mps <= 0.0) {
        return false;
    }
    max_mps_ = mps;
    set_speed(speed_mps_);     // clamp the current speed to the new limit
    return true;
}
```

With a negative limit, `set_speed`'s two `if`s would contradict each other and the motor's speed could end up anywhere. The invariant "the speed is within the limit" only makes sense if the limit is positive. Lesson 3.2 makes sure it is positive from the very start.
:::
:::

::: task 3 Find the bug
This does not compile. The message says "passing 'const Motor' as 'this' argument discards qualifiers". Why, and what is the fix?

```cpp
class Motor {
public:
    double speed() { return speed_mps_; }
private:
    double speed_mps_ = 0.0;
};

bool moving(const Motor& m) {
    return m.speed() != 0.0;
}
```

::: solution
`speed()` is not marked `const`, so the compiler must assume it could change the motor, and `m` is a `const` reference. Write `double speed() const { ... }`.
:::
:::

## Check yourself

::: check
Q: What can use a class's `private` members?
- Any code in the same file
* Only the class's own member functions
- Nothing at all
Why: That is what makes the rules enforceable: there is no other way in.

Q: `Motor a, b; a.set_speed(0.5);` What is `b.speed()`?
* 0
- 0.5
- It does not compile
Why: Each object has its own data. `a.set_speed` changes only `a`.

Q: What does `const` after a member function's brackets mean?
- It returns a constant
* It does not change the object, so it can be called on a `const` object
- It can only be called once
Why: `double speed() const` promises to only read.

Q: What is the only difference between a `struct` and a `class` in C++?
- Only classes can have member functions
* Members are public by default in a struct and private by default in a class
- Structs cannot be passed to functions
Why: The choice tells the reader whether the type is plain data or has rules to protect.
:::

## Key terms

| Term | Meaning |
|---|---|
| Class | A type that bundles data with the functions that work on it, and can hide the data. |
| Object | One value of a class, with its own data: `Motor left;`. |
| Member function | A function belonging to a class, called on an object with a dot. |
| `public`, `private` | Who may use a member: any code, or only the class's own functions. |
| Encapsulation | Hiding data behind member functions so its rules always hold. |
| `const` member function | One that does not change the object. |
| Invariant | A rule about an object's data that must always be true. |
| Acceleration limit | The most a speed may change per second. |
