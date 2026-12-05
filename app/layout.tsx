import "./globals.css";

export const metadata = {
  title: "Reddi-REDD · receipted due diligence on Solana",
  description: "AI specialist agents, paid per token on Solana, grounded in CoinGecko data.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
