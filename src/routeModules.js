import { createElement, lazy, useState } from 'react';
import { findCachedProductPreview, requestPublicResource } from './services/apiClient';
import { productPath, productsPath } from './services/commerceService';
import { productImageSrc } from './utils/assets';
import { framesPath } from './services/photoboothService';
import { studioFramesQuery } from './photobooth/themeFrames';

const pageModules = {
  '/': () => import('./pages/Home'),
  '/products': () => import('./pages/Products'),
  '/product-detail': () => import('./pages/ProductDetail'),
  '/login': () => import('./pages/Login'),
  '/checkout': () => import('./pages/Checkout'),
  '/checkout/payment': () => import('./pages/CheckoutPayment'),
  '/profile': () => import('./pages/Profile'),
  '/admin': () => import('./pages/Admin'),
  '/admin/photobooth': () => import('./pages/AdminPhotoBoothRoute'),
  '/about': () => import('./pages/About'),
  '/success': () => import('./pages/Success'),
  '/photobooth': () => import('./pages/PhotoBooth'),
  '/photobooth/studio': () => import('./pages/PhotoBoothStudio'),
  '/photobooth/result': () => import('./pages/PhotoBoothResult'),
  '/software': () => import('./pages/Software'),
  '/download': () => import('./pages/Download'),
  '/404': () => import('./pages/NotFound'),
};

export function deferredPage(importPage) {
  let pending;
  let loaded;
  const load = () =>
    (pending ??= importPage()
      .then((module) => {
        loaded = module.default;
        return module;
      })
      .catch((error) => {
        pending = undefined;
        throw error;
      }));
  const LazyPage = lazy(load);
  return {
    load,
    Page(props) {
      const [View] = useState(() => loaded || LazyPage);
      return createElement(View, props);
    },
  };
}

const pages = Object.fromEntries(
  Object.entries(pageModules).map(([path, importPage]) => [path, deferredPage(importPage)]),
);

export const routeComponents = Object.fromEntries(
  Object.entries(pages).map(([path, { Page }]) => [path, Page]),
);

export const legacyRoutes = {
  '/dowload': '/download',
  '/index.html': '/',
  '/products.html': '/products',
  '/product-detail.html': '/product-detail',
  '/login.html': '/login',
  '/checkout.html': '/checkout',
  '/profile.html': '/profile',
  '/profile/photos': '/profile?tab=photos',
  '/admin.html': '/admin',
  '/about.html': '/about',
  '/success.html': '/success',
  '/404.html': '/404',
};

function publicData(path, params) {
  const type = (value) => (value === 'accessories' ? 'accessories' : 'products');
  switch (path) {
    case '/products':
      return [
        productsPath({ type: type(params.get('tab')), sort: 'latest', page: 1, per_page: 16 }),
        '/brands',
      ];
    case '/product-detail':
      return params.get('id') ? [productPath(params.get('id'), type(params.get('type')))] : [];
    case '/photobooth':
      return [framesPath({ per_page: 3 })];
    case '/photobooth/studio':
      return [framesPath(studioFramesQuery(params))];
    case '/software':
      return ['/software?page=1'];
    default:
      return [];
  }
}

export function preloadRoute(url) {
  const pathname = url.pathname.toLowerCase().replace(/\/$/, '') || '/';
  const route = Object.hasOwn(legacyRoutes, pathname) ? legacyRoutes[pathname].split('?')[0] : pathname;
  const path = route === '/register' ? '/login' : route === '/rentals' ? '/products' : route;
  const params = new URLSearchParams(url.search);
  const page = path.startsWith('/admin/photobooth/')
    ? pages['/admin/photobooth']
    : Object.hasOwn(pages, path)
      ? pages[path]
      : pages['/404'];
  for (const resource of publicData(path, params)) {
    void requestPublicResource(resource).catch(() => {});
  }
  if (path === '/product-detail' && params.get('id') && typeof Image !== 'undefined') {
    const preview = findCachedProductPreview(
      params.get('id'),
      params.get('type') === 'accessories' ? 'accessories' : 'products',
    );
    const detailUrl = preview?.detail_img || preview?.img;
    if (detailUrl) {
      const img = new Image();
      img.decoding = 'async';
      img.src = productImageSrc(detailUrl);
    }
  }
  return page
    .load()
    .then((module) => module.preloadAdminSection?.(params.get('view')))
    .catch(() => {});
}
