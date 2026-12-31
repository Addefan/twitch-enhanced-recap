import { addDays, diffDays, officialWindowFor } from "./parse.js";

// Fictional activity only. Public channel names are used for Twitch links and artwork.
export function createRecapSample() {
  const games = {
    buster: "Counter-Strike",
    KaiCenat: "Just Chatting",
    Nix: "Dota 2",
    shroud: "Escape from Tarkov",
    pokimane: "VALORANT",
    bratishkinOFF: "Minecraft",
    xQc: "Grand Theft Auto V",
    ibai: "Sports",
    Recrent: "PUBG: BATTLEGROUNDS",
    Quackity: "Minecraft",
    SilverName: "Hearthstone",
    tarik: "VALORANT",
    Ninja: "Fortnite",
    Stray228: "Dota 2",
    Rubius: "Minecraft",
    CaseOh_: "Just Chatting",
    s1mple: "Counter-Strike",
    Gaules: "Counter-Strike",
    TheGrefg: "Fortnite",
    LIRIK: "Grand Theft Auto V",
    Caedrel: "League of Legends",
    sodapoppin: "World of Warcraft",
    PGL: "Counter-Strike",
    ESL_DOTA2: "Dota 2",
    chess: "Chess",
    GamesDoneQuick: "Super Mario 64",
  };
  const favorites = [
    ["shroud", "Ninja", "pokimane", "SilverName", "buster"],
    ["bratishkinOFF", "xQc", "Stray228", "ibai", "KaiCenat"],
    ["buster", "KaiCenat", "Nix", "pokimane", "bratishkinOFF"],
  ];
  const channels = Object.keys(games);
  const broadcastGames = [
    "Minecraft",
    "Just Chatting",
    "Counter-Strike",
    "VALORANT",
    "GeoGuessr",
    "Chess",
  ];
  const emotes = [
    ["PopNemo", "emotesv2_5d523adb8bbb4786821cd7091e47da21"],
    ["LUL", "425618"],
    ["Kappa", "25"],
    ["PogChamp", "305954156"],
    ["SeemsGood", "64138"],
    ["NotLikeThis", "58765"],
    ["Kreygasm", "41"],
    ["HeyGuys", "30259"],
    ["4Head", "68856"],
    ["ResidentSleeper", "245"],
  ];
  const data = {
    metadata: { Username: "justinfan12345" },
    minuteWatched: [],
    chatMessages: [],
    minuteBroadcast: [],
    videoPlay: broadcastGames.map((game) => ({ game })),
    names: Object.fromEntries([...channels, "ESL_CSGO"].map((name) => [name.toLowerCase(), name])),
  };

  // Stable across languages, time zones and reloads. The regular calculator
  // handles the date boundaries, emote counts, sessions and local chat clock.
  let seed = 20261031;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const pick = (list) => list[Math.floor(random() * list.length)];
  const pad = (n) => String(n).padStart(2, "0");
  function chat(day, channel, minute) {
    const [body, id] = emotes[Math.floor(random() ** 2 * emotes.length)];
    const tagged = random() < 0.38;
    data.chatMessages.push({
      time_utc: day + "T" + pad(Math.floor(minute / 60)) + ":" + pad(minute % 60) + ":00Z",
      channel,
      body: tagged ? body : "GG",
      filtered_tags: tagged ? "emotes=" + id + ":0-" + (body.length - 1) : "",
    });
  }
  favorites.forEach((top, index) => {
    const { start, end } = officialWindowFor(2024 + index);
    const length = diffDays(start, end) + 1;
    const frequent = top.flatMap((name, i) => Array(6 - i).fill(name));
    for (let i = 0; i < length; i++) {
      const day = addDays(start, i);
      const weekend = [0, 6].includes(new Date(day + "T00:00:00Z").getUTCDay());
      const event = i >= 76 && i < 92;
      const season = 1 + 0.32 * Math.cos(i / 25 + index);
      if (i % 5 === 1 || (weekend && random() < 0.31)) {
        const minutes = 80 + Math.floor(random() * 222);
        const game = pick(broadcastGames);
        // Cumulative counters, with a second session on some days.
        data.minuteBroadcast.push({ time: day + " 15:00:00", game, minutes_broadcast: minutes });
        if (random() < 0.12) {
          data.minuteBroadcast.push({
            time: day + " 22:30:00",
            game: "Just Chatting",
            minutes_broadcast: 55,
          });
        }
      }
      if (!event && i !== 0 && i !== length - 1 && random() < (weekend ? 0.04 : 0.15)) continue;
      const sessions = 1 + Math.floor(random() * 2) + (weekend ? 1 : 0);
      for (let j = 0; j < sessions; j++) {
        const channel = event && !j ? top[0] : random() < 0.73 ? pick(frequent) : pick(channels);
        const vod = j > 0 && random() < 0.32;
        const minutes = Math.round((20 + random() * 150) * season * (vod ? 0.5 : 1));
        data.minuteWatched.push({
          day,
          channel_name: channel,
          game_name: random() < 0.82 ? games[channel] : "Just Chatting",
          content_mode: vod ? "vod" : "live",
          minutes_watched_unadjusted: minutes,
          platform: "web",
        });
        if (vod) continue;
        const begin = (j === 0 ? 16 : j === 1 ? 12 : 7) * 60 + Math.floor(random() * 215);
        const count = Math.floor(minutes * random() * (channel === top[1] ? 0.55 : 0.26));
        for (let k = 0; k < count; k++) chat(day, channel, begin + Math.floor(random() * minutes));
      }
      if (i % 27 === 0) chat(day, "ESL_CSGO", 980);
    }
  });
  return data;
}
