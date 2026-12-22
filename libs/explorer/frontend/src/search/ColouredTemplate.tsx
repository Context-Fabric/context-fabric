import { useState } from "react";
import { ColourMenu, chosen, menuAt, type MenuAt } from "./ColourMenu";
import { atomLines, cssColour, parseColours } from "./colours";

/** A template that can only be read (made from search terms), with a dot per line. */
export function ColouredTemplate({
  template,
  colours,
  onColours,
}: {
  template: string;
  colours: string | null;
  onColours: (colours: string | null) => void;
}) {
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const atoms = atomLines(template);
  const shown = parseColours(colours);
  return (
    <div className="shrink-0 overflow-x-auto rounded bg-woad-soft px-2.5 py-1.5 font-mono text-[12px]" title="The search template">
      {template.split("\n").map((line, i) => {
        const position = atoms.indexOf(i) + 1;
        const colour = shown.get(position);
        return (
          <div key={i} className="flex items-center gap-2">
            {position ? (
              <button
                type="button"
                className="line-dot"
                style={colour ? { background: cssColour(colour), borderColor: cssColour(colour) } : undefined}
                aria-label={`Colour of line ${i + 1}${colour ? `: ${colour}` : ""}`}
                title="Colour of this line"
                onClick={(e) => setMenu(menuAt(e.currentTarget, position, colour))}
              />
            ) : (
              <span className="line-dot invisible" />
            )}
            <span className="whitespace-pre">{line || " "}</span>
          </div>
        );
      })}
      {menu ? (
        <ColourMenu
          at={menu}
          onClose={() => setMenu(null)}
          onChoose={(colour) => {
            onColours(chosen(colours, menu, colour));
            setMenu(null);
          }}
        />
      ) : null}
    </div>
  );
}
