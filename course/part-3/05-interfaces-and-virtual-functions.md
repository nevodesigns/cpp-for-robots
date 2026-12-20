title: Interfaces and virtual functions
minutes: 65
robot: The first robot measures distance with an ultrasonic sensor, which times an echo of sound. The next model uses an infrared time-of-flight sensor. The one after that has a lidar. On the bench, there is no sensor at all, and the tests need a pretend one. The safety code, "stop if anything is closer than half a metre", should not care which. This lesson writes that code once, against an interface, and lets each kind of sensor fill in how it measures.
can:
  - define an interface as a class of pure virtual functions
  - derive classes that implement it, using `override`
  - call the right implementation through a reference to the interface
  - explain why the base class needs a virtual destructor
  - write a fake implementation for testing
  - choose between "is a" (inheritance) and "has a" (composition)
---

## Before you start

::: check
Q: In lesson 3.4's last task, which pairs were "is a" relationships?
- A robot and its lidar
* A lidar and a sensor in general
- A map and its grid
Why: A lidar *is a* sensor. This lesson is about types that are kinds of another type.
:::

## An interface

An **interface** says what something can do, without saying how. In C++ it is a class whose member functions are all **pure virtual**: declared, marked `virtual`, and given `= 0` instead of a body.

```cpp
class DistanceSensor {
public:
    virtual ~DistanceSensor() = default;
    virtual double distance_m() const = 0;
    virtual std::string name() const = 0;
};
```

Read it as a contract: anything that is a `DistanceSensor` can tell you a distance in metres and its name. There is no code here for how. The first line, the virtual destructor, is explained below; every interface has one.

## Implementations

A class **derives** from the interface with `: public DistanceSensor` after its name, and then provides a body for each function, marked `override`:

::: scene sensors
wall: 25
:::

```cpp run
#include <iostream>
#include <string>
#include <vector>

class DistanceSensor {
public:
    virtual ~DistanceSensor() = default;
    virtual double distance_m() const = 0;
    virtual std::string name() const = 0;
};

class Ultrasonic : public DistanceSensor {
public:
    explicit Ultrasonic(double echo_s) : echo_s_(echo_s) {}
    double distance_m() const override { return 343.0 * echo_s_ / 2.0; }   // there and back
    std::string name() const override { return "ultrasonic"; }
private:
    double echo_s_;
};

class InfraredTof : public DistanceSensor {
public:
    explicit InfraredTof(int millimetres) : mm_(millimetres) {}
    double distance_m() const override { return mm_ / 1000.0; }
    std::string name() const override { return "infrared"; }
private:
    int mm_;
};

class LidarFront : public DistanceSensor {
public:
    explicit LidarFront(const std::vector<double>& scan) : scan_(scan) {}
    double distance_m() const override {        // the nearest reading within 30 degrees of ahead
        double nearest = scan_[0];
        for (int k = -30; k <= 30; ++k) {
            double d = scan_[(k + 360) % 360];
            if (d < nearest) {
                nearest = d;
            }
        }
        return nearest;
    }
    std::string name() const override { return "lidar"; }
private:
    std::vector<double> scan_;
};

void check(const DistanceSensor& sensor) {
    double d = sensor.distance_m();
    std::cout << sensor.name() << ": " << d << " m" << (d < 0.5 ? ", too close: stop" : "") << "\n";
}

int main() {
    Ultrasonic sonar(0.004);                // the echo came back after 4 ms
    InfraredTof bumper(350);                // the chip reports millimetres
    std::vector<double> scan(360, 3.0);
    scan[350] = 1.2;
    LidarFront lidar(scan);
    check(sonar);
    check(bumper);
    check(lidar);
}
```

```output
ultrasonic: 0.686 m
infrared: 0.35 m, too close: stop
lidar: 1.2 m
```

Three very different sensors:

- The ultrasonic sensor sends a click of sound and times the echo. Sound travels 343 m/s, and the echo has gone there and back, so the distance is half of speed times time.
- The infrared time-of-flight chip does its own timing, with light, and reports whole millimetres.
- The lidar class looks through the part of a scan within 30 degrees of straight ahead, with the wrap-around from lesson 2.1's task.

And one `check` function, written once, that works with all three. It takes a `const DistanceSensor&`, a reference to *any* kind of distance sensor, and calls `distance_m()` and `name()` on it. Each time, the version that runs is the one belonging to the real sensor behind the reference. This is called **dynamic dispatch**, and the ability of one piece of code to work with many types through an interface is called **polymorphism** ("many shapes").

The demo shows why the robot cares which sensor it has, even though the code does not. Tilt the wall and compare: the ultrasonic sensor's wide cone of sound reports the nearest part of the wall it can hear, the narrow infrared beam measures straight ahead, and the lidar reports the nearest of its rays. Same question, `distance_m()`, three honest and different answers.

## What virtual does

`virtual` is what makes the call go to the real object's version. Without it, C++ decides which function to call from the type of the reference, while compiling:

```cpp run
#include <iostream>
#include <string>

class Sensor {
public:
    std::string kind() const { return "some sensor"; }        // not virtual
};

class Sonar : public Sensor {
public:
    std::string kind() const { return "sonar"; }
};

void show(const Sensor& s) {
    std::cout << s.kind() << "\n";
}

int main() {
    Sonar sonar;
    std::cout << sonar.kind() << "\n";
    show(sonar);
}
```

```output
sonar
some sensor
```

Called directly on the `Sonar`, it says `sonar`. Called through a `Sensor&`, it says `some sensor`: the compiler saw a `Sensor`, so it called `Sensor`'s function. Mark the base function `virtual`, and the choice is made while running, from the real object, and `show` says `sonar` too.

`override` on the derived function asks the compiler to check that it really does replace a virtual function of the base. A typo becomes an error instead of a quiet second function:

```text
error: 'double Ultrasonic::distance() const' marked 'override', but does not override
```

Here the function was called `distance` instead of `distance_m`. Without `override`, this would compile, and the sensor would have no working `distance_m` at all. Always write `override`.

## You cannot make an interface

A class with a pure virtual function is **abstract**: it cannot be made on its own, because some of its functions have no body.

```cpp run fails
#include <string>

class DistanceSensor {
public:
    virtual ~DistanceSensor() = default;
    virtual double distance_m() const = 0;
};

int main() {
    DistanceSensor s;
}
```

```text
error: cannot declare variable 's' to be of abstract type 'DistanceSensor'
```

That is right: "a distance sensor, of no particular kind" cannot measure anything. You make an `Ultrasonic` or a `LidarFront`, and refer to it as a `DistanceSensor`.

A derived class that leaves any pure virtual function without an `override` is abstract too, and the compiler will refuse to make it, which catches forgotten functions.

## The virtual destructor

A **destructor** is the opposite of a constructor: a member function that runs when an object is destroyed, to tidy up. `virtual ~DistanceSensor() = default;` declares the interface's destructor `virtual` and lets C++ write its (empty) body.

It matters when an object is destroyed through a pointer to its interface, which Part 4 does constantly: without `virtual`, only the interface's part would be tidied up and the real sensor's part would not. That is undefined behaviour. The rule is simple: **a class with any virtual function gets a virtual destructor.** Part 4 shows the case where it saves you.

## A fake sensor for testing

Interfaces earn their keep on the bench. Safety code should be tested with a sensor that says exactly what the test wants:

```cpp run
#include <iostream>
#include <string>

class DistanceSensor {
public:
    virtual ~DistanceSensor() = default;
    virtual double distance_m() const = 0;
    virtual std::string name() const = 0;
};

class FakeSensor : public DistanceSensor {
public:
    void set(double m) { distance_m_ = m; }
    double distance_m() const override { return distance_m_; }
    std::string name() const override { return "fake"; }
private:
    double distance_m_ = 10.0;
};

bool must_stop(const DistanceSensor& sensor) {
    return sensor.distance_m() < 0.5;
}

int main() {
    FakeSensor fake;
    std::cout << std::boolalpha;
    for (double d : {2.0, 0.51, 0.5, 0.49, 0.0}) {
        fake.set(d);
        std::cout << d << " m: must_stop = " << must_stop(fake) << "\n";
    }
}
```

```output
2 m: must_stop = false
0.51 m: must_stop = false
0.5 m: must_stop = false
0.49 m: must_stop = true
0 m: must_stop = true
```

The test checks `must_stop` at the values that matter, including the edge at exactly 0.5 m, with no hardware, in a fraction of a second, every time the code changes. Notice what it found: at exactly 0.5 m the robot does *not* stop. Is that what you want? (Lesson 1.7's task said to choose the safe side at a boundary.) Questions like this are why the fake exists. Lessons 6.2 and 6.3 build on it.

`for (double d : {2.0, 0.51, ...})` loops over a list written in braces, without making a vector first.

## A robot that does not know its sensor

Lesson 3.4's robot can now take any sensor. It keeps a reference to one, given in its constructor:

```cpp
class Robot {
public:
    explicit Robot(const DistanceSensor& front) : front_(front) {}

    bool safe_to_drive() const {
        return front_.distance_m() >= 0.5;
    }

private:
    const DistanceSensor& front_;
};
```

A reference member must be given its object in the initialiser list (lesson 3.2), and the robot uses whatever sensor it was given. On the real robot it is the lidar; in tests it is the fake. Not one line of `Robot` changes.

One caution: the robot holds a reference, so the sensor must live at least as long as the robot. That is the question of who owns what and for how long, which Part 4 answers properly, and where a robot can be given a sensor it owns.

## Is a, or has a?

Use inheritance from an interface when a type *is a* kind of the interface's thing, and code needs to work with any kind: sensors, motor drivers, path planners. Use composition (lesson 3.4) when a type *has a* part.

Prefer composition when unsure. Inheritance ties a class tightly to its base; composition keeps parts separate and replaceable. In robot software, most classes are made of parts, and inheritance is kept for interfaces like `DistanceSensor`, where swapping one kind for another is the whole point.

::: warn Common mistakes at this stage
- **Forgetting `virtual` in the base.** The base version is called through a reference, as `show` did.
- **Forgetting `override`.** A typo in a name or a missing `const` then makes a new function instead of replacing one.
- **No virtual destructor in a base class with virtual functions.** Always add `virtual ~Base() = default;`.
- **Passing by value.** `void check(DistanceSensor s)` would copy only the base part, losing the real sensor; with an abstract base it does not even compile. Pass by `&` or `const &`.
- **Inheritance where composition fits.** A robot is not a kind of motor.
:::

## Tasks

::: task 5 A fourth sensor
Write `class BumpSwitch : public DistanceSensor`: a switch on the bumper that is either pressed or not. Its constructor takes a `bool pressed`. `distance_m()` returns 0 when pressed and 10 when not. Pass it to `check`.

::: solution
```cpp
class BumpSwitch : public DistanceSensor {
public:
    explicit BumpSwitch(bool pressed) : pressed_(pressed) {}
    double distance_m() const override { return pressed_ ? 0.0 : 10.0; }
    std::string name() const override { return "bump switch"; }
private:
    bool pressed_;
};
```

`check(BumpSwitch(true))` prints `bump switch: 0 m, too close: stop`. The `check` function did not change at all to accept a sensor that did not exist when it was written.
:::
:::

::: task 5 Make it virtual
Change `Sensor::kind` in the "What virtual does" example to `virtual`, and `Sonar::kind` to `override`. What does `show(sonar)` print now?

::: solution
```cpp
class Sensor {
public:
    virtual ~Sensor() = default;
    virtual std::string kind() const { return "some sensor"; }
};

class Sonar : public Sensor {
public:
    std::string kind() const override { return "sonar"; }
};
```

`show(sonar)` now prints `sonar`. `Sensor::kind` has a body, so `Sensor` is not abstract: a base class can give a default that derived classes may replace. Note the virtual destructor, added because the class now has a virtual function.
:::
:::

::: task 4 Test the edge
Use `FakeSensor` to decide what `must_stop` should do at exactly 0.5 m, change it if needed, and add a test that shows the new behaviour.

::: solution
On the safe side, a reading of exactly 0.5 m should stop the robot, so `must_stop` becomes `return sensor.distance_m() <= 0.5;`. The loop's line for 0.5 then prints `true`. Writing the edge case as a test means nobody can change it back by accident without the test showing it.
:::
:::

::: task 4 Two sensors at once
Write `double nearest(const DistanceSensor& a, const DistanceSensor& b)` returning the smaller of the two distances, and use it with a sonar and an infrared sensor. Why does it not matter which kinds they are?

::: solution
```cpp
double nearest(const DistanceSensor& a, const DistanceSensor& b) {
    double da = a.distance_m(), db = b.distance_m();
    return da < db ? da : db;
}
```

With the lesson's two sensors, `nearest(sonar, bumper)` gives 0.35 (`bumper` is the infrared sensor there). It only uses what the interface promises, `distance_m()`, so any two kinds work, including two of the same kind or a fake.
:::
:::

::: task 3 Which is best?
A robot needs to know which motor driver chip it has, out of three possible makes, each controlled differently. Should `Robot` use composition, inheritance, or both?

::: solution
Both. Make an interface `MotorDriver` with pure virtual functions such as `set_speed`, and one derived class per chip. `Robot` then *has a* `MotorDriver` (composition), and does not know or care which make it is (inheritance from the interface). This pairing, an interface plus a member that refers to it, is one of the most common designs in robot software.
:::
:::

## Check yourself

::: check
Q: What makes `distance_m` "pure virtual"?
- The word `pure`
* `virtual` in front and `= 0` instead of a body
- `override` after it
Why: It declares the function and leaves the body to derived classes.

Q: A function takes `const DistanceSensor&` and is given an `InfraredTof`. Which `distance_m` runs?
* `InfraredTof`'s, because the function is virtual
- `DistanceSensor`'s
- Neither: it does not compile
Why: Dynamic dispatch picks the real object's version while running.

Q: Why write `override`?
- It makes the function faster
* The compiler then checks that it really replaces a virtual function of the base
- It is needed for the function to be called
Why: A typo becomes an error instead of a silent second function.

Q: Why does a class with virtual functions need a virtual destructor?
- So it can be copied
* So that destroying an object through the base type tidies up all of it
- So it can be made on its own
Why: Without it, only the base part is destroyed, which is undefined behaviour.

Q: Why is `DistanceSensor s;` an error?
- Interfaces must be made with `new`
* It is abstract: it has functions with no body, so it cannot be made on its own
- It has no constructor
Why: You make a kind of sensor, and refer to it as a `DistanceSensor`.
:::

## Key terms

| Term | Meaning |
|---|---|
| Interface | A class of pure virtual functions: what something can do, not how. |
| Inheritance | Making a class from another: `class Ultrasonic : public DistanceSensor`. |
| Base class, derived class | The class inherited from, and the class that inherits. |
| `virtual` | Makes a call through a base reference go to the real object's version. |
| Pure virtual | A virtual function with `= 0` and no body. |
| Abstract class | A class with a pure virtual function; it cannot be made on its own. |
| `override` | Marks a function that replaces a base's virtual function, and checks it. |
| Dynamic dispatch | Choosing which function to call while running, from the real object. |
| Polymorphism | One piece of code working with many types through an interface. |
| Destructor | The member function that runs when an object is destroyed: `~Name()`. |
| Fake | A pretend implementation of an interface, for testing. |
