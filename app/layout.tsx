import "./globals.css";

export const metadata = {
  title: "Reddi-REDD · the research agent that only states numbers it can prove",
  description:
    "CoinGecko-checked research for Solana tokens and tokenized stocks: every figure in the brief cites the CoinGecko response it came from, and the checker withholds any number it cannot match. Specialist agents can be paid per call on Solana.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
