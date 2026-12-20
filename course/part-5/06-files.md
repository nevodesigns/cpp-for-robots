title: Files
minutes: 60
robot: The robot did something strange at 14:32 on a test run, and by the time anyone looked, it was over. Unless the run was recorded. Robots log everything that matters, poses, sensor readings, commands, errors, to files, so that a run can be studied afterwards, played back to a new version of the code, or turned into a graph. This lesson writes a log of a run to a file, reads it back, and replays it.
can:
  - write text to a file with `std::ofstream`, and check that it opened
  - read a file back line by line with `std::ifstream`
  - write and read CSV, the format robot logs and spreadsheets share
  - make `<<` write your own types to a file as easily as to the screen
  - say why a log can lose its last lines, and how to keep them
  - use `std::filesystem` to check for files and make folders
---

## Before you start

::: check
Q: In lesson 2.2, what did `std::ostringstream` do?
* Collected `<<` output into a string
- Read numbers from a string
- Printed to the screen
Why: Files are streams too. Everything `<<` and `>>` did for the screen, the keyboard and strings, they do for files.
:::

## Writing a file

```cpp run
#include <fstream>
#include <iostream>
#include <string>

int main() {
    {
        std::ofstream log("run.csv");
        if (!log) {
            std::cout << "could not open run.csv\n";
            return 1;
        }
        log << "t,x,y\n";
        for (int tick = 0; tick <= 4; ++tick) {
            log << tick * 0.5 << "," << tick * 0.25 << "," << 0.0 << "\n";
        }
    }                                            // log is closed here

    std::ifstream in("run.csv");
    std::string line;
    while (std::getline(in, line)) {
        std::cout << line << "\n";
    }
}
```

```output
t,x,y
0,0,0
0.5,0.25,0
1,0.5,0
1.5,0.75,0
2,1,0
```

- `std::ofstream log("run.csv");`, from `<fstream>`, opens (or creates) the file `run.csv` for writing, in the folder the program runs in. If it already exists, it is emptied first.
- `if (!log)` checks that it opened. It can fail: the folder may not exist, the disk may be full, the robot's storage may be read-only. Always check.
- `log << ...` writes exactly as `std::cout << ...` would, to the file.
- At the closing brace, `log` is destroyed and its destructor closes the file: RAII (lesson 4.3) again. There is no `close()` to forget.
- `std::ifstream in("run.csv");` opens it for reading, and `std::getline` reads it line by line until it runs out, as with `std::cin` in lesson 1.8.

To add to the end of a file instead of emptying it, open it with `std::ofstream log("run.csv", std::ios::app);` ("append").

## CSV

The file above is **CSV**, comma-separated values: one line per row, the values separated by commas, and usually a first line naming the columns. It is plain text, so a person can read it; every spreadsheet can open it; and every plotting tool can graph it. Most robot logs that are not in a special format are CSV.

Reading CSV back means splitting each line at the commas. `std::getline` takes a third argument, the character to stop at:

```cpp run
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

struct Row {
    double t = 0.0;
    double x = 0.0;
    double y = 0.0;
};

int main() {
    {
        std::ofstream out("run.csv");
        out << "t,x,y\n0,0,0\n0.5,0.3,0.1\n1,0.6,0.4\n1.5,0.8,0.8\n";
    }

    std::ifstream in("run.csv");
    std::string line;
    std::getline(in, line);                      // skip the header line
    std::vector<Row> rows;
    while (std::getline(in, line)) {
        std::istringstream fields(line);
        std::string t, x, y;
        std::getline(fields, t, ',');
        std::getline(fields, x, ',');
        std::getline(fields, y, ',');
        rows.push_back({std::stod(t), std::stod(x), std::stod(y)});
    }
    std::cout << rows.size() << " rows; the robot ended at (" << rows.back().x << ", " << rows.back().y << ")\n";
}
```

```output
4 rows; the robot ended at (0.8, 0.8)
```

The header is read once and thrown away, then the loop reads the four rows of data.

`rows.back()` is the last element of a vector. Each line is split by reading from an `std::istringstream` (lesson 2.2) up to each comma, and each piece is turned into a number with `std::stod`. A bad line would throw (lesson 5.4); a careful reader catches that and reports the line number, as lesson 5.4's task did for a settings file.

The demo is a longer log of the same kind: lesson 1.9's route, a row every 0.5 s, with the heading as a fourth column. Move through the rows and the robot is put back where each row says it was, which is all a replay is.

::: scene replay
:::

## Your types, written with <<

Lesson 3.3's `operator<<` takes any `std::ostream&`. `std::ofstream` *is an* `std::ostream`, so an `operator<<` written for the screen works for files without a single change. Here is lesson 4.3's `LogSession`, now a real log file, writing poses with `<<`:

```cpp run
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>

struct Pose {
    double x = 0.0;
    double y = 0.0;
    double heading_rad = 0.0;
};

std::ostream& operator<<(std::ostream& out, const Pose& p) {
    return out << p.x << "," << p.y << "," << p.heading_rad;
}

class LogSession {
public:
    explicit LogSession(const std::string& path) : file_(path) {
        if (!file_) {
            throw std::runtime_error("cannot open log " + path);
        }
        file_ << "t,x,y,heading\n";
    }
    ~LogSession() {
        file_ << "# log finished\n";
    }
    LogSession(const LogSession&) = delete;
    LogSession& operator=(const LogSession&) = delete;

    void record(double t, const Pose& p) {
        file_ << t << "," << p << "\n";
    }

private:
    std::ofstream file_;
};

int main() {
    {
        LogSession log("poses.csv");
        Pose p;
        for (int tick = 0; tick < 3; ++tick) {
            log.record(tick * 0.1, p);
            p.x += 0.05;
            p.heading_rad += 0.02;
        }
    }
    std::ifstream in("poses.csv");
    std::string line;
    while (std::getline(in, line)) {
        std::cout << line << "\n";
    }
}
```

```output
t,x,y,heading
0,0,0,0
0.1,0.05,0,0.02
0.2,0.1,0,0.04
# log finished
```

The log is opened when the session starts and is guaranteed to get its last line and be closed when the session ends, by an early return or an error alike. Lines starting with `#` are a common way to put comments in CSV; tools that read it can be told to skip them.

## Losing the last lines

Writing to a file does not put the bytes on the disk at once. They are collected in memory, in a **buffer**, and written in large pieces, which is much faster. Normally the destructor writes out whatever is left. But if the program *crashes*, the buffer is lost, and the log is missing exactly the lines from just before the crash: the ones you most wanted (lesson 1.10 saw the same with `std::cout`).

`log.flush()` writes the buffer out now. `log << std::endl` writes a new line and flushes. Flushing every line makes logging much slower, so a good rule for robot logs is: write ordinary lines with `"\n"`, and flush after anything important, such as an error, a state change, or an emergency stop.

## std::filesystem

`<filesystem>` (C++17) lets a program look at and arrange files and folders:

```cpp run
#include <filesystem>
#include <fstream>
#include <iostream>

namespace fs = std::filesystem;

int main() {
    fs::create_directories("logs/2026-11-28");
    {
        std::ofstream out("logs/2026-11-28/run_01.csv");
        out << "t,x,y\n0,0,0\n";
    }
    fs::path log = "logs/2026-11-28/run_01.csv";
    std::cout << std::boolalpha << "exists: " << fs::exists(log) << "\n";
    std::cout << "size: " << fs::file_size(log) << " bytes\n";
    std::cout << "name: " << log.filename() << ", folder: " << log.parent_path() << "\n";
}
```

```output
exists: true
size: 12 bytes
name: "run_01.csv", folder: "logs/2026-11-28"
```

- `create_directories` makes a folder, and any folders above it that are missing. Robots usually keep one folder of logs per day, or per run.
- `fs::path` holds a file's path and can take it apart. Printing a path puts quotes round it.
- `namespace fs = std::filesystem;` is a **namespace alias**, a short name for a long namespace, like `using clock = ...` was for a type.

::: note Text or binary?
These logs are text: easy to read and to check, but bulky, and turning numbers into text and back takes time. A robot logging a lidar at 10 scans a second, or a camera, writes **binary** files instead: the bytes of the numbers as they are in memory, opened with `std::ios::binary` and written with `write`. Lesson 6.6 handles bytes like that for talking to hardware. Start with text; move to binary when the size or speed of the log becomes a problem.
:::

::: warn Common mistakes at this stage
- **Not checking that a file opened.** Writing to a stream that failed to open does nothing at all, silently.
- **Expecting a log to survive a crash.** Flush after important lines.
- **Opening the same file to write and losing it.** `std::ofstream` empties an existing file unless opened with `std::ios::app`.
- **A path relative to the wrong folder.** `"run.csv"` is relative to the folder the program was started in, not the folder the program is in. Robots usually log to a fixed, absolute folder.
- **Splitting CSV with `>>`.** `>>` splits at spaces, not commas. Use `std::getline` with `','`.
:::

## Tasks

::: task 5 A battery log
Write a program that logs a battery voltage falling from 12.6 V by 0.05 V each second for 10 seconds into `battery.csv` with a header line, then reads the file back and prints the lowest voltage recorded.

::: solution
```cpp
{
    std::ofstream out("battery.csv");
    out << "t,volts\n";
    double v = 12.6;
    for (int t = 0; t <= 10; ++t) {
        out << t << "," << v << "\n";
        v -= 0.05;
    }
}
std::ifstream in("battery.csv");
std::string line;
std::getline(in, line);
double lowest = 100.0;
while (std::getline(in, line)) {
    std::istringstream f(line);
    std::string t, volts;
    std::getline(f, t, ',');
    std::getline(f, volts, ',');
    lowest = std::min(lowest, std::stod(volts));
}
std::cout << lowest << "\n";
```

It prints 12.1. Writing and reading in one program like this is also how the format of a log is tested.
:::
:::

::: task 5 Replay distance
Read the `run.csv` of the CSV example, and work out how far the robot travelled in total, adding up the distance between each pair of rows (lesson 2.3's route length). Print it to three decimal places with `std::fixed` and `std::setprecision(3)` from `<iomanip>`.

::: solution
```cpp
double total = 0.0;
for (std::size_t i = 1; i < rows.size(); ++i) {
    total += std::hypot(rows[i].x - rows[i - 1].x, rows[i].y - rows[i - 1].y);
}
std::cout << std::fixed << std::setprecision(3) << total << " m\n";
```

It prints 1.188 m: 0.316, 0.424 and 0.447 m for the three steps, added. `std::fixed` with `std::setprecision(3)` always shows three decimal places, which keeps columns of numbers lined up in reports.
:::
:::

::: task 4 One folder per run
Write a function `std::string next_log_path(const std::string& folder)` that makes the folder if it is missing, then returns `folder/run_01.csv`, or `run_02.csv` if that exists, and so on: the first name not already used.

::: solution
```cpp
std::string next_log_path(const std::string& folder) {
    std::filesystem::create_directories(folder);
    for (int n = 1; n < 1000; ++n) {
        std::ostringstream name;
        name << folder << "/run_" << (n < 10 ? "0" : "") << n << ".csv";
        if (!std::filesystem::exists(name.str())) {
            return name.str();
        }
    }
    throw std::runtime_error("too many logs in " + folder);
}
```

Every run then gets its own file, and nothing is ever written over. The limit of 999 turns a full disk or a runaway loop into a clear error instead of an endless search.
:::
:::

::: task 3 Find the bug
This log is always empty when opened afterwards, though the program prints no errors. Why?

```cpp
std::ofstream log("/logs/today/run.csv");
log << "t,x,y\n";
```

::: solution
The folder `/logs/today` probably does not exist, so the file never opened, and writing to a stream that failed to open does nothing, without a word. Check `if (!log)` straight after opening, and make the folder first with `std::filesystem::create_directories`.
:::
:::

## Check yourself

::: check
Q: What happens to an existing file when you open it with `std::ofstream log("run.csv");`?
- New lines are added at the end
* It is emptied, and writing starts from the beginning
- The program refuses to open it
Why: Use `std::ios::app` to add to the end instead.

Q: When is a `std::ofstream` closed?
- Only when you call `close()`
* When the object is destroyed, at the latest
- When the program ends
Why: Its destructor closes it: RAII.

Q: How do you split the CSV line `0.5,0.25,0` into its three values?
- `>>` three times
* `std::getline` with `','` as the stop character, three times
- `std::stod` on the whole line
Why: `>>` splits at spaces, not commas.

Q: Why might a log be missing its last lines after a crash?
* They were still in the stream's buffer in memory, not yet written to the file
- Files cannot be written quickly enough
- The crash deleted them
Why: Flush after important lines so they reach the file at once.
:::

## Key terms

| Term | Meaning |
|---|---|
| `std::ofstream` | A stream that writes to a file, from `<fstream>`. |
| `std::ifstream` | A stream that reads from a file. |
| `std::ios::app` | Opens a file to add to its end. |
| CSV | Comma-separated values: a plain text table, one row per line. |
| Buffer | Memory where output is collected before being written out. |
| `flush` | Writes a stream's buffer out now. |
| `std::filesystem` | Looking at and arranging files and folders, from `<filesystem>`. |
| Namespace alias | A short name for a namespace: `namespace fs = std::filesystem;`. |
| Binary file | A file of raw bytes, not text. |
