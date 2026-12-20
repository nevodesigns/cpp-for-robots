title: std::optional and errors
minutes: 65
robot: Readings do not always arrive. A cable works loose, a radio link drops for half a second, a sensor stops while it resets. Code that pretends there is always a reading, by using the last one, or 0, or some special number, will one day drive on a reading that is not real. And some things go wrong in ways a function cannot fix where it is: a configuration file says the top speed is "fast". This lesson shows how to say "there may be no value" in a way the compiler makes you deal with, and how to report and handle errors.
can:
  - return "maybe a value" with `std::optional`, and use one safely
  - say why `std::optional` is safer than `nullptr` or a special number for "nothing"
  - catch an error with `try` and `catch`, and get its message
  - catch the errors that `at`, `std::stod` and a constructor's `throw` raise
  - write an error type of your own
  - choose between `std::optional` and an exception
---

## Before you start

::: check
Q: In lesson 4.2, how did `find(sensors, "lidar")` say there was no lidar?
- It threw an error
* It returned `nullptr`, and every caller had to remember to check
- It returned 0
Why: Lesson 4.2 promised a safer way. Here it is.
:::

## Maybe a value: std::optional

A `std::optional<double>`, from `<optional>`, holds either a `double` or nothing at all:

::: scene dropout
gap: 2
policy: 0
:::

```cpp run
#include <iostream>
#include <optional>

class Sonar {
public:
    void arrive(double m) { latest_ = m; }
    void lose() { latest_ = std::nullopt; }          // the cable came loose
    std::optional<double> latest() const { return latest_; }
private:
    std::optional<double> latest_;                   // starts empty
};

void act(const Sonar& sonar) {
    std::optional<double> d = sonar.latest();
    if (!d) {
        std::cout << "no reading: hold still\n";
        return;
    }
    std::cout << "reading " << *d << " m: " << (*d < 0.6 ? "stop" : "drive") << "\n";
}

int main() {
    Sonar sonar;
    act(sonar);
    sonar.arrive(1.8);
    act(sonar);
    sonar.lose();
    act(sonar);
    sonar.arrive(0.4);
    act(sonar);
}
```

```output
no reading: hold still
reading 1.8 m: drive
no reading: hold still
reading 0.4 m: stop
```

- A default `std::optional` is empty. `std::nullopt` also means "empty".
- Assigning a `double` to it fills it.
- `if (!d)` asks whether it is empty; `if (d)` or `d.has_value()` asks whether it holds a value.
- `*d` is the value inside, as with a pointer (lesson 4.2). Only use it after checking.

The type itself tells everyone, the compiler included, that there may be no reading. A function returning `double` would have had to invent one: the old value, 0, or -1. Each of those is a real distance to the code that receives it, and the robot would act on a number that was never measured.

The demo shows what that costs. The robot drives towards the end of a track; the sensor drops out for a while, and while it is out, someone puts a box in the robot's path. With `std::optional` (policy 0), "no reading" means hold still. Switch to policy 1, which keeps using the last reading it had, and lengthen the dropout: the robot drives on, blind, into the box.

## Using a value with care

```cpp run
#include <iostream>
#include <optional>

int main() {
    std::optional<double> wheel_radius;                    // not set in the configuration
    std::cout << "using " << wheel_radius.value_or(0.05) << " m\n";

    wheel_radius = 0.065;
    std::cout << "using " << wheel_radius.value_or(0.05) << " m\n";

    std::optional<double> empty;
    try {
        std::cout << empty.value() << "\n";
    } catch (const std::bad_optional_access& e) {
        std::cout << "error: " << e.what() << "\n";
    }
}
```

```output
using 0.05 m
using 0.065 m
error: bad optional access
```

- `value_or(0.05)` gives the value, or the fallback if there is none. Good for settings with a sensible default.
- `value()` gives the value, or *throws an error* if there is none. That is safer than `*d` on an empty optional, which is undefined behaviour, but it turns a forgotten check into an error at run time. The `try` and `catch` around it are explained next.

`std::optional` also replaces lesson 4.2's `nullptr` for "not found":

```cpp
std::optional<std::size_t> index_of(const std::vector<std::string>& names, const std::string& wanted) {
    for (std::size_t i = 0; i < names.size(); ++i) {
        if (names[i] == wanted) {
            return i;
        }
    }
    return std::nullopt;
}
```

## Catching errors

Some problems cannot be dealt with where they are found. `std::stod("fast")` cannot invent a number; a `Motor` constructor given a negative limit (lesson 3.2) cannot make a motor. They **throw** an error, also called an **exception**, and the error travels outwards through the functions that called them, destroying their objects on the way (lesson 4.3), until a `catch` that matches it:

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

class Motor {
public:
    explicit Motor(double max_mps) : max_mps_(max_mps) {
        if (max_mps <= 0.0) {
            throw std::invalid_argument("motor limit must be above 0");
        }
    }
private:
    double max_mps_;
};

int main() {
    std::vector<double> scan(360, 2.0);
    try {
        std::cout << scan.at(400) << "\n";
    } catch (const std::out_of_range& e) {
        std::cout << "out of range: " << e.what() << "\n";
    }

    try {
        double speed = std::stod("fast");
        std::cout << speed << "\n";
    } catch (const std::invalid_argument& e) {
        std::cout << "not a number: " << e.what() << "\n";
    }

    try {
        Motor m(-1.0);
    } catch (const std::invalid_argument& e) {
        std::cout << "bad motor: " << e.what() << "\n";
    }
    std::cout << "the program carries on\n";
}
```

```output
out of range: vector::_M_range_check: __n (which is 400) >= this->size() (which is 360)
not a number: stod
bad motor: motor limit must be above 0
the program carries on
```

Each `try` block is watched. When something inside it throws, the rest of the block is skipped, and the `catch` whose type matches runs; then the program carries on after it. These are the three errors lessons 2.1, 2.2 and 3.2 left uncaught, now handled.

- Catch by `const &`, as here. Catching by value copies the error and can lose part of it: the copy is only the base part, as lesson 3.5 warned for sensors passed by value. This is called **slicing**.
- `e.what()` gives the error's message. The standard library's messages are short and written for programmers (`stod` says only which function failed), so when the error reaches a person, add what *you* know: which file, which line, which setting.

## Which errors there are

The standard errors form a family, all derived from `std::exception`:

| Error | Thrown by, for example |
|---|---|
| `std::out_of_range` | `at` with a bad index |
| `std::invalid_argument` | `std::stod` on text that is not a number; your own checks |
| `std::bad_optional_access` | `value()` on an empty `std::optional` |
| `std::runtime_error` | your own, for things that go wrong while running |
| `std::bad_alloc` | asking for more memory than there is |

`catch (const std::exception& e)` catches any of them, because each *is a* `std::exception` (lesson 3.5). Put the more particular `catch` blocks first: C++ uses the first one that matches.

## An error of your own

A robot's own errors deserve names. Derive from `std::runtime_error`, and give it what the handler will need:

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>

class SensorTimeout : public std::runtime_error {
public:
    SensorTimeout(const std::string& sensor, double seconds)
        : std::runtime_error(sensor + " has sent nothing for " + std::to_string(seconds) + " s"),
          sensor_(sensor) {}
    const std::string& sensor() const { return sensor_; }
private:
    std::string sensor_;
};

void check(double seconds_since_reading) {
    if (seconds_since_reading > 0.5) {
        throw SensorTimeout("front lidar", seconds_since_reading);
    }
}

int main() {
    try {
        check(0.1);
        std::cout << "first check fine\n";
        check(0.8);
        std::cout << "never printed\n";
    } catch (const SensorTimeout& e) {
        std::cout << "stopping: " << e.what() << "\n";
        std::cout << "restart " << e.sensor() << "\n";
    } catch (const std::exception& e) {
        std::cout << "other error: " << e.what() << "\n";
    }
}
```

```output
first check fine
stopping: front lidar has sent nothing for 0.800000 s
restart front lidar
```

`: std::runtime_error(...)` in the constructor's initialiser list gives the base class its message, which `what()` then returns. The handler catches `SensorTimeout` first, so it can use `e.sensor()` to restart the right one; anything else falls through to the general `catch`. (The message shows `std::to_string`'s six decimal places, lesson 2.2; an `std::ostringstream` would print 0.8.)

## optional, or an exception?

| Use | When |
|---|---|
| `std::optional` | "no value" is a normal, expected outcome: no reading yet, no such key, nothing found |
| an exception | something went wrong that this code cannot sensibly handle, and the caller must not miss it: a bad configuration, a broken invariant, hardware that failed |

A dropout of one reading is normal: `std::optional`. A lidar that has sent nothing for half a second is a fault: an exception that the robot's top level catches, stopping the motors (lesson 4.3) and telling the operator.

One more consideration is special to robots. Throwing an exception takes an unpredictable amount of time, so many teams do not throw inside a hard real-time control loop, and some small microcontrollers are built with exceptions switched off entirely. There, `std::optional` and plain error values carry the errors, and exceptions are kept for start-up, configuration and shutting down.

::: warn Common mistakes at this stage
- **`*opt` without checking.** On an empty `std::optional` it is undefined behaviour. Check first, or use `value_or`.
- **Special values for "nothing".** -1, 0 or 999 look like real readings to the code that gets them. Use `std::optional`.
- **Catching by value.** Catch `const std::exception&`, not `std::exception`.
- **Catching everything and carrying on.** An error caught and ignored is worse than a crash: the program now runs in a state nobody planned for. Handle it, or let it reach a level that can.
- **The general `catch` first.** It catches everything, and the particular ones after it are never reached.
- **Throwing from a destructor.** Never (lesson 4.3).
:::

## Tasks

::: task 5 The nearest, maybe
Write `std::optional<double> nearest(const std::vector<double>& scan)` that returns the smallest reading, or nothing for an empty scan. Call it on an empty vector and on `{1.4, 0.7, 2.2}`, and print what you get with `value_or(-1.0)`. Then explain why printing `-1` to the operator might still be a bad idea.

::: solution
```cpp
std::optional<double> nearest(const std::vector<double>& scan) {
    if (scan.empty()) {
        return std::nullopt;
    }
    return *std::min_element(scan.begin(), scan.end());
}
```

It gives nothing, then 0.7. `value_or(-1.0)` prints -1 for the empty one, which a person may read as a distance. Better: `if (auto d = nearest(scan)) { print *d } else { print "no readings" }`. The `if (auto d = ...)` form makes `d` and tests it in one line, and `d` only exists inside the `if`.
:::
:::

::: task 5 Read settings safely
Lines of a configuration look like `max_speed 1.0`. Read lines from the input until it runs out; for each, read a name and the rest as text, then turn the text into a `double` with `std::stod` inside a `try`. Print every good setting, and for a bad one print the line number and the name.

::: solution
```cpp
std::string line;
int number = 0;
while (std::getline(std::cin, line)) {
    ++number;
    std::istringstream in(line);
    std::string name, text;
    in >> name >> text;
    try {
        double value = std::stod(text);
        std::cout << name << " = " << value << "\n";
    } catch (const std::invalid_argument&) {
        std::cout << "line " << number << ": " << name << " is not a number\n";
    }
}
```

With `max_speed 1.0`, `max_accel fast` and `stop_distance 0.5`, it prints the first and third, and `line 2: max_accel is not a number`. The error message says what the person can fix, not just "stod".
:::
:::

::: task 4 Restart or give up
Change the `SensorTimeout` example so that `main` calls `check` with 0.1, 0.8 and 1.6 in a loop, each inside its own `try`, and counts the timeouts. After two, it should print `giving up: too many timeouts` and stop.

::: solution
```cpp
int timeouts = 0;
for (double t : {0.1, 0.8, 1.6}) {
    try {
        check(t);
    } catch (const SensorTimeout& e) {
        std::cout << e.what() << "\n";
        if (++timeouts == 2) {
            std::cout << "giving up: too many timeouts\n";
            return 1;
        }
    }
}
```

Putting the `try` inside the loop means one error does not end the loop; the count decides when to stop trying.
:::
:::

::: task 3 Which one?
Should each of these be a `std::optional` or an exception? (a) The latest reading from a sensor that sends 10 a second. (b) A configuration file that is missing entirely. (c) Looking up a sensor by a name the operator typed. (d) A `Battery` constructed with a capacity of -2 Ah.

::: solution
(a) `std::optional`: between readings, or during a dropout, having none is normal. (b) An exception: the robot cannot start without it, and the top level should report it clearly. (c) `std::optional`: a typo is an expected outcome, and the code can say "no such sensor" and ask again. (d) An exception, from the constructor, as in lesson 3.2: an object with a broken invariant must never exist.
:::
:::

## Check yourself

::: check
Q: What does a default-made `std::optional<double>` hold?
- 0.0
* Nothing
- A random value
Why: It starts empty; you fill it by assigning a value.

Q: What does `reading.value_or(0.0)` do when `reading` is empty?
* Returns 0.0
- Throws an error
- Undefined behaviour
Why: `value_or` gives the fallback. `value()` would throw, and `*reading` would be undefined behaviour.

Q: Something in a `try` block throws `std::out_of_range`. Which `catch` runs, if the blocks are `catch (const std::out_of_range&)` then `catch (const std::exception&)`?
* The first one
- The second one
- Both
Why: The first matching `catch` is used, and `out_of_range` matches the first.

Q: Why is `std::optional` better than returning -1 for "no reading"?
- It is faster
* The type says there may be no value, so code that forgets to check stands out, and -1 can never be mistaken for a reading
- -1 cannot be stored in a `double`
Why: A special number looks like real data to whoever receives it.
:::

## Key terms

| Term | Meaning |
|---|---|
| `std::optional` | Holds a value or nothing, from `<optional>`. |
| `std::nullopt` | "Nothing", for a `std::optional`. |
| `value_or` | The value, or a fallback if there is none. |
| Exception | An error thrown by `throw`, travelling outwards until caught. |
| `try`, `catch` | Watch a block, and handle an exception of a given type thrown inside it. |
| `what()` | An exception's message. |
| `std::exception` | The base of the standard library's errors. |
| `std::runtime_error` | The usual base for your own errors. |
| Dropout | A stretch of time when a sensor sends nothing. |
