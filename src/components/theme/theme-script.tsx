/**
 * Inline script run before the first paint: applies the saved theme (or the system one)
 * so that dark-mode users never see a flash of the light theme.
 */
export const THEME_STORAGE_KEY = "sztafeta-theme";

const script = `(() => {
  try {
    var saved = localStorage.getItem("${THEME_STORAGE_KEY}");
    var dark = saved === "dark" || ((saved === null || saved === "system") && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  } catch (e) {
    document.documentElement.dataset.theme = "light";
  }
})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
