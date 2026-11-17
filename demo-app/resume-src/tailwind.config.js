/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#effaf3",
          100: "#e7f5ec",
          200: "#c6e9d4",
          300: "#98d8b5",
          400: "#4fc08a",
          500: "#24b473",
          600: "#17925c",
          700: "#0f7a49",
          800: "#0c5f3a",
          900: "#10362a",
        },
        accent: {
          50: "#fdf3e1",
          100: "#fbe5bd",
          200: "#f8d28d",
          300: "#f6bc56",
          400: "#f5a623",
          500: "#f59e0b",
          600: "#d98706",
          700: "#b46a05",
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
        "dot-grid": "radial-gradient(circle, rgba(23,146,92,0.16) 1px, transparent 1px)",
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
