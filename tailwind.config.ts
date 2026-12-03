import type { Config } from "tailwindcss";
const config: Config = { content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"], theme: { extend: { colors: { ieee: { blue: "#00629B", navy: "#092C45", pale: "#EAF4F9" } }, boxShadow: { soft: "0 12px 35px rgba(9,44,69,.08)" } } }, plugins: [] };
export default config;
