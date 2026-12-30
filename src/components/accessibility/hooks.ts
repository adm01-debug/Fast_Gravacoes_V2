import * as React from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";

// A.18b.81: usa o hook de media query compartilhado em vez de repetir
// matchMedia + listener aqui (era a única cópia fora de src/hooks).
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}

export function useKeyboardNavigation(): boolean {
  const [isKeyboardUser, setIsKeyboardUser] = React.useState(false);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Tab") {
        setIsKeyboardUser(true);
      }
    };

    const handleMouseDown = () => {
      setIsKeyboardUser(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handleMouseDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handleMouseDown);
    };
  }, []);

  return isKeyboardUser;
}

export function useAnnounce() {
  const [message, setMessage] = React.useState("");

  const announce = React.useCallback((text: string, clear = true) => {
    setMessage(text);
    if (clear) {
      setTimeout(() => setMessage(""), 1000);
    }
  }, []);

  return { message, announce };
}
