import { DEFAULT_FLY_VARIANT, FLY_VARIANTS, flyVariantFromUrl, isFlyVariant } from "./flyModel.ts";
import { createListbox } from "./listbox.ts";
import type { FlyChoice } from "./specimen.ts";

/** Each variant's tanker kit, named for the helmet picker. */
const KIT_NAMES: Record<string, string> = {
  fruit: "Olive CVC",
  house: "Padded leather",
  greenbottle: "Goggle cap",
  bluebottle: "Black beret",
  horse: "Commander",
  hover: "Sand CVC",
};
const STORAGE_KEY = "cotfly.fly";

/** `?fly=` picks the species; otherwise this page session's last choice; otherwise the fruit fly in olive. */
export function initialFlyChoice(): FlyChoice {
  let saved: Partial<FlyChoice> = {};
  try {
    saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<FlyChoice>;
  } catch {
    saved = {};
  }
  const variant = new URLSearchParams(location.search).has("fly")
    ? flyVariantFromUrl()
    : isFlyVariant(saved.variant) ? saved.variant : DEFAULT_FLY_VARIANT;
  return { variant, headgear: isFlyVariant(saved.headgear) ? saved.headgear : DEFAULT_FLY_VARIANT };
}

/** The species and helmet pickers on the fly's stage. */
export function mountFlyKit(choice: FlyChoice, apply: (choice: FlyChoice) => void) {
  const commit = () => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
    } catch {
      // Private windows may refuse storage; the choice still applies to this page.
    }
    apply({ ...choice });
  };
  const species = createListbox(
    document.getElementById("fly-type") as HTMLButtonElement,
    (value) => {
      choice.variant = value;
      commit();
    },
    "fly-type-legend",
  );
  species.setOptions(FLY_VARIANTS.map((v) => ({ value: v.id, label: v.name })));
  species.set(choice.variant);
  const helmet = createListbox(
    document.getElementById("fly-headgear") as HTMLButtonElement,
    (value) => {
      choice.headgear = value;
      commit();
    },
    "fly-headgear-legend",
  );
  helmet.setOptions(FLY_VARIANTS.map((v) => ({ value: v.id, label: KIT_NAMES[v.id] ?? v.name })));
  helmet.set(choice.headgear);
  return {
    dispose() {
      species.dispose();
      helmet.dispose();
    },
  };
}
