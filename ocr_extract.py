#!/usr/bin/env python3
"""
ocr_extract.py — собрать надписи (текст) с картинки.

Запуск:
    python3 ocr_extract.py <файл_картинки> [файл_картинки2 ...]
    python3 ocr_extract.py images/  (сканирует все jpg/png/webp/bmp из папки)

Результат:
    - на экран печатает извлеченный текст;
    - сохраняет результат в файл <имя>.txt рядом с картинкой
      (или в output.txt, если одно окончание --out задано явно);
    - если задан --json, сохраняет развёрнутый JSON с координатами и уверенностью.

Использует RapidOCR (ONNX Runtime) — чисто Python, не требует system tesseract.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from PIL import Image, ImageOps


# ----------------------------- OCR ------------------------------------
def load_engine():
    """Инициализировать RapidOCR. Возвращает engine, либо None, если не установлен."""
    try:
        from rapidocr_onnxruntime import RapidOCR
    except ImportError:
        return None
    # allow_gpu=False — без CUDA, проще в ограниченной среде
    return RapidOCR(params={"Global.allow_gpu": False})


def preprocess(img: Image.Image) -> Image.Image:
    """Привести картинку к нужному виду: RGB, авто-поворот, возможен масштаб."""
    img = ImageOps.exif_transpose(img)
    if img.mode != "RGB":
        img = img.convert("RGB")
    return img


def extract_text(engine, image_path: str):
    """Запустить OCR. Возвращает список диктов: [{text, box, score}, ...]"""
    img = Image.open(image_path)
    img = preprocess(img)

    # RapidOCR принимает path, ndarray или PIL (разные версии — передаём array)
    import numpy as np
    arr = np.array(img)
    result, _ = engine(arr)
    # result — либо None, либо список [box(4 точки), text, score]
    items = []
    if not result:
        return items
    for entry in result:
        # ряд версий: [box, text, score]; иначе dict
        if isinstance(entry, dict):
            box = entry.get("box") or entry.get("box_quad") or entry.get("polygon")
            items.append({
                "text": entry.get("text", ""),
                "box": box,
                "score": float(entry.get("score", 0.0)),
            })
        else:
            box, text, score = entry[0], entry[1], float(entry[2]) if len(entry) > 2 else 0.0
            items.append({"text": text, "box": box, "score": score})
    return items


# ----------------------------- io ------------------------------------
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}


def gather_images(paths: list[str]) -> list[str]:
    out: list[str] = []
    for p in paths:
        pth = Path(p)
        if pth.is_dir():
            for f in sorted(pth.rglob("*")):
                if f.suffix.lower() in IMAGE_EXTS:
                    out.append(str(f))
        elif pth.is_file():
            out.append(str(pth))
        else:
            print(f"  ! пропущен несуществующий путь: {p}", file=sys.stderr)
    return out


def box_to_str(box) -> str:
    if not box:
        return ""
    pts = []
    for p in box:
        if isinstance(p, (list, tuple)) and len(p) >= 2:
            pts.append(f"{p[0]:.0f},{p[1]:.0f}")
        elif isinstance(p, (list, tuple)) and len(p) >= 2 and isinstance(p[0], (list, tuple)):
            pts.append(f"{p[0]},{p[1]}")
    return " | ".join(pts)


# ----------------------------- main ----------------------------------
def main():
    ap = argparse.ArgumentParser(
        description="Собрать надписи (OCR) с картинок через RapidOCR.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "Примеры:\n"
            "  python3 ocr_extract.py photo.png\n"
            "  python3 ocr_extract.py images/\n"
            "  python3 ocr_extract.py a.png b.jpg --json\n"
            "  python3 ocr_extract.py shot.png --out result.txt\n"
        ),
    )
    ap.add_argument("paths", nargs="+", help="Файлы картинок или папки")
    ap.add_argument("--out", default=None, help="Имя файла для результата (.txt)")
    ap.add_argument("--json", action="store_true", help="Сохранить развёрнутый JSON с координатами")
    ap.add_argument("--min-score", type=float, default=0.0,
                    help="Минимальная уверенность (0..1), ниже — отбрасывать")
    args = ap.parse_args()

    engine = load_engine()
    if engine is None:
        print("RapidOCR не установлен. Запустите:", file=sys.stderr)
        print("  .venv/bin/pip install rapidocr-onnxruntime opencv-python-headless", file=sys.stderr)
        sys.exit(2)

    images = gather_images(args.paths)
    if not images:
        print("По картинкам не найдено.", file=sys.stderr)
        sys.exit(1)

    all_text_lines: list[str] = []
    all_json: list[dict] = []

    for i, img_path in enumerate(images, 1):
        name = os.path.basename(img_path)
        print(f"\n=== [{i}/{len(images)}] {name} ===", file=sys.stderr)
        items = extract_text(engine, img_path)
        # фильтруем по уверенности
        items = [it for it in items if it["score"] >= args.min_score]

        print(f"Найдено надписей: {len(items)}")
        lines = [it["text"].strip() for it in items if it["text"].strip()]

        if lines:
            for ln in lines:
                print(f"  {ln}")
                all_text_lines.append(ln)
        else:
            print("  (надписей не найдено)")

        all_json.append({
            "image": img_path,
            "items": [
                {"text": it["text"], "box": box_to_str(it["box"]), "score": round(it["score"], 4)}
                for it in items
            ],
        })

    # сохраняем текст
    txt_path = args.out or (images[0] + ".txt" if len(images) == 1 else "ocr_output.txt")
    with open(txt_path, "w", encoding="utf-8") as f:
        f.write("\n".join(all_text_lines))
    print(f"\nТекст сохранён: {txt_path}", file=sys.stderr)

    if args.json:
        json_path = Path(txt_path).with_suffix(".json")
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(all_json, f, ensure_ascii=False, indent=2)
        print(f"JSON сохранён: {json_path}", file=sys.stderr)


if __name__ == "__main__":
    main()
