import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          forest: "#064E2B",
          "forest-dark": "#04381E",
          emerald: "#16A34A",
          "emerald-soft": "#DCFCE7",
          orange: "#F97316",
          "orange-amber": "#F59E0B",
          "orange-soft": "#FFEDD5",
          surface: "#F4F7F5",
        },
      },
      borderRadius: {
        "2xl": "1rem",
        "3xl": "1.5rem",
      },
    },
  },
  plugins: [],
};

export default config;
