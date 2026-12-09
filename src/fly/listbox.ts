/**
 * A select-only combobox: a button shows the chosen option and opens a listbox in the page's top layer, so the
 * panel's clipping never cuts it off. Keys follow the ARIA practices pattern: arrows, Home, End, Enter, Space,
 * Escape, Tab and type-ahead, with focus kept on the list and the active option named by aria-activedescendant.
 */
export interface ListboxOption {
  value: string;
  label: string;
}
export interface Listbox {
  readonly value: string;
  /** Show this value without announcing a change. */
  set(value: string): void;
  setOptions(options: readonly ListboxOption[]): void;
  isOpen(): boolean;
  dispose(): void;
}

const TYPEAHEAD_MS = 600;

export function createListbox(
  trigger: HTMLButtonElement,
  onChange: (value: string) => void,
  labelledBy?: string,
): Listbox {
  const valueText = trigger.querySelector<HTMLElement>(".picker-value") ?? trigger;
  const list = document.createElement("div");
  list.id = `${trigger.id}-list`;
  list.className = "picker-list";
  list.setAttribute("role", "listbox");
  list.tabIndex = -1;
  list.hidden = true;
  if (labelledBy) list.setAttribute("aria-labelledby", labelledBy);
  document.body.append(list);
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", list.id);

  let options: readonly ListboxOption[] = [];
  let value = "";
  let active = -1;
  let typed = "";
  let typedAt = 0;

  const labelFor = (v: string) => options.find((o) => o.value === v)?.label ?? "";
  const showValue = () => {
    const text = labelFor(value);
    if (valueText.textContent !== text) valueText.textContent = text;
  };
  const optionId = (i: number) => `${list.id}-${i}`;

  function render() {
    list.replaceChildren(
      ...options.map((o, i) => {
        const el = document.createElement("div");
        el.id = optionId(i);
        el.className = "picker-option";
        el.setAttribute("role", "option");
        el.setAttribute("aria-selected", String(o.value === value));
        el.dataset.index = String(i);
        el.textContent = o.label;
        return el;
      }),
    );
    highlight(active);
  }
  function highlight(i: number) {
    active = Math.max(-1, Math.min(options.length - 1, i));
    for (const el of list.children) el.classList.toggle("active", el.id === optionId(active));
    if (active < 0) {
      list.removeAttribute("aria-activedescendant");
      return;
    }
    list.setAttribute("aria-activedescendant", optionId(active));
    list.children[active]?.scrollIntoView({ block: "nearest" });
  }
  function place() {
    const r = trigger.getBoundingClientRect();
    const width = Math.max(r.width, 168);
    const below = innerHeight - r.bottom - 8, above = r.top - 8;
    const maxHeight = Math.min(260, Math.max(below, above));
    const left = Math.max(8, Math.min(r.left, innerWidth - width - 8));
    list.style.left = `${left}px`;
    list.style.width = `${width}px`;
    list.style.maxHeight = `${maxHeight}px`;
    if (below >= Math.min(260, list.scrollHeight) || below >= above) {
      list.style.top = `${r.bottom + 6}px`;
      list.style.bottom = "";
    } else {
      list.style.top = "";
      list.style.bottom = `${innerHeight - r.top + 6}px`;
    }
  }
  function open(at?: number) {
    if (!options.length) return;
    list.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    active = at ?? Math.max(0, options.findIndex((o) => o.value === value));
    render();
    place();
    list.focus({ preventScroll: true });
    addEventListener("resize", closeQuietly);
    addEventListener("scroll", closeOnOuterScroll, true);
    document.addEventListener("pointerdown", outside, true);
  }
  function close(refocus: boolean) {
    if (list.hidden) return;
    list.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    removeEventListener("resize", closeQuietly);
    removeEventListener("scroll", closeOnOuterScroll, true);
    document.removeEventListener("pointerdown", outside, true);
    if (refocus) trigger.focus({ preventScroll: true });
  }
  const closeQuietly = () => close(false);
  const closeOnOuterScroll = (e: Event) => {
    if (e.target !== list) close(false);
  };
  const outside = (e: PointerEvent) => {
    const t = e.target as Node;
    if (!list.contains(t) && !trigger.contains(t)) close(false);
  };
  function choose(i: number) {
    const option = options[i];
    close(true);
    if (!option || option.value === value) return;
    value = option.value;
    showValue();
    onChange(value);
  }
  function typeahead(key: string) {
    const now = performance.now();
    typed = now - typedAt > TYPEAHEAD_MS ? key : typed + key;
    typedAt = now;
    const needle = typed.toLowerCase();
    // A repeated single letter cycles through the options that start with it.
    const repeat = needle.length > 1 && [...needle].every((c) => c === needle[0]);
    const prefix = repeat ? needle[0]! : needle;
    const start = repeat || needle.length === 1 ? active + 1 : active;
    for (let k = 0; k < options.length; k++) {
      const i = (start + k) % options.length;
      if (options[i]!.label.toLowerCase().startsWith(prefix)) return highlight(i);
    }
  }

  const onTriggerClick = () => (list.hidden ? open() : close(true));
  const onTriggerKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      open();
    }
  };
  const onListKey = (e: KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); highlight(active + 1); return;
      case "ArrowUp": e.preventDefault(); highlight(Math.max(0, active - 1)); return;
      case "Home": e.preventDefault(); highlight(0); return;
      case "End": e.preventDefault(); highlight(options.length - 1); return;
      case "Enter":
      case " ":
        e.preventDefault();
        if (e.key === " " && performance.now() - typedAt < TYPEAHEAD_MS) return typeahead(" ");
        return choose(active);
      case "Escape": e.preventDefault(); e.stopPropagation(); return close(true);
      case "Tab": return close(true);
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) typeahead(e.key);
  };
  const onListPointerMove = (e: PointerEvent) => {
    const index = (e.target as HTMLElement).closest<HTMLElement>(".picker-option")?.dataset.index;
    if (index !== undefined && Number(index) !== active) highlight(Number(index));
  };
  const onListClick = (e: MouseEvent) => {
    const index = (e.target as HTMLElement).closest<HTMLElement>(".picker-option")?.dataset.index;
    if (index !== undefined) choose(Number(index));
  };
  const onListBlur = (e: FocusEvent) => {
    const next = e.relatedTarget as Node | null;
    if (next && next !== trigger && !list.contains(next)) close(false);
  };
  trigger.addEventListener("click", onTriggerClick);
  trigger.addEventListener("keydown", onTriggerKey);
  list.addEventListener("keydown", onListKey);
  list.addEventListener("pointermove", onListPointerMove);
  list.addEventListener("click", onListClick);
  list.addEventListener("focusout", onListBlur);

  return {
    get value() {
      return value;
    },
    set(next) {
      value = next;
      showValue();
    },
    setOptions(next) {
      const activeValue = options[active]?.value;
      options = next;
      showValue();
      if (list.hidden) return;
      active = options.findIndex((o) => o.value === activeValue);
      if (active < 0) active = Math.max(0, options.findIndex((o) => o.value === value));
      render();
    },
    isOpen: () => !list.hidden,
    dispose() {
      close(false);
      trigger.removeEventListener("click", onTriggerClick);
      trigger.removeEventListener("keydown", onTriggerKey);
      list.removeEventListener("keydown", onListKey);
      list.removeEventListener("pointermove", onListPointerMove);
      list.removeEventListener("click", onListClick);
      list.removeEventListener("focusout", onListBlur);
      list.remove();
    },
  };
}
