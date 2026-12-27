"""Offline Mandarin speech. UTF-8 text, one utterance per line, 24 kHz PCM output."""
import argparse
from pathlib import Path
import re
import sys
import warnings
import wave

import numpy as np
import onnxruntime as rt

ROOT = Path(__file__).resolve().parents[1] / "frames" / "soundlab"
MODEL = ROOT / "kokoro-multi-lang-v1_1"
sys.path[:0] = [str(ROOT / "lang"), str(ROOT / "zh")]
with warnings.catch_warnings():
    warnings.filterwarnings("ignore", category=SyntaxWarning)
    warnings.filterwarnings("ignore", message="pkg_resources is deprecated.*")
    import jieba
    from misaki.zh import ZHG2P
    jieba.dt.tmp_dir = str(ROOT)
    jieba.setLogLevel(30)
    for word in ("见途", "视障", "无障碍", "读屏", "出行", "高德", "避障", "菁核", "三江学院", "行前", "少步行", "换乘"):
        jieba.add_word(word, freq=500000, tag="n")
    english = {a[0]: "".join(a[1:]) for row in (MODEL / "lexicon-us-en.txt").read_text(encoding="utf-8").splitlines() if (a := row.split())}
    def pronounce_en(text):
        return " ".join(english[w.lower()] if w.lower() in english else " ".join(english[c.lower()] for c in w) for w in re.findall("[a-zA-Z]+", text))
    g2p = ZHG2P(version="1.1", en_callable=pronounce_en)

symbols = {k: int(v) for row in (MODEL / "tokens.txt").read_text(encoding="utf-8").splitlines() if row and (pair := row.rsplit(" ",1)) for k,v in [pair]}
voices = np.memmap(MODEL / "voices.bin", np.float32, "r").reshape(103, 510, 256)
rt.set_seed(42)
options = rt.SessionOptions()
options.intra_op_num_threads = 5
options.inter_op_num_threads = 1
net = rt.InferenceSession(str(MODEL / "model.onnx"), sess_options=options, providers=["CPUExecutionProvider"])


def synthesize(line, path, sid=58, speed=1.08):
    phones = g2p(line)[0]
    # 第 24 句的“得”表示需要，读 děi。
    if "就得把" in line:
        phones = phones.replace("ㄐ又4/ㄉㄜ5/ㄅㄚ3", "ㄐ又4/ㄉㄟ3/ㄅㄚ3")
    ids = [symbols[p] for p in phones]
    if not 1 <= len(ids) <= 510:
        raise ValueError(f"Please split or check the sentence: {line}")
    data = {"tokens": np.array([[0, *ids, 0]], np.int64),
            "style": voices[sid, len(ids) - 1][None, :],
            "speed": np.array([speed], np.float32)}
    x = net.run(["audio"], data)[0]
    active = np.flatnonzero(np.abs(x) > .002)
    if len(active) == 0 or not np.isfinite(x).all():
        raise ValueError(f"Empty audio: {line}")
    x = x[max(0, active[0] - 1440):active[-1] + 3360]
    x *= min(.89 / np.max(np.abs(x)), .11 / np.sqrt(np.mean(x * x)))
    # 校正后仅缩短这句末尾的静音，保留已剪辑的时长。
    if sid == 58 and speed == 1.08 and line == "如果更希望少换车，就得把另外几条方案也拿出来比一比。":
        x = x[:119056]
    with wave.open(str(path), "wb") as out:
        out.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        out.writeframes((x * 32767).round().astype("<i2").tobytes())
    return len(x) / 24000


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--sid", type=int, default=58)
    parser.add_argument("--speed", type=float, default=1.08)
    args = parser.parse_args()
    lines = [s.strip() for s in args.source.read_text(encoding="utf-8-sig").splitlines() if s.strip()]
    args.output.mkdir(exist_ok=True, parents=True)
    total = 0
    for i, line in enumerate(lines, 1):
        name = f"{i:03}.wav"
        sec = synthesize(line, args.output / name, args.sid, args.speed)
        print(f"{name} {sec:.3f} s", flush=True)
        total += sec
    print(f"Total {len(lines)} clips, {total:.3f} s")

