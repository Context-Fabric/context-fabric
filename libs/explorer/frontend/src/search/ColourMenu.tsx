import { useEffect, useRef } from "react";
import { useCloseOutside } from "../shared/popover";
import { atomLines, colourAll, COLOURS, cssColour, parseColours, setColour, type Colour } from "./colours";

// Choosing colours for the lines of a search template: the dot beside a line, the
// menu it opens, and the buttons for all lines at once.

const MENU_WIDTH = 164;
const MENU_HEIGHT = 104;

export interface MenuAt {
  position: number;
  colour: Colour | undefined;
  /** Where the dot is on the screen. */
  x: number;
  y: number;
}

/** Where to open the menu of a dot: under it, or above it at the bottom of the window. */
export function menuAt(dot: Element, position: number, colour: Colour | undefined): MenuAt {
  const box = dot.getBoundingClientRect();
  const below = box.bottom + 4;
  return {
    position,
    colour,
    x: Math.max(8, Math.min(box.left, window.innerWidth - MENU_WIDTH - 8)),
    y: below + MENU_HEIGHT > window.innerHeight ? Math.max(8, box.top - MENU_HEIGHT - 4) : below,
  };
}

export function ColourMenu({
  at,
  onChoose,
  onClose,
}: {
  at: MenuAt;
  onChoose: (colour: Colour | null) => void;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useCloseOutside(true, onClose, panel);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    // the menu doesn't move along with the line
    window.addEventListener("scroll", onClose, true);
    return () => window.removeEventListener("scroll", onClose, true);
    // only when it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      ref={panel}
      role="group"
      tabIndex={-1}
      aria-label="Colour of this line"
      dir="ltr"
      className="fixed z-50 rounded outline-none border border-rule-strong bg-raised p-2 shadow-lg"
      style={{ left: at.x, top: at.y, width: MENU_WIDTH }}
    >
      <div className="grid grid-cols-4 justify-items-center gap-1.5">
        {COLOURS.map((colour) => (
          <button
            key={colour}
            type="button"
            title={colour}
            aria-label={colour}
            aria-pressed={at.colour === colour}
            onClick={() => onChoose(colour)}
            className="h-6 w-6 rounded-full border-2 border-raised hover:border-ink aria-pressed:border-ink"
            style={{ background: cssColour(colour) }}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={() => onChoose(null)}
        disabled={!at.colour}
        className="mt-2 w-full rounded px-2 py-0.5 text-[13px] hover:bg-woad-soft disabled:opacity-40"
      >
        No colour
      </button>
    </div>
  );
}

/** *Colour the lines* and *Clear colours*, under a template. */
export function ColourButtons({
  template,
  colours,
  onColours,
}: {
  template: string;
  colours: string | null;
  onColours: (colours: string | null) => void;
}) {
  const lines = atomLines(template).length;
  const chosen = parseColours(colours).size;
  if (!lines) return null;
  const button = "text-woad hover:underline";
  return (
    <div className="-mt-1 flex gap-4 text-[13px]">
      {chosen < lines ? (
        <button
          type="button"
          className={button}
          onClick={() => onColours(colourAll(template, colours))}
          title="Show what each line finds in a colour of its own; click the dot before a line to choose its colour"
        >
          Colour the lines
        </button>
      ) : null}
      {chosen ? (
        <button type="button" className={button} onClick={() => onColours(null)}>
          Clear colours
        </button>
      ) : null}
    </div>
  );
}

/** Set the colour chosen in a menu. */
export function chosen(colours: string | null, at: MenuAt, colour: Colour | null): string | null {
  return setColour(colours, at.position, colour);
}
