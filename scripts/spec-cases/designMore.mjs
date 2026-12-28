// Matrices were multiplied out by hand (translate · rotate · skew · scale); contrast figures are the usual WCAG ones (#777 on white 4.48, #767676 4.54).
const rects = (o) => (o.svg.match(/fill="#1F6F54"/g) ?? []).length;
export default {
  'css-grid-generator': [
    [{}, { Columns: 3, 'Column widths': '309.33 px each', text: /^\.grid \{\n {2}display: grid;\n {2}grid-template-columns: repeat\(3, 1fr\);\n {2}grid-template-rows: repeat\(2, 1fr\);\n {2}gap: 16px;\n\}\n\n<div class="grid">\n {2}<div>1<\/div>/ }],
    [{}, (o) => rects(o) === 6 || `boxes drawn: ${rects(o)}`],
    [{ m: 'own', t: '200px 1fr 2fr', cg: 20, W: 840 }, { Columns: 3, 'Column widths': '200 · 200 · 400 px', text: /grid-template-columns: 200px 1fr 2fr;/ }],
    [{ m: 'own', t: '25% auto', cg: 0, rg: 0, W: 800 }, { 'Column widths': '200 · 600 px', note: /auto track/, text: (/^(?![\s\S]*gap)/) }],
    [{ m: 'fit', w: 200, cg: 16, W: 960, i: 6 }, { Columns: 4, Rows: 2, 'Column widths': '228 px each', text: /grid-template-columns: repeat\(auto-fit, minmax\(200px, 1fr\)\);\n {2}gap: 16px;\n\}/ }],
    [{ m: 'fit', w: 200, W: 960, i: 2 }, { Columns: 2, 'Column widths': '472 px each' }],
    [{ cg: 10, rg: 20, j: 'center', a: 'end' }, { text: /gap: 20px 10px;\n {2}justify-items: center;\n {2}align-items: end;/ }],
    [{ m: 'own', t: '200px; color: red' }, { error: /sizes such as 200px/ }],
    [{ c: 13 }, { error: /12/ }],
  ],
  'css-button-generator': [
    [{}, { 'Hover background': '#1C644C', note: '', cssText: 'Button', text: /\.button:hover:not\(:disabled\) \{\n {2}background: #1C644C;\n\}\n\n\.button:focus-visible \{\n {2}outline: 3px solid #12303A;\n {2}outline-offset: 2px;\n\}\n\n\.button:disabled \{/ }],
    [{ f: '#000000', g: '#ffffff', d: 0 }, { 'Text contrast': '21:1', 'Hover background': '#FFFFFF', note: '' }],
    [{ f: '#ffffff', g: '#777777', d: 0 }, { 'Text contrast': '4.48:1', note: /under 4.5:1/ }],
    [{ f: '#ffffff', g: '#767676', d: 0 }, { 'Text contrast': '4.54:1', note: '' }],
    [{ f: '#000000', g: '#767676', d: 0 }, { 'Text contrast': '4.62:1', note: '' }],
    [{ f: '#000000', g: '#767676', d: 50 }, { 'Hover background': '#3B3B3B', note: /under 4.5:1/ }],
    [{ bw: 2, sh: false }, { text: /border: 2px solid #12303A;\n {2}border-radius: 8px;\n {2}background: #1F6F54;\n {2}color: #FFFFFF;\n {2}font-size: 16px;\n {2}font-weight: 600;\n {2}font-family/ }],
    [{ fs: 2 }, { error: /8/ }],
  ],
  'css-transform-generator': [
    [{}, { '2D matrix': 'matrix(1.159111, 0.310583, -0.310583, 1.159111, 20, 0)', text: 'transform: translateX(20px) rotate(15deg) scale(1.2);' }],
    [{ rot: 90, sx: 1, sy: 1, tx: 0 }, { '2D matrix': 'matrix(0, 1, -1, 0, 0, 0)', text: 'transform: rotate(90deg);' }],
    [{ rot: 0, sx: 2, sy: 3, tx: 0 }, { '2D matrix': 'matrix(2, 0, 0, 3, 0, 0)', text: 'transform: scale(2, 3);' }],
    [{ rot: 90, sx: 2, sy: 2, tx: 10, ty: 20 }, { '2D matrix': 'matrix(0, 2, -2, 0, 10, 20)', text: 'transform: translate(10px, 20px) rotate(90deg) scale(2);' }],
    [{ rot: 0, sx: 1, sy: 1, tx: 0, kx: 45 }, { '2D matrix': 'matrix(1, 0, 1, 1, 0, 0)', text: 'transform: skewX(45deg);' }],
    [{ rot: 0, sx: 1, sy: 1, tx: 0, ky: 45, o: 'top left' }, { '2D matrix': 'matrix(1, 1, 0, 1, 0, 0)', text: 'transform: skewY(45deg);\ntransform-origin: top left;' }],
    [{ rot: 0, sx: 1, sy: 1, tx: 0 }, { '2D matrix': 'matrix(1, 0, 0, 1, 0, 0)', text: 'transform: none;' }],
    [{ d3: true }, { text: 'transform: perspective(600px) translateX(20px) rotate(15deg) rotateX(30deg) scale(1.2);', note: /matrix3d/ }],
    [{ d3: true }, (o) => !o.rows || 'a 2D matrix was given for a 3D transform'],
    [{ d3: true, rx: 0 }, { '2D matrix': /^matrix\(1\.159111/, note: /left out/ }],
    [{ kx: 90 }, { error: /89/ }],
  ],
};
