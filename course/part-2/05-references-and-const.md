title: References and const
minutes: 55
robot: Ten times a second the lidar hands over a scan of 360 readings, and several functions look at it: one finds the nearest obstacle, one checks the way ahead, one updates the map. Passed the way lesson 1.9 taught, each call copies all 360 numbers first. A depth camera's picture is 300,000 numbers, thirty times a second. This lesson shows how to hand a function the original instead of a copy, and how to promise that the function will not change it.
can:
  - make a reference and say what it is
  - pass a large value to a function without copying it, with `const &`
  - choose between passing by value, by `&` and by `const &`
  - change the elements of a vector in a range-based `for`
  - use `auto` to let the compiler work out a type
  - spot a reference to something that no longer exists
---

## Before you start

::: check
Q: In lesson 1.9, `void add_leg(double& total_m, double leg_m)` changed the caller's variable. What did the `&` do?
- Made a copy of `total_m`
* Made `total_m` another name for the caller's variable
- Made `total_m` read-only
Why: That was a reference. This lesson explains them properly, as lesson 1.9 promised.
:::

## A reference is another name

```cpp run
#include <iostream>

int main() {
    double battery_volts = 12.6;
    double& volts = battery_volts;   // volts is another name for battery_volts
    volts -= 0.4;
    std::cout << battery_volts << "\n";
}
```

```output
12.2
```

`double& volts = battery_volts;` does not make a new `double`. It makes a **reference**: a second name for a variable that already exists. Whatever you do through `volts` happens to `battery_volts`, because they are the same piece of memory with two names.

Two rules follow from that:

- A reference must be given its variable when it is made. `double& volts;` on its own does not compile: a name for nothing makes no sense.
- A reference stays attached to the same variable for its whole life. `volts = other;` does not move the name; it copies `other`'s value into `battery_volts`.

A reference parameter, as in lesson 1.9, is the same thing: for the length of the call, the parameter is another name for the argument.

## Passing without copying

To look at a vector without copying it, take it by reference. To promise not to change it, add `const`:

```cpp run
#include <iostream>
#include <vector>

double average(const std::vector<double>& readings) {
    double total = 0.0;
    for (double d : readings) {
        total += d;
    }
    return total / readings.size();
}

int main() {
    std::vector<double> scan(360, 2.0);
    scan[0] = 0.5;
    std::cout << "Average: " << average(scan) << " m\n";
}
```

```output
Average: 1.99583 m
```

Read `const std::vector<double>& readings` from the right: `readings` is a reference (`&`) to a `std::vector<double>` that is `const`, constant, through this name. The function sees the caller's own scan, so nothing is copied however big it is, and the compiler holds it to its promise:

```cpp run fails
#include <vector>

double first(const std::vector<double>& readings) {
    readings[0] = 0.0;
    return readings[0];
}

int main() {}
```

```text
error: assignment of read-only location '(& readings)->std::vector<double>::operator[](0)'
```

"Read-only location" is the key phrase: through a `const` reference you may read but not write. That promise is useful to the caller, too. Anyone reading `average`'s first line knows it cannot have changed the scan, without reading its body.

## By value, by &, or by const &?

| The function | Pass it | Example |
|---|---|---|
| only reads a small value (`int`, `double`, `bool`, `char`, a small struct) | by value | `double deg_to_rad(double deg)` |
| only reads a large value (`std::vector`, `std::string`, a big struct) | by `const &` | `double average(const std::vector<double>& readings)` |
| must change the caller's variable | by `&` | `void clamp_readings(std::vector<double>& scan, double max_m)` |

Small values are copied because a copy of a `double` costs nothing, less than following a reference to it. "Large" means anything that holds many values or text. When unsure, `const &` is the safe choice for anything that is not a plain number.

A function that *produces* a result should usually `return` it rather than write it into a `&` parameter. `Pose move_forward(Pose p, double d)` reads better at the call than `void move_forward(Pose& p, double d)`. Use `&` when changing something in place is the point, such as cleaning up a scan.

## Changing every element

A range-based `for` gives you a copy of each element (lesson 2.1). To change the elements themselves, make the loop variable a reference:

```cpp run
#include <iostream>
#include <vector>

void clamp_readings(std::vector<double>& scan, double max_m) {
    for (double& d : scan) {
        if (d > max_m) {
            d = max_m;          // changes the element in the scan
        }
    }
}

int main() {
    std::vector<double> scan = {1.2, 64.0, 0.8, 99.9, 2.5};
    clamp_readings(scan, 8.0);
    for (double d : scan) {
        std::cout << d << " ";
    }
    std::cout << "\n";
}
```

```output
1.2 8 0.8 8 2.5
```

Lidars report a huge number when a beam never comes back, as through an open door. Clamping them to the sensor's range keeps them from wrecking an average. Note both `&`s: one on the parameter, so the function changes the caller's scan, and one on `d`, so the loop changes each element.

## auto

When the type is long and obvious from what is on the right, `auto` lets the compiler work it out:

```cpp run
#include <iostream>
#include <vector>

struct Reading {
    int angle_deg = 0;
    double distance_m = 0.0;
};

int main() {
    std::vector<Reading> scan = {{0, 2.1}, {90, 0.7}, {180, 3.0}};
    for (const auto& r : scan) {
        std::cout << r.angle_deg << " degrees: " << r.distance_m << " m\n";
    }
    auto count = scan.size();       // a std::size_t
    std::cout << count << " readings\n";
}
```

```output
0 degrees: 2.1 m
90 degrees: 0.7 m
180 degrees: 3 m
3 readings
```

`for (const auto& r : scan)` is the usual way to read every element of a container in C++: `auto` because the element type is plain from the container, `&` so nothing is copied, `const` because the loop only reads. Use `auto&` when the loop changes the elements.

`auto` does not mean "any type". The variable still has one fixed type, decided by the compiler from its starting value. Use it when that type is clear to a reader; write the type out when it is not.

## const & accepts a temporary

A `const &` parameter can also be given a value that has no variable of its own, made right in the call:

```cpp
std::cout << average({1.0, 2.0, 3.0}) << "\n";   // fine: prints 2
```

A plain `&` cannot, because it promises to change the caller's variable, and there is none:

```cpp run fails
#include <vector>

double average(std::vector<double>& readings) {
    return readings[0];
}

int main() {
    return average({1.0, 2.0, 3.0}) > 0.0;
}
```

```text
error: cannot bind non-const lvalue reference of type 'std::vector<double>&' to an rvalue of type 'std::vector<double>'
```

In this message, "lvalue" roughly means "something with a name you could assign to", and "rvalue" means "a value made on the spot". The fix is the `const` the function should have had anyway.

## A reference to nothing

A reference is only valid while the thing it names exists. This function returns a reference to its own local variable, which is destroyed the moment the function returns:

```cpp
const std::string& status() {
    std::string s = "OK";
    return s;                      // s is gone before the caller can use it
}
```

GCC warns:

```text
warning: reference to local variable 's' returned [-Wreturn-local-addr]
```

Using the result is undefined behaviour. This is called a **dangling reference**. Return by value instead, `std::string status()`; C++ is good at making that cheap. Part 4 comes back to how long things live, which is where this kind of bug comes from.

::: warn Common mistakes at this stage
- **Copying big things by accident.** A `std::vector` or `std::string` parameter without `&` is copied on every call.
- **`&` where `const &` was meant.** The function can then change the caller's data, and it cannot be given a temporary.
- **Changing a copy in a loop.** `for (double d : scan) { d = 0.0; }` changes copies. Use `double& d`.
- **Returning a reference to a local variable.** Return by value.
- **`const` in the wrong place in your head.** Read declarations from right to left: `const std::vector<double>& v` is a reference to a constant vector.
:::

## Tasks

::: task 5 The furthest reading, without a copy
Write `double furthest(const std::vector<double>& scan)` that returns the largest reading. Call it on a scan of your own.

::: solution
```cpp
double furthest(const std::vector<double>& scan) {
    double best = scan[0];
    for (double d : scan) {
        if (d > best) {
            best = d;
        }
    }
    return best;
}
```

A real version would check `scan.empty()` first, as in lesson 2.1.
:::
:::

::: task 5 Scale a scan
A lidar was set up to report in centimetres by mistake. Write `void to_metres(std::vector<double>& scan)` that divides every reading by 100 in place, and show it working.

::: solution
```cpp
void to_metres(std::vector<double>& scan) {
    for (double& d : scan) {
        d /= 100.0;
    }
}
```

`/=` divides in place, like `+=` from lesson 1.5. Without the `&` on `d`, the scan would be unchanged.
:::
:::

::: task 4 Choose the parameters
How should each of these take its parameters? (a) `deg_to_rad`, given an angle. (b) `print_route`, given a `std::vector<Point>`. (c) `drain`, which lowers a `Robot`'s battery. (d) `same_place`, given two `Point`s. (e) `log_line`, given a `std::string` to write to a log.

::: solution
(a) by value, `double deg`. (b) `const std::vector<Point>&`: large, and only read. (c) `Robot&`: it changes the robot. (d) by value is fine: a `Point` is two `double`s, as cheap to copy as a reference; `const Point&` would also be fine. (e) `const std::string&`: text can be long, and the log only reads it.
:::
:::

::: task 4 Fix the copy
Lesson 2.3's `nearest(std::vector<Reading> readings)` is called ten times a second on a 360-reading scan. Change it so it never copies the scan, and use `const auto&` in its loop.

::: solution
```cpp
Reading nearest(const std::vector<Reading>& readings) {
    Reading best = readings[0];
    for (const auto& r : readings) {
        if (r.distance_m < best.distance_m) {
            best = r;
        }
    }
    return best;
}
```

It still returns a `Reading` by value: one small struct, and the caller gets its own copy to keep.
:::
:::

::: task 3 Find the bug
This should set every reading to 0 before a new scan arrives, but the scan is unchanged afterwards. Why?

```cpp
void reset(std::vector<double> scan) {
    for (double& d : scan) {
        d = 0.0;
    }
}
```

::: solution
The loop does change every element, but of the function's own copy: the parameter is by value. Make it `std::vector<double>& scan`. Both `&`s are needed.
:::
:::

## Check yourself

::: check
Q: `int a = 1; int& r = a; r = 5;` What is `a`?
- 1
* 5
- It does not compile
Why: `r` is another name for `a`, so assigning to `r` assigns to `a`.

Q: Which is the best parameter for a function that only reads a 360-reading scan?
- `std::vector<double> scan`
- `std::vector<double>& scan`
* `const std::vector<double>& scan`
Why: No copy, and the function promises not to change it.

Q: In `for (const auto& r : scan)`, what does `auto` do?
* The compiler works out the element's type from `scan`
- It lets `r` be any type
- It copies each element
Why: The type is fixed, just not written out.

Q: Why is returning a reference to a local variable a bug?
- References cannot be returned
* The local variable is destroyed when the function ends, so the reference names nothing
- It makes a copy
Why: That is a dangling reference, and using it is undefined behaviour.
:::

## Key terms

| Term | Meaning |
|---|---|
| Reference | Another name for an existing variable, made with `&`. |
| `const` | Cannot be changed, through this name. |
| `const &` | A reference through which the value can be read but not changed. |
| Pass by reference | The parameter is a reference to the argument, so nothing is copied. |
| `auto` | Lets the compiler work out a variable's type from its starting value. |
| Temporary | A value made in an expression with no variable of its own. |
| Dangling reference | A reference to something that no longer exists. |
