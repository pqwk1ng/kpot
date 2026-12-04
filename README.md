# KPOT · K-pop 热点日报

[![Check](https://github.com/pqwk1ng/kpot/actions/workflows/check.yml/badge.svg)](https://github.com/pqwk1ng/kpot/actions/workflows/check.yml)

每天涮一锅最新韩流。KPOT 是一个公开的 K-pop 资讯站：从韩国娱乐公司官网、官方榜单、通讯社与专业媒体的一手信源持续抓取，经规则判定与机器直译后按发布时间上架——不做模型精选、不打分、不改写。

在线站点：http://193.112.117.246:3000 （腾讯云试用机，IP 直达）

## 它有什么

- **刚下锅**：最新资讯流，按信源发布时间排序（不是抓取时间），带原文标题对照与「另有报道」聚合。
- **今日一锅**：每天 09:30 出刊的日报，由规则把前一日条目按分类（回归新歌 / 打歌舞台 / 榜单纪录 / 颁奖典礼 / 官方公告 / 影视综艺等）拼版，不经模型写作。
- **按组合导航**：顶部组合栏一键过滤（aespa、(G)I-DLE、NewJeans、Hearts2Hearts、KiiiKiii、IVE、ILLIT、BTS、BLACKPINK 等 20 个组合），鼠标滚轮与拖拽均可横滑。
- **三套皮肤**：日常是官方极简风（白底黑字、玫红点缀）；日报页是粉丝咖啡甜系（babypink）；大事件可启用舞台金属风 hero（默认关闭）。

## 直通流水线（DIRECT_PUBLISH）

本站跑的是「直通」模式，与框架默认的模型流水线不同：

1. **抓取**：57 个信源（公司新闻室、Circle Chart、韩联社、Soompi、Billboard、TV Report 等；另有 37 个官方 YouTube 频道 RSS，待服务器具备境外出口后启用）。
2. **规则判定**：噪声页过滤 → 标题/摘要直译 → 数字与词典双闸校验（数字对不上、标准名丢失的条目会被 hold 住不上架）→ 跨源去重 → 题材闸门。
3. **题材闸门**：泛娱乐媒体的条目必须在标题里带音乐关键词或已知艺人实体才放行；Billboard 这类全球音乐媒体还必须证明 K-pop 相关。关键词只认标题（不认摘要），拉丁关键词按整词匹配。
4. **翻译**：智谱 GLM-4-Flash 逐句直译（走框架的回执与预算通道），带 43 条实体术语表；词典外的人名保留罗马字原文，不猜汉字名。翻译结果按哈希缓存，不重复调用。

关掉 `DIRECT_PUBLISH` 即回到框架默认的模型打分/精选流水线。

## 运行

```bash
cp .env.example .env   # 填数据库、管理员与（直通翻译用的）ZHIPU_API_KEY 等
docker build -f Dockerfile.kpot -t kpot-app:latest .   # 国内网络可用的构建（清华 apt 源 + npmmirror）
docker compose up -d
```

本地开发与测试见 `docs/deploy.md`；改完代码至少跑 `npm run typecheck`、后端测试与 `npm run build -w @aihot/web`（见 `AGENTS.md`）。

OG 分享图字体（Noto Sans SC 400/700）在 `assets/og-fonts/`，品牌图标在 `site/brand/`。

## 致谢与协议

KPOT 基于 [AIHOT](https://github.com/KKKKhazix/AIHOT)（作者 KKKKhazix）二次开发：采集、归组、日报与发布框架来自 AIHOT，K-pop 行业包、直通流水线、闸门规则、翻译与全部视觉定制为本站所加。两者均为 MIT 协议，见 `LICENSE` 与 `NOTICE`。
