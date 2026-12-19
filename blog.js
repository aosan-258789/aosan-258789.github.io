/* ========================================
   Blog（素朴な個人ブログ・絵置き場形式 + プレビュー一覧表示）
   ======================================== */
(() => {
  const posts = typeof blogPosts !== 'undefined' && Array.isArray(blogPosts) ? blogPosts : [];
  const meta = typeof blogMeta !== 'undefined' && blogMeta ? blogMeta : { categories: [], months: [] };

  const mainWrapEl = document.getElementById('blogMainWrap');
  const feedEl = document.getElementById('blogFeed');
  const paginationEl = document.getElementById('blogPagination');
  const statusBarEl = document.getElementById('blogStatusBar');
  const statusTextEl = document.getElementById('blogStatusText');
  const resetBtnEl = document.getElementById('blogResetBtn');
  const categoryListEl = document.getElementById('blogCategoryList');
  const monthListEl = document.getElementById('blogMonthList');
  const recentListEl = document.getElementById('blogRecentList');
  const viewButtons = Array.from(document.querySelectorAll('[data-blog-view]'));

  if (!feedEl) return;

  const PER_PAGE_FULL = 10;
  const PER_PAGE_PREVIEW = 12;
  const COLLAPSE_THRESHOLD_PX = 220;

  const state = {
    category: '',
    month: '',
    postId: '',
    page: 1,
    view: 'full',
  };

  function readStateFromHash() {
    const raw = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(raw);
    state.category = params.get('category') || '';
    state.month = params.get('month') || '';
    state.postId = params.get('post') || '';
    state.view = params.get('view') === 'preview' ? 'preview' : 'full';
    const pageNum = parseInt(params.get('page') || '1', 10);
    state.page = Number.isFinite(pageNum) && pageNum > 0 ? pageNum : 1;
  }

  function buildHash({ category = '', month = '', postId = '', page = 1, view = state.view } = {}) {
    const params = new URLSearchParams();
    if (postId) {
      params.set('post', postId);
      if (view === 'preview') params.set('view', 'preview');
    } else {
      if (view === 'preview') params.set('view', 'preview');
      if (category) params.set('category', category);
      if (month) params.set('month', month);
      if (page > 1) params.set('page', String(page));
    }
    const serialized = params.toString();
    return serialized ? `#${serialized}` : '#';
  }

  function navigateTo(nextState) {
    const nextHash = buildHash(nextState);
    if (nextHash === '#') {
      history.pushState(null, '', window.location.pathname + window.location.search);
      readStateFromHash();
      renderAll(true);
      return;
    }
    if (window.location.hash === nextHash) {
      readStateFromHash();
      renderAll(true);
      return;
    }
    window.location.hash = nextHash;
  }

  function getFilteredPosts() {
    if (state.postId) {
      const target = posts.find((p) => p.id === state.postId);
      return target ? [target] : [];
    }
    return posts.filter((post) => {
      if (state.category && !(post.categories || []).includes(state.category)) {
        return false;
      }
      if (state.month && post.monthKey !== state.month) {
        return false;
      }
      return true;
    });
  }

  function formatMonthLabel(monthKey) {
    const found = (meta.months || []).find((m) => m.key === monthKey);
    if (found) return found.label;
    const m = String(monthKey || '').match(/^(\d{4})-(\d{2})$/);
    return m ? `${m[1]}年${Number(m[2])}月` : monthKey;
  }

  function getPostThumbnail(post) {
    if (Array.isArray(post.images) && post.images.length > 0 && post.images[0]) {
      return post.images[0];
    }
    if (post.html) {
      const match = String(post.html).match(/<img[^>]+src=["']([^"']+)["']/i);
      if (match && match[1]) return match[1];
    }
    return '';
  }

  function renderViewSwitch() {
    const isPreviewList = state.view === 'preview' && !state.postId;
    if (mainWrapEl) {
      mainWrapEl.classList.toggle('is-preview-mode', isPreviewList);
    }

    viewButtons.forEach((btn) => {
      const mode = btn.dataset.blogView;
      const isActive = !state.postId && state.view === mode;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
  }

  function renderSidebar() {
    if (categoryListEl) {
      categoryListEl.innerHTML = '';
      categoryListEl.appendChild(
        createSideLink({
          label: `すべて (${posts.length})`,
          href: buildHash({ view: state.view }),
          active: !state.category && !state.month && !state.postId,
          onClick: () => navigateTo({ view: state.view }),
        })
      );

      (meta.categories || []).forEach((cat) => {
        const isActive = state.category === cat.name && !state.postId;
        const href = buildHash({ category: cat.name, view: state.view });
        categoryListEl.appendChild(
          createSideLink({
            label: `${cat.name} (${cat.count})`,
            href,
            active: isActive,
            onClick: () => navigateTo({ category: isActive ? '' : cat.name, view: state.view }),
          })
        );
      });
    }

    if (monthListEl) {
      monthListEl.innerHTML = '';
      if (!meta.months || meta.months.length === 0) {
        const li = document.createElement('li');
        li.className = 'blog-side-empty';
        li.textContent = 'なし';
        monthListEl.appendChild(li);
      } else {
        meta.months.forEach((m) => {
          const isActive = state.month === m.key && !state.postId;
          const href = buildHash({ month: m.key, view: state.view });
          monthListEl.appendChild(
            createSideLink({
              label: `${m.label} (${m.count})`,
              href,
              active: isActive,
              onClick: () => navigateTo({ month: isActive ? '' : m.key, view: state.view }),
            })
          );
        });
      }
    }

    if (recentListEl) {
      recentListEl.innerHTML = '';
      posts.slice(0, 8).forEach((post) => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = buildHash({ postId: post.id, view: state.view });
        a.className = 'blog-side-link' + (state.postId === post.id ? ' is-current' : '');
        a.textContent = `${post.title} (${post.date.slice(5)})`;
        a.addEventListener('click', (e) => {
          e.preventDefault();
          navigateTo({ postId: post.id, view: state.view });
        });
        li.appendChild(a);
        recentListEl.appendChild(li);
      });
    }
  }

  function createSideLink({ label, href, active, onClick }) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = href;
    a.className = 'blog-side-link' + (active ? ' is-current' : '');
    a.textContent = label;
    a.addEventListener('click', (e) => {
      e.preventDefault();
      onClick();
    });
    li.appendChild(a);
    return li;
  }

  function renderStatusBar(filtered) {
    if (!statusBarEl || !statusTextEl) return;

    const parts = [];
    if (state.postId) {
      const found = filtered[0];
      parts.push(found ? found.title : '記事が見つかりません');
    } else {
      if (state.category) parts.push(state.category);
      if (state.month) parts.push(formatMonthLabel(state.month));
    }

    if (parts.length === 0) {
      statusBarEl.hidden = true;
      return;
    }

    statusBarEl.hidden = false;
    statusTextEl.textContent = state.postId
      ? parts.join(' / ')
      : `${parts.join(' / ')} (${filtered.length}件)`;

    if (resetBtnEl) {
      resetBtnEl.textContent = state.postId ? '[一覧へ戻る]' : '[すべて表示]';
      resetBtnEl.href = buildHash({ view: state.view });
    }
  }

  function openImageInModal(src, title) {
    if (typeof artModalController === 'undefined') return;
    artModalController.open([{ file: src, title, desc: '' }], 0);
  }

  function setupCollapsibleBody(article) {
    if (state.postId) return;
    const textEl = article.querySelector('.blog-entry-text');
    const readMoreWrap = article.querySelector('.blog-read-more-wrap');
    const readMoreBtn = article.querySelector('.blog-read-more-btn');
    if (!textEl || !readMoreWrap || !readMoreBtn) return;

    const evaluate = () => {
      if (textEl.dataset.userToggled === 'true') return;
      textEl.classList.remove('is-collapsed');
      const fullHeight = textEl.scrollHeight;
      if (fullHeight > COLLAPSE_THRESHOLD_PX) {
        textEl.classList.add('is-collapsed');
        readMoreWrap.hidden = false;
        readMoreBtn.textContent = 'もっと読む';
        readMoreBtn.setAttribute('aria-expanded', 'false');
      } else {
        readMoreWrap.hidden = true;
      }
    };

    readMoreBtn.addEventListener('click', () => {
      textEl.dataset.userToggled = 'true';
      const willExpand = textEl.classList.contains('is-collapsed');
      textEl.classList.toggle('is-collapsed', !willExpand);
      readMoreBtn.textContent = willExpand ? '折りたたむ' : 'もっと読む';
      readMoreBtn.setAttribute('aria-expanded', willExpand ? 'true' : 'false');
    });

    evaluate();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(evaluate);
    }

    textEl.querySelectorAll('img').forEach((img) => {
      if (!img.complete) {
        img.addEventListener('load', evaluate, { once: true });
      }
    });
  }

  function renderFullEntries(slice) {
    feedEl.className = 'blog-classic-feed';

    slice.forEach((post) => {
      const article = document.createElement('article');
      article.className = 'blog-entry';
      article.id = `post-${post.id}`;

      const categoriesHtml = (post.categories || [])
        .map(
          (cat) =>
            `<a href="${escapeHtml(buildHash({ category: cat, view: state.view }))}" class="blog-entry-cat" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</a>`
        )
        .join(', ');

      const images = Array.isArray(post.images) ? post.images : [];
      const imagesHtml = images
        .map(
          (src) =>
            `<p class="blog-entry-img-wrap"><img src="${escapeHtml(src)}" alt="${escapeHtml(post.title)}" class="blog-entry-img" data-zoom-src="${escapeHtml(src)}" loading="lazy"></p>`
        )
        .join('');

      const postHref = buildHash({ postId: post.id, view: state.view });
      const singleNavHtml = state.postId ? buildSinglePostNav(post) : '';
      const hasBodyText = Boolean(post.html && String(post.html).trim());

      article.innerHTML = `
        <div class="blog-entry-date">${escapeHtml(post.date)}</div>
        <h3 class="blog-entry-title">${escapeHtml(post.title)}</h3>
        <div class="blog-entry-body">
          ${imagesHtml}
          ${hasBodyText ? `<div class="blog-entry-text">${post.html}</div>` : ''}
          ${hasBodyText && !state.postId ? `<div class="blog-read-more-wrap" hidden><button type="button" class="blog-read-more-btn" aria-expanded="false">もっと読む</button></div>` : ''}
        </div>
        <div class="blog-entry-foot">
          <span>${escapeHtml(post.date)}</span>
          <span class="blog-sep">|</span>
          <span>${categoriesHtml}</span>
          <span class="blog-sep">|</span>
          <a href="${escapeHtml(postHref)}" class="blog-entry-perma" data-post-link="${escapeHtml(post.id)}">#</a>
        </div>
        ${singleNavHtml}
      `;

      article.querySelectorAll('.blog-entry-cat').forEach((link) => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          navigateTo({ category: link.dataset.cat || '', view: state.view });
        });
      });

      article.querySelectorAll('[data-post-link]').forEach((link) => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          const targetId = link.dataset.postLink || '';
          navigateTo({ postId: state.postId === targetId ? '' : targetId, view: state.view });
        });
      });

      article.querySelectorAll('[data-jump-post]').forEach((link) => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          navigateTo({ postId: link.dataset.jumpPost || '', view: state.view });
        });
      });

      article.querySelectorAll('[data-zoom-src]').forEach((img) => {
        img.addEventListener('click', () => {
          openImageInModal(img.dataset.zoomSrc, post.title);
        });
      });

      article.querySelectorAll('.blog-entry-body img[data-blog-zoom]').forEach((img) => {
        img.addEventListener('click', () => {
          openImageInModal(img.getAttribute('src'), post.title);
        });
      });

      feedEl.appendChild(article);
      setupCollapsibleBody(article);
    });
  }

  function renderPreviewCards(slice) {
    feedEl.className = 'blog-preview-grid';

    slice.forEach((post) => {
      const thumbSrc = getPostThumbnail(post);
      const postHref = buildHash({ postId: post.id, view: 'preview' });

      const card = document.createElement('a');
      card.className = 'blog-preview-card';
      card.href = postHref;
      card.dataset.postId = post.id;

      const thumbHtml = thumbSrc
        ? `<img src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(post.title)}" loading="lazy">`
        : `<span class="blog-preview-placeholder">BLOG</span>`;

      card.innerHTML = `
        <div class="blog-preview-thumb">${thumbHtml}</div>
        <div class="blog-preview-body">
          <h3 class="blog-preview-title">${escapeHtml(post.title)}</h3>
          <div class="blog-preview-foot">
            <time class="blog-preview-date">${escapeHtml(post.date)}</time>
            <span class="blog-preview-arrow" aria-hidden="true"></span>
          </div>
        </div>
      `;

      card.addEventListener('click', (e) => {
        e.preventDefault();
        navigateTo({ postId: post.id, view: 'preview' });
      });

      feedEl.appendChild(card);
    });
  }

  function renderEntries(filtered) {
    feedEl.innerHTML = '';

    if (filtered.length === 0) {
      feedEl.className = 'blog-classic-feed';
      const empty = document.createElement('p');
      empty.className = 'blog-classic-empty';
      empty.textContent = '該当する記事はありません。';
      feedEl.appendChild(empty);
      if (paginationEl) paginationEl.innerHTML = '';
      return;
    }

    const isPreviewList = state.view === 'preview' && !state.postId;
    const perPage = isPreviewList ? PER_PAGE_PREVIEW : PER_PAGE_FULL;

    const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    if (state.page > totalPages) state.page = totalPages;

    const start = (state.page - 1) * perPage;
    const slice = filtered.slice(start, start + perPage);

    if (isPreviewList) {
      renderPreviewCards(slice);
    } else {
      renderFullEntries(slice);
    }

    renderPagination(totalPages);
  }

  function buildSinglePostNav(currentPost) {
    const idx = posts.findIndex((p) => p.id === currentPost.id);
    if (idx === -1) return '';
    const newer = idx > 0 ? posts[idx - 1] : null;
    const older = idx < posts.length - 1 ? posts[idx + 1] : null;

    return `
      <div class="blog-entry-prevnext">
        <div>${newer ? `<a href="${escapeHtml(buildHash({ postId: newer.id, view: state.view }))}" class="blog-text-link" data-jump-post="${escapeHtml(newer.id)}">« ${escapeHtml(newer.title)}</a>` : ''}</div>
        <div>${older ? `<a href="${escapeHtml(buildHash({ postId: older.id, view: state.view }))}" class="blog-text-link" data-jump-post="${escapeHtml(older.id)}">${escapeHtml(older.title)} »</a>` : ''}</div>
      </div>
    `;
  }

  function buildPageNumbers(current, max) {
    if (max <= 9) {
      return Array.from({ length: max }, (_, i) => i + 1);
    }
    const pages = [1];
    const start = Math.max(2, current - 2);
    const end = Math.min(max - 1, current + 2);
    if (start > 2) pages.push('...');
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < max - 1) pages.push('...');
    pages.push(max);
    return pages;
  }

  function renderPagination(totalPages) {
    if (!paginationEl) return;
    paginationEl.innerHTML = '';
    if (totalPages <= 1) return;

    const addLink = (label, pageNum, { disabled = false, current = false } = {}) => {
      if (disabled || current) {
        const span = document.createElement('span');
        span.className = current ? 'blog-pager-current' : 'blog-pager-disabled';
        span.textContent = label;
        paginationEl.appendChild(span);
        return;
      }
      const a = document.createElement('a');
      a.href = buildHash({ category: state.category, month: state.month, page: pageNum, view: state.view });
      a.className = 'blog-pager-link';
      a.textContent = label;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        navigateTo({ category: state.category, month: state.month, page: pageNum, view: state.view });
      });
      paginationEl.appendChild(a);
    };

    addLink('<< 前へ', state.page - 1, { disabled: state.page <= 1 });

    buildPageNumbers(state.page, totalPages).forEach((entry) => {
      if (entry === '...') {
        const dots = document.createElement('span');
        dots.className = 'blog-pager-dots';
        dots.textContent = '...';
        paginationEl.appendChild(dots);
      } else {
        addLink(String(entry), entry, { current: entry === state.page });
      }
    });

    addLink('次へ >>', state.page + 1, { disabled: state.page >= totalPages });
  }

  function renderAll(shouldScroll = false) {
    const filtered = getFilteredPosts();
    renderViewSwitch();
    renderSidebar();
    renderStatusBar(filtered);
    renderEntries(filtered);
    if (shouldScroll) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  viewButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextView = btn.dataset.blogView === 'preview' ? 'preview' : 'full';
      navigateTo({
        category: state.category,
        month: state.month,
        page: 1,
        view: nextView,
      });
    });
  });

  resetBtnEl?.addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo({ view: state.view });
  });

  window.addEventListener('hashchange', () => {
    readStateFromHash();
    renderAll(true);
  });

  readStateFromHash();
  renderAll(false);
})();
