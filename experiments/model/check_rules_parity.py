"""Проверка, что rules.py даёт те же результаты, что src/handshape.js.

Запуск из корня репозитория: python experiments/model/check_rules_parity.py
Нужен Node.js. Данные: tests/fixtures/woman_hands.json (точки рук с фото).
"""

import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import rules  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
JS = """
import { readFileSync } from 'node:fs';
import { analyzeHand } from './src/handshape.js';
import { checkShape } from './src/check.js';
import { SHAPES } from './src/shapes.js';
const fx = JSON.parse(readFileSync('tests/fixtures/woman_hands.json', 'utf8'));
console.log(JSON.stringify([0, 1].map((i) => {
  const shape = analyzeHand(fx, i);
  return { ...shape, checks: Object.fromEntries(SHAPES.map((s) => [s.id, checkShape(shape, s).code])), shapes: SHAPES };
})));
"""


def main():
    js = json.loads(subprocess.run(["node", "--input-type=module", "-e", JS], cwd=ROOT,
                                   capture_output=True, text=True, check=True).stdout)
    fx = json.loads((ROOT / "tests/fixtures/woman_hands.json").read_text(encoding="utf-8"))
    ok = True
    for i, ref in enumerate(js):
        world = [[p["x"], p["y"], p["z"]] for p in fx["worldLandmarks"][i]]
        py = rules.analyze(world, fx["handedness"][i][0]["categoryName"])
        checks = [("hand", py["hand"], ref["hand"]), ("palm", py["palm"], ref["palm"]["facing"]),
                  ("palm_angle", round(py["palm_angle"], 6), round(ref["palm"]["angle"], 6))]
        for f in rules.FINGERS:
            checks.append((f, round(py["flexion"][f], 6), round(ref["fingers"][f]["flexion"], 6)))
            checks.append((f + " state", py["states"][f], ref["fingers"][f]["state"]))
        for ref_shape in ref["shapes"]:
            checks.append((f"check {ref_shape['id']}", rules.check(py, ref_shape), ref["checks"][ref_shape["id"]]))
        for name, a, b in checks:
            if a != b:
                ok = False
                print(f"рука {i}: {name}: python={a} js={b}")
    print("Совпадает с приложением" if ok else "Есть расхождения")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
