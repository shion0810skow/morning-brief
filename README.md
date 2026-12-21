# MORNING BRIEF（モダン Next.js 版）

毎朝 8:00（日本時間）に国内外6ジャンル（テクノ・音楽 / 音楽機材 / クルマ / 最新技術・テクノロジー / 旅行 / ライフハック）の最新ニュースと公式OGP画像を自動収集・日本語要約する、スマホPWA対応の個人向けニュースアプリです。

## 技術スタック
- **フレームワーク**：Next.js（App Router / React Server Components）＋ TypeScript
- **UI**：Tailwind CSS v4 ＋ Lucide Icons（ダーク標準／ライト切替・PWA対応）
- **データベース**：Supabase PostgreSQL（`@supabase/ssr`・お気に入り／既読のPC＆スマホ同期・RLS対応）  
  ※Supabase 未設定の間は `src/data/seed-digests.json` でそのままローカル動作します
- **ホスティング＆定期実行**：Vercel（東京リージョン `hnd1`）＋ GitHub Actions / Vercel Cron（毎朝 8:00 JST）

## ローカル起動方法
```bash
export PATH="$HOME/.local/node/bin:$PATH"
npm run dev
```
ブラウザで `http://localhost:3000` を開きます。

## GitHub / Vercel / Supabase 公開手順（PCを閉じたままスマホで見る）
1. **Supabase**：無料プロジェクトを作成し、`supabase/schema.sql` を SQL Editor で実行
2. **GitHub**：プライベートリポジトリを作成してこのフォルダを push
3. **Vercel**：GitHub リポジトリをインポートし、`.env.example` の環境変数を設定してデプロイ
4. **毎朝 8:00 JST 実行**：GitHub リポジトリの Secrets に `APP_URL`（VercelのURL）と `CRON_SECRET` を登録すると、`.github/workflows/daily-digest.yml` が毎日朝8時にクラウド上で自動収集を実行します
5. **スマホのホーム画面に追加**：iPhone（Safari）は「共有 → ホーム画面に追加」でアプリのように開けます
