// 这个站用哪些模型。框架自带一个 `default`：环境变量 LLM_BASE_URL / LLM_API_KEY / LLM_MODEL 指定的模型。
// 这里再列出具名的模型（每个用自己的地址和密钥环境变量），以及每一步默认用哪个；没写的步骤用 default。
// 部署时还可以用环境变量（PREFILTER_MODEL、SCORE_MODEL……）或后台的“模型与评测”页逐步改选。

import type { ModelPreset } from "@aihot/contracts/site-config";
export type { ModelPreset } from "@aihot/contracts/site-config";

/** 具名的模型示例（每个要配自己的密钥）。用不上可以删掉。 */
export const PRESETS: Record<string, ModelPreset> = {
  // GLM 5.3 Flash always reasons; the lowest effort keeps short structured tasks fast.
  "glm-5.3-flash": {
    service: "zhipu", model: "glm-5.3-flash", baseUrlEnv: "ZHIPU_BASE_URL", apiKeyEnv: "ZHIPU_API_KEY",
    extra: { thinking: { type: "enabled" }, reasoning_effort: "low" }, jsonMode: true, vision: true,
  },
  // The scorer's parameters for glm-5.3-flash: temperature 1 with high reasoning, up to 180 s per call.
  "glm-5.3-flash-selection": {
    service: "zhipu", model: "glm-5.3-flash", baseUrlEnv: "ZHIPU_BASE_URL", apiKeyEnv: "ZHIPU_API_KEY",
    extra: { thinking: { type: "enabled", clear_thinking: false }, reasoning_effort: "high", top_p: 0.95 }, jsonMode: true, vision: true,
    scoreCall: { temperature: 1, maxTokens: 65_536, timeoutMs: 180_000 },
  },
  // DeepSeek Flash reasons by default; structured tasks switch it off. deepseek-flash-think keeps it on,
  // with room in the output for the reasoning.
  "deepseek-flash": {
    service: "deepseek", model: "deepseek-flash", baseUrlEnv: "DEEPSEEK_BASE_URL", apiKeyEnv: "DEEPSEEK_API_KEY",
    extra: { thinking: { type: "disabled" } }, jsonMode: true,
  },
  "deepseek-flash-think": {
    service: "deepseek", model: "deepseek-flash", baseUrlEnv: "DEEPSEEK_BASE_URL", apiKeyEnv: "DEEPSEEK_API_KEY", reasoningTokens: 4000, jsonMode: true,
  },
  "qwen3.7-flash": {
    service: "dashscope", model: "qwen3.7-flash", baseUrlEnv: "DASHSCOPE_BASE_URL", apiKeyEnv: "DASHSCOPE_API_KEY",
    extra: { enable_thinking: false }, jsonMode: true,
  },
  "qwen3.8-flash": {
    service: "dashscope", model: "qwen3.8-flash", baseUrlEnv: "DASHSCOPE_BASE_URL", apiKeyEnv: "DASHSCOPE_API_KEY",
    extra: { enable_thinking: false }, jsonMode: true,
  },
  "mimo-v2.6-flash": {
    service: "mimo", model: "mimo-v2.6-flash", baseUrlEnv: "XIAOMI_MIMO_BASE_URL", apiKeyEnv: "XIAOMI_MIMO_API_KEY",
    extra: { thinking: { type: "disabled" } }, jsonMode: true,
  },
  "qwen3-vl-flash": {
    service: "dashscope", model: "qwen3-vl-flash", baseUrlEnv: "DASHSCOPE_BASE_URL", apiKeyEnv: "DASHSCOPE_API_KEY",
    extra: { enable_thinking: false }, jsonMode: false, vision: true,
  },
  // ===== KPOT 免费层（内测）：智谱免费模型为主力，Gemini 免费层做归组复核 =====
  // 原计划用 Groq 免费层，2026-11-28 Wave 注册时被 Groq 在边缘拦下（signup_blocked，
  // 不对中国大陆/香港开放），已弃用，改智谱（BigModel）免费模型：
  //   glm-4-flash-250414 —— 免费，并发约 5，稳；扛量大的步（预筛/评分/结构/归组等）。
  //     评分步每条要独立打两次分，并发不够会互相排队，所以评分也放它而不是质量更高的 4.7。
  //   glm-4.7-flash —— 免费，30B 级、200K 上下文，质量更好；但并发约 1 且常拥挤报 429，
  //     只扛量小的写作类（内容理解/综述/周月报/翻译），靠框架的回执重试扛过去。
  // 新用户实名后有 2000 万 token 体验包，免费模型本身不计费。见 ~/workspace/kpot/DEPLOY_ORACLE.md。
  "zhipu-glm-4-flash": {
    service: "zhipu", model: "glm-4-flash-250414", baseUrlEnv: "ZHIPU_BASE_URL", apiKeyEnv: "ZHIPU_API_KEY",
    jsonMode: true,
    scoreCall: { temperature: 1, maxTokens: 16_384, timeoutMs: 180_000 },
  },
  "zhipu-glm-4.7-flash": {
    service: "zhipu", model: "glm-4.7-flash", baseUrlEnv: "ZHIPU_BASE_URL", apiKeyEnv: "ZHIPU_API_KEY",
    jsonMode: true,
  },
  // Gemini 免费层（OpenAI 兼容入口）。只给归组复核用：仓库明确建议复核换一家模型。
  "gemini-flash-lite": {
    service: "gemini", model: "gemini-3.5-flash-lite", baseUrlEnv: "GEMINI_BASE_URL", apiKeyEnv: "GEMINI_API_KEY",
    jsonMode: true,
  },
};

/**
 * 每一步默认用的模型（步骤见后台“模型与评测”页），值是上面的名字或 default。没写的步骤用 default。
 * 例：{ score: "glm-5.3-flash-selection", groupReview: "mimo-v2.6-flash" }
 *
 * KPOT 内测的模型分工（全免费组合，2026-11-28 定，Groq 因区域封锁弃用）：智谱两个免费模型
 * 按并发分工，由部署环境变量钉住（见下方 DEFAULTS 的注释），不写进这张默认表。
 * 步骤名与 CAPABILITIES（packages/backend/src/editorial/models.ts）一一对应。
 */
export const DEFAULTS: Record<string, string> = {
  // KPOT 不在这里写死步骤模型：框架的测试是按「步骤无默认、由 tests/setup.ts 给每步指定
  // 具名预设并各自打桩」设计的，写死会让测试里的打桩对不上号（2026-12-04 CI 修复时查实：
  // 后端测试大面积报 “Model zhipu-glm-4-flash is not configured” 就是这张表引起的）。
  // 本站的免费模型分工改由部署环境变量钉住（服务器 .env，解析顺序 管理员开关 > 环境变量 > 这里），
  // 与此前写死时的实际生效值完全一致：
  //   PREFILTER_MODEL / SCORE_MODEL / SUMMARIZE_MODEL / WORDING_MODEL / STRUCTURE_MODEL /
  //   GROUP_MODEL / FEEDBACK_MODEL = zhipu-glm-4-flash（量大、活轻，靠并发）
  //   UNDERSTAND_MODEL / GROUP_REVIEW_MODEL / DIGEST_MODEL / REPORT_MODEL /
  //   TRANSLATE_MODEL = zhipu-glm-4.7-flash（写作类，量小，用质量更好的）
};
