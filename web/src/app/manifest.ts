import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VolleyBoard — Pallavolo Indoor Italiana",
    short_name: "VolleyBoard",
    description:
      "Calendari, risultati, classifiche e palestre della pallavolo indoor italiana (CSI, FIPAV, Lega Volley).",
    start_url: "/",
    display: "standalone",
    background_color: "#F8FAFC",
    theme_color: "#1D4ED8",
    orientation: "portrait",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
