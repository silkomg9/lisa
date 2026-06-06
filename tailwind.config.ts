import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        leaf: {
          50: "#f4fbef",
          100: "#ddf5c8",
          300: "#a6df8b",
          500: "#7acb63",
          700: "#4b9a39"
        },
        ink: "#111111",
        muted: "#5f6368",
        line: "#e8ece4",
        warm: "#f8f1c9",
        canvas: "#fafbf8"
      },
      boxShadow: {
        soft: "0 18px 55px rgba(33, 64, 38, 0.10)"
      }
    }
  },
  plugins: []
};

export default config;
