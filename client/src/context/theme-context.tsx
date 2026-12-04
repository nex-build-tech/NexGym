import { createContext, useContext, useEffect, useState } from "react";

export type ColorMode = "light" | "dark";

export interface GymTheme {
  id: string;
  name: string;
  tagline: string;
  sidebarBg: string;
  accent: string;
  accentForeground: string;
  canvasBg: string;
  chartPalette: [string, string, string, string, string];
}

export const GYM_THEMES: GymTheme[] = [
  {
    id: "obsidian-volt",
    name: "Obsidian Volt",
    tagline: "High-contrast athletic studio",
    sidebarBg: "#0B0D12",
    accent: "#C6F432",
    accentForeground: "#0B0D12",
    canvasBg: "#F5F6F8",
    chartPalette: ["#16A34A", "#0EA5E9", "#F59E0B", "#8B5CF6", "#EF4444"],
  },
  {
    id: "midnight-cobalt",
    name: "Midnight Cobalt",
    tagline: "Crisp enterprise SaaS",
    sidebarBg: "#0B1120",
    accent: "#38BDF8",
    accentForeground: "#082F49",
    canvasBg: "#F3F6FA",
    chartPalette: ["#2563EB", "#06B6D4", "#10B981", "#F59E0B", "#EF4444"],
  },
  {
    id: "carbon-ember",
    name: "Carbon Ember",
    tagline: "Strength & conditioning club",
    sidebarBg: "#161213",
    accent: "#FB923C",
    accentForeground: "#1C0D02",
    canvasBg: "#FAF8F6",
    chartPalette: ["#EA580C", "#2563EB", "#16A34A", "#A855F7", "#E11D48"],
  },
  {
    id: "emerald-titanium",
    name: "Emerald Titanium",
    tagline: "Wellness & recovery lounge",
    sidebarBg: "#091815",
    accent: "#34D399",
    accentForeground: "#022C22",
    canvasBg: "#F3F8F6",
    chartPalette: ["#059669", "#0284C7", "#D97706", "#7C3AED", "#DC2626"],
  },
  {
    id: "royal-slate",
    name: "Royal Slate",
    tagline: "Boutique multi-branch brand",
    sidebarBg: "#13111C",
    accent: "#A78BFA",
    accentForeground: "#1E1B4B",
    canvasBg: "#F6F5FA",
    chartPalette: ["#6366F1", "#14B8A6", "#F59E0B", "#EC4899", "#EF4444"],
  },
];

interface ThemeContextValue {
  theme: GymTheme;
  setThemeId: (id: string) => void;
  mode: ColorMode;
  setMode: (mode: ColorMode) => void;
  toggleMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("nexgym_theme");
      if (saved && GYM_THEMES.some((t) => t.id === saved)) return saved;
    }
    return "obsidian-volt";
  });

  const [mode, setMode] = useState<ColorMode>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("nexgym_color_mode");
      if (saved === "dark" || saved === "light") return saved;
    }
    return "light";
  });

  const theme = GYM_THEMES.find((t) => t.id === themeId) ?? GYM_THEMES[0];

  useEffect(() => {
    const root = document.documentElement;
    localStorage.setItem("nexgym_theme", theme.id);
    localStorage.setItem("nexgym_color_mode", mode);

    if (mode === "dark") {
      root.classList.add("dark");
      root.style.setProperty("--background", "#090B10");
      root.style.setProperty("--sidebar", "#07090D");
    } else {
      root.classList.remove("dark");
      root.style.setProperty("--background", theme.canvasBg);
      root.style.setProperty("--sidebar", theme.sidebarBg);
    }

    root.style.setProperty("--accent", theme.accent);
    root.style.setProperty("--accent-foreground", theme.accentForeground);
    root.style.setProperty("--sidebar-accent", theme.accent);
    root.style.setProperty("--sidebar-accent-foreground", theme.accentForeground);

    theme.chartPalette.forEach((color, idx) => {
      root.style.setProperty(`--chart-${idx + 1}`, color);
    });
  }, [theme, mode]);

  const toggleMode = () => setMode((prev) => (prev === "light" ? "dark" : "light"));

  return (
    <ThemeContext.Provider value={{ theme, setThemeId, mode, setMode, toggleMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
