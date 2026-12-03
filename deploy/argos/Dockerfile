# KPOT's Argos Translate sidecar (lean runtime): title translation for the direct wire.
# The official Argos model packages (en_zh 1.9, ko_en 1.1 — the index has no ko_zh; Korean pivots
# through English, see server.py) are downloaded at build time; the running container needs no
# network and no keys. Only ctranslate2 + sentencepiece are installed: argostranslate's own
# dependency chain (stanza -> torch) does not fit this box and a title never needs its sentence
# splitter. CPU only, sized for the 2-core/2GB server (~300MB RSS measured with both models loaded).
FROM python:3.12-slim

ENV PIP_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple \
    PIP_NO_CACHE_DIR=1 \
    OMP_NUM_THREADS=2

WORKDIR /app
RUN pip install "ctranslate2>=4,<5" "sentencepiece>=0.2,<0.3"
RUN python - <<'EOF'
import json, urllib.request, zipfile, io, pathlib

index = json.load(urllib.request.urlopen("https://raw.githubusercontent.com/argosopentech/argospm-index/main/index.json"))
wanted = {("en", "zh"): "en_zh", ("ko", "en"): "ko_en"}
for pkg in index:
    name = wanted.get((pkg["from_code"], pkg["to_code"]))
    if not name:
        continue
    data = urllib.request.urlopen(pkg["links"][0]).read()
    archive = zipfile.ZipFile(io.BytesIO(data))
    archive.extractall(f"/tmp/{name}")
    inner = next(pathlib.Path(f"/tmp/{name}").rglob("metadata.json")).parent
    dest = pathlib.Path("/app/models") / name
    dest.mkdir(parents=True, exist_ok=True)
    for part in ("model", "sentencepiece.model", "metadata.json"):
        src = inner / part
        if src.is_dir():
            import shutil; shutil.copytree(src, dest / part)
        else:
            (dest / part).write_bytes(src.read_bytes())
    print("installed", name, pkg["package_version"])
missing = set(wanted.values()) - {p.name for p in pathlib.Path("/app/models").iterdir()}
if missing:
    raise SystemExit(f"missing Argos packages: {missing}")
EOF
COPY server.py protect.json ./
EXPOSE 5000
CMD ["python", "server.py"]
