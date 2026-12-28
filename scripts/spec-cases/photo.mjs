// Expected values follow from the standard lens and exposure formulas, worked out in Python.
export default {
  'depth-of-field-calculator': [[{}, { 'Sharp from': '2.73', 'Sharp to': '3.33', 'Hyperfocal distance': '29.81' }], [{ d: 40 }, { 'Sharp to': /far/ }], [{ f: 5000, d: 3 }, { error: /further away/ }]],
  'camera-field-of-view-calculator': [[{}, { 'Angle across': '54.4', 'Width you see': '10.29', 'Crop factor': 1 }], [{ c: '17.3x13', f: 25 }, { 'Same view on full frame': '50', 'Crop factor': 2 }]],
  'exposure-calculator': [[{}, { 'New shutter speed': '1/2041 s', 'Nearest setting': '1/2000 s', 'Exposure value (EV)': 13.97 }], [{ a2: 8, nd: 10 }, { 'New shutter speed': '4.1 s' }], [{ a2: 8, i2: 400 }, { 'Nearest setting': '1/1000 s' }], [{ t: 'abc' }, { error: /1\/250/ }], [{ t: '30', nd: 6, a2: 8 }, { 'New shutter speed': '32 min 0 s', note: /bulb/ }]],
  'photo-print-size-calculator': [[{}, { 'Print size': '50.8 × 33.9 cm', Megapixels: 24, 'Needed from 40 cm': '218', table: { 3: ['A4', 484, 'Very good'] } }]],
  'timelapse-calculator': [[{}, { 'Take a photo every': '7.2', 'Number of photos': 500, Storage: '12.5' }], [{ e: 1 }, { note: /speed it up/ }]],
  'video-file-size-calculator': [[{}, { 'File size': '614.4', 'In MiB': '585.9' }], [{ m: 's' }, { 'Video bitrate': '6.475' }], [{ m: 's', s: 1 }, { error: /sound alone/ }], [{ min: 0 }, { error: /above zero/ }]],
};
