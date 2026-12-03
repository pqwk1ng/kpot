"""KPOT's self-hosted title translator: the Argos Translate model packages, run directly on
CTranslate2 + SentencePiece — the same inference argostranslate itself performs, minus its
sentence-splitting layer (stanza/spacy/torch), which a one-sentence title never needs and this
small box cannot afford.

POST /translate {"text": str, "from": "en"|"ko", "to": "zh"} -> {"translated": str}
GET  /health -> {"ok": true}

Language reality (verified 2026-11-29, see DEPLOY_LOG.md Phase 1): the Argos package index has
NO ko->zh package. English goes direct (en_zh 1.9). Korean pivots ko->en (1.1) then en->zh, with
the names in protect.json replaced by their standard Latin forms first so they survive both hops.
The pivot's sentence quality measured poor on real headlines — this service exists so the option
is one flag away, not because it is switched on.
"""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import ctranslate2
import sentencepiece as spm

MODELS = Path(__file__).with_name("models")
_lock = threading.Lock()
_pairs: dict[str, tuple[spm.SentencePieceProcessor, ctranslate2.Translator]] = {}
_protect: list[tuple[str, str]] = []


def load_pair(name: str):
    if name not in _pairs:
        pkg = MODELS / name
        sp = spm.SentencePieceProcessor(model_file=str(pkg / "sentencepiece.model"))
        translator = ctranslate2.Translator(str(pkg / "model"), device="cpu", inter_threads=1, intra_threads=2)
        _pairs[name] = (sp, translator)
    return _pairs[name]


def run_pair(name: str, text: str) -> str:
    sp, translator = load_pair(name)
    tokens = sp.encode(text, out_type=str)
    result = translator.translate_batch(
        [tokens], replace_unknowns=True, batch_type="tokens", beam_size=4, length_penalty=0.2, return_scores=True
    )
    out = sp.decode_pieces(result[0].hypotheses[0]).replace("▁", " ").replace("_", " ")
    return out.lstrip()


def protect(text: str) -> str:
    for ko, standard in _protect:
        text = text.replace(ko, standard)
    return text


def translate(text: str, from_code: str, to_code: str) -> str:
    if to_code != "zh":
        raise ValueError(f"unsupported target {to_code}")
    with _lock:
        if from_code == "en":
            return run_pair("en_zh", text)
        if from_code == "ko":
            return run_pair("en_zh", run_pair("ko_en", protect(text)))
    raise ValueError(f"unsupported source {from_code}")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _send(self, status: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._send(200, {"ok": True}) if self.path == "/health" else self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/translate":
            self._send(404, {"error": "not found"})
            return
        try:
            length = int(self.headers.get("content-length") or 0)
            data = json.loads(self.rfile.read(length) or b"{}")
            translated = translate(str(data["text"]), str(data["from"]), str(data.get("to") or "zh"))
            self._send(200, {"translated": translated})
        except Exception as error:
            self._send(500, {"error": f"{type(error).__name__}: {error}"})


if __name__ == "__main__":
    table = json.loads((Path(__file__).with_name("protect.json")).read_text("utf-8"))
    _protect = sorted(table["pairs"], key=lambda p: -len(p[0]))
    load_pair("en_zh")
    load_pair("ko_en")
    print("argos sidecar ready on :5000", flush=True)
    ThreadingHTTPServer(("0.0.0.0", 5000), Handler).serve_forever()
