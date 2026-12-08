// Конфетти на canvas поверх страницы — без библиотек.
// Если в системе включено «уменьшение движения», конфетти не показывается.

const COLORS = ['#ff5d8f', '#ffb703', '#3ec300', '#4cc9f0', '#7c5cff', '#ff7b00'];

export function createConfetti(canvas) {
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let pieces = [];
  let running = false;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function frame() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    pieces = pieces.filter((p) => p.life > 0 && p.y < innerHeight + 20);
    for (const p of pieces) {
      p.vy += 0.25;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.spin;
      p.life -= 1;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, p.life / 30);
      ctx.fillStyle = p.color;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      }
      ctx.restore();
    }
    if (pieces.length) requestAnimationFrame(frame);
    else running = false;
  }

  addEventListener('resize', resize);
  resize();

  return {
    // x, y — точка вылета в координатах окна; count — число кусочков.
    burst({ x = innerWidth / 2, y = innerHeight / 3, count = 80 } = {}) {
      if (reduced?.matches) return;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 4 + Math.random() * 7;
        pieces.push({
          x, y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 5,
          size: 6 + Math.random() * 8,
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 0.3,
          color: COLORS[i % COLORS.length],
          round: Math.random() < 0.3,
          life: 90 + Math.random() * 40,
        });
      }
      if (!running) {
        running = true;
        requestAnimationFrame(frame);
      }
    },
  };
}
