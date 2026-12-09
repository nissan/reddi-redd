import type { MetadataRoute } from "next";

/** Lets phones add the app to the home screen (issue 21). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Reddi-REDD: receipted due diligence",
    short_name: "Reddi-REDD",
    description: "Due diligence for Solana tokens from CoinGecko data, with every figure checked against its source.",
    start_url: "/",
    display: "standalone",
    background_color: "#0B0E1A",
    theme_color: "#0B0E1A",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
