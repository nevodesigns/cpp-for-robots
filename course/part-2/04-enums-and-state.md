title: Enums and state
minutes: 60
robot: At every moment the robot is doing exactly one thing: waiting for a command, driving, steering round an obstacle, charging, or stopped by its emergency button. What it does with a new sensor reading depends on which. A robot that believed it was driving and charging at the same time would be a dangerous robot. This lesson gives each state a name, and makes "two states at once" impossible to write.
can:
  - define an `enum class` and use its values
  - choose behaviour with a `switch` over an enum, and let the compiler check every case is handled
  - turn an enum value into text
  - write a state machine: a function from the current state and an event to the next state
  - say why `enum class` is safer than a plain `enum` or numbers
---

## Before you start

::: check
Q: Lesson 1.7's `switch` worked on which types?
- Any type
* Whole numbers and `char`
- `std::string` and `double`
Why: An enum is a whole-number type underneath, so `switch` works on it too, and for enums the compiler can check that no case is missing.
:::

## The problem with numbers and flags

One way to store the state is a number, with a comment saying what each means:

```cpp
int state = 0;     // 0 idle, 1 driving, 2 avoiding, 3 charging, 4 emergency stop
...
if (state == 3) {  // which one was 3 again?
```

Nothing stops `state = 7;`, and nothing in `state == 3` says what 3 means. Another way is a `bool` for each state:

```cpp
bool is_driving = true;
bool is_charging = true;   // a bug, but nothing prevents it
```

Now two states can be true at once. Both ways let you write things that make no sense for a robot. C++ has a better tool.

## enum class

```cpp run
#include <iostream>

enum class RobotState { Idle, Driving, Avoiding, Charging, EStop };

int main() {
    RobotState state = RobotState::Idle;
    if (state == RobotState::Idle) {
        std::cout << "Waiting for a command\n";
    }
    state = RobotState::Driving;
    std::cout << "Stored as the number " << static_cast<int>(state) << "\n";
}
```

```output
Waiting for a command
Stored as the number 1
```

`enum class RobotState { ... };` defines a new type, an **enumeration**, whose only values are the names listed. A `RobotState` variable holds exactly one of them, never two and never anything else. `EStop` is short for emergency stop.

- Each value is written with the type's name in front: `RobotState::Driving`. This is why it is called an `enum class`: the names belong to the type and do not clash with anything else called `Idle`.
- Underneath, each value is a whole number, counting from 0 in the order listed. `static_cast<int>` shows it. You rarely need it, and it is never needed to compare states.
- `state = 7;` does not compile. Neither does `int n = state;`. The compiler keeps states and numbers apart.

## A switch over the states

What the robot does each tick of its control loop depends on its state. A `switch` says that directly:

```cpp run
#include <iostream>
#include <string>

enum class RobotState { Idle, Driving, Avoiding, Charging, EStop };

std::string to_string(RobotState s) {
    switch (s) {
        case RobotState::Idle:     return "Idle";
        case RobotState::Driving:  return "Driving";
        case RobotState::Avoiding: return "Avoiding";
        case RobotState::Charging: return "Charging";
        case RobotState::EStop:    return "EStop";
    }
    return "?";
}

double motor_speed(RobotState s) {
    switch (s) {
        case RobotState::Driving:  return 0.8;
        case RobotState::Avoiding: return 0.3;
        case RobotState::Idle:
        case RobotState::Charging:
        case RobotState::EStop:    return 0.0;
    }
    return 0.0;
}

int main() {
    RobotState s = RobotState::Avoiding;
    std::cout << to_string(s) << ": motors at " << motor_speed(s) << " m/s\n";
}
```

```output
Avoiding: motors at 0.3 m/s
```

Each `case` returns, so no `break` is needed. Three states share one `return 0.0;` by falling through (lesson 1.7).

The `return` after each `switch` is never reached when the state is valid, but C++ does not assume every value is one of the five, and without it GCC warns that the function might end without returning.

The big gain is this. Leave out a case, and GCC (with `-Wall`) says so:

```text
warning: enumeration value 'EStop' not handled in switch [-Wswitch]
```

Add a sixth state next year, and every `switch` that forgot about it is pointed out to you. For that reason, a `switch` over an enum should list every value and not use `default`; a `default` would quietly catch the new state and hide the warning.

## Printing a state

`std::cout` does not know how to print a type you made:

```cpp run fails
#include <iostream>

enum class RobotState { Idle, Driving };

int main() {
    RobotState s = RobotState::Idle;
    std::cout << s << "\n";
}
```

```text
error: no match for 'operator<<' (operand types are 'std::ostream' {aka 'std::basic_ostream<char>'} and 'RobotState')
```

This is why the example above has a `to_string` function. (The real message also lists every type `<<` *can* print, many lines of it. Read the first line.) Lesson 3.3 shows how to make `<<` work directly.

## A state machine

States change because something happens: the operator presses start, the lidar sees an obstacle, the battery runs low. These are called **events**, and they are an enum too. The rules for which event moves which state where make a **state machine**, and it fits in one function:

::: scene states
events: 4
:::

```cpp run
#include <cstddef>
#include <iostream>
#include <string>
#include <vector>

enum class RobotState { Idle, Driving, Avoiding, Charging, EStop };
enum class Event { Start, ObstacleSeen, PathClear, BatteryLow, Charged, EStopPressed, Reset };

RobotState next_state(RobotState s, Event e) {
    if (e == Event::EStopPressed) {
        return RobotState::EStop;              // from any state, at once
    }
    switch (s) {
        case RobotState::Idle:
            if (e == Event::Start) { return RobotState::Driving; }
            break;
        case RobotState::Driving:
            if (e == Event::ObstacleSeen) { return RobotState::Avoiding; }
            if (e == Event::BatteryLow) { return RobotState::Charging; }
            break;
        case RobotState::Avoiding:
            if (e == Event::PathClear) { return RobotState::Driving; }
            break;
        case RobotState::Charging:
            if (e == Event::Charged) { return RobotState::Idle; }
            break;
        case RobotState::EStop:
            if (e == Event::Reset) { return RobotState::Idle; }
            break;
    }
    return s;                                  // any other event changes nothing
}

std::string to_string(RobotState s) {
    switch (s) {
        case RobotState::Idle:     return "Idle";
        case RobotState::Driving:  return "Driving";
        case RobotState::Avoiding: return "Avoiding";
        case RobotState::Charging: return "Charging";
        case RobotState::EStop:    return "EStop";
    }
    return "?";
}

std::string to_string(Event e) {
    switch (e) {
        case Event::Start:        return "Start";
        case Event::ObstacleSeen: return "ObstacleSeen";
        case Event::PathClear:    return "PathClear";
        case Event::BatteryLow:   return "BatteryLow";
        case Event::Charged:      return "Charged";
        case Event::EStopPressed: return "EStopPressed";
        case Event::Reset:        return "Reset";
    }
    return "?";
}

int main() {
    std::vector<Event> events = {Event::Start, Event::ObstacleSeen, Event::PathClear,
                                 Event::BatteryLow, Event::Charged, Event::Start,
                                 Event::EStopPressed, Event::Start, Event::Reset};
    RobotState state = RobotState::Idle;
    for (Event e : events) {
        RobotState next = next_state(state, e);
        std::cout << to_string(state) << " --" << to_string(e) << "--> " << to_string(next)
                  << (next == state ? "   (ignored)" : "") << "\n";
        state = next;
    }
}
```

```output
Idle --Start--> Driving
Driving --ObstacleSeen--> Avoiding
Avoiding --PathClear--> Driving
Driving --BatteryLow--> Charging
Charging --Charged--> Idle
Idle --Start--> Driving
Driving --EStopPressed--> EStop
EStop --Start--> EStop   (ignored)
EStop --Reset--> Idle
```

Look at the eighth line. While the emergency stop is active, pressing start does nothing; only a deliberate `Reset` brings the robot back to `Idle`, and even then it waits for another `Start`. That rule is one `if` in `next_state`, it is easy to check by reading, and it holds whatever order events arrive in. Safety rules belong in exactly this kind of small, central function.

There are two functions called `to_string`: one takes a `RobotState`, the other an `Event`. C++ picks the right one from the type of the argument. This is called **overloading**.

The demo runs the same nine events. The 2D view is the state machine drawn as a diagram, with the current state lit and the last transition marked; the 3D view shows the robot doing what each state means, with a light on top in the state's colour.

## Plain enum

Older code uses `enum` without `class`:

```cpp
enum Colour { Red, Green };
int n = Red;           // compiles: a plain enum turns into an int by itself
```

Its names, `Red` and `Green`, are not inside the type, so two plain enums in one program cannot both have a value called `Idle`. Prefer `enum class` in code you write.

::: warn Common mistakes at this stage
- **Leaving off the type name.** `Idle` alone is not found; write `RobotState::Idle`.
- **A `default` in a `switch` over an enum.** It hides the warning that a case is missing. List every value.
- **Forgetting the `return` after the `switch`.** GCC warns that control can reach the end of the function.
- **Trying to print an enum.** Write a `to_string`.
- **Keeping state in several `bool`s.** If only one can be true at a time, it is one enum.
:::

## Tasks

::: task 5 Direction
Make `enum class Direction { Forward, Back, Left, Right };` and a function `double turn_degrees(Direction d)` that gives 0, 180, 90 and -90. Print the turn for each direction.

::: solution
```cpp
#include <iostream>

enum class Direction { Forward, Back, Left, Right };

double turn_degrees(Direction d) {
    switch (d) {
        case Direction::Forward: return 0.0;
        case Direction::Back:    return 180.0;
        case Direction::Left:    return 90.0;
        case Direction::Right:   return -90.0;
    }
    return 0.0;
}

int main() {
    for (Direction d : {Direction::Forward, Direction::Back, Direction::Left, Direction::Right}) {
        std::cout << turn_degrees(d) << " ";
    }
    std::cout << "\n";
}
```

It prints `0 180 90 -90`.
:::
:::

::: task 5 Pause and resume
Add a state `Paused` and two events, `Pause` and `Resume`. Driving and Avoiding go to Paused on `Pause`; Paused goes back to Driving on `Resume`. Add the new values to every `switch`. What does the compiler tell you if you forget one?

::: solution
Add `Paused` to `RobotState` and `Pause`, `Resume` to `Event`. In `next_state`:

```cpp
case RobotState::Driving:
    if (e == Event::ObstacleSeen) { return RobotState::Avoiding; }
    if (e == Event::BatteryLow) { return RobotState::Charging; }
    if (e == Event::Pause) { return RobotState::Paused; }
    break;
case RobotState::Avoiding:
    if (e == Event::PathClear) { return RobotState::Driving; }
    if (e == Event::Pause) { return RobotState::Paused; }
    break;
case RobotState::Paused:
    if (e == Event::Resume) { return RobotState::Driving; }
    break;
```

and a case for each new value in both `to_string`s. Forget one and GCC warns `enumeration value 'Paused' not handled in switch`. Returning to Driving after a pause, rather than to Avoiding, is a choice: the robot checks for obstacles again as soon as it drives.
:::
:::

::: task 4 Events from text
Write `bool parse_event(std::string word, Event& e)` that sets `e` and returns `true` for the words `start`, `obstacle`, `clear`, `low`, `charged`, `estop` and `reset`, and returns `false` for anything else. Then drive the state machine from words read from the input.

::: solution
```cpp
bool parse_event(std::string word, Event& e) {
    if (word == "start")         { e = Event::Start; }
    else if (word == "obstacle") { e = Event::ObstacleSeen; }
    else if (word == "clear")    { e = Event::PathClear; }
    else if (word == "low")      { e = Event::BatteryLow; }
    else if (word == "charged")  { e = Event::Charged; }
    else if (word == "estop")    { e = Event::EStopPressed; }
    else if (word == "reset")    { e = Event::Reset; }
    else                         { return false; }
    return true;
}
```

In `main`, read with `while (std::cin >> word)`, and only call `next_state` when `parse_event` returns `true`; otherwise print that the word was not understood. Text from outside is checked once, at the edge of the program, and everything inside works with the safe enum.
:::
:::

::: task 4 Time in each state
A log gives the state at each tick of the control loop. Count how many ticks were spent in each state, using a `std::array<int, 5>` indexed by `static_cast<std::size_t>(state)`. Test it with Idle, Driving, Driving, Avoiding, Driving, Charging, Charging.

::: solution
```cpp
std::vector<RobotState> log = {RobotState::Idle, RobotState::Driving, RobotState::Driving,
                               RobotState::Avoiding, RobotState::Driving,
                               RobotState::Charging, RobotState::Charging};
std::array<int, 5> ticks = {0, 0, 0, 0, 0};
for (RobotState s : log) {
    ++ticks[static_cast<std::size_t>(s)];
}
```

`ticks` ends as 1, 3, 1, 2, 0. This is one of the few good uses of an enum's number: as an index, because the values count from 0. It only works while the enum's values keep their default numbers.
:::
:::

::: task 3 Find the bug
A robot's code keeps `bool is_driving` and `bool is_charging`. After a run, the log shows both were `true` for a moment, and the robot drove off with the charging cable attached. How would an enum have prevented this?

::: solution
With one `RobotState state`, the robot is in exactly one state at any moment, because a variable holds one value. "Driving and charging" cannot be written at all. Moving from Charging to Driving would also have to go through `next_state`, where a rule can insist on, for example, a `Charged` event first.
:::
:::

## Check yourself

::: check
Q: Which of these compiles, for `enum class RobotState { Idle, Driving };`?
- `RobotState s = 1;`
- `int n = RobotState::Idle;`
* `RobotState s = RobotState::Driving;`
Why: An `enum class` does not turn into or out of a number by itself. Use the named values.

Q: Why should a `switch` over an enum list every value instead of using `default`?
* So the compiler warns when a value is added and not handled
- `default` does not work with enums
- It runs faster
Why: `-Wswitch` only warns when there is no `default`.

Q: In the lesson's state machine, the robot is in `EStop` and `Start` arrives. What happens?
- It starts driving
* Nothing: only `Reset` leaves `EStop`
- The program stops
Why: `next_state` has no rule for `Start` in `EStop`, so it returns the same state.

Q: What is overloading?
- Giving a function too many arguments
* Several functions with the same name and different parameter types
- A switch with too many cases
Why: `to_string(RobotState)` and `to_string(Event)` are two functions; C++ chooses by the argument's type.
:::

## Key terms

| Term | Meaning |
|---|---|
| Enumeration | A type whose values are a fixed list of names. |
| `enum class` | An enumeration whose names belong to it and which does not turn into a number by itself. |
| State | What a robot is doing at a moment; one value of an enum. |
| Event | Something that happens and may change the state. |
| State machine | The rules for how events move a system from state to state. |
| Transition | One move from a state to another. |
| `-Wswitch` | The warning for a `switch` over an enum that misses a value. |
| Overloading | Functions with the same name and different parameter types. |
