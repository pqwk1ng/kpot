// 英文版用的行业词：类别、标签、主题和组合/公司的英文名。键是 taxonomy.ts、topics.json 里的中文写法或 key；
// 换行业时和它们一起改。网页英文页和英文的公开接口都读这里，没写到的词照原样显示；tests/industry-english.standalone.test.ts 检查都写到了。
import type { CATEGORIES } from "./taxonomy.ts";

type CategoryKey = (typeof CATEGORIES)[number]["key"];

/** 类别：筛选标签、分类 RSS 标题、日报栏目。 */
export const CATEGORY_EN: Record<CategoryKey, { label: string; feedLabel: string; section: string }> = {
  comeback: { label: "Comebacks", feedLabel: "Comebacks & New Releases", section: "Comebacks & new releases" },
  "music-show": { label: "Music Shows", feedLabel: "Music Shows & Stages", section: "Music shows & stages" },
  charts: { label: "Charts", feedLabel: "Charts & Records", section: "Charts & records" },
  awards: { label: "Awards", feedLabel: "Award Shows", section: "Award shows" },
  concerts: { label: "Concerts", feedLabel: "Concerts & Fan Meetings", section: "Concerts & fan meetings" },
  sales: { label: "Sales", feedLabel: "Sales & Certifications", section: "Sales & certifications" },
  announcements: { label: "Announcements", feedLabel: "Official Announcements", section: "Official announcements" },
  screen: { label: "Screen", feedLabel: "TV, Film & Variety", section: "TV, film & variety" },
};

/** 标签（含 TAG_DISPLAY 里给读者看的短词）。 */
export const TAG_EN: Record<string, string> = {
  回归发行: "New releases", 打歌舞台: "Music-show stages", 一位: "Music-show wins", 榜单纪录: "Chart records", 颁奖: "Awards",
  演唱会: "Concerts", 见面会: "Fan meetings", 销量认证: "Sales & certifications", 官方公告: "Official announcements",
  影视综艺: "TV & variety", 行业动态: "Industry", 解读盘点: "Analysis", 其他: "Other",
  回归: "Comebacks", 初舞台: "First stages", 打歌: "Music shows", 巡演: "Tours", 出道: "Debuts", OST: "OST",
  合作舞台: "Collaboration stages", 年末舞台: "Year-end stages", 音乐节: "Festivals", 粉丝见面会: "Fan meetings", 世界巡演: "World tours",
};

/** 主题（topics.json 的 slug）：名字和一句话介绍。 */
export const TOPIC_EN: Record<string, { name: string; definition: string }> = {
  "bts": { name: "BTS", definition: "Comebacks, stages, chart results, awards and official updates from BTS." },
  "blackpink": { name: "BLACKPINK", definition: "Comebacks, stages, chart results, awards and official updates from BLACKPINK." },
  "aespa": { name: "aespa", definition: "Comebacks, stages, chart results, awards and official updates from aespa." },
  "ive": { name: "IVE", definition: "Comebacks, stages, chart results, awards and official updates from IVE." },
  "seventeen": { name: "SEVENTEEN", definition: "Comebacks, stages, chart results, awards and official updates from SEVENTEEN." },
  "stray-kids": { name: "Stray Kids", definition: "Comebacks, stages, chart results, awards and official updates from Stray Kids." },
  "newjeans": { name: "NewJeans", definition: "Comebacks, stages, chart results, awards and official updates from NewJeans." },
  "le-sserafim": { name: "LE SSERAFIM", definition: "Comebacks, stages, chart results, awards and official updates from LE SSERAFIM." },
  "gidle": { name: "(G)I-DLE", definition: "Comebacks, stages, chart results, awards and official updates from (G)I-DLE." },
  "txt": { name: "TXT", definition: "Comebacks, stages, chart results, awards and official updates from TXT." },
  "enhypen": { name: "ENHYPEN", definition: "Comebacks, stages, chart results, awards and official updates from ENHYPEN." },
  "ateez": { name: "ATEEZ", definition: "Comebacks, stages, chart results, awards and official updates from ATEEZ." },
  "nct": { name: "NCT", definition: "Comebacks, stages, chart results, awards and official updates from NCT." },
  "riize": { name: "RIIZE", definition: "Comebacks, stages, chart results, awards and official updates from RIIZE." },
  "zerobaseone": { name: "ZEROBASEONE", definition: "Comebacks, stages, chart results, awards and official updates from ZEROBASEONE." },
  "illit": { name: "ILLIT", definition: "Comebacks, stages, chart results, awards and official updates from ILLIT." },
  "hearts2hearts": { name: "Hearts2Hearts", definition: "Comebacks, stages, chart results, awards and official updates from Hearts2Hearts." },
  "kiiikiii": { name: "KiiiKiii", definition: "Comebacks, stages, chart results, awards and official updates from KiiiKiii." },
  "a2o-lite": { name: "A2O LITE", definition: "Comebacks, stages, chart results, awards and official updates from A2O LITE." },
  "twice": { name: "TWICE", definition: "Comebacks, stages, chart results, awards and official updates from TWICE." },
  "red-velvet": { name: "Red Velvet", definition: "Comebacks, stages, chart results, awards and official updates from Red Velvet." },
  "itzy": { name: "ITZY", definition: "Comebacks, stages, chart results, awards and official updates from ITZY." },
  "nmixx": { name: "NMIXX", definition: "Comebacks, stages, chart results, awards and official updates from NMIXX." },
  "babymonster": { name: "BABYMONSTER", definition: "Comebacks, stages, chart results, awards and official updates from BABYMONSTER." },
  "boynextdoor": { name: "BOYNEXTDOOR", definition: "Comebacks, stages, chart results, awards and official updates from BOYNEXTDOOR." },
  "tws": { name: "TWS", definition: "Comebacks, stages, chart results, awards and official updates from TWS." },
  "exo": { name: "EXO", definition: "Comebacks, stages, chart results, awards and official updates from EXO." },
  "shinee": { name: "SHINee", definition: "Comebacks, stages, chart results, awards and official updates from SHINee." },
  "bigbang": { name: "BIGBANG", definition: "Comebacks, stages, chart results, awards and official updates from BIGBANG." },
  "iu": { name: "IU", definition: "Comebacks, stages, chart results, awards and official updates from IU." },
  "sm": { name: "SM Entertainment", definition: "Comebacks, stages, chart results, awards and official updates from SM Entertainment." },
  "yg": { name: "YG Entertainment", definition: "Comebacks, stages, chart results, awards and official updates from YG Entertainment." },
  "jyp": { name: "JYP Entertainment", definition: "Comebacks, stages, chart results, awards and official updates from JYP Entertainment." },
  "hybe": { name: "HYBE", definition: "Comebacks, stages, chart results, awards and official updates from HYBE." },
  comebacks: { name: "Comebacks", definition: "New songs, new albums and comeback schedules across K-pop." },
  "awards-season": { name: "Awards Season", definition: "Lineups, nominations and results from MAMA, MMA, the Golden Disc Awards and more." },
  "charts-records": { name: "Charts & Records", definition: "Circle, Hanteo and Billboard results, records and sales certifications." },
  "music-shows": { name: "Music Shows", definition: "Stages and wins from Music Bank, Music Core, Inkigayo and M Countdown." },
  "concerts-tours": { name: "Concerts & Tours", definition: "Concerts, world tours and fan meetings: announcements and reports." },
};

/** 主题分组（topics.json 的 groups）。 */
export const TOPIC_GROUP_EN: Record<string, { name: string; blurb: string }> = {
  company: { name: "Groups & Agencies", blurb: "Follow the key groups, artists and agencies: comebacks, stages and moves" },
  field: { name: "Areas", blurb: "Go deep by area: comebacks, awards, charts…" },
  genre: { name: "Content Types", blurb: "Browse by kind: new songs, stages, announcements, analysis…" },
};

/** 日报报头“N 次回归”。 */
export const RELEASE_UNIT_EN = { one: "comeback", many: "comebacks" };
