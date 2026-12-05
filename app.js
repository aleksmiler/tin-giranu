const BOOK_URL = 'books/tin-giranu.docx';
let chapters = [], currentChapter = 0, pages = [], pageIndex = 0;
let fontSize = parseInt(localStorage.getItem('reader_font_size') || '18', 10);
const isMobile = () => window.innerWidth <= 860;

if (localStorage.getItem('reader_theme') === 'dark') document.body.classList.add('dark');
document.documentElement.style.setProperty('--font-size', fontSize + 'px');

document.getElementById('themeBtn').onclick = () => {
  document.body.classList.toggle('dark');
  localStorage.setItem('reader_theme', document.body.classList.contains('dark') ? 'dark' : 'light');
};

async function parseBook() {
  const res = await fetch(BOOK_URL + '?v=' + Date.now());
  if (!res.ok) throw new Error('Файл books/tin-giranu.docx не знайдено');
  const buf = await res.arrayBuffer();
  const { value } = await mammoth.convertToHtml({ arrayBuffer: buf });
  const temp = document.createElement('div');
  temp.innerHTML = value;

  let cur = null;
  Array.from(temp.children).forEach(el => {
    const text = el.textContent.trim();
    if (!text) return;
    const isHeading = /^H[1-3]$/.test(el.tagName) || /^(Глава|Розділ|Пролог|Епілог)\b/i.test(text);
    if (isHeading && text.length < 120) {
      cur = { title: text, words: 0, blocks: [{ type: 'h2', text }] };
      chapters.push(cur);
    } else {
      if (!cur) {
        cur = { title: 'Тінь Гірану', words: 0, blocks: [] };
        chapters.push(cur);
      }
      cur.words += text.split(/\s+/).length;
      cur.blocks.push({ type: 'p', text });
    }
  });
}

// Логіка для сторінки Змісту (index.html)
async function initTOC() {
  const saved = JSON.parse(localStorage.getItem('tin_giranu_progress') || 'null');
  if (saved && typeof saved.chapter === 'number') {
    const btn = document.getElementById('continueBtn');
    btn.style.display = 'block';
    btn.textContent = `Продовжити: ${saved.chapterTitle || 'Глава ' + (saved.chapter + 1)}`;
    btn.href = `reader.html?ch=${saved.chapter}`;
  }
  try {
    await parseBook();
    document.getElementById('status').style.display = 'none';
    const list = document.getElementById('chapterList');
    chapters.forEach((ch, idx) => {
      const mins = Math.max(1, Math.round(ch.words / 180));
      const li = document.createElement('li');
      li.innerHTML = `<a href="reader.html?ch=${idx}"><span>${ch.title}</span><span class="chapter-meta">~${mins} хв</span></a>`;
      list.appendChild(li);
    });
  } catch (e) {
    document.getElementById('status').textContent = e.message;
  }
}

// Логіка для Читалки (reader.html)
async function initReader() {
  document.getElementById('fontDown').onclick = () => changeFont(-1);
  document.getElementById('fontUp').onclick = () => changeFont(1);
  document.getElementById('fsBtn').onclick = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  };

  try {
    await parseBook();
    const params = new URLSearchParams(location.search);
    const saved = JSON.parse(localStorage.getItem('tin_giranu_progress') || 'null');
    if (params.has('ch')) {
      currentChapter = Math.min(chapters.length - 1, Math.max(0, parseInt(params.get('ch'), 10) || 0));
    } else if (saved && typeof saved.chapter === 'number') {
      currentChapter = Math.min(chapters.length - 1, saved.chapter);
    }
    document.getElementById('loader').style.display = 'none';
    const startPage = (saved && saved.chapter === currentChapter && !params.has('ch')) ? (saved.page || 0) : 0;
    paginateChapter(startPage);
  } catch (e) {
    document.getElementById('loader').textContent = e.message;
  }

  document.getElementById('nextZone').onclick = nextPage;
  document.getElementById('prevZone').onclick = prevPage;
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === ' ') nextPage();
    if (e.key === 'ArrowLeft') prevPage();
  });

  let touchStartX = 0;
  const stage = document.getElementById('stage');
  stage.addEventListener('touchstart', e => { touchStartX = e.changedTouches[0].screenX; }, { passive: true });
  stage.addEventListener('touchend', e => {
    const diff = e.changedTouches[0].screenX - touchStartX;
    if (Math.abs(diff) > 45) diff < 0 ? nextPage() : prevPage();
  }, { passive: true });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => paginateChapter(pageIndex), 200);
  });
}

function changeFont(delta) {
  const next = Math.min(26, Math.max(14, fontSize + delta));
  if (next === fontSize) return;
  const ratio = pageIndex / Math.max(1, pages.length);
  fontSize = next;
  localStorage.setItem('reader_font_size', fontSize);
  document.documentElement.style.setProperty('--font-size', fontSize + 'px');
  paginateChapter(Math.round(ratio * pages.length));
}

function paginateChapter(targetPage = 0) {
  const ch = chapters[currentChapter];
  if (!ch) return;
  document.getElementById('headerTitle').textContent = ch.title;

  const box = document.getElementById('leftContent');
  const maxH = box.clientHeight;
  pages = [];
  let currentHTML = '';
  box.innerHTML = '';

  for (let i = 0; i < ch.blocks.length; i++) {
    const b = ch.blocks[i];
    const tag = b.type === 'h2' ? `<h2>${b.text}</h2>` : `<p>${b.text}</p>`;
    box.innerHTML = currentHTML + tag;

    if (box.scrollHeight > maxH && currentHTML !== '') {
      if (b.type === 'p') {
        const words = b.text.split(' ');
        let p1 = [], p2 = [...words];
        while (p2.length > 0) {
          p1.push(p2.shift());
          box.innerHTML = currentHTML + `<p>${p1.join(' ')}</p>`;
          if (box.scrollHeight > maxH) { p2.unshift(p1.pop()); break; }
        }
        if (p1.length > 0) {
          pages.push(currentHTML + `<p>${p1.join(' ')}</p>`);
          currentHTML = p2.length > 0 ? `<p style="text-indent:0">${p2.join(' ')}</p>` : '';
          box.innerHTML = currentHTML;
        } else {
          pages.push(currentHTML);
          currentHTML = tag;
          box.innerHTML = currentHTML;
        }
      } else {
        pages.push(currentHTML);
        currentHTML = tag;
        box.innerHTML = currentHTML;
      }
    } else {
      currentHTML += tag;
    }
  }
  if (currentHTML) pages.push(currentHTML);

  pageIndex = Math.min(Math.max(0, targetPage), Math.max(0, pages.length - 1));
  if (!isMobile() && pageIndex % 2 !== 0) pageIndex -= 1;
  renderPages();
}

function renderPages() {
  const leftBox = document.getElementById('leftContent');
  const rightBox = document.getElementById('rightContent');
  const leftFoot = document.getElementById('leftFooter');
  const rightFoot = document.getElementById('rightFooter');

  leftBox.innerHTML = pages[pageIndex] || '';
  if (isMobile()) {
    leftFoot.innerHTML = `<span>${pageIndex + 1} / ${pages.length}</span><span>${currentChapter + 1} з ${chapters.length} гл.</span>`;
  } else {
    leftFoot.textContent = pages[pageIndex] ? `${pageIndex + 1}` : '';
    rightBox.innerHTML = pages[pageIndex + 1] || '';
    rightFoot.textContent = pages[pageIndex + 1] ? `${pageIndex + 2}` : '';
  }

  localStorage.setItem('tin_giranu_progress', JSON.stringify({
    chapter: currentChapter,
    chapterTitle: chapters[currentChapter]?.title,
    page: pageIndex
  }));
}

function nextPage() {
  const step = isMobile() ? 1 : 2;
  if (pageIndex + step < pages.length) {
    pageIndex += step;
    renderPages();
  } else if (currentChapter + 1 < chapters.length) {
    currentChapter++;
    paginateChapter(0);
  }
}

function prevPage() {
  const step = isMobile() ? 1 : 2;
  if (pageIndex - step >= 0) {
    pageIndex -= step;
    renderPages();
  } else if (currentChapter - 1 >= 0) {
    currentChapter--;
    paginateChapter(9999);
  }
}

if (document.getElementById('chapterList')) initTOC();
if (document.getElementById('stage')) initReader();
