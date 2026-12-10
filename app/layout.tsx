import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@redditech/reddi-ui/react/styles.css";
import "./globals.css";
import "./theme.css";
import "./motion.css";

export const metadata = {
  title: "Reddi-REDD · the research agent that only states numbers it can prove",
  description:
    "CoinGecko-checked research for Solana tokens and tokenized stocks: every figure in the brief cites the CoinGecko response it came from, and the checker withholds any number it cannot match. Specialist agents can be paid per call on Solana.",
};

export const viewport = { themeColor: "#0B0E1A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="rr">{children}</body>
    </html>
  );
}
