# Argos 侧车（直通模式的标题翻译）

自托管、零 key：官方 Argos 模型包 + CTranslate2/SentencePiece 直接推理（与 argostranslate 本体相同的推理路径，只去掉标题用不上的断句层 stanza/spacy/torch——那条依赖链这台 2 核 2G 装不下）。

- 接口：`POST /translate {"text","from":"en"|"ko","to":"zh"}` → `{"translated"}`；`GET /health`。
- 语言现实（2026-11-29 实测，证据见 `~/workspace/kpot/DEPLOY_LOG.md` Phase 1 一节）：Argos 索引**没有 ko→zh 包**；英文直达（en_zh 1.9，质量可用）；韩文只能 ko→en（1.1）→en→zh 两跳，`protect.json` 先把韩文名换成拉丁写法保名，但整句质量在真实标题上不合格（18 条真实韩文标题 0 条完全可用）。
- 因此本服务**随代码交付但未上线启用**：后端 `DIRECT_PUBLISH` 打开且 `ARGOS_TRANSLATE_URL` 指向它之前，它不参与任何流程。启用方式：把本目录加入服务器 compose（service 名 `argos`，build 本目录），`.env` 写 `ARGOS_TRANSLATE_URL=http://argos:5000`。
