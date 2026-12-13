export const frameThemes = {
  christmas: 'Giáng sinh',
  tet: 'Tết',
  cartoon: 'Hoạt hình',
};

export const frameLayouts = {
  '4-cut': 'Classic White 4-Cut',
  'grid-2x2': 'Minimal Grid 2x2',
  '2-cut': 'Couple White 2-Cut',
};

export function studioFramesQuery(params) {
  const category = params.get('category');
  const layout = params.get('layout');
  return Object.hasOwn(frameThemes, category) && Object.hasOwn(frameLayouts, layout)
    ? { category, layout, per_page: 24 }
    : { per_page: 3 };
}
