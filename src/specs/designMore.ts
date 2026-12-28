import { check, color, fix, num, select, text, type Specs } from './engine';
import { hexToRgb, rgbToHex } from '../utils/color';
import { contrast, css } from './design';

const ALIGN = ['stretch', 'start', 'center', 'end'];
const TRACK = /^(?:(\d+(?:\.\d+)?)(px|fr|%|rem|em)|auto)$/;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const rad = (deg: number) => (deg * Math.PI) / 180;
/** Where a box of `size` sits in `room` for a CSS alignment keyword. */
const place = (how: string, room: number, size: number) => (how === 'center' ? (room - size) / 2 : how === 'end' ? room - size : 0);

const specs: Specs = {
  'css-grid-generator': {
    fields: [
      select('m', 'Column sizing', [['fr', 'Equal columns (1fr)'], ['fit', 'As many as fit (auto-fit)'], ['own', 'Your own track list']]),
      num('c', 'Columns', 3, { min: 1, max: 12, int: true, when: (r) => r.m === 'fr' }),
      text('t', 'Column tracks', '200px 1fr 2fr', { hint: 'Sizes in px, fr, %, rem or em, or auto, with spaces between.', when: (r) => r.m === 'own' }),
      num('w', 'Smallest column width (px)', 200, { min: 20, max: 2000, when: (r) => r.m === 'fit' }),
      num('i', 'Boxes', 6, { min: 1, max: 48, int: true, when: (r) => r.m === 'fit' }),
      num('r', 'Rows', 2, { min: 1, max: 12, int: true, when: (r) => r.m !== 'fit' }),
      num('cg', 'Column gap (px)', 16, { min: 0, max: 200 }),
      num('rg', 'Row gap (px)', 16, { min: 0, max: 200 }),
      select('j', 'Justify items (across)', ALIGN),
      select('a', 'Align items (down)', ALIGN),
      num('W', 'Container width for the picture (px)', 960, { min: 100, max: 4000 }),
    ],
    lead: false,
    run: ({ n, s }) => {
      const { cg, rg, W } = n;
      let template: string;
      let widths: number[];
      let boxes: number;
      let auto = false;
      if (s.m === 'fit') {
        const count = Math.min(n.i, Math.max(1, Math.floor((W + cg) / (n.w + cg))));
        widths = Array<number>(count).fill(Math.max(n.w, (W - (count - 1) * cg) / count));
        template = `repeat(auto-fit, minmax(${n.w}px, 1fr))`;
        boxes = n.i;
      } else {
        const tracks = s.m === 'own' ? s.t.trim().toLowerCase().split(/\s+/) : Array<string>(n.c).fill('1fr');
        if (tracks.length > 12) throw new Error('Use at most 12 column tracks.');
        const parts = tracks.map((x) => {
          const p = TRACK.exec(x);
          if (!p) throw new Error('Use sizes such as 200px, 1fr, 25% or auto, with spaces between them.');
          return { v: Number(p[1] ?? 1), u: p[2] ?? 'fr' };
        });
        // ponytail: auto is drawn as 1fr; its real width depends on the content, which a picture cannot know.
        auto = tracks.includes('auto');
        const fixed = parts.map(({ v, u }) => (u === 'px' ? v : u === '%' ? (W * v) / 100 : u === 'fr' ? 0 : v * 16));
        const free = Math.max(0, W - (tracks.length - 1) * cg - sum(fixed));
        const shares = Math.max(1, sum(parts.map(({ v, u }) => (u === 'fr' ? v : 0))));
        widths = parts.map(({ v, u }, i) => (u === 'fr' ? (free * v) / shares : fixed[i]));
        template = s.m === 'own' ? tracks.join(' ') : `repeat(${n.c}, 1fr)`;
        boxes = tracks.length * n.r;
      }
      const cols = widths.length;
      const rows = Math.ceil(boxes / cols);
      const rule = css({
        display: 'grid',
        gridTemplateColumns: template,
        ...(s.m === 'fit' ? {} : { gridTemplateRows: `repeat(${rows}, 1fr)` }),
        ...(cg || rg ? { gap: cg === rg ? `${cg}px` : `${rg}px ${cg}px` } : {}),
        ...(s.j === 'stretch' ? {} : { justifyItems: s.j }),
        ...(s.a === 'stretch' ? {} : { alignItems: s.a }),
      }, '.grid');
      const html = `<div class="grid">\n${Array.from({ length: boxes }, (_, i) => `  <div>${i + 1}</div>`).join('\n')}\n</div>`;

      // Widths and gaps to scale; rows have no height of their own, so each gets 72 units.
      const k = 600 / Math.max(W, sum(widths) + (cols - 1) * cg);
      const H = 72;
      let cells = '';
      for (let i = 0; i < boxes; i++) {
        const [c, r] = [i % cols, Math.floor(i / cols)];
        const [x, y, room] = [(sum(widths.slice(0, c)) + c * cg) * k, r * (H + rg * k), widths[c] * k];
        const [w, h] = [s.j === 'stretch' ? room : room * 0.6, s.a === 'stretch' ? H : H * 0.6];
        const [bx, by] = [x + place(s.j, room, w), y + place(s.a, H, h)];
        if (w !== room || h !== H) cells += `<rect x="${fix(x)}" y="${fix(y)}" width="${fix(room)}" height="${H}" fill="none" stroke="#7FB8A4" stroke-dasharray="4 3"/>`;
        cells += `<rect x="${fix(bx)}" y="${fix(by)}" width="${fix(w)}" height="${fix(h)}" rx="3" fill="#1F6F54"/>`;
        if (w > 20) cells += `<text x="${fix(bx + w / 2)}" y="${fix(by + h / 2 + 5)}" fill="#FFFFFF">${i + 1}</text>`;
      }
      const height = fix(rows * H + (rows - 1) * rg * k);
      const px = widths.map((x) => fix(x));
      return {
        rows: [['Columns', cols], ['Rows', rows], ['Column widths', px.every((x) => x === px[0]) ? `${px[0]} px each` : `${px.join(' · ')} px`]],
        text: `${rule}\n\n${html}`,
        textLabel: 'CSS and HTML',
        svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 602 ${height + 2}" width="602" height="${height + 2}" font-family="system-ui, sans-serif" font-size="14" text-anchor="middle">${cells}</svg>`,
        note: s.m === 'fit' ? `A container ${W} px wide holds ${cols} columns. The browser adds or drops columns as the width changes.` : auto ? 'An auto track is drawn like 1fr. Its real width depends on what is inside it.' : undefined,
      };
    },
    about: {
      seo: 'CSS Grid Generator with a Picture of the Layout',
      intro: 'A CSS grid generator that turns columns, rows, gaps and alignment into the grid CSS and its HTML, with a picture of the cells drawn to scale.',
      notes: [
        'Equal columns use `repeat(n, 1fr)`, so they share the width that is left after the gaps.',
        'With auto-fit the browser fits as many columns of the smallest width as the container holds and stretches them to fill the row. No media query is needed.',
        'The picture draws column widths and gaps to scale for the container width you give. Row height depends on the content, so every row is drawn at one fixed height.',
        'Your own track list takes px, fr, %, rem, em and auto. It does not take minmax() or repeat(), and named grid areas are left out.',
      ],
      example: '3 columns, 2 rows, gap 16 px\ngrid-template-columns: repeat(3, 1fr);',
      faq: [
        ['What does 1fr mean?', 'One share of the space left after fixed tracks and gaps. Tracks of 1fr and 2fr split that space one to two.'],
        ['What is the difference between auto-fit and auto-fill?', 'Both fit as many columns as they can. When there are fewer boxes than columns, auto-fit stretches the boxes over the whole row and auto-fill keeps the empty columns.'],
        ['Why does the gap sometimes have two values?', 'The first is the gap between rows and the second the gap between columns. One value sets both.'],
      ],
    },
  },
  'css-button-generator': {
    fields: [
      color('f', 'Text colour', '#FFFFFF'),
      color('g', 'Background', '#1F6F54'),
      num('v', 'Padding, top and bottom (px)', 12, { min: 0, max: 100 }),
      num('h', 'Padding, left and right (px)', 24, { min: 0, max: 200 }),
      num('r', 'Rounded corners (px)', 8, { min: 0, max: 999 }),
      num('bw', 'Border width (px)', 0, { min: 0, max: 20 }),
      color('bc', 'Border colour', '#12303A'),
      num('fs', 'Font size (px)', 16, { min: 8, max: 96 }),
      select('w', 'Font weight', [['400', 'Regular (400)'], ['500', 'Medium (500)'], ['600', 'Semibold (600)'], ['700', 'Bold (700)']], '600'),
      check('sh', 'Shadow', true),
      num('d', 'Darken on hover (%)', 10, { min: 0, max: 100 }),
      color('o', 'Focus ring', '#12303A'),
    ],
    lead: false,
    run: ({ n, s, b }) => {
      const { r, g, b: blue } = hexToRgb(s.g);
      const k = 1 - n.d / 100;
      const hover = rgbToHex(r * k, g * k, blue * k);
      const look = {
        padding: `${n.v}px ${n.h}px`,
        border: n.bw ? `${n.bw}px solid ${s.bc}` : '0',
        borderRadius: `${n.r}px`,
        background: s.g,
        color: s.f,
        fontSize: `${n.fs}px`,
        fontWeight: s.w,
        ...(b.sh ? { boxShadow: '0 1px 2px rgb(0 0 0 / 0.2), 0 2px 6px rgb(0 0 0 / 0.12)' } : {}),
      };
      const [plain, over] = [contrast(s.f, s.g), contrast(s.f, hover)];
      return {
        rows: [['Text contrast', `${fix(plain)}:1`], ['Text contrast on hover', `${fix(over)}:1`], ['Hover background', hover]],
        css: look,
        cssText: 'Button',
        text: [
          css({ display: 'inline-block', ...look, fontFamily: 'inherit', lineHeight: '1.25', textDecoration: 'none', cursor: 'pointer', transition: 'background-color 0.15s' }, '.button'),
          css({ background: hover }, '.button:hover:not(:disabled)'),
          css({ outline: `3px solid ${s.o}`, outlineOffset: '2px' }, '.button:focus-visible'),
          css({ opacity: '0.5', cursor: 'not-allowed' }, '.button:disabled'),
        ].join('\n\n'),
        textLabel: 'CSS',
        file: 'button.css',
        note: Math.min(plain, over) < 4.5 ? 'The text contrast is under 4.5:1, the WCAG AA minimum for normal text. Choose a darker background or a lighter text colour, or the other way round.' : undefined,
      };
    },
    about: {
      seo: 'CSS Button Generator: Hover, Focus and Disabled',
      intro: 'A CSS button generator for colours, padding, corners, border and shadow, with hover, focus and disabled states and a check of the text contrast.',
      notes: [
        'The hover colour is the background with red, green and blue each reduced by the percentage you set.',
        'The focus ring uses :focus-visible, so it shows for keyboard users and not after every mouse click.',
        'Contrast is worked out with the WCAG 2 formula for the text on the normal and on the hover background. Anything under 4.5:1 gets a warning.',
        'The :disabled rule works on a button element. A link styled as a button needs aria-disabled and a rule of its own. Gradients, icons and pressed states are left out.',
      ],
      faq: [
        ['Why :focus-visible and not :focus?', ':focus also matches after a mouse click, which is why outlines get removed. :focus-visible matches only when the browser judges that a ring helps, as with the Tab key.'],
        ['What contrast does button text need?', 'WCAG AA asks for 4.5:1 for normal text and 3:1 for large text, which is 24 px or more, or about 19 px or more in bold.'],
        ['Can I use the class on a link?', 'Yes. The display and text-decoration lines are there so that a link looks the same as a button element.'],
      ],
    },
  },
  'css-transform-generator': {
    fields: [
      num('rot', 'Rotate (°)', 15, { min: -360, max: 360 }),
      num('sx', 'Scale X', 1.2, { min: -10, max: 10 }),
      num('sy', 'Scale Y', 1.2, { min: -10, max: 10 }),
      num('tx', 'Move right (px)', 20, { min: -2000, max: 2000 }),
      num('ty', 'Move down (px)', 0, { min: -2000, max: 2000 }),
      num('kx', 'Skew X (°)', 0, { min: -89, max: 89 }),
      num('ky', 'Skew Y (°)', 0, { min: -89, max: 89 }),
      check('d3', '3D tilt with perspective'),
      num('p', 'Perspective (px)', 600, { min: 1, max: 10000, when: (r) => Boolean(r.d3) }),
      num('rx', 'Rotate X (°)', 30, { min: -360, max: 360, when: (r) => Boolean(r.d3) }),
      num('ry', 'Rotate Y (°)', 0, { min: -360, max: 360, when: (r) => Boolean(r.d3) }),
      select('o', 'Transform origin', ['center', 'top left', 'top', 'top right', 'left', 'right', 'bottom left', 'bottom', 'bottom right']),
    ],
    lead: false,
    run: ({ n, s, b }) => {
      const tilt = b.d3 && (n.rx !== 0 || n.ry !== 0);
      const transform = [
        tilt ? `perspective(${n.p}px)` : '',
        n.tx && n.ty ? `translate(${n.tx}px, ${n.ty}px)` : n.tx ? `translateX(${n.tx}px)` : n.ty ? `translateY(${n.ty}px)` : '',
        n.rot ? `rotate(${n.rot}deg)` : '',
        tilt && n.rx ? `rotateX(${n.rx}deg)` : '',
        tilt && n.ry ? `rotateY(${n.ry}deg)` : '',
        n.kx && n.ky ? `skew(${n.kx}deg, ${n.ky}deg)` : n.kx ? `skewX(${n.kx}deg)` : n.ky ? `skewY(${n.ky}deg)` : '',
        n.sx === n.sy ? (n.sx === 1 ? '' : `scale(${n.sx})`) : n.sy === 1 ? `scaleX(${n.sx})` : n.sx === 1 ? `scaleY(${n.sy})` : `scale(${n.sx}, ${n.sy})`,
      ].filter(Boolean).join(' ') || 'none';
      // translate · rotate · skew · scale, as CSS multiplies them: skew(ax, ay) is [1 tan(ax); tan(ay) 1].
      const [cos, sin, ax, ay] = [Math.cos(rad(n.rot)), Math.sin(rad(n.rot)), Math.tan(rad(n.kx)), Math.tan(rad(n.ky))];
      const matrix = [(cos - sin * ay) * n.sx, (sin + cos * ay) * n.sx, (cos * ax - sin) * n.sy, (sin * ax + cos) * n.sy, n.tx, n.ty].map((x) => String(fix(x, 6)).replace(/^-0$/, '0'));
      return {
        rows: tilt ? undefined : [['2D matrix', `matrix(${matrix.join(', ')})`]],
        css: { background: '#1F6F54', color: '#FFFFFF', padding: '28px 36px', borderRadius: '8px', fontWeight: '600', transform, transformOrigin: s.o },
        cssText: 'Transform',
        text: `transform: ${transform};${s.o === 'center' ? '' : `\ntransform-origin: ${s.o};`}`,
        textLabel: 'CSS',
        note: tilt ? 'With a 3D tilt the browser needs a matrix3d(), so no 2D matrix is given.' : b.d3 ? 'Both tilt angles are 0, so the perspective is left out.' : undefined,
      };
    },
    about: {
      seo: 'CSS Transform Generator: Rotate, Scale, Skew, 3D',
      intro: 'A CSS transform generator for rotate, scale, move, skew and a 3D tilt, with a live preview, the transform CSS and the matching 2D matrix() to copy.',
      notes: [
        'The functions are written in the order move, rotate, skew, scale. Each one works in the coordinates left by the one before it, so another order gives another result.',
        'Parts that change nothing, such as rotate(0deg) or scale(1), are left out.',
        'The 2D matrix is the product of the single matrices in that order, rounded to six decimal places. It does the same in one function.',
        'A 3D tilt puts perspective() in front, and then there is no 2D matrix. The separate translate, rotate and scale properties are not used.',
      ],
      example: 'Rotate 90°, scale 2, move 10 px right and 20 px down\ntransform: translate(10px, 20px) rotate(90deg) scale(2);\nmatrix(0, 2, -2, 0, 10, 20)',
      faq: [
        ['What do the six numbers in matrix() mean?', 'matrix(a, b, c, d, e, f) sends a point to x′ = a·x + c·y + e and y′ = b·x + d·y + f. The last two are the move in pixels.'],
        ['Does the order of the functions matter?', 'Yes. rotate() written before translate() moves the box along the turned axis. translate() written first moves it straight and then turns it on the spot.'],
        ['What does transform-origin change?', 'The fixed point for rotate, scale and skew. The default is the centre of the box. It has no effect on a plain move.'],
      ],
    },
  },
};

export default specs;
