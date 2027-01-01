// Only public routes and these fixed events can reach the counter.
const goals = [
  "demo_open",
  "archive_loaded",
  "archive_error",
  "png_download",
  "print_open",
  "viewer_tab",
  "streamer_tab",
  "theme_change",
  "language_change",
  "export_guide",
];

function source(referrer) {
  try {
    const url = new URL(referrer);
    if (/^https?:$/.test(url.protocol)) return url.origin + "/";
  } catch {
    // Direct visits have no referrer.
  }
  return "";
}

export function createAnalytics(win, id, preference) {
  const { document, location } = win;
  if (location.origin !== "https://twitch.addefan.ru") return null;

  let choice = preference;
  let referer = source(document.referrer);
  let status = "idle";
  let started = false;

  // Use the tag's command queue while it loads. Opting out also cancels pending hits.
  function queue() {
    queue.a.push(arguments);
  }
  queue.a = [];

  function send(method, ...args) {
    try {
      win.ym(id, method, ...args);
    } catch {
      // An unavailable or blocked counter must never interrupt the recap.
    }
  }

  function start(url) {
    if (status === "idle") {
      status = "loading";
      queue.l = Date.now();
      win.ym = queue;
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://mc.yandex.ru/metrika/tag.js?id=" + id;
      script.onload = () => {
        status = "loaded";
      };
      script.onerror = () => {
        status = "failed";
        started = false;
        queue.a.length = 0;
        win.ym = () => {};
        script.remove();
      };
      document.head.append(script);
    }
    started = true;
    send("init", {
      url,
      referrer: referer,
      defer: true,
      sendTitle: false,
      webvisor: false,
      clickmap: false,
      trackLinks: false,
      trackHash: false,
      accurateTrackBounce: false,
      disableYtm: true,
    });
  }

  function page(name, lang) {
    if (choice === "off" || status === "failed") return;
    const home = location.origin + (lang === "en" ? "/en/" : "/");
    const url = home + (name === "guide" ? "guide/" : name === "demo" ? "?demo=1" : "");
    if (!started) start(url);
    // Archive history entries have private IDs. Never report them as page views.
    if (!["home", "guide", "demo"].includes(name)) return;
    send("hit", url, { referer });
    referer = url;
  }

  function goal(name) {
    if (started && goals.includes(name)) send("reachGoal", name);
  }

  function configure(value, currentPage, lang) {
    choice = value;
    if (choice === "off") {
      if (started && status === "loaded") send("destruct");
      if (status !== "loaded") queue.a.length = 0;
      started = false;
    } else if (choice === "on" && !started) {
      if (status === "failed") status = "idle";
      page(currentPage, lang);
    }
  }

  return {
    page,
    goal,
    configure,
    get enabled() {
      return choice !== "off";
    },
    get showNotice() {
      return !choice;
    },
  };
}
