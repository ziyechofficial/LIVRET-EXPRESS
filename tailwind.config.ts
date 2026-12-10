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
          forest: "#071124",
          "forest-dark": "#040B18",
          emerald: "#1D63DC",
          "emerald-soft": "#DBEAFE",
          orange: "#F5B700",
          "orange-amber": "#F5B700",
          "orange-soft": "#FFF3CC",
          surface: "#F3F5F8",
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
