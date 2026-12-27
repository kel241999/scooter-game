export const guns = [
  {
    name: "Springfield 1861",
    desc: "Rifled musket",
    damage: 95,
    cap: 1,
    reload: 3.2,
    delay: 0.45,
    range: 36,
    xp: 0,
  },
  {
    name: "Colt Army 1860",
    desc: "Revolver",
    damage: 40,
    cap: 6,
    reload: 3.8,
    delay: 0.29,
    range: 18,
    xp: 65,
  },
  {
    name: "Spencer carbine",
    desc: "Repeating carbine",
    damage: 76,
    cap: 7,
    reload: 4.3,
    delay: 0.51,
    range: 32,
    xp: 260,
  },
  {
    name: "Henry 1860",
    desc: "Lever-action rifle",
    damage: 60,
    cap: 15,
    reload: 5.3,
    delay: 0.32,
    range: 28,
    xp: 650,
  },
];
export const coats = [
  ["Scout jacket", 0, 100],
  ["Cavalry coat", 100, 135],
  ["Officer’s frock", 390, 175],
  ["Veteran’s mantle", 800, 210],
];
export const skills = [
  ["Quick hands", "Reload 30% faster."],
  ["Ghost step", "Halve dodge cost. Move faster while sneaking."],
  ["Riposte", "Saber strikes deal 55 damage instead of 35."],
  ["Field medicine", "Recover 12 health per defeat."],
  ["Sharpshooter", "Deal 30% more firearm damage."],
];
const key = "ash.republic.2";
export const profile = { xp: 0, best: 0, gun: 0, coat: 0, skills: [] };
try {
  Object.assign(profile, JSON.parse(localStorage.getItem(key)));
} catch {}
export function save() {
  try {
    localStorage.setItem(key, JSON.stringify(profile));
  } catch {
    document.querySelector("#save").textContent =
      "Storage unavailable. Progress is temporary.";
  }
}
export function stats() {
  const rating = Math.max(profile.peak || 2, 2 + profile.gun + profile.coat);
  const level = Math.min(1 + Math.floor(profile.xp / 100), rating);
  return {
    level,
    rating,
    points: level - 1 - profile.skills.length,
    hp: coats[profile.coat][2] + (level - 1) * 5,
    gun: guns[profile.gun],
  };
}
export function armory() {
  const { level, rating, points, hp } = stats();
  document.querySelector("#level").textContent =
    "Level " +
    level +
    " / 8   •   Peak gear " +
    rating +
    "   •   " +
    profile.xp +
    " XP   •   " +
    points +
    " skill points";
  document.querySelector("#progress").textContent =
    hp +
    " health. " +
    (level === 8
      ? "Maximum level."
      : "Level " +
        (level + 1) +
        " requires " +
        level * 100 +
        " XP and gear " +
        (level + 1) +
        ". Equip higher-tier items to raise your gear rating. Each level earns one skill point.");
  const list = document.querySelector("#list");
  list.replaceChildren();
  function card(name, desc, label, active, disabled, fn) {
    let el = document.createElement("button");
    el.innerHTML = name + "<em>" + desc + "</em>" + label;
    el.disabled = disabled;
    el.className = active ? "active" : "";
    el.onclick = () => {
      fn();
      save();
      armory();
    };
    list.append(el);
  }
  function gear(type, i, name, desc, xp) {
    let locked = profile.xp < xp,
      equipped = profile[type] === i;
    card(
      name,
      desc + " · Gear " + (i + 1),
      locked ? "Unlock at " + xp + " XP" : equipped ? "◆ Equipped" : "Equip",
      equipped,
      locked,
      () => {
        profile[type] = i;
        profile.peak = stats().rating;
      },
    );
  }
  guns.forEach((g, i) =>
    gear(
      "gun",
      i,
      g.name,
      g.desc +
        " · " +
        g.damage +
        " damage · " +
        g.cap +
        " shot · " +
        g.reload +
        "s reload",
      g.xp,
    ),
  );
  coats.forEach(([name, xp, hp], i) =>
    gear("coat", i, name, hp + " base health", xp),
  );
  skills.forEach(([name, desc], i) => {
    let owned = profile.skills.includes(i);
    card(
      name,
      desc,
      owned ? "◆ Learned" : "Learn • 1 point",
      owned,
      !owned && points < 1,
      () => {
        if (!owned) profile.skills.push(i);
      },
    );
  });
}
