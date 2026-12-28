// Expected values: Google Maps URLs documentation (api=1, query, destination), Apple Map Links (ll, q, z), OpenStreetMap marker links, RFC 5870 (geo), RFC 3966 (tel).
export default {
  'map-link-generator': [
    [{}, { 'Google Maps': 'https://www.google.com/maps/search/?api=1&query=51.5007%2C-0.1246', 'Google Maps directions': 'https://www.google.com/maps/dir/?api=1&destination=51.5007%2C-0.1246', 'Apple Maps': 'https://maps.apple.com/?ll=51.5007,-0.1246&q=51.5007%2C-0.1246&z=15', OpenStreetMap: 'https://www.openstreetmap.org/?mlat=51.5007&mlon=-0.1246#map=15/51.5007/-0.1246', 'geo: URI': 'geo:51.5007,-0.1246' }],
    [{ q: '10 Downing Street, London & co', z: '' }, { 'Google Maps': 'https://www.google.com/maps/search/?api=1&query=10%20Downing%20Street%2C%20London%20%26%20co', 'Apple Maps': 'https://maps.apple.com/?q=10%20Downing%20Street%2C%20London%20%26%20co', OpenStreetMap: 'https://www.openstreetmap.org/search?query=10%20Downing%20Street%2C%20London%20%26%20co' }],
    [{ q: '-33.8568 151.2153', z: 12 }, { OpenStreetMap: 'https://www.openstreetmap.org/?mlat=-33.8568&mlon=151.2153#map=12/-33.8568/151.2153', 'geo: URI': 'geo:-33.8568,151.2153' }],
    [{ q: '151.2153, -33.8568' }, { error: /Latitude must be/ }],
  ],
  'tel-sms-link-generator': [
    [{}, { 'Call link': 'tel:+442079460958', 'SMS link': 'sms:+442079460958?&body=Hi%2C%20is%20the%20bike%20still%20for%20sale%3F', text: '<a href="tel:+442079460958">Call us</a>\n<a href="sms:+442079460958?&amp;body=Hi%2C%20is%20the%20bike%20still%20for%20sale%3F">Text us</a>' }],
    [{ p: '(020) 7946-0958', m: '', l: '<b>Ring</b>', k: '' }, { 'Call link': 'tel:02079460958', 'SMS link': 'sms:02079460958', text: '<a href="tel:02079460958">&lt;b&gt;Ring&lt;/b&gt;</a>\n<a href="sms:02079460958">(020) 7946-0958</a>', note: /no country code/ }],
    [{ p: '+44 (0)20 7946 0958' }, { 'Call link': 'tel:+442079460958' }],
    [{ p: 'call me' }, { error: /3 to 15 digits/ }],
  ],
};
