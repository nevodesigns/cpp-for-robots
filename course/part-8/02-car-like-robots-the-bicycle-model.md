title: Car-like robots: the bicycle model
minutes: 60
robot: The rover of the last lesson turns by driving its wheels at different speeds, and can spin on the spot. A delivery robot built like a small car cannot: it has wheels that steer, at the front, and wheels that drive, at the back, and to turn it must keep moving. So does every self-driving car, tractor and forklift. This lesson models how such a vehicle moves, works out the tightest circle it can turn in, and shows why it sometimes has to reverse to get where it wants.
can:
  - say what a car-like robot can and cannot do that a differential drive can
  - model its motion with the bicycle model
  - work out its turning radius from the steering angle, and its tightest turn
  - simulate it step by step
  - work out the Ackermann angles that keep both front wheels from scrubbing
---

## Before you start

::: check
Q: In lesson 3.4, how did the differential-drive robot spin on the spot?
* Its two wheels drove at equal speeds in opposite directions
- It steered its front wheels fully
- It cannot
Why: A car-like robot has no way to do that. Its turns are tied to moving.
:::

## What a car cannot do

A car-like robot has two front wheels that **steer** and two back wheels that **drive** (or all four drive; it makes no difference here). Its back wheels always roll in the direction the car faces: they cannot slide sideways. So:

- it cannot move sideways, however it steers;
- it cannot turn without moving forwards or backwards;
- the tighter it steers, the smaller the circle it drives round, down to a smallest circle set by how far its wheels can turn.

A limit on which directions a vehicle can move, at each moment, is called a **non-holonomic constraint**. It does not stop the car reaching any position and heading in the end (people parallel park), but it can take several moves. Planning for such vehicles is lesson 12.5's subject; this lesson is about how they move.

## The bicycle model

Two front wheels and two back wheels turn about the same point, so for working out the motion they can be merged into one front wheel and one back wheel, down the middle of the car, like a bicycle. That is the **bicycle model**. Its parts:

- `(x, y)`: the position of the middle of the back axle, which is the point that moves straight along the car's heading;
- `θ`: the heading;
- `L`: the **wheelbase**, the distance from the back axle to the front axle;
- `δ` (delta): the **steering angle** of the front wheel, 0 when straight;
- `v`: the speed of the back axle.

It moves like this, each instant:

```text
dx/dt = v * cos θ
dy/dt = v * sin θ
dθ/dt = v * tan δ / L
```

The first two lines say the back axle moves along the heading: it cannot slide. The third says the car turns at a rate that grows with speed and with steering, and is zero when stopped: a car that is not moving cannot turn, however far its wheels are steered.

## The turning circle

With the steering held still, the car drives round a circle. Its radius, measured at the back axle, is:

```text
R = L / tan δ
```

Steer more, `tan δ` grows, and the circle shrinks. The car's tightest turn is at its largest steering angle. The centre of that circle is where lines through the back axle and the front wheel's axle meet, called the **instantaneous centre of rotation**, and every part of the car is, at that moment, turning about it.

::: scene bicycle
steer: 20
:::

```cpp run
#include <cmath>
#include <iostream>

const double pi = 3.14159265358979;

struct CarState {
    double x = 0.0, y = 0.0, heading = 0.0;
};

// one small step of the bicycle model
void step(CarState& c, double speed, double steer_rad, double wheelbase, double dt) {
    c.x += speed * std::cos(c.heading) * dt;
    c.y += speed * std::sin(c.heading) * dt;
    c.heading += speed * std::tan(steer_rad) / wheelbase * dt;
}

int main() {
    const double wheelbase = 0.35;                 // a small delivery robot
    const double steer = 20.0 * pi / 180.0;
    double radius = wheelbase / std::tan(steer);
    std::cout << "turning radius at 20 degrees of steering: " << radius << " m\n";

    CarState car;
    const double speed = 0.5, dt = 0.001;
    double t = 0.0;
    while (car.heading < 2 * pi) {                 // drive until it has come all the way round
        step(car, speed, steer, wheelbase, dt);
        t += dt;
    }
    std::cout << "one full circle took " << t << " s; the circle's length is " << 2 * pi * radius << " m, and "
              << speed * t << " m were driven\n";
    std::cout << "it ended " << std::hypot(car.x, car.y) * 1000 << " mm from where it started\n";

    double max_steer = 35.0 * pi / 180.0;
    std::cout << "tightest turn, at 35 degrees: radius " << wheelbase / std::tan(max_steer) << " m\n";
}
```

```output
turning radius at 20 degrees of steering: 0.961617 m
one full circle took 12.085 s; the circle's length is 6.04202 m, and 6.0425 m were driven
it ended 0.481586 mm from where it started
tightest turn, at 35 degrees: radius 0.499852 m
```

At 20 degrees of steering this robot drives round a circle of radius 0.96 m; the simulation, stepping the equations every millisecond, comes back within about half a millimetre of where it started after the full 6.04 m. At its steering limit of 35 degrees, its tightest circle is 0.5 m in radius: to turn round in a corridor narrower than about a metre, it must reverse at least once, a three-point turn.

The demo drives this model. Set the steering and press Play; the robot drives its circle, with the centre of rotation marked and the front wheels turned. Try 0 degrees (a straight line) and the full 35 (the tightest circle).

Stepping the equations in small time steps like this is called **Euler integration**; lesson 8.6 looks at it properly, and at when it goes wrong.

## Ackermann steering

On the real robot there are two front wheels, and on a turn the inner one is closer to the centre of rotation than the outer one. To roll without scrubbing sideways, the inner wheel must steer *more* than the outer one. Steering linkages built to do that are called **Ackermann steering**, after the man who patented it for horse carriages in 1818. With the front wheels `w` apart and the turning radius `R`:

```text
tan δ_inner = L / (R - w / 2)
tan δ_outer = L / (R + w / 2)
```

For this robot (wheelbase 0.35 m, front wheels 0.3 m apart) turning on a 0.96 m circle, the inner wheel steers about 23.3 degrees and the outer about 17.5. The bicycle model's single 20-degree wheel sits between them. A robot whose code sends steering commands to two separate front motors must work out both angles; one with a mechanical linkage only needs the bicycle model's angle.

::: warn Common mistakes at this stage
- **Expecting it to turn when stopped.** `dθ/dt` is proportional to speed. Zero speed, zero turning.
- **Measuring the position at the car's centre.** The bicycle model's simple equations hold at the back axle; the centre slides sideways a little on a turn.
- **Steering past the limit.** `tan δ` grows without bound near 90 degrees; real steering stops at 30 to 40. Clamp the command (lesson 1.9's limiter).
- **Planning paths a car cannot drive.** A path with corners sharper than the tightest circle cannot be followed. Lesson 12.5 smooths paths to fit.
- **Big time steps.** Euler integration in large steps cuts corners; lesson 8.6 shows by how much.
:::

## Tasks

::: task 5 A real car
A car has a wheelbase of 2.7 m and a steering limit of 33 degrees. What is its tightest turning radius at the back axle? Compare it with the robot's.

::: solution
`2.7 / tan(33°)` = 4.16 m. The robot's 0.5 m is eight times smaller, because its wheelbase is eight times shorter. Turning radius scales with wheelbase; that is why small delivery robots can be car-like and still get round indoor corners.
:::
:::

::: task 5 Reversing
Run the simulation with a speed of -0.5 m/s and the same 20 degrees of steering. Which way does the car turn, and where is the centre of its circle?

::: solution
The heading now decreases (`dθ/dt` is negative), and the car goes backwards round the same circle, in the opposite direction. The centre of rotation is in the same place, (0, 0.96 m), to the car's left: reversing with the wheels turned left swings the nose to the right, as in a real car.
:::
:::

::: task 4 Ackermann angles
Write a function that returns the inner and outer front wheel angles for a given turning radius, wheelbase and front track, and check the numbers in the lesson.

::: solution
```cpp
void ackermann(double radius, double wheelbase, double track, double& inner_deg, double& outer_deg) {
    inner_deg = std::atan(wheelbase / (radius - track / 2)) * 180.0 / pi;
    outer_deg = std::atan(wheelbase / (radius + track / 2)) * 180.0 / pi;
}
```

With 0.9616, 0.35 and 0.3 it gives about 23.3 and 17.5 degrees. The tighter the turn, the bigger the difference between the two: at the 0.5 m tightest circle, about 45.0 and 28.3 degrees.
:::
:::

::: task 3 Which robot?
A warehouse robot must turn round in aisles 0.8 m wide, carrying shelves 0.6 m across. Should it be car-like or a differential drive? Why?

::: solution
A differential drive. It can spin on the spot in an aisle not much wider than itself; a car-like robot with a turning radius of even 0.5 m would need repeated back-and-forth moves in a 0.8 m aisle, if it fitted at all. Car-like designs suit robots that mostly drive forward over long distances, outdoors and at speed, where the stability of steered wheels matters more than turning on the spot.
:::
:::

## Check yourself

::: check
Q: Which motion is impossible for a car-like robot at any moment?
* Moving straight sideways
- Turning while moving
- Reversing
Why: Its back wheels cannot slide sideways: a non-holonomic constraint.

Q: What is a car-like robot's turning radius at the back axle?
- `L * tan δ`
* `L / tan δ`
- `v / δ`
Why: More steering, larger `tan δ`, smaller circle.

Q: The robot is stopped with its wheels steered fully left. How fast is it turning?
- As fast as it can
* Not at all
- It depends on the wheelbase
Why: `dθ/dt = v tan δ / L`, and `v` is zero.

Q: On a left turn, which front wheel must steer more?
* The left (inner) one
- The right (outer) one
- Both the same
Why: It is nearer the centre of rotation, so its circle is tighter.
:::

## Key terms

| Term | Meaning |
|---|---|
| Car-like robot | A robot with steered front wheels and wheels that cannot slide sideways. |
| Non-holonomic constraint | A limit on which directions a vehicle can move at each moment. |
| Bicycle model | A car-like robot modelled as one front and one back wheel. |
| Wheelbase | The distance from the back axle to the front axle. |
| Steering angle | How far the front wheel is turned from straight. |
| Turning radius | The radius of the circle the car drives with the steering held. |
| Instantaneous centre of rotation | The point every part of the vehicle is turning about at that moment. |
| Ackermann steering | Steering the inner front wheel more than the outer, so neither scrubs. |
| Euler integration | Stepping the equations of motion forward in small time steps. |
