const shamanchikHost = window.location.hostname;

window.SHAMANCHIK_CONFIG = window.SHAMANCHIK_CONFIG || {
  apiBase:
    shamanchikHost === "shamanchikk.ru" || shamanchikHost.endsWith(".shamanchikk.ru")
      ? "https://shamanchikk.ru"
      : "",
};
