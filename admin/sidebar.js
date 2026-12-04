import {icon} from './icons.js';

export function isSidebarRouteActive(target, route) {
  return target === route ||
    target === 'products' && route.startsWith('products/') ||
    target === 'categories' && route.startsWith('categories/');
}

export function isSidebarExpanded({mobile=false,mobileCollapsed=false,pinned=false,hovered=false,focused=false,forcedCollapsed=false}={}) {
  if (mobile) return !mobileCollapsed;
  return !forcedCollapsed && (pinned || hovered || focused);
}

export function installSidebarController(shell, aside, toggle) {
  const mobileQuery = matchMedia('(max-width: 760px)');
  const hoverQuery = matchMedia('(hover: hover) and (pointer: fine)');
  let mobileCollapsed = false, pinned = false, hovered = false, focused = false, forcedCollapsed = false, pointerActivation = false, collapseTimer;
  const toggleIcon = icon('chevrons-right', 18);
  const toggleLabel = document.createElement('span');
  toggleLabel.className = 'sidebar-toggle-label';
  toggle.append(toggleIcon, toggleLabel);
  const expanded = () => isSidebarExpanded({mobile:mobileQuery.matches,mobileCollapsed,pinned,hovered,focused,forcedCollapsed});
  function render() {
    const open = expanded();
    shell.classList.toggle('sidebar-expanded', open);
    toggle.setAttribute('aria-expanded', String(open));
    const label = mobileQuery.matches ? (open ? 'Hide navigation' : 'Show navigation') : (open ? 'Collapse navigation' : 'Expand navigation');
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    toggleIcon.style.transform = open ? 'rotate(180deg)' : '';
    toggleLabel.textContent = mobileQuery.matches ? label : 'Menu';
  }
  function onToggle() {
    if (mobileQuery.matches) mobileCollapsed = !mobileCollapsed;
    else if (expanded()) { pinned = false; forcedCollapsed = true; }
    else { pinned = true; forcedCollapsed = false; }
    render();
  }
  function onPointerEnter(event) {
    if (event.pointerType !== 'mouse' || !hoverQuery.matches || mobileQuery.matches) return;
    clearTimeout(collapseTimer);
    hovered = true;
    forcedCollapsed = false;
    render();
  }
  function onPointerLeave(event) {
    if (event.pointerType !== 'mouse' || !hoverQuery.matches) return;
    clearTimeout(collapseTimer);
    collapseTimer = setTimeout(() => {
      hovered = false;
      render();
    }, 100);
  }
  function onFocusIn() {
    focused = true;
    forcedCollapsed = false;
    if (mobileQuery.matches && !pointerActivation) mobileCollapsed = false;
    render();
  }
  function onPointerDown() { pointerActivation = true; }
  function onClick() { queueMicrotask(() => { pointerActivation = false; }); }
  function onFocusOut(event) {
    if (aside.contains(event.relatedTarget)) return;
    queueMicrotask(() => {
      focused = aside.contains(document.activeElement);
      if (!focused) forcedCollapsed = false;
      render();
    });
  }
  toggle.addEventListener('click', onToggle);
  aside.addEventListener('pointerdown', onPointerDown, true);
  aside.addEventListener('click', onClick);
  aside.addEventListener('pointerenter', onPointerEnter);
  aside.addEventListener('pointerleave', onPointerLeave);
  aside.addEventListener('focusin', onFocusIn);
  aside.addEventListener('focusout', onFocusOut);
  mobileQuery.addEventListener('change', render);
  render();
  return () => {
    toggle.removeEventListener('click', onToggle);
    aside.removeEventListener('pointerdown', onPointerDown, true);
    aside.removeEventListener('click', onClick);
    aside.removeEventListener('pointerenter', onPointerEnter);
    aside.removeEventListener('pointerleave', onPointerLeave);
    aside.removeEventListener('focusin', onFocusIn);
    aside.removeEventListener('focusout', onFocusOut);
    clearTimeout(collapseTimer);
    mobileQuery.removeEventListener('change', render);
  };
}
