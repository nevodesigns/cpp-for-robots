title: Following a path: pure pursuit
minutes: 70
robot: A delivery robot has a path to follow: 3 metres down a corridor, then a left turn into a doorway. It starts 40 cm to the side of the path, and it is a car-like robot (lesson 8.2): it cannot spin on the spot, only steer. Lesson 9.2's heading controller can point it at a goal. But a path is not one goal, and pointing at the far end of the corridor would cut straight through the wall. The answer is the one a driver uses: look a little way down the road, and steer for that. The method is called pure pursuit. It is simple and sturdy, and it has steered robots, rovers and self-driving cars for decades.
can:
  - say what pure pursuit does: chase a point on the path one lookahead distance ahead
  - work out the arc to that point, its curvature `2y / d²`, and the steering angle
  - find the lookahead point on a path made of points
  - choose a lookahead distance, and say what too short and too long do
  - see pure pursuit as a P controller whose gain the lookahead sets
---

## Before you start

::: check
Q: In lesson 7.1, what did `cross(u, robot - a)` give, with `u` the unit vector along a path from A?
* The cross-track error: how far the robot is to the left of the path
- How far along the path the robot is
- The angle of the path
Why: This lesson's follower drives that error to zero, as lesson 7.1 promised.
:::

## Chase a point ahead

Every tick, pure pursuit does four things:

1. **Find where the robot is on the path**: the nearest path point.
2. **Look ahead**: from there, go along the path to the first point at least one **lookahead distance** `Ld` from the robot. That is the **goal point**.
3. **Fit an arc**: find the circle that starts at the robot, heading the way it faces, and passes through the goal point.
4. **Steer onto that arc**, drive one tick, and start again.

Next tick, the robot has moved, and so has the goal point, always a lookahead ahead. The robot never reaches it; it chases it all the way down the path, which is where the name comes from.

## The arc

Put the goal point into the robot's frame (lesson 7.3): `x` metres ahead, `y` metres to the left, `d` metres away. A circle that leaves the robot going straight ahead has its centre to the side, at `(0, R)`. For the goal to be on it:

```text
x² + (y - R)² = R²     so     x² + y² = 2 y R     so     R = d² / (2 y)
```

The **curvature** of the arc, one over its radius, is

```text
curvature = 2 y / d²
```

That is the whole of pure pursuit. A goal straight ahead, `y = 0`, gives curvature 0: drive straight. A goal well to the left gives a tight turn left. And lesson 8.2 turns curvature into a steering angle: a car with wheelbase `L` steering at `δ` drives a circle of radius `L / tan δ`, so

```text
δ = atan(L × curvature)
```

clamped to the steering's limits, here ±35 degrees.

## In C++

The path is stored as points 1 cm apart, made from its corners. The search for the nearest point starts from the last one found, and looks only a little way ahead, so the robot cannot jump to a far part of a path that crosses itself.

::: scene pursuit
ld: 0.5
:::

```cpp run
#include <algorithm>
#include <cmath>
#include <cstddef>
#include <iostream>
#include <vector>

struct Vec2 {
    double x, y;
};
Vec2 operator-(Vec2 a, Vec2 b) { return {a.x - b.x, a.y - b.y}; }
double length(Vec2 a) { return std::hypot(a.x, a.y); }

const double pi = 3.14159265358979, wheelbase = 0.35, max_steer = 35.0 * pi / 180.0;

// the path as points 1 cm apart, made from corners
std::vector<Vec2> make_path(const std::vector<Vec2>& corners) {
    std::vector<Vec2> path;
    for (std::size_t i = 0; i + 1 < corners.size(); ++i) {
        Vec2 a = corners[i], b = corners[i + 1];
        int n = static_cast<int>(length(b - a) / 0.01);
        for (int k = 0; k < n; ++k) {
            path.push_back({a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n});
        }
    }
    path.push_back(corners.back());
    return path;
}

struct Car {                            // lesson 8.2's bicycle model, its back axle at (x, y)
    double x, y, heading;
};

void follow(double lookahead) {
    std::vector<Vec2> path = make_path({{0, 0}, {3, 0}, {3, 2}});
    Car car{0.0, -0.4, 0.0};            // starts 40 cm to the right of the path
    const double speed = 0.5, dt = 0.01;
    std::size_t nearest = 0;
    double swung_past = 0.0, worst_corner = 0.0, off_at_halfway = 0.0;

    for (int tick = 0; tick < 3000; ++tick) {
        Vec2 here{car.x, car.y};
        // the nearest path point, searching forward from the last one
        for (std::size_t j = nearest; j < path.size() && j < nearest + 200; ++j) {
            if (length(path[j] - here) < length(path[nearest] - here)) {
                nearest = j;
            }
        }
        if (length(path.back() - here) < 0.05) {
            break;                      // arrived
        }
        // the goal: the first path point at least `lookahead` away, further along
        std::size_t g = nearest;
        while (g + 1 < path.size() && length(path[g] - here) < lookahead) {
            ++g;
        }
        Vec2 d = path[g] - here;
        // into the car's frame (lesson 7.3): how far to the left of the car is the goal?
        double left = -std::sin(car.heading) * d.x + std::cos(car.heading) * d.y;
        double curvature = 2.0 * left / (d.x * d.x + d.y * d.y);
        double steer = std::clamp(std::atan(wheelbase * curvature), -max_steer, max_steer);

        car.x += speed * std::cos(car.heading) * dt;
        car.y += speed * std::sin(car.heading) * dt;
        car.heading += speed * std::tan(steer) / wheelbase * dt;

        double off = length(path[nearest] - Vec2{car.x, car.y});
        if (car.x < 1.5) {
            off_at_halfway = car.y;                 // the cross-track error on the first straight
            swung_past = std::max(swung_past, car.y);
        } else {
            worst_corner = std::max(worst_corner, off);
        }
    }
    std::cout << "lookahead " << lookahead << " m: at 1.5 m along, " << std::round(std::fabs(off_at_halfway) * 1000) / 10
              << " cm off; swung past by " << std::round(swung_past * 1000) / 10 << " cm; worst near the corner "
              << std::round(worst_corner * 1000) / 10 << " cm\n";
}

int main() {
    for (double lookahead : {0.15, 0.5, 1.2}) {
        follow(lookahead);
    }
}
```

```output
lookahead 0.15 m: at 1.5 m along, 0.6 cm off; swung past by 14 cm; worst near the corner 35.6 cm
lookahead 0.5 m: at 1.5 m along, 1.9 cm off; swung past by 1.9 cm; worst near the corner 13.2 cm
lookahead 1.2 m: at 1.5 m along, 14.1 cm off; swung past by 0 cm; worst near the corner 32.7 cm
```

On the first straight, the path runs along the x axis, so the cross-track error is simply `car.y` (lesson 7.1's cross product, with `u` along x). One number, the lookahead, changes everything:

- **0.15 m, too short.** The robot rejoins the path quickly, but swings 14 cm past it on the way. At the corner it sees the turn too late, steers at full lock, and still runs 36 cm wide. Its tightest turn has a radius of 0.5 m (lesson 8.2: `0.35 / tan 35°`), so it cannot turn as sharply as a goal 15 cm away demands.
- **0.5 m.** It rejoins smoothly, with under 2 cm of swing, and is off by at most 13 cm at the corner, where it cuts the inside a little.
- **1.2 m, too long.** No swing at all, but slow: halfway down the corridor it is still 14 cm off. At the corner it sees the turn early and cuts it by 33 cm, which could mean the door frame.

The demo draws all of this. The dashed circle is the lookahead, the orange dot the goal point, and the orange curve the arc the robot is steering along. Make the lookahead short and watch the robot weave; make it long and watch it cut the corner.

## The lookahead is the gain

Why does one distance do all that? Look at the curvature when the robot is close to a straight path, a small cross-track error `e` to the side. The goal point is then about `e` to the other side, so `y ≈ -e`, and

```text
curvature ≈ -2 e / Ld²
```

That is lesson 9.2's proportional control, steering against the cross-track error, with a gain of `2 / Ld²`. The lookahead *is* the gain. Halving it makes the gain four times larger. That is why a short lookahead swings and weaves (too much gain) and a long one is slow and lazy (too little). Pure pursuit is a P controller with a gain set in metres, which is much easier to choose than a gain set in "radians of steering per metre of error".

There is a useful rule: **the faster the robot, the longer the lookahead**. A fast robot covers more ground before its steering responds, so a short lookahead that suits walking pace weaves badly at speed. Many robots set `Ld = k × speed`, with a minimum. Task 2 shows the effect.

## Other followers

Pure pursuit is the place to start, not the end:

- The **Stanley** method, from the car that won the 2005 DARPA desert race, steers on the cross-track error at the front axle together with the heading error. It follows tightly, without cutting corners.
- **Model predictive control** tries many possible steering plans a second or two into the future, using a model of the robot (lesson 8.2's, or a more detailed one), and picks the best. It handles speed limits and obstacles, at much more computing cost.
- **Smoothing the path** helps every method. A path with sharp corners asks for a turn no car can make; lesson 12.5 builds paths with smooth curves.

::: warn Common mistakes at this stage
- **A goal point behind the robot.** If the robot faces away from the path, `y` can be near zero, and pure pursuit drives straight on, away from it. Check that the goal is ahead before trusting the arc (task 3).
- **Searching the whole path for the nearest point.** On a path that crosses itself, or returns along a corridor, the robot jumps to the wrong part. Search forward from the last nearest point.
- **One lookahead for every speed.** Grow it with speed.
- **Forgetting the steering limit.** The arc may need a sharper turn than the car can make. Clamp, and expect to run wide.
- **Curvature with the wrong sign.** Positive `y` is to the left. Check with a goal clearly to one side.
:::

## Tasks

::: task 5 Choose a lookahead
Run the program with lookaheads of 0.15, 0.3, 0.5, 0.8 and 1.2 m. Which would you choose, and why?

::: solution
0.15 swings 14 cm and is 35.6 cm off at the corner. 0.3 swings 1.8 cm and is 20.9 cm off at the corner (it runs wide). 0.5 swings 1.9 cm and is 13.2 cm off. 0.8 does not swing, but is still 3.3 cm off halfway down and 23 cm off at the corner (it cuts). 1.2 is 14.1 cm off halfway and 32.7 cm at the corner. 0.5 is the best all round, about the same as the car's tightest turning radius. For a robot that must hug the walls in tight corridors, 0.3 is worth considering, if the corners can be smoothed.
:::
:::

::: task 5 Faster, with a real servo
A real steering servo cannot turn instantly. Limit the steering angle to change by at most 180 degrees a second, then try speeds of 0.5, 1 and 2 m/s with a 0.3 m lookahead. Then try 2 m/s with 0.5 m.

::: solution
Keep `steer` between ticks, and move it towards the wanted angle by at most `pi × dt` radians each tick. With a 0.3 m lookahead, the robot swings past the path by 3.0 cm at 0.5 m/s, 17.1 cm at 1 m/s and 52.4 cm at 2 m/s. The faster it goes, the further it travels before the servo catches up, and a lookahead that was fine at walking pace weaves badly. At 2 m/s, 0.5 m brings the swing back down to 8.2 cm. This is why the lookahead should grow with speed.
:::
:::

::: task 4 Facing the wrong way
The car starts on the path at (0.5, 0) but facing backwards, heading 180 degrees. With a lookahead of 0.5 m, what does pure pursuit steer? Suggest a fix.

::: solution
The goal is at (1.0, 0), directly behind the car: in the car's frame it is 0.5 m behind, and `y = 0`. The curvature is 0, so pure pursuit steers straight, and the car drives away from its path: in the simulation it is 14.5 m away after 30 s. Start it half a degree off, and after 30 s it is still more than 12 m away, only part of the way round. The arc formula assumes the goal is ahead. The fix is to check the goal's forward distance, `x` in the car's frame. If it is negative, steer at full lock towards the side the goal is on (any side, if `y` is zero), and only hand back to pure pursuit once the goal is in front. A differential-drive robot can turn on the spot instead.
:::
:::

::: task 3 A differential drive
A differential-drive robot (lesson 8.1), with wheels 0.4 m apart, follows the same path at 0.5 m/s. Pure pursuit asks for a curvature of 1 per metre, a turn of 1 m radius to the left. What speed should each wheel have?

::: solution
Turning rate = speed × curvature = 0.5 rad/s. The wheels must differ by turning rate × track = 0.2 m/s, around the 0.5 m/s average: left 0.4 m/s, right 0.6 m/s. Pure pursuit only produces a curvature, so it works for any robot that can drive an arc. Only the last step, curvature into commands, depends on the robot.
:::
:::

## Check yourself

::: check
Q: What point does pure pursuit steer towards?
- The end of the path
* The point on the path one lookahead distance ahead of the robot
- The nearest point on the path
Why: Chasing a point a little way ahead keeps the robot on the path and smooth.

Q: The goal point is 0.5 m away and 0.1 m to the left. What is the curvature of the arc?
- 0.2
* 0.8
- 5
Why: `2 y / d² = 2 × 0.1 / 0.25 = 0.8` per metre, a radius of 1.25 m.

Q: The robot weaves from side to side along the path. What should change?
* A longer lookahead
- A shorter lookahead
- A faster speed
Why: A short lookahead is a high gain, and a high gain swings.

Q: Why does a long lookahead cut corners?
- The steering is too fast
* The goal point turns the corner before the robot does, and the robot steers towards it early
- The path is too short
Why: It is the price of a smooth, calm follower.
:::

## Key terms

| Term | Meaning |
|---|---|
| Pure pursuit | Steering along the arc to a goal point one lookahead ahead on the path. |
| Lookahead distance | How far ahead the goal point is. |
| Goal point | The path point the robot is chasing this tick. |
| Curvature | One over a turn's radius: `2 y / d²` for the arc to the goal. |
| Cross-track error | The robot's distance to the side of the path. |
| Stanley method | A path follower that steers on cross-track and heading error at the front axle. |
| Model predictive control | Choosing commands by trying plans against a model of the robot. |
