(() => {
  const telegram = window.Telegram?.WebApp;
  const pages = [...document.querySelectorAll("[data-page]")];
  const routeButtons = [...document.querySelectorAll("[data-route]")];
  const navButtons = [...document.querySelectorAll(".bottom-nav [data-route]")];
  const toast = document.getElementById("toast");
  const paymentSheet = document.getElementById("payment-sheet");
  const apiBase = String(window.SHAMANCHIK_CONFIG?.apiBase || "").replace(/\/$/, "");
  const phraseList = [
    "Сейчас наШАМАНим",
    "Шаман в городе",
    "Шаман на Wi‑Fi",
    "Связь как у президента",
    "Орёл на связи",
    "Интернет благословлён",
  ];
  const systemStatuses = [
    "Система в норме — РКН сегодня в хорошем настроении",
    "Сегодня без блокировок. Подозрительно, но приятно",
    "РКН пока не обижается",
    "Сервера работают, орёл наблюдает",
  ];
  let selectedPlan = null;

  function initTelegram() {
    if (!telegram) return;
    telegram.ready();
    telegram.expand();
    telegram.setHeaderColor?.("#0c0908");
    telegram.setBackgroundColor?.("#0c0908");
    telegram.disableVerticalSwipes?.();
  }

  function haptic(type = "soft") {
    telegram?.HapticFeedback?.impactOccurred?.(type);
  }

  function notify(message) {
    if (!toast) return;
    toast.querySelector("p").textContent = message;
    toast.classList.add("toast--visible");
    window.clearTimeout(notify.timeout);
    notify.timeout = window.setTimeout(() => toast.classList.remove("toast--visible"), 2200);
  }

  function navigate(route) {
    const nextPage = pages.find((page) => page.dataset.page === route);
    if (!nextPage) return;
    pages.forEach((page) => page.classList.toggle("page--active", page === nextPage));
    navButtons.forEach((button) => button.classList.toggle("nav-item--active", button.dataset.route === route));
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.dispatchEvent(new CustomEvent("shaman:route", { detail: { route } }));
    haptic();
  }

  async function api(path, options = {}) {
    if (!apiBase || !telegram?.initData) throw new Error("api-unavailable");
    const headers = new Headers(options.headers || {});
    headers.set("X-Telegram-Init-Data", telegram.initData);
    if (options.body) headers.set("Content-Type", "application/json");
    const response = await fetch(`${apiBase}${path}`, { ...options, headers });
    if (!response.ok) throw new Error(`api-${response.status}`);
    return response.status === 204 ? null : response.json();
  }

  function setUser(user) {
    const safeUser = user || {};
    const fullName = safeUser.full_name || [safeUser.first_name, safeUser.last_name].filter(Boolean).join(" ") || "Пользователь";
    const id = safeUser.telegram_id || safeUser.id || "—";
    document.getElementById("user-name").textContent = fullName;
    document.getElementById("user-id").textContent = `ID: ${id}`;
    const avatar = document.getElementById("user-avatar");
    const photo = safeUser.photo_url;
    avatar.textContent = (fullName.trim()[0] || "Ш").toUpperCase();
    if (photo) {
      avatar.style.backgroundImage = `url("${String(photo).replace(/["\\]/g, "")}")`;
      avatar.classList.add("user-card__avatar--photo");
    }
  }

  function renderSubscription(profile) {
    const subscription = profile?.subscription || {};
    const active = Boolean(subscription.active);
    const days = Number(subscription.days_left || 0);
    const title = document.getElementById("subscription-title");
    const dayBox = document.getElementById("subscription-days");
    const copy = document.getElementById("subscription-copy");
    const until = document.getElementById("subscription-until");
    const indicator = document.getElementById("subscription-indicator");
    const cta = document.getElementById("payment-cta-label");
    title.textContent = active ? "Активна" : "Не активна";
    dayBox.firstChild.textContent = String(days);
    copy.textContent = active ? "Связь как у президента 🇷🇺" : "Шаман готов, но без тарифа далеко не уедет.";
    until.textContent = active && subscription.expires_at
      ? `До ${new Date(subscription.expires_at).toLocaleDateString("ru-RU")}`
      : "Тариф не выбран";
    indicator.classList.toggle("is-inactive", !active);
    cta.textContent = active ? (days <= 5 ? "Продлить подписку" : "Продолжить свободу") : "Оформить подписку";
  }

  function renderDevices(profile, devices = []) {
    const limit = Number(profile?.subscription?.device_limit || 5);
    const list = document.getElementById("device-list");
    document.getElementById("device-count").textContent = `${devices.length} / ${limit}`;
    list.replaceChildren();
    if (!devices.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Подключённых устройств пока нет.";
      list.append(empty);
      return;
    }
    devices.forEach((device) => {
      const item = document.createElement("article");
      const name = document.createElement("strong");
      const meta = document.createElement("small");
      name.textContent = device.name;
      meta.textContent = `${device.platform || "устройство"} · ${new Date(device.last_seen_at).toLocaleDateString("ru-RU")}`;
      item.append(name, meta);
      list.append(item);
    });
  }

  async function loadProfile() {
    const telegramUser = telegram?.initDataUnsafe?.user;
    setUser(telegramUser);
    if (!apiBase || !telegram?.initData) return;
    try {
      const [profile, devices] = await Promise.all([api("/api/v1/me"), api("/api/v1/devices")]);
      setUser(profile);
      renderSubscription(profile);
      renderDevices(profile, devices);
    } catch {
      notify("Профиль обновится после подключения сервера");
    }
  }

  function openPayment(button) {
    selectedPlan = {
      tariff: button.dataset.buy,
      title: button.dataset.title,
      rubles: button.dataset.rubles,
      stars: button.dataset.stars,
    };
    document.getElementById("payment-title").textContent = `${selectedPlan.title} — ${Number(selectedPlan.rubles).toLocaleString("ru-RU")} ₽`;
    document.getElementById("payment-stars").textContent = "";
    paymentSheet.hidden = false;
    requestAnimationFrame(() => paymentSheet.classList.add("payment-sheet--visible"));
    haptic("medium");
  }

  function closePayment() {
    paymentSheet.classList.remove("payment-sheet--visible");
    window.setTimeout(() => { paymentSheet.hidden = true; }, 180);
  }

  function buy(method) {
    if (!selectedPlan) return;
    haptic("medium");
    if (method === "stars") {
      document.getElementById("payment-stars").textContent = `${selectedPlan.stars} ⭐`;
    }
    if (!telegram?.initData) {
      notify("Откройте Mini App внутри Telegram для оплаты");
      return;
    }
    telegram.sendData(JSON.stringify({ action: "buy", tariff: selectedPlan.tariff, payment_method: method }));
    notify(method === "stars" ? `К оплате: ${selectedPlan.stars} ⭐` : "Продолжите оплату в чате с ботом");
  }

  function openBot() {
    haptic();
    const url = "https://t.me/Shamanchik_VPN_bot?start=connect";
    if (telegram) telegram.openTelegramLink(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  }

  routeButtons.forEach((button) => {
    button.addEventListener("click", () => navigate(button.dataset.route));
    if (button.getAttribute("role") === "button") {
      button.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") navigate(button.dataset.route);
      });
    }
  });
  document.querySelectorAll("[data-buy]").forEach((button) => button.addEventListener("click", () => openPayment(button)));
  document.querySelectorAll("[data-payment]").forEach((button) => button.addEventListener("click", () => buy(button.dataset.payment)));
  document.getElementById("payment-close").addEventListener("click", closePayment);
  paymentSheet.addEventListener("click", (event) => { if (event.target === paymentSheet) closePayment(); });
  document.getElementById("connect-device").addEventListener("click", openBot);

  window.ShamaApp = { notify, haptic, navigate, telegram, api, apiBase };
  initTelegram();
  setUser(telegram?.initDataUnsafe?.user);
  renderSubscription(null);
  renderDevices(null);
  loadProfile();
  document.getElementById("concert-phrase").textContent = phraseList[Math.floor(Math.random() * phraseList.length)];
  document.getElementById("system-status-text").textContent = systemStatuses[Math.floor(Math.random() * systemStatuses.length)];
})();
