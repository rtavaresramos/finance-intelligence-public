import browserIcon from "./vendor/icons/favicon-32x32.png";
import smallIcon from "./vendor/icons/favicon-16x16.png";
import touchIcon from "./vendor/icons/apple-touch-icon.png";

export function installFavicon() {
  if (document.querySelector('link[rel="icon"]')) return;
  for (const [rel, sizes, href] of [
    ["icon", "32x32", browserIcon],
    ["icon", "16x16", smallIcon],
    ["apple-touch-icon", "180x180", touchIcon],
  ]) {
    const link = document.createElement("link");
    link.rel = rel;
    link.sizes.add(sizes);
    link.href = href;
    document.head.append(link);
  }
}
