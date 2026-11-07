import { lazy } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { LogoIntro } from "./components/brand/LogoIntro";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ToastProvider } from "./components/ToastProvider";
import { SiteLayout } from "./components/site/SiteLayout";
import { ThemeProvider } from "./hooks/useTheme";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";
import { WorkspaceDetailPage } from "./pages/WorkspaceDetailPage";
import { WorkspaceListPage } from "./pages/WorkspaceListPage";

/*
 * The secondary pages load on demand. The launch screen should not wait
 * for a FAQ page nobody asked for, and the workspace views should open
 * the moment they are asked for.
 */
const Features = lazy(() => import("./pages/Features").then((m) => ({ default: m.Features })));
const UseCases = lazy(() => import("./pages/UseCases").then((m) => ({ default: m.UseCases })));
const Guides = lazy(() => import("./pages/Guides").then((m) => ({ default: m.Guides })));
const GuideArticle = lazy(() =>
  import("./pages/GuideArticle").then((m) => ({ default: m.GuideArticle })),
);
const About = lazy(() => import("./pages/About").then((m) => ({ default: m.About })));
const Faq = lazy(() => import("./pages/Faq").then((m) => ({ default: m.Faq })));
const Support = lazy(() => import("./pages/Support").then((m) => ({ default: m.Support })));
const Privacy = lazy(() => import("./pages/Privacy").then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import("./pages/Terms").then((m) => ({ default: m.Terms })));

/**
 * The route table, separated from the router that hosts it so the tests
 * can mount the real routes inside a memory router.
 */
export function AppRoutes() {
  return (
    <Routes>
      {/*
       * The workspace view is full-height and brings its own
       * header, so it sits outside the site shell rather than
       * stacking two headers on top of each other.
       */}
      <Route path="/workspaces/:id" element={<WorkspaceDetailPage />} />

      <Route element={<SiteLayout />}>
        <Route index element={<Home />} />
        <Route path="features" element={<Features />} />
        <Route path="use-cases" element={<UseCases />} />
        <Route path="guides" element={<Guides />} />
        <Route path="guides/:slug" element={<GuideArticle />} />
        <Route path="about" element={<About />} />
        <Route path="faq" element={<Faq />} />
        <Route path="support" element={<Support />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="terms" element={<Terms />} />
        <Route path="workspaces" element={<WorkspaceListPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <ErrorBoundary>
          {/*
           * Hash routing, not path routing: a packaged app serves the
           * interface from a custom protocol with no server-side fallback,
           * so a path-based URL would 404 the moment the window reloads.
           * A hash survives the reload and is still a real, linkable URL.
           */}
          <HashRouter>
            {/* The splash plays once per document load — never on a route
                change — and it always removes itself. */}
            <LogoIntro />
            <AppRoutes />
          </HashRouter>
        </ErrorBoundary>
      </ToastProvider>
    </ThemeProvider>
  );
}
