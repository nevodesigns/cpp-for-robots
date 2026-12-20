title: Moving instead of copying
minutes: 55
robot: Thirty times a second, the camera driver hands over a frame: 640 by 480 pixels, three bytes each, 921,600 bytes. The frame goes to the obstacle detector, then into a recording, then perhaps over the network to the operator. Copied at every step, that is tens of megabytes a second of work that achieves nothing, on a computer that also has a control loop to run. Most of those copies are of a frame that is never used again by whoever had it. C++ can *move* it instead: hand over the pixels themselves, and leave the old owner empty.
can:
  - count the copies a program makes, and spot the ones that are wasted
  - say what moving an object does, and what is left behind
  - move with `std::move`, and say when C++ moves without being told
  - return large values from functions without worrying about copies
  - write a move constructor, and say why most classes do not need one
  - take a parameter by value and move it into place
---

## Before you start

::: check
Q: In lesson 4.4, what happened to a `std::unique_ptr` after it was moved into the robot?
* It was left empty, holding `nullptr`
- It was copied
- It was destroyed, along with the sensor
Why: The robot took the sensor; the old pointer gave it up. This lesson shows that moving works for every type, not only `unique_ptr`.
:::

## Counting copies

A `Frame` holds its pixels in a `std::vector`, so the 921,600 bytes are on the heap (lesson 4.1). To see what a program really does with it, give it a copy constructor and a move constructor that count:

```cpp run
#include <cstddef>
#include <iostream>
#include <utility>
#include <vector>

int copies = 0;
int moves = 0;

class Frame {
public:
    explicit Frame(std::size_t bytes) : pixels_(bytes) {}
    Frame(const Frame& other) : pixels_(other.pixels_) { ++copies; }
    Frame(Frame&& other) noexcept : pixels_(std::move(other.pixels_)) { ++moves; }
    std::size_t size() const { return pixels_.size(); }
private:
    std::vector<unsigned char> pixels_;
};

Frame grab() {
    Frame f(640 * 480 * 3);
    return f;
}

int main() {
    std::vector<Frame> recording;
    recording.reserve(4);

    Frame a = grab();
    std::cout << "grabbed: copies " << copies << ", moves " << moves << "\n";

    recording.push_back(a);
    std::cout << "stored a copy: copies " << copies << ", moves " << moves
              << ", a holds " << a.size() << " bytes\n";

    recording.push_back(std::move(a));
    std::cout << "moved it in: copies " << copies << ", moves " << moves
              << ", a holds " << a.size() << " bytes\n";
}
```

```output
grabbed: copies 0, moves 0
stored a copy: copies 1, moves 0, a holds 921600 bytes
moved it in: copies 1, moves 1, a holds 0 bytes
```

Three different things happened.

**Returning from `grab` cost nothing.** No copy and no move: C++ made `f` directly in the place where `a` lives. This is called **copy elision**. Compilers do it in nearly every case where a function returns a local variable by value, and where they cannot, the rules say the returned variable is moved, not copied. So return large values by value without a second thought; lesson 2.5's advice was safe.

**`push_back(a)` copied.** `a` is a named variable that could still be used afterwards, so C++ must leave it as it was, and the recording gets its own copy of all 921,600 bytes.

**`push_back(std::move(a))` moved.** `std::move` says "I am finished with `a`". The vector's pixels, which is to say its pointer to the heap block, its size and its capacity, were handed to the new element, and `a` was left with nothing. Moving 921,600 bytes cost the same as moving three numbers.

## What moving does

Moving an object means taking what it owns instead of copying it. For a `std::vector` or `std::string`, that is the heap block: the new object takes the block's address, and the old one is set to empty. Nothing on the heap is touched.

After a move, the moved-from object is still a valid object, and will be destroyed normally, but its value is unspecified. For standard containers in practice it is empty, as above, but do not rely on that: the only safe things to do with a moved-from object are to destroy it or to give it a new value. Treat `std::move(a)` as the last time you use `a`.

`std::move` does not move anything by itself. It only marks its argument as "may be moved from", so that the move constructor is chosen instead of the copy constructor. The moving is done by the move constructor.

## When C++ moves by itself

You do not write `std::move` for a value with no name, because nobody can use it again:

```cpp
recording.push_back(grab());           // the returned frame is a temporary: moved, not copied
recording.push_back(Frame(1024));      // also a temporary: moved
```

And you must *not* write it on a returned local:

```cpp
Frame grab() {
    Frame f(640 * 480 * 3);
    return std::move(f);               // worse, not better
}
```

GCC warns, with `-Wall`:

```text
warning: moving a local object in a return statement prevents copy elision [-Wpessimizing-move]
```

`return f;` costs nothing at all. `return std::move(f);` stops the compiler from doing that and forces a move instead. "Pessimizing" means making slower. So: `std::move` on a named variable you are finished with; never on `return local;`.

## The move constructor

The counting `Frame` had a move constructor:

```cpp
Frame(Frame&& other) noexcept : pixels_(std::move(other.pixels_)) { ++moves; }
```

- `Frame&&` is an **rvalue reference**: a reference that only binds to things that may be moved from, temporaries and the results of `std::move`. That is how C++ tells the two constructors apart: a named `Frame` picks `const Frame&`, a temporary or a `std::move`d one picks `Frame&&`.
- It moves the member across with `std::move(other.pixels_)`, which runs the vector's own move constructor.
- `noexcept` promises it will never throw an error. Moving should not need to: it only hands over what already exists. The promise matters, because `std::vector` only moves its elements when it grows (lesson 4.1) if their move constructor is `noexcept`; otherwise it copies them, to be safe.

But look at what it does: move each member. That is exactly what C++ writes for you if you write *no* copy or move functions at all. A `Frame` with only a vector member, and no counting, needs nothing written:

```cpp
class Frame {
public:
    explicit Frame(std::size_t bytes) : pixels_(bytes) {}
    std::size_t size() const { return pixels_.size(); }
private:
    std::vector<unsigned char> pixels_;    // moves itself, copies itself, frees itself
};
```

This is lesson 4.3's rule of zero again, and it covers moving too: build classes from members that manage themselves, and copying, moving and destroying all come for free and are correct. You write a move constructor only in a class that directly owns a resource, and those are rare; `unique_ptr` is one, and it already exists.

## Take by value, then move

How should a function that keeps its argument take it? The usual answer is: by value, and then move it into place:

```cpp run
#include <iostream>
#include <string>
#include <utility>
#include <vector>

class Recorder {
public:
    void add(std::string frame_name) {             // a copy or a move, depending on the caller
        frames_.push_back(std::move(frame_name));  // then moved into the vector: never copied again
    }
    std::size_t count() const { return frames_.size(); }
private:
    std::vector<std::string> frames_;
};

int main() {
    Recorder rec;
    std::string latest = "frame_0001";
    rec.add(latest);                   // latest is still wanted: it is copied once
    rec.add(std::move(latest));        // finished with: moved, no copy at all
    rec.add("frame_0003");             // a temporary: no copy at all
    std::cout << rec.count() << " frames, latest is now [" << latest << "]\n";
}
```

```output
3 frames, latest is now []
```

The parameter `frame_name` is the function's own. The caller decides whether it is filled by a copy (from `latest`, still in use) or by a move (from `std::move(latest)` or a temporary). Inside, the function moves it on into the vector. So a value is copied at most once, and only when the caller still needs its own. `Robot`'s constructor in lesson 4.4, `front_(std::move(front))`, was this same pattern.

For a function that only reads its argument, nothing changes: take `const &`, as in lesson 2.5.

::: note emplace_back
`recording.emplace_back(640 * 480 * 3);` makes the `Frame` directly inside the vector from the constructor's arguments, with no temporary to move from at all. It is the most direct way to put a new object in a container. `push_back` is for an object that already exists.
:::

::: warn Common mistakes at this stage
- **Using an object after moving from it.** Its value is unspecified. Give it a new value first, or do not use it.
- **`return std::move(local);`** It prevents copy elision. Write `return local;`.
- **`std::move` on a `const` object.** It cannot be moved from, so it is quietly copied. A `const` object is never "finished with" in the sense that matters.
- **Writing move constructors for classes that do not need them.** If the members move themselves, write nothing.
- **A move constructor without `noexcept`.** Then `std::vector` copies the elements when it grows.
- **Passing large values to functions by value when they only read them.** Take `const &`; by value is for functions that keep the value.
:::

## Tasks

::: task 5 Count a pipeline
Using the counting `Frame`, write `void detect(const Frame& f)` (it only looks) and `void record(Frame f, std::vector<Frame>& out)` (it keeps it, moving it in). Grab a frame, detect, then record it, moved. How many copies are made?

::: solution
```cpp
void detect(const Frame& f) {
    std::cout << "  looking at " << f.size() << " bytes\n";
}

void record(Frame f, std::vector<Frame>& out) {
    out.push_back(std::move(f));
}

// in main:
Frame a = grab();
detect(a);
record(std::move(a), recording);
```

No copies at all: `detect` takes a reference, and `record` is given a moved frame and moves it on, so the count is two moves and zero copies. Call `record(a, recording)` instead, and there is one copy, which would be right only if `a` were still needed afterwards.
:::
:::

::: task 5 The cost of a copy
Work out how many bytes a second the robot copies for nothing if each 640 by 480 colour frame, at 30 frames a second, is copied three times on its way through the program.

::: solution
921,600 bytes times 3 copies times 30 frames is 82,944,000 bytes a second, about 83 MB/s, of memory traffic that does no useful work, while the control loop is trying to run on time. With moves, the same pipeline hands over three pointers per frame.
:::
:::

::: task 4 Swap two frames
Write `void swap_frames(Frame& a, Frame& b)` using three moves and a temporary, and check that it makes no copies.

::: solution
```cpp
void swap_frames(Frame& a, Frame& b) {
    Frame tmp(std::move(a));
    a = std::move(b);
    b = std::move(tmp);
}
```

For the two assignments, the counting `Frame` also needs a move assignment, `Frame& operator=(Frame&& other) noexcept { pixels_ = std::move(other.pixels_); ++moves; return *this; }`. This is what `std::swap`, from `<utility>`, does for any type: three moves.
:::
:::

::: task 3 Find the slow line
Which of these copies a frame, and how should it be written?

```cpp
std::vector<Frame> queue;
Frame f = grab();
queue.push_back(f);
// f is never used again
```

::: solution
`queue.push_back(f);` copies, because `f` has a name and C++ cannot know it is not needed. Since it never is, write `queue.push_back(std::move(f));`. Or skip the variable: `queue.push_back(grab());` moves the temporary by itself.
:::
:::

## Check yourself

::: check
Q: What does `std::move(a)` do by itself?
- Copies `a`
* Marks `a` as "may be moved from", so a move constructor is chosen
- Destroys `a`
Why: The moving is done by the move constructor that is then called.

Q: What is in a `std::vector` after it has been moved from?
- The same elements
* Something valid but unspecified (empty, in practice); give it a new value before using it
- Rubbish that cannot be destroyed
Why: It is safe to destroy or assign to, but its value should not be relied on.

Q: How should a function return a large local `std::vector`?
* `return v;`
- `return std::move(v);`
- Through a pointer
Why: Copy elision makes `return v;` free; `std::move` would prevent it.

Q: When does a class need its own move constructor?
- Always
* Only when it directly owns a resource that its members do not already manage
- Whenever it has a `std::vector` member
Why: Members that manage themselves are moved correctly by the move constructor C++ writes.

Q: A function stores its `std::string` argument in a vector. How should it take it?
- `const std::string&`, then copy it in
* By value, then `std::move` it into the vector
- `std::string&&` only
Why: The caller then chooses a copy or a move, and nothing is copied twice.
:::

## Key terms

| Term | Meaning |
|---|---|
| Copy | Making a new object with its own copy of everything the old one holds. |
| Move | Making a new object by taking what the old one owns, leaving it empty. |
| `std::move` | Marks an object as finished with, so it can be moved from. |
| Copy elision | The compiler making a returned value directly in its destination, with no copy or move. |
| Move constructor | The constructor that makes an object by moving from another: `T(T&& other)`. |
| Rvalue reference | `T&&`: a reference that binds to things that may be moved from. |
| `noexcept` | A promise that a function never throws an error. |
| Moved-from | An object after a move: valid, but its value unspecified. |
| `emplace_back` | Makes an element directly inside a vector, from constructor arguments. |
