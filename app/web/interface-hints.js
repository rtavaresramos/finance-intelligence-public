export function bindInterfaceHints(hint) {
  let active;
  let focused;
  let hovered;
  let timer;
  let pointerInteraction = false;
  const targetOf = (event) => event.target instanceof Element ? event.target.closest('[data-hint]') : null;
  function hide() {
    clearTimeout(timer);
    if (active?.getAttribute('aria-describedby') === hint.id) active.removeAttribute('aria-describedby');
    active = null;
    hint.hidden = true;
  }
  function position() {
    if (!active?.isConnected) return;
    const rect = active.getBoundingClientRect();
    const gap = 12;
    const margin = 8;
    const { offsetWidth: width, offsetHeight: height } = hint;
    const { clientWidth, clientHeight } = document.documentElement;
    let left = rect.left - width - gap;
    let top = rect.top + (rect.height - height) / 2;
    if (left < margin) {
      left = rect.right + gap;
      if (left + width > clientWidth - margin) {
        left = rect.left + (rect.width - width) / 2;
        top = rect.top >= height + gap + margin ? rect.top - height - gap : rect.bottom + gap;
      }
    }
    hint.style.left = Math.max(margin, Math.min(left, clientWidth - width - margin)) + 'px';
    hint.style.top = Math.max(margin, Math.min(top, clientHeight - height - margin)) + 'px';
  }
  function refresh() {
    const target = hovered || focused;
    if (target?.getAttribute('aria-expanded') === 'true') {
      hide();
      return;
    }
    if (target && active === target) return;
    hide();
    if (!target) return;
    timer = setTimeout(() => {
      if (!target.isConnected || target.getAttribute('aria-expanded') === 'true') return;
      const keyboardFocus = !pointerInteraction && focused === target && target.matches(':focus-visible');
      if (!target.matches(':hover') && !keyboardFocus) return;
      active = target;
      if (target.dataset.actionTone) hint.dataset.actionTone = target.dataset.actionTone;
      else delete hint.dataset.actionTone;
      hint.replaceChildren();
      const icon = target.querySelector('svg')?.cloneNode(true);
      if (icon) {
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('class', 'interface-hint-icon');
        hint.append(icon);
      }
      const label = document.createElement('span');
      label.textContent = target.dataset.hint;
      hint.append(label);
      if (target.dataset.hintMeta) {
        const meta = document.createElement('small');
        meta.textContent = target.dataset.hintMeta;
        hint.append(meta);
      }
      hint.hidden = false;
      position();
      if (!target.hasAttribute('aria-describedby')) target.setAttribute('aria-describedby', hint.id);
    }, 60);
  }
  function clear() {
    hovered = focused = null;
    hide();
  }
  document.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovered = targetOf(event);
    refresh();
  });
  document.addEventListener('pointerout', (event) => {
    if (event.pointerType !== 'mouse' || !hovered || hovered.contains(event.relatedTarget)) return;
    hovered = null;
    refresh();
  });
  document.addEventListener('pointerdown', () => {
    pointerInteraction = true;
    clear();
  }, true);
  document.addEventListener('focusin', (event) => {
    const target = targetOf(event);
    focused = !pointerInteraction && target?.matches(':focus-visible') ? target : null;
    refresh();
  });
  document.addEventListener('focusout', () => {
    focused = null;
    refresh();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' || event.key.startsWith('Arrow')) pointerInteraction = false;
    if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
      pointerInteraction = true;
      clear();
    }
  });
  window.addEventListener('blur', clear);
  document.addEventListener('scroll', position, true);
  window.addEventListener('resize', clear);
  window.addEventListener('hashchange', clear);
  return clear;
}
