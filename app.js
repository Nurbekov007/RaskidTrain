(() => {
  'use strict';

  /* ---------- Данные ---------- */
  const DATA = window.LINEUPS_DATA || { maps: [], lineups: [] };
  const LS_OVERLAY = 'cs2lineups.overlay.v1';
  const LS_ADMIN = 'cs2lineups.admin';

  const TYPES = {
    smoke:   { label: 'Смоук' },
    flash:   { label: 'Флэшка' },
    molotov: { label: 'Молотов' },
    he:      { label: 'HE-граната' }
  };
  const SIDES = { T: 'Т', CT: 'КТ', any: 'Любая сторона' };
  const KEYS = ['W', 'A', 'S', 'D', 'Пробел', 'Ctrl', 'Shift', 'ЛКМ', 'ПКМ'];

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  /* Правки, сделанные в редакторе, живут в браузере, пока не выгружены в lineups.js */
  let overlay = loadOverlay();
  function loadOverlay() {
    try {
      const o = JSON.parse(localStorage.getItem(LS_OVERLAY));
      if (o && o.upsert && Array.isArray(o.removed)) return o;
    } catch (e) { /* ignore */ }
    return { upsert: {}, removed: [] };
  }
  function saveOverlay() {
    try { localStorage.setItem(LS_OVERLAY, JSON.stringify(overlay)); }
    catch (e) { toast('Не получилось сохранить правки в браузере'); }
  }
  function allLineups() {
    const baseIds = new Set(DATA.lineups.map((l) => l.id));
    const base = DATA.lineups
      .filter((l) => !overlay.removed.includes(l.id))
      .map((l) => overlay.upsert[l.id] || l);
    const added = Object.values(overlay.upsert)
      .filter((l) => !baseIds.has(l.id) && !overlay.removed.includes(l.id));
    return base.concat(added);
  }
  function pendingCount() {
    return Object.keys(overlay.upsert).length + overlay.removed.length;
  }

  /* ---------- Состояние ---------- */
  const state = {
    map: null,
    selected: null,
    type: 'all',
    side: 'all',
    admin: localStorage.getItem(LS_ADMIN) === '1'
  };
  let draft = null;        // раскидка, которую сейчас добавляют / правят
  let placing = null;      // 'target' | 'from' | null
  const sessionFiles = new Map(); // videos/имя → blob-ссылка (только для предпросмотра у автора)

  /* ---------- Элементы ---------- */
  const viewHome = $('#viewHome');
  const viewMap = $('#viewMap');
  const mapGrid = $('#mapGrid');
  const radar = $('#radar');
  const radarImg = $('#radarImg');
  const radarNote = $('#radarNote');
  const pointsEl = $('#points');
  const linesEl = $('#lines');
  const winEl = $('#lineupWindow');
  const dialog = $('#editDialog');
  const form = $('#editForm');

  /* ---------- Мелочи ---------- */
  let toastTimer;
  function toast(text, ms = 3200) {
    const t = $('#toast');
    t.textContent = text;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
  }
  function plural(n) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return 'раскидка';
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return 'раскидки';
    return 'раскидок';
  }
  function typeInfo(t) { return TYPES[t] || TYPES.smoke; }
  function matchesFilters(l) {
    if (state.type !== 'all' && l.type !== state.type) return false;
    if (state.side === 'T' && l.side === 'CT') return false;
    if (state.side === 'CT' && l.side === 'T') return false;
    return true;
  }

  /* ---------- Видео ---------- */
  function videoHTML(src) {
    if (!src) return '<div class="video-empty">Видео пока не добавлено</div>';
    const yt = src.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/);
    if (yt) {
      return `<iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1"
        title="Видео раскидки" loading="lazy" allowfullscreen
        allow="accelerometer; autoplay; encrypted-media; picture-in-picture"></iframe>`;
    }
    const url = sessionFiles.get(src) || src;
    return `<video src="${esc(url)}" controls muted loop playsinline autoplay></video>`;
  }

  /* ---------- Роутер (#/карта/раскидка) ---------- */
  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    const map = DATA.maps.find((m) => m.id === parts[0]);
    if (!map) return showHome();
    showMap(map, parts[1]);
  }
  function go(mapId, lineupId) {
    location.hash = '#/' + mapId + (lineupId ? '/' + lineupId : '');
  }

  /* ---------- Экран 1 ---------- */
  function showHome() {
    state.map = null;
    state.selected = null;
    viewMap.classList.add('hidden');
    viewHome.classList.remove('hidden');
    const counts = {};
    allLineups().forEach((l) => { counts[l.map] = (counts[l.map] || 0) + 1; });
    mapGrid.innerHTML = DATA.maps.map((m) => {
      const n = counts[m.id] || 0;
      return `<a class="map-card" href="#/${esc(m.id)}">
        <div class="thumb">
          <span class="thumb-letter">${esc(m.name.charAt(0))}</span>
          <img src="${esc(m.radar)}" alt="" loading="lazy" onerror="this.remove()">
        </div>
        <div class="meta"><h3>${esc(m.name)}</h3><p>${n} ${plural(n)}</p></div>
      </a>`;
    }).join('');
    window.scrollTo(0, 0);
  }

  /* ---------- Экран 2 ---------- */
  let shownMapId = null;
  function showMap(map, lineupId) {
    const changedMap = shownMapId !== map.id;
    state.map = map;
    shownMapId = map.id;
    viewHome.classList.add('hidden');
    viewMap.classList.remove('hidden');
    $('#mapTitle').textContent = map.name;

    if (changedMap) {
      radar.classList.remove('no-radar');
      radarImg.onerror = () => radar.classList.add('no-radar');
      radarImg.onload = () => radar.classList.remove('no-radar');
      radarImg.src = map.radar;
      radarNote.innerHTML = `<div>Нет картинки радара.<br>Положи файл <code>${esc(map.radar)}</code> в репозиторий.</div>`;
      state.type = 'all';
      state.side = 'all';
    }

    const l = lineupId ? allLineups().find((x) => x.id === lineupId && x.map === map.id) : null;
    state.selected = l ? l.id : null;
    if (l && !matchesFilters(l)) { state.type = 'all'; state.side = 'all'; }

    renderFilters();
    renderPoints();
    renderWindow();
    renderAdminNote();
    if (l && changedMapOrMobile()) winEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (changedMap && !l) window.scrollTo(0, 0);
  }
  function changedMapOrMobile() { return window.matchMedia('(max-width: 900px)').matches; }

  function renderFilters() {
    const types = [['all', 'Все', null], ...Object.entries(TYPES).map(([k, v]) => [k, v.label, k])];
    $('#typeFilters').innerHTML = types.map(([k, label, dot]) =>
      `<button type="button" class="chip ${state.type === k ? 'on' : ''}" data-type="${k}">
        ${dot ? `<span class="dot" style="--c:var(--${dot})"></span>` : ''}${esc(label)}</button>`).join('');
    const sides = [['all', 'Обе стороны'], ['T', 'Т'], ['CT', 'КТ']];
    $('#sideFilters').innerHTML = sides.map(([k, label]) =>
      `<button type="button" class="chip ${state.side === k ? 'on' : ''}" data-side="${k}">${esc(label)}</button>`).join('');
  }

  function renderPoints() {
    if (!state.map) return;
    const list = allLineups().filter((l) => l.map === state.map.id && matchesFilters(l));
    let html = list.map((l) =>
      `<button type="button" class="pt ${l.id === state.selected ? 'sel' : ''}" data-type="${esc(l.type)}"
        data-id="${esc(l.id)}" style="left:${+l.x}%;top:${+l.y}%"
        title="${esc(l.name)}" aria-label="${esc(l.name)}"></button>`).join('');

    // линия «откуда → куда» для выбранной раскидки
    const sel = allLineups().find((l) => l.id === state.selected);
    linesEl.innerHTML = '';
    if (sel && sel.from && !placing) {
      html += `<div class="from-marker" style="left:${+sel.from.x}%;top:${+sel.from.y}%" title="Откуда бросать"></div>`;
      linesEl.innerHTML = `<line x1="${+sel.from.x}" y1="${+sel.from.y}" x2="${+sel.x}" y2="${+sel.y}"></line>`;
    }
    // «призрак» новой точки, пока выбираем место на карте
    if (placing && draft) {
      if (draft.x != null) html += `<span class="pt ghost" data-type="${esc(draft.type)}" style="left:${+draft.x}%;top:${+draft.y}%"></span>`;
      if (draft.from) html += `<div class="from-marker" style="left:${+draft.from.x}%;top:${+draft.from.y}%"></div>`;
    }
    pointsEl.innerHTML = html;
  }

  function row(label, text) {
    return `<div class="row"><dt>${esc(label)}</dt><dd>${esc(text)}</dd></div>`;
  }
  function renderWindow() {
    const l = allLineups().find((x) => x.id === state.selected);
    if (!l) {
      winEl.innerHTML = `<div class="empty"><div class="empty-mark"></div>
        <h3>Выбери точку на карте</h3>
        <p>Нажми на кружок — покажу видео и подскажу, что нажимать.</p></div>`;
      return;
    }
    const keys = (l.keys || []).map((k) => `<kbd>${esc(k)}</kbd>`).join('<span class="plus">+</span>');
    winEl.innerHTML = `
      <div class="win-head">
        <div>
          <span class="badge t-${esc(l.type)}">${esc(typeInfo(l.type).label)}</span><span class="badge">${esc(SIDES[l.side] || SIDES.any)}</span>
          <h2>${esc(l.name)}</h2>
        </div>
        <button type="button" class="icon-btn" data-act="close" aria-label="Закрыть">✕</button>
      </div>
      <div class="video">${videoHTML(l.video)}</div>
      <dl class="info">
        ${l.stand ? row('Где стоять', l.stand) : ''}
        ${l.aim ? row('Куда целиться', l.aim) : ''}
        ${keys ? `<div class="row"><dt>Что нажимать</dt><dd class="keys">${keys}</dd></div>` : ''}
        ${l.note ? row('Заметка', l.note) : ''}
      </dl>
      <div class="win-actions admin-only">
        <button type="button" class="chip" data-act="edit">Изменить</button>
        <button type="button" class="chip danger" data-act="delete">Удалить</button>
      </div>
      <button type="button" class="share" data-act="copy">Скопировать ссылку на раскидку</button>`;
  }

  function renderAdminNote() {
    const n = pendingCount();
    $('#adminNote').textContent = n
      ? `Изменений, которых ещё нет у друзей: ${n}. Нажми «Выгрузить для друзей».`
      : 'Кликни «+ Добавить раскидку», потом по карте.';
  }

  /* ---------- Клики ---------- */
  $('#typeFilters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-type]'); if (!b) return;
    state.type = b.dataset.type; renderFilters(); renderPoints();
  });
  $('#sideFilters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-side]'); if (!b) return;
    state.side = b.dataset.side; renderFilters(); renderPoints();
  });

  pointsEl.addEventListener('click', (e) => {
    const b = e.target.closest('.pt'); if (!b || placing) return;
    go(state.map.id, b.dataset.id === state.selected ? null : b.dataset.id);
  });

  winEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const l = allLineups().find((x) => x.id === state.selected);
    if (b.dataset.act === 'close') go(state.map.id);
    if (b.dataset.act === 'copy') {
      navigator.clipboard?.writeText(location.href).then(
        () => toast('Ссылка скопирована'), () => toast('Скопируй ссылку из адресной строки'));
    }
    if (l && b.dataset.act === 'edit') openEditor({ ...l, from: l.from ? { ...l.from } : null, keys: [...(l.keys || [])] }, false);
    if (l && b.dataset.act === 'delete') removeLineup(l);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (placing) { cancelPlacing(); return; }
    if (!dialog.open && state.selected && state.map) go(state.map.id);
  });

  /* ---------- Редактор ---------- */
  function setAdmin(on) {
    state.admin = on;
    document.body.classList.toggle('admin', on);
    localStorage.setItem(LS_ADMIN, on ? '1' : '0');
    $('#adminToggle').textContent = on ? 'Редактор: вкл' : 'Редактор';
  }
  $('#adminToggle').addEventListener('click', () => setAdmin(!state.admin));

  // заполняем выпадающие списки
  form.elements.type.innerHTML = Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
  form.elements.side.innerHTML = Object.entries(SIDES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('#keyPicker').innerHTML = KEYS.map((k) => `<button type="button" class="chip" data-key="${esc(k)}">${esc(k)}</button>`).join('');

  $('#addBtn').addEventListener('click', () => {
    if (!state.map) return;
    draft = { id: 'l' + Date.now().toString(36), map: state.map.id, name: '', type: 'smoke', side: 'T',
      x: null, y: null, from: null, video: '', stand: '', aim: '', keys: [], note: '' };
    draft._new = true;
    startPlacing('target');
  });

  function openEditor(d, fresh = true) {
    draft = d;
    if (fresh) draft._new = draft._new ?? false;
    $('#editTitle').textContent = draft._new ? 'Новая раскидка' : 'Изменить раскидку';
    form.elements.name.value = draft.name || '';
    form.elements.type.value = draft.type;
    form.elements.side.value = draft.side;
    form.elements.stand.value = draft.stand || '';
    form.elements.aim.value = draft.aim || '';
    form.elements.video.value = draft.video || '';
    form.elements.note.value = draft.note || '';
    renderKeys();
    renderCoordInfo();
    if (!dialog.open) dialog.showModal();
  }
  function readForm() {
    draft.name = form.elements.name.value.trim();
    draft.type = form.elements.type.value;
    draft.side = form.elements.side.value;
    draft.stand = form.elements.stand.value.trim();
    draft.aim = form.elements.aim.value.trim();
    draft.video = form.elements.video.value.trim();
    draft.note = form.elements.note.value.trim();
  }
  function renderKeys() {
    document.querySelectorAll('#keyPicker [data-key]').forEach((b) =>
      b.classList.toggle('on', draft.keys.includes(b.dataset.key)));
    $('#keySeq').innerHTML = draft.keys.length
      ? draft.keys.map((k) => `<kbd>${esc(k)}</kbd>`).join('<span class="plus">+</span>')
      : 'Ничего не выбрано — блок «Что нажимать» не покажется.';
  }
  function renderCoordInfo() {
    const t = draft.x != null ? `Точка: ${draft.x}% / ${draft.y}%` : 'Точка на карте не выбрана';
    const f = draft.from ? `, откуда бросать: ${draft.from.x}% / ${draft.from.y}%` : '';
    $('#coordInfo').textContent = t + f;
  }

  $('#keyPicker').addEventListener('click', (e) => {
    const b = e.target.closest('[data-key]'); if (!b) return;
    const k = b.dataset.key;
    draft.keys = draft.keys.includes(k) ? draft.keys.filter((x) => x !== k) : [...draft.keys, k];
    renderKeys();
  });

  dialog.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'cancel') { dialog.close(); draft = null; }
    if (act === 'pickTarget') { readForm(); startPlacing('target'); }
    if (act === 'pickFrom') { readForm(); startPlacing('from'); }
    if (act === 'clearFrom') { draft.from = null; renderCoordInfo(); }
  });
  dialog.addEventListener('cancel', () => { draft = null; }); // Esc внутри окна

  $('#videoFile').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    const path = 'videos/' + f.name;
    sessionFiles.set(path, URL.createObjectURL(f));
    form.elements.video.value = path;
    toast(`Положи файл «${f.name}» в папку videos в репозитории, иначе друзья его не увидят`, 6000);
    e.target.value = '';
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    readForm();
    if (!draft.name) return form.elements.name.focus();
    if (draft.x == null) return toast('Сначала выбери точку на карте');
    const out = { ...draft }; delete out._new;
    if (!out.from) delete out.from;
    overlay.upsert[out.id] = out;
    overlay.removed = overlay.removed.filter((id) => id !== out.id);
    saveOverlay();
    dialog.close();
    draft = null;
    toast('Сохранено у тебя. Чтобы увидели друзья — «Выгрузить для друзей».', 5000);
    renderAdminNote();
    if (location.hash === `#/${out.map}/${out.id}`) { renderPoints(); renderWindow(); }
    else go(out.map, out.id);
  });

  function removeLineup(l) {
    if (!confirm(`Удалить «${l.name}»?`)) return;
    delete overlay.upsert[l.id];
    if (DATA.lineups.some((x) => x.id === l.id) && !overlay.removed.includes(l.id)) overlay.removed.push(l.id);
    saveOverlay();
    toast('Удалено. Не забудь «Выгрузить для друзей».');
    go(l.map);
    renderPoints(); renderWindow(); renderAdminNote();
  }

  /* ---------- Выбор места на карте ---------- */
  function startPlacing(kind) {
    placing = kind;
    if (dialog.open) dialog.close();
    document.body.classList.add('placing');
    const b = $('#banner');
    b.textContent = kind === 'target'
      ? 'Кликни по карте — куда падает граната (Esc — отмена)'
      : 'Кликни по карте — откуда бросать (Esc — отмена)';
    b.classList.remove('hidden');
    renderPoints();
  }
  function stopPlacing() {
    placing = null;
    document.body.classList.remove('placing');
    $('#banner').classList.add('hidden');
  }
  function cancelPlacing() {
    stopPlacing();
    if (draft && draft.x != null) openEditor(draft); // вернуться в окно, если точка уже есть
    else draft = null;
    renderPoints();
  }
  radar.addEventListener('click', (e) => {
    if (!placing || !draft) return;
    const r = radar.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100));
    const pt = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    if (placing === 'target') { draft.x = pt.x; draft.y = pt.y; }
    else draft.from = pt;
    stopPlacing();
    renderPoints();
    openEditor(draft);
  });

  /* ---------- Выгрузка и сброс ---------- */
  $('#exportBtn').addEventListener('click', () => {
    const out = { maps: DATA.maps, lineups: allLineups() };
    const text = '// Данные сайта. Выгружено из редактора.\n'
      + '// x и y — положение точки на радаре в процентах, from — откуда бросать.\n'
      + 'window.LINEUPS_DATA = ' + JSON.stringify(out, null, 2) + ';\n';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
    a.download = 'lineups.js';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Файл lineups.js скачан. Замени им data/lineups.js в репозитории.', 6000);
  });
  $('#resetBtn').addEventListener('click', () => {
    if (!pendingCount()) return toast('Своих правок нет');
    if (!confirm('Сбросить правки в этом браузере? Выгруженные в репозиторий раскидки останутся.')) return;
    overlay = { upsert: {}, removed: [] };
    saveOverlay();
    route(); renderAdminNote();
  });

  /* ---------- Старт ---------- */
  setAdmin(state.admin);
  window.addEventListener('hashchange', route);
  route();
})();
