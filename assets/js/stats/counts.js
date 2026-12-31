export function normalizeKey(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

export function numberOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function increment(counts, key, amount = 1) {
  counts.set(key, (counts.get(key) || 0) + amount);
}

// Equal counts keep the first entry in insertion order.
export function topEntry(counts) {
  let key = "";
  let value = -1;
  for (const [candidate, count] of counts) {
    if (count > value) {
      key = candidate;
      value = count;
    }
  }
  return { key, value: Math.max(value, 0) };
}
