// Costumes are local to each study. A style choice never changes inventory.
const frameStyles = [
  ['moon', 'frame', 'Jade Lotus', 'coin'],
  ['moon', 'hero', 'Twin Koi', 'gem'],
  ['radio', 'hero', 'Soundcheck', 'gem'],
  ['radio', 'frame', 'Daisy Chain', 'gem'],
  ['drift', 'hero', 'Finish Line', 'gem'],
  ['drift', 'frame', 'Blue Shift', 'gem'],
];
const samples = {
  moon: { id: 1, motion: true },
  radio: { id: 2, motion: true },
  drift: { id: 4, motion: true },
};

function costume(t, person, style, animate = true) {
  const [skin, kind] = frameStyles[style];
  const accents = [
    '<path d="M37 18 Q43 11 42 5 Q51 15 37 18Z" fill="#fff3ac"/><path d="M63 18 Q57 11 58 5 Q49 15 63 18Z" fill="#ffeda8"/>',
    '<circle cx="7" cy="36" r="2" fill="#91ebff" stroke="#fff"/><circle cx="93" cy="72" r="2.4" fill="#b9ffef" stroke="#fff"/>',
    '<path d="M6 57v9m3-12v14m3-10v7" stroke="#fcce69" stroke-width="1.85"/><path d="M88 57v9m3-12v14m3-10v7" stroke="#fcce69" stroke-width="1.85"/>',
    '<path fill="#fff5c3" d="M75 77Q78 64 83 68Q87 72 75 77"/><path fill="#fff5c3" d="M75 77Q83 81 83 85Q79 90 75 77"/>',
    '<path d="M7 67l22 10 5 5-12-3Z" fill="#d2ff48"/><path d="M93 67L71 77 66 82 78 79Z" fill="#d2ff48"/>',
    '<path d="M12 30Q17 18 30 12" fill="none" stroke="#c7ffff" stroke-width="2.8"/><path d="M88 70Q83 82 70 88" fill="none" stroke="#c7ffff" stroke-width="2.8"/>',
  ];
  const detail = animate
    ? `<svg class="trimMotion trim${style}" aria-hidden="true" viewBox="0 0 100 100" stroke-linecap="round">${accents[style]}</svg>`
    : '';
  return `<span class="medal skin-${skin} ${kind}">${portrait(person)}${icon(kind)}${detail}</span>`;
}
function dressingRoom(t) {
  const s = samples[t];
  let choices = frameStyles
    .map(([skin, kind, name, currency], idx) =>
      btn(
        'fit:' + idx,
        costume(t, 0, idx, false) +
          `<b>${name}</b><small>${icon(currency)}${currency === 'coin' ? 'Coin' : 'Crystal'}</small>`,
        'frameOption',
        name,
        'aria-pressed="' + (s.id === idx) + '"',
      ),
    )
    .join('');
  return `<div class="frameTest">${costume(t, 0, s.id, s.motion)}
 <div><h3>${frameStyles[s.id][2]}</h3><div class="modeChoice">
 ${['Static', 'Motion'].map((m, i) => btn('loop:' + i, m, '', m, 'aria-pressed="' + (Number(s.motion && !reduce.matches && !roots[t].classList.contains('still')) === i) + '" ' + (i && (reduce.matches || roots[t].classList.contains('still')) ? 'disabled' : ''))).join('')}</div>
 ${btn('fitted', 'View on Mira', 'tryIt')}</div></div><div class="frameGrid">${choices}</div><p class="note">Preview only. No coins or crystals are spent.</p>`;
}
// Use the same transparent frame for the timed entrance and the seat.
// The scene and its touch targets stay active behind the animation.
function welcome(t) {
  const root = roots[t],
    a = document.createElement('div'),
    s = samples[t];
  root.querySelector('.welcome')?.remove();
  a.className = 'welcome';
  a.innerHTML = costume(t, 6, s.id, s.motion) + `<b>Noor joined</b>`;
  root.append(a);
  setTimeout(() => a.remove(), 2600);
}
