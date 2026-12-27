/* RoundedBoxGeometry from three.js (examples/jsm/geometries), MIT, copyright three.js authors. See three-license.txt.
   Cut down for this game: no texture coordinates, and it uses the three.js that is bundled here. */
import { BoxGeometry, Vector3 } from "../three.js";
export function roundedBox(width = 1, height = 1, depth = 1, segments = 1, radius = 0.1) {
  const n = segments * 2 + 1, g = new BoxGeometry(1, 1, 1, n, n, n).toNonIndexed();
  radius = Math.min(width / 2, height / 2, depth / 2, radius);
  const position = new Vector3(), normal = new Vector3(), box = new Vector3(width, height, depth).divideScalar(2).subScalar(radius);
  const P = g.attributes.position.array, N = g.attributes.normal.array, half = 0.5 / n;
  for (let i = 0; i < P.length; i += 3) {
    position.fromArray(P, i); normal.copy(position);
    normal.x -= Math.sign(normal.x) * half; normal.y -= Math.sign(normal.y) * half; normal.z -= Math.sign(normal.z) * half; normal.normalize();
    P[i] = box.x * Math.sign(position.x) + normal.x * radius; P[i + 1] = box.y * Math.sign(position.y) + normal.y * radius; P[i + 2] = box.z * Math.sign(position.z) + normal.z * radius;
    normal.toArray(N, i);
  }
  g.deleteAttribute("uv"); return g;
}
