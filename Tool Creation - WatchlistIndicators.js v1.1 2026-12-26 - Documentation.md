# WatchlistIndicators.js — Functional & UI Requirements Specification

## 1. Overview & Scope
* **Purpose:** A MediaWiki user script for English Wikipedia (`Special:Watchlist`) that lets users customize the read and unread indicator dots in the modern Watchlist interface (Structured Change Filters / RCFilters) via an interactive OOUI dialog, and explains the selected symbols in the Watchlist's **List of abbreviations** box.
* **Target Execution Page:** `mw.config.get( 'wgCanonicalSpecialPageName' ) === 'Watchlist'` only.
* **Storage Mechanism:** MediaWiki user preferences via `mw.Api().saveOption( 'userjs-watchlist-indicators', JSON.stringify( config ) )` and `mw.user.options.get( 'userjs-watchlist-indicators' )`.
* **Live Page Isolation:** Changes made inside the configuration modal must **not** modify the underlying Watchlist page until the user explicitly clicks **Save**.
* **Theme Adaptation:** The color picker popover and bottom footer bar must automatically follow the user's active Wikipedia light/dark mode preference via MediaWiki Codex CSS custom properties (`--background-color-base`, `--color-base`, `--border-color-base`, etc.) with safe fallbacks.

---

## 2. CSS Injection & Target Selectors
* **Style Element:** Inject and update a single `<style id="wl-indicators-style">` tag in `<head>` on initial page load and upon clicking **Save**.
* **Base Reset Selector:** `.mw-special-Watchlist .mw-rcfilters-ui-highlights-color-none`
  * Clear default MediaWiki circle styling (`background-color: transparent !important`, `border: none !important`, `border-radius: 0 !important`, `width: auto !important`, `height: auto !important`, `line-height: 1 !important`).
* **Unread Indicator Selectors:**
  * `.mw-special-Watchlist .mw-changeslist-watchedunseen .mw-rcfilters-ui-highlights-color-none::before`
  * `.mw-special-Watchlist .mw-changeslist-line-watched .mw-rcfilters-ui-highlights-color-none::before`
* **Already-Read Indicator Selector:**
  * `.mw-special-Watchlist .mw-changeslist-line-not-watched .mw-rcfilters-ui-highlights-color-none::before`
* **Legend Selectors:** The same rules also target the legend entries (Section 4.1), so both always match the Watchlist rows:
  * Unread: `.mw-special-Watchlist .mw-changeslist-legend .wl-legend-unread::before`
  * Already Read: `.mw-special-Watchlist .mw-changeslist-legend .wl-legend-read::before`
* **Sanitization:**
  * Escape backslashes, double quotes, and newlines in `content: "..."`.
  * Validate 6-digit hex color codes (`/^#[0-9A-Fa-f]{6}$/`).

---

## 3. Default Settings
Defaults depend on the user's active Wikipedia light/dark mode (detected the same way as the Live Preview's initial theme: Vector 2022 night mode, OS-synced night mode, or the Dark Mode gadget). Defaults are evaluated when needed, so they always reflect the current theme. Saved user settings always override defaults; defaults only fill in values the user has not saved, and are applied by the **Reset defaults** button.

### 3.1 Dark Mode Defaults
| Setting         | Unread Changes      | Already Read        |
| :-------------- | :------------------ | :------------------ |
| **Symbol**      | `●` (Filled circle) | `●` (Filled circle) |
| **Color (Hex)** | `#FFFFFF`           | `#54595D`           |
| **Size (`em`)** | `1.0`               | `1.0`               |
| **Font Weight** | `normal`            | `normal`            |

### 3.2 Light Mode Defaults
| Setting         | Unread Changes      | Already Read        |
| :-------------- | :------------------ | :------------------ |
| **Symbol**      | `●` (Filled circle) | `○` (Hollow circle) |
| **Color (Hex)** | `#54595D`           | `#5C6165`           |
| **Size (`em`)** | `1.0`               | `1.0`               |
| **Font Weight** | `normal`            | `normal`            |

## 4. Watchlist Trigger Link Placement
* **Primary Location:** Append a **Customize indicators** link (`#ca-wl-indicators`) directly at the end of the horizontal Watchlist navigation tab bar alongside *View watchlist*, *Edit watchlist*, *Manage labels*, *Edit raw watchlist*, and *Clear watchlist* (cloning the adjacent `<li>` / inner `<span>` structure so vertical alignment and spacing match natively).
* **Fallback Location:** If the standard tab list cannot be found (e.g., the skin does not render the *Clear watchlist* tab), append the link (`#ca-wl-indicators`, preceded by ` | `) to the first `.mw-watchlist-toollinks` element instead.
* **Secondary Location:** Always add a **Watchlist indicators** link (`#t-wl-indicators`) to the page's **Tools** menu (`p-tb`) via `mw.util.addPortletLink()`, which opens the same dialog.

---

### 4.1 List of Abbreviations Entries
* **Entries:** Add **Unread changes** and **Already read**, in that order, to the `.mw-changeslist-legend` box.
* **Position:** Directly below **b Bot edit**. If that entry is missing, place them before **(±123)**; if both are missing, at the end of the list.
* **Symbol Appearance:** Each symbol uses the selected character, color, and `normal`/`bold` weight (saved or default), and updates upon **Save** without a page reload.
* **Sizing:** Label text matches the other legend entries. The user's `em` size multiplies the legend's text size (e.g., `1.2em` in a box at 80% of normal text displays at 96%).
* **Labels:** Each label is a link that opens the settings dialog (tooltip `Customize watchlist indicators`). The symbols are hidden from screen readers (`aria-hidden`), which read the labels.
* **Layout:** Each entry starts on its own row, and the symbol's `line-height` is `1`.
* **Redraws:** Re-check on the `wikipage.content` and `structuredChangeFilters.ui.initialized` hooks, never adding duplicate entries.

---

## 5. OOUI Modal Dialog Layout (`WatchlistIndicatorDialog`)
* **Title & Size:** Dialog title is **`Customize Watchlist Indicators`**; the OOUI window size is `medium`.
* **Modal Sizing:** Sized tall enough (`+15px` extra body height) so all form fields, the Live Preview box, and the bottom footer bar fit without vertical or horizontal scrolling.
* **Top-to-Bottom Section Order:**
  1. **Unread Changes Section** (`Unread Changes (Edited since last visit)`)
  2. **Horizontal Divider**
  3. **Already Read Section** (`Already Read (No new edits)`)
  4. **Live Preview Box**
  5. **Pinned Bottom Footer Bar**

### 5.1 Per-Section Form Controls (Unread & Already Read)
1. **Symbol Preset Dropdown:** Curated list of geometric symbols (`●`, `○`, `▵`, `▴`, `△`, `▲`, `◆`, `◇`, `★`, `☆`, `▶`, `▷`, `✓`) plus a `Custom character / emoji...` option.
2. **Custom Symbol Text Input:** Synchronized two-way with the preset dropdown (supports any Unicode symbol or emoji). **Limited to exactly 1 character**: longer typed or pasted input is trimmed to its first visible character (grapheme cluster, so multi-part emoji such as flags count as one). The limit is enforced in script rather than with a native `maxlength`, which would break emoji.
3. **Color Control:**
   * Displays only a single clickable **color swatch button** and synchronized **hex text readout** in the main modal (no swatch grid visible until clicked).
   * Clicking the color swatch opens a floating **popover sub-window** styled with MediaWiki's theme-aware light/dark mode variables:
     * **Unread picker direction:** Opens downward below its swatch button.
     * **Already Read picker direction:** Opens upward above its swatch button so it stays within the modal/viewport without forcing scrolling.
     * **Popover Top Row:** `Quick colors` label on the left and a compact **Done** button on the right on the exact same line (without increasing line height).
     * **Popover Swatch Grid:** 36 common colors arranged in **3 rows × 12 columns** (compact half-width swatches). Clicking a swatch updates the color immediately and keeps the popover open.
     * **Popover Gradient Picker:** Embedded inline **2D saturation/brightness gradient square** directly below the swatch grid.
     * **Popover Hue Row:** A **rainbow hue slider** (0–360) directly below the gradient square, which sets the hue shown in the gradient. If the browser supports the `EyeDropper` API, a compact **💧 eyedropper button** (tooltip `Pick color from screen`) sits on the right of the same row and sets the color from any pixel on screen; the button is omitted when the API is unavailable.
     * **Popover Bottom Row:** Synchronized **HEX**, **R**, **G**, and **B** inputs.
4. **Size & Weight Row (Single Horizontal Line):**
   * **Row Alignment:** Label column compacted (`24%` width) so the **Size (`em`)** field utilizes the horizontal space cleanly and the **Weight** dropdown aligns flush with the right edge of the other fields without triggering horizontal scrolling.
   * **Size (`em`) Input:** `OO.ui.NumberInputWidget` (`min: 0.5`, `max: 2.5`, `step: 0.05`) with **centered text alignment** inside the numeric input box, rounded to 2 decimal places (`Math.round(val * 100) / 100`) to prevent floating-point drift.
   * **Weight Dropdown:** `Normal` / `Bold` placed on the same line immediately beside the Size input, preceded by a small **`Weight:`** text label between the two controls.

### 5.2 Live Preview Box (Below Form Fields)
* **Header Line:** Bold **`Live Preview`**, followed by **three spaces** (`   `), followed by unbolded **`(Watchlist updates after saving)`** on the left, and the theme toggle button on the right.
* **Initial Preview Theme:** Each time the dialog opens, the preview starts on the background matching the user's active Wikipedia theme (dark or light, detected as in Section 3), and the toggle button then switches it independently of the site theme.
* **Theme Toggle Button:**
  * When previewing **Dark Mode**: Label reads `Preview on Light BG`, styled with a **white fill (`#FFFFFF`)** and **black text (`#000000`)**.
  * When previewing **Light Mode**: Label reads `Preview on Dark BG`, styled with a **black fill (`#000000`)** and **white text (`#FFFFFF`)**.
* **Scale & Typography:** Matches the computed `font-size`, `font-family`, and `line-height` of actual Watchlist rows on the page (`1:1` scale).
* **Sample Rows:**
  * **Unread Sample Row:** `[Unread Symbol] 21:05 Example Article (diff | hist) . . (+42) . . EditorName` — **`Example Article` renders in regular (`normal`) font weight.**
  * **Read Sample Row:** `[Read Symbol] 19:40 Visited Article (diff | hist) . . (-12) . . AnotherEditor` — **`Visited Article` renders in regular (`normal`) font weight.**

### 5.3 Pinned Bottom Footer Bar
* **Anchoring & Tight Framing:** Housed inside a fixed bottom footer container (`$foot`) framed at the bottom of the dialog with a top border (`1px solid`) and **zero vertical or outer padding** so the footer height matches the buttons and never shifts when inner body elements expand or contract.
* **Controls & Edge Alignment:**
  * **Bottom-Left Edge:** **Reset defaults** button (restores the defaults for the active light/dark mode, per Section 3) flush against the bottom-left corner of the modal border.
  * **Right:** Bold **Cancel** text link (`font-weight: bold`), positioned immediately to the left of the **Save** button.
  * **Bottom-Right Edge:** Primary **Save** button flush against the bottom-right corner of the modal border (persists JSON via `mw.Api().saveOption()`, updates live Watchlist and legend CSS, shows a MediaWiki success notification, and closes the dialog).

---

## 6. Code Structure & Documentation Preferences
* Avoid raw angle-bracket HTML strings (e.g., `'<div>'`) inside JS; use `document.createElement(...)` helpers.
* Keep code cleanly commented with JSDoc and inline explanations once UI tweaks are finalized.
