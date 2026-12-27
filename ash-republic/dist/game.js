import * as T from "./three.js";
const $ = (id) => document.getElementById(id),
  scene = new T.Scene(),
  cam = new T.PerspectiveCamera(56, 1, 0.05, 145);
const renderer = new T.WebGLRenderer({ antialias: true });
document.body.append(renderer.domElement);
onresize = () => {
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
};
onresize();
const { sin, cos, abs, hypot, min, max, atan2 } = Math;
let seed = 83;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
scene.fog = new T.FogExp2(0xf1a575, 0.034);
const hemi = new T.HemisphereLight(0xffe5dd, 0xab7986, 1.45);
scene.add(hemi);
let sun = new T.DirectionalLight(0xffcf8a, 2.5);
sun.position.set(14, 16, -22);
scene.add(sun);
const box = new T.BoxGeometry(),
  rock = new T.DodecahedronGeometry(),
  pole = new T.CylinderGeometry(0.5, 0.5, 1, 10),
  mats = {};
function mesh(parent, color, x, y, z, w, h, d, geo = box) {
  let material = (mats[color] ??=
    color[0] === "!"
      ? new T.MeshBasicMaterial({ color: color.slice(1) })
      : new T.MeshLambertMaterial({ color, flatShading: true }));
  let m = new T.Mesh(geo, material);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = y > 0;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const world = (...args) => mesh(scene, ...args);
const sky = new T.Mesh(
  new T.SphereGeometry(110, 32, 24),
  new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader:
      "varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    uniforms: { night: { value: 0 } },
    fragmentShader:
      "uniform float night; varying vec3 v; void main(){vec3 n=normalize(v);float r=distance(n,normalize(vec3(.29,.19,-1.)));vec3 c=mix(vec3(.94,.49,.25),vec3(.08,.16,.24),smoothstep(.02,.68,n.y));gl_FragColor=vec4(c+vec3(1.,.76,.44)*(.06/(r+.04)+1.-smoothstep(.067,.07,r)),1.);gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.04,.1,.17)+vec3(.6,.8,1.)*(.018/(r+.04)+1.-smoothstep(.043,.046,r)),night);}",
  }),
);
scene.add(sky);
world("#595032", 0, -0.12, 0, 180, 0.2, 180);
world("#88664c", 0, 0, 0, 5, 0.02, 65);
const walls = [];
function house(x, z, w, h) {
  walls.push([x, z, w / 2 + 0.32, 2.8]);
  world("#6e4432", x, h / 2, z, w, h, 5);
  for (let s of [-1, 1]) {
    world("#35292b", x, h + 0.58, z + s * 1.4, w + 0.6, 0.24, 3.3).rotation.x =
      s * 0.42;
    for (let j of [-1, 1]) {
      world("#32282a", x + j * w * 0.3, 1.6, z + s * 2.51, 1.15, 1.48, 0.1);
      world("!#ffbb60", x + j * w * 0.3, 1.6, z + s * 2.58, 0.85, 1.18, 0.06);
    }
    world("#372421", x, 1, z + s * 2.55, 1.2, 2, 0.12);
  }
  world("#412d2b", x + w * 0.32, h + 0.8, z, 0.66, 3, 0.7);
}
house(-9, 2, 6, 3);
house(9, 7, 6, 3);
house(9, -9, 7, 4);
house(-10, -16, 6, 3);
house(0, -24, 12, 5);
for (let j = -4; j <= 4; j += 2)
  world("#d8be92", j, 2.5, -20.9, 0.38, 5, 0.38, pole);
for (let i = 0; i < 82; i++) {
  let x = (rand() > 0.5 ? 1 : -1) * (14 + rand() * 29),
    z = rand() * 65 - 38,
    h = 4 + rand() * 8;
  world("#372625", x, h / 2, z, 0.46, h, 0.45, pole);
  world(["#8c3c20", "#b75821", "#503b26"][i % 3], x, h, z, 3, 3.8, 3, rock);
}
for (let i = 0; i < 26; i++)
  world(
    "#795058",
    rand() * 130 - 65,
    0,
    -50 - rand() * 20,
    17,
    6 + rand() * 10,
    16,
    rock,
  );
for (let s of [-1, 1])
  for (let z = 10; z < 21; z += 2) {
    world("#543521", s * 3.7, 0.53, z, 0.16, 1.06, 0.18);
    for (let y of [0.38, 0.85])
      world("#5a392b", s * 3.7, y, z, 0.12, 0.11, 2.1);
  }
const grass = new T.InstancedMesh(
    new T.ConeGeometry(0.05, 1, 3),
    new T.MeshLambertMaterial(),
    7600,
  ),
  dummy = new T.Object3D();
for (let i = 0; i < grass.count; i++) {
  let x = rand() * 32 - 16,
    h = rand() * 0.52 + 0.09;
  dummy.position.set(x, h * 0.38, rand() * 43 - 22);
  dummy.scale.set(1, abs(x) < 2.4 ? 0.001 : h, 1);
  dummy.rotation.z = rand() - 0.5;
  dummy.updateMatrix();
  grass.setMatrixAt(i, dummy.matrix);
  grass.setColorAt(i, new T.Color(["#bc863c", "#80672c", "#e4ae5d"][i % 3]));
}
scene.add(grass);
const motes = new T.Points(
  new T.BufferGeometry().setAttribute(
    "position",
    new T.Float32BufferAttribute(
      Array.from({ length: 1100 }, (_, i) =>
        i % 3 === 1 ? rand() * 9 : rand() * 48 - 24,
      ),
      3,
    ),
  ),
  new T.PointsMaterial({ color: 0xffdc89, size: 0.052 }),
);
scene.add(motes);
// Rig faces local -Z. All actors share the same joints.
import { profile as P, stats, save, armory } from "./profile.js";
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
sun.castShadow = true;
Object.assign(sun.shadow.camera, {
  left: -29,
  right: 29,
  top: 29,
  bottom: -29,
  far: 85,
});
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.normalBias = 0.035;
// Grain and planks catch the directional light.
function grain(color, w, h, wood = false) {
  let c = document.createElement("canvas");
  c.width = c.height = 512;
  let ctx = c.getContext("2d");
  ctx.fillStyle = "#dbd8cf";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 29000; i++) {
    ctx.fillStyle = rand() > 0.5 ? "#30201044" : "#fff5";
    ctx.fillRect(
      rand() * 512,
      rand() * 512,
      wood ? 35 : rand() * 8,
      rand() * 4,
    );
  }
  if (wood)
    for (let j = 0; j < 512; j += 32) {
      ctx.fillStyle = "#161616";
      ctx.fillRect(0, j, 512, 3);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, j + 3, 512, 2);
    }
  let t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(w, h);
  mats[color].map = t;
}
grain("#595032", 42, 42);
grain("#88664c", 1, 14);
grain("#6e4432", 1.5, 1, true);
grain("#35292b", 2, 1, true);
for (let [x, z, w] of walls)
  for (let q of [-1, 1]) {
    world("#402a20", x + q * w * 0.84, 1.35, z + 3, 0.16, 2.7, 0.16);
    world("#553827", x, 2.7, z + 3, w * 2, 0.14, 1.5).rotation.x = 0.13;
    world("#352523", x + q * w * 0.54, 1.6, z + 2.64, 0.065, 1.25, 0.065);
    world("#352523", x + q * w * 0.54, 1.6, z + 2.64, 0.95, 0.065, 0.065);
  }
const cone = new T.ConeGeometry(0.5, 1, 8),
  ball = new T.SphereGeometry(0.5, 12, 9);
for (let j = 0; j < 32; j++) {
  let x = (j % 2 ? 1 : -1) * (14 + rand() * 3),
    z = rand() * 44 - 22;
  for (let k = 0; k < 3; k++)
    world("#253732", x, 3.5 + k * 1.8, z, 5 - k, 6, 5 - k, cone);
}
// Batch fixed scenery by material.
let groups = new Map();
for (let obj of [...scene.children])
  if (obj.isMesh && !obj.isInstancedMesh && obj !== sky) {
    let key = obj.material.uuid + obj.geometry.uuid;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(obj);
  }
for (let arr of groups.values())
  if (arr.length > 2) {
    let m = new T.InstancedMesh(arr[0].geometry, arr[0].material, arr.length);
    arr.forEach((o, i) => {
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      scene.remove(o);
    });
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
groups.clear();
const gate = new T.Group();
scene.add(gate);
for (let x = -6; x <= -3; x += 0.3)
  mesh(gate, "#43302b", x, 1, -3, 0.09, 2, 0.09);
for (let y of [0.35, 1.75]) mesh(gate, "#513325", -4.5, y, -3, 3.4, 0.18, 0.15);
const lock = new T.Vector3(-4.5, 0, -2.6),
  marker = world(
    "!#ffe98a",
    0,
    0,
    0,
    0.25,
    0.41,
    0.25,
    new T.OctahedronGeometry(),
  );
const bosses = {
  warden: "X–01 • The Warden",
  oracle: "X–02 • The Choir",
  titan: "X–03 • Goliath",
  vale: "General Vale",
};
function actor(x, z, role, hp) {
  let root = new T.Group();
  scene.add(root);
  root.position.set(x, 0, z);
  let part = (...a) => mesh(root, ...a),
    hero = role === "scout",
    monster = ["warden", "oracle", "titan", "runner", "dead"].includes(role),
    big = monster && !!bosses[role],
    ink = "#19171a",
    gold = "#d39b50";
  let glow =
    role === "oracle"
      ? "!#74fcff"
      : role === "warden"
        ? "!#a6ff48"
        : "!#ff4823";
  let skin = monster
    ? "#79846c"
    : hero || role === "ally"
      ? "#784931"
      : "#bc7953";
  let coat = hero
    ? ["#1a3041", "#314045", "#332134", "#162325"][P.coat]
    : role === "ally"
      ? "#26766c"
      : role === "vale"
        ? "#672c36"
        : monster
          ? "#42483a"
          : "#777576";
  part(coat, 0, 1.16, 0, 0.59, 0.83, 0.38, pole);
  part(
    coat,
    0,
    0.77,
    0,
    0.71,
    hero ? 0.65 : 0.4,
    0.55,
    new T.CylinderGeometry(0.36, 0.55, 1, 10),
  );
  part(skin, 0, 1.69, 0, 0.38, 0.48, 0.4, ball);
  part(skin, 0, 1.6, -0.08, 0.29, 0.24, 0.24, ball);
  part(ink, 0, 1.77, 0.04, 0.41, 0.32, 0.38, ball);
  part("#45271e", 0, 1, 0, 0.62, 0.13, 0.43, pole);
  part("#875635", 0, 1.25, 0, 0.09, 0.77, 0.38).rotation.z = -0.7;
  if (!monster) {
    part(ink, 0, 1.84, 0, hero ? 0.94 : 0.57, 0.042, 0.69, pole);
    part(ink, 0, 1.94, 0, 0.47, 0.21, 0.47, pole);
    part(gold, 0, 1.87, 0, 0.49, 0.035, 0.49, pole);
    part(hero ? "#a51c16" : gold, 0, 1.51, 0, 0.63, 0.16, 0.51, pole);
    for (let j = 0; j < 4; j++)
      part(gold, 0, 1.12 + j * 0.09, -0.19, 0.04, 0.04, 0.04, ball);
    if (hero) {
      part("#a51c16", -0.23, 1.08, 0.24, 0.18, 0.94, 0.06).rotation.z = -0.31;
      part("#613c22", 0.24, 0.92, 0.21, 0.3, 0.33, 0.15);
      part(gold, 0.24, 0.93, 0.29, 0.05, 0.05, 0.04, ball);
    }
  } else {
    for (let s of [-1, 1])
      part(glow, s * 0.084, 1.69, -0.185, 0.078, 0.043, 0.04, ball);
    part("#2b1a17", 0, 1.56, -0.198, 0.15, 0.075, 0.04);
    part(glow, 0, 1.32, -0.192, 0.14, 0.17, 0.09, ball);
    if (big) {
      part("#242222", 0, 1.18, 0, 0.92, 0.82, 0.52, pole);
      for (let j = 0; j < 5; j++)
        part(glow, 0, 1.04 + j * 0.09, -0.26, 0.44 - j * 0.04, 0.025, 0.035);
      for (let s of [-1, 1]) {
        part("#282327", s * 0.41, 1.45, 0, 0.29, 0.27, 0.28, rock);
        for (let i = 0; i < 4; i++)
          part(
            i === 2 ? glow : "#d4b88c",
            s * (0.27 + i * 0.08),
            1.67,
            -0.01,
            0.14,
            0.49 + i * 0.1,
            0.14,
            cone,
          ).rotation.z = -s * (0.15 + i * 0.2);
        part("#565c54", s * 0.29, 1.5, 0.27, 0.24, 1, 0.25, pole);
        part(glow, s * 0.29, 1.95, 0.27, 0.22, 0.18, 0.22, pole);
      }
      if (role !== "warden")
        for (let j = 0; j < 10; j++) {
          let a = (j * Math.PI) / 5;
          part(
            glow,
            sin(a) * 0.58,
            1.86 + cos(a) * 0.58,
            0.28,
            0.06,
            0.28,
            0.06,
            cone,
          ).rotation.z = -a;
        }
    }
  }
  let joints = [];
  for (let s of [-1, 1])
    for (let arm of [false, true]) {
      let joint = new T.Group();
      root.add(joint);
      joint.position.set(
        s * (arm ? (big ? 0.49 : 0.335) : 0.151),
        arm ? 1.43 : 0.82,
        0,
      );
      joints.push(joint);
      let width = big && arm ? 0.32 : 0.21;
      mesh(
        joint,
        arm ? coat : "#242428",
        0,
        -0.31,
        0,
        width,
        0.62,
        width,
        pole,
      );
      mesh(
        joint,
        arm ? skin : ink,
        0,
        -0.65,
        arm ? 0 : -0.04,
        width,
        0.24,
        arm ? width : 0.32,
        arm ? ball : box,
      );
      mesh(
        joint,
        arm ? (hero ? gold : ink) : "#241812",
        0,
        -0.51,
        0,
        width + 0.018,
        arm ? 0.068 : 0.31,
        width + 0.02,
        pole,
      );
      if (big && arm) mesh(joint, glow, 0, -0.71, 0, 0.37, 0.34, 0.37, rock);
    }
  let saber = mesh(joints[3], "!#dad9c8", 0, -0.5, -0.59, 0.036, 0.07, 1.09);
  saber.rotation.x = 0.29;
  saber.visible = !monster;
  let warning = part("!#ff3821", 0, 2.43, 0, 0.1, 0.35, 0.1);
  warning.visible = false;
  let size = big
    ? role === "titan"
      ? 2.45
      : 1.96
    : role === "runner"
      ? 0.84
      : 1;
  root.scale.setScalar(size);
  return {
    root,
    p: root.position,
    role,
    joints,
    warning,
    hp,
    max: hp,
    wind: 0,
    cd: 0,
    alert: monster,
    monster,
    big,
    size,
    saber,
    phase: rand() * 7,
  };
}
let player = actor(0, 15, "scout", stats().hp),
  foes = [],
  allies = [],
  boss,
  gun,
  weapon,
  muzzle;
function equip() {
  gun = stats().gun;
  weapon = new T.Group();
  player.root.add(weapon);
  let length = [1.48, 0.36, 0.94, 1.13][P.gun];
  mesh(weapon, "#8b4822", 0, 0, 0, 0.105, 0.135, length * 0.7);
  mesh(
    weapon,
    "#28262a",
    0,
    0.077,
    -length * 0.28,
    0.073,
    length,
    0.073,
    pole,
  ).rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++)
    mesh(weapon, "#967447", 0, 0.025, -length * 0.2 * i, 0.116, 0.175, 0.04);
  muzzle = new T.Group();
  muzzle.position.set(0, 0.08, -length * 0.8);
  weapon.add(muzzle);
  weapon.position.set(0.325, 1.31, -0.43);
  player.saber.visible = false;
}
equip();
const dist = (a, b) => a.p.distanceTo(b.p),
  face = (a, b) => (a.root.rotation.y = atan2(a.p.x - b.p.x, a.p.z - b.p.z));
const has = (i) => P.skills.includes(i);
const blocked = (x, z) =>
  abs(x) > 12.9 ||
  z < -19.9 ||
  z > 18.9 ||
  walls.some(([u, v, w, d]) => abs(x - u) < w && abs(z - v) < d);
function clear(a, b) {
  let steps = Math.ceil(a.distanceTo(b) * 2);
  for (let i = 1; i < steps; i++)
    if (
      blocked(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps)
    )
      return false;
  return true;
}
function move(a, x, z) {
  if (!blocked(a.p.x + x, a.p.z)) a.p.x += x;
  if (!blocked(a.p.x, a.p.z + z)) a.p.z += z;
}
function chase(a, b, n) {
  let t = b;
  if (!clear(a.p, b.p)) {
    let best = Infinity;
    for (const [x, z, w, h] of walls)
      for (let s of [-1, 1])
        for (let k of [-1, 1]) {
          let p = new T.Vector3(x + s * (w + 0.55), 0, z + k * (h + 0.55)),
            d = a.p.distanceTo(p);
          if (d < 0.3 || blocked(p.x, p.z) || !clear(a.p, p)) continue;
          let cost = d + p.distanceTo(b.p) + (clear(p, b.p) ? 0 : 15);
          if (cost < best) {
            best = cost;
            t = { p };
          }
        }
  }
  face(a, t);
  move(a, -sin(a.root.rotation.y) * n, -cos(a.root.rotation.y) * n);
}
let running = false,
  free = false,
  yaw = 0,
  energy = 100,
  sneak = false,
  dodge = 0,
  dx = 0,
  dz = 0,
  time = 0,
  joyX = 0,
  joyY = 0,
  keys = {},
  look = null;
let outbreak = false,
  paused = false,
  wave = 0,
  queue = [],
  next = 0,
  intermission = 0,
  kills = 0,
  ammo = 1,
  reload = 0,
  cool = 0,
  inv = 0,
  notice = 0,
  damageFlash = 0,
  effects = [],
  hazards = [],
  audio;
const flash = new T.PointLight(0xff9429, 0, 6);
scene.add(flash);
function sound(freq, duration, power = 0.12, noise = false) {
  if (!audio) return;
  let src,
    g = audio.createGain(),
    now = audio.currentTime;
  if (noise) {
    src = audio.createBufferSource();
    let b = audio.createBuffer(
      1,
      Math.ceil(duration * audio.sampleRate),
      audio.sampleRate,
    );
    let data = b.getChannelData(0),
      v = 0;
    for (let i = 0; i < data.length; i++) {
      v = 0.76 * v + 0.24 * (Math.random() * 2 - 1);
      data[i] = v;
    }
    src.buffer = b;
  } else {
    src = audio.createOscillator();
    src.frequency.setValueAtTime(freq, now);
    src.frequency.exponentialRampToValueAtTime(freq * 0.3, now + duration);
  }
  g.gain.setValueAtTime(power, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  src.connect(g).connect(audio.destination);
  src.start();
  src.stop(now + duration);
}
function notify(msg, t = 2) {
  $("notice").textContent = msg;
  notice = t;
}
function gain(n) {
  let old = P.xp;
  P.xp += n;
  save();
  const unlock = [65, 100, 260, 390, 650, 800].some(
    (v) => old < v && P.xp >= v,
  );
  notify("+" + n + " XP" + (unlock ? " • New gear in armory" : ""));
}
function damage(a, n) {
  if (a.hp <= 0) return;
  a.hp -= n;
  a.alert = true;
  a.hit = 0.13;
  if (a.hp <= 0) {
    scene.remove(a.root);
    kills++;
    gain(a.big ? 100 : a === boss ? 80 : 20);
    if (has(3)) player.hp = min(player.max, player.hp + 12);
    if (!outbreak && a === boss) marker.visible = false;
  }
}
function hurt(n) {
  if (inv > 0 || dodge > 0) return;
  player.hp -= n;
  inv = 0.65;
  damageFlash = 0.45;
  sound(90, 0.32);
}
function nearest(a = player) {
  return foes
    .filter((b) => b.hp > 0)
    .sort((b, c) => dist(a, b) - dist(a, c))[0];
}
function aim() {
  let choice,
    score = Infinity;
  for (let a of foes)
    if (a.hp > 0) {
      let d = dist(player, a),
        u = player.p.x - a.p.x,
        v = player.p.z - a.p.z;
      let dot = (u * sin(yaw) + v * cos(yaw)) / (d || 1);
      let s = (1 - dot) * 25 + d * 0.13;
      if (
        d < gun.range &&
        dot > cos(min(0.53, cam.aspect * 0.38)) &&
        s < score &&
        clear(player.p, a.p)
      ) {
        score = s;
        choice = a;
      }
    }
  return choice;
}
function backstab(a) {
  return (
    sneak &&
    a &&
    !a.alert &&
    (player.p.z - a.p.z) * cos(a.root.rotation.y) +
      (player.p.x - a.p.x) * sin(a.root.rotation.y) >
      0
  );
}
function loadGun() {
  if (ammo < gun.cap && !reload) reload = gun.reload * (has(0) ? 0.7 : 1);
}
function shoot() {
  if (cool > 0 || reload || dodge > 0 || player.cd > 0) return;
  if (!ammo) return loadGun();
  let a = aim();
  if (a) face(player, a);
  else player.root.rotation.y = yaw;
  cool = gun.delay;
  ammo--;
  sound(135, 0.42, 0.45);
  sound(0, 0.65, 0.85, true);
  muzzle.getWorldPosition(flash.position);
  flash.intensity = 14;
  for (let j = 0; j < 6; j++) {
    let m = new T.Mesh(
      rock,
      new T.MeshBasicMaterial({
        color: 0xe5ddd5,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
    m.position.copy(flash.position);
    m.scale.setScalar(0.07);
    scene.add(m);
    effects.push({ m, t: 1, drift: rand() - 0.5 });
  }
  if (a) damage(a, Math.round(gun.damage * (has(4) ? 1.3 : 1)));
  if (!ammo) loadGun();
  if (!outbreak) for (let a of foes) if (dist(player, a) < 11) a.alert = true;
}
function action(k) {
  if (!running) return;
  if (k === "fire") return shoot();
  if (k === "reload") return loadGun();
  if (k === "hide") {
    sneak = !sneak;
    $("hide").textContent = sneak ? "Stand" : "Sneak";
  }
  if (k === "roll" && energy >= (has(1) ? 12.5 : 25) && dodge <= 0) {
    energy -= has(1) ? 12.5 : 25;
    dodge = 0.39;
    const angle = moving ? player.root.rotation.y : yaw + Math.PI;
    dx = -sin(angle);
    dz = -cos(angle);
  }
  if (k !== "hit" || player.cd > 0 || dodge > 0) return;
  if (!free && !outbreak && player.p.distanceTo(lock) < 2.7) {
    free = true;
    gate.visible = false;
    player.hp = player.max;
    gain(45);
    return;
  }
  if (energy < 18) return;
  energy -= 18;
  player.cd = 0.42;
  sound(0, 0.22, 0.34, true);
  let a = nearest();
  if (a && dist(player, a) < 2.65 && clear(player.p, a.p)) {
    face(player, a);
    damage(a, backstab(a) ? 250 : has(2) ? 55 : 35);
  }
}
function spawn(role) {
  let options = [];
  for (let j = 0; j < 60; j++) {
    let x = Math.random() * 24 - 12,
      z = Math.random() * 36 - 18;
    if (
      !blocked(x, z) &&
      hypot(x - player.p.x, z - player.p.z) > 9 &&
      abs(x) < 6 &&
      clear(player.p, new T.Vector3(x, 0, z))
    )
      options.push([x, z]);
  }
  let [x, z] = options[0] || [0, player.p.z > 0 ? -10 : 12];
  let a = actor(
    x,
    z,
    role,
    bosses[role]
      ? 220 + wave * 55
      : role === "runner"
        ? 33 + wave * 3
        : 48 + wave * 5,
  );
  foes.push(a);
  if (a.big) {
    boss = a;
    notify(bosses[role] + " unleashed", 3);
    sound(58, 1.7, 0.35);
  }
}
function beginWave() {
  wave++;
  next = 0;
  queue = Array.from({ length: min(4 + wave * 2, 24) }, () =>
    wave > 1 && Math.random() < 0.29 ? "runner" : "dead",
  );
  if (wave % 2 === 0)
    queue.unshift(["warden", "oracle", "titan"][(wave / 2 - 1) % 3]);
  notify("Wave " + wave + " • " + queue.length + " hostiles");
}
function waves(dt) {
  if (queue.length) {
    next -= dt;
    if (next <= 0) {
      spawn(queue.shift());
      next = 0.4 + Math.random() * max(0.65, 2 - wave * 0.12);
    }
  } else if (!foes.length) {
    if (!intermission) {
      P.best = max(P.best, wave);
      gain(wave * 15);
      intermission = 6;
      player.hp = min(player.max, player.hp + 45);
      ammo = gun.cap;
      reload = 0;
    }
    intermission -= dt;
    if (intermission <= 0) {
      intermission = 0;
      beginWave();
    }
  }
}
const ring = new T.RingGeometry(0.93, 1, 48),
  disk = new T.CircleGeometry(1, 48);
function warn(pos, radius, delay, blue) {
  let group = new T.Group();
  scene.add(group);
  group.position.copy(pos);
  group.position.y = 0.07;
  for (let geo of [ring, disk]) {
    let m = mesh(
      group,
      blue ? "!#62ebff" : "!#ff491d",
      0,
      0,
      0,
      radius,
      radius,
      1,
      geo,
    );
    m.rotation.x = -Math.PI / 2;
    if (geo === disk) {
      m.material = m.material.clone();
      m.material.transparent = true;
      m.material.opacity = 0.24;
      m.material.depthWrite = false;
    }
  }
  hazards.push({ group, radius, t: delay, delay });
  sound(blue ? 540 : 180, 0.54);
}
function specials(a) {
  if (a.role !== "oracle") warn(a.p, 5, 1.28, false);
  if (a.role !== "warden")
    for (let j = -1; j <= 1; j++)
      warn(
        player.p.clone().add(new T.Vector3(j * 3.7, 0, j * 1.5)),
        2.6,
        1.18 + abs(j) * 0.4,
        true,
      );
  if (a.hp < a.max * 0.5 && !a.enraged) {
    a.enraged = true;
    queue.push("runner", "runner");
    notify("Mutation • reinforcements");
  }
}
function updateFX(dt) {
  for (let h of [...hazards]) {
    h.t -= dt;
    let disk = h.group.children[1];
    if (h.t > 0) disk.scale.setScalar(h.radius * (1 - h.t / h.delay));
    else {
      if (!h.landed) {
        h.landed = true;
        if (h.group.position.distanceTo(player.p) < h.radius) hurt(38);
        sound(65, 0.55, 0.5);
        sound(0, 0.5, 0.65, true);
      }
      h.group.position.y += dt * 9;
      disk.material.opacity *= 0.88;
      if (h.t < -0.35) {
        scene.remove(h.group);
        disk.material.dispose();
        hazards.splice(hazards.indexOf(h), 1);
      }
    }
  }
  for (let f of [...effects]) {
    f.t -= dt;
    f.m.position.y += dt * 0.6;
    f.m.position.x += dt * f.drift;
    f.m.scale.addScalar(dt * 0.36);
    f.m.material.opacity = max(0, f.t * 0.54);
    if (f.t <= 0) {
      scene.remove(f.m);
      f.m.material.dispose();
      effects.splice(effects.indexOf(f), 1);
    }
  }
  flash.intensity = max(0, flash.intensity - dt * 145);
}
let moving = false;
function animate(a, walk) {
  let swing = walk ? sin(time * 10 + a.phase) * 0.51 : 0;
  a.joints.forEach(
    (j, i) => (j.rotation.x = [swing, -swing, -swing, swing][i]),
  );
  if (a.monster) {
    a.joints[1].rotation.x = 1.22 + swing * 0.44;
    a.joints[3].rotation.x = 1.3 - swing * 0.45;
    a.root.rotation.z = 0.08 * sin(time * 4 + a.phase);
  }
  if (a.wind > 0) a.joints[3].rotation.x = 2.35;
  else if (a.cd > 0) a.joints[3].rotation.x = 1.6 * min(1, a.cd * 3);
  a.warning.visible = a.wind > 0;
  if (a === player) {
    weapon.visible = a.cd <= 0;
    a.saber.visible = !weapon.visible;
    if (weapon.visible) {
      a.joints[3].rotation.x = 1.38;
      a.joints[1].rotation.x = 1.25;
      a.joints[1].rotation.z = 0.75;
      weapon.rotation.x = reload
        ? 1.05 + sin(time * 9) * 0.1
        : cool > gun.delay - 0.15
          ? 0.26
          : 0;
    } else a.joints[1].rotation.z = 0;
  } else if (a.hit > 0) {
    a.root.rotation.x = -0.19;
  } else a.root.rotation.x = 0;
}
function tick(dt) {
  let x = joyX + (keys.KeyD || 0) - (keys.KeyA || 0),
    z = joyY + (keys.KeyS || 0) - (keys.KeyW || 0),
    n = hypot(x, z);
  moving = n > 0.1;
  player.cd -= dt;
  dodge -= dt;
  inv -= dt;
  cool -= dt;
  notice -= dt;
  damageFlash -= dt;
  if (reload) {
    reload = max(0, reload - dt);
    if (!reload) {
      ammo = gun.cap;
      sound(800, 0.08);
    }
  }
  if (player.cd < 0.1 && dodge < 0) energy = min(100, energy + dt * 29);
  if (dodge > 0) move(player, dx * dt * 10, dz * dt * 10);
  else if (moving) {
    let angle = yaw + atan2(-x, -z),
      speed = dt * (sneak ? (has(1) ? 4 : 2.5) : 5.5);
    move(player, -sin(angle) * speed, -cos(angle) * speed);
    if (cool <= 0 && player.cd < 0.18) player.root.rotation.y = angle;
  } else if (player.cd <= 0 && cool <= 0) player.root.rotation.y = yaw;
  player.root.scale.y = dodge > 0 ? 0.5 : sneak ? 0.75 : 1;
  animate(player, moving);
  foes = foes.filter((a) => a.hp > 0);
  if (outbreak) waves(dt);
  for (let a of foes) {
    let d = dist(a, player),
      walk = false;
    a.cd -= dt;
    a.hit = (a.hit || 0) - dt;
    if (d < (sneak ? (backstab(a) ? 1 : 4) : 7) && clear(a.p, player.p))
      a.alert = true;
    if (a.big) {
      a.special = (a.special ?? 3) - dt;
      if (a.special <= 0) {
        specials(a);
        a.special = a.enraged ? 3.7 : 5.6;
      }
    }
    let reach = a.big ? 2.65 : 1.55;
    if (a.wind > 0) {
      a.wind -= dt;
      if (a.wind <= 0) {
        if (d < reach + 0.65 && clear(a.p, player.p))
          hurt(a.big ? 29 : a === boss ? 34 : a.monster ? 14 : 19);
        a.cd = 0.91;
      }
    } else if (a.alert) {
      if (d > reach) {
        chase(
          a,
          player,
          dt *
            (a.big
              ? 2.35
              : a.role === "runner"
                ? 4.25
                : a.monster
                  ? min(3.2, 1.38 + wave * 0.12)
                  : 2.38),
        );
        walk = true;
      } else if (a.cd < 0) {
        face(a, player);
        a.wind = a.big ? 0.89 : 0.62;
      }
    }
    for (let b of foes)
      if (a !== b) {
        let d = dist(a, b);
        if (d > 0 && d < (0.68 * (a.size + b.size)) / 2)
          move(a, ((a.p.x - b.p.x) * dt) / d, ((a.p.z - b.p.z) * dt) / d);
      }
    animate(a, walk);
  }
  if (free)
    for (let a of allies) {
      let b = nearest(a);
      if (!b) break;
      a.cd -= dt;
      let walk = dist(a, b) > 1.8;
      if (walk) chase(a, b, dt * 3.3);
      else if (a.cd < 0) {
        damage(b, 7);
        a.cd = 1.6;
      }
      animate(a, walk);
    }
  updateFX(dt);
  if (player.hp <= 0) finish(false);
  else if (free && boss.hp <= 0) finish(true);
}
function hud() {
  let a = nearest(),
    near = a && dist(player, a) < 2.65,
    goal = free ? boss?.p : lock;
  $("label").textContent =
    (outbreak ? "Wave " + wave : "Bell’s Crossing") +
    "  /  Lv " +
    stats().level;
  if (!outbreak) {
    let dir = atan2(player.p.x - goal.x, player.p.z - goal.z) - yaw;
    marker.position.copy(goal);
    marker.position.y = 3 + 0.14 * sin(time * 3);
    marker.rotation.y = time * 2;
    $("goal").textContent =
      (free ? "Defeat General Vale" : "Free the captives") +
      " · " +
      Math.ceil(player.p.distanceTo(goal)) +
      " m " +
      (cos(dir) > 0.9 ? "↑" : sin(dir) > 0 ? "←" : "→");
  } else
    $("goal").textContent = intermission
      ? "Next wave in " + Math.ceil(intermission)
      : foes.length + queue.length + " infected • " + kills + " kills";
  $("hit").textContent =
    !outbreak && !free && player.p.distanceTo(lock) < 2.7
      ? "Free"
      : near && backstab(a)
        ? "Ambush"
        : "Saber";
  $("hp").style.width = max(0, (player.hp / player.max) * 100) + "%";
  $("st").style.width = energy + "%";
  $("xp").style.width = (P.xp % 100) + "%";
  $("tip").textContent = hazards.some(
    (h) => h.t > 0 && h.group.position.distanceTo(player.p) < h.radius,
  )
    ? "Move out of the circle"
    : foes.some((f) => f.wind > 0 && dist(player, f) < 3)
      ? "Dodge now"
      : time < 5
        ? "Drag to aim • Fire on the gold reticle"
        : "";
  $("notice").hidden = notice <= 0;
  $("ammo").textContent =
    gun.name +
    "  /  " +
    (reload ? "Reload " + reload.toFixed(1) + "s" : ammo + " • " + gun.cap);
  $("fire").textContent = reload ? reload.toFixed(1) : "Fire";
  $("bossbar").hidden = !boss || boss.hp <= 0;
  if (boss) {
    $("bossname").textContent = bosses[boss.role];
    $("life").style.width = max(0, (boss.hp / boss.max) * 100) + "%";
  }
  let target = aim(),
    point = target
      ? target.p
          .clone()
          .add(new T.Vector3(0, target.size * 1.3, 0))
          .project(cam)
      : new T.Vector3();
  $("ret").style.left = (point.x + 1) * 50 + "%";
  $("ret").style.top = (1 - point.y) * 50 + "%";
  $("ret").textContent = target ? "⌖" : "·";
  $("ret").style.color = target ? "#ffcf57" : "white";
  $("hud").style.boxShadow =
    damageFlash > 0 ? "inset 0 0 110px #c81817" : "inset 0 0 110px #0009";
  let radar = $("radar");
  while (radar.children.length < foes.length)
    radar.append(document.createElement("u"));
  for (let i = 0; i < radar.children.length; i++) {
    let dot = radar.children[i],
      v = foes[i];
    dot.hidden = !v;
    if (!v) continue;
    let x = v.p.x - player.p.x,
      z = v.p.z - player.p.z,
      s = min(1.75, 37 / dist(player, v));
    dot.style.left = 38 + s * (x * cos(yaw) - z * sin(yaw)) + "px";
    dot.style.top = 38 + s * (z * cos(yaw) + x * sin(yaw)) + "px";
  }
}
function rank() {
  $("rank").textContent =
    "Level " +
    stats().level +
    "   •   " +
    P.xp +
    " XP   •   Best wave " +
    P.best;
}
$("story").textContent =
  "The South won. Free the captives at Bell’s Crossing, or face the undead soldiers of Grant’s secret program in Outbreak.";
rank();
function resume() {
  running = true;
  paused = false;
  $("menu").style.display = "none";
  $("hud").hidden = false;
  clock.getDelta();
}
function menu(title, message) {
  running = false;
  keys = {};
  joyX = joyY = 0;
  look = null;
  $("hud").hidden = true;
  $("menu").style.display = "flex";
  $("title").innerHTML = title;
  $("story").textContent = message;
  rank();
}
function finish(win) {
  paused = false;
  menu(
    win ? "Crossing<span>Freed</span>" : "Fallen",
    outbreak
      ? "Wave " +
          wave +
          " • " +
          kills +
          " dead. Your equipment and XP carry over. Visit the armory before your next run."
      : win
        ? "Ruth and Eli carry news of the uprising upriver. In Vale’s case, you find orders for Project Lazarus signed by President Grant."
        : "Try sneaking behind the sentry. Your musket is loud enough to alert the patrol.",
  );
  $("go").textContent = "Bell’s Crossing";
  $("last").textContent = "Outbreak";
}
function start(mode) {
  if (!audio && window.AudioContext) audio = new AudioContext();
  audio?.resume();
  for (let a of [player, ...foes, ...allies]) scene.remove(a.root);
  for (let f of effects) {
    scene.remove(f.m);
    f.m.material.dispose();
  }
  for (let h of hazards) {
    scene.remove(h.group);
    h.group.children[1].material.dispose();
  }
  foes = [];
  allies = [];
  hazards = [];
  effects = [];
  queue = [];
  boss = null;
  outbreak = mode;
  free = false;
  sneak = false;
  $("hide").textContent = "Sneak";
  wave =
    kills =
    intermission =
    time =
    yaw =
    cool =
    reload =
    dodge =
    damageFlash =
    notice =
      0;
  energy = 100;
  inv = 1;
  player = actor(0, mode ? 3 : 15, "scout", stats().hp);
  equip();
  ammo = gun.cap;
  marker.visible = gate.visible = !mode;
  if (mode) {
    sky.material.uniforms.night.value = 1;
    scene.fog.color.set(0x526574);
    scene.fog.density = 0.044;
    sun.color.set(0xa3c6ff);
    hemi.color.set(0xbbd9e1);
    hemi.groundColor.set(0x846e88);
    beginWave();
  } else {
    sky.material.uniforms.night.value = 0;
    scene.fog.color.set(0xf1a575);
    scene.fog.density = 0.034;
    sun.color.set(0xffcf8a);
    hemi.color.set(0xffe5dd);
    hemi.groundColor.set(0xab7986);
    boss = actor(0, -15, "vale", 210);
    foes = [actor(0, 5, "guard", 60), actor(3, -6, "guard", 60), boss];
    allies = [actor(-5, -4, "ally", 100), actor(-4, -4, "ally", 100)];
  }
  resume();
}
$("go").onclick = () => (paused ? resume() : start(false));
$("last").onclick = () => {
  if (paused) {
    paused = false;
    finish(false);
  } else start(true);
};
$("pause").onclick = () => {
  paused = true;
  menu(
    "Paused",
    "Drag to turn. Fire when the gold reticle locks on. Guns reload automatically. Use the saber while reloading. Dodge before a marked area erupts.",
  );
  $("go").textContent = "Resume";
  $("last").textContent = "End run";
};
$("open").onclick = () => {
  armory();
  $("kit").hidden = false;
};
$("back").onclick = () => {
  $("kit").hidden = true;
  rank();
  if (paused) {
    let statsNow = stats();
    if (gun !== statsNow.gun) {
      player.root.remove(weapon);
      equip();
      ammo = 0;
      reload = 0;
      loadGun();
    }
    player.hp = min(statsNow.hp, player.hp);
    player.max = statsNow.hp;
    player.root.children[0].material =
      player.root.children[1].material =
      mats[["#1a3041", "#314045", "#332134", "#162325"][P.coat]] ??=
        new T.MeshLambertMaterial({
          color: ["#1a3041", "#314045", "#332134", "#162325"][P.coat],
        });
  }
};
for (let k of ["hit", "hide", "roll", "fire"])
  $(k).onpointerdown = () => action(k);
onkeydown = (e) => {
  keys[e.code] = 1;
  if (e.repeat) return;
  if (e.code === "Escape") {
    if (!$("kit").hidden) $("back").click();
    else if (running) $("pause").click();
    else if (paused) resume();
  } else
    action(
      {
        Space: "roll",
        KeyC: "hide",
        KeyJ: "hit",
        KeyF: "fire",
        KeyR: "reload",
      }[e.code],
    );
};
onkeyup = (e) => (keys[e.code] = 0);
const pad = $("pad");
function stick(e) {
  let r = pad.getBoundingClientRect(),
    x = e.clientX - r.left - 58,
    y = e.clientY - r.top - 58,
    l = max(40, hypot(x, y));
  joyX = x / l;
  joyY = y / l;
  $("nub").style.transform =
    "translate(" + 40 * joyX + "px," + 40 * joyY + "px)";
}
pad.onpointerdown = (e) => {
  pad.setPointerCapture(e.pointerId);
  stick(e);
};
pad.onpointermove = (e) => {
  if (pad.hasPointerCapture(e.pointerId)) stick(e);
};
pad.onlostpointercapture = () => {
  joyX = joyY = 0;
  $("nub").style.transform = "none";
};
renderer.domElement.onpointerdown = (e) => {
  if (!e.target.closest("button,#pad")) {
    look = e.clientX;
    renderer.domElement.setPointerCapture(e.pointerId);
  }
};
renderer.domElement.onpointermove = (e) => {
  if (look !== null && renderer.domElement.hasPointerCapture(e.pointerId)) {
    yaw -= (e.clientX - look) * 0.007;
    look = e.clientX;
  }
};
renderer.domElement.onlostpointercapture = (e) => {
  if (e.target === renderer.domElement) look = null;
};
onblur = () => {
  keys = {};
  if (running) $("pause").click();
};
const clock = new T.Clock();
function frame() {
  let dt = min(0.05, clock.getDelta());
  if (running) {
    time += dt;
    tick(dt);
    motes.position.y = sin(time * 0.5);
    let p = player.p,
      length = cam.aspect < 1 ? 4.6 : 3.8;
    for (let i = 0.45; i < length; i += 0.15)
      if (
        walls.some(
          ([x, z, w, d]) =>
            abs(p.x + i * sin(yaw) - x) < w && abs(p.z + i * cos(yaw) - z) < d,
        )
      ) {
        length = i;
        break;
      }
    cam.position.set(
      p.x + length * sin(yaw) + 0.54 * cos(yaw),
      2.17 + length * 0.25,
      p.z + length * cos(yaw) - 0.54 * sin(yaw),
    );
    cam.lookAt(
      p.x - sin(yaw) * 3 + 0.54 * cos(yaw),
      1.24,
      p.z - cos(yaw) * 3 - 0.54 * sin(yaw),
    );
    sky.position.copy(cam.position);
    renderer.render(scene, cam);
    hud();
  }
  requestAnimationFrame(frame);
}
frame();
