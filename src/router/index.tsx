import { lazy, type ComponentType } from 'react';
import { createBrowserRouter, Navigate, useLocation, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import type { Asked } from '../components/Ask';
import ErrorBoundary from '../components/ErrorBoundary';
import Home from '../pages/Home';
import NotFound from '../pages/NotFound';
import { categories, toolById, toolBySlug, toolPath, type Tool } from '../data/tools';
import { guides } from '../data/guides';
import { PREFIX } from '../i18n';

const CategoryPage = lazy(() => import('../pages/CategoryPage'));
const AllTools = lazy(() => import('../pages/AllTools'));
const Saved = lazy(() => import('../pages/Saved'));
const GuidePage = lazy(() => import('../pages/GuidePage').then((m) => ({ default: m.GuidePage })));
const GuidesIndex = lazy(() => import('../pages/GuidePage').then((m) => ({ default: m.GuidesIndex })));

const pages = new Map<Tool, ComponentType>();
const pageOf = (tool: Tool) => {
  if (!pages.has(tool)) pages.set(tool, lazy(tool.load));
  return pages.get(tool)!;
};

/** One route for every tool: the router compares each address with its whole list, and a thousand entries made that slow. */
function ToolRoute() {
  const { slug = '' } = useParams();
  const asked = useLocation().state as Asked | null;
  const tool = toolBySlug.get(slug);
  if (tool) {
    const Page = pageOf(tool);
    // A new question for the tool that is already open starts it afresh.
    return <Page key={`${asked?.ask}|${asked?.paste}`} />;
  }
  // Pre-slug URLs (/jwt). public/_redirects 308s them for crawlers; this covers
  // navigations the service worker answers from the cached shell.
  const old = toolById.get(slug);
  return old ? <Navigate to={toolPath(old)} replace /> : <NotFound />;
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    errorElement: <ErrorBoundary />,
    children: [
      { index: true, element: <Home />, errorElement: <ErrorBoundary /> },
      { path: 'tools', element: <AllTools />, errorElement: <ErrorBoundary /> },
      { path: 'saved', element: <Saved />, errorElement: <ErrorBoundary /> },
      ...categories.map((c) => ({ path: c.slug, element: <CategoryPage id={c.id} />, errorElement: <ErrorBoundary /> })),
      { path: 'guides', element: <GuidesIndex />, errorElement: <ErrorBoundary /> },
      ...guides.map((g) => ({ path: `guides/${g.slug}`, element: <GuidePage guide={g} />, errorElement: <ErrorBoundary /> })),
      { path: ':slug', element: <ToolRoute />, errorElement: <ErrorBoundary /> },
      { path: '*', element: <NotFound /> },
    ],
  },
], { basename: PREFIX || '/' });

export default router;
