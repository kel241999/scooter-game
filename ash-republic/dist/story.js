import {speak} from "./voices.js";
import { fieldProp, skinMat } from "./people.js";
// A fictional family search notice and a field telegraph at Bell’s Crossing.
export const intro = "Virginia, 1868. Freeman Yard. Catcher Freeman, Ruth and Eli have spent their lives enslaved here. Tonight Ruth has the key.";
export const ending = "By dawn, twelve families have answered Ruth’s wire. The thirteenth reply comes from a burial trench outside Richmond. It opens with Catcher’s childhood nickname. The date is tomorrow.";

export function createStory({ T, scene, spawn, notify, gain, timeOfDay, sound, callArmy, confrontOwners, reachCrossing }) {
  const well = new T.Vector3(-3.8, 0, 8), key = new T.Vector3(2.9, 0, -13.5);
  const dispatch = document.getElementById("dispatch");
  const state = { stage: "crossing", target: null, objective: "", reset, tick, beginEscape, openGate };
  let elapsed, caption, progress, next, beat, reinforcements;
  // Reuse the existing well and supply crate as physical props. No new collision.
  const marker = new T.Group();
  const gold = new T.MeshBasicMaterial({ color: new T.Color(2.6, 1.55, 0.45) });
  const pointer = new T.Mesh(new T.OctahedronGeometry(0.18), gold);
  const ring = new T.Mesh(new T.RingGeometry(0.974, 1, 56), gold);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.045;
  marker.add(pointer, ring);
  const finish = skinMat(0, true);
  finish.userData.uDirt.value = 0;
  const book = fieldProp("register", finish), relay = fieldProp("relay", finish);
  book.position.copy(well).add(new T.Vector3(0.38, 0.83, 0.55));
  book.rotation.y = 0.60;
  relay.position.copy(key).y = 0.815;
  relay.rotation.y = 0.3;
  const lever = fieldProp("lever", finish);
  lever.position.set(0.077, 0.131, 0.067);
  relay.add(lever);
  scene.add(book, relay, marker);

  function say(line, duration = 5) {
    caption = duration;speak(line);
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

  function beginEscape(lock) {
    point("escape", lock, 1, "Unlock the gate · Blade / J");
    say("Ruth · Catcher, take the key. I’ll get Eli. Turn it when you’re ready.", 8);
  }

  function openGate() {
    point("packing", new T.Vector3(5,0,-4.5), 1.8, "Reach Ruth’s stash in the packing shed");
    say("Ruth · Under the shed roof, across the green. I hid cartridges there for all three of us.");
  }

  function alarm() {
    confrontOwners();
    marker.visible = false;
    state.stage = "owners";
    state.target = null;
    state.objective = "Defeat the Mercer brothers";
    say("Silas Mercer · Send for Vale! Tell him the yard is in revolt!\nEli · Catcher, we’ll cover you.", 7);
    next = elapsed + 9;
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
      case "packing":
        if (player.p.distanceTo(state.target) < 1.8) {
          gain(15, "Recovered Ruth’s supplies");
          player.hp = player.max;
          alarm();
        }
        break;
      case "owners": {
        if (elapsed >= next) {
          callArmy();
          next = Infinity;
          say("Ruth · Army on the north road. Stay together!");
        }
        const owners = foes.filter(a => a.ownerName && a.hp > 0);
        const target = owners[0];
        if (target) {
          state.target = target.p;
          state.objective = "Defeat " + target.ownerName + " · " + (2 - owners.length) + "/2";
        } else {
          state.target = boss?.p;
          state.objective = "Hold the yard with Ruth and Eli";
          if (next === Infinity) {
            state.stage = "crossing";
            state.objective = "Defeat General Vale";
          }
        }
        break;
      }
      case "crossing":
        if (!free || boss?.role !== "vale" || boss.hp > 0) break;
        reachCrossing?.();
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
        const press = inside && beat < 0.09 ? -0.19 : 0;
        lever.rotation.z += (press - lever.rotation.z) * (1 - Math.exp(-45 * dt));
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
