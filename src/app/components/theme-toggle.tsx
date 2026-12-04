"use client";

import { useEffect } from "react";
import { Moon, Sun } from "lucide-react";

export interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className = "theme-toggle" }: ThemeToggleProps) {
  useEffect(() => {
    const savedTheme = window.localStorage.getItem("campusly-theme")
      ?? window.localStorage.getItem("thebook-theme");
    const dark = savedTheme
      ? savedTheme === "dark"
      : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, []);

  function toggleTheme() {
    const isDark = document.documentElement.dataset.theme === "dark";
    const theme = isDark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("campusly-theme", theme);
  }

  return (
    <button
      className={className}
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle color theme"
      title="Toggle color theme"
    >
      <Moon className="theme-icon-light" size={16} strokeWidth={1.8} />
      <Sun className="theme-icon-dark" size={16} strokeWidth={1.8} />
    </button>
  );
}
