# Roadvant web design

Keep routine work easy to scan. Give priority to the exception, its consequence and the action a dispatcher can take.

## Shared rules

- Mark the active navigation item with a tinted indigo background and an inset rule. Give keyboard focus a distinct outline.
- Show secondary row menus on hover or keyboard focus. Keep them visible on small screens and touch devices.
- Show Save and Discard only while a settings form has edits or a save is in progress.

- Use the warm neutral canvas and white cards in light mode. Use the matching dark theme tokens. Keep dividers subtle and avoid borders around notes inside a card.
- Use navy for the primary action and indigo for selection, focus and links. Reserve red and amber for issues and green for good outcomes. Pair color with text. A late pickup needs one alert with the delay and the relevant action. Skip a second “Late” badge beside the title.
- Use Geist for labels and content, Geist Mono for identifiers and tabular figures for comparable values. Use 24px list titles, 14px body text and 13px supporting text.
- Space related controls in 4px increments. Start with 8px between controls, 16px between sections and 24px desktop page gutters. Use 8px corners for controls, 12px for cards and 16px for dialogs.
- Use Search Roadvant for global search and a filter icon for list fields. Press / to focus the list filter and Escape to clear it. Place local search next to filters and a single primary action. Align them at 36px on desktop and 44px on phones. Use a soft indigo count for unread notifications and reserve warning colors for work that needs attention. Show breadcrumbs when they provide a path back.
- Default directory and Dispatch lists to Comfortable with 64px rows. Offer Compact in Display and preserve both lines of information. Remember density and hidden columns per list in the browser. Reset restores the defaults.
- Keep counts beside tab labels without extra pills. Fade the edge of a scrolling tab strip only when more tabs are available in that direction. Hide unavailable pagination and let users change page size when a smaller size would split the list.
- Use a shared illustration and a short heading for empty lists. Offer a relevant next step such as clearing a search. Use the compact version inside cards.
- Keep route markers readable against a muted light map or a navy dark map. Keep status and actions available outside the map.

Use [styles.css](../../apps/web/src/styles.css) for tokens and [shared components](../../apps/web/src/components/app/) for layout. Check changes on a busy dispatch board, a short customer list and a late load. Verify narrow layouts, keyboard focus and both themes before shipping.
