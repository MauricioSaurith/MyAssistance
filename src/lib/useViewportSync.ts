import { useEffect } from "react";

function getViewportHeight() {
  if (typeof window === "undefined") return 0;

  return window.visualViewport?.height ?? window.innerHeight;
}

export function useViewportSync() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const root = document.documentElement;

    const syncViewport = () => {
      const height = getViewportHeight();
      if (!height) return;

      root.style.setProperty("--vh", `${height * 0.01}px`);
      root.style.setProperty("--app-height", `${height}px`);
    };

    syncViewport();

    window.addEventListener("resize", syncViewport);
    window.addEventListener("orientationchange", syncViewport);
    window.visualViewport?.addEventListener("resize", syncViewport);
    window.visualViewport?.addEventListener("scroll", syncViewport);

    return () => {
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("orientationchange", syncViewport);
      window.visualViewport?.removeEventListener("resize", syncViewport);
      window.visualViewport?.removeEventListener("scroll", syncViewport);
    };
  }, []);
}
