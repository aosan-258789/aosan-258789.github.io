/* ========================================
   全ページ共通の処理（カード生成・ページ送り・モーダル・回転三角錐ロゴ）
   ======================================== */

/** HTMLエスケープ */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** ゲームカード描画 */
function renderGames(container, list) {
  if (!container) return;
  container.innerHTML = '';

  list.forEach((item) => {
    const title = escapeHtml(item.title);
    const desc = escapeHtml(item.desc);
    const thumbHtml = item.file
      ? `<img src="${escapeHtml(item.file)}" alt="${title}" loading="lazy">`
      : `GAME IMAGE`;
    const hasLink = Boolean(item.url && item.url !== '#' && !/^\s*javascript:/i.test(item.url));
    const card = document.createElement(hasLink ? 'a' : 'article');
    card.className = hasLink ? 'card card-link' : 'card';
    if (hasLink) {
      card.href = item.url;
    }
    card.innerHTML = `
      <div class="thumb">${thumbHtml}</div>
      <div class="card-body">
        <h4>${title}</h4>
        <p>${desc}</p>
      </div>
    `;
    container.appendChild(card);
  });
}

/** トピックスカード描画 */
function renderTopics(container, list) {
  if (!container) return;
  container.innerHTML = '';

  list.forEach((item) => {
    const title = escapeHtml(item.title);
    const date = escapeHtml(item.date);
    const thumbHtml = item.file
      ? `<img src="${escapeHtml(item.file)}" alt="${title}" loading="lazy">`
      : `TOPIC IMAGE`;
    const badgeHtml = item.isNew
      ? `<span class="topic-new-ribbon">NEW</span>`
      : '';
    const hasLink = Boolean(item.url && item.url !== '#' && !/^\s*javascript:/i.test(item.url));
    const isExternal = hasLink && /^https?:\/\//i.test(item.url);
    const card = document.createElement(hasLink ? 'a' : 'article');
    card.className = hasLink ? 'topic-card topic-card-link' : 'topic-card';
    if (hasLink) {
      card.href = item.url;
      if (isExternal) {
        card.target = '_blank';
        card.rel = 'noopener noreferrer';
      }
    }
    card.innerHTML = `
      <div class="topic-card-thumb">${thumbHtml}${badgeHtml}</div>
      <div class="topic-card-body">
        <p class="topic-card-title">${title}</p>
        <div class="topic-card-foot">
          <time class="topic-card-date">${date}</time>
          <span class="topic-card-arrow" aria-hidden="true">›</span>
        </div>
      </div>
    `;
    container.appendChild(card);
  });
}

/* ========================================
   モーダル管理（前後ナビ・キーボード操作対応）
   ======================================== */
const artModalController = (() => {
  const modal = document.getElementById('artModal');
  if (!modal) return { open: () => {} };

  const modalClose = document.getElementById('modalClose');
  const modalPrev = document.getElementById('modalPrev');
  const modalNext = document.getElementById('modalNext');
  const modalImage = document.getElementById('modalImage');
  const modalPlaceholder = document.getElementById('modalPlaceholder');
  const modalTitle = document.getElementById('modalTitle');
  const modalDesc = document.getElementById('modalDesc');
  const modalCounter = document.getElementById('modalCounter');

  let currentList = [];
  let currentIndex = 0;

  function showCurrent() {
    const item = currentList[currentIndex];
    if (!item) return;

    if (item.file) {
      modalImage.src = item.file;
      modalImage.alt = item.title || '';
      modalImage.style.display = 'block';
      modalPlaceholder.style.display = 'none';
    } else {
      modalImage.style.display = 'none';
      modalPlaceholder.textContent = `ART IMAGE ${currentIndex + 1}`;
      modalPlaceholder.style.display = 'flex';
    }

    if (modalTitle) {
      modalTitle.textContent = '';
      modalTitle.style.display = 'none';
    }
    modalDesc.textContent = (item.desc || '').replace(/\./g, '/');

    if (modalCounter) {
      modalCounter.textContent = `${currentIndex + 1} / ${currentList.length}`;
    }
    if (modalPrev) modalPrev.disabled = currentIndex <= 0;
    if (modalNext) modalNext.disabled = currentIndex >= currentList.length - 1;
  }

  function open(list, index) {
    currentList = list;
    currentIndex = index;
    showCurrent();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function close() {
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function step(delta) {
    const next = currentIndex + delta;
    if (next >= 0 && next < currentList.length) {
      currentIndex = next;
      showCurrent();
    }
  }

  modalClose?.addEventListener('click', close);
  modalPrev?.addEventListener('click', () => step(-1));
  modalNext?.addEventListener('click', () => step(1));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  document.addEventListener('keydown', (e) => {
    if (!modal.classList.contains('is-open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });

  return { open, close };
})();

const artMasonryObservers = new WeakMap();

function getMasonryMetrics(container) {
  const style = window.getComputedStyle(container);
  const rawRowUnit = parseFloat(style.gridAutoRows);
  if (!Number.isFinite(rawRowUnit) || rawRowUnit <= 0) {
    return null;
  }
  const rowGap = parseFloat(style.getPropertyValue('--art-row-gap')) || 16;
  return { rowUnit: rawRowUnit, rowGap };
}

function updateMasonryItem(card, metrics) {
  if (!metrics) {
    card.style.removeProperty('grid-row-end');
    delete card.dataset.masonrySpan;
    return;
  }
  const { rowUnit, rowGap } = metrics;
  const content = card.firstElementChild || card;
  const height = content.getBoundingClientRect().height;
  if (!height) return;
  const span = Math.max(1, Math.ceil((height + rowGap) / rowUnit));
  if (card.dataset.masonrySpan !== String(span)) {
    card.dataset.masonrySpan = String(span);
    card.style.gridRowEnd = `span ${span}`;
  }
}

/** イラストギャラリー描画（Google画像検索風マソンリー・画像のみ／日付は拡大時のみ表示） */
function renderArtworks(container, slice, startIndex = 0, fullList = slice) {
  if (!container) return;

  const prevObserver = artMasonryObservers.get(container);
  if (prevObserver) {
    prevObserver.disconnect();
    artMasonryObservers.delete(container);
  }

  container.innerHTML = '';

  const observer = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver((entries) => {
        const metrics = getMasonryMetrics(container);
        for (const entry of entries) {
          updateMasonryItem(entry.target, metrics);
        }
      })
    : null;

  if (observer) {
    artMasonryObservers.set(container, observer);
  }

  const cards = [];

  slice.forEach((item, offset) => {
    const globalIndex = startIndex + offset;
    const alt = escapeHtml(item.title || `Art ${globalIndex + 1}`);
    const hasFile = Boolean(item.file);
    const thumbClass = hasFile ? 'art-thumb is-loading' : 'art-thumb is-placeholder';
    const thumbHtml = hasFile
      ? `<img src="${escapeHtml(item.file)}" alt="${alt}" loading="lazy">`
      : `ART IMAGE ${globalIndex + 1}`;

    const card = document.createElement('article');
    card.className = 'art-item';
    card.innerHTML = `
      <div class="${thumbClass}">${thumbHtml}</div>
    `;

    card.addEventListener('click', () => artModalController.open(fullList, globalIndex));
    container.appendChild(card);
    cards.push(card);

    if (hasFile) {
      const thumb = card.querySelector('.art-thumb');
      const img = card.querySelector('img');
      const onReady = () => {
        thumb?.classList.remove('is-loading');
        updateMasonryItem(card, getMasonryMetrics(container));
      };

      if (img.complete && img.naturalWidth > 0) {
        onReady();
      } else {
        img.addEventListener('load', onReady, { once: true });
        img.addEventListener('error', onReady, { once: true });
      }
    }

    observer?.observe(card);
  });

  requestAnimationFrame(() => {
    const metrics = getMasonryMetrics(container);
    cards.forEach((card) => updateMasonryItem(card, metrics));
  });
}

/** Artworksページ用：ページネーション付きギャラリー（1ページあたり perPage 枚） */
function initArtworksGallery({ gridId, paginationId, infoId, countId, perPage = 40 }) {
  const grid = document.getElementById(gridId);
  const pagination = document.getElementById(paginationId);
  const info = document.getElementById(infoId);
  const count = document.getElementById(countId);
  if (!grid || typeof artworks === 'undefined') return;

  const total = artworks.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  if (count) count.textContent = `${total} 作品`;

  function getPageFromLocation() {
    const hashMatch = window.location.hash.match(/page=(\d+)/);
    const queryPage = new URLSearchParams(window.location.search).get('page');
    const raw = parseInt(hashMatch ? hashMatch[1] : queryPage, 10);
    if (Number.isNaN(raw) || raw < 1) return 1;
    return Math.min(raw, totalPages);
  }

  function buildPageNumbers(current, max) {
    if (max <= 7) {
      return Array.from({ length: max }, (_, i) => i + 1);
    }
    const pages = [1];
    const start = Math.max(2, current - 1);
    const end = Math.min(max - 1, current + 1);
    if (start > 2) pages.push('...');
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < max - 1) pages.push('...');
    pages.push(max);
    return pages;
  }

  function renderPage(page, shouldScroll = false) {
    const safePage = Math.max(1, Math.min(page, totalPages));
    const start = (safePage - 1) * perPage;
    const end = Math.min(start + perPage, total);
    const slice = artworks.slice(start, end);

    renderArtworks(grid, slice, start, artworks);

    if (info) {
      info.textContent = total === 0
        ? 'まだ作品がありません'
        : `全 ${total} 枚中 ${start + 1}〜${end} 枚目（${safePage} / ${totalPages} ページ）`;
    }

    if (pagination) {
      pagination.innerHTML = '';

      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'page-btn';
      prevBtn.textContent = '← 前へ';
      prevBtn.disabled = safePage <= 1;
      prevBtn.addEventListener('click', () => goToPage(safePage - 1));
      pagination.appendChild(prevBtn);

      buildPageNumbers(safePage, totalPages).forEach((entry) => {
        if (entry === '...') {
          const dots = document.createElement('span');
          dots.className = 'page-ellipsis';
          dots.textContent = '…';
          pagination.appendChild(dots);
          return;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'page-btn' + (entry === safePage ? ' is-current' : '');
        btn.textContent = String(entry);
        btn.disabled = entry === safePage;
        btn.addEventListener('click', () => goToPage(entry));
        pagination.appendChild(btn);
      });

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'page-btn';
      nextBtn.textContent = '次へ →';
      nextBtn.disabled = safePage >= totalPages;
      nextBtn.addEventListener('click', () => goToPage(safePage + 1));
      pagination.appendChild(nextBtn);
    }

    if (shouldScroll) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function goToPage(page) {
    const safePage = Math.max(1, Math.min(page, totalPages));
    window.location.hash = `page=${safePage}`;
    renderPage(safePage, true);
  }

  window.addEventListener('hashchange', () => {
    renderPage(getPageFromLocation(), false);
  });

  renderPage(getPageFromLocation(), false);
}

/* ========================================
   回転する青い正三角錐スプライト（images/tetra-sprite.png を使用）
   ======================================== */
function initTetraSprite(canvas, { size = 40, fps = 10, hoverTarget = null, alwaysSpinMedia = null } = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = size * dpr;
  canvas.height = size * dpr;

  const COLS = 17;
  const ROWS = 8;
  const FRAMES = [13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25];
  const INTERVAL = 1000 / fps;

  const img = new Image();
  img.onload = () => {
    const cellW = img.width / COLS;
    const cellH = img.height / ROWS;
    // 余白を詰めてロゴ枠にちょうどよく収める
    const cropX = 9;
    const cropY = 13;
    const cropSize = 96;

    let frameIdx = 0;
    let lastTick = 0;
    let rafId = null;

    function drawFrame() {
      const zeroIdx = FRAMES[frameIdx] - 1;
      const col = zeroIdx % COLS;
      const row = Math.floor(zeroIdx / COLS);
      const sx = col * cellW + cropX;
      const sy = row * cellH + cropY;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, size, size);
    }

    function tick(now) {
      if (now - lastTick >= INTERVAL) {
        lastTick = now - ((now - lastTick) % INTERVAL);
        frameIdx = (frameIdx + 1) % FRAMES.length;
        drawFrame();
      }
      rafId = requestAnimationFrame(tick);
    }

    function start() {
      if (rafId !== null) return;
      lastTick = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    function stop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    const shouldAlwaysSpin = () => Boolean(alwaysSpinMedia && alwaysSpinMedia.matches) || !hoverTarget;

    function syncSpinMode() {
      if (shouldAlwaysSpin()) {
        start();
      } else if (!hoverTarget.matches(':hover, :focus-within')) {
        stop();
      }
    }

    drawFrame();

    if (hoverTarget) {
      hoverTarget.addEventListener('mouseenter', start);
      hoverTarget.addEventListener('mouseleave', () => {
        if (!shouldAlwaysSpin()) stop();
      });
      hoverTarget.addEventListener('focusin', start);
      hoverTarget.addEventListener('focusout', () => {
        if (!shouldAlwaysSpin()) stop();
      });
    }

    if (alwaysSpinMedia) {
      alwaysSpinMedia.addEventListener('change', syncSpinMode);
    }

    syncSpinMode();
  };
  img.src = 'images/tetra-sprite.png';
}

document.querySelectorAll('[data-tetra-hover]').forEach((el) => {
  const attrSize = Number(el.dataset.tetraSize);
  if (attrSize > 0) {
    el.style.setProperty('--tetra-size', `${attrSize}px`);
  }
  const cssSize = parseFloat(window.getComputedStyle(el).width);
  const size = attrSize > 0 ? attrSize : (Number.isFinite(cssSize) && cssSize > 0 ? cssSize : 36);
  const isHeaderTetra = Boolean(el.closest('header'));
  const alwaysSpinMedia = isHeaderTetra ? window.matchMedia('(max-width: 680px)') : null;
  initTetraSprite(el, { size, fps: 10, hoverTarget: el.closest('a, button') || el, alwaysSpinMedia });
});

document.getElementById('backToTop')?.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

/* ========================================
   フッター直前のサイトマップ描画
   ======================================== */
(() => {
  const container = document.getElementById('siteSitemap');
  if (!container) return;

  const extIcon = `<svg class="sitemap-ext-icon" viewBox="0 0 12 12" aria-hidden="true"><rect x="3.5" y="1" width="7.5" height="7.5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M1 3.5V11h7.5" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;

  const columns = [
    [
      {
        title: 'ホーム',
        links: [
          { label: 'トップページ', href: 'index.html' },
          { label: 'Games', href: 'index.html#games' },
          { label: 'Art', href: 'index.html#art' },
          { label: 'Topics', href: 'index.html#topic' },
          { label: 'Contact', href: 'index.html#contact' },
        ],
      },
    ],
    [
      {
        title: 'Games',
        links: [
          { label: 'ゲーム一覧', href: 'games.html' },
          { label: '一本のロウソク', href: 'https://plicy.net/GamePlay/116048', external: true },
          { label: 'パンドラの箱close', href: 'https://plicy.net/GamePlay/100224', external: true },
          { label: 'パンドラの箱', href: 'https://plicy.net/GamePlay/61707', external: true },
        ],
      },
    ],
    [
      {
        title: 'Art',
        links: [
          { label: 'イラスト一覧', href: 'artworks.html' },
        ],
      },
      {
        title: 'About',
        links: [
          { label: '青三角錐', href: 'introduction.html' },
          { label: 'Contact', href: 'index.html#contact' },
        ],
      },
    ],
    [
      {
        title: 'Others',
        links: [
          { label: '配信アーカイブ', href: 'others.html#stream' },
          { label: '二次創作ガイドライン', href: 'others.html#prohibitions' },
          { label: 'Link', href: 'others.html#links' },
        ],
      },
    ],
  ];

  const html = columns.map((col) => {
    const groupsHtml = col.map((group) => {
      const itemsHtml = group.links.map((item) => {
        const attrs = item.external ? ' target="_blank" rel="noopener noreferrer"' : '';
        const icon = item.external ? extIcon : '';
        return `<li><a href="${escapeHtml(item.href)}"${attrs}><span>${escapeHtml(item.label)}</span>${icon}</a></li>`;
      }).join('');
      return `
        <div class="sitemap-group">
          <h4 class="sitemap-heading">${escapeHtml(group.title)}</h4>
          <ul class="sitemap-list">${itemsHtml}</ul>
        </div>
      `;
    }).join('');
    return `<div class="sitemap-col">${groupsHtml}</div>`;
  }).join('');

  container.innerHTML = `<div class="sitemap-inner">${html}</div>`;
})();
