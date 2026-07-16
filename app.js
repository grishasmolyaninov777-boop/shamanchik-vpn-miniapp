(() => {
  const telegram = window.Telegram?.WebApp;
  const pages = [...document.querySelectorAll("[data-page]")];
  const routeButtons = [...document.querySelectorAll("[data-route]")];
  const navButtons = [...document.querySelectorAll(".bottom-nav [data-route]")];
  const toast = document.getElementById("toast");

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

  function buy(tariff) {
    haptic("medium");
    if (telegram?.initData) {
      telegram.sendData(JSON.stringify({ action: "buy", tariff }));
      notify("Счёт отправлен в чат с ботом");
      return;
    }
    notify("Откройте Mini App внутри Telegram для оплаты");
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
  document.querySelectorAll("[data-buy]").forEach((button) => button.addEventListener("click", () => buy(button.dataset.buy)));
  document.getElementById("connect-device").addEventListener("click", openBot);

  window.ShamaApp = { notify, haptic, navigate, telegram };
  initTelegram();
})()
