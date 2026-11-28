title: Talking to hardware
minutes: 70
robot: The robot's computer does not drive the motors itself. It sends commands down a cable to a small motor board, which does. Down that cable go bytes, one after another, and nothing else: no `double`s, no structs, no idea where one message ends and the next begins. Electrical noise can flip a bit on the way. This lesson turns a speed command into exact bytes, wraps them in a frame the board can find and check, reads frames back out of a noisy stream, and finally gives lesson 6.3's `MotorDriver` its real implementation.
can:
  - use fixed-size types such as `std::uint8_t` and `std::int16_t`
  - split a number into bytes, and put it back together, with shifts and masks
  - print bytes in hexadecimal
  - design a frame: a start byte, a type, a length, the data and a checksum
  - read frames back out of a stream of bytes with a state machine, rejecting corrupted ones
  - implement `MotorDriver` over a serial port, and test it with a fake port
---

## Before you start

::: check
Q: In lesson 4.1, what was `sizeof(int)` on the course's computer, and is it the same everywhere?
- 4, on every computer
* 4 here, but some microcontrollers use 2
- 8 everywhere
Why: When two computers exchange bytes, both must agree on exactly how many bytes each number takes. That needs types whose size is fixed.
:::

## Types with a fixed size

`<cstdint>` has whole-number types whose size is in their name:

| Type | Size | Holds |
|---|---|---|
| `std::uint8_t` | 1 byte | 0 to 255: one raw byte |
| `std::int16_t` | 2 bytes | -32,768 to 32,767 |
| `std::uint16_t` | 2 bytes | 0 to 65,535 |
| `std::int32_t` | 4 bytes | about -2.1 to 2.1 billion |
| `std::uint32_t` | 4 bytes | 0 to about 4.3 billion |

The `u` means **unsigned**, no negative values (lesson 2.1's `std::size_t` was one). The robot's computer and the motor board are different machines, perhaps with different compilers; `std::int16_t` is two bytes on both. Use these types for anything that crosses a wire, a file format (lesson 5.6) or a hardware register.

The motor board in this lesson takes each wheel's speed in **millimetres per second** as an `std::int16_t`. Whole millimetres per second are precise enough for any wheel, and two bytes are far less to send than an 8-byte `double`. Choosing units so values fit in small whole numbers is normal when talking to hardware.

## Bytes from a number

A byte is 8 bits. To send a 16-bit number, split it into two bytes, and decide which goes first. This board, like most, sends the **low byte first**, called **little-endian**. Splitting uses two operators on bits:

- `x & 0xFF` keeps only the lowest 8 bits. `0xFF` is 255 written in **hexadecimal**, base 16, where each digit is 4 bits, so two digits are exactly one byte. `&` here is "bitwise and": it keeps the bits that are 1 in both.
- `x >> 8` shifts every bit 8 places to the right, so the high byte becomes the low byte.

```cpp run
#include <cstdint>
#include <iomanip>
#include <iostream>

int main() {
    std::int16_t speed = 500;
    auto u = static_cast<std::uint16_t>(speed);       // shift the unsigned version
    auto low = static_cast<std::uint8_t>(u & 0xFF);
    auto high = static_cast<std::uint8_t>(u >> 8);

    std::cout << std::hex << std::uppercase << std::setfill('0');
    std::cout << "500 is 0x" << std::setw(4) << u << ": low byte " << std::setw(2) << static_cast<int>(low)
              << ", high byte " << std::setw(2) << static_cast<int>(high) << "\n";

    auto back = static_cast<std::int16_t>(static_cast<std::uint16_t>(low | (high << 8)));
    std::cout << std::dec << "put back together: " << back << "\n";

    std::int16_t reverse = -250;
    std::cout << std::hex << "-250 is stored as 0x" << std::setw(4) << static_cast<std::uint16_t>(reverse) << "\n";
}
```

```output
500 is 0x01F4: low byte F4, high byte 01
put back together: 500
-250 is stored as 0xFF06
```

- `std::hex` prints numbers in hexadecimal until `std::dec` switches back; `std::uppercase` gives `F4` instead of `f4`; `std::setw(2)` with `std::setfill('0')`, from `<iomanip>`, pads to two digits, so a byte always prints as two characters. A `std::uint8_t` is printed through `static_cast<int>`, because `<<` would otherwise treat it as a `char` and print a character.
- `low | (high << 8)` puts the bytes back: shift the high byte up 8 places and combine with `|`, "bitwise or", which keeps the bits that are 1 in either.
- The number is converted to `std::uint16_t` before shifting. Shifting negative numbers was not fully defined until C++20, and unsigned values have no such questions.
- -250 is stored as `0xFF06`. Negative numbers are stored in **two's complement**: the bit pattern that, added to 250, gives 0 when the bits overflow. You rarely need the details; converting to and from `std::uint16_t` keeps the pattern exactly.

Never send a struct's bytes as they are in memory, by copying the struct straight to the wire. Padding (lesson 4.1) puts unused bytes in it, and the receiving computer may order bytes differently. Write each value, byte by byte, in the order the protocol says.

## A frame

A cable carries an endless stream of bytes. The board needs to know where a command starts, what kind it is, how long it is, and whether it arrived intact. So each command is wrapped in a **frame**:

```text
AA      01      04       F4 01   06 FF     09
start   type    length   left    right     checksum
```

- **Start byte**, `0xAA`: marks the beginning. The pattern 10101010 is easy to spot.
- **Type**, `0x01`: what the frame is. Here 1 means "set wheel speeds".
- **Length**, `4`: how many data bytes follow.
- **Data**: the two speeds, low byte first: 500 (`F4 01`) and -250 (`06 FF`).
- **Checksum**: a byte worked out from all the others, which the receiver works out again and compares. Here it is the XOR of every byte after the start byte. XOR, `^`, is "bitwise exclusive or": a bit is 1 if exactly one of the two is 1. Change any one bit of the frame, and the XOR changes.

::: scene wire
corrupt: 1
check: 1
:::

```cpp run
#include <cstddef>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <vector>

using Bytes = std::vector<std::uint8_t>;

void put16(Bytes& out, std::int16_t value) {
    auto u = static_cast<std::uint16_t>(value);
    out.push_back(static_cast<std::uint8_t>(u & 0xFF));
    out.push_back(static_cast<std::uint8_t>(u >> 8));
}

std::uint8_t checksum(const Bytes& f, std::size_t from, std::size_t to) {
    std::uint8_t sum = 0;
    for (std::size_t i = from; i < to; ++i) {
        sum ^= f[i];
    }
    return sum;
}

Bytes encode_speeds(std::int16_t left_mm_s, std::int16_t right_mm_s) {
    Bytes f = {0xAA, 0x01, 4};
    put16(f, left_mm_s);
    put16(f, right_mm_s);
    f.push_back(checksum(f, 1, f.size()));
    return f;
}

int main() {
    Bytes frame = encode_speeds(500, -250);
    std::cout << std::hex << std::uppercase << std::setfill('0');
    for (std::uint8_t b : frame) {
        std::cout << std::setw(2) << static_cast<int>(b) << " ";
    }
    std::cout << "\n";
}
```

```output
AA 01 04 F4 01 06 FF 09
```

`using Bytes = std::vector<std::uint8_t>;` names the type for a run of bytes (a type alias, lesson 5.5). The demo shows this frame on its way to the motor board. Make the cable flip one bit, and see what the checksum does; then switch the check off, and see what the board does with a speed nobody sent.

An XOR checksum catches any single flipped bit, but two flips in the same bit position cancel out. Real protocols use a **CRC**, cyclic redundancy check, which catches far more; its arithmetic is longer, but it is used in exactly the same place.

## Reading frames out of a stream

The other direction is harder. Bytes arrive one at a time, possibly starting in the middle of a frame, with noise between frames, and some frames damaged. The reader is a state machine (lesson 2.4) fed one byte at a time:

```cpp run
#include <cstddef>
#include <cstdint>
#include <iostream>
#include <optional>
#include <vector>

using Bytes = std::vector<std::uint8_t>;

struct Frame {
    std::uint8_t type = 0;
    Bytes data;
};

class FrameReader {
public:
    std::optional<Frame> feed(std::uint8_t b) {
        switch (state_) {
            case State::Start:
                if (b == 0xAA) {
                    state_ = State::Type;
                }
                return std::nullopt;                 // anything else is noise between frames
            case State::Type:
                frame_ = Frame{b, {}};
                sum_ = b;
                state_ = State::Length;
                return std::nullopt;
            case State::Length:
                length_ = b;
                sum_ ^= b;
                state_ = length_ == 0 ? State::Checksum : State::Data;
                return std::nullopt;
            case State::Data:
                frame_.data.push_back(b);
                sum_ ^= b;
                if (frame_.data.size() == length_) {
                    state_ = State::Checksum;
                }
                return std::nullopt;
            case State::Checksum:
                state_ = State::Start;
                if (b != sum_) {
                    ++rejected_;                     // damaged on the way: never act on it
                    return std::nullopt;
                }
                return frame_;
        }
        return std::nullopt;
    }
    int rejected() const { return rejected_; }

private:
    enum class State { Start, Type, Length, Data, Checksum };
    State state_ = State::Start;
    Frame frame_;
    std::size_t length_ = 0;
    std::uint8_t sum_ = 0;
    int rejected_ = 0;
};

std::int16_t get16(std::uint8_t low, std::uint8_t high) {
    return static_cast<std::int16_t>(static_cast<std::uint16_t>(low | (high << 8)));
}

int main() {
    Bytes stream = {
        0x13, 0x7F,                                         // noise before anything
        0xAA, 0x01, 0x04, 0xF4, 0x01, 0x06, 0xFF, 0x09,     // a good frame: 500, -250
        0xAA, 0x01, 0x04, 0xF4, 0x41, 0x06, 0xFF, 0x09,     // the same, with one bit flipped
        0xAA, 0x01, 0x04, 0x00, 0x00, 0x00, 0x00, 0x05,     // a good frame: stop
    };
    FrameReader reader;
    for (std::uint8_t b : stream) {
        if (auto f = reader.feed(b)) {
            std::cout << "frame type " << static_cast<int>(f->type) << ": left " << get16(f->data[0], f->data[1])
                      << " mm/s, right " << get16(f->data[2], f->data[3]) << " mm/s\n";
        }
    }
    std::cout << reader.rejected() << " damaged frame rejected\n";
}
```

```output
frame type 1: left 500 mm/s, right -250 mm/s
frame type 1: left 0 mm/s, right 0 mm/s
1 damaged frame rejected
```

- In `Start`, every byte that is not `0xAA` is thrown away. That is how the reader finds its way in when it starts listening halfway through a stream, and how it skips noise.
- The checksum is worked out as the bytes arrive, and compared at the end. The frame with one flipped bit, `0x41` where `0x01` was sent, has a left speed of 16,884 mm/s, and is rejected. Without the check, the board would have driven the left wheel at 17 m/s, or as fast as it physically could.
- `feed` returns `std::optional<Frame>` (lesson 5.4): most bytes complete nothing, and only the last byte of a good frame returns one.
- The `State` enum is declared inside the class, under `private:`: it is the reader's own business.

A real reader also needs a limit: if a damaged length byte said 200, the reader would swallow 200 bytes of good frames looking for the end. Checking `length_` against the largest frame the protocol allows, and going back to `Start` if it is larger, is one more line, and part of the next task.

## The real MotorDriver

Lesson 6.3's controller talks to a `MotorDriver` interface, tested with `FakeMotors`. Here is the real one, which turns a speed into a frame and sends it down a port. The port is an interface too, so the driver can be tested with a fake port that records bytes, and checked by feeding them to the reader:

```cpp
class Port {
public:
    virtual ~Port() = default;
    virtual void write(const Bytes& bytes) = 0;
};

class SerialMotorDriver : public MotorDriver {
public:
    explicit SerialMotorDriver(Port& port) : port_(port) {}
    void set_speed(double mps) override {
        double mm_s = std::clamp(mps * 1000.0, -32767.0, 32767.0);    // fits in an int16_t
        auto v = static_cast<std::int16_t>(std::lround(mm_s));
        port_.write(encode_speeds(v, v));
    }
private:
    Port& port_;
};
```

A test gives it a `FakePort` whose `write` keeps the bytes, calls `set_speed(0.5)`, feeds the bytes through a `FrameReader`, and checks that a type-1 frame came out with 500 mm/s on both wheels. Encoding and decoding are tested against each other, with no board attached. `std::lround`, from `<cmath>`, rounds to the nearest whole number; `std::clamp` (lesson 5.2) keeps the value inside what an `int16_t` can hold, so that 40 m/s from a bug upstream becomes 32.767 m/s, which the board's own limits then cut down, rather than wrapping round to a large negative number.

On Linux, the real `Port` opens the serial device and writes to it. It is RAII (lesson 4.3), and uses the operating system's own functions, not standard C++:

```cpp
#include <fcntl.h>
#include <termios.h>
#include <unistd.h>

class LinuxSerialPort : public Port {
public:
    explicit LinuxSerialPort(const char* device) : fd_(::open(device, O_RDWR | O_NOCTTY)) {
        if (fd_ < 0) {
            throw std::runtime_error(std::string("cannot open ") + device);
        }
        termios t{};
        ::tcgetattr(fd_, &t);
        ::cfmakeraw(&t);                  // raw bytes: no line editing, no changes to the bytes
        ::cfsetspeed(&t, B115200);        // 115,200 bits a second
        ::tcsetattr(fd_, TCSANOW, &t);
    }
    ~LinuxSerialPort() override { ::close(fd_); }
    LinuxSerialPort(const LinuxSerialPort&) = delete;
    LinuxSerialPort& operator=(const LinuxSerialPort&) = delete;

    void write(const Bytes& bytes) override {
        if (::write(fd_, bytes.data(), bytes.size()) != static_cast<ssize_t>(bytes.size())) {
            throw std::runtime_error("serial write failed");
        }
    }
private:
    int fd_;
};
```

- `::open` opens the device, such as `/dev/ttyUSB0`, and returns a **file descriptor**, the operating system's number for it. The `::` in front means "the global one, from the operating system", not a member.
- The `termios` settings make the port pass raw bytes at an agreed speed, here 115,200 **baud** (bits a second), which both ends must use.
- `bytes.data()` is the address of the vector's first byte (lesson 4.2), which is what the operating system's `write` wants.
- The destructor closes the port. Copying is deleted, as for lesson 4.3's `SerialPort`, which this is the real version of.

These lines cannot run in the page, which has no serial port, and the details differ on other operating systems. The shape does not: everything above `Port`, the frames, the reader, the driver and all their tests, is plain C++ that runs anywhere.

::: warn Common mistakes at this stage
- **`int` or `long` on the wire.** Their sizes vary. Use `std::int16_t`, `std::uint32_t` and the like.
- **Copying a struct's bytes straight out.** Padding and byte order differ between machines. Write each value byte by byte.
- **Printing a `std::uint8_t` directly.** It prints as a character. Cast to `int` first.
- **Shifting negative numbers.** Convert to the unsigned type of the same size first.
- **Acting on a frame before checking it.** A flipped bit can turn a slow speed into a wild one. Check the checksum, and reject frames that fail.
- **Trusting the length byte.** A damaged length can swallow good frames. Limit it to the largest frame the protocol allows.
:::

## Tasks

::: task 5 Encode by hand
Without running anything, write the frame for left 1000 mm/s and right 1000 mm/s. Then check it with `encode_speeds`.

::: solution
1000 is `0x03E8`, so each speed is `E8 03`. The frame is `AA 01 04 E8 03 E8 03` and a checksum of `01 ^ 04 ^ E8 ^ 03 ^ E8 ^ 03`. The two `E8`s cancel and the two `03`s cancel, leaving `01 ^ 04`, which is `05`. So: `AA 01 04 E8 03 E8 03 05`. Equal speeds cancel out in an XOR checksum, which shows how weak it is; a CRC would not do that.
:::
:::

::: task 5 Test the driver
Write the `FakePort` and the test described above: `set_speed(0.5)` through `SerialMotorDriver`, the recorded bytes through a `FrameReader`, and a check that exactly one frame came out with 500 and 500.

::: solution
```cpp
class FakePort : public Port {
public:
    void write(const Bytes& bytes) override { sent.insert(sent.end(), bytes.begin(), bytes.end()); }
    Bytes sent;
};

FakePort port;
SerialMotorDriver driver(port);
driver.set_speed(0.5);
FrameReader reader;
int frames = 0;
for (std::uint8_t b : port.sent) {
    if (auto f = reader.feed(b)) {
        ++frames;
        check(get16(f->data[0], f->data[1]) == 500 && get16(f->data[2], f->data[3]) == 500, "500 mm/s on both wheels");
    }
}
check(frames == 1, "exactly one frame sent");
```

`sent.insert(sent.end(), ...)` appends a range to a vector. The test proves that the driver and the reader agree on the protocol; a test with the real board then only has to prove that the board agrees too.
:::
:::

::: task 4 A length limit
Make `FrameReader` reject any frame whose length byte is more than 16, going straight back to `Start` and counting it as rejected. Feed it `AA 01 C8` followed by a good frame, and check that the good frame still comes out.

::: solution
In the `Length` case:

```cpp
if (b > 16) {
    ++rejected_;
    state_ = State::Start;
    return std::nullopt;
}
```

Without the limit, the length 200 (`0xC8`) would make the reader swallow the good frame as data. With it, the reader is back looking for `0xAA` straight away, finds the good frame's start byte, and decodes it.
:::
:::

::: task 3 Which type?
Which fixed-size type would you use for: (a) one raw byte of a frame; (b) a motor speed of -3000 to 3000 mm/s; (c) an encoder count that can reach 3 billion; (d) a temperature in tenths of a degree, from -400 to 1250?

::: solution
(a) `std::uint8_t`. (b) `std::int16_t`. (c) `std::uint32_t` (or `std::int64_t` if it can go backwards and further; 3 billion is too big for `std::int32_t`). (d) `std::int16_t`. Picking the smallest type that surely fits keeps frames short, which matters on a slow cable.
:::
:::

## Check yourself

::: check
Q: Why use `std::int16_t` instead of `int` for a speed sent to a motor board?
* Its size is exactly 2 bytes on every machine, so both ends agree
- It is faster
- `int` cannot hold negative numbers
Why: `int` is 4 bytes on one machine and may be 2 on another.

Q: What are the low and high bytes of 500 (`0x01F4`)?
- low 01, high F4
* low F4, high 01
- low 50, high 00
Why: The low byte is the last two hex digits.

Q: What does the frame reader do with bytes that arrive before a start byte?
- Treats them as data
* Throws them away, until it sees `0xAA`
- Stops reading
Why: That is how it finds its way into a stream and skips noise.

Q: A frame arrives with one bit flipped. What should happen?
- The board uses it, slightly wrong
* The checksum does not match, so the frame is rejected and not acted on
- The board stops working
Why: A single flipped bit can turn a slow speed into a dangerous one.
:::

## Key terms

| Term | Meaning |
|---|---|
| `<cstdint>` | Whole-number types with fixed sizes, such as `std::int16_t`. |
| Unsigned | A type that holds no negative values. |
| Hexadecimal | Base 16; two digits make one byte: `0xF4`. |
| `&`, `\|`, `^`, `>>`, `<<` | Bitwise and, or, exclusive or, and shifts, working on the bits of a number. |
| Little-endian | Sending or storing the low byte first. |
| Two's complement | How negative whole numbers are stored as bits. |
| Frame | A message wrapped with a start byte, type, length and checksum. |
| Checksum | A value worked out from a frame's bytes, to detect damage. |
| CRC | A stronger kind of checksum. |
| Serial port | A connection that sends bytes one after another, such as `/dev/ttyUSB0`. |
| Baud | Bits a second on a serial line. |
| File descriptor | The operating system's number for an open file or device. |
