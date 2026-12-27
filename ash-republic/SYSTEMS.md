# Systems: items, loot, pets, deeds, net
Each lives in its own file in `dist/` and plugs into `game.js` through `create<Name>(ctx)`. `game.js` builds them in the order items, loot, pets, deeds, net, and puts what they return in `ctx.sys.<name>`. Look other systems up when you need them (`ctx.sys.pets?.unlock?.("raven")`), never while being created.

## What a system may return
Hooks, all optional, called by `run(name, ...)`:
`start(mode)` a run begins ("story", "outbreak", "range") · `clear()` wipe what you put in the world · `tick(dt)` one step of play · `always(dt)` also while the player is falling · `hud()` about 11 times a second · `kill(a, {how, k, by, dir})` by is false when an ally did it · `hurt(n, from)` the player lost n health · `waveStart(n)` · `waveClear(n)` · `freed()` · `end(win, mode)` · `loot(kind, thing)` · `upgrade(gunId, level)` · `event(id, phase)` phase "start" or "end".
Any system may call `ctx.run("loot", ...)`, `ctx.run("upgrade", ...)`, `ctx.run("event", ...)`.

`filters: { name(value, ...info) { return value } }`, asked by `filt()`:
`dealt(n, a, o)` damage by the player (o.how: undefined, "blade", "star", "judgment", "ray"; o.k "head", "torso", "limb"; the ray hits every frame with small n, so multiply, do not add) · `taken(n, from)` 0 cancels the hit · `xp(n, why)` · `cap(n, gun)` · `reload(seconds, gun)` · `regen(1)` stamina · `speed(1)` · `maxHp(n)`; call `ctx.refit()` after changing it.

`panel: { id, label, render(box) }` or a list of them: a tab in the armory. Fill `box` (it is `#list`, styled: an `h3`, then a `div` holding `button`s with `strong`, `em`, `span`; classes `active`, `locked`, `wild`). `#level` and `#progress` above it are yours too. Call `ctx.openPanel(id)` to redraw. `ctx.showObj(object3d, name)` turns something on the stand: set `userData.mid` (Vector3, its middle), `userData.size` (longest side in metres), `userData.tick(dt)`.

## Saving
`ctx.P` is the saved profile. Keep your own state under one key: `P.items`, `P.loot`, `P.pets`, `P.deeds`, `P.net`. Fill in what is missing when you load (old saves have none of it), check types, never throw. Read `ctx.P.<key>` fresh each time: the proving ground swaps the contents and puts them back. `ctx.save()` writes; it does nothing in the proving ground (`ctx.inTrial()`).

## Between systems
- Never give a public function the name of a hook: `run()` would call it.
- `sys.items.give({ scrap, ember })` · `sys.items.roll({ luck = 0, slot })` makes an item without keeping it · `sys.items.add(item)` true when kept, false when the bag is full (then it becomes scrap) · `sys.items.color(rarity)` css colour · items look like `{ id, slot, rarity 0..4, name, ... }`.
- `sys.loot.drop(kind, pos, opts)` puts a pickup in the world. kinds: "scrap", "ember", "powder", "tonic", "item". `sys.loot.chest(pos, tier)` places a chest.
- `sys.pets.unlock(id)` true when new · `sys.pets.ids` · `sys.pets.active` id or null · `sys.pets.make(id)` gives `{ group, update(dt, pos, yaw, speed), free() }`, also used for a teammate's pet.
- `sys.deeds.event` null or `{ id, t }` · `sys.deeds.mirror(ev)` a co-op guest shows the host's event.
- `sys.net.role` null, "host" or "guest". Guests do not spawn enemies or start events. Loot is rolled on each player's own screen.

## On screen
`#feed` pickups (loot) · `#event` event banner and timer (deeds) · `#squad` teammates (net) · `#coop` menu button (net). Phones first: 844×390 and 390×844. Text from other players is set with textContent only.

## Testing
`python3 test/base.py`, and one file per system. `test/lib.py` serves the game and steps it without drawing.
