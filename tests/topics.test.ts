// Topic pages: which articles a topic takes, and their counts.
// Written before the code, from the ways it can go wrong:
// - a company topic takes an article about another company that only mentions it (several subjects,
//   its name nowhere in the title), or drops one about it whose title names it in English, in another
//   case, next to Chinese text, or only by a product (it is the article's only subject);
// - a Latin name matches inside another word ("Live" is not IVE); a headline naming a company
//   that is not a subject of the article gets in;
// - a technical-direction topic stops taking its tags;
// - withdrawn or not yet released articles appear in a list or a count;
// - an article or story page names a topic its reports do not belong to;
// - an article page cannot tell which of its tags are a topic's own, so they link to filtered lists;
// - a topic without content has no page, or an unknown slug or a page past the end has one.
import { fact, mediaSource as MEDIA, officialSource as OFFICIAL, report, story, topicTag as T } from "./topic-fixtures.ts";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { closeDb, sql } from "@aihot/backend/db";
import { stopBoss } from "@aihot/backend/jobs/queue";
import { TOPICS, loadTopicPage, listTopicSummaries, topicsOfStory } from "@aihot/backend/publication/topics";
import { buildApp } from "../apps/api/src/app.ts";

const app = await buildApp();

before(async () => {
  await sql`INSERT INTO sources (id, name, kind, tier, participation_mode, next_fetch_at) VALUES
    (${OFFICIAL}, 'Official', 'rss', 'T1', 'editorial', '2100-01-01'),
    (${MEDIA}, 'Media', 'rss', 'T2', 'editorial', '2100-01-01')`;
});
after(async () => {
  await app.close();
  await stopBoss();
  await closeDb();
});

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000);
const ids = (items: Array<{ id: string }>) => items.map((i) => i.id);
const page = async (slug: string, p = 1) => {
  const data = await loadTopicPage(slug, p, new Date());
  assert.ok(data, `${slug} page ${p}`);
  return data;
};
/** Every article of a topic, over all its pages. */
async function members(slug: string): Promise<string[]> {
  const first = await page(slug);
  const out = ids(first.items);
  for (let p = 2; p <= first.pageCount; p++) out.push(...ids((await page(slug, p)).items));
  return out;
}

test("a company topic takes the articles about it, not the ones that only mention it", async () => {
  const about = await report({ at: hoursAgo(30), title: `Supernova 推出新编曲版 ${T}`, subjects: ["aespa"] });
  const product = await report({ at: hoursAgo(31), title: `Whiplash 新版上线 ${T}`, subjects: ["aespa"] });
  const english = await report({ at: hoursAgo(32), title: `新歌发布 ${T}`, originalTitle: `aespa launches a song ${T}`, subjects: ["aespa", "blackpink"] });
  const subpoena = await report({ at: hoursAgo(33), title: `加州检察长向 BLACKPINK 发出传票 ${T}`, subjects: ["blackpink", "aespa", "hybe"] });
  const lowerCase = await report({ at: hoursAgo(34), title: `blackpink 公布新的安全框架 ${T}`, subjects: ["blackpink", "aespa"] });
  const pact = await report({ at: hoursAgo(35), title: `二十余家经纪公司签署安全协议 ${T}`, subjects: ["blackpink", "aespa", "sm"] });
  const liveTrap = await report({ at: hoursAgo(36), title: `Live 标准发布，BLACKPINK 参与 ${T}`, subjects: ["ive", "blackpink"] });
  const adjacent = await report({ at: hoursAgo(37), title: `发布IVE的新歌 ${T}`, subjects: ["ive", "blackpink"] });
  const headline = await report({ at: hoursAgo(38), title: `aespa 被一篇盘点提到 ${T}`, subjects: ["sm"] });
  const stage = await report({ at: hoursAgo(39), title: `打歌舞台节目发布 ${T}`, tags: ["打歌舞台"] });

  const aespa = await members("aespa");
  for (const id of [about, product, english]) assert.ok(aespa.includes(id), "about aespa");
  for (const id of [subpoena, lowerCase, pact, headline]) assert.ok(!aespa.includes(id), "only mentions aespa");
  const blackpink = await members("blackpink");
  for (const id of [subpoena, lowerCase, liveTrap]) assert.ok(blackpink.includes(id), "about BLACKPINK");
  for (const id of [english, pact]) assert.ok(!blackpink.includes(id), "only mentions BLACKPINK");
  const ive = await members("ive");
  assert.ok(ive.includes(adjacent), "IVE next to Chinese text");
  assert.ok(!ive.includes(liveTrap), "Live is not IVE");
  assert.ok((await members("music-shows")).includes(stage), "a stage topic takes its tag");

  // The article page names the topics it belongs to.
  const topicsOf = async (id: string) => {
    const res = await app.inject({ method: "GET", url: `/api/site/items/${id}` });
    return (JSON.parse(res.body) as { topics: Array<{ slug: string }> }).topics.map((t) => t.slug);
  };
  assert.deepEqual(await topicsOf(about), ["aespa", "comebacks"]);
  assert.deepEqual(await topicsOf(subpoena), ["blackpink", "comebacks"]);
  assert.deepEqual(await topicsOf(pact), ["comebacks"]);
  assert.deepEqual(await topicsOf(stage), ["comebacks", "music-shows"]);
});

test("an article page says which of its tags are a topic's own", async () => {
  // A direction's or a form's tags, and the tag cards show for a company (its subject tag is never shown).
  const id = await report({ at: hoursAgo(3), title: `aespa 公开打歌舞台 ${T}`, subjects: ["aespa", "blackpink"], tags: ["打歌舞台", "演唱会", "aespa", "BLACKPINK", "框架"] });
  const res = await app.inject({ method: "GET", url: `/api/site/items/${id}` });
  const body = JSON.parse(res.body) as { tags: string[]; tagTopics: Record<string, string>; topics: Array<{ slug: string }> };
  assert.deepEqual(body.tags, ["回归发行", "打歌舞台", "演唱会", "aespa", "BLACKPINK", "框架"]);
  assert.deepEqual(body.tagTopics, { "回归发行": "comebacks", "打歌舞台": "music-shows", "演唱会": "concerts-tours", aespa: "aespa", BLACKPINK: "blackpink" });
  // The company its title does not name is a topic of the tag, not of the article.
  assert.deepEqual(body.topics.map((t) => t.slug), ["aespa", "comebacks", "music-shows", "concerts-tours"]);
});

test("renaming a company topic keeps its old full name usable for search", async () => {
  const id = await report({at: hoursAgo(2), title: `防弹少年团新歌上线 ${T}`, subjects: ['bts'], selected: false});
  for (const query of ['防弹少年团', '방탄소년단']) {
    const res = await app.inject({method: 'GET', url: `/api/site/pool?q=${encodeURIComponent(query)}`});
    assert.equal(res.statusCode, 200);
    assert.ok(ids(JSON.parse(res.body).items).includes(id), 'full company names must still find subject-tagged reports');
  }
});

test("a story page names the topics of its reports", async () => {
  const launch = await story(`打歌舞台节目 V2 发布 ${T}`);
  await report({ source: OFFICIAL, at: hoursAgo(26), title: `打歌舞台节目 V2 发布 ${T}`, tags: ["打歌舞台"], fact: await fact(launch.id, "发布 V2") });
  assert.deepEqual(await topicsOfStory(launch.id), [{ slug: "comebacks", name: "回归" }, { slug: "music-shows", name: "打歌舞台" }]);
});

test("withdrawn articles stay out of lists and counts", async () => {
  const kept = await report({ at: hoursAgo(5), title: `TXT 发布新歌 ${T}`, subjects: ["txt"] });
  const withdrawn = await report({ at: hoursAgo(4), title: `TXT 撤回的消息 ${T}`, subjects: ["txt"] });
  await sql`UPDATE publications SET visibility = 'withdrawn' WHERE article_id = ${withdrawn}`;

  const data = await page("txt");
  assert.deepEqual(ids(data.items), [kept]);
  assert.equal(data.topic.total, 1);
  const summary = (await listTopicSummaries()).topics.find((t) => t.slug === "txt")!;
  assert.equal(summary.latest?.title, `TXT 发布新歌 ${T}`, "the index shows the newest public article");
});

test("every topic has a page; unknown topics and pages past the end have none", async () => {
  const empty = await page("awards-season");
  assert.equal(empty.topic.indexable, false, "a topic without content is not indexed");
  assert.deepEqual(empty.items, []);
  assert.equal(await loadTopicPage("not-a-topic", 1, new Date()), null);
  assert.equal(await loadTopicPage("awards-season", 2, new Date()), null);
  const index = await app.inject({ method: "GET", url: "/api/site/topics" });
  const body = JSON.parse(index.body) as { groups: Array<{ key: string }>; topics: Array<{ slug: string }> };
  assert.deepEqual(body.groups.map((g) => g.key), ["company", "field", "genre"]);
  assert.deepEqual(body.topics.map((t) => t.slug).sort(), TOPICS.map((t) => t.slug).sort(), "the index lists every topic");
});
