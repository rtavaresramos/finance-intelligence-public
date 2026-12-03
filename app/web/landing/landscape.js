const hero = document.querySelector(".hero");
const preview = document.querySelector(".preview");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

let drop = 0;
let revealDistance = 1;
let frame = 0;

function paint() {
  frame = 0;
  const y = Math.max(0, window.scrollY);
  const progress = reduced.matches ? 1 : Math.min(y / revealDistance, 1);
  hero.style.setProperty("--hill-drop", `${drop * progress ** 1.8}px`);
  hero.style.setProperty("--sky-shift", `${reduced.matches ? 0 : Math.min(y, 320) * 0.24}px`);
  hero.style.setProperty("--caption-opacity", reduced.matches ? "1" : String(Math.max(0, 1 - y / 80)));
}

function measure() {
  const anchor = preview.querySelector("[data-crest-anchor]") || preview.querySelector("dl");
  const heroTop = hero.getBoundingClientRect().top;
  const previewBounds = preview.getBoundingClientRect();
  const headerInset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  // Finish as the preview reaches its anchor below the sticky navigation.
  revealDistance = Math.max(1, previewBounds.top - heroTop - headerInset);
  const crest = anchor.getBoundingClientRect().bottom - heroTop + 12;
  const bottom = previewBounds.bottom - heroTop;
  drop = Math.max(0, bottom - crest + 12);
  hero.style.setProperty("--crest", `${crest}px`);
  paint();
}

const resize = new ResizeObserver(measure);
resize.observe(preview);
resize.observe(document.querySelector(".hero-copy"));
new MutationObserver(measure).observe(preview, { childList: true, subtree: true });
window.addEventListener("scroll", () => {
  if (!frame) frame = requestAnimationFrame(paint);
}, { passive: true });
reduced.addEventListener("change", paint);
