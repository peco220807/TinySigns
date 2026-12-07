"""Признаки руки из JSONL, полученного extract_landmarks.mjs.

Признаки кадра (69 чисел):
- 63: 21 точка worldLandmarks (3D, метры) после нормализации:
  левая рука зеркалится в правую (x → −x), начало координат — запястье,
  масштаб — расстояние от запястья до основания среднего пальца;
- 6: признаки правил приложения — сгибание пяти пальцев и угол ладони
  к камере (в градусах, делённых на 180).
"""

import json
from pathlib import Path

import numpy as np

import rules


def load(path):
    """Записи JSONL; если видео обработано несколько раз (повтор после ошибки
    чтения), берётся последняя запись без ошибки."""
    latest = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            try:
                r = json.loads(line)
            except json.JSONDecodeError:
                continue  # недописанная строка, если файл ещё пишется
            if r["id"] not in latest or not r.get("error"):
                latest[r["id"]] = r
    return list(latest.values())


def normalized_points(world, label):
    p = np.asarray(world, dtype=float).copy()
    if label == "Left":
        p[:, 0] *= -1.0  # зеркалим: модель видит все руки как правые
    p -= p[0]
    scale = np.linalg.norm(p[9])
    return p / scale if scale > 0 else p


def frame_features(hand):
    shape = rules.analyze(hand["world"], hand["label"])
    rule_part = [shape["flexion"][f] / 180.0 for f in rules.FINGERS] + [shape["palm_angle"] / 180.0]
    return np.concatenate([normalized_points(hand["world"], hand["label"]).ravel(), rule_part]), shape


def build(records):
    """Таблица кадров: X, метки, видео, человек, часть выборки, формы для правил."""
    X, y, video, user, split, shapes = [], [], [], [], [], []
    no_hand_videos = []
    for r in records:
        hands = [f["hand"] for f in r.get("frames", []) if f.get("hand")]
        if not hands:
            no_hand_videos.append(r)
            continue
        for h in hands:
            x, shape = frame_features(h)
            X.append(x)
            y.append(r["label"])
            video.append(r["id"])
            user.append(r["user"])
            split.append(r["split"])
            shapes.append(shape)
    return {
        "X": np.asarray(X),
        "y": np.asarray(y),
        "video": np.asarray(video),
        "user": np.asarray(user),
        "split": np.asarray(split),
        "shapes": shapes,
        "no_hand_videos": no_hand_videos,
        "records": records,
    }


def load_bukva():
    """Видео Bukva: первый проход (весь кадр, как в приложении) и, где руки не
    нашлось, второй проход по фрагментам кадра. У каждого видео поле method:
    'full' — рука найдена во всём кадре; 'crops' — только во фрагментах;
    'none' — не найдена; 'error' — видео не прочиталось."""
    out = output_dir()
    records = load(out / "landmarks_bukva.jsonl")
    crops_path = out / "landmarks_bukva-crops.jsonl"
    crops = {r["id"]: r for r in load(crops_path)} if crops_path.exists() else {}
    for r in records:
        if r.get("error"):
            r["method"] = "error"
        elif any(f["hand"] for f in r["frames"]):
            r["method"] = "full"
        elif r["id"] in crops and any(f["hand"] for f in crops[r["id"]].get("frames", [])):
            r["method"] = "crops"
            r["frames"] = crops[r["id"]]["frames"]
        else:
            r["method"] = "none"
    return records


def output_dir():
    return Path(__file__).resolve().parents[1] / "output"
