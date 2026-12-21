#!/usr/bin/env node
/**
 * 毎朝 08:00 JST に GitHub Actions から実行され、
 * Gemini API（Google 検索グラウンディング）＋公式OGP画像取得で
 * src/data/seed-digests.json を最新化するスクリプト。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.resolve(__dirname, "../src/data/seed-digests.json");

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const FALLBACK_MODELS = [MODEL, "gemini-3.5-flash", "gemini-2.5-flash"];
const MAX_DAYS = 30;

if (!API_KEY) {
  console.error("Error: GEMINI_API_KEY が設定されていません。GitHub Secrets に登録してください。");
  process.exit(1);
}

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

  let raw = null;
  for (const pat of patterns) {
    const m = html.match(pat);
    if (m?.[1]) {
      const candidate = m[1].trim().replaceAll("&amp;", "&");
      if (candidate && !candidate.startsWith("data:")) {
        raw = candidate;
        break;
      }
    }
  }
  if (!raw) return null;
  try {
    return new URL(raw, baseUrl).toString();
  } catch {
    return raw;
  }
}

async function resolveOfficialMedia(articleUrl) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(articleUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "ja,en-US;q=0.9,en;q=0.8",
      },
    });
    clearTimeout(timer);
    const finalUrl = res.url || articleUrl;
    if (!res.ok) return { url: finalUrl, image: null };
    const html = await res.text();
    return { url: finalUrl, image: extractImageFromHtml(html, finalUrl) };
  } catch {
    return { url: articleUrl, image: null };
  }
}

async function main() {
  const { date, timestamp } = getTodayJST();
  const existing = fs.existsSync(DATA_PATH)
    ? JSON.parse(fs.readFileSync(DATA_PATH, "utf8"))
    : { digests: [] };

  const previousTitles = (existing.digests?.[0]?.articles || [])
    .map((a) => `- ${a.title}`)
    .slice(0, 25)
    .join("\n");

  const prompt = `今日（${date}・日本時間）の最新ニュースをWeb検索し、以下の6ジャンルから合計18〜22件の日本語ダイジェストを作成してください。
海外メディアの記事も積極的に拾い、海外記事は自然な日本語に要約して lang を "en"、国内記事は "ja" にしてください。

${previousTitles ? `直近で掲載済みの記事（重複を避けて新しいニュースを優先してください）:\n${previousTitles}\n` : ""}
対象ジャンル（category 値）:
- techno: テクノ・音楽（Resident Advisor, Mixmag, クラブ・フェス・新譜など、3件目安）
- gear: 音楽機材（電子楽器・シンセサイザー・モジュラーシンセ/Eurorack・サンプラー・DJ機材の新製品・アップデート等のニュースが出たときは漏らさず最優先で拾う〈新着がない日に無理な水増しはしない〉。あわせてDTM/制作機材〈オーディオI/F・モニター・プラグイン〉、ギター/エフェクター、リスニングオーディオ〈レコードプレイヤー等〉も幅広く収録。3〜4件目安）
- cars: クルマ（新車, EV, スポーツカー, Car Watch, Response, Motor-Fanなど、3件目安）
- tech: 最新技術・テクノロジー（とくにロボット・アクチュエータ・減速機・精密機械・新機構・ハードウェア工学などの「メカ・機構」系を2〜3件必ず含め、あわせてAI・ガジェット系も1〜2件含める。MONOist, IEEE Spectrum, New Atlas, Hackaday, GIGAZINE, ITmedia, The Vergeなど。4件目安）
- travel: 旅行（航空・マイル, 新規ホテル, 観光スポット, セール情報, TRAICYなど、3件目安）
- lifehack: ライフハック（仕事術, 生産性向上, 便利アプリ・自動化, Lifehackerなど、3件目安）

出力は必ず次のJSONオブジェクトのみ（Markdownコードブロックや前置き説明なし）で返してください:
{
  "date": "${date}",
  "generatedAt": "${timestamp}",
  "overview": "今日の全体ハイライトを2文以内の日本語で要約",
  "articles": [
    {
      "id": "${date}-gear-01",
      "category": "gear",
      "featured": true,
      "lang": "en",
      "source": "媒体名",
      "title": "日本語の見出し",
      "summary": "2〜3文のわかりやすい日本語要約",
      "takeaway": "1文の要点ポイント",
      "keyPoints": ["要点1", "要点2", "要点3"],
      "tags": ["タグ1", "タグ2", "タグ3"],
      "url": "検索で取得した実在する記事URL"
    }
  ]
}
制約:
- 異なるジャンルから3件だけ featured: true にする
- すべての url は実在する個別記事のURLを使う`;

  const modelsToTry = [...new Set(FALLBACK_MODELS)];
  let data = null;
  let lastError = null;

  for (const modelName of modelsToTry) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelName
    )}:generateContent?key=${encodeURIComponent(API_KEY)}`;

    console.log(`Fetching daily digest for ${date} using ${modelName}...`);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.3 },
      }),
    });

    if (res.ok) {
      data = await res.json();
      break;
    }

    const errText = await res.text();
    lastError = `Gemini API error (${res.status} on ${modelName}): ${errText.slice(0, 400)}`;
    console.warn(lastError);
    if (res.status !== 404) {
      break;
    }
  }

  if (!data) {
    throw new Error(lastError || "Gemini API 呼び出しに失敗しました");
  }
  const rawText = (data.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || "")
    .join("\n")
    .trim();

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Gemini 応答から JSON を抽出できませんでした");
  }

  const parsed = JSON.parse(jsonMatch[0]);
  if (!Array.isArray(parsed.articles) || parsed.articles.length === 0) {
    throw new Error("記事配列が空でした");
  }

  const validCats = new Set(["techno", "gear", "cars", "tech", "travel", "lifehack"]);
  const cleanedArticles = parsed.articles
    .filter((a) => a && validCats.has(a.category) && a.title && a.url)
    .map((a, idx) => ({
      id: a.id || `${date}-${a.category}-${String(idx + 1).padStart(2, "0")}`,
      category: a.category,
      featured: Boolean(a.featured),
      lang: a.lang === "en" ? "en" : "ja",
      source: String(a.source || "Web"),
      title: String(a.title),
      summary: String(a.summary || ""),
      takeaway: String(a.takeaway || ""),
      keyPoints: Array.isArray(a.keyPoints) ? a.keyPoints.map(String) : [],
      tags: Array.isArray(a.tags) ? a.tags.map(String).slice(0, 4) : [],
      url: String(a.url),
    }));

  console.log(`Resolving official OGP images for ${cleanedArticles.length} articles...`);
  const enrichedArticles = await Promise.all(
    cleanedArticles.map(async (article) => {
      const media = await resolveOfficialMedia(article.url);
      return {
        ...article,
        url: media.url,
        image: media.image || null,
      };
    })
  );

  const newDigest = {
    date,
    generatedAt: timestamp,
    overview: String(parsed.overview || ""),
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
