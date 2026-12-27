import type { Config } from "tailwindcss";

// HypeCraft Labs palette. Ink, bone and lime come straight from the logo
// artwork; lime is reserved for the primary action and live state.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#0d0f10", raised: "#1c1f20" },
        bone: "#f5f4ef",
        page: "#f4f5f1",
        lime: { DEFAULT: "#d4f84a", hover: "#c6ec35" },
        mute: "#5f635d",
        line: { DEFAULT: "#e0e2da", strong: "#c4c7bd" },
        good: "#1b7342",
        warn: "#855400",
        bad: "#b3261e",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
