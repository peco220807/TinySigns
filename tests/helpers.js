// Синтетическая рука для тестов: 21 точка в координатах, похожих на
// worldLandmarks MediaPipe (метры, x вправо, y вниз, z от камеры).
// Ладонь лежит в плоскости z = 0, пальцы направлены вверх (−y),
// указательный справа (+x). Для правой руки это ладонь к камере.

const SEG = 0.03;
const BASES = {
  1: { x: 0.03, y: -0.02 },
  5: { x: 0.025, y: -0.08 },
  9: { x: 0.005, y: -0.085 },
  13: { x: -0.012, y: -0.08 },
  17: { x: -0.028, y: -0.07 },
};
const FINGER_BASE = { thumb: 1, index: 5, middle: 9, ring: 13, pinky: 17 };

// flex: { index: [мcp, pip, dip], thumb: [mcp, ip], ... } в градусах.
// Пальцы сгибаются к +z или −z (направление на величину сгибания не влияет).
export function makeHand(flex = {}) {
  const pts = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  for (const [finger, base] of Object.entries(FINGER_BASE)) {
    const b = BASES[base];
    const len = Math.hypot(b.x, b.y);
    const d = { x: b.x / len, y: b.y / len };
    const angles = flex[finger] ?? (finger === 'thumb' ? [0, 0] : [0, 0, 0]);
    pts[base] = { x: b.x, y: b.y, z: 0 };

    // У большого пальца первая точка цепочки (1) не сустав: точка 2 продолжает
    // направление запястье → 1, сгибание начинается в точке 2.
    let p = pts[base];
    let phi = 0;
    let idx = base;
    const steps = finger === 'thumb' ? [0, ...angles] : angles;
    for (const a of steps) {
      phi += (a * Math.PI) / 180;
      const dir = { x: d.x * Math.cos(phi), y: d.y * Math.cos(phi), z: Math.sin(phi) };
      idx += 1;
      p = { x: p.x + dir.x * SEG, y: p.y + dir.y * SEG, z: p.z + dir.z * SEG };
      pts[idx] = p;
    }
  }
  return pts;
}

// Поворот всех точек вокруг оси y на угол в градусах.
export function rotateY(points, deg) {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return points.map((p) => ({ x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c }));
}

// Зеркало по x: из правой руки получается левая с той же стороной ладони к камере.
export function mirrorX(points) {
  return points.map((p) => ({ x: -p.x, y: p.y, z: p.z }));
}
