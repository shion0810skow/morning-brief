"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import ArticleCard from "@/components/ArticleCard";
import ArticleModal from "@/components/ArticleModal";
import { CATEGORIES, CATEGORY_MAP, formatJapaneseDate } from "@/lib/categories";
import type { Article, CategoryId, InitialBriefingData } from "@/types/digest";

const STORAGE_KEYS = {
  theme: "morning_brief_theme",
  bookmarks: "morning_brief_bookmarks_v2",
  readIds: "morning_brief_read_v2",
};

interface BriefingClientProps {
  initialData: InitialBriefingData;
}

export default function BriefingClient({ initialData }: BriefingClientProps) {
  const { digests, storageMode } = initialData;
  const dates = useMemo(() => digests.map((d) => d.date), [digests]);

  const [currentDate, setCurrentDate] = useState<string>(dates[0] ?? "");
  const [activeCategory, setActiveCategory] = useState<CategoryId | "all">(
    "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [bookmarksOnly, setBookmarksOnly] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [bookmarks, setBookmarks] = useState<Set<string>>(
    () => new Set(initialData.states.bookmarks)
  );
  const [readIds, setReadIds] = useState<Set<string>>(
    () => new Set(initialData.states.readIds)
  );
  const [modalArticle, setModalArticle] = useState<Article | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  // Hydrate theme & local state fallback
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
      if (savedTheme === "light" || savedTheme === "dark") {
        setTheme(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
      }
      if (storageMode === "local") {
        const bm = JSON.parse(
          localStorage.getItem(STORAGE_KEYS.bookmarks) || "[]"
        );
        const rd = JSON.parse(
          localStorage.getItem(STORAGE_KEYS.readIds) || "[]"
        );
        if (Array.isArray(bm)) setBookmarks(new Set(bm));
        if (Array.isArray(rd)) setReadIds(new Set(rd));
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, [storageMode]);

  const persistStates = useCallback(
    (
      nextBookmarks: Set<string>,
      nextReadIds: Set<string>,
      changedIds: string[]
    ) => {
      try {
        localStorage.setItem(
          STORAGE_KEYS.bookmarks,
          JSON.stringify([...nextBookmarks])
        );
        localStorage.setItem(
          STORAGE_KEYS.readIds,
          JSON.stringify([...nextReadIds])
        );
      } catch {
        // Ignore storage errors
      }

      if (storageMode === "supabase" && changedIds.length > 0) {
        const updates = changedIds.map((id) => ({
          articleId: id,
          bookmarked: nextBookmarks.has(id),
          isRead: nextReadIds.has(id),
        }));
        fetch("/api/articles/state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ updates }),
        }).catch(() => {
          // Local state already updated optimistically
        });
      }
    },
    [storageMode]
  );

  const toggleBookmark = useCallback(
    (id: string) => {
      setBookmarks((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        persistStates(next, readIds, [id]);
        return next;
      });
    },
    [persistStates, readIds]
  );

  const toggleRead = useCallback(
    (id: string, forceRead?: boolean) => {
      setReadIds((prev) => {
        const next = new Set(prev);
        const target = forceRead !== undefined ? forceRead : !next.has(id);
        if (target) next.add(id);
        else next.delete(id);
        persistStates(bookmarks, next, [id]);
        return next;
      });
    },
    [bookmarks, persistStates]
  );

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, next);
    } catch {
      // Ignore
    }
  };

  const resetFilters = () => {
    setBookmarksOnly(false);
    setUnreadOnly(false);
    setActiveCategory("all");
    setSearchQuery("");
    if (dates[0]) setCurrentDate(dates[0]);
  };

  const currentDigest = useMemo(
    () => digests.find((d) => d.date === currentDate) ?? digests[0] ?? null,
    [digests, currentDate]
  );

  const allArticles = useMemo<Article[]>(
    () =>
      digests.flatMap((d) =>
        d.articles.map((a) => ({ ...a, digestDate: d.date }))
      ),
    [digests]
  );

  const baseArticles = useMemo<Article[]>(() => {
    if (bookmarksOnly) {
      return allArticles.filter((a) => bookmarks.has(a.id));
    }
    return (
      currentDigest?.articles.map((a) => ({
        ...a,
        digestDate: currentDigest.date,
      })) ?? []
    );
  }, [allArticles, bookmarks, bookmarksOnly, currentDigest]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { all: baseArticles.length };
    for (const a of baseArticles) {
      map[a.category] = (map[a.category] || 0) + 1;
    }
    return map;
  }, [baseArticles]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseArticles.filter((article) => {
      if (activeCategory !== "all" && article.category !== activeCategory) {
        return false;
      }
      if (unreadOnly && readIds.has(article.id)) {
        return false;
      }
      if (q) {
        const hay = [
          article.title,
          article.summary,
          article.takeaway,
          article.source,
          ...article.tags,
          ...article.keyPoints,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeCategory, baseArticles, readIds, searchQuery, unreadOnly]);

  const showHighlights =
    !bookmarksOnly &&
    !unreadOnly &&
    activeCategory === "all" &&
    !searchQuery.trim() &&
    Boolean(currentDigest);

  const featuredArticles = useMemo(
    () =>
      showHighlights
        ? filteredArticles.filter((a) => a.featured).slice(0, 3)
        : [],
    [filteredArticles, showHighlights]
  );

  const mainFeedArticles = useMemo(() => {
    if (!showHighlights) return filteredArticles;
    const featuredIds = new Set(featuredArticles.map((a) => a.id));
    return filteredArticles.filter((a) => !featuredIds.has(a.id));
  }, [featuredArticles, filteredArticles, showHighlights]);

  const dateIndex = dates.indexOf(currentDate);
  const canGoPrev =
    !bookmarksOnly && dateIndex !== -1 && dateIndex < dates.length - 1;
  const canGoNext = !bookmarksOnly && dateIndex > 0;

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      const inInput =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (e.key === "Escape" && !modalArticle && searchQuery) {
        setSearchQuery("");
        searchRef.current?.blur();
        return;
      }
      if (inInput || modalArticle) return;

      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "ArrowLeft" && canGoPrev) {
        setCurrentDate(dates[dateIndex + 1]);
      } else if (e.key === "ArrowRight" && canGoNext) {
        setCurrentDate(dates[dateIndex - 1]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canGoNext, canGoPrev, dateIndex, dates, modalArticle, searchQuery]);

  const currentTotal = currentDigest?.articles.length ?? 0;
  const currentReadCount = currentDigest
    ? currentDigest.articles.filter((a) => readIds.has(a.id)).length
    : 0;
  const readPct =
    currentTotal > 0 ? Math.round((currentReadCount / currentTotal) * 100) : 0;

  const handleMarkAllToggle = () => {
    if (!currentDigest) return;
    const allRead = currentDigest.articles.every((a) => readIds.has(a.id));
    const next = new Set(readIds);
    const ids: string[] = [];
    for (const a of currentDigest.articles) {
      ids.push(a.id);
      if (allRead) next.delete(a.id);
      else next.add(a.id);
    }
    setReadIds(next);
    persistStates(bookmarks, next, ids);
  };

  return (
    <div className="relative min-h-screen">
      <div
        className="bg-studio-glow pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
      />

      {/* Sticky Topbar */}
      <header
        className="sticky top-0 z-40 border-b backdrop-blur-xl"
        style={{
          backgroundColor: "var(--bg-topbar)",
          borderColor: "var(--border)",
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={resetFilters}
            className="flex cursor-pointer items-center gap-2.5 text-left"
            title="ホームに戻る"
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-orange-500 shadow-[0_0_12px_#f97316]" />
            <span className="flex flex-col leading-tight">
              <span className="font-mono-ui text-sm font-semibold tracking-[0.08em]">
                MORNING BRIEF
              </span>
              <span
                className="font-mono-ui flex items-center gap-1.5 text-[10px] tracking-[0.06em]"
                style={{ color: "var(--text-muted)" }}
              >
                <span>08:00 JST AUTO DIGEST</span>
              </span>
            </span>
          </button>

          {/* Date Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canGoPrev}
              onClick={() => canGoPrev && setCurrentDate(dates[dateIndex + 1])}
              aria-label="前の日付"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-35"
              style={{
                backgroundColor: "var(--bg-chip)",
                borderColor: "var(--border)",
                color: "var(--text-secondary)",
              }}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <select
              value={currentDate}
              disabled={bookmarksOnly || dates.length === 0}
              onChange={(e) => setCurrentDate(e.target.value)}
              aria-label="号を選択"
              className="font-mono-ui h-8 cursor-pointer rounded-lg border px-2.5 text-xs focus:outline-none disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-input)",
                borderColor: "var(--border)",
                color: "var(--text-primary)",
              }}
            >
              {dates.map((d) => (
                <option key={d} value={d}>
                  {formatJapaneseDate(d)}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!canGoNext}
              onClick={() => canGoNext && setCurrentDate(dates[dateIndex - 1])}
              aria-label="新しい日付"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-35"
              style={{
                backgroundColor: "var(--bg-chip)",
                borderColor: "var(--border)",
                color: "var(--text-secondary)",
              }}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Search & Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                ref={searchRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="キーワード検索..."
                aria-label="記事を検索"
                className="h-8 w-40 rounded-lg border pr-7 pl-8 text-xs transition-all focus:w-52 focus:border-orange-500 focus:outline-none sm:w-48"
                style={{
                  backgroundColor: "var(--bg-input)",
                  borderColor: "var(--border)",
                  color: "var(--text-primary)",
                }}
              />
              <kbd
                className="font-mono-ui pointer-events-none absolute right-2 hidden rounded border px-1 text-[10px] sm:inline"
                style={{
                  borderColor: "var(--border)",
                  color: "var(--text-muted)",
                }}
              >
                /
              </kbd>
            </div>

            <button
              type="button"
              aria-pressed={bookmarksOnly}
              onClick={() => setBookmarksOnly((v) => !v)}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                bookmarksOnly
                  ? "border-orange-500/50 bg-orange-500/15 text-orange-400"
                  : ""
              }`}
              style={
                bookmarksOnly
                  ? undefined
                  : {
                      backgroundColor: "var(--bg-chip)",
                      borderColor: "var(--border)",
                      color: "var(--text-secondary)",
                    }
              }
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">保存済み</span>
              <span
                className="font-mono-ui rounded-full px-1.5 text-[11px]"
                style={{
                  backgroundColor: "var(--bg-chip-hover)",
                  color: "var(--text-primary)",
                }}
              >
                {bookmarks.size}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={unreadOnly}
              onClick={() => setUnreadOnly((v) => !v)}
              className={`inline-flex h-8 cursor-pointer items-center rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                unreadOnly
                  ? "border-orange-500/50 bg-orange-500/15 text-orange-400"
                  : ""
              }`}
              style={
                unreadOnly
                  ? undefined
                  : {
                      backgroundColor: "var(--bg-chip)",
                      borderColor: "var(--border)",
                      color: "var(--text-secondary)",
                    }
              }
            >
              未読のみ
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="ライト・ダーク切替"
              title="ライト・ダーク切替"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors"
              style={{
                backgroundColor: "var(--bg-chip)",
                borderColor: "var(--border)",
                color: "var(--text-secondary)",
              }}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Category Filter Bar */}
        <nav
          aria-label="ジャンルフィルター"
          className="border-t"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="no-scrollbar mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto px-4 py-2 sm:px-6">
            {CATEGORIES.map((cat) => {
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                    active ? "shadow-sm" : "border-transparent"
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: "var(--bg-card)",
                          borderColor: "var(--border-strong)",
                          color: "var(--text-primary)",
                        }
                      : {
                          color: "var(--text-secondary)",
                        }
                  }
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span>{cat.label}</span>
                  <span
                    className="font-mono-ui text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {categoryCounts[cat.id] || 0}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-7xl px-4 pt-7 pb-16 sm:px-6">
        {/* Edition Header */}
        <section
          className="mb-7 border-b pb-6"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <span
              className="font-mono-ui text-[11px] font-semibold tracking-[0.12em]"
              style={{ color: "var(--accent)" }}
            >
              {bookmarksOnly ? "SAVED COLLECTION" : "DAILY EDITION"}
            </span>
            <span
              className="font-mono-ui text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              {bookmarksOnly
                ? `全${dates.length}号から表示`
                : currentDigest?.generatedAt
                  ? `更新: ${currentDigest.generatedAt}`
                  : ""}
            </span>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-3xl">
              <h1 className="mb-2 text-2xl font-bold tracking-tight sm:text-3xl">
                {bookmarksOnly
                  ? "保存済みの記事"
                  : currentDigest
                    ? formatJapaneseDate(currentDigest.date)
                    : "ダイジェストがありません"}
              </h1>
              <p
                className="text-sm leading-relaxed sm:text-[0.95rem]"
                style={{ color: "var(--text-secondary)" }}
              >
                {bookmarksOnly
                  ? "あとでじっくり読みたい記事や、気になる機材・クルマ・旅行・テック情報を一覧で振り返れます。"
                  : currentDigest?.overview ||
                    "毎朝8時の自動収集が実行されると、ここに最新ニュースが表示されます。"}
              </p>
            </div>

            {!bookmarksOnly && currentDigest && (
              <div
                className="w-full rounded-xl border px-4 py-3 sm:w-64"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span
                    className="font-mono-ui text-[10px] tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    READ PROGRESS
                  </span>
                  <span className="font-mono-ui text-xs font-semibold">
                    {currentReadCount} / {currentTotal}
                  </span>
                </div>
                <div
                  className="mb-2 h-1.5 overflow-hidden rounded-full"
                  style={{ backgroundColor: "var(--bg-chip-hover)" }}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-500 to-orange-500 transition-all duration-300"
                    style={{ width: `${readPct}%` }}
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleMarkAllToggle}
                    className="cursor-pointer text-[11px] transition-opacity hover:opacity-80"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {currentReadCount === currentTotal && currentTotal > 0
                      ? "すべて未読に戻す"
                      : "この号をすべて既読にする"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Featured Highlights */}
        {featuredArticles.length > 0 && (
          <section className="mb-9">
            <div className="mb-4">
              <span
                className="font-mono-ui block text-[11px] font-semibold tracking-[0.1em]"
                style={{ color: "var(--text-muted)" }}
              >
                TODAY&apos;S PICK
              </span>
              <h2 className="text-lg font-bold tracking-tight">
                今日の注目トピック
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {featuredArticles.map((article) => (
                <ArticleCard
                  key={article.id}
                  article={article}
                  featured
                  isBookmarked={bookmarks.has(article.id)}
                  isRead={readIds.has(article.id)}
                  onOpenModal={setModalArticle}
                  onToggleBookmark={toggleBookmark}
                  onToggleRead={toggleRead}
                />
              ))}
            </div>
          </section>
        )}

        {/* Main Feed */}
        <section>
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <span
                className="font-mono-ui block text-[11px] font-semibold tracking-[0.1em]"
                style={{ color: "var(--text-muted)" }}
              >
                {bookmarksOnly
                  ? "BOOKMARKS"
                  : activeCategory === "all"
                    ? showHighlights
                      ? "MORE STORIES"
                      : "FILTERED STORIES"
                    : "CATEGORY FEED"}
              </span>
              <h2 className="text-lg font-bold tracking-tight">
                {bookmarksOnly
                  ? activeCategory === "all"
                    ? "保存済みの記事一覧"
                    : `保存済み：${CATEGORY_MAP[activeCategory]?.label}`
                  : activeCategory === "all"
                    ? showHighlights
                      ? "その他のジャンル別トピック"
                      : "絞り込み結果"
                    : CATEGORY_MAP[activeCategory]?.label}
              </h2>
            </div>
            <span
              className="font-mono-ui text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              {filteredArticles.length} 件表示
            </span>
          </div>

          {filteredArticles.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed px-6 py-16 text-center"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-strong)",
              }}
            >
              <div
                className="mb-2 text-2xl"
                style={{ color: "var(--text-muted)" }}
              >
                ◎
              </div>
              <h3 className="mb-1.5 text-base font-bold">
                {bookmarksOnly
                  ? "保存済みの記事はまだありません"
                  : "該当する記事がありません"}
              </h3>
              <p
                className="mb-5 text-sm"
                style={{ color: "var(--text-secondary)" }}
              >
                {bookmarksOnly
                  ? "気になる記事の「保存」を押すとここにまとまります。"
                  : "フィルター条件や検索キーワードを変更してみてください。"}
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="cursor-pointer rounded-lg bg-orange-500 px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              >
                フィルターをリセット
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {mainFeedArticles.map((article) => (
                <ArticleCard
                  key={article.id}
                  article={article}
                  showDate={bookmarksOnly}
                  isBookmarked={bookmarks.has(article.id)}
                  isRead={readIds.has(article.id)}
                  onOpenModal={setModalArticle}
                  onToggleBookmark={toggleBookmark}
                  onToggleRead={toggleRead}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Footer */}
      <footer
        className="relative z-10 border-t px-4 py-5 sm:px-6"
        style={{ borderColor: "var(--border)" }}
      >
        <div
          className="font-mono-ui mx-auto flex max-w-7xl flex-wrap justify-between gap-2 text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          <span>MORNING BRIEF — Personal Curated News App</span>
          <span>毎朝 08:00 JST 自動収集・公式画像＆日本語要約</span>
        </div>
      </footer>

      {/* Detail Modal */}
      <ArticleModal
        article={modalArticle}
        isBookmarked={modalArticle ? bookmarks.has(modalArticle.id) : false}
        isRead={modalArticle ? readIds.has(modalArticle.id) : false}
        onClose={() => setModalArticle(null)}
        onToggleBookmark={toggleBookmark}
        onToggleRead={toggleRead}
      />
    </div>
  );
}
