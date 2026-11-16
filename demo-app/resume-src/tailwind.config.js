/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f2f1fe",
          100: "#e6e4fd",
          200: "#d1cdfb",
          300: "#b3acf8",
          400: "#9186f3",
          500: "#7c6ff0",
          600: "#6d5ae8",
          700: "#5c48d6",
          800: "#4c3bb0",
          900: "#3f318c",
        },
        accent: {
          50: "#fff7ed",
          100: "#ffedd5",
          200: "#fed7aa",
          300: "#fdba74",
          400: "#fb923c",
          500: "#f2751f",
          600: "#e05d0f",
          700: "#b8480c",
        },
        teal: {
          50: "#effcf9",
          100: "#d7f6ef",
          200: "#adecdf",
          300: "#79dbc9",
          400: "#43c1ab",
          500: "#26a690",
          600: "#1b8574",
          700: "#186a5f",
        },
      },
      backgroundImage: {
        "dot-grid": "radial-gradient(circle, rgba(109,90,232,0.16) 1px, transparent 1px)",
      },
      backgroundSize: {
        "dot-grid": "22px 22px",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
