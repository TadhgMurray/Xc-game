// Pictures baked for a race that the next race can use again when it is on the same course,
// in the same style, at the same size: the sky, the tree lines, the ground tiles, the tree
// sprites and the backdrop. Only the most recently used are kept.
const keep = new Map();
const MAX = 24;

// the value kept under `key`, or make() it and keep it
export function cached(key, make) {
  let v = keep.get(key);
  if (v !== undefined) { keep.delete(key); keep.set(key, v); return v; } // now the most recent
  v = make();
  keep.set(key, v);
  while (keep.size > MAX) keep.delete(keep.keys().next().value);
  return v;
}

// a key for what a course's look depends on: its id, theme and weather
export const lookKey = (course) => `${course.id || course.name}|${course.weather}|${JSON.stringify(course.theme)}`;
