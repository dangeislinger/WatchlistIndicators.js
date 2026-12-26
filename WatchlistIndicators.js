/**
 * WatchlistIndicators.js
 * ----------------------
 * A MediaWiki user script for English Wikipedia (Special:Watchlist) that lets editors
 * customize the read and unread indicator icons in the modern Watchlist interface
 * (Structured Change Filters / RCFilters) via an interactive OOUI settings dialog.
 * Default symbols and colors adapt automatically to the user's light/dark mode.
 *
 * Key Features:
 * - Injects a "Customize indicators" link directly into the Watchlist navigation tab bar
 *   (with a fallback link in the page's "Tools" menu).
 * - Opens an OOUI modal dialog to configure symbols/emojis, colors, font sizes, and weights
 *   independently for unread and already-read watchlist entries.
 * - Includes an isolated Dark/Light live preview box that automatically detects the user's
 *   active Wikipedia theme and leaves the live Watchlist untouched until "Save" is clicked.
 * - Adds "Unread changes" and "Already read" entries to the Watchlist's "List of abbreviations"
 *   box, showing the selected symbols; each label opens the settings dialog.
 * - Saves preferences cleanly to the user's MediaWiki account via mw.Api().saveOption().
 *
 * Installation:
 * Add the following line to your Special:MyPage/common.js:
 *   mw.loader.load( '/w/index.php?title=User:Widgetkid/WatchlistIndicators.js&action=raw&ctype=text/javascript' ); // Backlink: [[User:Widgetkid/WatchlistIndicators.js]]
 * Or:
 *   importScript( 'User:Widgetkid/WatchlistIndicators.js' );
 */

(function () {
    'use strict';

    // Guard clause: Stop immediately if the user is on any page other than Special:Watchlist.
    // This prevents unnecessary resource loading or DOM queries across the rest of Wikipedia.
    if (mw.config.get('wgCanonicalSpecialPageName') !== 'Watchlist') {
        return;
    }

    // The preference key under which user settings are stored in MediaWiki's database.
    // MediaWiki requires all custom user-script preference keys to begin with "userjs-".
    var OPTION_KEY = 'userjs-watchlist-indicators';

    // Default indicator settings for Dark Mode. Also used when the user runs the script for
    // the first time or clicks the "Reset defaults" button while Wikipedia is in dark mode.
    var DEFAULTS_DARK = {
        unreadSymbol: '●',
        unreadColor: '#FFFFFF',
        unreadSize: 1.0,
        unreadWeight: 'normal',
        readSymbol: '●',
        readColor: '#54595D',
        readSize: 1.0,
        readWeight: 'normal'
    };

    // Default indicator settings for Light Mode: filled circle for unread, hollow circle for read.
    var DEFAULTS_LIGHT = {
        unreadSymbol: '●',
        unreadColor: '#54595D',
        unreadSize: 1.0,
        unreadWeight: 'normal',
        readSymbol: '○',
        readColor: '#5C6165',
        readSize: 1.0,
        readWeight: 'normal'
    };

    /**
     * Returns a fresh copy of the default configuration matching the user's active
     * Wikipedia light/dark mode. Evaluated at call time so it always reflects the current theme.
     *
     * @return {Object} Default configuration object for the active theme
     */
    function getDefaultConfig() {
        return $.extend({}, detectPreferredTheme() === 'dark' ? DEFAULTS_DARK : DEFAULTS_LIGHT);
    }

    // Curated list of geometric Unicode symbols shown in the "Symbol preset" dropdowns.
    // Selecting "CUSTOM" lets the user type any arbitrary Unicode character or emoji.
    var SYMBOL_PRESETS = [
        { data: '●', label: '●  Filled circle' },
        { data: '○', label: '○  Hollow circle' },
        { data: '▵', label: '▵  Small hollow triangle (up)' },
        { data: '▴', label: '▴  Small filled triangle (up)' },
        { data: '△', label: '△  Large hollow triangle (up)' },
        { data: '▲', label: '▲  Large filled triangle (up)' },
        { data: '◆', label: '◆  Filled diamond' },
        { data: '◇', label: '◇  Hollow diamond' },
        { data: '★', label: '★  Filled star' },
        { data: '☆', label: '☆  Hollow star' },
        { data: '▶', label: '▶  Filled right triangle' },
        { data: '▷', label: '▷  Hollow right triangle' },
        { data: '✓', label: '✓  Checkmark' },
        { data: 'CUSTOM', label: 'Custom character / emoji...' }
    ];

    // 36 quick-pick hex colors arranged in a 3-row x 12-column grid inside the color popover.
    // Covers grayscale tones (for subtle read indicators) and vibrant colors (for unread alerts).
    var COLOR_SWATCHES = [
        '#FFFFFF', '#EAECF0', '#C8CCD1', '#A2A9B1', '#72777D', '#54595D', '#202122', '#000000', '#FFEBEE', '#FFCDD2', '#EF5350', '#D32F2F',
        '#FFE600', '#FFD700', '#FFF176', '#FBC02D', '#FF9800', '#F57C00', '#E65100', '#8D6E63', '#E8F5E9', '#A5D6A7', '#4E8C62', '#2E7D32',
        '#00E676', '#00BFA5', '#00BCD4', '#0097A7', '#E3F2FD', '#90CAF9', '#42A5F5', '#1E88E5', '#3366CC', '#5C6BC0', '#AB47BC', '#EC407A'
    ];

    /**
     * Helper function to create a jQuery-wrapped DOM element using document.createElement().
     * Avoids raw HTML tag strings so the script remains clean and safe from HTML parsing quirks.
     *
     * @param {string} tagName The HTML tag name to create (e.g., 'div', 'span', 'button')
     * @return {jQuery} A jQuery object wrapping the newly created element
     */
    function el(tagName) {
        return $(document.createElement(tagName));
    }

    /**
     * Parses a numeric font-size value and rounds it strictly to 2 decimal places.
     * Prevents JavaScript floating-point arithmetic drift (such as 1.7000000000000002)
     * when stepping up or down by 0.05 in the NumberInputWidget.
     *
     * @param {string|number} val The candidate size value
     * @param {number} fallback Safe default size if the input is not a valid number
     * @return {number} Clean rounded size value
     */
    function cleanSize(val, fallback) {
        var n = parseFloat(val);
        if (isNaN(n)) {
            return fallback;
        }
        return Math.round(n * 100) / 100;
    }

    /**
     * Returns only the first visible character (grapheme cluster) of a string.
     * Used to cap the Custom symbol input at exactly 1 character. A native maxlength="1"
     * would break emoji (which occupy 2+ UTF-16 code units), so the limit is enforced here
     * instead. Uses Intl.Segmenter where available so multi-part emoji (flags, skin tones,
     * joined sequences) count as one character; otherwise falls back to a code-point split.
     *
     * @param {string} str Raw text typed or pasted into the symbol input
     * @return {string} The first character, or an empty string if the input is empty
     */
    function firstGlyph(str) {
        var text = String(str || '');
        if (!text) {
            return '';
        }
        if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
            var first = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
                .segment(text)[Symbol.iterator]().next();
            return first.done ? '' : first.value.segment;
        }
        return Array.from(text)[0] || '';
    }

    /**
     * Retrieves the user's saved configuration JSON from MediaWiki's client-side user options
     * and merges it with getDefaultConfig() so any missing or newly added properties have safe defaults.
     *
     * @return {Object} Complete configuration object
     */
    function getSavedConfig() {
        var raw = mw.user.options.get(OPTION_KEY);
        if (!raw) {
            return getDefaultConfig();
        }
        try {
            var parsed = JSON.parse(raw);
            return $.extend(getDefaultConfig(), parsed);
        } catch (e) {
            // If stored JSON was somehow corrupted, fall back gracefully to defaults.
            return getDefaultConfig();
        }
    }

    /**
     * Escapes backslashes, double quotes, and newlines inside user-entered symbol strings
     * so they cannot break out of the CSS `content: "..."` rule.
     *
     * @param {string} str Raw symbol or emoji string
     * @return {string} CSS-safe escaped string
     */
    function escapeCssContent(str) {
        return String(str || '')
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"')
            .replace(/\n/g, '');
    }

    /**
     * Validates that a color string is a standard 6-digit hex code (e.g., #FFE600)
     * and normalizes it to uppercase. Returns the fallback if invalid.
     *
     * @param {string} color Candidate hex color string
     * @param {string} fallback Safe default hex color
     * @return {string} Validated uppercase hex color
     */
    function sanitizeColor(color, fallback) {
        return /^#[0-9A-Fa-f]{6}$/.test(color) ? color.toUpperCase() : fallback;
    }

    /**
     * Converts a 6-digit hex color string into an { r, g, b } object (0-255 per channel).
     * Used to populate the R, G, and B numeric inputs in the color picker popover.
     *
     * @param {string} hex 6-digit hex color string
     * @return {Object} Object containing integer r, g, and b properties
     */
    function hexToRgb(hex) {
        var clean = sanitizeColor(hex, '#FFFFFF').slice(1);
        var num = parseInt(clean, 16);
        return {
            r: (num >> 16) & 255,
            g: (num >> 8) & 255,
            b: num & 255
        };
    }

    /**
     * Converts individual R, G, and B channel values (0-255) into a 6-digit uppercase hex string.
     * Clamps out-of-range numbers safely to [0, 255].
     *
     * @param {number|string} r Red channel (0-255)
     * @param {number|string} g Green channel (0-255)
     * @param {number|string} b Blue channel (0-255)
     * @return {string} Formatted hex color string (e.g., "#3366CC")
     */
    function rgbToHex(r, g, b) {
        var clamp = function (v) {
            var n = Math.max(0, Math.min(255, Math.round(Number(v) || 0)));
            return ('0' + n.toString(16)).slice(-2).toUpperCase();
        };
        return '#' + clamp(r) + clamp(g) + clamp(b);
    }

    /**
     * Converts a 6-digit hex color into HSV (Hue 0-360, Saturation 0-1, Value/Brightness 0-1).
     * Drives the 2D saturation/brightness cursor position and the rainbow hue slider.
     *
     * @param {string} hex 6-digit hex color string
     * @return {Object} Object containing h, s, and v properties
     */
    function hexToHsv(hex) {
        var rgb = hexToRgb(hex);
        var r = rgb.r / 255;
        var g = rgb.g / 255;
        var b = rgb.b / 255;
        var max = Math.max(r, g, b);
        var min = Math.min(r, g, b);
        var d = max - min;
        var h = 0;
        var s = max === 0 ? 0 : d / max;
        var v = max;

        if (max !== min) {
            if (max === r) {
                h = (g - b) / d + (g < b ? 6 : 0);
            } else if (max === g) {
                h = (b - r) / d + 2;
            } else {
                h = (r - g) / d + 4;
            }
            h /= 6;
        }
        return { h: h * 360, s: s, v: v };
    }

    /**
     * Converts HSV coordinates back into a 6-digit uppercase hex color string.
     * Called when the user clicks/drags inside the 2D gradient square or moves the hue slider.
     *
     * @param {number} h Hue (0-360)
     * @param {number} s Saturation (0-1)
     * @param {number} v Value/Brightness (0-1)
     * @return {string} Formatted hex color string
     */
    function hsvToHex(h, s, v) {
        var c = v * s;
        var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
        var m = v - c;
        var r = 0, g = 0, b = 0;

        if (h < 60) { r = c; g = x; b = 0; }
        else if (h < 120) { r = x; g = c; b = 0; }
        else if (h < 180) { r = 0; g = c; b = x; }
        else if (h < 240) { r = 0; g = x; b = c; }
        else if (h < 300) { r = x; g = 0; b = c; }
        else { r = c; g = 0; b = x; }

        return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
    }

    /**
     * Detects whether the user's current Wikipedia interface is in dark mode or light mode
     * so the Live Preview box automatically opens on a matching background.
     * Supports Vector 2022 explicit night mode, OS-synced night mode, and the Dark Mode gadget.
     *
     * @return {string} 'dark' or 'light'
     */
    function detectPreferredTheme() {
        var htmlEl = document.documentElement;
        if (
            htmlEl.classList.contains('skin-theme-clientpref-night') ||
            htmlEl.classList.contains('client-darkmode')
        ) {
            return 'dark';
        }
        if (
            htmlEl.classList.contains('skin-theme-clientpref-os') &&
            window.matchMedia &&
            window.matchMedia('(prefers-color-scheme: dark)').matches
        ) {
            return 'dark';
        }
        return 'light';
    }

    /**
     * Generates the CSS rules for the Watchlist read/unread indicators and writes them
     * into a dedicated <style id="wl-indicators-style"> element in the document <head>.
     * Runs once on page load and is only re-run when the user clicks "Save".
     *
     * @param {Object} config Configuration object containing symbol, color, size, and weight
     */
    function applyStylesToWatchlist(config) {
        var unreadSym = escapeCssContent(config.unreadSymbol);
        var readSym = escapeCssContent(config.readSymbol);
        var unreadColor = sanitizeColor(config.unreadColor, getDefaultConfig().unreadColor);
        var readColor = sanitizeColor(config.readColor, getDefaultConfig().readColor);
        var unreadSize = cleanSize(config.unreadSize, getDefaultConfig().unreadSize);
        var readSize = cleanSize(config.readSize, getDefaultConfig().readSize);
        var unreadWeight = config.unreadWeight === 'bold' ? 'bold' : 'normal';
        var readWeight = config.readWeight === 'bold' ? 'bold' : 'normal';

        var css = [
            '/* Strip MediaWiki default circle border/background from the RCFilters highlight dot */',
            '.mw-special-Watchlist .mw-rcfilters-ui-highlights-color-none {',
            '    background-color: transparent !important;',
            '    border: none !important;',
            '    border-radius: 0 !important;',
            '    width: auto !important;',
            '    height: auto !important;',
            '    line-height: 1 !important;',
            '}',
            '/* Unread watchlist rows (edited since user last visited) */',
            '.mw-special-Watchlist .mw-changeslist-watchedunseen .mw-rcfilters-ui-highlights-color-none::before,',
            '.mw-special-Watchlist .mw-changeslist-line-watched .mw-rcfilters-ui-highlights-color-none::before,',
            '.mw-special-Watchlist .mw-changeslist-legend .wl-legend-unread::before {',
            '    content: "' + unreadSym + '";',
            '    color: ' + unreadColor + ';',
            '    font-weight: ' + unreadWeight + ';',
            '    font-size: ' + unreadSize + 'em;',
            '}',
            '/* Already-read watchlist rows */',
            '.mw-special-Watchlist .mw-changeslist-line-not-watched .mw-rcfilters-ui-highlights-color-none::before,',
            '.mw-special-Watchlist .mw-changeslist-legend .wl-legend-read::before {',
            '    content: "' + readSym + '";',
            '    color: ' + readColor + ';',
            '    font-weight: ' + readWeight + ';',
            '    font-size: ' + readSize + 'em;',
            '}',
            '/* Legend box: start each entry on its own row, even next to an oversized symbol */',
            '.mw-special-Watchlist .mw-changeslist-legend .wl-legend-term {',
            '    clear: left;',
            '}',
            '.mw-special-Watchlist .mw-changeslist-legend .wl-legend-term span::before {',
            '    line-height: 1;',
            '}'
        ].join('\n');

        // Reuse the existing style tag if present; otherwise create and append it to <head>.
        var $styleTag = $('#wl-indicators-style');
        if (!$styleTag.length) {
            $styleTag = el('style').attr('id', 'wl-indicators-style').appendTo('head');
        }
        $styleTag.text(css);
    }

    /**
     * Injects structural helper CSS for the OOUI settings modal:
     * - Centers numbers inside the Size input boxes.
     * - Compacts the Size label column so Size + Weight fit on one row without horizontal scroll.
     * - Styles the rainbow hue slider track and removes extra padding around the pinned footer.
     */
    function injectDialogHelperCss() {
        if ($('#wl-indicators-dialog-css').length) {
            return;
        }
        var dialogCss = [
            '.wl-size-input input {',
            '    text-align: center !important;',
            '}',
            '.wl-size-weight-field .oo-ui-fieldLayout-header {',
            '    width: 24% !important;',
            '    min-width: 82px !important;',
            '    padding-right: 8px !important;',
            '}',
            '.wl-size-weight-field .oo-ui-fieldLayout-field {',
            '    width: 76% !important;',
            '}',
            '.wl-dialog-foot {',
            '    padding: 0 !important;',
            '    margin: 0 !important;',
            '}',
            '.wl-footer-bar .oo-ui-buttonElement {',
            '    margin: 0 !important;',
            '}',
            '.wl-footer-bar .oo-ui-buttonElement-button {',
            '    border-radius: 0 !important;',
            '    margin: 0 !important;',
            '}',
            '.wl-hue-slider {',
            '    -webkit-appearance: none;',
            '    appearance: none;',
            '    width: 100%;',
            '    height: 12px;',
            '    border-radius: 3px;',
            '    border: 1px solid var(--border-color-base, #a2a9b1);',
            '    background: linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%);',
            '    cursor: pointer;',
            '    margin: 0;',
            '    padding: 0;',
            '}',
            '.wl-hue-slider::-webkit-slider-thumb {',
            '    -webkit-appearance: none;',
            '    appearance: none;',
            '    width: 12px;',
            '    height: 16px;',
            '    border-radius: 2px;',
            '    background: #ffffff;',
            '    border: 1px solid #202122;',
            '    box-shadow: 0 0 2px rgba(0, 0, 0, 0.5);',
            '    cursor: pointer;',
            '}',
            '.wl-hue-slider::-moz-range-thumb {',
            '    width: 12px;',
            '    height: 16px;',
            '    border-radius: 2px;',
            '    background: #ffffff;',
            '    border: 1px solid #202122;',
            '    box-shadow: 0 0 2px rgba(0, 0, 0, 0.5);',
            '    cursor: pointer;',
            '}'
        ].join('\n');
        el('style').attr('id', 'wl-indicators-dialog-css').text(dialogCss).appendTo('head');
    }

    /**
     * Reads the computed font-size, font-family, and line-height from an actual Watchlist row
     * on the page so the Live Preview box renders at an exact 1:1 visual scale.
     *
     * @return {Object} Object with fontSize, fontFamily, and lineHeight CSS strings
     */
    function getWatchlistFontMetrics() {
        var $sample = $('.mw-special-Watchlist .mw-changeslist-line, .mw-special-Watchlist .mw-enhanced-rc').first();
        if ($sample.length) {
            return {
                fontSize: $sample.css('font-size') || '14px',
                fontFamily: $sample.css('font-family') || 'sans-serif',
                lineHeight: $sample.css('line-height') || '1.5'
            };
        }
        return {
            fontSize: '14px',
            fontFamily: 'sans-serif',
            lineHeight: '1.5'
        };
    }

    // Apply saved indicator styles immediately on page load before OOUI finishes loading.
    applyStylesToWatchlist(getSavedConfig());

    // Load MediaWiki API utilities and OOUI dialog/widget libraries asynchronously.
    mw.loader.using([
        'mediawiki.api',
        'mediawiki.util',
        'oojs-ui-core',
        'oojs-ui-widgets',
        'oojs-ui-windows'
    ]).then(function () {
        injectDialogHelperCss();

        // Tracks whichever color picker popover is currently open so clicking outside
        // or opening the other color picker closes the previous one cleanly.
        var activePopover = null;

        function closeActivePopover() {
            if (activePopover) {
                activePopover.hide();
                activePopover = null;
            }
        }

        // Close any open color popover when the user clicks outside of it.
        $(document).on('mousedown.wlColorPopover', function (e) {
            if (activePopover && !$(e.target).closest('.wl-color-picker-wrap').length) {
                closeActivePopover();
            }
        });

        /**
         * Creates a custom color-picker widget consisting of:
         * 1. A clickable color swatch button + hex readout in the main form.
         * 2. A theme-aware floating popover containing:
         *    - Top row: "Quick colors" title + inline "Done" button.
         *    - 3x12 grid of 36 preset color swatches.
         *    - 2D saturation/brightness gradient square with draggable cursor.
         *    - Rainbow hue slider + optional browser EyeDropper button.
         *    - Bottom row: Synchronized HEX, R, G, and B inputs.
         *
         * @param {string} initialHex Initial 6-digit hex color
         * @param {boolean} openUpward True to open the popover above the swatch button
         * @param {Function} onChange Callback invoked whenever the selected color changes
         * @return {Object} Controller object exposing $element, getValue(), and setValue()
         */
        function createColorControl(initialHex, openUpward, onChange) {
            var currentHex = sanitizeColor(initialHex, '#FFFFFF');
            var hsv = hexToHsv(currentHex);
            // Default neutral grays to a warm yellow hue so the 2D gradient box stays colorful.
            if (hsv.s === 0) {
                hsv.h = 48;
            }

            var $wrap = el('div').addClass('wl-color-picker-wrap').css({
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px'
            });

            // Clickable color preview square shown in the main modal row.
            var $swatchBtn = el('button').attr('type', 'button').css({
                width: '32px',
                height: '28px',
                borderRadius: '3px',
                border: '1px solid var(--border-color-base, #72777d)',
                backgroundColor: currentHex,
                cursor: 'pointer',
                padding: '0'
            });

            // Monospace hex readout displayed next to the swatch button.
            var $hexLabel = el('span').css({
                fontFamily: 'monospace',
                fontSize: '0.9em',
                minWidth: '64px',
                color: 'var(--color-base, inherit)'
            }).text(currentHex);

            // Floating popover container styled with MediaWiki Codex light/dark theme variables.
            var $popover = el('div').css({
                display: 'none',
                position: 'absolute',
                left: '0',
                zIndex: 1000,
                width: '268px',
                padding: '10px',
                backgroundColor: 'var(--background-color-base, #ffffff)',
                color: 'var(--color-base, #202122)',
                border: '1px solid var(--border-color-base, #a2a9b1)',
                borderRadius: '4px',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)'
            });

            // Position the popover either above (Already Read) or below (Unread) the swatch button.
            if (openUpward) {
                $popover.css('bottom', '34px');
            } else {
                $popover.css('top', '34px');
            }

            // Popover header: "Quick colors" on the left, compact "Done" button on the right.
            var $popHeader = el('div').css({
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px',
                lineHeight: '1.2'
            });

            var $popTitle = el('span').css({
                fontSize: '0.8em',
                fontWeight: 'bold',
                color: 'var(--color-subtle, #54595d)'
            }).text('Quick colors');

            var $doneBtn = el('button').attr('type', 'button').css({
                fontSize: '0.78em',
                fontWeight: 'bold',
                padding: '1px 7px',
                border: '1px solid var(--border-color-base, #a2a9b1)',
                borderRadius: '2px',
                backgroundColor: 'var(--background-color-interactive, #f8f9fa)',
                color: 'var(--color-base, #202122)',
                cursor: 'pointer',
                lineHeight: '1.2'
            }).text('Done').on('click', function (e) {
                e.stopPropagation();
                closeActivePopover();
            });

            $popHeader.append($popTitle, $doneBtn);

            // 3x12 grid of 36 quick-pick color swatches.
            var $grid = el('div').css({
                display: 'grid',
                gridTemplateColumns: 'repeat(12, 1fr)',
                gap: '3px',
                marginBottom: '8px'
            });

            var swatchEls = [];
            COLOR_SWATCHES.forEach(function (hex) {
                var $cell = el('button').attr('type', 'button').attr('title', hex).css({
                    width: '100%',
                    height: '15px',
                    padding: '0',
                    borderRadius: '2px',
                    border: '1px solid var(--border-color-base, #a2a9b1)',
                    backgroundColor: hex,
                    cursor: 'pointer'
                }).on('click', function (e) {
                    e.stopPropagation();
                    // Apply swatch color immediately while leaving the popover open.
                    setColor(hex, true);
                });
                swatchEls.push({ hex: hex, $el: $cell });
                $grid.append($cell);
            });

            // 2D Saturation (left-to-right) and Brightness/Value (top-to-bottom) gradient box.
            var $svBox = el('div').css({
                position: 'relative',
                width: '100%',
                height: '82px',
                borderRadius: '3px',
                border: '1px solid var(--border-color-base, #a2a9b1)',
                marginBottom: '6px',
                cursor: 'crosshair',
                backgroundColor: hsvToHex(hsv.h, 1, 1)
            });

            var $whiteGrad = el('div').css({
                position: 'absolute',
                inset: '0',
                background: 'linear-gradient(to right, #ffffff, rgba(255,255,255,0))'
            });

            var $blackGrad = el('div').css({
                position: 'absolute',
                inset: '0',
                background: 'linear-gradient(to top, #000000, rgba(0,0,0,0))'
            });

            var $cursor = el('div').css({
                position: 'absolute',
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                border: '2px solid #ffffff',
                boxShadow: '0 0 2px #000000',
                transform: 'translate(-5px, -5px)',
                pointerEvents: 'none'
            });

            $svBox.append($whiteGrad, $blackGrad, $cursor);

            // Converts mouse coordinates inside the 2D gradient box into saturation/value updates.
            function handleSvDrag(clientX, clientY) {
                var rect = $svBox[0].getBoundingClientRect();
                var x = Math.max(0, Math.min(rect.width, clientX - rect.left));
                var y = Math.max(0, Math.min(rect.height, clientY - rect.top));
                hsv.s = x / rect.width;
                hsv.v = 1 - (y / rect.height);
                setColor(hsvToHex(hsv.h, hsv.s, hsv.v), false);
            }

            $svBox.on('mousedown', function (e) {
                e.preventDefault();
                handleSvDrag(e.clientX, e.clientY);
                $(document).on('mousemove.wlSvDrag', function (ev) {
                    handleSvDrag(ev.clientX, ev.clientY);
                }).one('mouseup.wlSvDrag', function () {
                    $(document).off('mousemove.wlSvDrag');
                });
            });

            // Middle control row: Rainbow Hue Slider + optional screen EyeDropper button.
            var $hueRow = el('div').css({
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginBottom: '8px'
            });

            var $hueSlider = el('input')
                .addClass('wl-hue-slider')
                .attr('type', 'range')
                .attr('min', '0')
                .attr('max', '360')
                .val(Math.round(hsv.h))
                .on('input change', function () {
                    hsv.h = Number($(this).val()) % 360;
                    setColor(hsvToHex(hsv.h, hsv.s, hsv.v), false);
                });

            $hueRow.append($hueSlider);

            // Only render the screen eyedropper button if the user's browser supports EyeDropper API.
            if (typeof window.EyeDropper === 'function') {
                var $eyeBtn = el('button')
                    .attr('type', 'button')
                    .attr('title', 'Pick color from screen')
                    .css({
                        padding: '1px 5px',
                        fontSize: '0.85em',
                        lineHeight: '1.2',
                        border: '1px solid var(--border-color-base, #a2a9b1)',
                        borderRadius: '2px',
                        backgroundColor: 'var(--background-color-interactive, #f8f9fa)',
                        color: 'var(--color-base, #202122)',
                        cursor: 'pointer',
                        flexShrink: '0'
                    })
                    .text('💧')
                    .on('click', function (e) {
                        e.stopPropagation();
                        var eyeDropper = new window.EyeDropper();
                        eyeDropper.open().then(function (result) {
                            if (result && result.sRGBHex) {
                                setColor(result.sRGBHex.toUpperCase(), true);
                            }
                        }).catch(function () {
                            // User pressed Escape to cancel screen sampling; ignore safely.
                        });
                    });
                $hueRow.append($eyeBtn);
            }

            // Bottom row: Synchronized HEX, R, G, and B text inputs.
            var $inputsRow = el('div').css({
                display: 'grid',
                gridTemplateColumns: '1.8fr 1fr 1fr 1fr',
                gap: '4px'
            });

            function makeMiniInput(labelText, maxLen) {
                var $col = el('div');
                var $lbl = el('div').css({
                    fontSize: '0.72em',
                    color: 'var(--color-subtle, #54595d)',
                    marginBottom: '1px'
                }).text(labelText);
                var $inp = el('input').attr('type', 'text').attr('maxlength', maxLen).css({
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '2px 4px',
                    fontSize: '0.82em',
                    fontFamily: 'monospace',
                    border: '1px solid var(--border-color-base, #a2a9b1)',
                    borderRadius: '2px',
                    backgroundColor: 'var(--background-color-interactive-subtle, #f8f9fa)',
                    color: 'var(--color-base, #202122)'
                });
                $col.append($lbl, $inp);
                return { $col: $col, $inp: $inp };
            }

            var hexField = makeMiniInput('HEX', 7);
            var rField = makeMiniInput('R', 3);
            var gField = makeMiniInput('G', 3);
            var bField = makeMiniInput('B', 3);

            $inputsRow.append(hexField.$col, rField.$col, gField.$col, bField.$col);

            // Update color when user types a valid 6-digit hex code.
            hexField.$inp.on('change input', function () {
                var val = $(this).val().trim();
                if (val.charAt(0) !== '#') {
                    val = '#' + val;
                }
                if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
                    setColor(val.toUpperCase(), true);
                }
            });

            // Update color when user edits any of the R, G, or B channel fields.
            function handleRgbChange() {
                var hex = rgbToHex(rField.$inp.val(), gField.$inp.val(), bField.$inp.val());
                setColor(hex, true);
            }

            rField.$inp.on('change', handleRgbChange);
            gField.$inp.on('change', handleRgbChange);
            bField.$inp.on('change', handleRgbChange);

            // Synchronizes all visual indicators inside the popover (swatch outline, cursor, inputs).
            function updateUiVisuals() {
                $swatchBtn.css('backgroundColor', currentHex);
                $hexLabel.text(currentHex);
                hexField.$inp.val(currentHex);

                var rgb = hexToRgb(currentHex);
                rField.$inp.val(rgb.r);
                gField.$inp.val(rgb.g);
                bField.$inp.val(rgb.b);

                $hueSlider.val(Math.round(hsv.h));
                $svBox.css('backgroundColor', hsvToHex(hsv.h, 1, 1));
                $cursor.css({
                    left: (hsv.s * 100) + '%',
                    top: ((1 - hsv.v) * 100) + '%'
                });

                swatchEls.forEach(function (item) {
                    item.$el.css(
                        'outline',
                        item.hex === currentHex ? '2px solid var(--color-progressive, #3366cc)' : 'none'
                    );
                });
            }

            // Central setter for updating the active color and notifying the parent dialog.
            function setColor(newHex, recalcHsv) {
                currentHex = sanitizeColor(newHex, currentHex);
                if (recalcHsv) {
                    var nextHsv = hexToHsv(currentHex);
                    if (nextHsv.s > 0) {
                        hsv.h = nextHsv.h;
                    }
                    hsv.s = nextHsv.s;
                    hsv.v = nextHsv.v;
                }
                updateUiVisuals();
                if (typeof onChange === 'function') {
                    onChange(currentHex);
                }
            }

            // Toggle popover open/closed when clicking the color swatch button.
            $swatchBtn.on('click', function (e) {
                e.stopPropagation();
                var isVisible = $popover.is(':visible');
                closeActivePopover();
                if (!isVisible) {
                    $popover.show();
                    activePopover = $popover;
                }
            });

            $popover.append($popHeader, $grid, $svBox, $hueRow, $inputsRow);
            $wrap.append($swatchBtn, $hexLabel, $popover);
            updateUiVisuals();

            return {
                $element: $wrap,
                getValue: function () {
                    return currentHex;
                },
                setValue: function (hex) {
                    currentHex = sanitizeColor(hex, '#FFFFFF');
                    var nextHsv = hexToHsv(currentHex);
                    if (nextHsv.s > 0) {
                        hsv.h = nextHsv.h;
                    }
                    hsv.s = nextHsv.s;
                    hsv.v = nextHsv.v;
                    updateUiVisuals();
                }
            };
        }

        /**
         * Custom OOUI ProcessDialog subclass that hosts the Watchlist indicator configurator.
         *
         * @class WatchlistIndicatorDialog
         * @extends OO.ui.ProcessDialog
         * @constructor
         * @param {Object} config Dialog initialization options
         */
        function WatchlistIndicatorDialog(config) {
            WatchlistIndicatorDialog.super.call(this, config);
        }
        OO.inheritClass(WatchlistIndicatorDialog, OO.ui.ProcessDialog);

        WatchlistIndicatorDialog.static.name = 'watchlistIndicatorDialog';
        WatchlistIndicatorDialog.static.title = 'Customize Watchlist Indicators';
        // Leave default OOUI header/footer actions empty because we render a custom pinned footer bar.
        WatchlistIndicatorDialog.static.actions = [];

        /**
         * Initializes all OOUI form fields, the Live Preview box, and the pinned bottom footer bar.
         */
        WatchlistIndicatorDialog.prototype.initialize = function () {
            WatchlistIndicatorDialog.super.prototype.initialize.apply(this, arguments);

            var self = this;
            var current = getSavedConfig();
            var metrics = getWatchlistFontMetrics();

            // Scrollable main container for form controls and the Live Preview box.
            this.panel = new OO.ui.PanelLayout({
                padded: true,
                expanded: false
            });

            /**
             * Builds a complete fieldset of controls (Symbol preset, Custom symbol, Color picker,
             * and single-line Size + Weight) for either the Unread or Already-Read section.
             */
            function createSectionControls(prefix, initial, openColorUpward) {
                var isPreset = SYMBOL_PRESETS.some(function (item) {
                    return item.data !== 'CUSTOM' && item.data === initial.symbol;
                });

                var dropdown = new OO.ui.DropdownInputWidget({
                    options: SYMBOL_PRESETS,
                    value: isPreset ? initial.symbol : 'CUSTOM'
                });

                var symbolInput = new OO.ui.TextInputWidget({
                    value: initial.symbol,
                    placeholder: 'Symbol or emoji'
                });

                var colorCtrl = createColorControl(initial.color, openColorUpward, function () {
                    self.updatePreview();
                });

                // Numeric stepper input for symbol font-size in em units.
                var sizeInput = new OO.ui.NumberInputWidget({
                    value: cleanSize(initial.size, 1.0),
                    min: 0.5,
                    max: 2.5,
                    step: 0.05
                });
                sizeInput.$element.addClass('wl-size-input').css({
                    flex: '1 1 0',
                    minWidth: '0'
                });

                // Font weight selector ("Normal" vs "Bold") placed on the same row as Size.
                var weightDropdown = new OO.ui.DropdownInputWidget({
                    options: [
                        { data: 'normal', label: 'Normal' },
                        { data: 'bold', label: 'Bold' }
                    ],
                    value: initial.weight
                });
                weightDropdown.$element.css({
                    flex: '0 0 110px',
                    width: '110px'
                });

                // Two-way sync between Symbol Preset dropdown and Custom Symbol text box.
                dropdown.on('change', function (val) {
                    if (val !== 'CUSTOM') {
                        symbolInput.setValue(val);
                    }
                    self.updatePreview();
                });

                symbolInput.on('change', function (val) {
                    // Cap the custom symbol at 1 character; re-entering via setValue re-runs this handler.
                    var trimmed = firstGlyph(val);
                    if (trimmed !== val) {
                        symbolInput.setValue(trimmed);
                        return;
                    }
                    var matched = SYMBOL_PRESETS.some(function (item) {
                        return item.data !== 'CUSTOM' && item.data === val;
                    });
                    dropdown.setValue(matched ? val : 'CUSTOM');
                    self.updatePreview();
                });

                // Clean floating-point drift on Size change and refresh the Live Preview.
                sizeInput.on('change', function (val) {
                    var cleaned = cleanSize(val, 1.0);
                    if (String(cleaned) !== String(val)) {
                        sizeInput.setValue(cleaned);
                        return;
                    }
                    self.updatePreview();
                });

                weightDropdown.on('change', function () {
                    self.updatePreview();
                });

                // Combine Size input and Weight dropdown into a single horizontal flex row.
                var $sizeWeightRow = el('div').css({
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    width: '100%'
                }).append(
                    sizeInput.$element,
                    el('span').css({
                        fontSize: '0.9em',
                        whiteSpace: 'nowrap',
                        flexShrink: '0'
                    }).text('Weight:'),
                    weightDropdown.$element
                );

                var sizeWeightField = new OO.ui.FieldLayout(
                    new OO.ui.Widget({ content: [$sizeWeightRow] }),
                    { label: 'Size (em)', align: 'left' }
                );
                sizeWeightField.$element.addClass('wl-size-weight-field');

                var fieldset = new OO.ui.FieldsetLayout({
                    label: prefix === 'unread'
                        ? 'Unread Changes (Edited since last visit)'
                        : 'Already Read (No new edits)'
                });

                fieldset.addItems([
                    new OO.ui.FieldLayout(dropdown, { label: 'Symbol preset', align: 'left' }),
                    new OO.ui.FieldLayout(symbolInput, { label: 'Custom symbol', align: 'left' }),
                    new OO.ui.FieldLayout(
                        new OO.ui.Widget({ content: [colorCtrl.$element] }),
                        { label: 'Color', align: 'left' }
                    ),
                    sizeWeightField
                ]);

                return {
                    fieldset: fieldset,
                    symbolInput: symbolInput,
                    colorCtrl: colorCtrl,
                    sizeInput: sizeInput,
                    weightDropdown: weightDropdown
                };
            }

            // Build Unread section (color picker opens downward) and Already Read section (opens upward).
            this.unreadControls = createSectionControls('unread', {
                symbol: current.unreadSymbol,
                color: current.unreadColor,
                size: current.unreadSize,
                weight: current.unreadWeight
            }, false);

            this.readControls = createSectionControls('read', {
                symbol: current.readSymbol,
                color: current.readColor,
                size: current.readSize,
                weight: current.readWeight
            }, true);

            // --- LIVE PREVIEW BOX ---
            // Automatically initialize preview theme to match user's active Wikipedia skin theme.
            this.previewTheme = detectPreferredTheme();

            this.$previewBox = el('div').css({
                padding: '10px 12px',
                borderRadius: '6px',
                border: '1px solid #54595d',
                marginTop: '14px',
                fontFamily: metrics.fontFamily,
                fontSize: metrics.fontSize,
                lineHeight: metrics.lineHeight
            });

            var $previewHeader = el('div').css({
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px',
                fontSize: '0.88em'
            });

            // Header title with bold "Live Preview", three spaces, and unbolded note.
            var $previewTitleWrap = el('span').append(
                el('strong').text('Live Preview'),
                el('span').css('white-space', 'pre').text('   (Watchlist updates after saving)')
            );

            // Button to toggle preview background between Dark and Light modes.
            this.$themeToggleBtn = el('button').attr('type', 'button').css({
                padding: '3px 9px',
                borderRadius: '2px',
                border: '1px solid #a2a9b1',
                fontSize: '0.92em',
                fontWeight: 'bold',
                cursor: 'pointer'
            }).text(
                this.previewTheme === 'dark' ? 'Preview on Light BG' : 'Preview on Dark BG'
            ).on('click', function () {
                self.previewTheme = self.previewTheme === 'dark' ? 'light' : 'dark';
                self.$themeToggleBtn.text(
                    self.previewTheme === 'dark' ? 'Preview on Light BG' : 'Preview on Dark BG'
                );
                self.updatePreview();
            });

            $previewHeader.append($previewTitleWrap, this.$themeToggleBtn);

            // Sample Unread watchlist line inside the Live Preview box.
            this.$previewUnreadSym = el('span').css({
                display: 'inline-block',
                width: '1.4em',
                textAlign: 'center',
                marginRight: '4px'
            });
            this.$previewUnreadTitle = el('span').css({
                fontWeight: 'normal'
            }).text('Example Article');
            var $unreadRow = el('div').css('font-weight', 'normal').append(
                this.$previewUnreadSym,
                el('span').text(' 21:05 '),
                this.$previewUnreadTitle,
                el('span').css('opacity', '0.8').text(' (diff | hist) . . (+42) . . EditorName')
            );

            // Sample Already-Read watchlist line inside the Live Preview box.
            this.$previewReadSym = el('span').css({
                display: 'inline-block',
                width: '1.4em',
                textAlign: 'center',
                marginRight: '4px'
            });
            this.$previewReadTitle = el('span').css({
                fontWeight: 'normal'
            }).text('Visited Article');
            var $readRow = el('div').css('font-weight', 'normal').append(
                this.$previewReadSym,
                el('span').text(' 19:40 '),
                this.$previewReadTitle,
                el('span').css('opacity', '0.8').text(' (diff | hist) . . (-12) . . AnotherEditor')
            );

            this.$previewBox.append($previewHeader, $unreadRow, $readRow);

            // --- PINNED BOTTOM FOOTER BAR ---
            // Anchored inside OOUI's $foot container with zero outer padding so buttons sit flush
            // at the bottom-left and bottom-right edges of the modal frame.
            var $footerBar = el('div').addClass('wl-footer-bar').css({
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0',
                margin: '0',
                borderTop: '1px solid var(--border-color-base, #c8ccd1)',
                backgroundColor: 'var(--background-color-interactive-subtle, #f8f9fa)'
            });

            // Left button: Reset all fields back to the defaults for the active light/dark mode.
            var resetBtn = new OO.ui.ButtonWidget({
                label: 'Reset defaults',
                flags: ['destructive']
            });
            resetBtn.on('click', function () {
                closeActivePopover();
                self.setFormValues(getDefaultConfig());
            });

            // Right text link: Bold "Cancel" link that discards unsaved changes and closes modal.
            var $cancelLink = el('a').attr('href', '#').css({
                marginRight: '12px',
                fontSize: '0.95em',
                fontWeight: 'bold',
                textDecoration: 'none',
                color: 'var(--color-progressive, #3366cc)',
                cursor: 'pointer'
            }).text('Cancel').on('click', function (e) {
                e.preventDefault();
                closeActivePopover();
                self.close({ action: 'cancel' });
            });

            // Far-right primary button: Persists settings to user preferences and updates live page.
            var saveBtn = new OO.ui.ButtonWidget({
                label: 'Save',
                flags: ['primary', 'progressive']
            });
            saveBtn.on('click', function () {
                closeActivePopover();
                var newConfig = self.getFormValues();
                var serialized = JSON.stringify(newConfig);

                saveBtn.setDisabled(true);
                new mw.Api().saveOption(OPTION_KEY, serialized).then(function () {
                    mw.user.options.set(OPTION_KEY, serialized);
                    applyStylesToWatchlist(newConfig);
                    mw.notify('Watchlist indicator settings saved.', { type: 'success' });
                    self.close({ action: 'save' });
                }, function () {
					mw.notify('Could not save watchlist indicator settings.', { type: 'error' });
				}).always(function () {
                    saveBtn.setDisabled(false);
                });
            });

            var $rightActions = el('div').css({
                display: 'flex',
                alignItems: 'center',
                margin: '0',
                padding: '0'
            }).append($cancelLink, saveBtn.$element);

            $footerBar.append(resetBtn.$element, $rightActions);

            // Assemble all sections inside the dialog body and pin the footer bar to $foot.
            this.panel.$element.append(
                this.unreadControls.fieldset.$element,
                el('hr').css({ margin: '12px 0', opacity: '0.25' }),
                this.readControls.fieldset.$element,
                this.$previewBox
            );

            this.$body.append(this.panel.$element);
            this.$foot.addClass('wl-dialog-foot').append($footerBar).show();

            this.updatePreview();
        };

        /**
         * Calculates the modal body height (+15px buffer) so all fields and the Live Preview
         * fit without triggering a vertical scrollbar.
         *
         * @return {number} Height in pixels
         */
        WatchlistIndicatorDialog.prototype.getBodyHeight = function () {
            return (this.panel.$element.outerHeight(true) || 460) + 15;
        };

        /**
         * Collects all current values from the dialog's form controls into a config object.
         *
         * @return {Object} Draft configuration object
         */
        WatchlistIndicatorDialog.prototype.getFormValues = function () {
            return {
                unreadSymbol: this.unreadControls.symbolInput.getValue() || getDefaultConfig().unreadSymbol,
                unreadColor: this.unreadControls.colorCtrl.getValue(),
                unreadSize: cleanSize(this.unreadControls.sizeInput.getValue(), getDefaultConfig().unreadSize),
                unreadWeight: this.unreadControls.weightDropdown.getValue(),
                readSymbol: this.readControls.symbolInput.getValue() || getDefaultConfig().readSymbol,
                readColor: this.readControls.colorCtrl.getValue(),
                readSize: cleanSize(this.readControls.sizeInput.getValue(), getDefaultConfig().readSize),
                readWeight: this.readControls.weightDropdown.getValue()
            };
        };

        /**
         * Populates all form controls with a given configuration object and refreshes the preview.
         *
         * @param {Object} cfg Configuration object to load into the UI
         */
        WatchlistIndicatorDialog.prototype.setFormValues = function (cfg) {
            if (!this.unreadControls || !this.readControls) {
                return;
            }
            this.unreadControls.symbolInput.setValue(cfg.unreadSymbol);
            this.unreadControls.colorCtrl.setValue(cfg.unreadColor);
            this.unreadControls.sizeInput.setValue(cleanSize(cfg.unreadSize, getDefaultConfig().unreadSize));
            this.unreadControls.weightDropdown.setValue(cfg.unreadWeight);

            this.readControls.symbolInput.setValue(cfg.readSymbol);
            this.readControls.colorCtrl.setValue(cfg.readColor);
            this.readControls.sizeInput.setValue(cleanSize(cfg.readSize, getDefaultConfig().readSize));
            this.readControls.weightDropdown.setValue(cfg.readWeight);

            this.updatePreview();
        };

        /**
         * Updates ONLY the Live Preview box inside the dialog to reflect current draft settings.
         * Leaves the underlying Special:Watchlist page completely untouched until "Save" is clicked.
         */
        WatchlistIndicatorDialog.prototype.updatePreview = function () {
            if (!this.$previewBox) {
                return;
            }
            var draft = this.getFormValues();
            var isDark = this.previewTheme === 'dark';

            // Update preview box background, text, and border colors for Dark vs. Light mode.
            this.$previewBox.css({
                backgroundColor: isDark ? '#101418' : '#ffffff',
                color: isDark ? '#eaecf0' : '#202122',
                borderColor: isDark ? '#54595d' : '#a2a9b1'
            });

            // Style the theme toggle button with inverse high-contrast colors.
            if (isDark) {
                this.$themeToggleBtn.css({
                    backgroundColor: '#ffffff',
                    color: '#000000',
                    borderColor: '#ffffff'
                });
            } else {
                this.$themeToggleBtn.css({
                    backgroundColor: '#000000',
                    color: '#ffffff',
                    borderColor: '#000000'
                });
            }

            var linkColor = isDark ? '#88a3e8' : '#3366cc';
            this.$previewUnreadTitle.css({ color: linkColor, fontWeight: 'normal' });
            this.$previewReadTitle.css({ color: linkColor, fontWeight: 'normal' });

            // Apply draft Unread styles to the preview indicator.
            this.$previewUnreadSym
                .text(draft.unreadSymbol)
                .css({
                    color: draft.unreadColor,
                    fontWeight: draft.unreadWeight,
                    fontSize: draft.unreadSize + 'em'
                });

            // Apply draft Already-Read styles to the preview indicator.
            this.$previewReadSym
                .text(draft.readSymbol)
                .css({
                    color: draft.readColor,
                    fontWeight: draft.readWeight,
                    fontSize: draft.readSize + 'em'
                });
        };

        // Create and attach an OOUI WindowManager to host the modal dialog.
        var windowManager = new OO.ui.WindowManager();
        $(document.body).append(windowManager.$element);

        var indicatorDialog = new WatchlistIndicatorDialog({
            size: 'medium'
        });
        windowManager.addWindows([indicatorDialog]);

        /**
         * Opens the settings dialog, syncs the preview theme to the user's current skin theme,
         * and loads the user's saved configuration.
         */
        function openIndicatorDialog() {
            windowManager.openWindow(indicatorDialog).opening.then(function () {
                indicatorDialog.previewTheme = detectPreferredTheme();
                if (indicatorDialog.$themeToggleBtn) {
                    indicatorDialog.$themeToggleBtn.text(
                        indicatorDialog.previewTheme === 'dark' ? 'Preview on Light BG' : 'Preview on Dark BG'
                    );
                }
                indicatorDialog.setFormValues(getSavedConfig());
            });
        }

        // --- LEGEND ENTRIES ---
        /**
         * Adds "Unread changes" and "Already read" entries to the "List of abbreviations" box,
         * directly below "b Bot edit". The symbols themselves are drawn by the CSS written in
         * applyStylesToWatchlist(), so they update as soon as new settings are saved.
         * Safe to call repeatedly: a box that already has the entries is skipped.
         */
        function addLegendEntries() {
            $('.mw-changeslist-legend dl').each(function () {
                var $list = $(this);
                if ($list.find('.wl-legend-term').length) {
                    return;
                }

                var $entries = $();
                [
                    { type: 'unread', label: 'Unread changes' },
                    { type: 'read', label: 'Already read' }
                ].forEach(function (entry) {
                    var $term = el('dt')
                        .addClass('wl-legend-term')
                        .append(el('span').addClass('wl-legend-' + entry.type).attr('aria-hidden', 'true'));
                    var $link = el('a')
                        .attr('href', '#')
                        .attr('title', 'Customize watchlist indicators')
                        .text(entry.label)
                        .on('click', function (e) {
                            e.preventDefault();
                            openIndicatorDialog();
                        });
                    $entries = $entries.add($term).add(el('dd').append($link));
                });

                // Place after "Bot edit"; otherwise before "(±123)"; otherwise at the end.
                var $bot = $list.children('dd.mw-changeslist-legend-bot');
                var $plusMinus = $list.children('dt.mw-plusminus-pos');
                if ($bot.length) {
                    $bot.last().after($entries);
                } else if ($plusMinus.length) {
                    $plusMinus.first().before($entries);
                } else {
                    $list.append($entries);
                }
            });
        }

        // The interface can build or redraw parts of the page after load, so check again then.
        mw.hook('wikipage.content').add(addLegendEntries);
        mw.hook('structuredChangeFilters.ui.initialized').add(addLegendEntries);

        // --- TRIGGER LINK INJECTION ---
        // Wait for DOM ready, then append "Customize indicators" to the Watchlist navigation tab bar.
        $(function () {
            addLegendEntries();

            var $clearLink = $('a[href*="Special:EditWatchlist/clear"]').first();
            var $clearLi = $clearLink.closest('li');
            var $tabList = $clearLi.parent('ul');

            // Primary placement: Clone the "Clear watchlist" tab item so spacing and baseline match natively.
            if ($clearLi.length && $tabList.length && !$('#ca-wl-indicators').length) {
                var $newLi = $clearLi.clone(false)
                    .attr('id', 'ca-wl-indicators')
                    .removeClass('selected active current');

                var $newAnchor = $newLi.find('a').first();
                if ($newAnchor.length) {
                    $newAnchor
                        .attr('href', '#')
                        .attr('title', 'Customize read/unread watchlist symbols, colors, and sizes')
                        .removeAttr('accesskey')
                        .on('click', function (e) {
                            e.preventDefault();
                            openIndicatorDialog();
                        });

                    var $innerSpan = $newAnchor.find('span').last();
                    if ($innerSpan.length) {
                        $innerSpan.text('Customize indicators');
                    } else {
                        $newAnchor.text('Customize indicators');
                    }

                    $tabList.append($newLi);
                }
            } else {
                // Fallback placement if the skin does not render the standard EditWatchlist tab list.
                var $toolLinks = $('.mw-watchlist-toollinks').first();
                if ($toolLinks.length && !$('#ca-wl-indicators').length) {
                    var $link = el('a')
                        .attr('id', 'ca-wl-indicators')
                        .attr('href', '#')
                        .text('Customize indicators')
                        .on('click', function (e) {
                            e.preventDefault();
                            openIndicatorDialog();
                        });
                    $toolLinks.append(' | ', $link);
                }
            }

            // Secondary accessible trigger: Add a "Watchlist indicators" link to the page Tools menu.
            var portletLink = mw.util.addPortletLink(
                'p-tb',
                '#',
                'Watchlist indicators',
                't-wl-indicators',
                'Customize read/unread watchlist indicators'
            );
            if (portletLink) {
                $(portletLink).on('click', function (e) {
                    e.preventDefault();
                    openIndicatorDialog();
                });
            }
        });
    });
}());
