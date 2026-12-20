/** PWA manifest served at /manifest.webmanifest (linked from root metadata). */
import type { MetadataRoute } from "next";
import { project } from "@/config/project";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: project.name,
    short_name: project.shortName,
    description: project.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#fbf8f4",
    theme_color: project.colors.theme,
    categories: ["entertainment", "business", "social"],
    lang: "en",
    dir: "ltr",
    icons: [
      {
        src: project.logos.icon192,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: project.logos.icon192,
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: project.logos.icon512,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: project.logos.icon512,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Sign in",
        short_name: "Sign in",
        description: `Sign in to ${project.name}`,
        url: "/auth/sign-in",
      },
      {
        name: "Get the app",
        short_name: "App",
        description: `Download the ${project.name} app`,
        url: "/download",
      },
    ],
  };
}
