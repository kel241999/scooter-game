// Values are fixed at the start of a run. The proving ground keeps its own rules.
export const names = ["Easy", "Medium", "Hard"];
export const selection = (profile, mode) => {
  const index = profile[mode + "Difficulty"];
  return Number.isInteger(index) && names[index] ? index : 1;
};
const standard = {
  damage: 1, speed: 1, wind: 1, boss: 1, specials: 1, adds: 2,
  detection: 9, range: 0, reload: 1, miss: 1, burst: 3,
  count: 0, delay: 1, runners: .29, heal: 45, rise: 1.25
};
const story = [
  { damage: .78, speed: 1, wind: 1, boss: 1.15, specials: .95, adds: 1, detection: 10, range: 1, reload: .95, miss: 1.1 },
  { damage: 1.06, speed: 1.21, wind: .81, boss: 1.94, specials: .71, adds: 2, detection: 14, range: 5, reload: .78, miss: .8, burst: 4 },
  { damage: 1.28, speed: 1.35, wind: .72, boss: 2.35, specials: .60, adds: 3, detection: 17, range: 8, reload: .65, miss: .63, burst: 5 }
];
const outbreak = [
  { damage: .8, speed: 1, wind: 1, boss: 1.1, specials: 1, adds: 1, delay: 1.04, runners: .23, heal: 55 },
  { damage: .97, speed: 1.1, wind: .92, boss: 1.22, specials: .88, adds: 2, count: 1, delay: .92, runners: .30, heal: 45, rise: 1.15 },
  { damage: 1.38, speed: 1.4, wind: .73, boss: 2, specials: .62, adds: 3, count: 4, delay: .62, runners: .46, heal: 20, rise: .9 }
];
export function tuning(mode, level) {
  const table = mode === "story" ? story : mode === "outbreak" ? outbreak : [];
  return { ...standard, ...table[level] };
}
