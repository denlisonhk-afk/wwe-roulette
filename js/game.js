(function () {
  const stations = window.STATIONS || [];
  const ticker = document.getElementById("ticker");
  const wheel = document.getElementById("wheel");
  const hub = document.getElementById("hub");
  const play = document.getElementById("play");
  const go = document.getElementById("go");
  const poolNote = document.getElementById("pool-note");
  const lineGrid = document.getElementById("line-grid");
  const lineHint = document.getElementById("line-hint");
  const selectAllBtn = document.getElementById("select-all");
  const clearAllBtn = document.getElementById("clear-all");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!stations.length || !go || !play || !lineGrid) {
    if (play) {
      play.innerHTML = "<h2>角色資料未載入</h2><p class=\"prompt\">請用呢個資料夾入面嘅 index.html 開啟遊戲。</p>";
    }
    return;
  }

  const LINE_COLOURS = {
    "全部角色": "#172033",
    "Raw": "#E2231A",
    "SmackDown": "#1B66C9",
    "NXT": "#111111",
    "傳奇": "#7D499D",
    "女子組": "#F550A6"
  };

  const LINE_OPTIONS = [
    { id: "ALL", label: "全部角色", kind: "all" },
    { id: "RAW", label: "Raw", kind: "line", match: ["Raw"] },
    { id: "SDL", label: "SmackDown", kind: "line", match: ["SmackDown"] },
    { id: "NXT", label: "NXT", kind: "line", match: ["NXT"] },
    { id: "LEG", label: "傳奇", kind: "line", match: ["傳奇"] },
    { id: "WOM", label: "女子組", kind: "line", match: ["女子組"] }
  ];

  const checked = Object.create(null);
  LINE_OPTIONS.forEach(function (opt) { checked[opt.id] = opt.id === "ALL"; });

  const recent = [];
  let current = null;
  let spinning = false;
  let phase = "idle";
  let answered = false;

  function textOn(hex) {
    const n = parseInt(hex.slice(1), 16);
    const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (c) {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    const L = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    return L > 0.42 ? "#172033" : "#ffffff";
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function activePool() {
    if (checked.ALL) return stations.slice();
    const ids = new Set();
    const pool = [];
    LINE_OPTIONS.forEach(function (opt) {
      if (!checked[opt.id] || opt.kind === "all") return;
      if (opt.kind === "station") {
        stations.forEach(function (station) {
          if (station.id === opt.stationId) {
            if (!ids.has(station.id)) {
              ids.add(station.id);
              pool.push(station);
            }
          }
        });
        return;
      }
      stations.forEach(function (station) {
        const hit = (station.lines || []).some(function (line) {
          return opt.match.indexOf(line) !== -1;
        });
        if (hit && !ids.has(station.id)) {
          ids.add(station.id);
          pool.push(station);
        }
      });
    });
    return pool;
  }

  function selectedLabels() {
    if (checked.ALL) return ["全部角色"];
    return LINE_OPTIONS.filter(function (opt) {
      return opt.kind !== "all" && checked[opt.id];
    }).map(function (opt) { return opt.label; });
  }

  function updatePoolNote() {
    const pool = activePool();
    const labels = selectedLabels();
    if (!labels.length) {
      poolNote.textContent = "未剔分類 · 請最少剔一類";
      if (lineHint) lineHint.textContent = "最少剔一類，或者剔「全部角色」。";
      if (!spinning && (phase === "idle" || phase === "reveal" || go.textContent === "下一題" || go.textContent === "再嚟一次")) {
        go.disabled = true;
      }
      return pool;
    }
    poolNote.textContent = "而家玩：" + labels.join("＋") + " · " + pool.length + " 個角色";
    if (lineHint) {
      lineHint.textContent = pool.length
        ? "可以同時剔多個分類，輪盤只會抽剔中嘅角色。估人時會有三個名揀。"
        : "呢個組合暫時搵唔到角色，請再剔其他分類。";
    }
    if (!spinning && (phase === "idle" || phase === "reveal" || go.textContent === "下一題" || go.textContent === "再嚟一次")) {
      go.disabled = !pool.length;
    }
    return pool;
  }

  function setPickerEnabled(on) {
    lineGrid.querySelectorAll("input[type=checkbox]").forEach(function (input) {
      input.disabled = !on;
    });
    if (selectAllBtn) selectAllBtn.disabled = !on;
    if (clearAllBtn) clearAllBtn.disabled = !on;
    lineGrid.classList.toggle("is-locked", !on);
  }

  function renderLineGrid() {
    clear(lineGrid);
    LINE_OPTIONS.forEach(function (opt) {
      const label = el("label", "line-chip" + (opt.kind === "all" ? " line-chip-all" : ""));
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = opt.id;
      input.checked = !!checked[opt.id];
      input.setAttribute("aria-label", opt.label);
      const swatch = el("span", "chip-swatch");
      const bg = LINE_COLOURS[opt.label] || "#172033";
      swatch.style.background = bg;
      const name = el("span", "chip-name", opt.label);
      label.style.setProperty("--chip", bg);
      label.append(input, swatch, name);
      input.addEventListener("change", function () {
        if (spinning) {
          input.checked = !!checked[opt.id];
          return;
        }
        if (opt.kind === "all") {
          if (input.checked) {
            LINE_OPTIONS.forEach(function (other) {
              checked[other.id] = other.id === "ALL";
            });
          } else {
            checked.ALL = false;
          }
        } else {
          checked[opt.id] = input.checked;
          if (input.checked) checked.ALL = false;
        }
        syncChipChecks();
        updatePoolNote();
      });
      lineGrid.append(label);
    });
    setPickerEnabled(!spinning);
  }

  function syncChipChecks() {
    lineGrid.querySelectorAll("input[type=checkbox]").forEach(function (input) {
      input.checked = !!checked[input.value];
    });
  }

  function pickStation(pool) {
    const blocked = new Set(recent);
    let choices = pool.filter(function (station) { return !blocked.has(station.id); });
    if (!choices.length) {
      const last = recent[recent.length - 1];
      choices = pool.filter(function (station) { return station.id !== last; });
    }
    if (!choices.length) choices = pool.slice();
    const choice = choices[Math.floor(Math.random() * choices.length)];
    recent.push(choice.id);
    if (recent.length > 8) recent.shift();
    return choice;
  }

  function pickChoices(correct, pool) {
    const poolIds = new Set(pool.map(function (s) { return s.id; }));
    let outside = stations.filter(function (s) {
      return s.id !== correct.id && !poolIds.has(s.id);
    });
    let inside = pool.filter(function (s) { return s.id !== correct.id; });
    outside = shuffle(outside);
    inside = shuffle(inside);
    const distractors = [];
    while (distractors.length < 2 && outside.length) distractors.push(outside.shift());
    while (distractors.length < 2 && inside.length) distractors.push(inside.shift());
    return shuffle([correct].concat(distractors));
  }

  function showIdle() {
    phase = "idle";
    answered = false;
    current = null;
    clear(play);
    play.append(
      el("h2", null, "準備好未？"),
      el("p", "prompt", "剔好分類之後，撳下面個大掣。轉完見到相，再由三個角色名入面揀答案。")
    );
    ticker.textContent = "準備好未？";
    hub.textContent = "WWE";
    go.textContent = "開始";
    setPickerEnabled(true);
    updatePoolNote();
  }

  function spinWheel() {
    const turns = 5 + Math.floor(Math.random() * 3);
    const end = turns * 360 + Math.floor(Math.random() * 360);
    wheel.classList.remove("spinning");
    wheel.style.transform = "none";
    void wheel.offsetWidth;
    if (reduceMotion) return Promise.resolve();
    return new Promise(function (resolve) {
      const done = function () {
        wheel.removeEventListener("animationend", done);
        resolve();
      };
      wheel.addEventListener("animationend", done);
      wheel.style.setProperty("--end", end + "deg");
      wheel.classList.add("spinning");
      window.setTimeout(resolve, 5200);
    });
  }

  function runTicker(answerName, pool) {
    const names = pool.map(function (station) { return station.name; }).filter(function (name) {
      return name !== answerName;
    });
    for (let i = names.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const swap = names[i];
      names[i] = names[j];
      names[j] = swap;
    }
    if (reduceMotion) {
      ticker.textContent = "？";
      hub.textContent = "？";
      return Promise.resolve();
    }
    return new Promise(function (resolve) {
      let i = 0;
      let elapsed = 0;
      const step = function () {
        ticker.textContent = names.length ? names[i % names.length] : "？";
        hub.textContent = "轉";
        i += 1;
        const wait = Math.min(340, 70 * Math.pow(1.08, i));
        elapsed += wait;
        if (elapsed > 4400) {
          ticker.textContent = "？";
          hub.textContent = "？";
          resolve();
          return;
        }
        window.setTimeout(step, wait);
      };
      step();
    });
  }

  function fallbackTile(station, revealed) {
    const tile = el("div", "fallback");
    tile.style.background = station.colour;
    tile.style.color = textOn(station.colour);
    tile.append(
      el("p", "fallback-kicker", "未有相片"),
      el("p", "fallback-q", revealed ? station.name : "估下係邊個？")
    );
    return tile;
  }

  function lineColour(line) {
    return LINE_COLOURS[line] || "#172033";
  }

  function creditLine(credit) {
    const p = el("p", "credit");
    p.append(document.createTextNode("相片來源：" + credit.author + " · "));
    if (credit.licenseUrl) {
      const a = document.createElement("a");
      a.href = credit.licenseUrl;
      a.textContent = credit.license;
      p.append(a);
    } else {
      p.append(document.createTextNode(credit.license || ""));
    }
    if (credit.sourceUrl) {
      p.append(document.createTextNode(" · "));
      const src = document.createElement("a");
      src.href = credit.sourceUrl;
      src.textContent = "來源頁";
      p.append(src);
    }
    return p;
  }

  function appendPhoto(station, revealed) {
    if (station.image) {
      const img = document.createElement("img");
      img.className = "photo";
      img.src = station.image;
      var focal = (station.focalY != null ? station.focalY : 16);
      img.style.objectPosition = "center " + focal + "%";
      img.alt = revealed
        ? (station.name + (station.nameZh ? "（" + station.nameZh + "）" : ""))
        : "一張角色相片，答案未揭曉";
      img.addEventListener("error", function () {
        if (img.parentNode) img.replaceWith(fallbackTile(station, revealed));
      });
      play.append(img);
      return;
    }
    play.append(fallbackTile(station, revealed));
  }

  function appendRevealDetails(station) {
    const lines = el("div", "lines");
    station.lines.forEach(function (line) {
      const tag = el("span", "tag", line);
      const bg = lineColour(line);
      tag.style.background = bg;
      tag.style.color = textOn(bg);
      lines.append(tag);
    });
    play.append(lines);
    play.append(el("h2", null, station.name));
    if (station.nameZh) play.append(el("p", "en-name", station.nameZh));
    play.append(el("p", "explain", station.explain));
    if (station.image && station.credit) play.append(creditLine(station.credit));
    else if (!station.image) play.append(el("p", "credit", "今次用顏色卡，因為未找到可以放心用嘅相片。"));
  }

  function showGuess(station, pool) {
    phase = "guess";
    answered = false;
    clear(play);
    play.append(el("h2", null, "你估下係邊個？"));
    appendPhoto(station, false);
    play.append(el("p", "prompt", "睇完相，揀下面其中一個角色名。"));

    const choices = pickChoices(station, pool);
    const choiceBox = el("div", "choice-grid");
    choiceBox.setAttribute("role", "group");
    choiceBox.setAttribute("aria-label", "三個角色名答案");

    choices.forEach(function (option) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn";
      btn.textContent = option.name;
      btn.dataset.id = option.id;
      btn.addEventListener("click", function () {
        if (answered || phase !== "guess") return;
        answered = true;
        phase = "reveal";
        const buttons = choiceBox.querySelectorAll(".choice-btn");
        buttons.forEach(function (b) {
          b.disabled = true;
          if (b.dataset.id === station.id) b.classList.add("is-correct");
          if (b.dataset.id === option.id && option.id !== station.id) b.classList.add("is-wrong");
        });
        const result = el("p", "answer-result", option.id === station.id ? "答啱喇！" : "唔啱喎，正確係 " + station.name + "。");
        play.append(result);
        appendRevealDetails(station);
        ticker.textContent = station.name;
        hub.textContent = option.id === station.id ? "啱" : "中";
        go.textContent = "下一題";
        go.disabled = false;
        go.focus({ preventScroll: true });
      });
      choiceBox.append(btn);
    });

    play.append(choiceBox);
    go.textContent = "揀答案";
    go.disabled = true;
  }

  function startRound() {
    if (spinning) return;
    const pool = activePool();
    if (!pool.length) {
      updatePoolNote();
      return;
    }
    spinning = true;
    phase = "spin";
    answered = false;
    setPickerEnabled(false);
    current = pickStation(pool);
    go.disabled = true;
    go.textContent = "轉緊…";
    clear(play);
    play.append(el("h2", null, "輪盤轉緊…"));
    play.append(el("p", "prompt", "等佢停低，就會見到一張相。而家未講邊個。"));
    Promise.all([spinWheel(), runTicker(current.name, pool)]).then(function () {
      spinning = false;
      setPickerEnabled(true);
      ticker.textContent = "？";
      hub.textContent = "？";
      showGuess(current, pool);
    });
  }

  go.addEventListener("click", function () {
    if (spinning) return;
    if (go.textContent === "開始" || go.textContent === "下一題" || go.textContent === "再嚟一次") {
      if (phase === "reveal" || go.textContent === "下一題" || go.textContent === "再嚟一次") {
        // keep line selection; go straight into next spin
        startRound();
        return;
      }
      startRound();
    }
  });

  if (selectAllBtn) {
    selectAllBtn.addEventListener("click", function () {
      if (spinning) return;
      LINE_OPTIONS.forEach(function (opt) { checked[opt.id] = opt.id === "ALL"; });
      syncChipChecks();
      updatePoolNote();
    });
  }
  if (clearAllBtn) {
    clearAllBtn.addEventListener("click", function () {
      if (spinning) return;
      LINE_OPTIONS.forEach(function (opt) { checked[opt.id] = false; });
      syncChipChecks();
      updatePoolNote();
    });
  }

  renderLineGrid();
  showIdle();
})();
