import { useEffect, useState } from "react";

export function useThemePreference() {
  const [theme, setTheme] = useState<"light" | "dark">(() => document.documentElement.dataset.theme === "light" ? "light" : "dark");

  useEffect(() => {
    try {
      const stored = localStorage.getItem("personal-ui-theme") === "light" ? "light" : "dark";
      document.documentElement.dataset.theme = stored;
      setTheme(stored);
    } catch {
      // Apply changes even when persistent storage is unavailable.
    }
  }, []);

  function changeTheme(nextTheme: "light" | "dark") {
    document.documentElement.dataset.theme = nextTheme;
    setTheme(nextTheme);
    try {
      localStorage.setItem("personal-ui-theme", nextTheme);
    } catch {
      // The current theme still works without persistent storage.
    }
  }

  return { theme, changeTheme };
}
