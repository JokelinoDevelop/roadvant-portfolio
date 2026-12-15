/** A rectangle in pixels from a container's top left corner. */
export type MapArea = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type MapHeaderParts = {
  /** The map's box, which the areas are measured in. */
  container: Element;
  /** The headline: its words are kept clear, wherever they wrap. */
  text: Element;
  /** The white card beside the headline. */
  card: Element | null;
  /** A row of buttons under the headline, inside `text`. */
  actions?: Element | null;
};

/** Space kept between a drawing and the edge, the words or the card. */
const GAP_PX = 24;
/** Areas narrower or shorter than this are not worth drawing in. */
const MIN_SIDE_PX = 100;

/**
 * The parts of a map header that its headline and card leave free, measured
 * from the rendered page: beside the headline's words (up to the card),
 * below them (above the buttons) and below them right of the buttons. A title can wrap to one line or three and
 * the card's width depends on the panel, so nothing here is assumed. Empty
 * when the card sits under the map (a phone), as nothing then covers it.
 */
export function mapHeaderFreeAreas({
  container,
  text,
  card,
  actions = null,
}: MapHeaderParts): MapArea[] {
  const origin = container.getBoundingClientRect();
  const words = textBounds(text, origin, actions);
  const cardBox = card
    ? relativeTo(origin, card.getBoundingClientRect())
    : null;
  const actionsBox = actions
    ? relativeTo(origin, actions.getBoundingClientRect())
    : null;

  if (!words || (cardBox && cardBox.top >= origin.height)) {
    return [];
  }

  const right = (cardBox?.left ?? origin.width) - GAP_PX;
  const besideLeft = words.right + GAP_PX;
  // Beside the words, the buttons only matter if they reach that far.
  const besideBottom =
    actionsBox && actionsBox.right > besideLeft
      ? actionsBox.top - GAP_PX
      : origin.height - GAP_PX;

  const areas: MapArea[] = [
    { bottom: besideBottom, left: besideLeft, right, top: GAP_PX },
    {
      bottom: (actionsBox?.top ?? origin.height) - GAP_PX,
      left: GAP_PX,
      right,
      top: words.bottom + GAP_PX,
    },
  ];

  if (actionsBox) {
    // Below the words and right of the buttons, down to the bottom edge.
    areas.push({
      bottom: origin.height - GAP_PX,
      left: actionsBox.right + GAP_PX,
      right,
      top: words.bottom + GAP_PX,
    });
  }

  return areas.filter(
    (area) =>
      area.right - area.left >= MIN_SIDE_PX &&
      area.bottom - area.top >= MIN_SIDE_PX
  );
}

function relativeTo(origin: DOMRect, rect: DOMRect): MapArea {
  return {
    bottom: rect.bottom - origin.top,
    left: rect.left - origin.left,
    right: rect.right - origin.left,
    top: rect.top - origin.top,
  };
}

/**
 * The box around an element's words. A heading is a full-width block, so
 * its own box says nothing about where the text ends; each text node's box
 * does. Words inside `skip` (the buttons) are left out.
 */
function textBounds(
  element: Element,
  origin: DOMRect,
  skip: Element | null
): MapArea | null {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let bounds: MapArea | null = null;

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim() || skip?.contains(node)) {
      continue;
    }

    range.selectNodeContents(node);

    for (const rect of range.getClientRects()) {
      const box = relativeTo(origin, rect);

      bounds = bounds
        ? {
            bottom: Math.max(bounds.bottom, box.bottom),
            left: Math.min(bounds.left, box.left),
            right: Math.max(bounds.right, box.right),
            top: Math.min(bounds.top, box.top),
          }
        : box;
    }
  }

  return bounds;
}
