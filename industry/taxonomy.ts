// 这个行业的分类体系：类别、标签词表、组合与公司（主体）名录，以及防止张冠李戴的身份词典。
// 模型按这里的词表打标签，主题页（topics.json）按标签归类，筛选栏按类别分组。
// 换行业时：类别的 key 会出现在网址里（/all?category=…），上线后就不要再改；标签和名录可以随时增减。

/**
 * 网页上的类别（筛选栏、卡片角标、RSS 分类订阅）。key 是网址和接口里的身份，上线后不要改。
 * section 是日报里的分节标题（几个类别可以共用一节，按这里的顺序排）；guide 告诉结构抽取模型这一类收什么、
 * 和相邻类别的边界在哪（总的归类原则写在 prompts/structure.md 里）。
 * commentary 标出评论类（解读、盘点）：日报写过的事又有评论类的后续报道，只占一行快讯（报道它的信源够多时除外）。
 * 没归上类的资料在日报里放进第一个 key 为 industry 的类别所在的节（没有就放最后一节）。
 * tagColor 是飞书推送卡片里跟在标题后面的这一类小标签的颜色（飞书 text_tag 的颜色名）。
 * feedLabel 是分类 RSS 标题里的名字（不写就用 label）。公开接口、RSS 和 MCP 里要把一类并进另一类发布，写在站点设置里（site/site.ts 的 PUBLIC_CATEGORIES）。
 */
export const CATEGORIES = [
  { key: "comeback", tagColor: "indigo", label: "回归新歌", feedLabel: "回归/新歌", section: "回归与新歌", guide: "新歌、新专辑、新单曲的正式发行与回归本身：发行、音源与 MV 上线、回归日程与预告确认。只是预告图或概念照、没有发行或确定日期的，不算这一类，按官方公告或动态处理。" },
  { key: "music-show", tagColor: "turquoise", label: "打歌舞台", feedLabel: "打歌/舞台", section: "打歌与舞台", guide: "音乐节目（音乐银行、音乐中心、人气歌谣、M Countdown 等）的出演、舞台与一位结果，以及其他有明确演出事实的舞台动态。颁奖典礼的舞台归颁奖典礼，演唱会与见面会归演唱会与见面会。" },
  { key: "charts", tagColor: "orange", label: "榜单纪录", feedLabel: "榜单/纪录", section: "榜单与纪录", guide: "榜单成绩与纪录：Circle、Hanteo、Melon、Billboard、Spotify、Oricon 等榜单的名次、破纪录、里程碑（播放量、销量数字的纪录性突破）。以销量数字本身为主体的认证归销量认证；月度品牌评价榜这类综合声誉榜不归这里，按噪声处理。" },
  { key: "awards", tagColor: "violet", label: "颁奖典礼", feedLabel: "颁奖典礼", section: "颁奖典礼", guide: "颁奖典礼（MAMA、MMA、金唱片、首尔歌谣大赏、AAA 等）的阵容、提名、获奖结果与典礼舞台。典礼之外的单个奖项认证若以销量或成绩数字为主体，归销量认证。" },
  { key: "concerts", tagColor: "green", label: "演唱会与见面会", feedLabel: "演唱会/见面会", section: "演唱会与见面会", guide: "演唱会、巡演、粉丝见面会、粉丝演唱会（fan-con）的公布、加场、售票与举行。音乐节拼盘演出也归这里；电视台打歌舞台归打歌舞台。" },
  { key: "sales", tagColor: "purple", label: "销量认证", feedLabel: "销量/认证", section: "销量与认证", guide: "专辑与音源的销量数字和官方认证：初动、累计销量、Circle/Hanteo 认证、RIAA 与各国金唱片/白金认证、流媒体认证。以名次和纪录叙事为主体的归榜单纪录。" },
  { key: "announcements", tagColor: "red", label: "官方公告", feedLabel: "官方公告", section: "官方公告", guide: "公司与官方渠道发布的正式公告：合约签订与解约、成员健康与活动调整、行程公布与变更、法律应对、新团与出道计划等已发生的官方决定。只有公司发帖、带有态度，也不因此变成评论类。" },
  { key: "screen", tagColor: "blue", label: "影视综艺", feedLabel: "影视/综艺", section: "影视与综艺", guide: "成员参演的影视剧、综艺节目、主持与广播等银幕动态：出演确认、播出、收视与口碑结果。纯评论与盘点类内容标 commentary，重点是作者判断而不是新发生的出演事实。" },
] as const satisfies ReadonlyArray<{ key: string; tagColor: string; label: string; feedLabel?: string; section: string; guide: string; commentary?: true }>;

/**
 * 这个行业最受关注的一类发布（K-pop 行业是回归发行）：日报报头的“N 次回归”、改分类后修订已出的报告都按它数。
 * category 是类别，tag 是标签，两者都对上才算；unit 接在数字后面。
 * 没有这样一类的行业设成 null，报头就不显示这个数。
 */
export const RELEASE: { category: string; tag: string; unit: string } | null = { category: "comeback", tag: "回归发行", unit: "次回归" };

/** 周报月报的总述可以直接写、不必在报道里找到出处的行业通用词（小写）。站名会自动算进去。 */
export const PLAIN_TERMS: readonly string[] = ["k-pop", "kpop", "mv", "billboard", "spotify", "youtube", "melon", "circle", "hanteo"];

/**
 * 内容理解一步给每篇资料判的“内容类型”（写在 prompts/content-understanding.md 里，改了类型要同步改那份提示词）。
 * 评分提示词（prompts/selection-score.md）按类型给五个维度不同的权重。
 */
export const ITEM_TYPES = ["release_launch", "stage_performance", "chart_record", "award_event", "official_announcement", "industry_event", "opinion_analysis"] as const;

// ── 标签词表 ────────────────────────────────────────────────────────────────────────────

/** 每篇资料的第一个标签必须是这些“分类标签”之一。 */
export const CATEGORY_TAGS = [
  "回归发行", "打歌舞台", "一位", "榜单纪录", "颁奖", "演唱会", "见面会", "销量认证", "官方公告", "影视综艺", "行业动态", "解读盘点", "其他",
] as const;

/** 可选的主题标签。 */
export const TOPIC_TAGS = [
  "回归", "初舞台", "打歌", "巡演", "出道", "solo", "OST", "合作舞台", "年末舞台", "音乐节", "粉丝见面会", "世界巡演",
] as const;

/** 可选的实体标签（组合、艺人、公司）。 */
export const ENTITY_TAGS = ["BTS", "BLACKPINK", "aespa", "IVE", "SEVENTEEN", "Stray Kids", "NewJeans", "LE SSERAFIM", "(G)I-DLE", "TXT", "ENHYPEN", "ATEEZ", "NCT", "RIIZE", "ZEROBASEONE", "ILLIT", "Hearts2Hearts", "KiiiKiii", "TWICE", "BABYMONSTER", "IU", "SM", "YG", "JYP", "HYBE"] as const;

/** 模型常写的近义词，统一成词表里的写法。 */
export const TAG_SYNONYMS: Readonly<Record<string, string>> = {
  "回归/发行": "回归发行", 新歌: "回归发行", 新专: "回归发行", 发歌: "回归发行", comeback: "回归发行",
  舞台: "打歌舞台", 音乐节目: "打歌舞台", 打歌节目: "打歌舞台", "1位": "一位", 一位受赏: "一位", 三冠王: "一位",
  榜单: "榜单纪录", 纪录: "榜单纪录", 排名: "榜单纪录", chart: "榜单纪录",
  颁奖礼: "颁奖", 颁奖典礼: "颁奖", 获奖: "颁奖", 大赏: "颁奖",
  巡演: "演唱会", 演唱会场次: "演唱会", fanmeeting: "见面会", "粉丝见面会": "见面会",
  销量: "销量认证", 初动: "销量认证", 认证: "销量认证",
  公告: "官方公告", 声明: "官方公告", 合约: "官方公告",
  综艺: "影视综艺", 影视: "影视综艺", 剧集: "影视综艺",
  评论: "解读盘点", 盘点: "解读盘点", 观点: "解读盘点",
  公司动态: "行业动态", 行业: "行业动态", 动态: "行业动态",
  回归预告: "回归", 预告: "回归", 初公开: "初舞台",
};

/** 网页前端展示的标签名：把内部斜杠写法换成自然短词，null 表示不对读者展示（存储、接口与后台仍保留原标签）。 */
export const TAG_DISPLAY: Readonly<Record<string, string | null>> = {
  "粉丝见面会": "见面会",
  "打歌": null,
};

// ── 组合、艺人与公司 ──────────────────────────────────────────────────────────────────────────

/**
 * 组合与公司主题：id → 显示名、卡片上显示的标签（null 表示只用 entity:<id> 归类）、别名。
 * aliases 给结构抽取模型看；orgNames 是这个主体发消息时开头用的组织名（公司、厂牌、团队），
 * 在它自己的主题页上读者知道说的是谁，可以省去；otherNames 是其他称呼（官方账号名、子品牌厂牌）。
 * 所有这些名字都用来认出说的是哪个组合或哪家公司，比如把事实的主体对到发布方。
 */
export const ENTITIES: Record<string, { name: string; displayTag: string | null; aliases: string[]; orgNames?: string[]; otherNames?: string[] }> = {
  bts: { name: "BTS", displayTag: "BTS", aliases: ["BTS", "방탄소년단", "防弹少年团"], orgNames: ["BIGHIT MUSIC", "HYBE"], otherNames: ["BTS Official"] },
  blackpink: { name: "BLACKPINK", displayTag: "BLACKPINK", aliases: ["BLACKPINK", "블랙핑크"], orgNames: ["YG Entertainment"], otherNames: ["BLACKPINK Official"] },
  aespa: { name: "aespa", displayTag: "aespa", aliases: ["aespa", "에스파"], orgNames: ["SM Entertainment"], otherNames: ["aespa Official"] },
  ive: { name: "IVE", displayTag: "IVE", aliases: ["IVE", "아이브"], orgNames: ["Starship Entertainment"], otherNames: ["IVE Official"] },
  seventeen: { name: "SEVENTEEN", displayTag: "SEVENTEEN", aliases: ["SEVENTEEN", "세븐틴"], orgNames: ["Pledis Entertainment"], otherNames: ["SEVENTEEN Official"] },
  "stray-kids": { name: "Stray Kids", displayTag: "Stray Kids", aliases: ["Stray Kids", "스트레이 키즈", "SKZ"], orgNames: ["JYP Entertainment"], otherNames: ["Stray Kids Official"] },
  newjeans: { name: "NewJeans", displayTag: "NewJeans", aliases: ["NewJeans", "뉴진스", "NJZ"], orgNames: ["ADOR"], otherNames: ["NewJeans Official"] },
  "le-sserafim": { name: "LE SSERAFIM", displayTag: "LE SSERAFIM", aliases: ["LE SSERAFIM", "르세라핌"], orgNames: ["Source Music"], otherNames: ["LE SSERAFIM Official"] },
  gidle: { name: "(G)I-DLE", displayTag: "(G)I-DLE", aliases: ["(G)I-DLE", "i-dle", "아이들", "(여자)아이들", "女孩子们"], orgNames: ["Cube Entertainment"], otherNames: ["(G)I-DLE Official"] },
  txt: { name: "TXT", displayTag: "TXT", aliases: ["TXT", "TOMORROW X TOGETHER", "투모로우바이투게더"], orgNames: ["BIGHIT MUSIC", "HYBE"], otherNames: ["TXT Official"] },
  enhypen: { name: "ENHYPEN", displayTag: "ENHYPEN", aliases: ["ENHYPEN", "엔하이픈"], orgNames: ["BELIFT LAB"], otherNames: ["ENHYPEN Official"] },
  ateez: { name: "ATEEZ", displayTag: "ATEEZ", aliases: ["ATEEZ", "에이티즈"], orgNames: ["KQ Entertainment"], otherNames: ["ATEEZ Official"] },
  nct: { name: "NCT", displayTag: "NCT", aliases: ["NCT", "NCT DREAM", "NCT 127", "NCT WISH", "엔시티", "엔시티 드림", "엔시티 127", "엔시티 위시"], orgNames: ["SM Entertainment"], otherNames: ["NCT Official", "NCT DREAM Official", "NCT 127 Official", "NCT WISH Official"] },
  riize: { name: "RIIZE", displayTag: "RIIZE", aliases: ["RIIZE", "라이즈"], orgNames: ["SM Entertainment"], otherNames: ["RIIZE Official"] },
  zerobaseone: { name: "ZEROBASEONE", displayTag: "ZEROBASEONE", aliases: ["ZEROBASEONE", "ZB1", "제로베이스원"], orgNames: ["WAKEONE"], otherNames: ["ZB1 Official"] },
  illit: { name: "ILLIT", displayTag: "ILLIT", aliases: ["ILLIT", "아일릿"], orgNames: ["BELIFT LAB"], otherNames: ["ILLIT Official"] },
  hearts2hearts: { name: "Hearts2Hearts", displayTag: "Hearts2Hearts", aliases: ["Hearts2Hearts", "하츠투하츠", "H2H"], orgNames: ["SM Entertainment"], otherNames: ["Hearts2Hearts Official"] },
  kiiikiii: { name: "KiiiKiii", displayTag: "KiiiKiii", aliases: ["KiiiKiii", "키키"], orgNames: ["Starship Entertainment"], otherNames: ["KiiiKiii Official"] },
  "a2o-lite": { name: "A2O LITE", displayTag: null, aliases: ["A2O LITE", "A2O_LITE"], orgNames: ["A2O Entertainment"], otherNames: ["A2O LITE Official"] },
  twice: { name: "TWICE", displayTag: "TWICE", aliases: ["TWICE", "트와이스"], orgNames: ["JYP Entertainment"], otherNames: ["TWICE Official"] },
  "red-velvet": { name: "Red Velvet", displayTag: null, aliases: ["Red Velvet", "레드벨벳"], orgNames: ["SM Entertainment"], otherNames: ["Red Velvet Official"] },
  itzy: { name: "ITZY", displayTag: null, aliases: ["ITZY", "있지"], orgNames: ["JYP Entertainment"], otherNames: ["ITZY Official"] },
  nmixx: { name: "NMIXX", displayTag: null, aliases: ["NMIXX", "엔믹스"], orgNames: ["JYP Entertainment"], otherNames: ["NMIXX Official"] },
  babymonster: { name: "BABYMONSTER", displayTag: null, aliases: ["BABYMONSTER", "베이비몬스터"], orgNames: ["YG Entertainment"], otherNames: ["BABYMONSTER Official"] },
  boynextdoor: { name: "BOYNEXTDOOR", displayTag: null, aliases: ["BOYNEXTDOOR", "보이넥스트도어"], orgNames: ["KOZ Entertainment"], otherNames: ["BOYNEXTDOOR Official"] },
  tws: { name: "TWS", displayTag: null, aliases: ["TWS", "투어스"], orgNames: ["Pledis Entertainment"], otherNames: ["TWS Official"] },
  exo: { name: "EXO", displayTag: null, aliases: ["EXO", "엑소"], orgNames: ["SM Entertainment"], otherNames: ["EXO Official"] },
  shinee: { name: "SHINee", displayTag: null, aliases: ["SHINee", "샤이니"], orgNames: ["SM Entertainment"], otherNames: ["SHINee Official"] },
  bigbang: { name: "BIGBANG", displayTag: null, aliases: ["BIGBANG", "빅뱅"], orgNames: ["YG Entertainment"], otherNames: ["BIGBANG Official"] },
  iu: { name: "IU", displayTag: "IU", aliases: ["IU", "아이유"], orgNames: ["EDAM Entertainment"], otherNames: ["IU Official"] },
  sm: { name: "SM Entertainment", displayTag: "SM", aliases: ["SM", "SM Entertainment", "SM엔터테인먼트", "SM娱乐"], orgNames: ["SM Entertainment", "SM엔터테인먼트"], otherNames: ["SMTOWN"] },
  yg: { name: "YG Entertainment", displayTag: "YG", aliases: ["YG", "YG Entertainment", "YG엔터테인먼트", "YG娱乐"], orgNames: ["YG Entertainment", "YG엔터테인먼트"], otherNames: ["YG FAMILY"] },
  jyp: { name: "JYP Entertainment", displayTag: "JYP", aliases: ["JYP", "JYP Entertainment", "JYP엔터테인먼트", "JYP娱乐"], orgNames: ["JYP Entertainment", "JYP엔터테인먼트"], otherNames: ["JYPnation"] },
  hybe: { name: "HYBE", displayTag: "HYBE", aliases: ["HYBE", "하이브"], orgNames: ["HYBE", "하이브"], otherNames: ["HYBE LABELS"] },
};

/**
 * 身份词典：摘要和标题里出现的组合或公司，必须在原文里也出现过，否则退回原标题、丢掉摘要（防止模型张冠李戴）。
 * 行业没有这个问题时可以留空数组。
 */
export const IDENTITY_LEXICON: ReadonlyArray<{ id: string; name: string; patterns: RegExp[] }> = [
  { id: "bts", name: "BTS", patterns: [/\bbts\b|방탄소년단|防弹少年团/i] },
  { id: "blackpink", name: "BLACKPINK", patterns: [/blackpink|블랙핑크/i] },
  { id: "aespa", name: "aespa", patterns: [/aespa|에스파/i] },
  { id: "ive", name: "IVE", patterns: [/\bive\b|아이브/i] },
  { id: "seventeen", name: "SEVENTEEN", patterns: [/seventeen|세븐틴/i] },
  { id: "stray-kids", name: "Stray Kids", patterns: [/stray\s?kids|스트레이\s?키즈|\bskz\b/i] },
  { id: "newjeans", name: "NewJeans", patterns: [/newjeans|뉴진스|\bnjz\b/i] },
  { id: "le-sserafim", name: "LE SSERAFIM", patterns: [/le\s?sserafim|르세라핌/i] },
  { id: "gidle", name: "(G)I-DLE", patterns: [/\(g\)i-dle|i-dle|아이들/i] },
  { id: "txt", name: "TXT", patterns: [/\btxt\b|tomorrow\s?x\s?together|투모로우바이투게더/i] },
  { id: "enhypen", name: "ENHYPEN", patterns: [/enhypen|엔하이픈/i] },
  { id: "ateez", name: "ATEEZ", patterns: [/ateez|에이티즈/i] },
  { id: "nct", name: "NCT", patterns: [/\bnct\b|엔시티/i] },
  { id: "riize", name: "RIIZE", patterns: [/riize|라이즈/i] },
  { id: "zerobaseone", name: "ZEROBASEONE", patterns: [/zerobaseone|\bzb1\b|제로베이스원/i] },
  { id: "illit", name: "ILLIT", patterns: [/illit|아일릿/i] },
  { id: "hearts2hearts", name: "Hearts2Hearts", patterns: [/hearts2hearts|하츠투하츠|\bh2h\b/i] },
  { id: "kiiikiii", name: "KiiiKiii", patterns: [/kiiikiii|키키/i] },
  { id: "twice", name: "TWICE", patterns: [/twice|트와이스/i] },
  { id: "babymonster", name: "BABYMONSTER", patterns: [/babymonster|베이비몬스터/i] },
  { id: "iu", name: "IU", patterns: [/\biu\b|아이유/i] },
  { id: "sm", name: "SM Entertainment", patterns: [/sm\s?entertainment|sm엔터테인먼트|\bsmtown\b/i] },
  { id: "yg", name: "YG Entertainment", patterns: [/yg\s?entertainment|yg엔터테인먼트/i] },
  { id: "jyp", name: "JYP Entertainment", patterns: [/jyp\s?entertainment|jyp엔터테인먼트/i] },
  { id: "hybe", name: "HYBE", patterns: [/\bhybe\b|하이브/i] },
];

/** 这些域名上的文章，发布方就是对应的公司（托管平台如 GitHub、arXiv 不算）。 */
export const PUBLISHER_DOMAINS: ReadonlyArray<{ entityId: string; domains: readonly string[] }> = [
  { entityId: "sm", domains: ["smentertainment.com"] },
  { entityId: "yg", domains: ["ygfamily.com", "yg-entertainment.com"] },
  { entityId: "jyp", domains: ["jype.com"] },
  { entityId: "hybe", domains: ["hybecorp.com"] },
];

/** 原文里的这些写法也算提到了对应主体。 */
export const IDENTITY_CONTEXT_ALIASES: ReadonlyArray<{ entityId: string; pattern: RegExp }> = [
  { entityId: "gidle", pattern: /\(여자\)아이들/i },
  { entityId: "newjeans", pattern: /\bNJZ\b/i },
];
