# ブログ記事の投稿・更新方法

このフォルダ（`posts/`）に Markdown ファイル（`.md`）を追加して、ルートにある `update-blog.bat` をダブルクリック（または `node scripts/build-blog.mjs` を実行）するだけで `blog.html` に反映されます。

## 1. 画像を置く場所
- ブログ用の絵やスクリーンショットは `images/blog/` に置くのがおすすめです。
- フロントマターに `images:` でファイル名だけ（例: `20261217_sketch.png`）を書くと自動で `images/blog/20261217_sketch.png` を探します。
- すでに `images/art/` にある画像を使う場合は `images/art/ファイル名.png` と書いてください。

## 2. 記事ファイル（.md）の書き方

ファイル名は `YYYY-MM-DD-タイトル.md` のようにすると日付順に管理しやすくなります（サブフォルダ分けも可能です）。

```markdown
---
title: 今日の練習ラフ
date: 2026-12-17 21:30
category: 練習・ラフ
images:
  - images/blog/20261217_01.png
---

ここに描いたときのメモや反省点、日記などを書きます。

- 複数カテゴリにしたいとき: `category: [練習・ラフ, キャラ]` または `category: 練習・ラフ, 雑記`
- 複数画像を載せたいとき: `images:` の下に `- パス` を並べる
- 画像なしの文章だけの日記: `images:` を省略する
- 下書き（まだ公開しない記事）にしたいとき: `draft: true` を追加する
```

## 3. 公開手順
1. `images/blog/` に画像を保存する
2. `posts/` に `.md` ファイルを作成・編集する
3. `update-blog.bat` をダブルクリック（`blog-data.js` が自動更新されます）
4. `blog.html` をブラウザで開いて見た目を確認する
5. GitHub へ `git add` / `commit` / `push` する
