# Ash Republic — Chapter I
Alternate history, Virginia, 1868. Former Union scout Isaiah Reed joins an uprising after Confederate victory. Rescue Ruth and Eli, then defeat General Vale. Grant is the planned final opponent, not playable yet.

## Claude handoff
Work only in ash-republic/ on the ash-republic branch. Run python3 -m http.server 8000 from this folder and open http://localhost:8000/dist/. No build. If three.js is absent, install three@0.160.0 and copy node_modules/three/build/three.module.min.js to dist/three.js with its LICENSE.
- dist/index.html contains the HUD, title and touch layout.
- dist/game.js contains procedural Three.js scenery, actor rigs, action(), tick() and camera frame(). Coordinates in meters, forward is negative Z. Sneak behind enemies within 2.65 m to ambush.
- Test WASD, drag, C, J and Space or use touch. Free at the gold marker, fight with allies, retry after death.

## Outbreak update
Select Outbreak for randomized undead waves. Bosses appear every second wave, rotating Warden, Choir, Goliath. F fires with aim assistance, R reloads, Esc pauses. Use saber while reloading. Armory gear, skills, XP and best wave persist in browser localStorage (ash.republic.2). Runs reset on reload. profile.js owns equipment and leveling. cover.js supplies menu artwork. The private hosted build is deployed separately from this branch.
