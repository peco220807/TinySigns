"""Классификатор статических букв РЖЯ по точкам руки и сравнение с правилами.

Запуск из корня репозитория (после extract_landmarks.mjs):
    python experiments/model/evaluate.py

Оценка только по людям: один человек не попадает одновременно в обучение
и в проверку. Основная оценка — официальное разбиение Bukva (тест — 20 человек,
не пересекающихся с обучением); дополнительно — GroupKFold по людям.
Результат: experiments/results/metrics.md (таблица для README) и
experiments/output/metrics.json (подробно, не в git).
"""

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

sys.path.insert(0, str(Path(__file__).parent))
import features  # noqa: E402
import rules  # noqa: E402

sys.path.insert(0, str(Path(__file__).parents[1] / "bukva"))
from letters import STATIC_LETTERS  # noqa: E402

SEED = 0
ROOT = Path(__file__).resolve().parents[2]
RESULTS = Path(__file__).resolve().parents[1] / "results"


def make_models():
    return {
        "Логистическая регрессия": make_pipeline(
            StandardScaler(), LogisticRegression(C=1.0, max_iter=3000, random_state=SEED)
        ),
        "Дерево решений (глубина 8)": DecisionTreeClassifier(max_depth=8, min_samples_leaf=5, random_state=SEED),
    }


# ---------- модель ----------

def video_predictions(model, data, mask):
    """Предсказание на видео: среднее вероятностей по кадрам с рукой."""
    proba = model.predict_proba(data["X"][mask])
    classes = model.classes_
    by_video = defaultdict(list)
    for p, v in zip(proba, data["video"][mask]):
        by_video[v].append(p)
    return {v: classes[np.argmax(np.mean(ps, axis=0))] for v, ps in by_video.items()}, \
           {v: [classes[i] for i in np.argsort(-np.mean(ps, axis=0))[:3]] for v, ps in by_video.items()}


# ---------- правила ----------

def derive_templates(data, mask):
    """Шаблон буквы из обучающих кадров: самое частое состояние каждого пальца
    и самое частое положение ладони. Это НЕ эталон носителя: шаблоны выведены
    из данных и нужны только чтобы проверить механизм правил на тех же людях."""
    per_letter = defaultdict(list)
    for s, y in zip(np.asarray(data["shapes"], dtype=object)[mask], data["y"][mask]):
        per_letter[y].append(s)
    templates = {}
    for letter, shapes in per_letter.items():
        templates[letter] = {
            "palm": Counter(s["palm"] for s in shapes).most_common(1)[0][0],
            "fingers": {f: Counter(s["states"][f] for s in shapes).most_common(1)[0][0] for f in rules.FINGERS},
        }
    return templates


def template_key(t):
    return (t["palm"],) + tuple(t["fingers"][f] for f in rules.FINGERS)


def rules_video_results(data, mask, templates):
    """Для каждого видео: множество ближайших букв (ничьи возможны) и доля
    кадров с OK для каждой буквы."""
    letters = sorted(templates)
    cost = defaultdict(lambda: np.zeros(len(letters)))
    ok = defaultdict(lambda: np.zeros(len(letters)))
    n = Counter()
    for s, v in zip(np.asarray(data["shapes"], dtype=object)[mask], data["video"][mask]):
        cost[v] += [rules.mismatch(s, templates[l]) for l in letters]
        ok[v] += [rules.check(s, templates[l]) == "OK" for l in letters]
        n[v] += 1
    out = {}
    for v in cost:
        best = cost[v].min()
        out[v] = {
            "nearest": [l for l, c in zip(letters, cost[v]) if np.isclose(c, best)],
            "ok_share": dict(zip(letters, ok[v] / n[v])),
        }
    return out


# ---------- метрики ----------

def video_truth(data, mask):
    return {v: y for v, y in zip(data["video"][mask], data["y"][mask])}


def by_method(data, correct):
    """Точность отдельно по способу, которым найдена рука ('full' / 'crops')."""
    groups = defaultdict(list)
    for v, c in correct.items():
        groups[data["method"][v]].append(c)
    return {m: {"accuracy": float(np.mean(cs)), "videos": len(cs)} for m, cs in groups.items()}


def per_class(truth, correct):
    """correct[v] — доля правильности видео (0..1; у правил бывает дробной из-за ничьих)."""
    acc = defaultdict(list)
    for v, y in truth.items():
        acc[y].append(correct[v])
    return {l: float(np.mean(acc[l])) for l in sorted(acc)}


def confusion(truth, pred, labels):
    idx = {l: i for i, l in enumerate(labels)}
    m = np.zeros((len(labels), len(labels)), dtype=int)
    for v, y in truth.items():
        m[idx[y], idx[pred[v]]] += 1
    return m


def official_split(data):
    train = data["split"] == "train"
    test = data["split"] == "test"
    truth = video_truth(data, test)
    no_hand_test = [r for r in data["no_hand_videos"] if r["split"] == "test"]
    res = {"test_videos_with_hand": len(truth), "test_videos_without_hand": len(no_hand_test),
           "train_users": int(len(set(data["user"][train]))), "test_users": int(len(set(data["user"][test]))),
           "user_overlap": int(len(set(data["user"][train]) & set(data["user"][test])))}

    models = {}
    for name, model in make_models().items():
        model.fit(data["X"][train], data["y"][train])
        pred, top3 = video_predictions(model, data, test)
        correct = {v: float(pred[v] == truth[v]) for v in truth}
        res[name] = {
            "by_method": by_method(data, correct),
            "accuracy": float(np.mean(list(correct.values()))),
            "accuracy_all_videos": float(sum(correct.values()) / (len(truth) + len(no_hand_test))),
            "top3": float(np.mean([truth[v] in top3[v] for v in truth])),
            "per_class": per_class(truth, correct),
            "confusion": confusion(truth, pred, sorted(STATIC_LETTERS)).tolist(),
            # Как приложение: «засчитать», если модель называет нужную букву.
            "verify_tpr": float(np.mean(list(correct.values()))),
            "verify_far": float(np.mean([pred[v] != truth[v] for v in truth]) / (len(STATIC_LETTERS) - 1)),
        }
        models[name] = model

    templates = derive_templates(data, train)
    keys = Counter(template_key(t) for t in templates.values())
    rr = rules_video_results(data, test, templates)
    correct = {v: (1.0 / len(rr[v]["nearest"]) if truth[v] in rr[v]["nearest"] else 0.0) for v in truth}
    tpr = np.mean([rr[v]["ok_share"][truth[v]] >= 0.5 for v in truth])
    far = np.mean([rr[v]["ok_share"][l] >= 0.5 for v in truth for l in templates if l != truth[v]])
    res["Правила (шаблоны из данных)"] = {
        "by_method": by_method(data, correct),
        "accuracy": float(np.mean(list(correct.values()))),
        "accuracy_all_videos": float(sum(correct.values()) / (len(truth) + len(no_hand_test))),
        "per_class": per_class(truth, correct),
        "verify_tpr": float(tpr),
        "verify_far": float(far),
        "distinct_templates": len(keys),
        "letters_sharing_template": sorted(
            ["".join(sorted(l for l, t in templates.items() if template_key(t) == k)) for k, c in keys.items() if c > 1]
        ),
        "templates": templates,
    }
    return res, models, templates


def group_cv(data, folds=5):
    """GroupKFold по людям на всех статических видео Bukva; точность по видео."""
    gkf = GroupKFold(n_splits=folds)
    scores = defaultdict(list)
    vids = np.unique(data["video"])
    for tr_idx, te_idx in gkf.split(data["X"], data["y"], groups=data["user"]):
        train = np.zeros(len(data["y"]), bool)
        train[tr_idx] = True
        test = ~train
        truth = video_truth(data, test)
        for name, model in make_models().items():
            model.fit(data["X"][train], data["y"][train])
            pred, _ = video_predictions(model, data, test)
            scores[name].append(np.mean([pred[v] == truth[v] for v in truth]))
        templates = derive_templates(data, train)
        rr = rules_video_results(data, test, templates)
        scores["Правила (шаблоны из данных)"].append(
            np.mean([(1.0 / len(rr[v]["nearest"]) if truth[v] in rr[v]["nearest"] else 0.0) for v in truth]))
    return {k: {"mean": float(np.mean(v)), "std": float(np.std(v))} for k, v in scores.items()}, len(vids)


def leaky_frame_cv(data, folds=5):
    """Для сравнения: случайное разбиение по КАДРАМ без учёта людей.
    Один человек (и даже одно видео) попадает и в обучение, и в проверку —
    так делать нельзя; цифра показывает, насколько это завышает результат."""
    skf = StratifiedKFold(n_splits=folds, shuffle=True, random_state=SEED)
    model = make_models()["Логистическая регрессия"]
    acc = []
    for tr, te in skf.split(data["X"], data["y"]):
        model.fit(data["X"][tr], data["y"][tr])
        acc.append(np.mean(model.predict(data["X"][te]) == data["y"][te]))
    group = []
    for tr, te in GroupKFold(n_splits=folds).split(data["X"], data["y"], groups=data["user"]):
        model.fit(data["X"][tr], data["y"][tr])
        group.append(np.mean(model.predict(data["X"][te]) == data["y"][te]))
    return {"random_frames": float(np.mean(acc)), "grouped_by_user": float(np.mean(group))}


def samples_test(models, templates):
    path = features.output_dir() / "landmarks_samples-test.jsonl"
    if not path.exists():
        return None
    data = features.build(features.load(path))
    out = {"videos": len(data["records"]), "without_hand": [r["id"] for r in data["no_hand_videos"]], "rows": []}
    if len(data["y"]) == 0:
        return out
    mask = np.ones(len(data["y"]), bool)
    model = models["Логистическая регрессия"]
    pred, top3 = video_predictions(model, data, mask)
    rr = rules_video_results(data, mask, templates)
    truth = video_truth(data, mask)
    for v in sorted(truth):
        out["rows"].append({"video": v, "true": truth[v], "model": pred[v], "model_top3": top3[v],
                            "rules_nearest": rr[v]["nearest"], "rules_ok_true": rr[v]["ok_share"][truth[v]]})
    return out


# ---------- отчёт ----------

def pct(x):
    return f"{100 * x:.1f}%"


def write_markdown(res, cv, n_videos, leak, st, info):
    L = sorted(STATIC_LETTERS)
    names = ["Логистическая регрессия", "Дерево решений (глубина 8)", "Правила (шаблоны из данных)"]
    o = res
    lines = ["# Результаты эксперимента", "",
             "Сгенерировано скриптом `experiments/model/evaluate.py`. Прототип: данные Bukva и записи "
             "разработчика, а не проверенные эталоны носителей.", "",
             "## Данные", "",
             f"- Статические буквы: {len(L)} ({''.join(L)}); динамические исключены.",
             f"- Видео Bukva с найденной рукой: {info['videos_with_hand']} из {info['videos_total']}; "
             f"кадров с рукой: {info['frames']}.",
             f"- Как найдена рука (все видео): во всём кадре — {info['by_method'].get('full', 0)}, только во "
             f"фрагментах кадра — {info['by_method'].get('crops', 0)}, не найдена — {info['by_method'].get('none', 0)}, "
             f"видео не прочиталось — {info['by_method'].get('error', 0)}.",
             f"- Официальное разбиение Bukva: обучение — {o['train_users']} чел., проверка — "
             f"{o['test_users']} чел., общих людей: {o['user_overlap']}.",
             f"- Видео проверки: {o['test_videos_with_hand']} с рукой, {o['test_videos_without_hand']} без руки "
             "(в «точности по всем видео» считаются ошибкой).", "",
             "## Итог (проверка на людях, которых не было в обучении)", "",
             "| Метод | Точность по видео с рукой | Точность по всем видео | Top-3 | "
             "GroupKFold по людям (5 фолдов) | "
             "Засчитано верно (TPR) | Засчитано ошибочно (FAR) |",
             "| --- | --- | --- | --- | --- | --- | --- |"]
    for n in names:
        r = o[n]
        top3 = pct(r["top3"]) if "top3" in r else "—"
        lines.append(f"| {n} | {pct(r['accuracy'])} | {pct(r['accuracy_all_videos'])} | {top3} | "
                     f"{pct(cv[n]['mean'])} ± {pct(cv[n]['std'])} | {pct(r['verify_tpr'])} | {pct(r['verify_far'])} |")
    rr = o["Правила (шаблоны из данных)"]
    lines += ["", "- **TPR** — доля видео, где показана буква X и проверка по букве X её засчитала "
              "(как «Получилось!» в уроке). Для правил: OK хотя бы в половине кадров. Для модели: "
              "модель называет букву X.",
              "- **FAR** — доля пар «показана буква Y, проверяем букву X ≠ Y», где проверка всё равно засчитала.",
              f"- У правил ничьи (несколько букв с одинаковым шаблоном) засчитаны как угадывание: "
              f"1/k, если верная буква среди k ближайших. Различных шаблонов: {rr['distinct_templates']} на "
              f"{len(L)} букв; буквы с общим шаблоном: {', '.join(rr['letters_sharing_template']) or 'нет'}.",
              f"- Для сравнения, логистическая регрессия на кадрах: случайное разбиение по кадрам (без учёта "
              f"людей) — {pct(leak['random_frames'])}, разбиение по людям — {pct(leak['grouped_by_user'])}. "
              "Разница — это завышение, которое даёт смешивание людей.", "",
              "## Точность по способу поиска руки (официальное разбиение)", "",
              "Во всём кадре — так, как работает приложение. Фрагменты — запасной способ для видео, "
              "где человек далеко от камеры и рука мелкая.", "",
              "| Метод | Рука во всём кадре | Рука только во фрагментах |", "| --- | --- | --- |"]
    for n in names:
        bm = o[n]["by_method"]
        cell = lambda m: f"{pct(bm[m]['accuracy'])} ({bm[m]['videos']} видео)" if m in bm else "—"
        lines.append(f"| {n} | {cell('full')} | {cell('crops')} |")
    lines += ["",
              "## Точность по буквам (официальное разбиение, видео с рукой)", "",
              "| Буква | " + " | ".join(names) + " |", "| --- |" + " --- |" * len(names)]
    for l in L:
        lines.append(f"| {l} | " + " | ".join(pct(o[n]["per_class"].get(l, float('nan'))) for n in names) + " |")
    m = o["Логистическая регрессия"]["confusion"]
    lines += ["", "## Матрица ошибок — логистическая регрессия", "",
              "Строки — показанная буква, столбцы — ответ модели (число видео).", "",
              "| | " + " | ".join(L) + " |", "| --- |" + " --- |" * len(L)]
    for i, l in enumerate(L):
        lines.append(f"| **{l}** | " + " | ".join(str(x) if x else "·" for x in m[i]) + " |")
    lines += ["", "## Записи разработчика (samples/test) — отдельно от Bukva", ""]
    if st is None:
        lines.append("Не обработаны.")
    else:
        missing = ", ".join(sorted(x[0] for x in st["without_hand"]))
        lines.append(f"Видео статических букв: {st['videos']}; рука не найдена ни в одном кадре: "
                     f"{len(st['without_hand'])}" + (f" ({missing})." if missing else "."))
        if st["rows"]:
            lines += ["", "| Видео | Буква | Модель | Top-3 модели | Правила: ближайшие | Правила: доля OK по верной букве |",
                      "| --- | --- | --- | --- | --- | --- |"]
            for r in st["rows"]:
                lines.append(f"| {r['video']} | {r['true']} | {r['model']} | {''.join(r['model_top3'])} | "
                             f"{''.join(r['rules_nearest'])} | {pct(r['rules_ok_true'])} |")
        lines.append("")
        lines.append("Один человек и по одному видео на букву: это проверка, что конвейер работает "
                     "на чужой камере, а не оценка качества.")
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "metrics.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    records = features.load_bukva()
    data = features.build(records)
    data["method"] = {r["id"]: r["method"] for r in records}
    info = {"videos_total": len(records),
            "videos_with_hand": len(records) - len(data["no_hand_videos"]),
            "frames": int(len(data["y"])),
            "by_method": dict(Counter(r["method"] for r in records)),
            "by_method_test": dict(Counter(r["method"] for r in records if r["split"] == "test"))}
    print("Данные:", info)

    res, models, templates = official_split(data)
    cv, n_videos = group_cv(data)
    leak = leaky_frame_cv(data)
    st = samples_test(models, templates)

    out = {"info": info, "official_split": res, "group_cv": cv, "leak_check": leak, "samples_test": st}
    (features.output_dir() / "metrics.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    write_markdown(res, cv, n_videos, leak, st, info)

    for n in ["Логистическая регрессия", "Дерево решений (глубина 8)", "Правила (шаблоны из данных)"]:
        r = res[n]
        print(f"{n}: точность {pct(r['accuracy'])} (по всем видео {pct(r['accuracy_all_videos'])}); "
              f"GroupKFold {pct(cv[n]['mean'])} ± {pct(cv[n]['std'])}; TPR {pct(r['verify_tpr'])}, FAR {pct(r['verify_far'])}")
    print("Утечка:", leak)
    print("Отчёт:", RESULTS / "metrics.md")


if __name__ == "__main__":
    main()
