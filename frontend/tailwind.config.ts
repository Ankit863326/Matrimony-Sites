import type { Config } from "tailwindcss";
export default { content: ["./index.html", "./src/**/*.{ts,tsx}"], theme: { extend: { colors: { ink: "#08090d", midnight: "#101a38", gold: "#e8bd66", ruby: "#bc2435" }, fontFamily: { display: ["Cormorant Garamond", "Georgia", "serif"] } } }, plugins: [] } satisfies Config;
