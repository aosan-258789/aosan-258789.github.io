import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const POSTS_DIR = path.join(ROOT_DIR, 'posts');
const OUTPUT_FILE = path.join(ROOT_DIR, 'blog-data.js');

/**
 * posts 配下の Markdown ファイルを再帰的に収集する。
 * README.md やアンダースコア始まりのファイル・ディレクトリはスキップする。
 */
function collectMarkdownFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectMarkdownFiles(fullPath));
    } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
      if (entry.name.toLowerCase() === 'readme.md') continue;
      files.push(fullPath);
    }
  }
  return files;
}

/**
 * YAML風フロントマターをパースする（外部ライブラリ不要のシンプル実装）。
 */
function parseFrontmatter(rawText) {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: normalized };
  }

  const fmBlock = match[1];
  const body = match[2];
  const meta = {};
  let currentListKey = null;

  for (const rawLine of fmBlock.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    // 配列アイテム ("- value")
    const listItemMatch = rawLine.match(/^\s*-\s+(.*)$/);
    if (listItemMatch && currentListKey) {
      if (!Array.isArray(meta[currentListKey])) {
        meta[currentListKey] = [];
      }
      const val = stripQuotes(listItemMatch[1].trim());
      if (val) meta[currentListKey].push(val);
      continue;
    }

    const kvMatch = rawLine.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kvMatch) {
      currentListKey = null;
      continue;
    }

    const key = kvMatch[1].trim();
    const rawVal = kvMatch[2].trim();

    if (rawVal === '') {
      meta[key] = [];
      currentListKey = key;
      continue;
    }

    currentListKey = null;
    if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
      const inner = rawVal.slice(1, -1).trim();
      meta[key] = inner
        ? inner.split(',').map((s) => stripQuotes(s.trim())).filter(Boolean)
        : [];
    } else {
      meta[key] = stripQuotes(rawVal);
    }
  }

  return { meta, body };
}

function stripQuotes(str) {
  if (
    (str.startsWith('"') && str.endsWith('"')) ||
    (str.startsWith("'") && str.endsWith("'"))
  ) {
    return str.slice(1, -1);
  }
  return str;
}

/**
 * カテゴリ配列を正規化する。
 */
function normalizeCategories(meta) {
  const raw = meta.categories ?? meta.category ?? meta.tags ?? meta.tag;
  if (!raw) return ['日記'];

  const list = Array.isArray(raw)
    ? raw
    : String(raw).split(/[,、]/);

  const cleaned = list
    .map((item) => String(item).trim())
    .filter(Boolean);

  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : ['日記'];
}

/**
 * 画像パスをサイトルート基準の相対パスへ正規化する。
 */
function resolveImagePath(rawPath) {
  const cleaned = String(rawPath || '').trim().replace(/\\/g, '/');
  if (!cleaned) return '';
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  if (/^\s*(javascript|data|vbscript):/i.test(cleaned)) return '';

  const noLeading = cleaned.replace(/^(\.\.\/)+/, '').replace(/^\.\//, '').replace(/^\/+/, '');
  if (noLeading.includes('/')) {
    if (fs.existsSync(path.join(ROOT_DIR, noLeading))) {
      return noLeading;
    }
    const baseName = path.posix.basename(noLeading);
    const fallbacks = [
      path.posix.join('images/blog', baseName),
      path.posix.join('images/art', baseName),
      path.posix.join('images', baseName),
    ];
    for (const rel of fallbacks) {
      if (fs.existsSync(path.join(ROOT_DIR, rel))) {
        console.warn(`[build-blog] パス補正: ${noLeading} -> ${rel}`);
        return rel;
      }
    }
    console.warn(`[build-blog] 警告: 画像が見つかりません -> ${noLeading}`);
    return noLeading;
  }

  // ファイル名のみ指定された場合、images/blog/ を優先し、なければ images/art/ や images/ を確認
  const candidates = [
    path.posix.join('images/blog', noLeading),
    path.posix.join('images/art', noLeading),
    path.posix.join('images', noLeading),
  ];
  for (const rel of candidates) {
    if (fs.existsSync(path.join(ROOT_DIR, rel))) {
      return rel;
    }
  }
  console.warn(`[build-blog] 警告: 画像が見つかりません -> ${noLeading}`);
  return candidates[0];
}

function normalizeImages(meta) {
  const collected = [];
  const pushVal = (val) => {
    if (!val) return;
    if (Array.isArray(val)) {
      val.forEach(pushVal);
    } else {
      const resolved = resolveImagePath(val);
      if (resolved) collected.push(resolved);
    }
  };
  pushVal(meta.images);
  pushVal(meta.image);
  return Array.from(new Set(collected));
}

/**
 * 日付文字列・ファイル名・更新日時から日付メタを生成する。
 */
function parseDateInfo(metaDate, fileName, filePath) {
  const candidates = [];
  if (metaDate) candidates.push(String(metaDate).trim());
  const fnMatch = fileName.match(/^(\d{4})[-_.]?(\d{2})[-_.]?(\d{2})/);
  if (fnMatch) {
    candidates.push(`${fnMatch[1]}-${fnMatch[2]}-${fnMatch[3]}`);
  }

  for (const cand of candidates) {
    const m = cand.match(
      /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/
    );
    if (m) {
      const year = m[1];
      const month = m[2].padStart(2, '0');
      const day = m[3].padStart(2, '0');
      const hour = (m[4] ?? '00').padStart(2, '0');
      const min = (m[5] ?? '00').padStart(2, '0');
      const sec = (m[6] ?? '00').padStart(2, '0');
      const hasTime = Boolean(m[4]);
      const iso = `${year}-${month}-${day}T${hour}:${min}:${sec}+09:00`;
      const timestamp = Date.parse(iso) || 0;
      return {
        date: `${year}.${month}.${day}`,
        dateTime: hasTime ? `${year}.${month}.${day} ${hour}:${min}` : `${year}.${month}.${day}`,
        monthKey: `${year}-${month}`,
        monthLabel: `${year}年${Number(month)}月`,
        iso,
        timestamp,
      };
    }
  }

  const stat = fs.statSync(filePath);
  const d = stat.mtime;
  const year = String(d.getFullYear());
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return {
    date: `${year}.${month}.${day}`,
    dateTime: `${year}.${month}.${day}`,
    monthKey: `${year}-${month}`,
    monthLabel: `${year}年${Number(month)}月`,
    iso: d.toISOString(),
    timestamp: d.getTime(),
  };
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^\s*(javascript|data|vbscript):/i.test(trimmed)) return '';
  return trimmed;
}

/**
 * インライン Markdown を HTML へ変換する。
 */
function renderInline(text) {
  const codeTokens = [];
  let work = String(text ?? '').replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // 画像 ![alt](url)
  const mediaTokens = [];
  work = work.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, rawSrc) => {
    const src = resolveImagePath(rawSrc);
    if (!src) return escapeHtml(alt);
    const idx = mediaTokens.length;
    const safeAlt = escapeHtml(alt);
    const safeSrc = escapeHtml(src);
    mediaTokens.push(
      `<figure class="blog-inline-figure"><img src="${safeSrc}" alt="${safeAlt}" class="blog-inline-img" data-blog-zoom loading="lazy">${safeAlt ? `<figcaption>${safeAlt}</figcaption>` : ''}</figure>`
    );
    return `\u0000MEDIA${idx}\u0000`;
  });

  // リンク [label](url)
  work = work.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, rawHref) => {
    const href = sanitizeUrl(rawHref);
    if (!href) return escapeHtml(label);
    const idx = mediaTokens.length;
    const isExternal = /^https?:\/\//i.test(href);
    const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    mediaTokens.push(
      `<a href="${escapeHtml(href)}"${attrs}>${escapeHtml(label)}</a>`
    );
    return `\u0000MEDIA${idx}\u0000`;
  });

  work = escapeHtml(work);
  work = work.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  work = work.replace(/__(.+?)__/g, '<strong>$1</strong>');
  work = work.replace(/~~(.+?)~~/g, '<del>$1</del>');
  work = work.replace(/(^|[^\*])\*([^\*\n]+?)\*(?!\*)/g, '$1<em>$2</em>');

  // 自動リンク（素の URL）
  work = work.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_, prefix, url) => {
    return `${prefix}<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
  });

  work = work.replace(/\u0000MEDIA(\d+)\u0000/g, (_, idx) => mediaTokens[Number(idx)] || '');
  work = work.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || '');
  return work;
}

/**
 * ブロック単位の Markdown を HTML へ変換する。
 */
function renderMarkdown(markdownText) {
  const lines = String(markdownText || '').replace(/\r\n?/g, '\n').split('\n');
  const html = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // フェンスドコードブロック
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      const cls = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      html.push(`<pre><code${cls}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // 水平線
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      html.push('<hr>');
      i++;
      continue;
    }

    // 見出し
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(headingMatch[1].length + 2, 6);
      html.push(`<h${level}>${renderInline(headingMatch[2].trim())}</h${level}>`);
      i++;
      continue;
    }

    // 引用
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      html.push(`<blockquote>${quoteLines.map((l) => renderInline(l)).join('<br>')}</blockquote>`);
      continue;
    }

    // 箇条書き（非順序）
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      html.push(`<ul>${items.map((item) => `<li>${renderInline(item)}</li>`).join('')}</ul>`);
      continue;
    }

    // 番号付きリスト
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      html.push(`<ol>${items.map((item) => `<li>${renderInline(item)}</li>`).join('')}</ol>`);
      continue;
    }

    // 単独の画像行（figure としてそのまま出力し <p> で包まない）
    if (/^!\[[^\]]*\]\([^)]+\)$/.test(trimmed)) {
      html.push(renderInline(trimmed));
      i++;
      continue;
    }

    // 通常の段落
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^#{1,4}\s+/.test(lines[i]) &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim()) &&
      !/^!\[[^\]]*\]\([^)]+\)$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trimEnd());
      i++;
    }
    html.push(`<p>${paraLines.map((l) => renderInline(l)).join('<br>')}</p>`);
  }

  return html.join('\n');
}

function buildPlainExcerpt(bodyText, maxLength = 90) {
  const plain = String(bodyText || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength)}…`;
}

function makeSlug(raw, usedSlugs) {
  const base = String(raw || 'post')
    .replace(/\.md$/i, '')
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '') || 'post';

  let candidate = base;
  let n = 2;
  while (usedSlugs.has(candidate)) {
    candidate = `${base}-${n}`;
    n++;
  }
  usedSlugs.add(candidate);
  return candidate;
}

function main() {
  const mdFiles = collectMarkdownFiles(POSTS_DIR);
  const usedSlugs = new Set();
  const posts = [];

  for (const filePath of mdFiles) {
    const raw = fs.readFileSync(filePath, 'utf8');
    const { meta, body } = parseFrontmatter(raw);

    if (String(meta.draft || '').toLowerCase() === 'true') {
      continue;
    }

    const fileName = path.basename(filePath);
    const relSource = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');

    let cleanBody = body.trim();
    let title = meta.title ? String(meta.title).trim() : '';
    if (!title) {
      const h1 = cleanBody.match(/^#\s+(.+)\n?/);
      if (h1) {
        title = h1[1].trim();
        cleanBody = cleanBody.slice(h1[0].length).trim();
      } else {
        title = fileName.replace(/\.md$/i, '');
      }
    }

    const dateInfo = parseDateInfo(meta.date, fileName, filePath);
    const categories = normalizeCategories(meta);
    const images = normalizeImages(meta);
    const id = makeSlug(meta.slug || meta.id || fileName, usedSlugs);
    const html = renderMarkdown(cleanBody);
    const excerpt = buildPlainExcerpt(cleanBody);

    posts.push({
      id,
      title,
      date: dateInfo.date,
      dateTime: dateInfo.dateTime,
      iso: dateInfo.iso,
      timestamp: dateInfo.timestamp,
      monthKey: dateInfo.monthKey,
      monthLabel: dateInfo.monthLabel,
      categories,
      images,
      excerpt,
      html,
      source: relSource,
    });
  }

  // 新しい順（同日の場合はファイル名降順）
  posts.sort((a, b) => {
    if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
    return b.id.localeCompare(a.id, 'ja');
  });

  // カテゴリ集計
  const categoryCountMap = new Map();
  for (const post of posts) {
    for (const cat of post.categories) {
      categoryCountMap.set(cat, (categoryCountMap.get(cat) || 0) + 1);
    }
  }
  const categories = Array.from(categoryCountMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ja'));

  // 月別アーカイブ集計（新しい順）
  const monthMap = new Map();
  for (const post of posts) {
    const existing = monthMap.get(post.monthKey);
    if (existing) {
      existing.count += 1;
    } else {
      monthMap.set(post.monthKey, {
        key: post.monthKey,
        label: post.monthLabel,
        count: 1,
      });
    }
  }
  const months = Array.from(monthMap.values()).sort((a, b) => b.key.localeCompare(a.key));

  const payload = {
    generatedAt: new Date().toISOString(),
    totalCount: posts.length,
    categories,
    months,
  };

  const banner = [
    '/* ========================================',
    '   ★ ブログデータ（scripts/build-blog.mjs により自動生成）',
    '   posts/*.md を編集・追加したら update-blog.bat（または node scripts/build-blog.mjs）を実行してください',
    '   ======================================== */',
    '',
    `const blogMeta = ${JSON.stringify(payload, null, 2)};`,
    '',
    `const blogPosts = ${JSON.stringify(posts, null, 2)};`,
    '',
  ].join('\n');

  fs.writeFileSync(OUTPUT_FILE, banner, 'utf8');
  console.log(`[build-blog] 生成完了: ${posts.length} 件の記事 -> ${path.relative(ROOT_DIR, OUTPUT_FILE)}`);
  console.log(`[build-blog] カテゴリ: ${categories.map((c) => `${c.name}(${c.count})`).join(', ') || 'なし'}`);
}

main();
