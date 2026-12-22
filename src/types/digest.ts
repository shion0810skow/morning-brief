import { z } from "zod";

export const CATEGORY_IDS = [
  "techno",
  "gear",
  "cars",
  "tech",
  "gadgets",
  "travel",
  "lifehack",
] as const;

export type CategoryId = (typeof CATEGORY_IDS)[number];

export const ArticleSchema = z.object({
  id: z.string().min(1),
  category: z.enum(CATEGORY_IDS),
  featured: z.boolean().default(false),
  lang: z.enum(["ja", "en"]).default("ja"),
  source: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  takeaway: z.string().default(""),
  keyPoints: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  image: z.string().url().nullable().optional(),
  url: z.string().url(),
});

export const DailyDigestSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  generatedAt: z.string().min(1),
  overview: z.string().default(""),
  articles: z.array(ArticleSchema),
});

export type Article = z.infer<typeof ArticleSchema> & {
  digestDate?: string;
};

export type DailyDigest = z.infer<typeof DailyDigestSchema>;

export interface ArticleStateMap {
  bookmarks: string[];
  readIds: string[];
}

export interface InitialBriefingData {
  digests: DailyDigest[];
  states: ArticleStateMap;
  storageMode: "supabase" | "local";
}
