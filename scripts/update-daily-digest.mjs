#!/usr/bin/env node
/**
 * 毎朝 08:00 JST に GitHub Actions から実行され、
 * 1) 国内外の公式メディアRSS/Atomから6ジャンルの最新記事を直接収集（完全無料・API検索枠不要）
 * 2) Gemini API（検索ツールなしの無料テキスト枠）で厳選・日本語要約・ポイント作成
 *    ※万一 Gemini API が利用できない・無料枠超過時も、収集記事をそのまま安全に整形して更新
 * 3) 各公式ページから公式サムネイル画像（OGP）を取得
 * して src/data/seed-digests.json を更新するスクリプト。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.resolve(__dirname, "../src/data/seed-digests.json");

const API_KEY = process.env.GEMINI_API_KEY || "";
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const FALLBACK_MODELS = [MODEL, "gemini-2.5-flash-lite", "gemini-2.5-flash", "gemini-2.0-flash"];
const MAX_DAYS = 30;

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const FEEDS = [
  // テクノ・音楽
  { category: "techno", lang: "en", source: "Mixmag", url: "https://mixmag.net/rss.xml" },
  { category: "techno", lang: "en", source: "DJ Mag", url: "https://djmag.com/rss.xml" },
  { category: "techno", lang: "en", source: "Attack Magazine", url: "https://www.attackmagazine.com/feed/" },
  { category: "techno", lang: "ja", source: "iFLYER / 音楽", url: "https://news.google.com/rss/search?q=%E3%83%86%E3%82%AF%E3%83%8E+%E3%82%AF%E3%83%A9%E3%83%96+%E3%83%95%E3%82%A7%E3%82%B9+when:7d&hl=ja&gl=JP&ceid=JP:ja" },

  // 音楽機材（電子楽器・シンセ・モジュラー・DJ機材を最優先＋DTM・ギター・オーディオ）
  { category: "gear", lang: "en", source: "Synth Anatomy", url: "https://synthanatomy.com/feed/", priority: true },
  { category: "gear", lang: "en", source: "Gearnews", url: "https://www.gearnews.com/feed/", priority: true },
  { category: "gear", lang: "ja", source: "DTMステーション", url: "https://www.dtmstation.com/feed" },
  { category: "gear", lang: "ja", source: "AV Watch", url: "https://av.watch.impress.co.jp/data/rss/1.0/avw/feed.rdf" },

  // クルマ
  { category: "cars", lang: "ja", source: "Car Watch", url: "https://car.watch.impress.co.jp/data/rss/1.0/car/feed.rdf" },
  { category: "cars", lang: "ja", source: "Response", url: "https://response.jp/rss/index.rdf" },
  { category: "cars", lang: "ja", source: "Motor-Fan", url: "https://motor-fan.jp/feed/" },

  // 最新技術・テクノロジー（メカ・機構系を重視＋AI・ガジェット）
  { category: "tech", lang: "en", source: "New Atlas Robotics", url: "https://newatlas.com/robotics/index.rss", priority: true },
  { category: "tech", lang: "en", source: "Hackaday", url: "https://hackaday.com/blog/feed/", priority: true },
  { category: "tech", lang: "en", source: "IEEE Spectrum", url: "https://spectrum.ieee.org/feeds/topic/robotics.rss", priority: true },
  { category: "tech", lang: "ja", source: "MONOist", url: "https://rss.itmedia.co.jp/rss/2.0/monoist.xml", priority: true },
  { category: "tech", lang: "ja", source: "GIGAZINE", url: "https://gigazine.net/news/rss_2.0/" },
  { category: "tech", lang: "ja", source: "ITmedia AI+", url: "https://rss.itmedia.co.jp/rss/2.0/aiplus.xml" },

  // ガジェット
  { category: "gadgets", lang: "ja", source: "Gizmodo Japan", url: "https://www.gizmodo.jp/index.xml", priority: true },
  { category: "gadgets", lang: "ja", source: "PC Watch", url: "https://pc.watch.impress.co.jp/data/rss/1.0/pcw/feed.rdf" },
  { category: "gadgets", lang: "ja", source: "ケータイ Watch", url: "https://k-tai.watch.impress.co.jp/data/rss/1.0/ktw/feed.rdf" },
  { category: "gadgets", lang: "en", source: "The Verge", url: "https://www.theverge.com/rss/index.xml" },

  // 旅行
  { category: "travel", lang: "ja", source: "TRAICY", url: "https://www.traicy.com/feed" },
  { category: "travel", lang: "ja", source: "トラベル Watch", url: "https://travel.watch.impress.co.jp/data/rss/1.0/trw/feed.rdf" },

  // ライフハック
  { category: "lifehack", lang: "ja", source: "Lifehacker Japan", url: "https://www.lifehacker.jp/feed/index.xml" },
];

function getTodayJST() {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return { date, timestamp: `${date} ${parts.hour}:${parts.minute} JST` };
}

function decodeEntities(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#8217;/g, "’")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, "—")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanSnippet(raw) {
  return decodeEntities(raw)
    .replace(/The post .*? appeared first on .*$/i, "")
    .replace(/Continue reading.*$/i, "")
    .replace(/Read more.*$/i, "")
    .replace(/\[\s*(?:\.{3}|…)\s*\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function needsJapaneseTranslation(text) {
  if (!text) return false;
  const jpChars = (text.match(/[\u3040-\u30ff\u4e00-\u9faf]/g) || []).length;
  const latinChars = (text.match(/[A-Za-z]/g) || []).length;
  return latinChars >= 8 && jpChars < latinChars * 0.25;
}

async function translateToJapanese(text) {
  const cleaned = String(text || "").trim();
  if (!cleaned || !needsJapaneseTranslation(cleaned)) return cleaned;

  // 1. Google Translate free endpoint
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const url =
      "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ja&dt=t&q=" +
      encodeURIComponent(cleaned.slice(0, 900));
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT },
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const translated = Array.isArray(data?.[0])
        ? data[0].map((part) => (Array.isArray(part) ? part[0] || "" : "")).join("")
        : "";
      if (translated.trim()) {
        return translated.replace(/\s+/g, " ").trim();
      }
    }
  } catch {
    // fall through to MyMemory
  }

  // 2. Fallback: MyMemory free translation API
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const url =
      "https://api.mymemory.translated.net/get?q=" +
      encodeURIComponent(cleaned.slice(0, 480)) +
      "&langpair=en|ja";
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT },
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const translated = data?.responseData?.translatedText || "";
      if (translated && !translated.includes("MYMEMORY WARNING")) {
        return translated.replace(/\s+/g, " ").trim();
      }
    }
  } catch {
    // keep original if all translators fail
  }

  return cleaned;
}

const SOURCE_TAGS_JA = {
  Mixmag: ["テクノ", "クラブ"],
  "DJ Mag": ["DJ", "ダンスミュージック"],
  "Attack Magazine": ["電子音楽", "制作"],
  "iFLYER / 音楽": ["テクノ", "国内音楽"],
  "Synth Anatomy": ["シンセ", "電子楽器"],
  Gearnews: ["音楽機材", "シンセ"],
  "DTMステーション": ["DTM", "制作機材"],
  "AV Watch": ["オーディオ", "音響機材"],
  "Car Watch": ["クルマ", "新車"],
  Response: ["自動車", "モビリティ"],
  "Motor-Fan": ["クルマ", "技術"],
  "New Atlas Robotics": ["ロボティクス", "メカ・機構"],
  Hackaday: ["DIYメカ", "機構設計"],
  "IEEE Spectrum": ["ロボット工学", "最新機構"],
  MONOist: ["精密機械", "モノづくり"],
  GIGAZINE: ["最新技術", "ガジェット"],
  "ITmedia AI+": ["AI", "テクノロジー"],
  "Gizmodo Japan": ["ガジェット", "最新ギア"],
  "PC Watch": ["PC周辺機器", "ガジェット"],
  "ケータイ Watch": ["スマホ", "モバイル"],
  "The Verge": ["海外ガジェット", "ハードウェア"],
  TRAICY: ["旅行", "航空・ホテル"],
  "トラベル Watch": ["旅行", "観光"],
  "Lifehacker Japan": ["ライフハック", "仕事術"],
};

function parseRssItems(xml, feed) {
  const items = [];
  const blocks = xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];

  for (const block of blocks.slice(0, 8)) {
    const titleMatch = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkHrefMatch = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*\/?>/i);
    const linkTagMatch = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const descMatch =
      block.match(/<description[^>]*>([\s\S]*?)<\/description>/i) ||
      block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i) ||
      block.match(/<content:encoded[^>]*>([\s\S]*?)<\/content:encoded>/i);
    const imgMatch =
      block.match(/<media:content[^>]+url=["']([^"']+)["']/i) ||
      block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i) ||
      block.match(/<enclosure[^>]+url=["']([^"']+\.(?:jpg|jpeg|png|webp|avif)[^"']*)["']/i);

    const title = decodeEntities(titleMatch?.[1] || "");
    const rawLink = (linkHrefMatch?.[1] || linkTagMatch?.[1] || "").trim();
    const url = decodeEntities(rawLink).replace(/\s+/g, "");
    const snippet = cleanSnippet(descMatch?.[1] || "").slice(0, 280);
    const rssImage = imgMatch?.[1]?.replaceAll("&amp;", "&") || null;

    if (!title || !url || !url.startsWith("http")) continue;
    items.push({
      category: feed.category,
      lang: feed.lang,
      source: feed.source,
      priority: Boolean(feed.priority),
      title,
      snippet,
      url,
      rssImage,
    });
  }
  return items;
}

async function fetchAllFeeds() {
  const results = await Promise.all(
    FEEDS.map(async (feed) => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        const res = await fetch(feed.url, {
          redirect: "follow",
          signal: controller.signal,
          headers: { "User-Agent": USER_AGENT, Accept: "application/rss+xml, application/xml, text/xml, */*" },
        });
        clearTimeout(timer);
        if (!res.ok) return [];
        const xml = await res.text();
        return parseRssItems(xml, feed);
      } catch {
        return [];
      }
    })
  );
  return results.flat();
}

function extractImageFromHtml(html, baseUrl) {
  if (!html) return null;
  const patterns = [
    /<meta[^>]+(?:property|name)=["']og:image:secure_url["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image:secure_url["']/i,
    /<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i,
    /<meta[^>]+(?:property|name)=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']twitter:image(?::src)?["']/i,
  ];
  for (const pat of patterns) {
    const m = html.match(pat);
    if (m?.[1]) {
      const candidate = m[1].trim().replaceAll("&amp;", "&");
      if (candidate && !candidate.startsWith("data:")) {
        try {
          return new URL(candidate, baseUrl).toString();
        } catch {
          return candidate;
        }
      }
    }
  }
  return null;
}

async function resolveOfficialMedia(articleUrl, fallbackImg) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(articleUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "ja,en-US;q=0.9,en;q=0.8",
      },
    });
    clearTimeout(timer);
    const finalUrl = res.url || articleUrl;
    if (!res.ok) return { url: finalUrl, image: fallbackImg || null };
    const html = await res.text();
    return { url: finalUrl, image: extractImageFromHtml(html, finalUrl) || fallbackImg || null };
  } catch {
    return { url: articleUrl, image: fallbackImg || null };
  }
}

async function curateWithGemini(candidates, date, timestamp) {
  if (!API_KEY) return null;

  const compact = candidates.map((c, idx) => ({
    idx,
    category: c.category,
    lang: c.lang,
    source: c.source,
    priority: c.priority,
    title: c.title,
    snippet: c.snippet,
  }));

  const prompt = `あなたは個人向け朝刊アプリの編集長です。以下の「実在する最新記事候補リスト」から、合計21〜25件を厳選し、自然な日本語のダイジェストJSONを作成してください。

選定ルール:
- 全7ジャンル（techno, gear, cars, tech, gadgets, travel, lifehack）からバランスよく各3〜4件選ぶ
- gear（音楽機材）は電子楽器・シンセ・モジュラー・サンプラー・DJ機材の新製品・アップデート等のニュースがあれば漏らさず最優先で選び、あわせてDTM・ギター/エフェクター・オーディオも幅広く選ぶ
- tech（最新技術）はロボット・アクチュエータ・機構・精密機械などの「メカ・機構」系を2〜3件必ず含め、AI・先端研究も1〜2件含める
- gadgets（ガジェット）はスマホ、PC・キーボード、イヤホン、充電器、ウェアラブル、面白ハードウェアなどの注目新製品を3〜4件選ぶ
- 英語記事（lang: "en"）の title / summary / takeaway / keyPoints はすべて自然でわかりやすい日本語に翻訳・要約する
- 異なるジャンルからちょうど3件だけ featured: true にする
- 出力する記事は必ず候補の idx を指定すること（URLや記事を捏造しない）

出力は必ず次のJSONオブジェクトのみ（Markdownコードブロックや前置き説明なし）:
{
  "overview": "今日の全体ハイライトを2文以内の日本語で要約",
  "selected": [
    {
      "idx": 0,
      "featured": true,
      "title": "日本語の見出し",
      "summary": "2〜3文のわかりやすい日本語要約",
      "takeaway": "1文の要点ポイント",
      "keyPoints": ["要点1", "要点2"],
      "tags": ["タグ1", "タグ2", "タグ3"]
    }
  ]
}

記事候補リスト:
${JSON.stringify(compact)}`;

  for (const modelName of [...new Set(FALLBACK_MODELS)]) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelName
    )}:generateContent?key=${encodeURIComponent(API_KEY)}`;

    console.log(`Trying Gemini text curation with ${modelName}...`);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.25,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.warn(`Gemini ${modelName} unavailable (${res.status}): ${errText.slice(0, 220)}`);
        continue;
      }

      const data = await res.json();
      const rawText = (data.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || "")
        .join("\n")
        .trim();
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) continue;

      const parsed = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(parsed.selected) || parsed.selected.length < 6) continue;

      const articles = [];
      const usedIdx = new Set();
      for (const item of parsed.selected) {
        const cand = candidates[item.idx];
        if (!cand || usedIdx.has(item.idx)) continue;
        usedIdx.add(item.idx);
        articles.push({
          id: `${date}-${cand.category}-${String(articles.length + 1).padStart(2, "0")}`,
          category: cand.category,
          featured: Boolean(item.featured),
          lang: cand.lang,
          source: cand.source,
          title: String(item.title || cand.title),
          summary: String(item.summary || cand.snippet || cand.title),
          takeaway: String(item.takeaway || ""),
          keyPoints: Array.isArray(item.keyPoints) ? item.keyPoints.map(String).slice(0, 3) : [],
          tags: Array.isArray(item.tags) ? item.tags.map(String).slice(0, 4) : [cand.source],
          url: cand.url,
          rssImage: cand.rssImage,
        });
      }

      if (articles.length >= 6) {
        console.log(`Gemini (${modelName}) curated ${articles.length} articles!`);
        return {
          overview: String(parsed.overview || `${date}の最新6ジャンルダイジェストです。`),
          articles,
        };
      }
    } catch (err) {
      console.warn(`Gemini ${modelName} error:`, err.message);
    }
  }
  return null;
}

async function curateDirectFallback(candidates, date) {
  console.log("Using direct RSS curation + free Japanese auto-translation.");
  const targets = { techno: 3, gear: 4, cars: 3, tech: 4, gadgets: 4, travel: 3, lifehack: 3 };
  const rawPicked = [];
  const featuredCats = new Set();

  for (const [cat, limit] of Object.entries(targets)) {
    const pool = candidates
      .filter((c) => c.category === cat)
      .sort((a, b) => Number(b.priority) - Number(a.priority));

    const bySource = new Map();
    for (const item of pool) {
      if (!bySource.has(item.source)) bySource.set(item.source, []);
      bySource.get(item.source).push(item);
    }

    const selected = [];
    let round = 0;
    while (selected.length < limit) {
      let added = false;
      for (const list of bySource.values()) {
        if (list[round] && selected.length < limit) {
          selected.push(list[round]);
          added = true;
        }
      }
      if (!added) break;
      round++;
    }

    selected.forEach((cand, i) => {
      const makeFeatured =
        i === 0 && featuredCats.size < 3 && ["gear", "tech", "cars", "techno"].includes(cat);
      if (makeFeatured) featuredCats.add(cat);
      rawPicked.push({ cand, cat, i, makeFeatured });
    });
  }

  // Translate all English titles & summaries into natural Japanese
  const picked = [];
  for (const { cand, cat, i, makeFeatured } of rawPicked) {
    const titleJa = await translateToJapanese(cand.title);
    const rawSummary = cand.snippet || "";
    const summaryJa = rawSummary
      ? await translateToJapanese(rawSummary)
      : `${cand.source} が報じた最新ニュースです。詳しい内容は元記事から確認できます。`;

    const firstSentence = summaryJa.split("。")[0]?.trim() || "";
    const takeaway =
      firstSentence && firstSentence.length >= 12 && firstSentence.length <= 85
        ? `${firstSentence}。`
        : `${cand.source} 発の注目ニュース。`;

    picked.push({
      id: `${date}-${cat}-${String(i + 1).padStart(2, "0")}`,
      category: cat,
      featured: makeFeatured,
      lang: cand.lang,
      source: cand.source,
      title: titleJa,
      summary: summaryJa,
      takeaway,
      keyPoints: [],
      tags: SOURCE_TAGS_JA[cand.source] || [cand.source],
      url: cand.url,
      rssImage: cand.rssImage,
    });
  }

  return {
    overview: `${date}の国内外7ジャンル（テクノ・音楽、音楽機材、クルマ、最新技術・メカ、ガジェット、旅行、ライフハック）の最新ニュースを自動収集・日本語化しました。`,
    articles: picked,
  };
}

async function main() {
  const { date, timestamp } = getTodayJST();
  const existing = fs.existsSync(DATA_PATH)
    ? JSON.parse(fs.readFileSync(DATA_PATH, "utf8"))
    : { digests: [] };

  // 定期実行（schedule）の予備枠で、今朝6時以降にすでに今日の号が作成済みならスキップ
  const isScheduled = process.env.GITHUB_EVENT_NAME === "schedule";
  const todayExisting = (existing.digests || []).find((d) => d.date === date);
  if (isScheduled && todayExisting?.generatedAt) {
    const hourMatch = todayExisting.generatedAt.match(/\s(\d{2}):\d{2}\s+JST/);
    const genHour = hourMatch ? Number(hourMatch[1]) : -1;
    if (genHour >= 6) {
      console.log(`Already updated this morning (${todayExisting.generatedAt}); skipping backup run.`);
      return;
    }
  }

  const previousUrls = new Set(
    (existing.digests || [])
      .filter((d) => d.date !== date)
      .slice(0, 5)
      .flatMap((d) => (d.articles || []).map((a) => a.url))
  );

  console.log(`Fetching official RSS feeds for ${date}...`);
  const allFetched = await fetchAllFeeds();
  const seenUrl = new Set();
  const candidates = allFetched.filter((item) => {
    if (seenUrl.has(item.url) || previousUrls.has(item.url)) return false;
    seenUrl.add(item.url);
    return true;
  });

  console.log(`Collected ${candidates.length} fresh candidate articles across 6 categories.`);
  if (candidates.length === 0) {
    throw new Error("公式RSSから記事を取得できませんでした");
  }

  // Cap candidates sent to LLM to keep token usage tiny & fast
  const perCatCap = { techno: 8, gear: 12, cars: 8, tech: 12, gadgets: 12, travel: 8, lifehack: 8 };
  const trimmed = [];
  for (const [cat, cap] of Object.entries(perCatCap)) {
    const items = candidates.filter((c) => c.category === cat).slice(0, cap);
    trimmed.push(...items);
  }

  const curated =
    (await curateWithGemini(trimmed, date, timestamp)) ||
    (await curateDirectFallback(trimmed, date));

  // Safety net: ensure no article remains untranslated English
  for (const article of curated.articles) {
    if (needsJapaneseTranslation(article.title)) {
      article.title = await translateToJapanese(article.title);
    }
    if (needsJapaneseTranslation(article.summary)) {
      article.summary = await translateToJapanese(article.summary);
    }
    if (needsJapaneseTranslation(article.takeaway)) {
      article.takeaway = await translateToJapanese(article.takeaway);
    }
  }

  console.log(`Resolving official OGP images for ${curated.articles.length} articles...`);
  const enrichedArticles = await Promise.all(
    curated.articles.map(async (article) => {
      const media = await resolveOfficialMedia(article.url, article.rssImage);
      const { rssImage: _ignore, ...rest } = article;
      return {
        ...rest,
        url: media.url,
        image: media.image || null,
      };
    })
  );

  const newDigest = {
    date,
    generatedAt: timestamp,
    overview: curated.overview,
    articles: enrichedArticles,
  };

  const otherDigests = (existing.digests || []).filter((d) => d.date !== date);
  const mergedDigests = [newDigest, ...otherDigests]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_DAYS);

  fs.writeFileSync(DATA_PATH, JSON.stringify({ digests: mergedDigests }, null, 2) + "\n");
  const imgCount = enrichedArticles.filter((a) => a.image).length;
  console.log(`Saved ${date}: ${enrichedArticles.length} articles (${imgCount} official images).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
