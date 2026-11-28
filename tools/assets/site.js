// C++ for Robots: running examples, colouring code, the checks, and progress kept in this browser.
(function () {
  // ---- colouring C++ ----
  var KW = "alignas alignof auto bool break case catch char class const constexpr const_cast continue decltype default delete do double dynamic_cast else enum explicit extern false float for friend goto if inline int long mutable namespace new noexcept nullptr operator private protected public return short signed sizeof static static_assert static_cast struct switch template this throw true try typedef typename union unsigned using virtual void volatile while".split(" ");
  var KWS = {}; KW.forEach(function (k) { KWS[k] = 1; });
  function colour(code) {
    var src = code.textContent, out = "", i = 0, n = src.length;
    function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    while (i < n) {
      var c = src[i], rest = src.slice(i), m;
      if (rest.startsWith("//")) { var e = src.indexOf("\n", i); if (e < 0) e = n; out += '<span class="tok-c">' + esc(src.slice(i, e)) + "</span>"; i = e; continue; }
      if (rest.startsWith("/*")) { var e2 = src.indexOf("*/", i + 2); e2 = e2 < 0 ? n : e2 + 2; out += '<span class="tok-c">' + esc(src.slice(i, e2)) + "</span>"; i = e2; continue; }
      if (c === '"' || c === "'") { var j = i + 1; while (j < n && src[j] !== c) { if (src[j] === "\\") j++; j++; } out += '<span class="tok-s">' + esc(src.slice(i, j + 1)) + "</span>"; i = j + 1; continue; }
      if (c === "#" && (i === 0 || src[i - 1] === "\n")) { var e3 = src.indexOf("\n", i); if (e3 < 0) e3 = n; out += '<span class="tok-p">' + esc(src.slice(i, e3)) + "</span>"; i = e3; continue; }
      if ((m = rest.match(/^\d[\d.']*(?:e[+-]?\d+)?[fFuUlL]*/))) { out += '<span class="tok-n">' + m[0] + "</span>"; i += m[0].length; continue; }
      if ((m = rest.match(/^[A-Za-z_]\w*(?:::\w+)*/))) {
        var w = m[0];
        if (KWS[w]) out += '<span class="tok-k">' + w + "</span>";
        else if (/^std::/.test(w)) out += '<span class="tok-t">' + w + "</span>";
        else out += esc(w);
        i += w.length; continue;
      }
      out += esc(c); i++;
    }
    code.innerHTML = out;
  }
  document.querySelectorAll("pre code.lang-cpp").forEach(colour);

  // ---- running an example ----
  // Compiled and run by the public Compiler Explorer service (godbolt.org). The code you edit is sent to it.
  document.querySelectorAll(".runnable").forEach(function (box) {
    var code = box.querySelector("code");
    code.setAttribute("contenteditable", "true");
    code.setAttribute("spellcheck", "false");
    code.addEventListener("blur", function () { colour(code); });
    var btn = box.querySelector(".run"), live = box.querySelector(".live");
    btn.addEventListener("click", function () {
      btn.disabled = true; btn.textContent = "Running";
      live.hidden = false; live.className = "live"; live.innerHTML = '<span class="lab">Compiling and running</span>';
      var body = {
        source: code.innerText,
        options: { userArguments: "-std=c++17 -O1 -Wall -pedantic-errors -pthread", executeParameters: { args: [], stdin: (function () { var t = box.querySelector(".stdin textarea"); return t ? t.value + "\n" : ""; })() },
          compilerOptions: { executorRequest: true }, filters: { execute: true }, tools: [],
          libraries: /#include\s*<Eigen\//.test(code.innerText) ? [{ id: "eigen", version: "340" }] : [] },   // Eigen, for the lessons that use it
        lang: "c++", allowStoreCodeDebug: false
      };
      fetch("https://godbolt.org/api/compiler/g132/compile", { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" }, body: JSON.stringify(body) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var build = j.buildResult || {}, lines = function (a) { return (a || []).map(function (x) { return x.text; }).join("\n"); };
          var bout = lines(build.stderr).replace(/<source>/g, "your code");
          if (build.code && build.code !== 0) { live.className = "live err"; live.innerHTML = '<span class="lab">It did not compile. The compiler says:</span>'; live.appendChild(document.createTextNode(bout)); return; }
          var text = lines(j.stdout) + (j.stderr && j.stderr.length ? "\n" + lines(j.stderr) : "");
          live.innerHTML = '<span class="lab">Your program printed' + (j.code ? " (and ended with code " + j.code + ")" : "") + "</span>";
          live.appendChild(document.createTextNode(text || "(nothing)"));
          if (bout.trim()) { var w = document.createElement("span"); w.className = "lab"; w.style.marginTop = "8px"; w.textContent = "Warnings from the compiler:"; live.appendChild(w); live.appendChild(document.createTextNode(bout)); }
        })
        .catch(function () { live.className = "live err"; live.innerHTML = '<span class="lab">Could not reach the compiler. Check your connection; the output below the example is what it printed when the lesson was written.</span>'; })
        .then(function () { btn.disabled = false; btn.textContent = "Run"; });
    });
  });

  // ---- the checks ----
  document.addEventListener("click", function (e) {
    var b = e.target.closest(".q button");
    if (!b) return;
    var q = b.closest(".q");
    if (q.classList.contains("answered")) return;
    var right = q.getAttribute("data-right");
    q.querySelectorAll("button").forEach(function (x) { if (x.getAttribute("data-i") === right) x.classList.add("right"); });
    if (b.getAttribute("data-i") !== right) b.classList.add("wrong");
    q.classList.add("answered");
  });

  // ---- progress, in this browser only ----
  var KEY = "cfr.done";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  var done = load();
  function show() {
    document.querySelectorAll("[data-done]").forEach(function (c) { c.checked = !!done[c.getAttribute("data-done")]; });
    document.querySelectorAll("a[data-lesson]").forEach(function (a) { a.classList.toggle("is-done", !!done[a.getAttribute("data-lesson")]); });
    var p = document.querySelector(".prog .count");
    if (p) p.textContent = Object.keys(done).length;
  }
  document.addEventListener("change", function (e) {
    var c = e.target.closest("[data-done]");
    if (!c) return;
    if (c.checked) done[c.getAttribute("data-done")] = 1; else delete done[c.getAttribute("data-done")];
    save(done); show();
  });
  show();

  // ---- light and dark ----
  window.toggleTheme = function () {
    var root = document.documentElement;
    var dark = root.getAttribute("data-theme") ? root.getAttribute("data-theme") === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    var next = dark ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem("cfr.theme", next); } catch (e) {}
  };
})();
