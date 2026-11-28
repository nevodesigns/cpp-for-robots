title: Lambdas
minutes: 60
robot: Lesson 5.2's algorithms worked with fixed values: count the zeros, remove the 99s. Real questions have rules in them: how many readings are closer than the safety limit? Remove every reading the sensor marks as weak. Sort the detected obstacles nearest first. Tell every part of the program when the emergency stop is pressed. A lambda is a small function written right where it is needed, often in one line, and it turns each of these into a single, readable statement.
can:
  - write a lambda and pass it to an algorithm such as `std::count_if`
  - capture variables from around the lambda, by value or by reference
  - sort a vector of structs by any member
  - remove values that match a rule
  - store functions in `std::function`, and call them later as callbacks
  - avoid a lambda that refers to a variable that no longer exists
---

## Before you start

::: check
Q: In lesson 5.2, what did `std::count(v.begin(), v.end(), 0.0)` count?
* The elements equal to 0.0
- The elements less than 0.0
- All the elements
Why: It can only count one exact value. To count by a rule, it needs a function: a lambda.
:::

## A function written in place

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<double> scan = {2.1, 0.8, 1.4, 0.4, 3.2, 0.9, 1.1};
    auto close = std::count_if(scan.begin(), scan.end(), [](double d) { return d < 1.0; });
    std::cout << close << " readings closer than 1 m\n";
}
```

```output
3 readings closer than 1 m
```

`[](double d) { return d < 1.0; }` is a **lambda**: a function with no name, written where it is used. Its parts are the same as any function's (lesson 1.9), with `[]` in place of the name:

```text
[]          (double d)         { return d < 1.0; }
capture     parameters         body
```

`std::count_if` calls it once for each element and counts how many times it returns `true`. A function that answers yes or no about an element, like this one, is called a **predicate**. The `_if` algorithms all take one: `count_if`, `find_if`, `remove_if`, `any_of`, `all_of`, `none_of`.

## Capturing

The safety limit should not be typed into the lambda; it belongs in a variable. A lambda can use variables from around it, but only those it **captures**, named in the square brackets:

::: scene filter
limit: 1.0
rule: 0
:::

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<double> scan = {2.1, 0.8, 1.4, 0.4, 3.2, 0.9, 1.1};
    double limit = 1.2;

    auto too_close = [limit](double d) { return d < limit; };

    std::cout << std::count_if(scan.begin(), scan.end(), too_close) << " closer than " << limit << " m\n";
    std::cout << std::boolalpha;
    std::cout << "any closer than 0.5 m? " << std::any_of(scan.begin(), scan.end(), [](double d) { return d < 0.5; }) << "\n";
    std::cout << "all within 5 m? " << std::all_of(scan.begin(), scan.end(), [](double d) { return d < 5.0; }) << "\n";

    auto first = std::find_if(scan.begin(), scan.end(), too_close);
    if (first != scan.end()) {
        std::cout << "first one too close is " << *first << " m, at index " << (first - scan.begin()) << "\n";
    }
}
```

```output
4 closer than 1.2 m
any closer than 0.5 m? true
all within 5 m? true
first one too close is 0.8 m, at index 1
```

- `[limit]` captures `limit` **by value**: the lambda keeps its own copy, made when the lambda is made.
- A lambda can be stored in a variable, here `too_close`, with `auto` (its real type has no name you could write). Then it can be used several times.
- `std::any_of` asks "is it true for at least one?", `std::all_of` "for every one?", and `std::find_if` returns an iterator to the first one, or `end()`.

The demo runs `count_if` with a lambda on a real lidar scan (lesson 2.1's room). Move the limit and switch the rule between "closer than" and "further than", and the rays the lambda says `true` for light up.

To change a variable from inside a lambda, capture it **by reference**, with `&`:

```cpp
double total = 0.0;
std::for_each(scan.begin(), scan.end(), [&total](double d) { total += d; });
```

`std::for_each` calls the lambda on every element. `[&total]` lets the lambda add to `main`'s `total` itself, not to a copy.

## Sorting by a rule

`std::sort` can be given a comparison: a lambda that takes two elements and returns `true` if the first should come before the second. That sorts structs by any member:

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

struct Obstacle {
    std::string kind;
    double distance_m = 0.0;
    double angle_deg = 0.0;
};

int main() {
    std::vector<Obstacle> seen = {{"chair", 2.4, 30}, {"person", 1.1, -15}, {"box", 3.0, 80}, {"wall", 0.9, 170}};

    std::sort(seen.begin(), seen.end(),
              [](const Obstacle& a, const Obstacle& b) { return a.distance_m < b.distance_m; });

    for (const auto& o : seen) {
        std::cout << o.kind << " at " << o.distance_m << " m\n";
    }

    auto ahead = std::count_if(seen.begin(), seen.end(),
                               [](const Obstacle& o) { return o.angle_deg > -45 && o.angle_deg < 45; });
    std::cout << ahead << " of them ahead\n";
}
```

```output
wall at 0.9 m
person at 1.1 m
chair at 2.4 m
box at 3 m
2 of them ahead
```

Swap `<` for `>` and they come furthest first. Sort by `angle_deg` instead and they come in order round the robot. The comparison takes its parameters by `const &` (lesson 2.5): it is called many times, and copying the obstacles each time would be waste.

## Removing by a rule

Lesson 5.2's erase-remove pattern takes a predicate too, with `std::remove_if`:

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

struct Reading {
    double distance_m = 0.0;
    int strength = 0;       // how strong the echo was, 0 to 100
};

int main() {
    std::vector<Reading> scan = {{1.2, 80}, {0.3, 12}, {2.0, 65}, {0.9, 8}, {1.7, 90}};
    const int min_strength = 20;

    scan.erase(std::remove_if(scan.begin(), scan.end(),
                              [min_strength](const Reading& r) { return r.strength < min_strength; }),
               scan.end());

    std::cout << scan.size() << " readings kept:";
    for (const auto& r : scan) {
        std::cout << " " << r.distance_m;
    }
    std::cout << "\n";
}
```

```output
3 readings kept: 1.2 2 1.7
```

Many lidars report how strong each echo was. Weak ones, from dark or angled surfaces, are less reliable, and here the two weak readings happen to be the two nearest. Without the filter, the robot would think something was 0.3 m away. With it, the rule, "drop readings weaker than 20", is written once, in the line that does it.

## std::transform: change every element

`std::transform` calls a lambda on each element and writes the results somewhere, here back into the same vector:

```cpp
std::vector<double> cm = {120.0, 85.0, 210.0};
std::transform(cm.begin(), cm.end(), cm.begin(), [](double v) { return v / 100.0; });   // now metres
```

The third argument says where to write. Writing to `cm.begin()` changes the vector in place.

## Callbacks with std::function

A lambda can also be kept, to be called later when something happens. This is called a **callback**. When the emergency stop is pressed, several parts of the program must hear about it: the motors, the logger, the operator's screen. None of them should have to keep asking. Instead, each one gives the emergency stop a function to call:

```cpp run
#include <functional>
#include <iostream>
#include <string>
#include <vector>

class EmergencyStop {
public:
    void on_press(std::function<void(const std::string&)> callback) {
        callbacks_.push_back(callback);
    }
    void press(const std::string& reason) {
        for (const auto& call : callbacks_) {
            call(reason);
        }
    }
private:
    std::vector<std::function<void(const std::string&)>> callbacks_;
};

int main() {
    EmergencyStop estop;
    double motor_speed = 0.8;
    int log_lines = 0;

    estop.on_press([&motor_speed](const std::string&) { motor_speed = 0.0; });
    estop.on_press([&log_lines](const std::string& why) {
        ++log_lines;
        std::cout << "log: emergency stop, " << why << "\n";
    });
    estop.on_press([](const std::string& why) { std::cout << "screen: STOPPED (" << why << ")\n"; });

    estop.press("button on the robot");
    std::cout << "motor speed now " << motor_speed << ", " << log_lines << " line logged\n";
}
```

```output
log: emergency stop, button on the robot
screen: STOPPED (button on the robot)
motor speed now 0, 1 line logged
```

- `std::function<void(const std::string&)>`, from `<functional>`, can hold any function, lambda or not, that takes a `const std::string&` and returns nothing. Inside the angle brackets is the shape of the function: return type, then parameter types.
- `on_press` stores each one; `press` calls them all, passing the reason.
- The `EmergencyStop` class knows nothing about motors, logs or screens. Each part says what it wants done, and the stop calls it. Adding a fourth listener does not change `EmergencyStop` at all.

The first lambda's parameter has no name, `(const std::string&)`, because it does not need the reason; leaving the name out says so, and avoids an unused-parameter warning.

## A lambda that outlives what it captured

Capturing by reference stores a reference (lesson 2.5). If the lambda is kept longer than the variable, the reference dangles:

```cpp
EmergencyStop estop;
{
    double speed = 0.8;
    estop.on_press([&speed](const std::string&) { speed = 0.0; });
}                       // speed is destroyed here
estop.press("test");    // the lambda writes to a variable that no longer exists
```

That is undefined behaviour, and nothing warns about it. The rule: a lambda that is only used straight away, as with an algorithm, may capture by reference freely. A lambda that is *stored*, as a callback is, must only capture by reference things that will outlive it, or capture by value. In real robot code, callbacks usually capture a pointer to a long-lived object, such as the robot itself, which owns the object that holds the callbacks, so the order of destruction (lesson 4.1) keeps them safe.

`[=]` captures everything used, by value, and `[&]` everything by reference. They are short, but they hide what the lambda depends on; name the captures instead.

::: warn Common mistakes at this stage
- **Forgetting to capture.** A lambda cannot use a local variable that is not in its `[]`; the compiler says it is not captured.
- **Capturing by value and expecting changes to show.** `[total](double d) { total += d; }` does not even compile, since a captured copy is `const`; capture `[&total]` to change the original.
- **A stored lambda that captured a local by reference.** It dangles once the local is gone.
- **A sort comparison with `<=`.** It must say "comes strictly before"; `<=` breaks `std::sort`, which may then crash.
- **`remove_if` without `erase`.** As in lesson 5.2, the vector keeps its size.
:::

## Tasks

::: task 5 Count by rule
For the scan `2.1 0.8 1.4 0.4 3.2 0.9 1.1`, count with `count_if` how many readings are between 1 and 2 m. Then use `std::none_of` to check that no reading is negative.

::: solution
```cpp
auto mid = std::count_if(scan.begin(), scan.end(), [](double d) { return d >= 1.0 && d <= 2.0; });
bool ok = std::none_of(scan.begin(), scan.end(), [](double d) { return d < 0.0; });
```

`mid` is 2 (1.4 and 1.1), and `ok` is `true`. A check like `none_of(... d < 0.0 ...)` is a cheap test that a sensor is sending sane values at all.
:::
:::

::: task 5 Nearest first, then by angle
Sort the obstacles from the lesson by angle instead, from -180 to 180, and print them. Then sort them so that any obstacle within 1.5 m comes first (nearest first among those), and the rest after, also nearest first.

::: solution
```cpp
std::sort(seen.begin(), seen.end(), [](const Obstacle& a, const Obstacle& b) { return a.angle_deg < b.angle_deg; });

std::sort(seen.begin(), seen.end(), [](const Obstacle& a, const Obstacle& b) {
    bool a_near = a.distance_m < 1.5, b_near = b.distance_m < 1.5;
    if (a_near != b_near) {
        return a_near;               // the near one comes first
    }
    return a.distance_m < b.distance_m;
});
```

The second comparison first decides by group, then within a group by distance. With these obstacles both orders give the same result, since the near ones are also the nearest; the rule still holds if the groups were decided by something else, such as being ahead.
:::
:::

::: task 4 Add up with a capture
Use `std::for_each` with a lambda that captures `total` and `count` by reference to work out the average of the readings closer than 2 m.

::: solution
```cpp
double total = 0.0;
int count = 0;
std::for_each(scan.begin(), scan.end(), [&total, &count](double d) {
    if (d < 2.0) {
        total += d;
        ++count;
    }
});
if (count > 0) {
    std::cout << total / count << "\n";
}
```

For the scan above it prints 0.92: the five readings under 2 m add up to 4.6. Checking `count` first avoids dividing by zero when nothing is close.
:::
:::

::: task 3 Add a listener
Add a fourth callback to the emergency stop that counts how many times it has been pressed, in a variable `presses` in `main`, and press it twice. What does each lambda capture, and why is capturing by reference safe here?

::: solution
```cpp
int presses = 0;
estop.on_press([&presses](const std::string&) { ++presses; });
estop.press("first");
estop.press("second");
```

`presses` ends at 2. The capture is by reference, which is safe because `presses` is made before `estop`'s callbacks are called and lives until the end of `main`, longer than any call to `press`.
:::
:::

## Check yourself

::: check
Q: In `[limit](double d) { return d < limit; }`, what is `[limit]`?
- The lambda's parameter
* The capture: the lambda keeps a copy of `limit` from around it
- Its return type
Why: Captures are how a lambda uses variables from where it was written.

Q: Which algorithm answers "is any reading closer than 0.5 m?"
* `std::any_of`
- `std::all_of`
- `std::count`
Why: It returns `true` as soon as one element passes the test.

Q: What should a comparison passed to `std::sort` return?
- `true` if the two are equal
* `true` if the first should come strictly before the second
- The difference between them
Why: It must be a strict "less than"; `<=` breaks sorting.

Q: A callback captured a local variable by reference, and is called after the variable's block has ended. What happens?
- The variable is kept alive
- The callback is not called
* Undefined behaviour: the reference dangles
Why: A stored lambda must not refer to things that die before it.
:::

## Key terms

| Term | Meaning |
|---|---|
| Lambda | A function with no name, written where it is used: `[](double d) { ... }`. |
| Capture | Variables from around a lambda that it may use, listed in `[]`. |
| By value, by reference | Capturing a copy, or capturing the variable itself with `&`. |
| Predicate | A function that answers yes or no about a value. |
| `count_if`, `find_if`, `remove_if` | Algorithms that use a predicate instead of a value. |
| `any_of`, `all_of`, `none_of` | Ask whether a predicate holds for some, every, or no element. |
| Comparison | A function saying whether one value comes before another, for sorting. |
| `std::function` | A type that can hold any function of a given shape. |
| Callback | A function given to something, to be called later when an event happens. |
