"use client";

import { useState } from "react";
import { Bookmark, Check, ExternalLink, Globe2 } from "lucide-react";
import { CATEGORY_MAP } from "@/lib/categories";
import type { Article } from "@/types/digest";

interface ArticleCardProps {
  article: Article;
  featured?: boolean;
  showDate?: boolean;
  isBookmarked: boolean;
  isRead: boolean;
  onOpenModal: (article: Article) => void;
  onToggleBookmark: (id: string) => void;
  onToggleRead: (id: string, forceRead?: boolean) => void;
}

export default function ArticleCard({
  article,
  featured = false,
  showDate = false,
  isBookmarked,
  isRead,
  onOpenModal,
  onToggleBookmark,
  onToggleRead,
}: ArticleCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const cat = CATEGORY_MAP[article.category] ?? {
    label: article.category,
    color: "#94a3b8",
    bgTint: "rgba(148,163,184,0.14)",
  };
  const isGlobal = article.lang !== "ja";
  const showMedia = Boolean(article.image) && !imgFailed;

  return (
    <article
      className={`group relative flex flex-col overflow-hidden rounded-[14px] border transition-all duration-200 hover:-translate-y-0.5 ${
        isRead ? "opacity-60 hover:opacity-95" : ""
      }`}
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border)",
        boxShadow: "0 4px 20px rgba(0, 0, 0, 0.18)",
      }}
    >
      {/* Top Category Accent Strip */}
      <div
        className="absolute inset-x-0 top-0 z-10"
        style={{
          height: featured ? 3 : 2,
          backgroundColor: cat.color,
          opacity: featured ? 1 : 0.8,
        }}
      />

      {/* Clickable Content Area */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpenModal(article)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenModal(article);
          }
        }}
        className="flex flex-1 cursor-pointer flex-col text-left focus:outline-none"
      >
        {showMedia && article.image && (
          <div
            className="relative aspect-video w-full overflow-hidden border-b"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border)",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={article.image}
              alt={article.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.035]"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/35 to-transparent" />
          </div>
        )}

        <div className="flex flex-1 flex-col px-4 pt-4 pb-3 sm:px-5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{ backgroundColor: cat.bgTint, color: cat.color }}
              >
                {cat.label}
              </span>
              {isGlobal ? (
                <span className="font-mono-ui inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-400">
                  <Globe2 className="h-2.5 w-2.5" />
                  海外・日本語要約
                </span>
              ) : (
                <span
                  className="font-mono-ui rounded px-1.5 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: "var(--bg-chip)",
                    color: "var(--text-secondary)",
                  }}
                >
                  国内
                </span>
              )}
            </div>
            <span
              className="font-mono-ui text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              {article.source}
              {showDate && article.digestDate ? ` · ${article.digestDate}` : ""}
            </span>
          </div>

          <h3
            className={`mb-2 font-bold leading-[1.48] tracking-[-0.01em] ${
              featured ? "text-[1.05rem]" : "text-[0.98rem]"
            }`}
            style={{ color: "var(--text-primary)" }}
          >
            {article.title}
          </h3>

          <p
            className="mb-3 text-[0.86rem] leading-[1.68]"
            style={{ color: "var(--text-secondary)" }}
          >
            {article.summary}
          </p>

          {article.takeaway && (
            <div
              className="mt-auto mb-3 rounded-r-md border-l-2 px-3 py-2 text-[0.8rem] leading-[1.55]"
              style={{
                borderLeftColor: cat.color,
                backgroundColor: "var(--bg-chip)",
                color: "var(--text-primary)",
              }}
            >
              <strong
                className="font-mono-ui mr-1.5 text-[10px] tracking-wider"
                style={{ color: cat.color }}
              >
                POINT
              </strong>
              {article.takeaway}
            </div>
          )}

          {article.tags.length > 0 && (
            <div className="mb-1 flex flex-wrap gap-1.5">
              {article.tags.slice(0, 4).map((tag) => (
                <span
                  key={tag}
                  className="font-mono-ui rounded px-1.5 py-0.5 text-[11px]"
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
        </div>
      </div>

      {/* Footer Actions */}
      <div
        className="flex items-center justify-between gap-2 border-t px-4 py-2.5 sm:px-5"
        style={{ borderColor: "var(--border)" }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleBookmark(article.id);
            }}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              isBookmarked
                ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                : "hover:opacity-90"
            }`}
            style={
              isBookmarked
                ? undefined
                : {
                    borderColor: "var(--border)",
                    color: "var(--text-muted)",
                  }
            }
          >
            <Bookmark
              className="h-3.5 w-3.5"
              fill={isBookmarked ? "currentColor" : "none"}
            />
            <span>{isBookmarked ? "保存済" : "保存"}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleRead(article.id);
            }}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              isRead
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                : "hover:opacity-90"
            }`}
            style={
              isRead
                ? undefined
                : {
                    borderColor: "var(--border)",
                    color: "var(--text-muted)",
                  }
            }
          >
            <Check className="h-3.5 w-3.5" />
            <span>{isRead ? "既読" : "既読にする"}</span>
          </button>
        </div>

        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.stopPropagation();
            onToggleRead(article.id, true);
          }}
          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors hover:bg-orange-500 hover:text-white"
          style={{
            backgroundColor: "var(--bg-chip)",
            color: "var(--text-primary)",
          }}
        >
          <span>元記事</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </article>
  );
}
