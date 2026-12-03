import { Ban } from "lucide-react";
import { useEffect, useRef } from "react";

const FOLLOW_TIME_MS = 85;

const appearances = {
  dot: { size: 8, offset: 12, filled: true },
  link: { size: 20, offset: 16, filled: false },
  button: { size: 14, offset: 8, filled: true },
  card: { size: 26, offset: 19, filled: true },
  blocked: { size: 18, offset: 12, filled: false },
};

const blockedSelector = ':disabled, [aria-disabled="true"], [data-disabled], [data-cursor-dot="blocked"]';
const actionSelector = [
  "button", "summary", "select", "textarea", 'input:not([type="hidden"])',
  '[contenteditable]:not([contenteditable="false"])',
  ...["button", "switch", "checkbox", "radio", "slider", "spinbutton", "textbox",
    "combobox", "tab", "option", "menuitem", "menuitemcheckbox", "menuitemradio",
    "treeitem"].map((role) => `[role="${role}"]`),
].join(", ");

function getAppearance(target: EventTarget | null, agent: boolean) {
  if (!(target instanceof Element)) return "dot";
  if (agent) {
    const label = target.closest("label");
    const control = label instanceof HTMLLabelElement ? label.control : null;
    if (target.closest(blockedSelector) || control?.closest(blockedSelector)) return "blocked";
    if (target.closest("input[readonly], textarea[readonly]") || control?.matches("input[readonly], textarea[readonly]")) {
      return "blocked";
    }
    const marked = target.closest("[data-cursor-dot]")?.getAttribute("data-cursor-dot");
    if (marked === "card") return "card";
    return marked === "button" || target.closest(`a[href], [role="link"], ${actionSelector}`) || control
      ? "link"
      : "dot";
  }

  const interactive = target.closest("[data-cursor-dot], a[href], button");
  const variant = interactive?.getAttribute("data-cursor-dot");
  if (variant === "card" || variant === "button") return variant;
  return interactive?.matches("a[href]") ? "link" : "dot";
}

export function CursorDot({ variant: mode = "default" }: { variant?: "default" | "agent" } = {}) {
  const dot = useRef<HTMLSpanElement>(null);

  const shape = useRef<HTMLSpanElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const blocked = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = dot.current;
    const visual = shape.current;
    const icon = arrow.current;
    const blockedIcon = blocked.current;
    if (!element || !visual || !icon || !blockedIcon) return;
    const dotBlocked = blockedIcon;
    const dotElement = element;
    const dotVisual = visual;
    const dotIcon = icon;

    const agent = mode === "agent";
    const root = document.documentElement;
    if (agent) root.setAttribute("data-ui-agent-pointer", "");

    const motion = window.matchMedia(agent
      ? "(hover: hover) and (pointer: fine) and (forced-colors: none) and (prefers-reduced-motion: no-preference)"
      : "(any-pointer: fine) and (prefers-reduced-motion: no-preference)");
    let variant: keyof typeof appearances = "dot";
    let pressAnimation: Animation | undefined;
    let frame = 0;
    let previousFrameTime = 0;

    function updateAppearance(next: keyof typeof appearances) {
      if (next === variant) return;
      pressAnimation?.cancel();
      variant = next;
      const { size, filled } = appearances[next];
      dotVisual.style.width = `${size}px`;
      dotVisual.style.height = `${size}px`;
      dotVisual.style.backgroundColor = filled ? "var(--primary, currentColor)" : "transparent";
      dotIcon.style.display = next === "blocked" ? "none" : "";
      dotIcon.style.opacity = next === "card" ? "1" : "0";
      dotBlocked.style.display = next === "blocked" ? "grid" : "none";
      dotVisual.toggleAttribute("data-cursor-blocked", next === "blocked");
    }
    let visible = false;
    let x = 0;
    let y = 0;
    let targetX = 0;
    let targetY = 0;

    function hide() {
      cancelAnimationFrame(frame);
      frame = 0;
      visible = false;
      pressAnimation?.cancel();
      updateAppearance("dot");
      dotElement.style.opacity = "0";
    }

    function draw(now: number) {
      const elapsed = Math.max(0, now - previousFrameTime);
      previousFrameTime = now;
      const progress = 1 - Math.exp(-elapsed / FOLLOW_TIME_MS);
      x += (targetX - x) * progress;
      y += (targetY - y) * progress;
      const settled = Math.hypot(targetX - x, targetY - y) < 0.5;
      if (settled) {
        x = targetX;
        y = targetY;
      }
      dotElement.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      dotElement.style.opacity = "1";
      frame = settled ? 0 : requestAnimationFrame(draw);
    }

    function press(event: PointerEvent) {
      if (event.pointerType !== "mouse" || event.button !== 0 || !motion.matches) return;
      if (getAppearance(event.target, agent) !== "button") return;
      pressAnimation?.cancel();
      pressAnimation = dotVisual.animate(
        [{ scale: "1" }, { scale: "0.65", offset: 0.32 }, { scale: "1" }],
        { duration: 180, easing: "ease-out" },
      );
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse" || !motion.matches) {
        hide();
        return;
      }

      updateAppearance(getAppearance(event.target, agent));
      const { offset, size } = appearances[variant];
      const horizontalOffset = agent ? size / 2 + 25 : offset;
      targetX = event.clientX + horizontalOffset;
      targetY = event.clientY + offset;
      if (!visible) {
        x = targetX;
        y = targetY;
        visible = true;
      }
      if (!frame) {
        previousFrameTime = performance.now();
        frame = requestAnimationFrame(draw);
      }
    }

    window.addEventListener("pointermove", move, { passive: true, capture: agent });
    if (agent) window.addEventListener("pointerover", move, { passive: true, capture: true });
    window.addEventListener("pointerdown", press, { passive: true });
    document.documentElement.addEventListener("pointerleave", hide);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", hide);
    motion.addEventListener("change", hide);

    return () => {
      hide();
      window.removeEventListener("pointermove", move, agent);
      if (agent) {
        window.removeEventListener("pointerover", move, true);
        root.removeAttribute("data-ui-agent-pointer");
      }
      window.removeEventListener("pointerdown", press);
      document.documentElement.removeEventListener("pointerleave", hide);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", hide);
      motion.removeEventListener("change", hide);
    };
  }, [mode]);

  return (
    <span
      ref={dot}
      aria-hidden="true"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        opacity: 0,
        pointerEvents: "none",
        zIndex: mode === "agent" ? "calc(var(--platform-z-toast, 80) + 1)" : 60,
      }}
    >
      <span
        ref={shape}
        style={{
          display: "grid",
          placeItems: "center",
          width: 8,
          height: 8,
          boxSizing: "border-box",
          borderRadius: "50%",
          border: "1px solid var(--primary, currentColor)",
          backgroundColor: "var(--primary, currentColor)",
          boxShadow: "0 0 0 2px color-mix(in srgb, var(--primary, currentColor) 36%, transparent)",
          transition: "width 150ms ease-out, height 150ms ease-out, background-color 150ms ease-out",
        }}
      >
        <span
          ref={arrow}
          style={{
            color: "var(--primary-foreground, #111)",
            fontSize: 14,
            lineHeight: 1,
            opacity: 0,
            transition: "opacity 120ms ease-out",
          }}
        >
          ↗
        </span>
        <span ref={blocked} style={{ display: "none", placeItems: "center" }}>
          <Ban size={16} />
        </span>
      </span>
    </span>
  );
}
