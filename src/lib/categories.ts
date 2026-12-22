import type { CategoryId } from "@/types/digest";

export interface CategoryMeta {
  id: CategoryId | "all";
  label: string;
  shortLabel: string;
  color: string;
  bgTint: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: "all",
    label: "すべて",
    shortLabel: "すべて",
    color: "#94a3b8",
    bgTint: "rgba(148, 163, 184, 0.14)",
  },
  {
    id: "techno",
    label: "テクノ・音楽",
    shortLabel: "テクノ",
    color: "#a855f7",
    bgTint: "rgba(168, 85, 247, 0.14)",
  },
  {
    id: "gear",
    label: "音楽機材",
    shortLabel: "機材",
    color: "#f97316",
    bgTint: "rgba(249, 115, 22, 0.14)",
  },
  {
    id: "cars",
    label: "クルマ",
    shortLabel: "クルマ",
    color: "#ef4444",
    bgTint: "rgba(239, 68, 68, 0.14)",
  },
  {
    id: "tech",
    label: "最新技術・テクノロジー",
    shortLabel: "テック",
    color: "#06b6d4",
    bgTint: "rgba(6, 182, 212, 0.14)",
  },
  {
    id: "gadgets",
    label: "ガジェット",
    shortLabel: "ガジェット",
    color: "#3b82f6",
    bgTint: "rgba(59, 130, 246, 0.14)",
  },
  {
    id: "travel",
    label: "旅行",
    shortLabel: "旅行",
    color: "#10b981",
    bgTint: "rgba(16, 185, 129, 0.14)",
  },
  {
    id: "lifehack",
    label: "ライフハック",
    shortLabel: "ライフハック",
    color: "#eab308",
    bgTint: "rgba(234, 179, 8, 0.14)",
  },
];

export const CATEGORY_MAP: Record<string, CategoryMeta> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c])
);

export function formatJapaneseDate(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
  return `${parts[0]}年${parts[1]}月${parts[2]}日（${weekdays[d.getDay()]}）`;
}

export function getTodayJST(): { date: string; timestamp: string } {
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
  const parts = Object.fromEntries(
    fmt.formatToParts(now).map((p) => [p.type, p.value])
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const timestamp = `${date} ${parts.hour}:${parts.minute} JST`;
  return { date, timestamp };
}
