const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

// All text supplied by Twitch or an archive must be escaped before interpolation.
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
}

export const external = 'target="_blank" rel="noopener noreferrer"';

const paths = {
  play: '<path d="M6 4v16l13-8Z" fill="currentColor"/>',
  external: '<path d="M5 19 19 5M6 5h13v13"/>',
  eye:
    '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/>' + '<circle cx="12" cy="12" r="3"/>',
  live:
    '<circle cx="12" cy="12" r="2" fill="currentColor"/>' +
    '<path d="M7.8 7.8a6 6 0 0 0 0 8.4m8.4 0a6 6 0 0 0 0-8.4' +
    'M5 5a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
  print: '<path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17.5 11.5h.5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M3 16v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/>' +
    '<path d="M7.5 3v4m9-4v4M3 10h18m-13 5h1m4 0h1"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  next: '<path d="m9 6 6 6-6 6"/>',
  close: '<path d="m5 5 14 14m0-14L5 19"/>',
  clock: '<circle cx="12" cy="12" r="9"/>' + '<path d="M12 6.7V12l3.5 2"/>',
  chat:
    '<path d="M5 3.5h14A2.5 2.5 0 0 1 21.5 6v10A2.5 2.5 0 0 1 19 18.5h-7' +
    'L7 22v-3.5H5A2.5 2.5 0 0 1 2.5 16V6A2.5 2.5 0 0 1 5 3.5Z"/>' +
    '<path d="M8 9h8m-8 4h5"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.5"/>' + '<path d="m16 16 5 5"/>',
  back: '<path d="M4 12h16M4 12l7 7M4 12l7-7"/>',
  lock:
    '<rect x="5" y="10" width="14" height="11" rx="2"/>' +
    '<path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
};

export function icon(name) {
  return `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"
    >${paths[name]}</svg>`;
}

export function label(text, symbol) {
  return `<h2 class="label">${symbol ? icon(symbol) : ""}${text}</h2>`;
}

export function prop(name, className = name) {
  return `<img draggable="false" alt="" class="prop ${className}" data-art="${name}">`;
}

export function star(className) {
  return `<svg class="shine ${className}" aria-hidden="true" viewBox="0 0 100 100">
    <path d="M50 0Q52 47 100 50Q53 53 50 100Q47 53 0 50Q47 47 50 0Z" fill="white"/>
  </svg>`;
}

export function stage() {
  const stars = [..."abcdefgh"].map(star).join("");
  return `<div class="stage" aria-hidden="true">${prop("dice")}${prop("controller")}${stars}</div>`;
}
