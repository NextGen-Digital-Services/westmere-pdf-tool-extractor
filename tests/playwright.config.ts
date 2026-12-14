import { defineConfig } from "playwright/test";

// Unit tests of the extraction rules. No browser or server needed.
export default defineConfig({ testDir: "./unit", reporter: "list" });
