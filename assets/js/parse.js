// Public archive and statistics API shared by the browser and Node tests.
export { parseZip } from "./stats/archive.js";
export { emoteUrl, extractEmoteIds, prepareChatRows } from "./stats/chat.js";
export {
  addDays,
  dateKey,
  detectRange,
  detectWindow,
  diffDays,
  isDateKey,
  officialWindowFor,
} from "./stats/dates.js";
export { computeRecap } from "./stats/recap.js";
export { titleCaseGame } from "./stats/watch.js";
