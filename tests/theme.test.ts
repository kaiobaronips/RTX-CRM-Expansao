import { describe, it, expect } from "vitest";
import { isTheme, DEFAULT_THEME, THEMES, THEME_COOKIE } from "@/lib/theme";

describe("theme util", () => {
  it("valida os 3 temas e rejeita valores inválidos", () => {
    expect(THEMES).toEqual(["light", "inverted", "dark"]);
    expect(isTheme("light")).toBe(true);
    expect(isTheme("inverted")).toBe(true);
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("blue")).toBe(false);
    expect(isTheme(undefined)).toBe(false);
  });
  it("default é light e o cookie tem nome estável", () => {
    expect(DEFAULT_THEME).toBe("light");
    expect(THEME_COOKIE).toBe("rtx_theme");
  });
});
