(() => {
  const canvas = document.getElementById("game-canvas");
  if (!canvas) return;

  const context = canvas.getContext("2d", { alpha: false });
  const scoreElement = document.getElementById("game-score");
  const bestElement = document.getElementById("game-best");
  const phaseIcon = document.getElementById("game-phase-icon");
  const phaseLabel = document.getElementById("game-phase-label");
  const overlay = document.getElementById("game-overlay");
  const overlayKicker = document.getElementById("game-overlay-kicker");
  const overlayTitle = document.getElementById("game-overlay-title");
  const overlayText = document.getElementById("game-overlay-text");
  const startButton = document.getElementById("game-start");
  const claimButton = document.getElementById("game-claim");
  const tapHint = document.getElementById("game-tap-hint");
  const rewardFill = document.getElementById("reward-progress-fill");
  const rewardLabel = document.getElementById("reward-progress-label");
  const rewardSteps = [...document.querySelectorAll("[data-reward-step]")];
  const leaderboardElement = document.getElementById("leaderboard");
  const ownPlaceElement = document.getElementById("own-place");
  const leaderboardRefresh = document.getElementById("leaderboard-refresh");

  const WIDTH = 720;
  const HEIGHT = 420;
  const GROUND = 345;
  const GRAVITY = 2050;
  const JUMP_FORCE = -805;
  const BEST_KEY = "shamanchik-run-best-v1";
  const REWARDS = [
    { score: 50, key: "discount5", title: "Скидка 5%", botText: "скидка 5%" },
    { score: 150, key: "day1", title: "1 день подписки", botText: "1 день подписки" },
    { score: 300, key: "days3", title: "3 дня подписки", botText: "3 дня подписки" },
  ];
  const START_PHRASES = [
    "Сейчас наШАМАНим",
    "Беги быстрее блокировок",
    "Орёл подтвердил старт",
    "Катюша дала зелёный свет",
    "Шаман выходит в город",
  ];
  const LOSE_PHRASES = [
    "РКН оказался быстрее",
    "Орёл временно потерял маршрут",
    "Шаман устал, но не сдался",
    "Соединение пало смертью храбрых",
  ];
  const RECORD_PHRASES = [
    "Интернет снова работает как в легендах",
    "Орёл гордится тобой",
    "РКН такого не ожидал",
    "Ты обогнал блокировки",
  ];

  const assetSources = {
    day: "./game/day.webp",
    night: "./game/night.webp",
    runner1: "./game/sprites/runner-1.png",
    runner2: "./game/sprites/runner-2.png",
    jumper: "./game/sprites/jumper.png",
    totem: "./game/sprites/totem.png",
    crystal: "./game/sprites/crystal.png",
    rabbit: "./game/sprites/rabbit.png",
    bird: "./game/sprites/bird.png",
    rocket: "./game/sprites/rocket.png",
  };

  const assets = {};
  let assetLoadPromise = null;
  const player = { x: 78, y: GROUND - 112, width: 88, height: 112, velocityY: 0, grounded: true };
  const state = {
    mode: "idle",
    score: 0,
    displayedScore: 0,
    best: Number(localStorage.getItem(BEST_KEY)) || 0,
    speed: 315,
    elapsed: 0,
    worldTime: 0,
    lastFrame: performance.now(),
    nextObstacleIn: 1.15,
    obstacles: [],
    sparks: [],
    active: false,
    reward: null,
    frameId: 0,
  };

  function loadImage(source) {
    return new Promise((resolve) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = source;
    });
  }

  async function loadAssets() {
    await Promise.all(
      Object.entries(assetSources).map(async ([name, source]) => {
        assets[name] = await loadImage(source);
      }),
    );
  }

  function ensureAssets() {
    if (!assetLoadPromise) assetLoadPromise = loadAssets();
    return assetLoadPromise;
  }

  function padScore(value) {
    return String(Math.max(0, Math.floor(value))).padStart(4, "0");
  }

  function haptic(type = "soft") {
    window.ShamaApp?.haptic?.(type);
  }

  function notify(message) {
    window.ShamaApp?.notify?.(message);
  }

  function getUnlockedReward(score) {
    return [...REWARDS].reverse().find((reward) => score >= reward.score) || null;
  }

  function updateRewardProgress(score) {
    const clamped = Math.min(score, 300);
    rewardFill.style.width = `${(clamped / 300) * 100}%`;
    const next = REWARDS.find((reward) => score < reward.score);
    rewardLabel.textContent = next ? `${Math.floor(score)} / ${next.score}` : "Все награды открыты";
    rewardSteps.forEach((step) => {
      step.classList.toggle("is-unlocked", score >= Number(step.dataset.rewardStep));
    });
  }

  function resetRun() {
    state.score = 0;
    state.displayedScore = 0;
    state.speed = 315;
    state.elapsed = 0;
    state.nextObstacleIn = 1.15;
    state.obstacles = [];
    state.sparks = [];
    state.reward = null;
    player.y = GROUND - player.height;
    player.velocityY = 0;
    player.grounded = true;
    scoreElement.textContent = "0000";
    updateRewardProgress(0);
  }

  function startGame() {
    resetRun();
    state.mode = "running";
    overlay.classList.add("game-overlay--hidden");
    tapHint.classList.remove("game-tap-hint--hidden");
    claimButton.hidden = true;
    tapHint.textContent = START_PHRASES[Math.floor(Math.random() * START_PHRASES.length)];
    canvas.focus({ preventScroll: true });
    haptic("medium");
  }

  function jump() {
    if (state.mode !== "running" || !player.grounded) return;
    player.velocityY = JUMP_FORCE;
    player.grounded = false;
    tapHint.classList.add("game-tap-hint--hidden");
    haptic("light");
    for (let index = 0; index < 7; index += 1) {
      state.sparks.push({
        x: player.x + 18 + Math.random() * 34,
        y: GROUND - 8,
        velocityX: -45 - Math.random() * 80,
        velocityY: -30 - Math.random() * 90,
        life: .45 + Math.random() * .25,
      });
    }
  }

  function obstacleDefinition() {
    const roll = Math.random();
    if (roll < .34) return { kind: "crystal", width: 74, height: 66, y: GROUND - 66, inset: 10 };
    if (roll < .61) return { kind: "totem", width: 50, height: 124, y: GROUND - 124, inset: 8 };
    if (roll < .82) return { kind: "rabbit", width: 78, height: 56, y: GROUND - 56, inset: 9 };
    return { kind: "bird", width: 78, height: 50, y: GROUND - 72, inset: 9 };
  }

  function spawnObstacle() {
    const definition = obstacleDefinition();
    state.obstacles.push({ ...definition, x: WIDTH + 35, passed: false, bob: Math.random() * Math.PI * 2 });
    const pace = Math.max(.69, 1.24 - (state.speed - 315) / 900);
    state.nextObstacleIn = pace + Math.random() * .55;
  }

  function intersects(playerBox, obstacleBox) {
    return (
      playerBox.x < obstacleBox.x + obstacleBox.width &&
      playerBox.x + playerBox.width > obstacleBox.x &&
      playerBox.y < obstacleBox.y + obstacleBox.height &&
      playerBox.y + playerBox.height > obstacleBox.y
    );
  }

  function checkCollision(obstacle) {
    const playerBox = {
      x: player.x + 18,
      y: player.y + 15,
      width: player.width - 34,
      height: player.height - 22,
    };
    const inset = obstacle.inset;
    const obstacleBox = {
      x: obstacle.x + inset,
      y: obstacle.y + inset,
      width: obstacle.width - inset * 2,
      height: obstacle.height - inset * 1.4,
    };
    return intersects(playerBox, obstacleBox);
  }

  function endGame() {
    state.mode = "over";
    state.score = Math.floor(state.score);
    const isRecord = state.score > state.best;
    if (isRecord) {
      state.best = state.score;
      localStorage.setItem(BEST_KEY, String(state.best));
    }
    state.reward = getUnlockedReward(state.score);
    bestElement.textContent = padScore(state.best);
    overlayKicker.textContent = isRecord ? "НОВЫЙ РЕКОРД" : "ЗАБЕГ ЗАВЕРШЁН";
    overlayTitle.textContent = `${state.score} очков`;
    const phrasePool = isRecord ? RECORD_PHRASES : LOSE_PHRASES;
    const gamePhrase = phrasePool[Math.floor(Math.random() * phrasePool.length)];
    overlayText.textContent = state.reward
      ? `${gamePhrase}. Открыта награда «${state.reward.title}».`
      : `${gamePhrase}. До первой награды осталось ${Math.max(0, 50 - state.score)} очков.`;
    startButton.textContent = "Ещё раз";
    claimButton.hidden = !state.reward || localStorage.getItem(`shaman-claimed-${state.reward.key}`) === "true";
    overlay.classList.remove("game-overlay--hidden");
    tapHint.classList.add("game-tap-hint--hidden");
    window.ShamaApp?.telegram?.HapticFeedback?.notificationOccurred?.(isRecord ? "success" : "error");
    submitScore(state.score);
  }

  function leaderboardAvatar(user) {
    const avatar = document.createElement("span");
    avatar.className = "leaderboard__avatar";
    avatar.textContent = (user.full_name?.trim()?.[0] || "Ш").toUpperCase();
    if (user.photo_url) {
      avatar.style.backgroundImage = `url("${String(user.photo_url).replace(/["\\]/g, "")}")`;
      avatar.textContent = "";
    }
    return avatar;
  }

  function renderLeaderboard(data) {
    if (!leaderboardElement || !data) return;
    leaderboardElement.replaceChildren();
    if (!data.items?.length) {
      const empty = document.createElement("li");
      empty.className = "empty-state";
      empty.textContent = "Рейтинг пока пуст. Станьте первым.";
      leaderboardElement.append(empty);
    } else {
      data.items.forEach((user) => {
        const item = document.createElement("li");
        const name = document.createElement("span");
        const score = document.createElement("strong");
        name.className = "leaderboard__name";
        score.className = "leaderboard__score";
        name.textContent = user.full_name;
        score.textContent = Number(user.best_score).toLocaleString("ru-RU");
        item.append(leaderboardAvatar(user), name, score);
        leaderboardElement.append(item);
      });
    }
    ownPlaceElement.textContent = data.own_place
      ? `Ваш результат: ${data.own_place} место — ${Number(data.own_best_score).toLocaleString("ru-RU")} очков`
      : "Ваш результат появится после заезда.";
  }

  async function loadLeaderboard() {
    if (!window.ShamaApp?.apiBase) return;
    try {
      renderLeaderboard(await window.ShamaApp.api("/api/v1/game/leaderboard"));
    } catch {
      ownPlaceElement.textContent = "Рейтинг обновится после подключения сервера.";
    }
  }

  async function submitScore(score) {
    if (!window.ShamaApp?.apiBase) return;
    try {
      const data = await window.ShamaApp.api("/api/v1/game/scores", {
        method: "POST",
        body: JSON.stringify({ score }),
      });
      renderLeaderboard(data);
    } catch {
      notify("Результат сохранится после подключения сервера");
    }
  }

  function claimReward() {
    if (!state.reward) return;
    const telegram = window.ShamaApp?.telegram;
    const payload = {
      action: "game_reward",
      score: state.score,
      best: state.best,
      reward: state.reward.key,
    };
    try {
      if (!telegram?.initData) throw new Error("not-in-telegram");
      telegram.sendData(JSON.stringify(payload));
      localStorage.setItem(`shaman-claimed-${state.reward.key}`, "true");
      claimButton.hidden = true;
      notify(`Результат отправлен. Награда: ${state.reward.botText}`);
      telegram.HapticFeedback?.notificationOccurred?.("success");
    } catch {
      notify("Откройте игру внутри Telegram, чтобы получить награду");
    }
  }

  function update(delta) {
    if (state.mode !== "running") return;
    state.elapsed += delta;
    state.speed = Math.min(620, 315 + state.elapsed * 7.4);
    state.score += state.speed * delta * .0185;
    state.displayedScore = Math.floor(state.score);
    scoreElement.textContent = padScore(state.displayedScore);
    updateRewardProgress(state.displayedScore);

    player.velocityY += GRAVITY * delta;
    player.y += player.velocityY * delta;
    if (player.y >= GROUND - player.height) {
      player.y = GROUND - player.height;
      player.velocityY = 0;
      player.grounded = true;
    }

    state.nextObstacleIn -= delta;
    if (state.nextObstacleIn <= 0) spawnObstacle();

    for (const obstacle of state.obstacles) {
      obstacle.x -= state.speed * delta;
      obstacle.bob += delta * 5;
      if (!obstacle.passed && obstacle.x + obstacle.width < player.x) {
        obstacle.passed = true;
        state.score += 5;
      }
      if (checkCollision(obstacle)) {
        endGame();
        return;
      }
    }
    state.obstacles = state.obstacles.filter((obstacle) => obstacle.x + obstacle.width > -40);

    for (const spark of state.sparks) {
      spark.life -= delta;
      spark.x += spark.velocityX * delta;
      spark.y += spark.velocityY * delta;
      spark.velocityY += 260 * delta;
    }
    state.sparks = state.sparks.filter((spark) => spark.life > 0);
  }

  function drawCover(image) {
    if (!image) {
      context.fillStyle = "#55b9ef";
      context.fillRect(0, 0, WIDTH, HEIGHT);
      return;
    }
    const scale = Math.max(WIDTH / image.width, HEIGHT / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.drawImage(image, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height);
  }

  function nightOpacity(time) {
    const progress = (time % 30) / 30;
    if (progress < .18) return 0;
    if (progress < .36) return (progress - .18) / .18;
    if (progress < .66) return 1;
    if (progress < .84) return 1 - (progress - .66) / .18;
    return 0;
  }

  function updatePhase(opacity) {
    if (opacity < .16) {
      phaseIcon.textContent = "☀";
      phaseLabel.textContent = "День";
    } else if (opacity < .78) {
      phaseIcon.textContent = "◐";
      phaseLabel.textContent = (state.worldTime % 30) < 15 ? "Закат" : "Рассвет";
    } else {
      phaseIcon.textContent = "☾";
      phaseLabel.textContent = "Ночь";
    }
  }

  function drawBackground() {
    drawCover(assets.day);
    const opacity = nightOpacity(state.worldTime);
    if (assets.night && opacity > 0) {
      context.save();
      context.globalAlpha = opacity;
      drawCover(assets.night);
      context.restore();
    }
    updatePhase(opacity);

    if (assets.rocket) {
      const rocketX = ((state.worldTime * 44) % (WIDTH + 260)) - 210;
      const rocketY = 78 + Math.sin(state.worldTime * .8) * 8;
      context.save();
      context.globalAlpha = .82 - opacity * .25;
      context.drawImage(assets.rocket, rocketX, rocketY, 112, 58);
      context.restore();
    }

    const shade = context.createLinearGradient(0, 280, 0, HEIGHT);
    shade.addColorStop(0, "rgba(5,8,10,0)");
    shade.addColorStop(1, `rgba(5,7,10,${.14 + opacity * .18})`);
    context.fillStyle = shade;
    context.fillRect(0, 280, WIDTH, HEIGHT - 280);
  }

  function drawPlayer() {
    context.save();
    context.globalAlpha = .24;
    context.fillStyle = "#101010";
    context.beginPath();
    context.ellipse(player.x + player.width / 2, GROUND + 4, player.width * .4, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();

    const runningFrame = Math.floor(state.elapsed * 9) % 2 === 0 ? assets.runner1 : assets.runner2;
    const image = player.grounded ? runningFrame : assets.jumper;
    if (image) context.drawImage(image, player.x, player.y, player.width, player.height);
    else {
      context.fillStyle = "#f47a24";
      context.fillRect(player.x, player.y, player.width, player.height);
    }
  }

  function drawObstacles() {
    for (const obstacle of state.obstacles) {
      const image = assets[obstacle.kind];
      const y = obstacle.kind === "bird" ? obstacle.y + Math.sin(obstacle.bob) * 5 : obstacle.y;
      if (image) context.drawImage(image, obstacle.x, y, obstacle.width, obstacle.height);
      else {
        context.fillStyle = "#ed7424";
        context.fillRect(obstacle.x, y, obstacle.width, obstacle.height);
      }
    }
  }

  function drawSparks() {
    for (const spark of state.sparks) {
      context.save();
      context.globalAlpha = Math.min(1, spark.life * 2);
      context.fillStyle = "#ff9a36";
      context.beginPath();
      context.arc(spark.x, spark.y, 2.5, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  }

  function draw() {
    drawBackground();
    drawObstacles();
    drawSparks();
    drawPlayer();
  }

  function frame(now) {
    if (!state.active) {
      state.frameId = 0;
      return;
    }
    const delta = Math.min(.034, Math.max(0, (now - state.lastFrame) / 1000));
    state.lastFrame = now;
    state.worldTime += delta;
    update(delta);
    draw();
    state.frameId = requestAnimationFrame(frame);
  }

  function activateGame(active) {
    state.active = active;
    if (!active) {
      if (state.frameId) cancelAnimationFrame(state.frameId);
      state.frameId = 0;
      return;
    }
    ensureAssets().then(() => {
      if (!state.active) return;
      state.lastFrame = performance.now();
      draw();
      if (!state.frameId) state.frameId = requestAnimationFrame(frame);
    });
    loadLeaderboard();
  }

  startButton.addEventListener("click", (event) => {
    event.stopPropagation();
    startGame();
  });
  claimButton.addEventListener("click", (event) => {
    event.stopPropagation();
    claimReward();
  });
  leaderboardRefresh?.addEventListener("click", loadLeaderboard);
  canvas.addEventListener("pointerdown", () => {
    if (state.mode === "running") jump();
    else startGame();
  });
  window.addEventListener("keydown", (event) => {
    if ((event.code === "Space" || event.code === "ArrowUp") && state.active) {
      event.preventDefault();
      if (state.mode === "running") jump();
      else startGame();
    }
  });
  window.addEventListener("shaman:route", (event) => activateGame(event.detail.route === "game"));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.mode === "running") endGame();
  });

  bestElement.textContent = padScore(state.best);
  updateRewardProgress(state.best);
})();
