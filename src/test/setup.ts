import "@testing-library/jest-dom/vitest";

// Mock window.matchMedia for theme tests.
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

// Mock navigator.clipboard.
Object.defineProperty(navigator, "clipboard", {
  writable: true,
  value: { writeText: async () => {} },
});

// jsdom has no layout, so scrolling is a no-op rather than an error. The
// site shell scrolls to the top on every route change and the in-page
// anchor scrolls to a section; neither can be asserted on here.
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};
