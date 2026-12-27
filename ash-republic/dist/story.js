// A fictional family search notice and a field telegraph at Bell’s Crossing.
export const intro = "Virginia, 1868. The South won. Ruth and Eli hid a list of families torn apart by slavery. Free them before General Vale gets the names.";
export const ending = "By dawn, twelve families have answered Ruth’s wire. The thirteenth reply comes from a burial trench outside Richmond. It opens with Isaiah’s old call sign. The date is tomorrow.";

export function createStory({ T, scene, spawn, notify, gain, timeOfDay, sound }) {
  const well = new T.Vector3(-3.8, 0, 8), key = new T.Vector3(2.9, 0, -13.5);
  const dispatch = document.getElementById("dispatch");
  const state = { stage: "crossing", target: null, objective: "", reset, tick };
  let elapsed, caption, progress, next, beat, reinforcements;
  // Reuse the existing well and supply crate as physical props. No new collision.
  const marker = new T.Group();
  const gold = new T.MeshBasicMaterial({ color: new T.Color(2.6, 1.55, 0.45) });
  const pointer = new T.Mesh(new T.OctahedronGeometry(0.18), gold);
  const ring = new T.Mesh(new T.RingGeometry(0.974, 1, 56), gold);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.045;
  marker.add(pointer, ring);
  const book = new T.Group(), relay = new T.Group();
  book.position.copy(well);
  relay.position.copy(key);
  const cube = new T.BoxGeometry();
  function part(group, x, y, z, w, h, d, color) {
    const item = new T.Mesh(cube, new T.MeshStandardMaterial({ color, roughness: 0.64 }));
    item.position.set(x, y, z);
    item.scale.set(w, h, d);
    group.add(item);
    return item;
  }
  part(book, 0.36, 0.87, 0.49, 0.34, 0.08, 0.24, 0x6f251c);
  part(book, 0.36, 0.92, 0.49, 0.32, 0.032, 0.22, 0xffdea0);
  part(relay, 0, 0.86, 0, 0.56, 0.09, 0.36, 0x5d3521);
  for (const x of [-0.18, -0.06]) part(relay, x, 0.99, 0, 0.10, 0.16, 0.16, 0xaf6438);
  part(relay, 0.1, 0.98, 0, 0.04, 0.16, 0.06, 0xc8a959);
  const lever = part(relay, 0.1, 1.065, 0, 0.34, 0.035, 0.06, 0xf1cd75);
  scene.add(book, relay, marker);

  function say(line, duration = 5) {
    caption = duration;
    if (!dispatch) return notify(line, duration);
    dispatch.textContent = line;
    dispatch.hidden = false;
  }

  function reset() {
    state.stage = "crossing";
    state.target = null;
    state.objective = "";
    elapsed = caption = progress = next = beat = reinforcements = 0;
    book.visible = relay.visible = marker.visible = false;
    lever.rotation.z = 0;
    if (dispatch) dispatch.hidden = true;
  }

  function point(stage, target, radius, label) {
    state.stage = stage;
    state.target = target;
    state.objective = label;
    marker.position.copy(target);
    ring.scale.setScalar(radius);
    marker.visible = true;
  }

  function tick(dt, player, free, boss, foes, hazards) {
    elapsed += dt;
    if (caption > 0 && (caption -= dt) <= 0 && dispatch) dispatch.hidden = true;
    if (marker.visible) {
      pointer.position.y = (book.visible ? 3.15 : 1.95) + Math.sin(elapsed * 3) * 0.12;
      pointer.rotation.y = elapsed * 2;
    }
    switch (state.stage) {
      case "crossing":
        if (!free || boss?.role !== "vale" || boss.hp > 0) break;
        timeOfDay("night");
        book.visible = relay.visible = true;
        point("well", well, 2.4, "Find Ruth’s book at the well");
        say("Ruth · I wrote down every name I heard at auction.\nMy sister’s on the last page. Get the book.");
        player.hp = player.max;
        next = elapsed + 2;
        break;
      case "well":
        if (elapsed >= next) {
          spawn("dead");
          spawn("dead");
          next = Infinity;
        }
        if (player.p.distanceTo(well) > 2.4) break;
        book.visible = false;
        gain(35, "Family register recovered");
        point("wire", key, 4, "Reach the field telegraph");
        say("Eli · The Richmond operator runs a search column.\nGet me to Vale’s wire. I’ll send the names.");
        spawn("runner");
        spawn("dead");
        break;
      case "wire":
        if (player.p.distanceTo(key) > 4) break;
        state.stage = "send";
        say("Eli · Keep close while I send.\nIf we pull back, I’ll pick up where I left off.");
        break;
      case "send": {
        const inside = player.p.distanceTo(key) <= 4;
        if (inside) {
          progress += dt;
          beat -= dt;
          if (beat <= 0) {
            sound("click", 0.48);
            beat = Math.floor(progress * 3) % 3 ? 0.17 : 0.45;
          }
          if (progress >= reinforcements * 3 && reinforcements < 4) {
            spawn(reinforcements % 2 ? "dead" : "runner");
            reinforcements++;
          }
        }
        lever.rotation.z = inside && beat < 0.09 ? -0.2 : 0;
        state.objective = (inside ? "Hold the wire" : "Return to the wire") + " · " + Math.min(100, Math.floor(progress / 12 * 100)) + "%";
        if (progress < 12) break;
        marker.visible = false;
        lever.rotation.z = 0;
        gain(55, "Message sent");
        player.hp = Math.min(player.max, player.hp + 45);
        const choir = spawn("oracle");
        state.target = choir.p;
        state.stage = "choir";
        state.objective = "Silence the Choir";
        say("Ruth · It’s answering in my sister’s voice.\nShe never called me Ruth.");
        break;
      }
      case "choir": {
        const survivor = foes.find(a => a.hp > 0 && a.big) || foes.find(a => a.hp > 0);
        if (survivor) {
          state.target = survivor.p;
          state.objective = survivor.big ? "Silence the Choir" : "Clear the road";
          break;
        }
        if (hazards.length) break;
        gain(75, "Bell’s Crossing liberated");
        say("Richmond · For my little Cricket. I’m alive.\nRuth · That’s her.");
        state.stage = "liberated";
        return true;
      }
    }
    return false;
  }
  reset();
  return state;
}
