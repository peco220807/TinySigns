"""Выгрузка классификатора букв для браузера.

Запуск из корня репозитория (после extract_landmarks.mjs):
    python experiments/model/export_model.py

Обучает ту же логистическую регрессию, что и evaluate.py, на тех же людях —
обучающей части официального разбиения Bukva (135 человек). Поэтому метрики
из experiments/results/metrics.md относятся именно к этой модели.

Результат:
- public/models/letter-model.json — модель для src/letter-model.js
  (коэффициенты, нормализация, буквы, авторство и лицензия Bukva);
- tests/fixtures/letter_model_cases.json — ответы модели на руках из
  tests/fixtures/woman_hands.json: тест сверяет с ними расчёт в браузере.
"""

import json
import sys
from datetime import date
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import evaluate  # noqa: E402
import features  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
MODEL_PATH = ROOT / "public/models/letter-model.json"
CASES_PATH = ROOT / "tests/fixtures/letter_model_cases.json"
DIGITS = 7  # знаков после запятой в файле модели

ATTRIBUTION = {
    "dataset": "Bukva: Russian Sign Language Alphabet",
    "authors": "Kvanchiani K., Surovtsev P., Nagaev A., Petrova E., Kapitanov A.",
    "paper": "https://arxiv.org/abs/2410.08675",
    "repository": "https://github.com/ai-forever/bukva",
    "license": "Публичная лицензия с указанием авторства и с сохранением условий "
               "(https://github.com/ai-forever/bukva/blob/main/license/ru.pdf)",
    "changes": "Модель обучена на точках руки MediaPipe, извлечённых из видео Bukva "
               "(25 статических букв, обучающая часть, 135 человек); видео не включены.",
    "note": "В статье Bukva: «We provide the dataset for research purposes only». "
            "Модель распространяется под той же лицензией, что и Bukva.",
}


def softmax(z):
    z = z - z.max()
    e = np.exp(z)
    return e / e.sum()


def predict(model_json, x):
    """Тот же расчёт, что в src/letter-model.js, — по округлённым параметрам."""
    x = (np.asarray(x) - np.asarray(model_json["scaler"]["mean"])) / np.asarray(model_json["scaler"]["scale"])
    z = np.asarray(model_json["coef"]) @ x + np.asarray(model_json["intercept"])
    return softmax(z)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    data = features.build(features.load_bukva())
    train = data["split"] == "train"
    pipe = evaluate.make_models()["Логистическая регрессия"].fit(data["X"][train], data["y"][train])
    scaler, clf = pipe.steps[0][1], pipe.steps[1][1]

    r = lambda a: np.round(np.asarray(a, dtype=float), DIGITS).tolist()  # noqa: E731
    model_json = {
        "format": "tinysigns-letter-logreg/1",
        "created": date.today().isoformat(),
        "letters": [str(c) for c in clf.classes_],
        "features": {
            "points": "21 точка worldLandmarks: левая рука зеркалится (x → −x), начало — запястье, "
                      "масштаб — расстояние от запястья до точки 9; 63 числа x, y, z по точкам",
            "rules": "сгибание пальцев thumb, index, middle, ring, pinky и угол ладони к камере, "
                     "в градусах / 180 (src/handshape.js)",
            "count": int(data["X"].shape[1]),
        },
        "scaler": {"mean": r(scaler.mean_), "scale": r(scaler.scale_)},
        "coef": [r(row) for row in clf.coef_],
        "intercept": r(clf.intercept_),
        "trainedOn": {"videos": int(len(set(data["video"][train]))), "people": int(len(set(data["user"][train]))),
                      "frames": int(train.sum())},
        "evaluation": "experiments/results/metrics.md (20 человек, не входивших в обучение)",
        "attribution": ATTRIBUTION,
    }
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    MODEL_PATH.write_text(json.dumps(model_json, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # Контрольные примеры для теста браузерного расчёта.
    fx = json.loads((ROOT / "tests/fixtures/woman_hands.json").read_text(encoding="utf-8"))
    cases = []
    for i in range(len(fx["worldLandmarks"])):
        hand = {"world": [[p["x"], p["y"], p["z"]] for p in fx["worldLandmarks"][i]],
                "label": fx["handedness"][i][0]["categoryName"]}
        x, _ = features.frame_features(hand)
        p = predict(model_json, x)
        cases.append({"hand": i, "features": np.round(x, 9).tolist(),
                      "probabilities": np.round(p, 9).tolist()})
    CASES_PATH.write_text(json.dumps({"source": "tests/fixtures/woman_hands.json", "cases": cases},
                                     ensure_ascii=False, indent=1), encoding="utf-8")

    # Проверка: округление параметров не меняет ответы на обучающих кадрах.
    sample = data["X"][train][::50]
    same = np.mean([np.argmax(predict(model_json, x)) == i
                    for x, i in zip(sample, np.argmax(pipe.predict_proba(sample), axis=1))])
    print(f"Модель: {MODEL_PATH.relative_to(ROOT)} ({MODEL_PATH.stat().st_size // 1024} КБ), "
          f"букв {len(model_json['letters'])}, признаков {model_json['features']['count']}")
    print(f"Совпадение с sklearn после округления: {same:.1%}")
    print(f"Контрольные примеры: {CASES_PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
