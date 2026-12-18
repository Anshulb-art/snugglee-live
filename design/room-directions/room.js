'use strict';
// A single local fixture for all three art treatments. Seat 1 belongs
// to the host. Guest mic numbers in the interface start at one.
const info = {
  moon: {
    title: 'Jade Pavilion',
    segment: 'A',
    host: 'Host',
    place: 'Lotus cushion',
    frame: 'Twin koi',
  },
  radio: { title: 'Peach FM', segment: 'B', host: 'Host', place: 'Studio sofa', frame: 'Hi-fi' },
  drift: { title: 'Slipstream', segment: 'C', host: 'Host', place: 'Race seat', frame: 'Finish line' },
};
const members = ['Mira', 'Noah', 'Zoya', 'Akshara', 'Aditya', 'Riya', 'Noor', 'Jon', 'You'];
const audience = [6, 7];
const initial = [0, 1, null, 2, 3, 4, null, 5, null];
const games = { pool: '8-Ball Pool', ludo: 'Ludo', chess: 'Chess', carrom: 'Carrom' };
const symbols = [
  'mic',
  'games',
  'gift',
  'heart',
  'bag',
  'crown',
  'coin',
  'gem',
  'settings',
  'inbox',
  'compass',
  'headphones',
  'chair',
  'lock',
  'hero',
  'frame',
];
const roomData = {
  clock: 0,
  seats: [...initial],
  muted: true,
  hearts: 96,
  game: 'pool',
  invited: null,
  chats: [
    [2, 'Mira, one more song?'],
    [0, 'Only if you sing with me!'],
  ],
  notices: [],
};
const roots = {},
  timers = {},
  reduce = matchMedia('(prefers-reduced-motion: reduce)');
let selected = 'radio',
  focusBefore = null;
const el = (s, root = document) => root.querySelector(s);
const each = (s, fn, root = document) => root.querySelectorAll(s).forEach(fn);
const safe = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  );
function btn(act, body, cls = '', label = '', more = '') {
  return `<button type="button" class="${cls}" data-act="${act}" ${label ? 'aria-label="' + safe(label) + '"' : ''} ${more}>${body}</button>`;
}
function icon(key, extra = '') {
  const index = symbols.indexOf(key);
  return `<i class="art i-${key} ${extra}" style="background-position:${((index % 4) * 100) / 3}% ${(Math.floor(index / 4) * 100) / 3}%" aria-hidden="true"></i>`;
}
function portrait(p) {
  return `<i class="portrait" aria-hidden="true" style="background-position:${(p % 3) * 50}% ${Math.floor(p / 3) * 50}%"></i>`;
}
// Navigation glyphs are drawn to share the same stroke terminals at small sizes.
function line(k, n = 20) {
  const paths = {
    down: 'M4 8.5 Q4 8 5 9 L11 14.5 Q12 15.4 13 14.5 L20 8.5',
    right: 'M9 5 L15 11 Q16 12 15 13 L9 19',
    x: 'M5 5L19 19 M5 19L19 5',
    plus: 'M12 5V19M5 12H19',
    check: 'M4 13L9 18L20 6',
    arrow: 'M4 12H20M13 5L20 12L13 19',
    mute: 'M9 5V4Q9 1.8 12 1.8T15 5V11M9 10V11A3 3 0 0 0 13 14M5 10V11A7 7 0 0 0 16 17M19 11V12M12 18V22M9 22H15M3 3L21 21',
    send: 'M3 11L20 4Q21 3.5 20.5 5L14 21L11 14Z M11 14L16.5 8.5',
    more: 'M5 11.5v1M12 11.5v1M19 11.5v1',
    home: 'M2 11L12 3L22 11 M5 10V20H10V14H14V20H19V10',
    people:
      'M7.5 11A4 4 0 1 1 7.5 3A4 4 0 1 1 7.5 11 M1.5 20C1.5 11.5 14 11.5 14 20 M15 4A4 4 0 0 1 15 11M17 14Q22 15 22 20',
    chat: 'M3 11C3 1 21 1 21 11C21 17 16 20 9 18L4 21L5.5 16Q3 14 3 11 M9 10H15 M9 13H12',
  };
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="${k === 'more' ? 3.4 : 2.1}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
}
function meters(count, cls = '') {
  return `<span class="meter ${cls}" aria-hidden="true">${Array.from({ length: count }, (_, i) => `<i style="--step:${i};--length:${[0.32, 0.68, 0.41, 0.92, 0.6, 0.35, 0.76, 0.53, 0.61, 0.27, 0.15][i % 11]}"></i>`).join('')}</span>`;
}
function header(t) {
  const stamp = t === 'radio' ? 'FM' : t === 'moon' ? '' : '01';
  return `<header class="roomHead">
  ${btn('menu', line('down', 22), 'navDown', 'Room navigation')}
  ${btn('profile', `<span class="station">${stamp || line('home', 17)}</span><span class="titleText"><strong>Lantern Room</strong><small>ID 81025 <em>·</em> EN</small></span>`, 'identity', 'Open Lantern Room profile')}
  ${btn(
    'people',
    `<span class="faces">${audience
      .slice(0, 2)
      .map((p) => portrait(p))
      .join('')}</span><b>9</b>`,
    'listeners',
    '9 members in the room',
  )}
  ${btn('menu', line('more', 24), 'menu', 'More room options')}
 </header>`;
}
function ornament(t) {
  if (t === 'moon')
    return `<svg class="scrollwork" viewBox="0 0 366 64" fill="none" aria-hidden="true"><defs><linearGradient id="warm" x1="0" x2="1"><stop stop-color="#fbb758" stop-opacity="0"/><stop offset=".7" stop-color="#ffd791"/><stop offset="1" stop-color="#ffeac4"/></linearGradient><g id="cloud"><path d="M5 34H96 Q113 34 117 44T139 51M123 49Q115 45 102 48Q94 50 91 45Q87 37 96 37Q100 38 98 42" stroke="url(#warm)"/><path d="M104 34Q115 29 107 24Q101 20 98 25Q96 29 101 29" stroke="#fdd592"/><path d="M109 35Q115 32 119 23Q118 36 109 35M124 44Q133 39 138 43Q130 48 124 44" fill="#fac87f"/></g></defs><use href="#cloud"/><use href="#cloud" transform="translate(366 0) scale(-1 1)"/></svg>`;
  if (t === 'drift')
    return `<svg aria-hidden="true" class="rails" viewBox="0 0 366 74" fill="none"><g id="wing"><path d="M2 12H100L141 57H51L24 40H5" stroke="#7ab4ff" stroke-width="1"/><path d="M9 17H98L111 31H24Z" fill="#5192ff" opacity=".29"/><path d="M63 51h24m4 0h8m5 0h4" stroke="#c6ff32" stroke-width="3"/></g><use href="#wing" transform="translate(366 0) scale(-1 1)"/></svg>`;
  return `<span class="dial"><i></i><i></i><i></i><i></i></span>`;
}
// Room owners can mix a theme, a backdrop and a cosmetic. These demo credits
// live in this tab only. The real app checks each transaction on the server.
const seatLooks = {
  normal: { name: 'Normal', price: 0 },
  moon: { name: 'Lotus', price: 500 },
  radio: { name: 'Studio', price: 500 },
  drift: { name: 'Race', price: 500 },
};
const walls = { auto: 'Match theme', moon: 'Moon lake', radio: 'Sunroom', drift: 'Night drive' };
const styleState = {
  seat: 'normal',
  background: 'auto',
  credits: 1500,
  owned: new Set(['normal']),
};
let draft = null;

function vacantArt(look, locked = false) {
  if (look === 'normal')
    return `<span class="classicSeat">${locked ? icon('lock') : line('plus', 28)}</span>`;
  return `<span class="pad"></span>${icon('chair', 'skin-' + look)}<span class="flag">${locked ? icon('lock') : line('plus', 12)}</span>`;
}
function previewStyle(t, settings) {
  const r = roots[t],
    look = settings.seat;
  el('.scene', r).dataset.wall = settings.background === 'auto' ? t : settings.background;
  each(
    '.vacant',
    (item) => {
      item.dataset.look = look;
      el('.mount', item).innerHTML = vacantArt(look, item.disabled);
    },
    r,
  );
}
function credit(n) {
  return `<span class="credit">${icon('coin')}${n.toLocaleString('en-US')}</span>`;
}
function styleDetails() {
  const seats = draft.tab === 'seat',
    current = seats ? draft.seat : draft.background;
  const names = seats ? seatLooks : walls;
  const draw = (id) => {
    const chosen = current === id,
      name = seats ? (id === 'normal' ? 'Normal' : info[id].place) : names[id];
    const art = seats
      ? id === 'normal'
        ? vacantArt('normal')
        : icon('chair', 'skin-' + id)
      : `<span class="wallThumb wall-${id}"></span>`;
    const note =
      !seats || id === 'normal' ? 'Free' : styleState.owned.has(id) ? 'Owned' : credit(names[id].price);
    return btn(
      (seats ? 'seatLook:' : 'wall:') + id,
      `<span class="swatch">${art}</span><b>${name}</b><small>${note}</small>${chosen ? `<span class="chosenLook">${line('check', 15)}</span>` : ''}`,
      'lookCard',
      '',
      `aria-pressed="${chosen}"`,
    );
  };
  const tabs =
    btn('styleTab:seat', 'Seats', 'styTab', '', `aria-pressed="${seats}"`) +
    btn('styleTab:background', 'Background', 'styTab', '', `aria-pressed="${!seats}"`);
  const buy = !styleState.owned.has(draft.seat),
    price = seatLooks[draft.seat].price;
  const insufficient = buy && price > styleState.credits,
    unchanged = styleState.seat === draft.seat && styleState.background === draft.background;
  const saveLabel = insufficient
    ? 'Not enough demo coins'
    : buy
      ? `Buy ${info[draft.seat].place} · ${credit(price)}`
      : unchanged
        ? 'Done'
        : 'Apply to room';
  const note = buy
    ? 'Buy once for all themes. Joining a mic stays free.'
    : seats
      ? 'Normal seats are free. Seat designs are optional.'
      : 'Choose a background or let it follow the theme.';
  return `<div class="styTabs">${tabs}</div>
 <div class="looks ${seats ? 'seatLooks' : 'wallLooks'}">${Object.keys(names).map(draw).join('')}</div>
 <p class="styNote">${note}</p>
 ${btn(buy ? 'review' : 'saveStyle', saveLabel, 'styleSave', '', insufficient ? 'disabled' : '')}`;
}
function purchaseDetails() {
  const chosen = draft.seat,
    look = seatLooks[chosen];
  return `<section class="confirmSeat"><div class="confirmItem">${icon('chair', 'skin-' + chosen)}<div><h3>${info[chosen].place}</h3><span>One-time purchase · All themes</span></div></div>
 <div class="payLine">Seat price ${credit(look.price)}</div>
 <div class="payLine">Remaining demo coins ${credit(styleState.credits - look.price)}</div>
 <p class="styNote">Demo only. You won’t spend real money or coins.</p>
 ${btn('confirmLook', 'Confirm demo purchase', 'styleSave')}
 ${btn('editLook', 'Cancel', 'cancelLook')}</section>`;
}
function showStyle(t, refocus) {
  const r = roots[t],
    scrim = el('.scrim', r);
  const open = scrim.classList.contains('customizing');
  if (!open) {
    sheet(t, 'Room style', '');
    scrim.classList.add('customizing');
    el('.sheetbar h2', scrim).insertAdjacentHTML(
      'afterend',
      `<span class="demoBalance">${credit(styleState.credits)} demo coins</span>`,
    );
  }
  el('.sheetbar h2', scrim).textContent = draft.review ? 'Confirm' : 'Room style';
  el('.inside', scrim).innerHTML = draft.review ? purchaseDetails() : styleDetails();
  el('.inside', scrim).scrollTop = 0;
  previewStyle(t, draft);
  if (refocus) el(`button[data-act="${refocus}"]`, scrim)?.focus({ preventScroll: true });
}
function styleAction(t, k, v) {
  if (k === 'style') {
    draft = {
      room: t,
      tab: 'seat',
      seat: styleState.seat,
      background: styleState.background,
      review: false,
    };
    return showStyle(t);
  }
  if (!draft || draft.room !== t) return;
  const look = draft.seat,
    item = seatLooks[look],
    owned = styleState.owned.has(look);
  if (k === 'review' && !draft.review && !owned && item.price <= styleState.credits) {
    draft.review = true;
    return showStyle(t, 'editLook');
  }
  if (k === 'editLook') {
    draft.review = false;
    return showStyle(t, 'review');
  }
  if (k === 'saveStyle' || k === 'confirmLook') {
    if (k === 'confirmLook') {
      if (!draft.review || owned || item.price > styleState.credits) return;
      styleState.credits -= item.price;
      styleState.owned.add(look);
    } else if (!owned || draft.review) return;
    const changed = styleState.background !== draft.background || styleState.seat !== look;
    styleState.seat = look;
    styleState.background = draft.background;
    hide(t);
    for (const key of Object.keys(roots)) previewStyle(key, styleState);
    if (changed) toast(t, owned ? 'Room style applied' : info[look].place + ' unlocked and applied');
    return;
  }
  if (draft.review) return;
  if (k === 'seatLook' && Object.hasOwn(seatLooks, v)) draft.seat = v;
  else if (k === 'wall' && Object.hasOwn(walls, v)) draft.background = v;
  else if (k === 'styleTab' && ['seat', 'background'].includes(v)) draft.tab = v;
  else return;
  return showStyle(t, k + ':' + v);
}

function seat(t, index, id) {
  const host = index === 0,
    spk = id === 2 || (id === 8 && !roomData.muted);
  if (id == null) {
    const locked = index === 8;
    return btn(
      'sit:' + index,
      `<div class="mount">${vacantArt(styleState.seat, locked)}</div><b class="personName">${locked ? 'Locked · ' : ''}${index}</b>`,
      'seat vacant ' + (locked ? 'locked' : ''),
      locked ? 'Mic 8 locked' : 'Try mic ' + index,
      locked ? 'disabled' : '',
    );
  }
  const frame = host ? 'hero' : id === 1 || id === 3 ? 'frame' : null;
  const label = host ? `<span>Host</span>Mira` : members[id];
  const ring = host
    ? costume(t, id, samples[t].id, samples[t].motion)
    : frame
      ? costume(
          t,
          id,
          frameStyles.findIndex(([skin, kind]) => skin === t && kind === 'frame'),
          false,
        )
      : `<div class="medal simple">${portrait(id)}</div>`;
  return btn(
    'person:' + id,
    `<div class="mount">
  ${ring}
  ${spk ? '<span class="wave"></span>' : ''}
  ${host ? '' : `<span class="flag">${spk ? meters(5) : line('mute', 12)}</span>`}
  <span class="reactMount"></span></div><b class="personName">${label}</b>`,
    'seat ' + (host ? 'host' : '') + (spk ? ' speaking' : ''),
    members[id] + (host ? ', host' : spk ? ', speaking' : ', muted'),
  );
}
function stage(t) {
  const n = roomData.seats.filter((id) => id != null).length;
  const mic = btn(
    'people',
    icon('headphones') + `<b>${n} on mic</b>`,
    'micCount',
    'View people on mic',
  );
  const invite = btn('invite', line('send', 15) + 'Invite', 'invite');
  const host = seat(t, 0, 0);
  const extra =
    t === 'radio'
      ? `<div class="broadcast"><div class="live"><i></i>ON AIR</div>${meters(18, 'vu')}<div class="frequency">88  92  96  100  104</div></div>`
      : '';
  return `<div class="hostRow">${ornament(t)}${mic}${host}${extra}${invite}</div>
 <div class="rows">${roomData.seats
   .slice(1)
   .map((id, i) => seat(t, i + 1, id))
   .join('')}</div>`;
}
function chat() {
  return roomData.chats
    .slice(-5)
    .map(
      ([id, line]) =>
        `<div class="msg">${portrait(id)}<div><b>${members[id]}</b> ${safe(line)}</div></div>`,
    )
    .join('');
}
function rail(t) {
  return `<div class="sceneTools">
  ${btn('games', icon('games') + '<b>Games</b>' + line('right', 13), 'gameButton', 'Games')}
  ${btn('style', icon('settings') + '<b>Room style</b>', 'gameButton styleButton', 'Room style')}
  ${btn('bag', icon('bag'), 'bagButton', 'My bag')}
 </div><div class="conversation" aria-live="polite">${chat()}</div>
 <footer class="toolbar">
 <form class="word"><input aria-label="Local preview message" placeholder="Say hi…" maxlength="120" autocomplete="off">${btn('stickers', pipSVG(t, 'input', 'idle'), 'emote', 'Reactions')}<button class="sendChat" aria-label="Add local message" type="submit">${line('send')}</button></form>
 ${btn('mic', icon('mic') + (roomData.muted ? '<i class="cut"></i>' : '') + '<b>' + (roomData.muted ? 'Unmute' : 'Mute') + '</b>', 'micSwitch ' + (roomData.muted ? 'off' : 'enabled'), 'Simulate ' + (roomData.muted ? 'unmute' : 'mute'), 'aria-pressed="' + !roomData.muted + '"')}
 ${btn('love', icon('heart') + '<b>' + roomData.hearts + '</b>', 'sendHeart', 'Send a heart')}
 ${btn('gifts', icon('gift'), 'giftButton', 'Gift preview')}
 </footer>`;
}
function redraw() {
  for (const [t, r] of Object.entries(roots)) {
    const input = el('.word input', r)?.value || '';
    el('.scene', r).innerHTML = header(t) + stage(t) + rail(t);
    el('.word input', r).value = input;
    previewStyle(t, styleState);
    const c = el('.conversation', r);
    c.scrollTop = c.scrollHeight;
  }
}
function selectTheme(t) {
  selected = t;
  each('.selector button', (b) => b.setAttribute('aria-pressed', String(b.dataset.dir === t)));
  for (const [k, r] of Object.entries(roots)) r.classList.toggle('chosen', t === k);
  document.body.dataset.active = t;
}
function sheet(t, title, content) {
  const r = roots[t],
    sh = el('.scrim', r);
  if (sh.hidden) {
    for (const [other, root] of Object.entries(roots))
      if (t !== other && !el('.scrim', root).hidden) hide(other);
    focusBefore = document.activeElement;
  }
  sh.innerHTML = `<section class="sheet" role="dialog" aria-modal="true" aria-label="${safe(title)}"><div class="sheetbar"><h2>${safe(title)}</h2>${btn('close', line('x'), 'close', 'Close')}</div><div class="inside">${content}</div></section>`;
  sh.hidden = false;
  el('.scene', r).inert = true;
  el('.close', r).focus({ preventScroll: true });
}
function hide(t) {
  const r = roots[t],
    sh = el('.scrim', r);
  if (sh.hidden) return;
  if (sh.classList.contains('customizing')) {
    sh.classList.remove('customizing');
    draft = null;
    previewStyle(t, styleState);
  }
  sh.hidden = true;
  sh.replaceChildren();
  el('.scene', r).inert = false;
  if (focusBefore?.isConnected) focusBefore.focus({ preventScroll: true });
  focusBefore = null;
}
function toast(t, s) {
  const n = el('.toast', roots[t]);
  n.textContent = s;
  clearTimeout(timers[t]);
  timers[t] = setTimeout(() => (n.textContent = ''), 2100);
}
function burst(t, mode) {
  const r = roots[t];
  const target = el('.seat[aria-label^="Zoya"] .reactMount', r);
  target.innerHTML = pipSVG(t, 'reaction', mode);
  target.classList.add('present');
  clearTimeout(timers[t + 'r']);
  timers[t + 'r'] = setTimeout(() => {
    target.classList.remove('present');
    target.replaceChildren();
  }, 2850);
}
function row(act, label, note, art) {
  return btn(
    act,
    art + `<span><b>${label}</b><small>${note}</small></span>` + line('right', 17),
    'opt',
  );
}
function handle(t, act) {
  const [k, v] = act.split(':'),
    r = roots[t],
    d = roomData;
  const everyone = members
    .map((m, i) =>
      row(
        'person:' + i,
        m,
        i === 0 ? 'Room host' : d.seats.includes(i) ? 'Mic ' + d.seats.indexOf(i) : 'Listening',
        portrait(i),
      ),
    )
    .join('');
  switch (k) {
    case 'close':
      return hide(t);
    case 'style':
    case 'seatLook':
    case 'styleTab':
    case 'wall':
    case 'review':
    case 'editLook':
    case 'confirmLook':
    case 'saveStyle':
      return styleAction(t, k, v);
    case 'menu':
      return sheet(
        t,
        'Room menu',
        row('profile', 'Lantern Room', 'Room profile', icon('compass')) +
          row('style', 'Room style', 'Seats and background', icon('settings')) +
          row('people', 'People', 'Who’s here', icon('headphones')) +
          row('games', 'Games', 'Challenge the room', icon('games')) +
          row('bag', 'My bag', 'Frames and collectibles', icon('bag')) +
          row('welcome', 'Entrance', 'Preview Noor joining', icon('heart')) +
          row('art', 'Artwork', 'Inspect all 16 pieces', icon('crown')) +
          row('settings', 'Preferences', 'Motion settings', icon('settings')) +
          '<p class="note">Offline design study with fictional members. No live chat, purchases or microphone access.</p>',
      );
    case 'profile':
      return sheet(
        t,
        'Lantern Room',
        `<div class="profileHead">${costume(t, 0, samples[t].id, samples[t].motion)}<div><b>Mira’s room</b><p>Music · ID 81025</p><p>Pull up a seat. What should we play next?</p></div></div>` +
          row('people', '9 here now', 'See all members', icon('headphones')) +
          row('games', 'Games', 'Play together', icon('games')) +
          row('invite', 'Invite friends', 'Preview an invitation', icon('inbox')),
      );
    case 'invite':
      return sheet(
        t,
        'Invite friends',
        `<p>Preview an invitation to Lantern Room. It stays on this device.</p>${[6, 7].map((i) => row('guest:' + i, members[i], 'Preview invite', portrait(i))).join('')}`,
      );
    case 'guest':
      return sheet(
        t,
        'Invitation preview',
        `<p>Hey ${members[v]}, join me in Lantern Room for a song and a game!</p><p class="note">No message has been sent.</p>`,
      );
    case 'people':
      return sheet(t, 'Here now · 9', everyone);
    case 'person':
      return sheet(
        t,
        members[v],
        `<div class="profileHead">${portrait(+v)}<div><b>${members[v]}</b><p>${v === '0' ? 'Room host' : d.seats.includes(+v) ? 'Mic ' + d.seats.indexOf(+v) : 'Listening'}</p></div></div>` +
          row('games', 'Play together', 'Open games', icon('games')) +
          row('gifts', 'Gifts', 'Preview a gift', icon('gift')),
      );
    case 'games':
    case 'game':
    case 'deal':
      if (k === 'game' && Object.hasOwn(games, v)) d.game = v;
      if (k === 'deal') d.invited = d.game;
      sheet(t, 'Games', gameShelf(t, d.game, d.invited === d.game));
      if (k !== 'games') el('.gsPick[aria-pressed=true]', r).focus({ preventScroll: true });
      return;
    case 'sit':
      if (![2, 6].includes(+v) || d.seats[v] != null) return;
      d.seats = d.seats.map((i) => (i === 8 ? null : i));
      d.seats[v] = 8;
      d.muted = true;
      redraw();
      el('.micSwitch', r).focus({ preventScroll: true });
      return toast(t, 'Mic ' + v + ' · Preview only');
    case 'mic':
      if (!d.seats.includes(8)) {
        const n = d.seats.indexOf(null);
        d.seats[n] = 8;
      }
      d.muted = !d.muted;
      redraw();
      el('.micSwitch', r).focus({ preventScroll: true });
      return toast(t, d.muted ? 'Muted · Preview only' : 'Mic on · Simulated audio');
    case 'bag':
      return sheet(
        t,
        'My bag',
        dressingRoom(t) + row('art', 'Artwork', 'Inspect all 16 pieces', icon('crown')),
      );
    case 'fit':
    case 'loop': {
      if (k === 'fit') samples[t].id = Number(v);
      else samples[t].motion = v === '1';
      const h = el('.inside', r),
        offset = h.scrollTop;
      el('.host .mount .medal', r).outerHTML = costume(t, 0, samples[t].id, samples[t].motion);
      handle(t, 'bag');
      el('.inside', r).scrollTop = offset;
      el('[data-act="' + act + '"]', r).focus({ preventScroll: true });
      return;
    }
    case 'fitted':
      return hide(t);
    case 'welcome':
      hide(t);
      return welcome(t);
    case 'art':
      return sheet(
        t,
        info[t].title,
        `<div class="allArt">${symbols.map((key) => `<div>${icon(key)}<small>${key}</small></div>`).join('')}</div>`,
      );
    case 'settings':
      return sheet(
        t,
        'Preferences',
        row(
          'motion',
          r.classList.contains('still') || reduce.matches ? 'Reduced motion' : 'Full motion',
          reduce.matches ? 'Following your device setting' : 'Change preview motion',
          icon('settings'),
        ) +
          '<p class="note">This preview is silent. Microphone and speaker indicators are simulated.</p>',
      );
    case 'motion':
      if (!reduce.matches) r.classList.toggle('still');
      return handle(t, 'settings');
    case 'stickers':
      return sheet(
        t,
        'Reactions',
        `<div class="picker">${['laugh', 'love', 'cheer'].map((ex) => btn('pip:' + ex, pipSVG(t, 'pick', ex) + '<b>' + ex + '</b>')).join('')}</div><p class="note">Try an expression on Zoya’s seat.</p>`,
      );
    case 'pip':
      hide(t);
      return burst(t, v);
    case 'gifts':
      return sheet(
        t,
        'Gifts',
        `<div class="picker">${['heart', 'crown', 'gem'].map((key) => btn('wrap:' + key, icon(key) + '<b>' + key + '</b>')).join('')}</div><p class="note">Animation preview only. No coins or crystals are spent.</p>`,
      );
    case 'wrap':
      hide(t);
      {
        const fx = document.createElement('div');
        fx.className = 'parcel';
        fx.innerHTML = `<span class="ribbon">${icon('gift')}</span><span class="surprise">${icon(v)}</span><span class="boxBase">${icon('gift')}</span>`;
        r.append(fx);
        setTimeout(() => fx.remove(), 2100);
      }
      return;
    case 'love':
      d.hearts++;
      each('.sendHeart b', (e) => (e.textContent = d.hearts));
      if (!r.classList.contains('still') && !reduce.matches) {
        const fx = document.createElement('span');
        fx.className = 'heartTrail';
        fx.innerHTML = icon('heart') + icon('heart') + icon('heart');
        r.append(fx);
        setTimeout(() => fx.remove(), 1500);
      }
      return;
  }
}
for (const t of Object.keys(info)) {
  const r = document.createElement('article');
  roots[t] = r;
  r.className = 'room ' + t;
  r.dataset.theme = t;
  r.setAttribute('aria-label', info[t].title);
  r.innerHTML =
    '<div class="scene"></div><div class="scrim" hidden></div><div class="toast" role="status"></div>';
  el('#deck').appendChild(r);
  r.onclick = (e) => {
    if (t !== selected) hide(selected);
    selectTheme(t);
    const target = e.target.closest('[data-act]');
    if (target) handle(t, target.dataset.act);
    else if (e.target.classList.contains('scrim')) hide(t);
  };
  r.onsubmit = (e) => {
    e.preventDefault();
    const input = el('input', e.target);
    if (input.value.trim()) {
      roomData.chats.push([8, input.value.trim()]);
      input.value = '';
      for (const root of Object.values(roots)) {
        const c = el('.conversation', root);
        c.innerHTML = chat();
        c.scrollTop = c.scrollHeight;
      }
    }
  };
}
each(
  '.selector button',
  (b) =>
    (b.onclick = () => {
      const t = b.dataset.dir;
      if (t !== selected) hide(selected);
      selectTheme(t);
    }),
);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hide(selected);
  if (e.key !== 'Tab') return;
  const modal = el('.sheet', roots[selected]);
  if (!modal) return;
  const list = modal.querySelectorAll('button:not(:disabled)');
  const first = list[0],
    last = list[list.length - 1];
  if (
    (e.shiftKey && document.activeElement === first) ||
    (!e.shiftKey && document.activeElement === last)
  ) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
});
redraw();
selectTheme(Object.hasOwn(info, location.hash.slice(1)) ? location.hash.slice(1) : 'radio');
