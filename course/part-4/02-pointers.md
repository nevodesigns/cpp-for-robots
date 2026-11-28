title: Pointers
minutes: 60
robot: Some robots have a distance sensor at the back, and some do not; on some the sensor is fitted but its cable has come loose. The code has to ask "is there a rear sensor?" before it asks "how far is the wall behind me?", and it must never reverse blind. A reference cannot say "there is nothing here". A pointer can. This lesson teaches pointers: what they are, how to use one safely, and why modern C++ uses them less than older C++ did.
can:
  - make a pointer to a variable, and read or change the variable through it
  - use `nullptr` for "no object", and check for it before use
  - call member functions through a pointer with `->`
  - say how a pointer differs from a reference, and when to use each
  - keep different kinds of sensor in one vector of pointers
  - say what `this` is
---

## Before you start

::: check
Q: In lesson 4.1, what is an address?
* The number of a byte in memory, saying where a value is
- The name of a variable
- The size of a value
Why: A pointer is a variable whose value is an address.
:::

## A variable that holds an address

```cpp run
#include <iostream>

int main() {
    double battery_volts = 12.4;
    double* p = &battery_volts;
    std::cout << "through the pointer: " << *p << "\n";
    *p -= 0.3;
    std::cout << "battery_volts is now " << battery_volts << "\n";
    std::cout << std::boolalpha << "p holds battery_volts' address: " << (p == &battery_volts) << "\n";
}
```

```output
through the pointer: 12.4
battery_volts is now 12.1
p holds battery_volts' address: true
```

Three new pieces of syntax, all with the same two symbols:

- `double* p` declares `p` as a **pointer to a `double`**: a variable that holds the address of a `double`.
- `&battery_volts` is the **address of** `battery_volts`. (A `&` in front of a variable in an expression means "address of". A `&` after a type in a declaration means "reference to", lesson 2.5. Same symbol, two jobs.)
- `*p` **dereferences** the pointer: it means "the variable at the address in `p`". `*p -= 0.3;` changes `battery_volts` itself.

If you print `p` itself, you get the address, a long number such as `0x7ffd5e8c1a38` that changes every run. It is rarely interesting; what it points at is.

## nullptr: pointing at nothing

A pointer can hold the special value `nullptr`, meaning "no object". That is exactly what an optional part needs:

::: scene rear
connected: 1
wall: 1.2
:::

```cpp run
#include <iostream>
#include <string>

class DistanceSensor {
public:
    virtual ~DistanceSensor() = default;
    virtual double distance_m() const = 0;
};

class Ultrasonic : public DistanceSensor {
public:
    explicit Ultrasonic(double echo_s) : echo_s_(echo_s) {}
    double distance_m() const override { return 343.0 * echo_s_ / 2.0; }
private:
    double echo_s_;
};

class Robot {
public:
    Robot(const DistanceSensor& front, const DistanceSensor* rear) : front_(front), rear_(rear) {}

    bool can_go_forward() const {
        return front_.distance_m() > 0.5;
    }

    bool can_reverse() const {
        if (rear_ == nullptr) {
            return false;                 // nothing is watching behind: never reverse
        }
        return rear_->distance_m() > 0.4;
    }

private:
    const DistanceSensor& front_;         // always fitted
    const DistanceSensor* rear_;          // may be nullptr
};

int main() {
    Ultrasonic front(0.01), back(0.004);
    Robot with_rear(front, &back);
    Robot without_rear(front, nullptr);
    std::cout << std::boolalpha;
    std::cout << "with a rear sensor: forward " << with_rear.can_go_forward()
              << ", reverse " << with_rear.can_reverse() << "\n";
    std::cout << "without one: forward " << without_rear.can_go_forward()
              << ", reverse " << without_rear.can_reverse() << "\n";
}
```

```output
with a rear sensor: forward true, reverse true
without one: forward true, reverse false
```

- The front sensor is a reference: every robot has one, and a reference can never be null, so `can_go_forward` can use it without a check.
- The rear sensor is a pointer, given `&back` for one robot and `nullptr` for the other.
- `rear_->distance_m()` calls a member function through a pointer. `->` is short for `(*rear_).distance_m()`: follow the pointer, then use the member.
- `can_reverse` checks for `nullptr` first, and if there is no sensor, it refuses. The safe answer when you do not know is "no".

The demo is this robot, backing up towards a wall. Connect and disconnect the rear sensor: with it, the robot reverses and stops 0.4 m short of the wall; without it, `can_reverse()` is `false` and the robot will not move backwards at all.

## Never follow a null pointer

Leave the check out, and call `rear_->distance_m()` on the robot with no rear sensor:

```text
Segmentation fault (core dumped)
```

Following a null pointer is undefined behaviour. On a computer it usually crashes at once, as here, with the operating system stopping the program for touching memory it does not own (a "segmentation fault"). On a small microcontroller it may not crash at all, and read rubbish as a distance instead. Either is a disaster on a moving robot. **Every pointer that can be null must be checked before it is followed.** That check is the whole cost of using a pointer, and it is why you should use a reference whenever "nothing" is not a possibility.

## Pointer or reference?

| | Reference `T&` | Pointer `T*` |
|---|---|---|
| Can mean "nothing" | no | yes, `nullptr` |
| Can be changed to refer to something else | no | yes |
| Used with | the name itself | `*p` and `p->` |
| Must be checked before use | never | if it can be null |

Use a reference unless you need one of the two things only a pointer can do: be null, or be pointed somewhere else later. A pointer that is changed to point at something else:

```cpp
const DistanceSensor* nearest = &front;
if (back.distance_m() < nearest->distance_m()) {
    nearest = &back;                      // now points at the other sensor
}
```

## Different sensors in one vector

Lesson 3.5 could pass any sensor to a function, but could not keep several kinds in one container. A `std::vector<DistanceSensor>` is impossible: the interface is abstract, and a vector needs every element to be the same size, while an ultrasonic sensor and a lidar are different sizes. A vector of *pointers* works, because every pointer is the same size whatever it points at:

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
    double distance_m() const override { return 343.0 * echo_s_ / 2.0; }
    std::string name() const override { return "ultrasonic"; }
private:
    double echo_s_;
};

class InfraredTof : public DistanceSensor {
public:
    explicit InfraredTof(int mm) : mm_(mm) {}
    double distance_m() const override { return mm_ / 1000.0; }
    std::string name() const override { return "infrared"; }
private:
    int mm_;
};

int main() {
    Ultrasonic sonar(0.004);
    InfraredTof left_ir(820), right_ir(240);
    std::vector<const DistanceSensor*> sensors = {&sonar, &left_ir, &right_ir};

    const DistanceSensor* nearest = nullptr;
    for (const DistanceSensor* s : sensors) {
        std::cout << s->name() << ": " << s->distance_m() << " m\n";
        if (nearest == nullptr || s->distance_m() < nearest->distance_m()) {
            nearest = s;
        }
    }
    std::cout << "nearest: " << nearest->name() << " at " << nearest->distance_m() << " m\n";
}
```

```output
ultrasonic: 0.686 m
infrared: 0.82 m
infrared: 0.24 m
nearest: infrared at 0.24 m
```

`nearest` starts as `nullptr`, meaning "none found yet", and `nearest == nullptr || ...` uses lesson 1.7's short-circuit: when `nearest` is null, the right side, which would follow it, is never evaluated. At the end it cannot be null, because the vector was not empty.

These pointers do not own the sensors. The sensors are local variables in `main`, and the vector only points at them, so the sensors must outlive the vector. Lesson 4.4 shows a vector that owns its sensors.

## this

Inside a member function, `this` is a pointer to the object the function was called on. `this->speed_mps_` is the same as `speed_mps_`; C++ fills in the `this->` for you.

```cpp run
#include <iostream>

class Motor {
public:
    bool is(const Motor& other) const {
        return this == &other;            // is other this very object?
    }
private:
    double speed_mps_ = 0.0;
};

int main() {
    Motor left, right;
    std::cout << std::boolalpha << left.is(left) << " " << left.is(right) << "\n";
}
```

```output
true false
```

Now `return *this;` from lesson 3.3's `operator+=` makes sense: `this` is a pointer to the object, and `*this` is the object itself, returned by reference.

## Pointers and const

`const` can apply to what is pointed at, or to the pointer itself. Read the declaration from right to left, as in lesson 2.5:

| Declaration | Read as | You may change |
|---|---|---|
| `const DistanceSensor* p` | a pointer to a constant sensor | `p`, not the sensor |
| `DistanceSensor* const p` | a constant pointer to a sensor | the sensor, not `p` |
| `const DistanceSensor* const p` | a constant pointer to a constant sensor | neither |

The first is by far the most common: "I may look at this sensor, and I may switch to looking at another, but I will not change it."

::: note What about new and delete?
Older C++ made objects on the heap with `new` and gave them back with `delete`, through pointers: `Ultrasonic* s = new Ultrasonic(0.004); ... delete s;`. Forget the `delete`, and the memory is never given back (a **memory leak**); `delete` twice, or use the object after `delete`, and the program's behaviour is undefined. This course does not use `new` and `delete` directly. Lessons 4.3 and 4.4 show how modern C++ does the same job with no way to forget.
:::

::: warn Common mistakes at this stage
- **Following a pointer without checking for `nullptr`**, when it can be null.
- **A pointer to something that has been destroyed.** A pointer to a local variable dangles after its block ends, just like a reference (lesson 4.1). It is often called a dangling pointer.
- **Mixing up `&` and `*`.** In a declaration, `T*` is a pointer and `T&` a reference. In an expression, `&x` is an address and `*p` follows a pointer.
- **A pointer where a reference would do.** If it can never be null, make it a reference, and the check is never needed.
- **Leaving a pointer uninitialised.** `double* p;` holds rubbish, not `nullptr`. Always give a pointer a value, or `nullptr`.
:::

## Tasks

::: task 5 Through a pointer
Write `void drain(double* volts, double by)` that lowers a battery voltage through a pointer, and does nothing if the pointer is `nullptr`. Call it with the address of a variable, and with `nullptr`.

::: solution
```cpp
void drain(double* volts, double by) {
    if (volts == nullptr) {
        return;
    }
    *volts -= by;
}
```

`drain(&battery_volts, 0.2);` lowers it; `drain(nullptr, 0.2);` does nothing. A `double&` parameter would do the first job more simply, which is why references are usually the better choice; the pointer is only worth it because "no battery" is allowed here.
:::
:::

::: task 5 Find a sensor by name
Write `const DistanceSensor* find(const std::vector<const DistanceSensor*>& sensors, const std::string& name)` that returns the first sensor with that name, or `nullptr` if there is none. Use it, and check the result before using it.

::: solution
```cpp
const DistanceSensor* find(const std::vector<const DistanceSensor*>& sensors, const std::string& name) {
    for (const DistanceSensor* s : sensors) {
        if (s->name() == name) {
            return s;
        }
    }
    return nullptr;
}
```

```cpp
const DistanceSensor* lidar = find(sensors, "lidar");
if (lidar == nullptr) {
    std::cout << "no lidar fitted\n";
} else {
    std::cout << lidar->distance_m() << "\n";
}
```

Returning `nullptr` for "not found" is a common pattern, and it means every caller must check. Lesson 5.4 shows `std::optional`, which makes forgetting harder.
:::
:::

::: task 4 Two optional sensors
Give `Robot` a second optional sensor, `const DistanceSensor* left_`, and a `bool can_turn_left() const` that is `true` only if the left sensor is fitted and reads more than 0.3 m.

::: solution
```cpp
bool can_turn_left() const {
    return left_ != nullptr && left_->distance_m() > 0.3;
}
```

Short-circuit `&&` makes this safe in one line: when `left_` is null, `left_->distance_m()` is never reached.
:::
:::

::: task 3 Find the bug
This crashes on a robot without a rear sensor. Why, and what is the fix?

```cpp
bool can_reverse() const {
    double behind = rear_->distance_m();
    if (rear_ == nullptr) {
        return false;
    }
    return behind > 0.4;
}
```

::: solution
The pointer is followed on the first line, before it is checked. On a robot without a rear sensor, `rear_` is `nullptr`, and following it is undefined behaviour, here a crash. The check must come first, as in the lesson.
:::
:::

## Check yourself

::: check
Q: `int a = 5; int* p = &a; *p = 9;` What is `a`?
- 5
* 9
- The address of `a`
Why: `*p` is the variable `p` points at, which is `a`.

Q: When should a member be a pointer rather than a reference?
* When there may be no object, or it must be pointed somewhere else later
- Always, because pointers are faster
- Never
Why: Otherwise a reference is simpler and never needs a null check.

Q: What does `rear_->distance_m()` mean?
- Subtract `distance_m` from `rear_`
* Follow the pointer `rear_` and call `distance_m` on the object
- Compare `rear_` with `distance_m`
Why: `p->f()` is short for `(*p).f()`.

Q: Why can a `std::vector<const DistanceSensor*>` hold different kinds of sensor?
- Vectors can hold anything
* Every pointer is the same size, whatever kind of sensor it points at
- The sensors are copied into it
Why: A vector of the sensors themselves is impossible, because the interface is abstract and the kinds differ in size.

Q: What is `this`?
- The class's name
* A pointer to the object a member function was called on
- A copy of the object
Why: `*this` is the object itself.
:::

## Key terms

| Term | Meaning |
|---|---|
| Pointer | A variable that holds the address of another value: `double* p`. |
| `&x` | The address of `x`. |
| `*p` | The value `p` points at: dereferencing. |
| `nullptr` | The pointer value meaning "no object". |
| `->` | Uses a member through a pointer: `p->f()` is `(*p).f()`. |
| Segmentation fault | A crash from touching memory the program does not own, such as through a null pointer. |
| Dangling pointer | A pointer to something that has been destroyed. |
| `this` | A pointer to the current object, inside a member function. |
| Memory leak | Memory taken from the heap and never given back. |
