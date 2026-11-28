title: Constructors and invariants
minutes: 55
robot: Lesson 3.1's Motor made sure its speed never passed its limit. But every Motor started with a limit of 1 m/s, whether it drives a wheel or lifts a camera mast that must never go faster than 0.2 m/s. Changing the limit after making the motor leaves a moment when the motor exists with the wrong one, and nothing forces anyone to change it at all. This lesson makes an object get everything it needs at the moment it is made, and refuse to exist if what it is given makes no sense.
can:
  - write a constructor with a member initialiser list
  - say why a class with a constructor may have no default
  - refuse to make an object from bad values
  - keep an invariant true in every member function
  - use `explicit` to stop accidental conversions
  - use a `static` member function as a helper
---

## Before you start

::: check
Q: What is an invariant, from lesson 3.1?
- A variable that never changes
* A rule about an object's data that must always be true
- A function that returns `const`
Why: "The speed is within the limit" is one. This lesson makes sure it is true from the first moment.
:::

## A constructor

A **constructor** is a member function that runs when an object is made. It has the class's name and no return type:

```cpp run
#include <iostream>

class Motor {
public:
    Motor(double max_mps, double max_accel)
        : max_mps_(max_mps), max_accel_(max_accel) {}

    double max_speed() const { return max_mps_; }

private:
    double speed_mps_ = 0.0;
    double max_mps_;
    double max_accel_;
};

int main() {
    Motor wheel(1.0, 2.0);
    Motor mast{0.2, 0.5};
    std::cout << "wheel " << wheel.max_speed() << " m/s, mast " << mast.max_speed() << " m/s\n";
}
```

```output
wheel 1 m/s, mast 0.2 m/s
```

- `Motor(double max_mps, double max_accel)` is the constructor. It takes the values a motor needs.
- After the colon comes the **member initialiser list**: `max_mps_(max_mps)` means "start `max_mps_` with the value `max_mps`". Members are given their values here, before the constructor's body runs. Here the body, `{}`, has nothing left to do.
- `Motor wheel(1.0, 2.0);` and `Motor mast{0.2, 0.5};` both make a motor and run the constructor. Round brackets and braces both work; braces are more common in modern code and also refuse narrowing conversions (lesson 1.4).

Every motor now has the limits it was made with, from the very first moment. There is no time at which it holds a wrong one.

## No constructor, no motor

Once a class has a constructor that takes arguments, C++ stops making a motor without them:

```cpp run fails
class Motor {
public:
    Motor(double max_mps, double max_accel)
        : max_mps_(max_mps), max_accel_(max_accel) {}

private:
    double max_mps_;
    double max_accel_;
};

int main() {
    Motor m;
}
```

```text
error: no matching function for call to 'Motor::Motor()'
```

That is what we want. `Motor::Motor()` is the **default constructor**, the one that takes nothing, and the class no longer has one. Nobody can make a motor and forget its limits.

If a sensible default does exist, say so with default arguments, `Motor(double max_mps = 1.0, double max_accel = 2.0)`, and `Motor m;` works again, on purpose.

## Refusing bad values

A constructor can check what it is given. A motor with a limit of 0 or less makes no sense: lesson 3.1 showed that the clamping in `set_speed` then contradicts itself. The constructor can refuse to make the object:

```cpp
#include <stdexcept>

class Motor {
public:
    Motor(double max_mps, double max_accel)
        : max_mps_(max_mps), max_accel_(max_accel) {
        if (max_mps <= 0.0 || max_accel <= 0.0) {
            throw std::invalid_argument("motor limits must be above 0");
        }
    }
    ...
};
```

`throw` reports an error that the code cannot carry on from, as `at` did in lesson 2.1. The object is never made. If nothing catches the error, the program stops at once with the message:

```text
terminate called after throwing an instance of 'std::invalid_argument'
  what():  motor limits must be above 0
```

`std::invalid_argument` comes from `<stdexcept>`. Part 5 shows how to catch such an error and do something sensible, such as tell the operator the configuration file is wrong. Even uncaught, it is far better than a motor with a negative limit quietly doing something strange: the robot stops on the spot, before it ever moves, with a message saying exactly why.

This is the point of a constructor: **if an object exists, its invariants are true**. Every member function can then rely on them without checking again, and every member function that changes the object must leave them true.

## An invariant kept everywhere: a heading

A robot's heading is an angle. 90 degrees, 450 degrees and -270 degrees all face the same way, but if some code keeps 450 and other code compares it with 90, they disagree. A `Heading` class can keep the invariant "the angle is always more than -180 and at most 180":

::: scene heading
raw: 450
:::

```cpp run
#include <iostream>

class Heading {
public:
    explicit Heading(double degrees) : degrees_(normalise(degrees)) {}

    double degrees() const { return degrees_; }

    void turn(double by_degrees) {
        degrees_ = normalise(degrees_ + by_degrees);
    }

private:
    static double normalise(double d) {
        while (d > 180.0) {
            d -= 360.0;
        }
        while (d <= -180.0) {
            d += 360.0;
        }
        return d;
    }

    double degrees_;
};

int main() {
    Heading h(450.0);
    std::cout << "450 is kept as " << h.degrees() << "\n";
    h.turn(-300.0);
    std::cout << "after turning -300: " << h.degrees() << "\n";
    Heading back(-180.0);
    std::cout << "-180 is kept as " << back.degrees() << "\n";
}
```

```output
450 is kept as 90
after turning -300: 150
-180 is kept as 180
```

Both ways of changing the angle, the constructor and `turn`, go through `normalise`, so the invariant holds whatever happens. Any code that compares two headings can trust that equal directions have equal numbers. 90 - 300 is -210, which faces the same way as 150, and -180 faces the same way as 180, which is the one inside the range.

The demo shows it: drag the raw angle round and round, and see the robot face the same few directions while the stored angle always stays in range.

`normalise` is `static`. A **static member function** belongs to the class but not to any one object, so it cannot use `degrees_` or any other member's data; it only works on what it is given. It is private, because it is a helper for the class's own use. Making it a member keeps it next to the code that relies on it.

## explicit

`explicit` in front of the constructor stops C++ from turning a `double` into a `Heading` by itself:

```cpp run fails
class Heading {
public:
    explicit Heading(double degrees) : degrees_(degrees) {}
private:
    double degrees_;
};

int main() {
    Heading h = 90.0;
}
```

```text
error: conversion from 'double' to non-scalar type 'Heading' requested
```

Without `explicit`, `Heading h = 90.0;` would compile, and so would passing `90.0` to any function that takes a `Heading`, which hides the fact that a conversion, and the normalising, happens there. Is the `90.0` in degrees or radians? With `explicit`, you must write `Heading(90.0)` and mean it. Put `explicit` on every constructor that takes one argument, unless the automatic conversion is truly what you want.

## The order members start in

Members are given their values in the order they are *declared in the class*, not the order of the initialiser list. When one member's starting value uses another, the order matters:

```cpp
class Limiter {
public:
    explicit Limiter(double max_mps) : max_mps_(max_mps), slow_mps_(max_mps_ / 2) {}
private:
    double slow_mps_;     // declared first, so started first: max_mps_ is not set yet
    double max_mps_;
};
```

GCC (with `-Wall`) warns about both the order and the result:

```text
warning: 'Limiter::max_mps_' will be initialized after [-Wreorder]
warning: '*this.Limiter::max_mps_' is used uninitialized [-Wuninitialized]
```

Write the initialiser list in the same order as the members are declared, and the problem cannot hide.

::: warn Common mistakes at this stage
- **Assigning in the body instead of the initialiser list.** `Motor(double m) { max_mps_ = m; }` works for a `double`, but members are then started with nothing and assigned afterwards, and some types, such as references and `const` members, can only be given a value in the list.
- **A constructor that does not check.** If some values make no sense, refuse them.
- **A member function that breaks the invariant.** Every way of changing the data must keep the rule, as `turn` does.
- **Forgetting `explicit`.** One-argument constructors convert silently without it.
- **An initialiser list in a different order from the members.**
:::

## Tasks

::: task 5 A battery that cannot overfill
Write `class Battery` with a constructor taking a capacity in amp-hours, which must be above 0 (throw `std::invalid_argument` if not). It starts full. `void use(double ah)` and `void charge(double ah)` change the charge, always keeping it between 0 and the capacity. `double percent() const` gives the charge as a percentage.

::: solution
```cpp
#include <stdexcept>

class Battery {
public:
    explicit Battery(double capacity_ah) : capacity_ah_(capacity_ah), charge_ah_(capacity_ah) {
        if (capacity_ah <= 0.0) {
            throw std::invalid_argument("battery capacity must be above 0");
        }
    }
    void use(double ah) {
        charge_ah_ -= ah;
        if (charge_ah_ < 0.0) { charge_ah_ = 0.0; }
    }
    void charge(double ah) {
        charge_ah_ += ah;
        if (charge_ah_ > capacity_ah_) { charge_ah_ = capacity_ah_; }
    }
    double percent() const { return charge_ah_ / capacity_ah_ * 100.0; }

private:
    double capacity_ah_;
    double charge_ah_;
};
```

The invariant is 0 <= charge <= capacity, and capacity > 0. The constructor makes it true, and each member function that changes the charge keeps it. `percent` can divide by the capacity without checking, because the invariant says it is not 0.
:::
:::

::: task 5 An encoder that needs its sizes
Give lesson 3.1's `Encoder` a constructor taking the ticks per turn and the wheel radius, refusing a count of 0 or less and a radius of 0 or less.

::: solution
```cpp
Encoder(int ticks_per_turn, double wheel_radius_m)
    : ticks_per_turn_(ticks_per_turn), wheel_radius_m_(wheel_radius_m) {
    if (ticks_per_turn <= 0 || wheel_radius_m <= 0.0) {
        throw std::invalid_argument("encoder needs positive ticks per turn and radius");
    }
}
```

With the members declared in the order `ticks_`, `ticks_per_turn_`, `wheel_radius_m_`, the list matches. `distance_m` divides by `ticks_per_turn_`, and the constructor guarantees it is not 0.
:::
:::

::: task 4 The shortest turn
Add `double turn_to(Heading target) const` to `Heading`: the number of degrees to turn, between -180 and 180, to face `target`. From 170 to -170 it should be 20, not -340.

::: solution
```cpp
double turn_to(Heading target) const {
    return normalise(target.degrees_ - degrees_);
}
```

-170 - 170 is -340, which `normalise` makes 20: turn 20 degrees left, across the 180 line. A member function may use another object's private members if it is the same class, so `target.degrees_` is allowed. Every robot that turns to face something needs this function; without it, it would turn the long way round.
:::
:::

::: task 3 Find the bug
This class's `slow_mps_` comes out as rubbish. Why, and what is the smallest fix?

```cpp
class Limiter {
public:
    explicit Limiter(double max_mps) : max_mps_(max_mps), slow_mps_(max_mps_ / 2) {}
private:
    double slow_mps_;
    double max_mps_;
};
```

::: solution
`slow_mps_` is declared first, so it is started first, using `max_mps_` before `max_mps_` has a value. Swap the two member declarations so `max_mps_` comes first. (Or start `slow_mps_` from the parameter, `slow_mps_(max_mps / 2)`, which does not depend on the order at all.)
:::
:::

## Check yourself

::: check
Q: When does a constructor run?
* When an object of the class is made
- When a member function is called
- When the program starts
Why: It gives the object its starting values, and can refuse bad ones.

Q: A class has only `Motor(double max_mps)`. What does `Motor m;` do?
- Makes a motor with a limit of 0
* Does not compile: there is no constructor that takes nothing
- Makes a motor with a random limit
Why: Once you write a constructor with parameters, the default one is not made for you.

Q: Why does `Heading` keep its angle between -180 and 180 in every member function, not just in the constructor?
- The constructor cannot do it
* An invariant must stay true after every change, or code that relies on it will be wrong
- It runs faster
Why: `turn` could otherwise leave 450 behind.

Q: What does `explicit` on a one-argument constructor prevent?
- Making the object at all
* C++ turning a value of the argument's type into the class without being asked
- Copying the object
Why: `Heading h = 90.0;` no longer compiles; `Heading h(90.0);` does.
:::

## Key terms

| Term | Meaning |
|---|---|
| Constructor | The member function that runs when an object is made. |
| Member initialiser list | `: a_(x), b_(y)` after a constructor's brackets: gives members their starting values. |
| Default constructor | A constructor that takes no arguments. |
| `throw` | Reports an error the code cannot carry on from. |
| `std::invalid_argument` | The standard error for a value that makes no sense, from `<stdexcept>`. |
| Invariant | A rule about an object that the constructor makes true and every member function keeps. |
| Normalise | Bring a value into its standard range, such as an angle into (-180, 180]. |
| `static` member function | Belongs to the class, not to an object; cannot use an object's data. |
| `explicit` | Stops a constructor from being used for automatic conversions. |
