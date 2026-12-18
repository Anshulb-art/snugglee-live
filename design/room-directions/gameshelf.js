/* Four existing room tables. The hero uses the game's own cover. The small
   selectors are independently drawn pieces, with no text baked into the art.
   Each room instance supplies --games (2 x 2 atlas) and the room palette. */
function gameShelf(theme, selected = 'pool', sent = false) {
  const games = [
    ['pool', '8-Ball Pool', 'Pool', 2, 'Clear your group, then call a pocket for the eight.'],
    ['chess', 'Chess', 'Chess', 2, 'Trap your opponent’s king in checkmate.'],
    ['ludo', 'Ludo', 'Ludo', 4, 'Roll a six to start. Bring all four pieces home.'],
    ['carrom', 'Carrom', 'Carrom', 2, 'Pocket the queen, then cover it on your next shot.'],
  ];
  const i = Math.max(
    0,
    games.findIndex(([key]) => key === selected),
  );
  const [, title, , count, tip] = games[i];
  const skin = theme === 'radio' ? 'radio' : theme === 'drift' ? 'drift' : 'moon';
  const uid = 'gsp' + skin;
  const colors = {
    ebony: ['#525769', '#171828', '#040416'],
    ivory: ['#fffae5', '#f9d79b', '#ad6636'],
    cherry: ['#ffb9a2', '#ee4433', '#710b20'],
    jade: ['#9dfccc', '#2bba91', '#06505d'],
    gold: ['#fff39e', '#e8b052', '#95502a'],
    ink: ['#344252', '#132331', '#091219'],
  };
  const paint = (key) => 'url(#' + uid + key + ')';
  const gradients = Object.entries(colors)
    .map(
      ([k, [a, b, c]]) =>
        '<radialGradient id="' +
        uid +
        k +
        '" cx=".27" cy=".2" r=".82"><stop stop-color="' +
        a +
        '"/><stop offset=".57" stop-color="' +
        b +
        '"/><stop offset="1" stop-color="' +
        c +
        '"/></radialGradient>',
    )
    .join('');
  const dot = (x, y, r, fill) =>
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"/>';
  function ring(x, y, r, fill, edge) {
    return (
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="' +
      r +
      '" fill="' +
      fill +
      '" stroke="' +
      edge +
      '" stroke-width=".8"/>'
    );
  }
  function token(x, y, color) {
    return (
      '<g transform="translate(' +
      x +
      ' ' +
      y +
      ')"><path fill="' +
      paint(color) +
      '" stroke="#351610" stroke-width=".8" d="M-5 0Q-5 6-10 14C-12 21 12 21 10 14Q5 6 5 0Z"/>' +
      '<path d="M-9 13Q0 17 9 13M-4 5L-6 10" stroke="#fff9bb" opacity=".8" stroke-linecap="round" fill="none"/>' +
      ring(0, 0, 8.5, paint(color), '#502025') +
      '<ellipse cx="-3.3" cy="-4" rx="3.1" ry="1.7" fill="#ffffec" opacity=".77"/></g>'
    );
  }
  function coin(x, y, color, edge) {
    return (
      '<g transform="translate(' +
      x +
      ' ' +
      y +
      ') scale(1 .76)"><rect x="-14" y="0" width="28" height="6" fill="' +
      paint(color) +
      '"/>' +
      ring(0, 5, 14, paint(color), '#2a1812') +
      ring(0, 0, 14, paint(color), edge) +
      ring(0, 0, 10.6, 'none', edge) +
      ring(0, 0, 8.7, 'none', edge) +
      '<path d="M0-6L1.8-2 6 0 1.8 2 0 6-1.8 2-6 0-1.8-2Z" fill="' +
      edge +
      '"/></g>'
    );
  }
  const pieces = [
    '<path d="M4 28L44 5 47 9 7 31Z" fill="' +
      paint('gold') +
      '" stroke="#513419"/>' +
      ring(41, 24, 12, paint('cherry'), '#663d15') +
      ring(24, 28, 18, paint('ebony'), '#817668') +
      '<g transform="translate(21 26) rotate(-17)">' +
      dot(0, 0, 10, '#fff8df') +
      ring(0, -3.3, 2.9, 'none', '#070823').replace('.8', '2.3') +
      ring(0, 3.2, 3.5, 'none', '#070823').replace('.8', '2.3') +
      '</g>' +
      '<path d="M11 19Q20 5 34 15Q22 12 11 19Z" fill="#fffdf3" opacity=".8"/><path d="M27 42Q37 40 40 31" fill="none" stroke="#ffc379" opacity=".4"/>',
    '<g fill="' +
      paint('ivory') +
      '" stroke="#6b3f2a" stroke-linejoin="round"><path d="M12 37Q13 30 25 25L30 19 24 20 18 25 11 21 16 15 24 8 26 3 30 7 36 4 35 10Q51 17 42 37Z"/>' +
      '<path d="M10 44V41L14 37H42L46 41V44Z"/><rect x="12" y="34" width="32" height="4" rx="2"/></g>' +
      '<path d="M33 12Q41 17 39 28M25 25Q15 30 16 33M13 40H38" stroke="#fffce2" stroke-width="2.1" fill="none" stroke-linecap="round"/>' +
      '<path d="M34 14Q41 22 36 32M32 17Q35 23 32 26" stroke="#a26738" fill="none"/>' +
      dot(25, 14, 1.8, '#491e20') +
      dot(16, 20, 1, '#532b1a'),
    token(17, 17, 'jade') + token(37, 13, 'gold') + token(28, 27, 'cherry'),
    coin(18, 19, 'ivory', '#96532c') +
      coin(38, 20, 'ink', '#ffc98d') +
      coin(27, 31, 'cherry', '#ffe69f'),
  ];
  const picks = games
    .map(
      ([key, name, label], j) =>
        '<button type="button" class="gsPick" data-act="game:' +
        key +
        '" aria-label="' +
        name +
        '" aria-pressed="' +
        (j === i) +
        '">' +
        '<svg class="gsPiece" viewBox="0 0 56 50" aria-hidden="true"><ellipse cx="28" cy="44" rx="21" ry="4" fill="#100817" opacity=".26"/>' +
        pieces[j] +
        '</svg>' +
        '<span>' +
        label +
        '</span></button>',
    )
    .join('');
  const border = {
    moon: '<path d="M4 33V17Q17 17 17 4H45M7 25V20Q20 20 20 7H26M4 123V139Q17 139 17 152H45" stroke="#ecc787" stroke-width="1.1"/>',
    radio: '<g fill="#e1a56d"><circle cx="10" cy="10" r="2"/><circle cx="10" cy="146" r="2"/></g>',
    drift: '<path d="M0 48V18L18 0H44L37 7H20L6 21V42ZM7 58V49L15 41V50Z" fill="#d0fc35"/>',
  }[skin];
  const ornament =
    '<svg class="gsTrim" viewBox="0 0 340 156" preserveAspectRatio="none" fill="none" aria-hidden="true">' +
    border +
    '<g transform="translate(340 0) scale(-1 1)">' +
    border +
    '</g></svg>';
  const voice =
    '<svg aria-hidden="true" viewBox="0 0 20 20" width="19" height="19" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><path d="M2 9v2M6 6v8M10 2v16M14 6v8M18 9v2"/></svg>';
  const send =
    '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    (sent
      ? '<path d="M3 10L8 15 17 5"/>'
      : '<path d="M2 10L17.5 2.5 14 18 9.5 12 2 10ZM9.5 12L17.5 2.5"/>') +
    '</svg>';
  return `<div class="gameShelf gs-${skin}"><style>
    .gameShelf{display:block;color:var(--ink);padding:4px 1px 5px;text-align:left;--gs-bezel:24px 24px 16px 16px;--gs-key:22px;--gs-mark:#eac67e;--gs-deep:#765226;--gs-type:Georgia,serif}
    .gameShelf.gs-radio{--gs-bezel:28px;--gs-key:15px;--gs-mark:#f89049;--gs-deep:#993617;--gs-type:inherit}
    .gameShelf.gs-drift{--gs-bezel:0px;--gs-key:6px;--gs-mark:#d3fb4f;--gs-deep:#688d09;--gs-type:inherit}
    .gameShelf .gsScene{position:relative;overflow:hidden;background:#131624;width:100%;aspect-ratio:2.08;max-height:162px;color:white;border-radius:var(--gs-bezel);box-shadow:0 3px 4px #0001,inset 0 0 0 1px var(--gs-mark)}
    .gameShelf .gsCover{position:absolute;inset:0;overflow:hidden;border-radius:inherit}
    .gameShelf .gsCover:before{content:"";position:absolute;left:0;top:50%;width:100%;aspect-ratio:400/260;transform:translateY(-46%);background:var(--games) var(--gs-at) / 200% 200% no-repeat}
    .gameShelf .gsCover:after{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(0deg,#070e19e8,transparent 58%);box-shadow:inset 0 0 0 1.2px var(--gs-mark)}
    .gameShelf .gsCaption{position:absolute;bottom:15px;left:18px;right:18px;display:flex;align-items:flex-end;justify-content:space-between;gap:6px;color:#fffbf6;text-shadow:0 1px 4px #050b1b}
    .gameShelf .gsName{font:700 23px/1.05 var(--gs-type);letter-spacing:-.4px}
    .gameShelf .gsCount{font-size:13px;font-weight:650;line-height:1.6}
    .gameShelf .gsTrim{position:absolute;width:100%;height:100%;inset:0;pointer-events:none}
    .gameShelf.gs-radio .gsName,.gameShelf.gs-drift .gsName{font:inherit;font-size:23px;font-weight:850;line-height:1.1}
    .gameShelf.gs-radio .gsCover:after{box-shadow:inset 0 0 0 2px #ad6439,inset 0 0 0 5px #f4c989,inset 0 0 0 8px #2a1711a0}
    .gameShelf.gs-drift .gsScene,.gameShelf.gs-drift .gsAction{clip-path:polygon(0 18px,18px 0,calc(100% - 18px) 0,100% 18px,100% calc(100% - 10px),calc(100% - 10px) 100%,10px 100%,0 calc(100% - 10px))}
    .gameShelf.gs-drift .gsName{font-style:italic;text-transform:uppercase}
    .gameShelf .gsPicker{margin:8px 0 6px;display:flex;justify-content:space-between;align-items:start;gap:3px}
    .gameShelf .gsPick{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:2px;position:relative;min-width:0;flex:1;padding:5px 0 10px;border:none;border-radius:10px;background:transparent;color:inherit;font-family:inherit;font-size:12px;line-height:1.25;font-weight:650;cursor:pointer}
    .gameShelf .gsPick:after{content:"";height:3px;border-radius:2px;position:absolute;bottom:2px;width:28px}
    .gameShelf .gsPick[aria-pressed=true]:after{background:var(--accent)}
    .gameShelf .gsPick[aria-pressed=true]{font-weight:850}
    .gameShelf .gsPiece{width:48px;height:43px;max-width:90%;filter:drop-shadow(0 2px 2px #15081122)}
    .gameShelf .gsCaption,.gameShelf .gsTip{animation:gsReveal .21s ease both}
    .gameShelf .gsPick[aria-pressed=true] .gsPiece{animation:gsSet .35s ease both}
    .gameShelf .gsTip{display:flex;align-items:center;justify-content:center;min-height:33px;font-size:13px;line-height:1.3;text-align:center;padding:0 5px}
    .gameShelf .gsAction{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px 10px;box-shadow:0 3px var(--gs-deep),inset 0 1px #fff6;width:100%;margin-top:11px;background:var(--accent);border:0;border-radius:var(--gs-key);color:var(--on);font-family:inherit;font-size:15px;font-weight:750;line-height:1.3;cursor:pointer}
    .gameShelf .gsAction[disabled]{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--edge);cursor:default}
    .gameShelf .gsAction:active:not([disabled]),.gameShelf .gsPick:active{transform:translateY(2px);filter:brightness(.91)}
    .gameShelf .gsVoice{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:12px;font-size:12px;line-height:1.3;opacity:.86}
    @keyframes gsSet{0%{transform:translateY(2px)}48%{transform:translateY(-5px)}100%{transform:translateY(-2px)}}
    @keyframes gsReveal{0%{opacity:.6;transform:translateY(4px)}100%{opacity:1;transform:none}}
    @media(prefers-reduced-motion:reduce){.gameShelf .gsPick[aria-pressed=true] .gsPiece,.gameShelf .gsCaption,.gameShelf .gsTip{animation:none}}
  </style>
  <svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>${gradients}</defs></svg>
  <div class="gsScene" aria-live="polite" aria-atomic="true">
    <div class="gsCover" style="--gs-at:${(i % 2) * 100}% ${Math.floor(i / 2) * 100}%"></div>${ornament}
    <div class="gsCaption"><span class="gsName">${title}</span><span class="gsCount">${count} players</span></div>
  </div>
  <div class="gsPicker" role="group" aria-label="Choose a game">${picks}</div>
  <div class="gsTip">${tip}</div>
  <button type="button" class="gsAction" data-act="deal"${sent ? ' disabled' : ''}>${send}${sent ? 'Invite preview ready' : 'Invite the room'}</button>
  <div class="gsVoice">${voice}${sent ? 'Preview only. Nobody was contacted.' : 'Room voice stays on while you play.'}</div>
  </div>`;
}
