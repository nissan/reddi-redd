import type { MetadataRoute } from "next";

/** Lets phones add the app to the home screen (issue 21). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Reddi-REDD: receipted due diligence",
    short_name: "Reddi-REDD",
    description: "Due diligence for Solana tokens from CoinGecko data, with every figure checked against its source.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b1020",
    theme_color: "#0b1020",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
