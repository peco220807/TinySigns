"""Частичная загрузка датасета Bukva: только разметка и обрезанные видео
статических букв. Архив (~27 ГБ) целиком не скачивается: нужные файлы
читаются из него по сети запросами HTTP Range.

Запуск из корня репозитория:
    python experiments/bukva/fetch_bukva.py                    # все статические буквы
    python experiments/bukva/fetch_bukva.py --max-per-letter 4 # пробная выборка

Данные сохраняются в data/external/bukva/ (папка в .gitignore).
Лицензия и условия использования: см. experiments/README.md.
"""

import argparse
import csv
import io
import sys
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from remote_zip import download_member, open_remote_zip  # noqa: E402
from letters import STATIC_LETTERS  # noqa: E402

URL = "https://rndml-team-cv.obs.ru-moscow-1.hc.sbercloud.ru/datasets/bukva/bukva.zip"


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", default="data/external/bukva", help="куда сохранять")
    parser.add_argument("--max-per-letter", type=int, default=0, help="не больше N видео на букву (0 — все)")
    parser.add_argument("--workers", type=int, default=8, help="параллельных загрузок")
    args = parser.parse_args()

    out = Path(args.out)
    (out / "trimmed").mkdir(parents=True, exist_ok=True)

    zf, raw = open_remote_zip(URL)

    ann_path = out / "annotations.tsv"
    if not ann_path.exists():
        ann_path.write_bytes(zf.read("annotations.tsv"))
    rows = list(csv.DictReader(io.StringIO(ann_path.read_text(encoding="utf-8")), delimiter="\t"))

    # Только статические буквы; порядок детерминированный.
    by_letter = defaultdict(list)
    for r in sorted(rows, key=lambda r: r["attachment_id"]):
        if r["text"] in STATIC_LETTERS:
            by_letter[r["text"]].append(r)
    selected = []
    for letter in sorted(by_letter):
        items = by_letter[letter]
        selected += items[: args.max_per_letter] if args.max_per_letter else items

    infos = {i.filename: i for i in zf.infolist()}
    todo = []
    for r in selected:
        name = f"trimmed/{r['attachment_id']}.mp4"
        dest = out / name
        if dest.exists() and dest.stat().st_size == infos[name].file_size:
            continue
        todo.append((name, dest))

    total = sum(infos[n].file_size for n, _ in todo)
    print(f"Выбрано видео: {len(selected)}; уже скачано: {len(selected) - len(todo)}; "
          f"скачать: {len(todo)} ({total / 1e9:.2f} ГБ)")

    def fetch(name, dest):
        data = download_member(URL, infos[name])
        tmp = dest.with_suffix(".part")
        tmp.write_bytes(data)
        tmp.replace(dest)
        return len(data)

    started = time.time()
    done_bytes = 0
    failed = []
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(fetch, name, dest): name for name, dest in todo}
        for k, fut in enumerate(as_completed(futures), 1):
            try:
                done_bytes += fut.result()
            except Exception as err:  # сеть, CRC — сообщаем и идём дальше
                failed.append((futures[fut], err))
            if k % 50 == 0 or k == len(todo):
                speed = done_bytes / max(time.time() - started, 1e-6) / 1e6
                print(f"  {k}/{len(todo)}  {done_bytes / 1e9:.2f} ГБ  {speed:.1f} МБ/с", flush=True)

    for name, err in failed:
        print(f"Ошибка: {name}: {err}")
    print(f"Готово: скачано {len(todo) - len(failed)}, ошибок {len(failed)}. "
          "Повторный запуск докачает только недостающее.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
