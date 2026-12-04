/**
 * Router: a desk router with four antennas hinged along its back edge. The
 * antennas turn to aim at the point under the pointer: the nearest one most
 * and in the bright stroke, its neighbours less and a beat later, spreading
 * outwards from it. At rest they stand in an uneven V and the power light is
 * the one bright mark; the five lights beside it blink off in turn, as a
 * router's activity lights do. The slider is how far an antenna may lean, in
 * degrees. The host may call online(false) to put every light out.
 *
 * The pattern: discrete items with a continuous aim. A tween per antenna says
 * how engaged it is (staggered by distance from the chosen one); two springs
 * per antenna follow the aim; the hit test reads the antennas' rest centres.
 */
const {
  Cam, facing, fit, hull, lerp, open, poly, prism, proj, rad, ringAt, rings, run,
  spring, stepS, tween, tset, tval, tdone, reducedMotion, disposer, mk, solid, put, place, pointer, register,
} = HL;

const BX = 120, BY = 78, BZ = 16, BR = 10, BB = 1.8;
const AX = [16, 46, 74, 104], AY = -3, AZ = 18, L = 62, AW = 4.5, AT = 1.6;
// rest lean of each antenna, [along x, along y] in degrees: an uneven V, leaning back
const REST = [[-14, -8], [-5, -3], [6, -4], [16, -10]];
const FALL = [1, 0.62, 0.38, 0.24], STEP = 45, LEDS = 6, LZ = 9, REACH = 90;
// activity lights: one blinks off for BLINK ms, the next one TURN ms later
const TURN = 420, BLINK = 170;

/** Antenna i leaning lx along x and ly along y: a paddle swung about its hinge, as a tapered solid. */
function antenna(P, front, i, lx, ly) {
  const x = AX[i], [ring, inner] = rings(x - AW, AY - AT, x + AW, AY + AT, AT, 0.5);
  const dx = L * Math.sin(rad(lx)), dy = L * Math.sin(rad(ly));
  const z1 = AZ + Math.sqrt(Math.max(L * L - dx * dx - dy * dy, 0));
  const sh = (r) => r.map((q) => ({ ...q, u: q.u + dx, v: q.v + dy }));
  return {
    sil: poly(hull(ringAt(P, ring, AZ).concat(ringAt(P, sh(ring), z1)))),
    crease: open(ringAt(P, run(sh(inner), front), z1)),
  };
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let max = value;

  // Fitted to the body and to every antenna tip at the far end of the slider, leaning any way.
  const C = Cam(45, 0.5, 1.5), M = L * Math.sin(rad(38));
  fit(C, [[0, 0, 0], [BX, BY, 0], [BX, 0, 0], [0, BY, 0], [AX[0] - M, AY, AZ + L], [AX[3] + M, AY, AZ + L],
    [AX[0] - M, AY + M, AZ + L * 0.8], [AX[3] + M, AY - M, AZ + L * 0.8]], 200, 166);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  // hinges first (furthest back), then the body, its base seam and its lights, then the antennas above them
  for (const x of AX) put(solid(g), prism(P, front, ...rings(x - 5.5, -6, x + 5.5, -0.5, 2, 0.6), 11, AZ));
  const [ring, inner] = rings(0, 0, BX, BY, BR, BB);
  put(solid(g), prism(P, front, ring, inner, 0, BZ));
  mk("path", { d: open(ringAt(P, run(ring, front), 4)), class: "nf lo" }, g);
  const leds = [];
  for (let k = 0; k < LEDS; k++) {
    const el = mk("circle", { r: 1.3 }, g);
    place(el, P(BX / 2 - 26 + k * 10.4, BY, LZ));
    leds.push(el);
  }

  const ants = AX.map((_, i) => ({
    el: solid(g),
    e: tween(0),
    sx: spring(REST[i][0]),
    sy: spring(REST[i][1]),
    last: [NaN, NaN],
  }));

  // The antennas' rest centres never move (rule 01): the hit test and the aim both read them.
  const mid = AX.map((x, i) => P(x + (L / 2) * Math.sin(rad(REST[i][0])), AY + (L / 2) * Math.sin(rad(REST[i][1])), AZ + L / 2));
  const hit = (p) => mid.reduce((b, c, i) => (Math.abs(p[0] - c[0]) < Math.abs(p[0] - mid[b][0]) ? i : b), 0);

  function draw(i, lx, ly) {
    const a = ants[i];
    if (Math.abs(lx - a.last[0]) < 0.01 && Math.abs(ly - a.last[1]) < 0.01) return;
    a.last = [lx, ly];
    put(a.el, antenna(P, front, i, lx, ly));
  }

  let act = -1, up = true, blinking = -1;
  /** Lights: out when the router is down; otherwise power bright at rest (dim once an antenna takes the eye), the rest on unless blinking. */
  function lights() {
    leds.forEach((el, k) => {
      const cls = !up ? "dot off" : k === 0 ? (act < 0 ? "dot" : "dot m") : k === blinking ? "dot off" : "dot m";
      if (el.getAttribute("class") !== cls) el.setAttribute("class", cls);
    });
  }
  lights();

  const B = register(stage, (dt, now) => {
    // ambient: the activity lights take turns while the router is up (rule 07: the loop sleeps offscreen)
    const ambient = up && !reducedMotion();
    const b = ambient && now % TURN < BLINK ? 1 + (Math.floor(now / TURN) % (LEDS - 1)) : -1;
    if (b !== blinking) { blinking = b; lights(); }
    let moving = ambient;
    ants.forEach((a, i) => {
      if (stepS(a.sx, dt)) moving = true;
      if (stepS(a.sy, dt)) moving = true;
      if (!tdone(a.e, now)) moving = true;
      const e = tval(a.e, now);
      draw(i, lerp(REST[i][0], a.sx.x, e), lerp(REST[i][1], a.sy.x, e));
    });
    return moving;
  });
  bag.add(B.unregister);

  /** Engages the antennas around a (-1 lets them all go back), staggered outwards from it. */
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    ants.forEach((an, i) => {
      tset(an.e, a < 0 ? 0 : 1, now, Math.abs(i - from) * STEP);
      an.el.sil.classList.toggle("hi", i === a);
    });
    lights();
    read.textContent = a < 0 ? "rest" : "ant " + (a + 1);
  }

  /** Swings every antenna toward the pointer on screen, as far as its distance from the chosen one allows.
   *  At this camera screen right is world (+x, -y) and screen down is (+x, +y), so a sideways aim reads as a swing. */
  function aim(p) {
    ants.forEach((an, i) => {
      const dx = p[0] - mid[i][0], dy = p[1] - mid[i][1], d = Math.hypot(dx, dy) || 1;
      const m = max * FALL[Math.abs(i - act)] * Math.min(1, d / REACH);
      an.sx.t = (m * (dx + dy)) / d / Math.SQRT2;
      an.sy.t = (m * (dy - dx)) / d / Math.SQRT2;
    });
  }

  bag.add(pointer(stage, {
    move: (p) => { setActive(hit(p)); aim(p); B.wake(); },
    leave: () => { setActive(-1); B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());
  B.wake();

  return {
    set: (v) => { max = v; },
    online: (on) => { up = on; blinking = -1; lights(); B.wake(); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "router",
  means: "A router's four antennas turn to aim at the pointer: the nearest one most, its neighbours less and a beat later.",
  rules: [1, 2, 3, 8],
  range: [14, 26, 38],
  tour: [[150, 100], [270, 130], [215, 250], null],
  mount,
});
