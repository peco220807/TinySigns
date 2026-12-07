"""Перенос правил приложения на Python: src/handshape.js и src/check.js.

Пороги и формулы совпадают с приложением (значения на 2026-12-07).
Совпадение результатов проверяется скриптом check_rules_parity.py.
"""

import numpy as np

FINGERS = ["thumb", "index", "middle", "ring", "pinky"]
CHAINS = {
    "thumb": [1, 2, 3, 4],
    "index": [0, 5, 6, 7, 8],
    "middle": [0, 9, 10, 11, 12],
    "ring": [0, 13, 14, 15, 16],
    "pinky": [0, 17, 18, 19, 20],
}
# src/handshape.js: FLEXION_THRESHOLDS, PALM_THRESHOLDS
FLEXION_THRESHOLDS = {"thumb": (40.0, 90.0), "long": (80.0, 150.0)}  # (straight, bent)
PALM_THRESHOLDS = {"toward": 50.0, "away": 130.0}
# src/check.js: TOLERANCE
TOLERANCE = 10.0
STATES = ["straight", "half", "bent"]
PALM_VALUES = ["toward_camera", "away_from_camera", "side"]


def _angle(u, v):
    lu, lv = np.linalg.norm(u), np.linalg.norm(v)
    if lu == 0 or lv == 0:
        return 0.0
    cos = np.clip(np.dot(u, v) / (lu * lv), -1.0, 1.0)
    return float(np.degrees(np.arccos(cos)))


def thresholds(finger):
    return FLEXION_THRESHOLDS["thumb" if finger == "thumb" else "long"]


def finger_flexion(points, finger):
    chain = CHAINS[finger]
    total = 0.0
    for i in range(1, len(chain) - 1):
        a, b, c = points[chain[i - 1]], points[chain[i]], points[chain[i + 1]]
        total += _angle(b - a, c - b)
    return total


def flexion_state(finger, flexion):
    straight, bent = thresholds(finger)
    if flexion < straight:
        return "straight"
    if flexion < bent:
        return "half"
    return "bent"


def hand_from_label(label):
    return {"Left": "left", "Right": "right"}.get(label)


def palm_angle(points, hand):
    """Угол между нормалью ладони и направлением на камеру, градусы."""
    n = np.cross(points[5] - points[0], points[17] - points[0])
    norm = np.linalg.norm(n)
    n = n / norm if norm else n
    toward = n[2] if hand == "left" else -n[2]
    return float(np.degrees(np.arccos(np.clip(toward, -1.0, 1.0))))


def palm_facing(angle):
    if angle < PALM_THRESHOLDS["toward"]:
        return "toward_camera"
    if angle > PALM_THRESHOLDS["away"]:
        return "away_from_camera"
    return "side"


def analyze(world, label):
    """Форма руки как в analyzeHand: world — массив 21×3 (worldLandmarks)."""
    pts = np.asarray(world, dtype=float)
    hand = hand_from_label(label)
    flex = {f: finger_flexion(pts, f) for f in FINGERS}
    angle = palm_angle(pts, hand)
    return {
        "hand": hand,
        "flexion": flex,
        "states": {f: flexion_state(f, flex[f]) for f in FINGERS},
        "palm_angle": angle,
        "palm": palm_facing(angle),
    }


def allowed_flexion(finger, state):
    straight, bent = thresholds(finger)
    if state == "straight":
        return 0.0, straight + TOLERANCE
    if state == "half":
        return straight - TOLERANCE, bent + TOLERANCE
    return bent - TOLERANCE, float("inf")


def palm_matches(angle, target):
    if target == "toward_camera":
        return angle < PALM_THRESHOLDS["toward"] + TOLERANCE
    if target == "away_from_camera":
        return angle > PALM_THRESHOLDS["away"] - TOLERANCE
    return PALM_THRESHOLDS["toward"] - TOLERANCE < angle < PALM_THRESHOLDS["away"] + TOLERANCE


def check(shape, reference):
    """Как checkShape: возвращает код (без HAND_NOT_VISIBLE — его решает вызывающий)."""
    if not palm_matches(shape["palm_angle"], reference["palm"]):
        return "PALM_TURNED"
    worst, worst_by = None, 0.0
    for f in FINGERS:
        lo, hi = allowed_flexion(f, reference["fingers"][f])
        x = shape["flexion"][f]
        if x > hi and x - hi > worst_by:
            worst, worst_by = "FINGER_NOT_STRAIGHT", x - hi
        elif x < lo and lo - x > worst_by:
            worst, worst_by = "FINGER_NOT_BENT", lo - x
    return worst or "OK"


def mismatch(shape, reference):
    """Насколько форма руки далека от эталона, в градусах (0 — проверка даёт OK).

    Нужна, чтобы правила могли выбрать «ближайшую» букву при классификации.
    Сумма выходов пальцев за допустимые диапазоны + выход угла ладони за диапазон.
    """
    total = 0.0
    for f in FINGERS:
        lo, hi = allowed_flexion(f, reference["fingers"][f])
        x = shape["flexion"][f]
        total += max(0.0, x - hi) + max(0.0, lo - x)
    a, t = shape["palm_angle"], reference["palm"]
    if t == "toward_camera":
        total += max(0.0, a - (PALM_THRESHOLDS["toward"] + TOLERANCE))
    elif t == "away_from_camera":
        total += max(0.0, (PALM_THRESHOLDS["away"] - TOLERANCE) - a)
    else:
        total += max(0.0, (PALM_THRESHOLDS["toward"] - TOLERANCE) - a)
        total += max(0.0, a - (PALM_THRESHOLDS["away"] + TOLERANCE))
    return total
