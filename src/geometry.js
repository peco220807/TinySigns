// Векторная математика для точек руки. Точка: { x, y, z }.

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function length(v) {
  return Math.sqrt(dot(v, v));
}

export function normalize(v) {
  const len = length(v);
  return len === 0 ? { x: 0, y: 0, z: 0 } : { x: v.x / len, y: v.y / len, z: v.z / len };
}

// Угол между векторами в градусах (0..180). Для нулевого вектора — 0.
export function angleBetween(u, v) {
  const lu = length(u);
  const lv = length(v);
  if (lu === 0 || lv === 0) return 0;
  const cos = Math.min(1, Math.max(-1, dot(u, v) / (lu * lv)));
  return (Math.acos(cos) * 180) / Math.PI;
}

// Сгибание в суставе b между отрезками a→b и b→c, в градусах.
// 0° — отрезки на одной прямой (сустав разогнут).
export function jointFlexion(a, b, c) {
  return angleBetween(sub(b, a), sub(c, b));
}
