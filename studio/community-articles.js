(function(root, factory) {
  const letters = typeof module === 'object' && module.exports ? require('./community-letters.js') : root.PSCommunityLetters;
  const api = factory(letters);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSCommunityArticles = api;
})(typeof window === 'undefined' ? null : window, function(letters) {
  'use strict';

  const { esc, rich, href, podcastAction } = letters;
  const labels = { translation: '해외 번역', summary: '자료 요약' };

  function hasText(value) {
    return typeof value === 'string' && value.trim().length > 0;
  }

  function readCatalog(data) {
    if (!Array.isArray(data?.articles)) throw new Error('Invalid article catalog');
    const ids = new Set();
    return data.articles.filter(item => {
      if (!item || typeof item.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(item.id) || ids.has(item.id)) return false;
      if (!Object.hasOwn(labels, item.kind) || ![item.title, item.summary, item.source].every(hasText)) return false;
      const ref = item.letter;
      const valid = ref ? item.kind === 'summary' && Number.isInteger(ref.issue) && ref.issue > 0 && ref.issue <= 999 && typeof ref.piece === 'string' && ref.piece.length > 0
        : href(item.sourceUrl) && Array.isArray(item.paragraphs) && item.paragraphs.length > 0
          && item.paragraphs.every(value => hasText(value) || hasText(value?.heading) && hasText(value?.text));
      if (!valid) return false;
      ids.add(item.id);
      return true;
    });
  }

  function articleBody(rows) {
    return rows.map(row => {
      if (!hasText(row?.heading) || !hasText(row?.text)) return '<p>' + rich(row) + '</p>';
      const style = row.practice === true ? ' pl-resource-practice' : '';
      return '<section class="pl-resource-section' + style + '"><h2>' + esc(row.heading) + '</h2><p>' + rich(row.text) + '</p></section>';
    }).join('');
  }

  function create(options) {
    const doc = options.doc;
    const host = doc.getElementById('grid');
    const count = doc.getElementById('commCount');
    const win = doc.defaultView;
    const split = win.communitySplit, pane = split.detail;
    const lettersByIssue = new Map();
    let requested, catalog, pending, catalogError = false, kind, query, reading, listY = 0;

    async function get(url) {
      const response = await options.fetch(url, { credentials: 'omit', redirect: 'error' });
      if (!response.ok) throw new Error('Article request failed');
      return response.json();
    }

    function loadCatalog() {
      if (pending) return;
      catalogError = false;
      pending = get('articles/index.json').then(data => { catalog = readCatalog(data); })
        .catch(() => { catalogError = true; })
        .finally(() => { pending = null; paint(); });
      status('아티클을 불러오는 중이에요.');
    }

    function status(message, action = '') {
      if(!reading)count.textContent = '';
      const target=reading?pane:host;
      target.innerHTML = '<div class="pl-status" data-resource-status role="status"><p>' + esc(message) + '</p>' + action + '</div>';
    }

    function paint() {
      if (!options.active()) return;
      if (reading && host.querySelector('[data-resource]')) {
        paintReader();
        return;
      }
      if (!catalog) {
        if (catalogError) status('아티클 목록을 불러오지 못했어요.', '<button type="button" data-resource-retry>다시 시도</button>');
        else if (pending) status('아티클을 불러오는 중이에요.');
        else loadCatalog();
        return;
      }
      const inCategory = catalog.filter(item => item.kind === kind);
      const shown = inCategory.filter(item => `${item.title} ${item.summary} ${item.source}`.toLowerCase().includes(query));
      if (!shown.length) {
        split.reset();
        status(inCategory.length ? '검색에 맞는 아티클이 없어요.' : kind === 'translation' ? '공개된 해외 번역 글이 여기에 모입니다.' : '공개된 자료 요약이 여기에 모입니다.',
          inCategory.length ? '<button type="button" data-resource-clear>검색 지우기</button>' : '');
        return;
      }
      count.textContent = query ? '아티클 ' + shown.length + '개' : '';
      host.innerHTML = '<div class="pl-resource-grid">' + shown.map(item =>
        '<button type="button" class="pl-resource-card" data-resource="' + esc(item.id) + '" aria-label="' + esc(item.title) + '" aria-describedby="resource-description-' + esc(item.id) + '">'
        + '<span class="pl-kicker">' + labels[item.kind] + '</span><strong class="pl-resource-title">' + esc(item.title) + '</strong>'
        + '<span class="pl-resource-summary" id="resource-description-' + esc(item.id) + '">' + esc(item.summary) + '</span>'
        + '<span class="pl-resource-facts"><span class="pl-resource-source">' + esc(item.source) + '</span>'
        + '<span class="pl-resource-open">아티클 읽기 <span aria-hidden="true">→</span></span></span></button>'
      ).join('') + '</div>';
      const target = requested && shown.find(item => item.id === requested);
      if (target) { requested = null; open(target); }
      else if (reading) paintReader();
      else if (!split.phone.matches && !doc.body.classList.contains('reading-side')) open(shown[0],false);
    }

    async function bodyFor(item) {
      if (!item.letter) return { lead: '', paragraphs: item.paragraphs, source: item.source, url: item.sourceUrl };
      const { issue, piece } = item.letter;
      if (!lettersByIssue.has(issue)) {
        const letter = await get('letters/' + String(issue).padStart(2, '0') + '.json');
        if (letter.number !== issue || !Array.isArray(letter.pieces)) throw new Error('Invalid source letter');
        lettersByIssue.set(issue, letter);
      }
      const original = lettersByIssue.get(issue).pieces.find(entry => entry?.id === piece);
      if (!original || !Array.isArray(original.points) || !href(original.src_url)) throw new Error('Article source unavailable');
      return { lead: original.lead, paragraphs: original.points, source: original.source, url: original.src_url };
    }

    function open(item,focus=true) {
      const reader = { item, focus };
      split.select(host.querySelector('[data-resource="'+item.id+'"]'),focus);
      reading = reader;
      paintReader();
      bodyFor(item).then(body => { reader.body = body; })
        .catch(() => { reader.error = true; })
        .finally(() => { if (reading === reader) paint(); });
    }

    function paintReader() {
      const { item, body, error, focus } = reading;
      const back = '<button type="button" class="pl-back" data-resource-back>← 아티클 목록</button>';
      if (error) {
        status('아티클 본문을 불러오지 못했어요.', '<button type="button" data-resource-retry>다시 시도</button> ' + back);
        return;
      }
      if (!body) {
        status('아티클 본문을 불러오는 중이에요.', back);
        return;
      }
      if (pane.querySelector('[data-resource-reader]')) return;
      const licenseUrl = href(item.license?.url);
      const licenseName = item.license?.name;
      const licenseLink = licenseUrl && typeof licenseName === 'string' && licenseName.trim()
        ? '<a href="' + esc(licenseUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(licenseName) + ' ↗</a>' : '';
      count.textContent = '';
      pane.innerHTML = '<article class="pl-reader pl-resource-reader" data-resource-reader><div class="pl-reader-bar">' + back + '</div>'
        + '<header class="pl-title"><span class="pl-kicker">' + labels[item.kind] + '</span><h1 tabindex="-1">' + esc(item.title) + '</h1>'
        + '<p class="pl-resource-summary">' + esc(item.summary) + '</p><p class="pl-resource-source">' + esc(body.source) + '</p>'
        + '<div class="pl-resource-actions"><a href="' + esc(href(body.url)) + '" target="_blank" rel="noopener noreferrer">원문 보기 ↗</a>'
        + licenseLink + podcastAction(item.podcast) + '</div></header>'
        + '<div class="pl-body">' + (body.lead ? '<p class="pl-lead">' + rich(body.lead) + '</p>' : '')
        + articleBody(body.paragraphs) + '</div>'
        + (hasText(item.credit) ? '<footer class="pl-resource-credit">' + esc(item.credit) + '</footer>' : '') + '</article>';
      if (focus) {
        reading.focus = false;
        pane.scrollTop=0;
        pane.querySelector('.pl-title h1').focus({ preventScroll: true });
      }
    }

    host.closest('.comm-shell').addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || !options.active()) return;
      if (button.dataset.resource) {
        const item = catalog.find(entry => entry.id === button.dataset.resource);
        if (item) { listY = win.scrollY; open(item); }
      } else if (button.hasAttribute('data-resource-back')) {
        const id = reading?.item.id;
        reading = null;split.reset();
        paint();
        win.scrollTo(0, listY);
        if (id) host.querySelector(`[data-resource="${id}"]`)?.focus({ preventScroll: true });
      } else if (button.hasAttribute('data-resource-retry')) {
        if (reading) open(reading.item);
        else loadCatalog();
      } else if (button.hasAttribute('data-resource-clear')) {
        const input = doc.getElementById('commSearch');
        input.value = '';
        input.dispatchEvent(new win.Event('input', { bubbles: true }));
        input.focus();
      } else if (button.hasAttribute('data-article-podcast')) {
        options.openPodcast(Number(button.dataset.articlePodcast));
      }
    });

    return {
      render(nextKind, nextQuery) {
        if (nextKind !== kind || nextQuery !== query) { reading = null; split.reset(); }
        kind = nextKind;
        query = nextQuery;
        paint();
      },
      openById(id) { reading = null; requested = id; split.reset(); paint(); },
      reset() { requested = null; reading = null; }
    };
  }

  return { create, readCatalog };
});
