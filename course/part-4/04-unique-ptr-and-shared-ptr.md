title: unique_ptr and shared_ptr
minutes: 60
robot: Which distance sensor the robot has is written in its configuration file, so the program only finds out when it starts. It must make the right kind, keep it for as long as the robot runs, and give it back at the end. Elsewhere, the front camera's driver is used by two parts of the program at once, the one recording video and the one looking for obstacles, and must stay open until both are done. These are questions of ownership: who keeps an object alive, and who is allowed to destroy it. This lesson answers them with smart pointers.
can:
  - own an object on the heap with `std::unique_ptr`, made with `std::make_unique`
  - choose the kind of an object while the program runs, and own it through its interface
  - keep different kinds of sensor in one vector that owns them
  - hand ownership on with `std::move`
  - share ownership with `std::shared_ptr`, and say when to
  - say why the base class needs a virtual destructor, with the case it saves
---

## Before you start

::: check
Q: In lesson 4.2, why could a `std::vector<const DistanceSensor*>` not own its sensors?
* Raw pointers only point; nothing destroys what they point at
- Vectors cannot hold pointers
- The sensors were too big
Why: The sensors had to be local variables in `main` that outlived the vector. This lesson gives the vector owners instead.
:::

## std::unique_ptr

A **`std::unique_ptr`**, from `<memory>`, is a pointer that owns what it points at. When the `unique_ptr` is destroyed, it destroys the object too. It is RAII (lesson 4.3) for an object on the heap:

```cpp run
#include <iostream>
#include <memory>
#include <string>

class Camera {
public:
    explicit Camera(const std::string& name) : name_(name) {
        std::cout << "  " << name_ << ": opened\n";
    }
    ~Camera() {
        std::cout << "  " << name_ << ": closed\n";
    }
    void grab() const {
        std::cout << "  " << name_ << ": frame grabbed\n";
    }
private:
    std::string name_;
};

int main() {
    std::cout << "start\n";
    {
        std::unique_ptr<Camera> cam = std::make_unique<Camera>("front camera");
        cam->grab();
    }
    std::cout << "after the block\n";
}
```

```output
start
  front camera: opened
  front camera: frame grabbed
  front camera: closed
after the block
```

- `std::make_unique<Camera>("front camera")` makes a `Camera` on the heap, passing `"front camera"` to its constructor, and returns a `unique_ptr` that owns it.
- `cam->grab()` uses it like any pointer (lesson 4.2).
- At the closing brace, `cam` is destroyed, and it destroys the camera, which closes. There is no `delete` to forget.

It is called *unique* because exactly one `unique_ptr` owns the object. It cannot be copied:

```text
error: use of deleted function 'std::unique_ptr<_Tp, _Dp>::unique_ptr(const std::unique_ptr<_Tp, _Dp>&) [with _Tp = DistanceSensor; ...]'
```

That is the same deleted copy constructor as lesson 4.3's `SerialPort`, for the same reason: two owners would destroy the object twice. Ownership can be *handed on*, though, with `std::move`, below.

## The kind is chosen while running

Here is the problem from the start of the lesson. The configuration says `"sonar"` or `"infrared"`, and the program must make that kind:

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>

class DistanceSensor {
public:
    virtual ~DistanceSensor() = default;
    virtual double distance_m() const = 0;
    virtual std::string name() const = 0;
};

class Ultrasonic : public DistanceSensor {
public:
    double distance_m() const override { return 0.686; }
    std::string name() const override { return "ultrasonic"; }
};

class InfraredTof : public DistanceSensor {
public:
    double distance_m() const override { return 0.35; }
    std::string name() const override { return "infrared"; }
};

std::unique_ptr<DistanceSensor> make_sensor(const std::string& kind) {
    if (kind == "sonar") {
        return std::make_unique<Ultrasonic>();
    }
    if (kind == "infrared") {
        return std::make_unique<InfraredTof>();
    }
    return nullptr;                         // not a kind we know
}

class Robot {
public:
    explicit Robot(std::unique_ptr<DistanceSensor> front) : front_(std::move(front)) {}

    bool safe_to_drive() const {
        return front_ != nullptr && front_->distance_m() >= 0.5;
    }

    std::string sensor_name() const {
        return front_ ? front_->name() : "none";
    }

private:
    std::unique_ptr<DistanceSensor> front_;
};

int main() {
    for (std::string kind : {"sonar", "infrared", "radar"}) {
        Robot robot(make_sensor(kind));
        std::cout << kind << ": sensor " << robot.sensor_name()
                  << ", safe to drive " << std::boolalpha << robot.safe_to_drive() << "\n";
    }
}
```

```output
sonar: sensor ultrasonic, safe to drive true
infrared: sensor infrared, safe to drive false
radar: sensor none, safe to drive false
```

This is called a **factory function**: it decides which class to make, makes it, and hands back ownership through the interface type. A `std::unique_ptr<Ultrasonic>` turns into a `std::unique_ptr<DistanceSensor>` by itself, just as an `Ultrasonic&` can be used as a `DistanceSensor&`. For a kind it does not know, it returns `nullptr`, an empty `unique_ptr`, and the robot treats a missing sensor as unsafe.

Now the robot *owns* its sensor, as lesson 3.5 promised. It is a member, so it lives exactly as long as the robot, and nothing outside can destroy it early. `front_ ? ... : ...` tests whether the `unique_ptr` holds anything, like comparing it with `nullptr`.

## std::move: handing ownership on

`front_(std::move(front))` in `Robot`'s constructor moves ownership from the parameter `front` into the member `front_`. A `unique_ptr` cannot be copied, but it can be **moved**: the new one takes the object, and the old one is left empty, holding `nullptr`. After a move, there is still exactly one owner. `std::move` comes from `<utility>`.

The call `Robot robot(make_sensor(kind));` needs no `std::move`, because what `make_sensor` returns is a temporary with no name: there is nobody left to use it, so C++ moves it automatically. You write `std::move` when moving out of a variable that has a name. Lesson 4.5 explains moving fully.

## A vector that owns different sensors

Lesson 4.2's vector of raw pointers could hold different kinds of sensor but not own them. A vector of `unique_ptr`s does both:

```cpp run
#include <iostream>
#include <memory>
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
    explicit Ultrasonic(double m) : m_(m) {}
    double distance_m() const override { return m_; }
    std::string name() const override { return "ultrasonic"; }
private:
    double m_;
};

class InfraredTof : public DistanceSensor {
public:
    explicit InfraredTof(double m) : m_(m) {}
    double distance_m() const override { return m_; }
    std::string name() const override { return "infrared"; }
private:
    double m_;
};

int main() {
    std::vector<std::unique_ptr<DistanceSensor>> sensors;
    sensors.push_back(std::make_unique<Ultrasonic>(0.69));
    sensors.push_back(std::make_unique<InfraredTof>(0.82));
    sensors.push_back(std::make_unique<InfraredTof>(0.24));

    for (const auto& s : sensors) {
        std::cout << s->name() << ": " << s->distance_m() << " m\n";
    }
}
```

```output
ultrasonic: 0.69 m
infrared: 0.82 m
infrared: 0.24 m
```

The sensors exist only inside the vector. When the vector is destroyed, it destroys each `unique_ptr`, and each one destroys its sensor. `for (const auto& s : sensors)` must take each element by reference: copying a `unique_ptr` is not allowed, and the compiler would say so.

## The case the virtual destructor saves

Each `unique_ptr<DistanceSensor>` above owns, say, an `InfraredTof`, but it only knows it as a `DistanceSensor`. When it destroys it, it calls the destructor *through the interface*. This is the case lesson 3.5 warned about:

```cpp run
#include <iostream>
#include <memory>

class DistanceSensor {
public:
    virtual ~DistanceSensor() {
        std::cout << "  sensor part destroyed\n";
    }
    virtual double distance_m() const = 0;
};

class Lidar : public DistanceSensor {
public:
    ~Lidar() override {
        std::cout << "  lidar: spinning motor stopped\n";
    }
    double distance_m() const override { return 1.0; }
};

int main() {
    std::unique_ptr<DistanceSensor> s = std::make_unique<Lidar>();
    std::cout << "using " << s->distance_m() << "\n";
}
```

```output
using 1
  lidar: spinning motor stopped
  sensor part destroyed
```

Because the destructor is `virtual`, destroying through the interface runs the real object's destructor first, `~Lidar`, which stops the lidar's spinning motor, and then the interface's. Remove `virtual` from `~DistanceSensor`, and only the interface's destructor is called: the lidar's motor is never stopped, and the C++ rules call the whole thing undefined behaviour.

GCC with `-Wall` does *not* warn about this. `-Wnon-virtual-dtor` does, at the class itself:

```text
warning: 'class DistanceSensor' has virtual functions and accessible non-virtual destructor [-Wnon-virtual-dtor]
```

That is why the rule from lesson 3.5 is worth following without thinking: a class with virtual functions gets a virtual destructor.

## std::shared_ptr: more than one owner

Sometimes ownership really is shared. The front camera's driver is used by the video recorder and by the obstacle detector. Neither should close it while the other still needs it; it should close when the *last* of them is done. That is `std::shared_ptr`:

```cpp run
#include <iostream>
#include <memory>
#include <string>

class Camera {
public:
    Camera() { std::cout << "  camera opened\n"; }
    ~Camera() { std::cout << "  camera closed\n"; }
};

int main() {
    std::shared_ptr<Camera> recorder_cam;
    {
        std::shared_ptr<Camera> detector_cam = std::make_shared<Camera>();
        recorder_cam = detector_cam;              // a second owner: shared_ptr can be copied
        std::cout << "owners: " << detector_cam.use_count() << "\n";
    }
    std::cout << "detector done, owners: " << recorder_cam.use_count() << "\n";
    recorder_cam.reset();                          // the last owner lets go
    std::cout << "recorder done\n";
}
```

```output
  camera opened
owners: 2
detector done, owners: 1
  camera closed
recorder done
```

A `shared_ptr` *can* be copied. Each copy is another owner, and the object keeps a count of them, its **use count**. When the detector's `shared_ptr` is destroyed at the closing brace, the count drops to 1 and the camera stays open. When the recorder lets go with `reset()`, it drops to 0, and the camera closes.

Use `shared_ptr` only when ownership truly is shared. It costs more than `unique_ptr`: the count has to be kept, and safely when several threads are involved (lesson 6.4). Worse, it makes it harder to know when an object will be destroyed, which is often the most important question about a robot's hardware. Two objects that hold `shared_ptr`s to each other are never destroyed at all, because each keeps the other's count above zero. `std::weak_ptr` exists to break such loops; you will rarely need it.

## Owning, and just using

Ownership and use are separate questions:

| A function or class that... | takes |
|---|---|
| only uses a sensor during a call | `const DistanceSensor&` (or `DistanceSensor*` if it may be missing) |
| takes ownership and keeps it | `std::unique_ptr<DistanceSensor>`, moved in |
| shares ownership with others | `std::shared_ptr<DistanceSensor>` |

So lesson 3.5's `check(const DistanceSensor&)` is still right, and is called with `check(*s)` on a `unique_ptr` `s`: `*s` is the sensor itself. A function that only looks should not take a smart pointer at all; that would say it cares about ownership, when it does not.

::: warn Common mistakes at this stage
- **`new` and `delete` by hand.** Use `std::make_unique` (or `std::make_shared`); nothing then needs deleting.
- **Trying to copy a `unique_ptr`.** Move it with `std::move` if ownership is meant to change hands.
- **Using a `unique_ptr` after moving from it.** It is empty: following it is following `nullptr`.
- **`shared_ptr` by default.** Start with `unique_ptr`; share only when there really are several owners.
- **Smart pointer parameters for functions that only use the object.** Take a reference.
- **A base class without a virtual destructor** when objects are destroyed through it.
:::

## Tasks

::: task 5 Own a battery
Make `Robot` from the lesson also own a `std::unique_ptr<Battery>`, made in `main` with `std::make_unique<Battery>(2.0)` (lesson 3.2's task) and moved into the robot's constructor. Add `double battery_percent() const`.

::: solution
```cpp
Robot(std::unique_ptr<DistanceSensor> front, std::unique_ptr<Battery> battery)
    : front_(std::move(front)), battery_(std::move(battery)) {}

double battery_percent() const {
    return battery_ ? battery_->percent() : 0.0;
}
```

With a member `std::unique_ptr<Battery> battery_;`. A `Battery` member by value would also work, since there is only one kind of battery; a `unique_ptr` is worth it when the kind varies or the object must be made later.
:::
:::

::: task 5 The nearest, owned
Using the owning vector from the lesson, find the nearest sensor and print its name. Should the variable that remembers the nearest be a `unique_ptr`?

::: solution
```cpp
const DistanceSensor* nearest = nullptr;
for (const auto& s : sensors) {
    if (nearest == nullptr || s->distance_m() < nearest->distance_m()) {
        nearest = s.get();
    }
}
std::cout << nearest->name() << "\n";
```

No: the vector owns the sensors, and `nearest` only points at one of them. `s.get()` gives the raw, non-owning pointer inside a `unique_ptr`. Making `nearest` a `unique_ptr` would mean two owners.
:::
:::

::: task 4 Add kinds to the factory
Add a `LidarFront` (lesson 3.5) to `make_sensor` for the word `"lidar"`, made from a scan of 360 readings at 3.0 m. Does `Robot` need to change?

::: solution
```cpp
if (kind == "lidar") {
    return std::make_unique<LidarFront>(std::vector<double>(360, 3.0));
}
```

`Robot` does not change at all: it owns a `DistanceSensor` and never knew which kind. Adding a new kind of sensor to a robot is one new class and one new line in the factory.
:::
:::

::: task 3 Owners
Who should own each of these, and with which kind of pointer? (a) The map, built once and used by the planner and the display. (b) The motor driver, used only by the robot. (c) A lidar scan passed to a function that finds the nearest reading.

::: solution
(a) Shared: both use it for the whole run and neither is clearly in charge, so `std::shared_ptr`, or better, one owner (the robot) holding it by value or `unique_ptr` and the planner and display given references. (b) `std::unique_ptr` held by the robot, or simply a member by value. (c) Nobody new owns it: the function takes `const std::vector<double>&`. Most of the time, one clear owner and references for everyone else is the simplest design.
:::
:::

## Check yourself

::: check
Q: When is the object a `std::unique_ptr` owns destroyed?
* When the `unique_ptr` is destroyed or reset
- When the program ends
- When you call `delete`
Why: It is RAII for a heap object: the owner's destructor destroys it.

Q: Why can a `std::unique_ptr` not be copied?
- It is too big
* There would be two owners, and the object would be destroyed twice
- Copying pointers is not allowed in C++
Why: Ownership can be moved instead, leaving exactly one owner.

Q: After `Robot r(std::move(sensor));`, what does `sensor` hold?
- A copy of the sensor
* Nothing: `nullptr`, because ownership moved into the robot
- The same sensor, now shared
Why: Moving a `unique_ptr` empties the one moved from.

Q: When is a `std::shared_ptr`'s object destroyed?
- When the first owner is destroyed
* When the last owner is destroyed or reset
- Never
Why: It counts its owners and destroys the object at zero.

Q: A function only reads the distance from a sensor. What should it take?
- `std::unique_ptr<DistanceSensor>`
- `std::shared_ptr<DistanceSensor>`
* `const DistanceSensor&`
Why: It does not own anything, so it should not take an owning type.
:::

## Key terms

| Term | Meaning |
|---|---|
| Ownership | Being responsible for destroying an object. |
| Smart pointer | A class that owns a heap object and destroys it for you. |
| `std::unique_ptr` | A smart pointer with exactly one owner; can be moved, not copied. |
| `std::make_unique` | Makes an object on the heap and returns a `unique_ptr` to it. |
| Factory function | A function that chooses which class to make, and returns it through an interface. |
| `std::move` | Hands an object's contents on to another, leaving the original empty. |
| `std::shared_ptr` | A smart pointer with shared ownership, counted. |
| Use count | How many `shared_ptr`s own an object. |
| `get()` | The raw, non-owning pointer inside a smart pointer. |
