// Approximate I-10 approach and I-15 centerline. For ordering only, never routing.
const line = [
  [34.04, -118.25, "Los Angeles"],
  [34.055, -118.16],
  [34.071, -118.07, "El Monte"],
  [34.071, -117.93, "West Covina"],
  [34.072, -117.78, "Pomona"],
  [34.066, -117.64, "Ontario"],
  [34.067, -117.545],
  [34.125, -117.51, "Rancho Cucamonga"],
  [34.18, -117.44, "Fontana"],
  [34.21, -117.41],
  [34.24, -117.43, "Cajon Pass"],
  [34.314, -117.48],
  [34.36, -117.435],
  [34.43, -117.378, "Hesperia"],
  [34.53, -117.316, "Victorville"],
  [34.595, -117.257],
  [34.65, -117.216],
  [34.7, -117.205, "Wild Wash"],
  [34.755, -117.164],
  [34.81, -117.098],
  [34.852, -117.085, "Lenwood"],
  [34.886, -117.055],
  [34.887, -117.015, "Barstow"],
  [34.907, -116.971],
  [34.91, -116.84, "Yermo"],
  [34.918, -116.77],
  [34.965, -116.645, "Harvard Road"],
  [35.011, -116.53],
  [35.068, -116.416, "Afton Road"],
  [35.104, -116.26],
  [35.195, -116.14],
  [35.264, -116.075, "Baker"],
  [35.374, -115.892, "Halloran Summit"],
  [35.403, -115.79],
  [35.435, -115.701, "Valley Wells"],
  [35.469, -115.53, "Mountain Pass"],
  [35.477, -115.45],
  [35.54, -115.42],
  [35.609, -115.39, "Primm"],
  [35.779, -115.329, "Jean"],
  [35.938, -115.217, "Sloan"],
  [36.007, -115.18, "South Las Vegas"],
  [36.113, -115.181, "Las Vegas Strip"],
  [36.176, -115.151, "Downtown Las Vegas"],
] as [number, number, string?][];
export type Mode = "north" | "south" | "vegas";
export type Point = { latitude: number; longitude: number };
export type Lead = Point & {
  source: string;
  name: string;
  type: string;
  address: string;
  hours?: string;
  restriction?: string;
  direction?: "north" | "south";
};
export function miles(a: Point, b: Point) {
  return Math.hypot(
    (a.latitude - b.latitude) * 69,
    (a.longitude - b.longitude) * 56.5,
  );
}
let total = 0;
const path = line.map(([latitude, longitude, label], i) => {
  if (i)
    total += miles(
      { latitude, longitude },
      { latitude: line[i - 1][0], longitude: line[i - 1][1] },
    );
  return { latitude, longitude, label, at: total };
});
export const towns = path.filter((p) => p.label);
export function project(point: Point) {
  let offset = Infinity,
    at = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      len = b.at - a.at;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((point.latitude - a.latitude) * (b.latitude - a.latitude) * 69 ** 2 +
          (point.longitude - a.longitude) *
            (b.longitude - a.longitude) *
            56.5 ** 2) /
          (len * len),
      ),
    );
    const d = miles(point, {
      latitude: a.latitude + t * (b.latitude - a.latitude),
      longitude: a.longitude + t * (b.longitude - a.longitude),
    });
    if (d < offset) {
      offset = d;
      at = a.at + t * len;
    }
  }
  return {
    offset,
    at,
    town: towns.reduce((a, b) =>
      Math.abs(a.at - at) < Math.abs(b.at - at) ? a : b,
    ).label,
  };
}
export function valley(p: Point) {
  return (
    p.latitude >= 35.93 &&
    p.latitude <= 36.35 &&
    p.longitude >= -115.4 &&
    p.longitude <= -114.93
  );
}
export function ordered<T extends Point & { direction?: string }>(
  points: T[],
  mode: Mode,
  origin: Point,
  startingArea = false,
) {
  const start = project(origin).at;
  return points
    .flatMap((p) => {
      if (mode === "vegas")
        return valley(p)
          ? [{ p, distance: miles(p, origin), town: "Las Vegas Valley" }]
          : [];
      const { at, offset, town } = project(p);
      const delta = (at - start) * (mode === "north" ? 1 : -1);
      if (
        offset > 2 ||
        delta < (startingArea ? -1.5 : 0) ||
        (p.direction && p.direction !== mode)
      )
        return [];
      return [{ p, distance: Math.max(0, delta), town: town! }];
    })
    .sort(
      (a, b) =>
        a.distance - b.distance || miles(a.p, origin) - miles(b.p, origin),
    );
}

// Compare two voluntary fixes only. Small changes can be GPS noise.
export function tripDirection(a: Point & {accuracy:number}, b: Point & {accuracy:number}) {
  const start = project(a), end = project(b);
  if (start.offset > 3 || end.offset > 3 ||
      !Number.isFinite(a.accuracy + b.accuracy) ||
      Math.abs(end.at-start.at) < Math.max(1,(a.accuracy+b.accuracy)/1000)) return;
  return end.at > start.at ? "north" : "south";
}
