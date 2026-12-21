"use client";

import { useEffect, useState } from "react";
import { Bookmark, Check, ExternalLink, Globe2, X } from "lucide-react";
import { CATEGORY_MAP, formatJapaneseDate } from "@/lib/categories";
import type { Article } from "@/types/digest";

interface ArticleModalProps {
  article: Article | null;
  isBookmarked: boolean;
  isRead: boolean;
  onClose: () => void;
  onToggleBookmark: (id: string) => void;
  onToggleRead: (id: string, forceRead?: boolean) => void;
}

export default function ArticleModal({
  article,
  isBookmarked,
  isRead,
  onClose,
  onToggleBookmark,
  onToggleRead,
}: ArticleModalProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [article?.id]);

  useEffect(() => {
    if (!article) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [article, onClose]);

  if (!article) return null;

  const cat = CATEGORY_MAP[article.category] ?? {
    label: article.category,
    color: "#94a3b8",
    bgTint: "rgba(148,163,184,0.14)",
  };
  const isGlobal = article.lang !== "ja";
  const points =
    article.keyPoints.length > 0
      ? article.keyPoints
      : article.takeaway
        ? [article.takeaway]
        : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-article-title"
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border p-5 shadow-2xl sm:rounded-2xl sm:p-6"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
              style={{ backgroundColor: cat.bgTint, color: cat.color }}
            >
              {cat.label}
            </span>
            {isGlobal ? (
              <span className="font-mono-ui inline-flex items-center gap-1 rounded bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-400">
                <Globe2 className="h-3 w-3" />
                海外・日本語要約
              </span>
            ) : (
              <span
                className="font-mono-ui rounded px-2 py-0.5 text-[11px]"
                style={{
                  backgroundColor: "var(--bg-chip)",
                  color: "var(--text-secondary)",
                }}
              >
                国内
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors"
            style={{
              backgroundColor: "var(--bg-chip)",
              borderColor: "var(--border)",
              color: "var(--text-secondary)",
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Hero Image */}
        {article.image && !imgFailed && (
          <div
            className="mb-4 aspect-video max-h-80 w-full overflow-hidden rounded-xl border"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border)",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={article.image}
              alt={article.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        {/* Source & Title */}
        <div
          className="font-mono-ui mb-1.5 text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          {article.source}
          {article.digestDate
            ? ` · ${formatJapaneseDate(article.digestDate)}`
            : ""}
        </div>

        <h2
          id="modal-article-title"
          className="mb-3.5 text-xl font-bold leading-snug sm:text-[1.35rem]"
          style={{ color: "var(--text-primary)" }}
        >
          {article.title}
        </h2>

        <p
          className="mb-5 text-[0.95rem] leading-[1.78]"
          style={{ color: "var(--text-secondary)" }}
        >
          {article.summary}
        </p>

        {/* Key Points */}
        {points.length > 0 && (
          <div
            className="mb-4 rounded-xl p-4"
            style={{ backgroundColor: "var(--bg-chip)" }}
          >
            <div
              className="font-mono-ui mb-2 text-xs font-semibold tracking-wider"
              style={{ color: "var(--accent)" }}
            >
              ここがポイント
            </div>
            <ul
              className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed"
              style={{ color: "var(--text-primary)" }}
            >
              {points.map((pt, i) => (
                <li key={i}>{pt}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Tags */}
        {article.tags.length > 0 && (
          <div className="mb-5 flex flex-wrap gap-1.5">
            {article.tags.map((tag) => (
              <span
                key={tag}
                className="font-mono-ui rounded px-2 py-0.5 text-xs"
                style={{
                  backgroundColor: "var(--bg-chip)",
                  color: "var(--text-muted)",
                }}
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Footer */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleBookmark(article.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                isBookmarked
                  ? "border-amber-500/45 bg-amber-500/15 text-amber-400"
                  : ""
              }`}
              style={
                isBookmarked
                  ? undefined
                  : {
                      backgroundColor: "var(--bg-chip)",
                      borderColor: "var(--border)",
                      color: "var(--text-secondary)",
                    }
              }
            >
              <Bookmark
                className="h-3.5 w-3.5"
                fill={isBookmarked ? "currentColor" : "none"}
              />
              {isBookmarked ? "保存済み" : "保存する"}
            </button>

            <button
              type="button"
              onClick={() => onToggleRead(article.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                isRead
                  ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-400"
                  : ""
              }`}
              style={
                isRead
                  ? undefined
                  : {
                      backgroundColor: "var(--bg-chip)",
                      borderColor: "var(--border)",
                      color: "var(--text-secondary)",
                    }
              }
            >
              <Check className="h-3.5 w-3.5" />
              {isRead ? "既読" : "既読にする"}
            </button>
          </div>

          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onToggleRead(article.id, true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            <span>元記事を開く</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
