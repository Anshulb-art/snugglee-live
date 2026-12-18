/* Pip's pose rig. Body, face, ears, jaw and forepaws share a beat but carry
   different weights. All joint offsets are in the 120-unit drawing space. */
function pipSVG(theme, id, expression) {
  const part = ('pip' + (pipSVG.serial = (pipSVG.serial || 0) + 1) + '_' + String(id)).replace(
    /[^\w-]/g,
    '',
  );
  const moon = theme === 'moon',
    radio = theme === 'radio';
  const love = expression === 'love',
    laugh = expression === 'laugh',
    cheer = expression === 'cheer';
  const idle = !love && !laugh && !cheer;
  const time = idle ? 4.7 : love ? 2.45 : laugh ? 1.95 : 2.1;
  const [ink, shade, coat, accent, light, trim] = moon
    ? ['#272038', '#d99c80', '#164744', '#48c9b3', '#e9fff0', '#f4bd52']
    : radio
      ? ['#512938', '#e5a377', '#0f555d', '#69d9c0', '#f6ffda', '#ff7534']
      : ['#121d40', '#b5a4be', '#233494', '#407df4', '#9bd4ff', '#caff37'];
  const paint = (k) => 'url(#' + part + k + ')';
  const path = (d, c = 'none', w = 0, edge = ink) =>
    `<path d="${d}" fill="${c}" stroke="${w ? edge : 'none'}" stroke-width="${w}"/>`;
  const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const oval = (x, y, rx, ry, c) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
  const at = (x, y, s, extra = '') => `<g transform="translate(${x} ${y}) ${extra}">${s}</g>`;
  const mirror = (content) => content + at(120, 0, content, 'scale(-1 1)');
  const pigment = (key, colors, radial = false) => {
    const tag = radial ? 'radialGradient' : 'linearGradient';
    return `<${tag} id="${part + key}" ${radial ? 'cx=".39" cy=".29" r=".73"' : 'x1=".2" x2=".36" y2="1"'}>${colors.map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`).join('')}</${tag}>`;
  };
  const fills =
    pigment(
      'fur',
      [
        [0, '#fffef9'],
        [0.56, '#fff8e6'],
        [0.81, '#ffe5c7'],
        [1, shade],
      ],
      true,
    ) +
    pigment('pink', [
      [0, '#ff8381'],
      [1, '#ffceaa'],
    ]) +
    pigment('metal', [
      [0, light],
      [0.31, accent],
      [0.94, coat],
    ]) +
    pigment('berry', [
      [0, '#ffbca1'],
      [0.28, '#ff5980'],
      [0.92, '#de2452'],
    ]) +
    pigment('lens', [
      [0, '#4e71ed'],
      [0.5, '#192866'],
      [1, '#07162f'],
    ]);
  const fur = paint('fur'),
    pink = paint('pink'),
    metal = paint('metal');
  const motions = [];
  function joint(k, x, y, inside, keys, delay = 0) {
    const name = part + k;
    motions.push(`@keyframes ${name}{${keys}}`);
    return `<g data-pip-joint="${k}" style="transform-origin:${x}px ${y}px;transform-box:view-box;animation:${name} ${time}s cubic-bezier(.36,0,.26,1) ${delay}s infinite">${inside}</g>`;
  }
  const key = (at, t) => `${at}%{transform:${t}}`;
  const bend = (degrees, wait = 0) =>
    key(13 + wait, 'rotate(' + -degrees * 0.45 + 'deg)') +
    key(25 + wait, 'rotate(' + degrees + 'deg)') +
    key(39 + wait, 'rotate(' + -degrees * 0.34 + 'deg)') +
    key(56 + wait, 'rotate(' + degrees * 0.34 + 'deg)') +
    key(75 + wait, 'rotate(0)');
  const earA = joint(
    'earA',
    42,
    43,
    path('M31 49C23 38 16 11 29 8C43 4 51 24 53 40Z', fur, 2.9) +
      path('M35 42C30 35 25 16 32 16C38 16 43 29 44 38Z', pink) +
      path('M25 19Q26 10 34 11', 'none', 2.6, 'white'),
    bend(idle ? -9 : -14, 4),
  );
  const earB = joint(
    'earB',
    78,
    42,
    path('M67 40C69 23 85 6 96 17C102 23 92 32 88 47Z', fur, 2.9) +
      path('M74 38Q82 20 89 21L83 42Z', pink) +
      joint(
        'earFold',
        91,
        19,
        path('M84 16C94 8 103 20 103 32C103 40 95 43 89 38C84 34 86 27 89 23', fur, 2.7) +
          path('M94 18Q99 20 99 27', 'none', 3, '#fff'),
        bend(idle ? -8 : -18, 10),
      ),
    bend(idle ? 5 : 12, 6),
  );
  const head =
    path(
      'M20 64C21 45 38 32 59 32C83 32 98 44 100 62C113 80 96 99 61 99C22 99 9 83 20 64Z',
      fur,
      3.15,
    ) +
    path('M28 52Q34 42 46 41', 'none', 4, 'white') +
    path('M23 79Q31 94 58 94Q87 95 98 78Q93 97 60 97Q29 97 23 79Z', '#fff2c7');
  const pin =
    path(
      'M41 39Q27 40 20 28L21 37L15 41Q25 45 29 42L24 49Q32 49 37 44Q46 48 52 38Q47 31 39 33Q34 34 30 37Z',
      metal,
      2.2,
    ) +
    path('M29 39Q39 28 50 38Q47 45 36 43Z', trim, 1.4) +
    path('M36 38Q40 35 44 36', 'none', 1.8, '#fff9c6') +
    dot(45, 39, 1.75, ink) +
    path('M36 43Q40 45 42 50L34 44', trim, 1.2);
  const phones =
    path('M13 68C12 10 108 11 107 68', 'none', 8, ink) +
    path('M13 66C12 11 108 12 107 66', 'none', 4.6, trim) +
    mirror(
      path('M17 56C26 54 28 60 27 69Q27 84 19 84Q10 84 9 72Q7 60 17 56Z', metal, 2.6) +
        path('M19 58Q16 70 20 82', 'none', 2.6, coat) +
        path('M11 59Q16 58 16 66L16 76Q15 81 10 79C5 76 5 62 11 59Z', trim, 2) +
        path('M10 63L10 68', 'none', 2, '#fff6b8'),
    );
  const goggles =
    path('M21 47Q60 28 99 47', 'none', 7, ink) +
    path('M21 47Q60 28 99 47', 'none', 3.3, accent) +
    path('M31 37Q37 30 60 32Q84 30 89 37L87 47Q80 52 67 49L60 44L53 49Q40 52 33 47Z', trim, 2.4) +
    mirror(
      path('M35 38Q42 35 56 36L55 42Q48 49 37 45Z', paint('lens'), 1.4) +
        path('M38 43L46 36L51 36L41 46Z', '#87e3fa') +
        path('M46 45L53 38', 'none', 1.5, '#fff'),
    );
  const cheeks = mirror(
    oval(34, 77, love ? 9.5 : 8.5, love ? 6.6 : 5.4, pink) +
      path('M31 78L32 75M35 78L36 75', 'none', 1.9, '#fe7479'),
  );
  const gaze =
    key(18, 'translate(0px,0px)') +
    key(21, 'translate(2px,-1px)') +
    key(33, 'translate(2px,-1px)') +
    key(38, 'translate(-1.3px,0px)') +
    key(78, 'translate(-1.3px,0px)') +
    key(81, 'translate(0px,0px)');
  const blink =
    key(8, 'scaleY(1)') +
    key(10, 'scaleY(.08)') +
    key(13, 'scaleY(1)') +
    key(75, 'scaleY(1)') +
    key(78, 'scaleY(.1)') +
    key(81, 'scaleY(1)');
  const eyes = laugh
    ? joint(
        'squint',
        60,
        65,
        mirror(path('M34 59Q40 60 47 66Q40 66 34 70', 'none', 4.6)),
        key(15, 'scaleY(.76)') +
          key(24, 'scaleY(1.09)') +
          key(37, 'scaleY(.65)') +
          key(51, 'scaleY(1.04)') +
          key(62, 'scaleY(.76)'),
      )
    : joint(
        'lids',
        60,
        66,
        [42, 78]
          .map((x, i) =>
            at(
              x,
              66,
              oval(0, 0, 7.3, 9.25, ink) +
                path('M-5 4Q0 6 5 3Q4 8 0 8Q-4 8 -5 4Z', love ? '#ef5d87' : accent) +
                joint(
                  'iris' + i,
                  0,
                  0,
                  love
                    ? path('M0 4C-8 -1 -4 -7 0 -4C4 -7 8 -1 0 4Z', '#ffd8d2')
                    : dot(-2.1, -3.6, 2.85, 'white') + dot(2.5, 1.1, 1.25, 'white'),
                  gaze,
                ),
            ),
          )
          .join(''),
        blink,
      );
  const brows = joint(
    'brows',
    60,
    55,
    mirror(path('M35 55Q38 52 42 53', 'none', 2.3)),
    bend(2.5) + key(84, 'translateY(-1.5px)'),
  );
  const nose =
    path('M56 70Q60 68 64 70Q64 73 60 74Q56 73 56 70Z', ink) + dot(58.5, 70.5, 0.75, '#ffc4c6');
  const mouth =
    idle || love
      ? joint(
          'smile',
          60,
          75,
          path('M53 76Q56 80 60 75Q64 80 67 76', 'none', 2.7),
          key(20, 'scale(1.2,1.12)') + key(38, 'scale(.87,1.25)') + key(75, 'scale(1.05,1)'),
        )
      : joint(
          'jaw',
          60,
          74,
          path('M48 75Q60 78 72 75C72 96 48 96 48 75Z', '#65283c', 2.2) +
            path('M52 84Q61 77 68 84Q61 93 52 84Z', '#ff8393') +
            path('M55 77L65 77Q65 81 60 81Q55 81 55 77Z', 'white'),
          key(10, 'scaleY(.23)') +
            key(23, 'scaleY(1.14)') +
            key(36, 'scaleY(.55)') +
            key(48, 'scaleY(1.06)') +
            key(61, 'scaleY(.5)') +
            key(75, 'scaleY(1)'),
        );
  const face = joint(
    'muzzle',
    60,
    70,
    cheeks + brows + eyes + nose + mouth,
    idle
      ? key(38, 'translate(-1.5px,1px)') + key(70, 'translate(-1.5px,1px)')
      : key(11, 'translateY(2px)') +
          key(26, 'translateY(-2px)') +
          key(48, 'translateY(-1px)') +
          key(70, 'translateY(0px)'),
  );
  const ears = earA + earB;
  const skull = joint(
    'neck',
    60,
    94,
    ears + head + (moon ? pin : radio ? phones : goggles) + face,
    idle
      ? key(18, 'rotate(0)') +
          key(34, 'rotate(5deg)') +
          key(57, 'rotate(5deg)') +
          key(67, 'rotate(-2deg)')
      : love
        ? key(12, 'rotate(-3deg)') + key(35, 'rotate(7deg)') + key(73, 'rotate(4deg)')
        : key(12, 'scale(1.05,.94)') +
          key(23, 'rotate(-4deg) scale(.97,1.018)') +
          key(36, 'scale(1.03,.96)') +
          key(48, 'rotate(3deg) scale(.99,1.018)') +
          key(62, 'scale(1.01,.98)') +
          key(78, 'rotate(-2deg)'),
  );
  const collar =
    path('M32 89Q60 74 88 89C95 106 88 113 60 113C32 113 25 106 32 89Z', metal, 2.8) +
    path('M35 100Q60 109 85 100', 'none', 2.3, light) +
    dot(60, 106, 7.5, ink) +
    dot(60, 106, 5.6, trim) +
    dot(58, 104, 1.8, '#fff8cb') +
    path('M60 109V112', 'none', 2);
  const heart =
    path('M60 116C27 96 44 78 60 91C76 78 93 96 60 116Z', paint('berry'), 2.6, '#7b203d') +
    path('M47 95Q49 90 54 92', 'none', 3, '#fff1c8');
  function paw(right) {
    const dir = right ? 1 : -1;
    const px = 60 + (love ? 16 : cheer ? 40 : 27) * dir,
      py = love ? 105 : cheer ? 85 : 98;
    const p =
      path('M-9 5C-12 -1 -8 -12 0 -12C8 -12 12 0 9 6C7 13 -6 14 -9 5Z', fur, 2.6) +
      (cheer
        ? oval(0, 2, 5, 4, pink) +
          dot(-4, -4, 1.6, pink) +
          dot(0, -6, 1.7, pink) +
          dot(4, -4, 1.6, pink)
        : path('M-3 -10L-3 -7M1 -10L2 -7', 'none', 1.6, '#d89579'));
    const beat = cheer
      ? key(12, 'translate(-8px,11px) rotate(25deg)') +
        key(24, 'translate(1px,-10px) rotate(13deg)') +
        key(40, 'translateY(2px) rotate(-8deg)') +
        key(56, 'translate(1px,-8px) rotate(12deg)') +
        key(83, 'translate(0px,2px)')
      : idle
        ? key(49, 'rotate(6deg)') + key(69, 'rotate(-2deg)')
        : love
          ? key(16, 'translate(4px,1px)') +
            key(32, 'translate(-3px,-6px)') +
            key(54, 'translate(0,-3px)') +
            key(64, 'translate(-3px,-6px)')
          : key(15, 'translate(1px,1px)') +
            key(28, 'translate(-6px,-9px)') +
            key(41, 'translate(-3px,0px)') +
            key(55, 'translate(-6px,-9px)') +
            key(75, 'translate(0px,1px)');
    return at(
      px,
      py,
      joint('paw' + (right ? 'R' : 'L'), 0, 4, p, beat, right ? 0.047 : 0),
      `scale(${dir} 1) rotate(${cheer ? 18 : -22})`,
    );
  }
  const prop = love
    ? joint(
        'valentine',
        60,
        100,
        heart,
        key(12, 'translateY(1px) scale(.84)') +
          key(28, 'translateY(-4px) scale(1.08)') +
          key(45, 'translateY(-3px)') +
          key(60, 'translateY(-4px) scale(1.1)'),
      )
    : laugh
      ? mirror(
          at(
            23,
            69,
            joint(
              'tear',
              0,
              0,
              path('M1 -3C-11 -5 -8 8 -3 5Q0 3 1 -3Z', '#88e1ff', 1.8, '#185793') +
                dot(-4, 0, 1.25, 'white'),
              '0%,15%,45%,65%,100%{opacity:0;transform:translate(1px,0)}23%,55%{opacity:1;transform:translate(-5px,3px)}37%,60%{opacity:.8;transform:translate(-8px,12px)}',
            ),
          ),
        )
      : '';
  const sleeves = cheer
    ? mirror(
        joint(
          'arm',
          83,
          99,
          path('M76 94Q89 90 95 78Q104 74 105 83Q104 100 82 106Z', fur, 2.4),
          key(12, 'translate(-4px,1px) scale(.57) rotate(21deg)') +
            key(24, 'rotate(-18deg)') +
            key(40, 'rotate(5deg)') +
            key(56, 'rotate(-13deg)') +
            key(83, 'rotate(4deg)'),
        ),
      )
    : '';
  const body = joint(
    'body',
    60,
    109,
    sleeves + collar + skull + prop + paw(false) + paw(true),
    idle
      ? key(42, 'translateY(-1px) scaleY(1.012)') + key(83, 'scaleY(.992)')
      : key(11, 'translateY(1px) scaleY(.976)') +
          key(24, 'translateY(-2px)') +
          key(38, 'translateY(.8px) scaleY(.985)') +
          key(51, 'translateY(-1.6px)') +
          key(73, 'translateY(.6px)'),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 120 120" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round"><defs>${fills}</defs><style>${motions.join('')}@media(prefers-reduced-motion:reduce){[data-pip-joint]{animation:none!important}}</style>${body}</svg>`;
}
