import { useEffect } from "react";

// Deterrents only: a determined visitor can still fetch a published preview.
// The real protection is that only watermarked, size-capped derivatives ship.
const PROTECTED = "img, picture, [data-protected]";

export function useImageGuard() {
  useEffect(() => {
    const block = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest(PROTECTED)) {
        event.preventDefault();
      }
    };
    document.addEventListener("contextmenu", block);
    document.addEventListener("dragstart", block);
    document.addEventListener("selectstart", block);
    return () => {
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("dragstart", block);
      document.removeEventListener("selectstart", block);
    };
  }, []);
}
