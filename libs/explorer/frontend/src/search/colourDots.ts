import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { type EditorView, gutter, GutterMarker } from "@codemirror/view";
import { atomLines, cssColour, type Colour, type Colours } from "./colours";

// The dots beside the lines of the template editor (CodeMirror).

/** Show other colours. */
export const setDotColours = StateEffect.define<Colours>();

interface Dots {
  /** Per line (from 0) that finds something: its position in the result, from 1. */
  positions: Map<number, number>;
  colours: Colours;
}

const positionsOf = (template: string) => new Map(atomLines(template).map((line, i) => [line, i + 1]));

const dots = StateField.define<Dots>({
  create: (state) => ({ positions: positionsOf(state.doc.toString()), colours: new Map() }),
  update(value, tr) {
    let next = value;
    if (tr.docChanged) next = { ...next, positions: positionsOf(tr.state.doc.toString()) };
    for (const effect of tr.effects) if (effect.is(setDotColours)) next = { ...next, colours: effect.value };
    return next;
  },
});

class Dot extends GutterMarker {
  constructor(readonly colour: Colour | undefined) {
    super();
  }
  eq(other: Dot) {
    return other.colour === this.colour;
  }
  toDOM() {
    const button = document.createElement("button");
    button.type = "button";
    // the gutter is hidden from screen readers; *Colour the lines* is under the editor
    button.tabIndex = -1;
    button.className = "line-dot";
    button.title = "Colour of this line";
    if (this.colour) button.style.background = button.style.borderColor = cssColour(this.colour);
    return button;
  }
}

/** The dots; `onDot` is told which one is clicked. */
export function colourDots(onDot: (dot: Element, position: number, colour: Colour | undefined) => void): Extension {
  const at = (view: EditorView, from: number) => {
    const { positions, colours } = view.state.field(dots);
    const position = positions.get(view.state.doc.lineAt(from).number - 1);
    return position === undefined ? null : { position, colour: colours.get(position) };
  };
  return [
    dots,
    gutter({
      class: "cm-line-dots",
      lineMarker: (view, block) => {
        const line = at(view, block.from);
        return line ? new Dot(line.colour) : null;
      },
      lineMarkerChange: (update) => update.startState.field(dots) !== update.state.field(dots),
      initialSpacer: () => new Dot(undefined),
      domEventHandlers: {
        // the click opens the menu; pressing doesn't take the cursor out of the text
        mousedown: (_view, _block, event) => {
          if (!(event.target as Element).closest(".line-dot")) return false;
          event.preventDefault();
          return true;
        },
        click: (view, block, event) => {
          const dot = (event.target as Element).closest(".line-dot");
          const line = at(view, block.from);
          if (!dot || !line) return false;
          onDot(dot, line.position, line.colour);
          return true;
        },
      },
    }),
  ];
}
