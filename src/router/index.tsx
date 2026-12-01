import { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import Layout from '../components/Layout';
import ErrorBoundary from '../components/ErrorBoundary';
import Home from '../pages/Home';
import NotFound from '../pages/NotFound';
import { categories, toolPath, tools } from '../data/tools';
import { guides } from '../data/guides';

const CategoryPage = lazy(() => import('../pages/CategoryPage'));
const GuidePage = lazy(() => import('../pages/GuidePage').then((m) => ({ default: m.GuidePage })));
const GuidesIndex = lazy(() => import('../pages/GuidePage').then((m) => ({ default: m.GuidesIndex })));

// Every route comes from the registry, so adding a tool is one entry there.
const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    errorElement: <ErrorBoundary />,
    children: [
      { index: true, element: <Home />, errorElement: <ErrorBoundary /> },
      ...tools.map((tool) => {
        const Page = lazy(tool.load);
        return { path: tool.slug, element: <Page />, errorElement: <ErrorBoundary /> };
      }),
      ...categories.map((c) => ({ path: c.slug, element: <CategoryPage id={c.id} />, errorElement: <ErrorBoundary /> })),
      { path: 'guides', element: <GuidesIndex />, errorElement: <ErrorBoundary /> },
      ...guides.map((g) => ({ path: `guides/${g.slug}`, element: <GuidePage guide={g} />, errorElement: <ErrorBoundary /> })),
      // Pre-slug URLs (/jwt). vercel.json 308s them for crawlers; this covers
      // navigations the service worker answers from the cached shell.
      ...tools.map((tool) => ({ path: tool.id, element: <Navigate to={toolPath(tool)} replace /> })),
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export default router;
