const { randomBytes } = require('node:crypto');

const categories = [
  { id: 'vertical', slug: 'vertical', name: '4 ảnh dọc', source: 'local' },
  { id: 'grid', slug: 'grid', name: '4 ảnh lưới', source: 'local' },
  { id: 'news', slug: 'news', name: 'Khung báo', source: 'local' },
];

function frame(category, name, width, height, positions) {
  const slots = positions.map(([x, y, w, h], captureIndex) => ({
    id: String(captureIndex + 1), captureIndex, x, y, width: w, height: h, fit: 'cover', rotation: 0,
  }));
  const holes = slots.map((slot) =>
    '<rect x="' + slot.x + '" y="' + slot.y + '" width="' + slot.width + '" height="' + slot.height + '" rx="12" fill="black"/>',
  ).join('');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '">'
    + '<defs><mask id="slots"><rect width="100%" height="100%" fill="white"/>' + holes + '</mask></defs>'
    + '<rect width="100%" height="100%" fill="#f4efe4" mask="url(#slots)"/>'
    + '<rect x="15" y="15" width="' + (width - 30) + '" height="' + (height - 30) + '" fill="none" stroke="#b29448" stroke-width="3"/>'
    + '<text x="50%" y="61" fill="#142016" font-family="Georgia,serif" font-size="29" text-anchor="middle">' + (category.id === 'news' ? 'THE MYFCAM POST' : 'MYFCam Photo Booth') + '</text>'
    + '<text x="50%" y="' + (height - 38) + '" fill="#142016" font-family="sans-serif" font-size="17" text-anchor="middle">MYFCAM STUDIO</text></svg>';
  const image = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  return {
    id: category.id, frameKey: category.id, name, source: 'custom', visible: true, is_featured: true,
    category_id: category.id, categoryKey: category.id, category, frame_url: image, thumbnail_url: image,
    photo_count: slots.length, canvas_width: width, canvas_height: height,
    layout_config: { canvas: { width, height }, slots, photoCount: slots.length },
  };
}

function fixtureState() {
  return {
    categories,
    frames: [
      frame(categories[0], 'Classic 4-Cut', 480, 1560, [90, 445, 800, 1155].map((y) => [38, y, 404, 325])),
      frame(categories[1], 'Classic 2 × 2', 840, 1140, [[40, 90], [430, 90], [40, 580], [430, 580]].map(([x, y]) => [x, y, 370, 460])),
      frame(categories[2], 'The MYFCam Post', 840, 1120, [[40, 105, 760, 425], [40, 564, 240, 440], [300, 564, 240, 440], [560, 564, 240, 440]]),
    ],
    packages: [
      { id: 'classic', name: 'Gói Classic', price: 60000, captureCount: 4, prints: 1, extraPrice: 10000, tags: ['vertical', 'grid'], frames: [], active: true },
      { id: 'newspaper', name: 'Gói Khung báo', price: 70000, captureCount: 6, prints: 1, extraPrice: 10000, tags: ['vertical', 'grid', 'news'], frames: [], active: true },
    ],
    bank: { bank: '', account: '', holder: '' },
    employees: [],
    machines: [{ id: randomBytes(8).toString('hex'), name: 'Buồng 01', pairCode: '430601', lastSeen: 0 }],
    orders: [],
    deletedGallery: [],
    config: {
      branding: { shopName: 'MYFCam Photo Booth', wordmark: 'photobooth', defaultCountdown: 3 },
      kioskAutoResetEnabled: false,
      customFramesDir: 'Kho khung thử',
      savedPhotosDir: 'Kho ảnh thử',
    },
    access: null,
  };
}

module.exports = { fixtureState };
