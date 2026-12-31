// Do not intercept modified clicks or links opened in a new tab.
function internalLink(event) {
  const { defaultPrevented, button, ctrlKey, metaKey, shiftKey, altKey } = event;
  if (defaultPrevented || button !== 0 || ctrlKey || metaKey || shiftKey || altKey) return;
  return event.target.closest("a[data-page],a.lang");
}

export function preference(key) {
  try {
    return localStorage.getItem("recap-" + key);
  } catch {
    return null;
  }
}

export function savePreference(key, value) {
  try {
    localStorage.setItem("recap-" + key, value);
  } catch {
    // The current tab still works when storage is disabled.
  }
}

export function createNavigation({ document, history, location, RECAP_PAGES: pages }) {
  // History may contain a screen identifier and language, never the imported data.
  function write(page, lang, url, replace = false) {
    const method = replace ? "replaceState" : "pushState";
    history[method]({ page, lang }, "", location.protocol === "file:" ? null : url);
  }

  function metadata({ lang, guide, recap }) {
    if (!pages) return;
    const type = guide ? "guide" : "home";
    const info = pages[lang][type];
    const find = (selector) => document.querySelector(selector);
    document.title = info.title;
    find("link[rel=canonical]").href = info.url;
    find("meta[name=description]").content = info.description;
    find("meta[name=robots]").content = recap
      ? "noindex,follow"
      : "index,follow,max-image-preview:large";
    for (const code of ["ru", "en", "x-default"]) {
      find(`link[hreflang="${code}"]`).href = pages[code === "en" ? "en" : "ru"][type].url;
    }
    for (const [name, value] of Object.entries(info.tags)) {
      const attr = name.startsWith("og:") ? "property" : "name";
      find(`meta[${attr}="${name}"]`).content = value;
    }
    find('script[type="application/ld+json"]').textContent = JSON.stringify(info.schema);
  }

  return { link: internalLink, write, metadata };
}
