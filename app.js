
import { auth, db } from './firebase-config.js';

import {
  signInWithEmailAndPassword,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';

import {
  ref,
  get,
  set,
  onValue,
  onDisconnect,
  runTransaction
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';

const $ = s => document.querySelector(s);
const cid = 'u' + Math.random().toString(36).slice(2, 11);

let who = localStorage.fjwho || '';
let dbReady = false;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[c]));

const getPath = (o, p) =>
  p.split('/').reduce((a, k) => a?.[k], o) ?? null;

const store = {
  on(path, callback) {
    return onValue(ref(db, path), snapshot => callback(snapshot.val()));
  },

  async set(path, value) {
    if (!dbReady) return;
    try {
      await set(ref(db, path), value);
    } catch (error) {
      console.error(error);
      $('#status').textContent = 'Save failed';
    }
  }
};

/* LOGIN */

$('#pw').addEventListener('submit', async e => {
  e.preventDefault();

  const email = $('#email').value.trim();
  const password = $('#pwin').value;

  $('#pwerr').textContent = 'Signing in...';

  try {
    await signInWithEmailAndPassword(auth, email, password);
    $('#pwerr').textContent = '';
  } catch (error) {
    console.error(error);
    $('#pwerr').textContent =
      'Login failed. Check your email and password.';
  }
});

document.querySelectorAll('#who button').forEach(button => {
  button.addEventListener('click', () => {
    who = button.dataset.w;
    localStorage.fjwho = who;
    $('#who').hidden = true;
    $('#app').hidden = false;
    start();
  });
});

onAuthStateChanged(auth, async user => {
  if (user) {
    $('#pw').hidden = true;
    $('#gate').hidden = false;

    if (who === 'Froggy' || who === 'Jumper') {
      $('#who').hidden = true;
      $('#app').hidden = false;
      start();
    } else {
      $('#who').hidden = false;
      $('#pwerr').textContent = '';
    }
  } else {
    dbReady = false;
    $('#app').hidden = true;
    $('#gate').hidden = false;
    $('#pw').hidden = false;
    $('#who').hidden = true;
  }
});

/* THEME */

const setTheme = theme => {
  document.documentElement.dataset.theme = theme;
  localStorage.fjtheme = theme;
  $('#theme').textContent = theme === 'dark' ? 'Light' : 'Dark';
};

setTheme(
  localStorage.fjtheme ||
  (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')
);

const flip = () => setTheme(
  document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
);

/* EDITOR */

let started = false;

async function start() {
  if (started) return;
  started = true;

  const paper = $('#paper');

  let tabs = {};
  let cur = null;
  let comments = {};
  let people = {};
  let dirty = false;
  let timer;
  let px = 18;
  let menuTab = null;
  let typing = 0;
  let saving = false;

  const status = message => $('#status').textContent = message;

  const sorted = () =>
    Object.entries(tabs || {}).sort((a, b) => (a[1].o || 0) - (b[1].o || 0));

  const closeMenus = () =>
    document.querySelectorAll('.menu').forEach(m => m.classList.remove('open'));

  document.execCommand('styleWithCSS', false, true);
  document.execCommand('defaultParagraphSeparator', false, 'p');

  /* TOOLBAR */

  const fonts = [
    'Arial', 'Patrick Hand', 'Fredoka',
    'Quicksand', 'Caveat', 'Lora', 'Space Mono'
  ];

  $('#m-font').innerHTML = fonts.map(f =>
    `<button data-f="${f}" style="font-family:'${f}'">${f}</button>`
  ).join('');

  $('#m-style').innerHTML = [
    ['p', 'Normal text'],
    ['h1', 'Title'],
    ['h2', 'Heading'],
    ['h3', 'Subheading']
  ].map(s => `<button data-s="${s[0]}">${s[1]}</button>`).join('');

  $('#m-color').innerHTML = [
    '#292638', '#7668b5', '#df617d',
    '#d9822b', '#3f8f6b', '#2f6fb0',
    '#888888', '#f3effa'
  ].map(c => `<button data-fc="${c}" style="background:${c}"></button>`).join('');

  $('#m-hi').innerHTML = [
    '#ffe9a8', '#f9c6e0', '#cfc8f5',
    '#c8ecd9', '#bfe0f5', 'transparent'
  ].map(c => `<button data-hc="${c}" style="background:${c}"></button>`).join('');

  const fixSize = () => {
    paper.querySelectorAll('font[size="7"]').forEach(f => {
      const span = document.createElement('span');
      span.style.fontSize = px + 'px';
      span.append(...f.childNodes);
      f.replaceWith(span);
    });
  };

  const run = (command, value) => {
    paper.focus();
    document.execCommand(command, false, value);
    if (command === 'fontSize') fixSize();
    paper.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const setSize = n => {
    px = Math.max(8, Math.min(72, n));
    $('#size').value = px;
    run('fontSize', 7);
  };

  const askComment = () => {
    const selection = getSelection();

    if (!selection.rangeCount || selection.isCollapsed ||
        !paper.contains(selection.anchorNode)) {
      alert('Select some text first.');
      return;
    }

    window.savedRange = selection.getRangeAt(0).cloneRange();
    $('#cm').hidden = false;
    $('#cbox').hidden = false;
    $('#ctext').focus();
  };

  const actions = {
    newtab: () => newTab(),
    print: () => window.print(),
    theme: flip,
    smaller: () => setSize(px - 1),
    bigger: () => setSize(px + 1),
    comment: askComment,
    link: () => {
      const url = prompt('Paste a link');
      if (url) run('createLink', url);
    }
  };

  for (const selector of ['#top', '#bar']) {
    $(selector).onmousedown = e => {
      if (!e.target.closest('input')) e.preventDefault();
    };
  }

  const onTool = e => {
    const button = e.target.closest('button');
    if (!button) return;

    const d = button.dataset;

    if (d.dd) {
      const menu = $('#' + d.dd);
      const open = menu.classList.contains('open');
      closeMenus();
      menu.classList.toggle('open', !open);
      return;
    }

    closeMenus();

    if (d.act && actions[d.act]) actions[d.act]();
    if (d.c) run(d.c);

    if (d.f) {
      run('fontName', d.f);
      $('#b-font').textContent = d.f;
    }

    if (d.s) {
      run('formatBlock', d.s);
      $('#b-style').textContent = button.textContent;
      renderOutline();
    }

    if (d.fc) {
      run('foreColor', d.fc);
      $('#cu').style.color = d.fc;
    }

    if (d.hc) run('hiliteColor', d.hc);
  };

  $('#top').onclick = onTool;
  $('#bar').onclick = onTool;
  $('#size').onchange = e => setSize(+e.target.value || px);

  document.addEventListener('click', e => {
    if (!e.target.closest('.dd,#tl')) closeMenus();
  });

  document.addEventListener('selectionchange', () => {
    const selection = getSelection();

    if (selection.rangeCount && paper.contains(selection.anchorNode)) {
      const el = selection.anchorNode.nodeType === 1
        ? selection.anchorNode
        : selection.anchorNode.parentElement;

      px = Math.round(parseFloat(getComputedStyle(el).fontSize)) || 18;
      $('#size').value = px;
    }
  });

  /* DOCUMENT TITLE */

  store.on('title', value => {
    if (document.activeElement !== $('#dtitle')) {
      $('#dtitle').value = value || '';
    }
  });

  $('#dtitle').oninput = e => {
    clearTimeout(window.titleTimer);
    window.titleTimer = setTimeout(
      () => store.set('title', e.target.value),
      400
    );
  };

  /* TABS */

  function renderTabs() {
    $('#tl').innerHTML = '';

    sorted().forEach(([id, tab]) => {
      const li = document.createElement('li');
      li.draggable = true;
      li.className = id === cur ? 'on' : '';

      const here = Object.values(people).some(p => p.tab === id);

      li.innerHTML =
        `<i class="ic"></i>
         <span>${esc(tab.title)}</span>
         ${here ? '<i class="dot" title="Someone is here"></i>' : ''}
         <button class="k">&#8942;</button>`;

      li.onclick = e => {
        if (e.target.className === 'k') {
          const rect = e.target.getBoundingClientRect();
          const menu = $('#tmenu');

          menuTab = id;
          closeMenus();
          menu.style.left = rect.left + 'px';
          menu.style.top = rect.bottom + 'px';
          menu.classList.add('open');
          e.stopPropagation();
          return;
        }

        open(id);
      };

      li.ondragstart = e => e.dataTransfer.setData('t', id);
      li.ondragover = e => e.preventDefault();

      li.ondrop = e => {
        e.preventDefault();

        const from = e.dataTransfer.getData('t');
        if (!from || from === id) return;

        const ids = sorted().map(x => x[0]).filter(x => x !== from);
        ids.splice(ids.indexOf(id), 0, from);

        ids.forEach((x, i) => store.set(`tabs/${x}/o`, i));
      };

      $('#tl').appendChild(li);
    });
  }

  $('#tmenu').onclick = e => {
    const action = e.target.dataset.t;
    const id = menuTab;

    closeMenus();

    if (!action || !tabs[id]) return;

    if (action === 'rename') {
      const name = prompt('Rename tab', tabs[id].title);
      if (name) store.set(`tabs/${id}/title`, name);
    }

    if (action === 'delete') {
      if (sorted().length <= 1) {
        alert('You need at least one tab.');
        return;
      }

      if (confirm('Delete this tab for both of you?')) {
        if (cur === id) {
          const next = sorted().find(x => x[0] !== id)?.[0];
          if (next) open(next);
        }

        store.set(`tabs/${id}`, null);
        store.set(`comments/${id}`, null);
      }
    }
  };

  function open(id) {
    if (!tabs[id]) return;

    if (dirty) save();

    cur = id;
    paper.innerHTML = tabs[id].html || '';
    dirty = false;

    renderTabs();
    renderComments();
    renderOutline();
    beat();
  }

  async function newTab() {
    const id = 't' + Date.now().toString(36);

    await store.set(`tabs/${id}`, {
      title: 'Untitled',
      o: Date.now(),
      html: ''
    });

    open(id);
  }

  $('#addt').onclick = newTab;

  function renderOutline() {
    const headings = [...paper.querySelectorAll('h1,h2,h3')]
      .filter(h => h.textContent.trim());

    $('#outline').innerHTML = headings.length
      ? ''
      : '<em>Headings you add to the document will appear here.</em>';

    headings.forEach(h => {
      const button = document.createElement('button');
      button.textContent = h.textContent;
      button.style.paddingLeft = (6 + (h.tagName[1] - 1) * 12) + 'px';

      button.onclick = () => h.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });

      $('#outline').appendChild(button);
    });
  }

  function applyRemote(html) {
    const selection = getSelection();
    let offset = null;

    if (selection.rangeCount && paper.contains(selection.anchorNode)) {
      const range = document.createRange();
      range.selectNodeContents(paper);
      range.setEnd(selection.anchorNode, selection.anchorOffset);
      offset = range.toString().length;
    }

    paper.innerHTML = html || '';
    renderComments();

    if (offset !== null) {
      const walker = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT);
      let node;

      while (node = walker.nextNode()) {
        if (offset <= node.length) {
          selection.collapse(node, offset);
          return;
        }
        offset -= node.length;
      }
    }
  }

  /* INITIAL CLOUD DATA AND SAFE MIGRATION */

  const localData = JSON.parse(localStorage.fjdata || '{}');

  try {
    await runTransaction(ref(db, 'tabs'), current => {
      if (current) return;
      return localData.tabs || {
        t0: { title: 'Untitled', o: 0, html: '' }
      };
    });

    const remoteTitle = await get(ref(db, 'title'));
    if (!remoteTitle.exists() && localData.title) {
      await set(ref(db, 'title'), localData.title);
    }

    const remoteComments = await get(ref(db, 'comments'));
    if (!remoteComments.exists() && localData.comments) {
      await set(ref(db, 'comments'), localData.comments);
    }

    dbReady = true;
    status('Connected');
  } catch (error) {
    console.error(error);
    status('Connection failed');
    alert('Could not connect to Firebase. Check your database rules and configuration.');
    return;
  }

  /* LIVE DOCUMENT SYNC */

  store.on('tabs', value => {
    tabs = value || {};

    if (!tabs[cur]) cur = sorted()[0]?.[0];

    if (cur && !paper.dataset.ready) {
      paper.dataset.ready = '1';
      paper.innerHTML = tabs[cur].html || '';
    } else if (
      cur &&
      !dirty &&
      !saving &&
      paper.innerHTML !== tabs[cur].html
    ) {
      applyRemote(tabs[cur].html);
    }

    renderTabs();
    renderOutline();
  });

  /* AUTOSAVE */

  async function save() {
    clearTimeout(timer);

    if (!cur || !dirty) return;

    dirty = false;
    saving = true;
    status('Saving...');

    try {
      await store.set(`tabs/${cur}/html`, paper.innerHTML);
      status('Saved');
    } catch (error) {
      dirty = true;
      status('Save failed');
    } finally {
      saving = false;
    }
  }

  paper.addEventListener('input', () => {
    fixSize();
    dirty = true;
    status('Saving...');

    clearTimeout(timer);
    timer = setTimeout(save, 700);

    renderOutline();
    beat(true);
  });

  window.addEventListener('beforeunload', () => {
    if (dirty) {
      set(ref(db, `tabs/${cur}/html`), paper.innerHTML);
    }
  });

  /* COMMENTS */

  $('#cpost').onclick = async () => {
    const text = $('#ctext').value.trim();
    const range = window.savedRange;

    if (!text || !range) return;

    const id = 'c' + Date.now().toString(36);
    const span = document.createElement('span');

    span.className = 'cmk';
    span.dataset.c = id;

    try {
      range.surroundContents(span);
    } catch {
      span.appendChild(range.extractContents());
      range.insertNode(span);
    }

    await store.set(`comments/${cur}/${id}`, {
      by: who,
      text,
      at: Date.now()
    });

    $('#ctext').value = '';
    $('#cbox').hidden = true;
    save();
  };

  store.on('comments', value => {
    comments = value || {};
    renderComments();
  });

  function renderComments() {
    $('#cl').innerHTML = '';

    let count = 0;

    Object.entries(comments[cur] || {}).forEach(([id, comment]) => {
      if (!paper.querySelector(`[data-c="${id}"]`)) return;

      count++;

      const card = document.createElement('div');
      card.className = 'card';

      card.innerHTML =
        `<b>${esc(comment.by)}</b><br>
         ${esc(comment.text)}<br>
         <button type="button">Resolve</button>`;

      card.onclick = async e => {
        const span = paper.querySelector(`[data-c="${id}"]`);

        if (!span) return;

        if (e.target.tagName === 'BUTTON') {
          span.replaceWith(...span.childNodes);
          await store.set(`comments/${cur}/${id}`, null);
          save();
          return;
        }

        span.scrollIntoView({ block: 'center', behavior: 'smooth' });
        span.classList.add('fl');
        setTimeout(() => span.classList.remove('fl'), 1200);
      };

      $('#cl').appendChild(card);
    });

    $('#cm').hidden = !(count || !$('#cbox').hidden);
  }

  /* PRESENCE */

  function beat(isTyping = false) {
    if (isTyping) typing = Date.now();

    if (!dbReady) return;

    set(ref(db, `presence/${cid}`), {
      name: who,
      tab: cur,
      t: Date.now(),
      ty: typing
    }).catch(console.error);
  }

  await onDisconnect(ref(db, `presence/${cid}`)).remove();

  store.on('presence', value => {
    people = {};

    Object.entries(value || {}).forEach(([key, person]) => {
      if (key !== cid && Date.now() - person.t < 45000) {
        people[key] = person;
      }
    });

    showHere();
  });

  function showHere() {
    const others = Object.values(people);

    $('#here').textContent = others.length
      ? others.map(p =>
          `${p.name} is ${
            Date.now() - p.ty < 4000 ? 'editing' : 'here'
          }${tabs[p.tab] ? ' in ' + tabs[p.tab].title : ''}`
        ).join(', ')
      : 'Only you are here';

    renderTabs();
  }

  beat();

  setInterval(() => {
    beat();
    showHere();
  }, 15000);
}
