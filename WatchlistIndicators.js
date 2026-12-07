/**
 * WatchlistIndicators.js
 * ----------------------
 * Customizes the read/unread indicators (.mw-rcfilters-ui-highlights-color-none)
 * on Wikipedia's modern Watchlist (RCFilters) via an interactive OOUI settings dialog.
 *
 * Features:
 * - Adds a "Customize indicators" link directly to the Watchlist action links row
 *   (next to "Edit watchlist", "Edit raw watchlist", "Clear the watchlist", etc.).
 * - Opens an OOUI modal dialog to pick symbols, colors, sizes, and font weights.
 * - Color controls show a single clickable color block that opens a custom popover
 *   sub-window with a 36-color swatch grid at the top, a native gradient/eyedropper
 *   color picker in the middle, and synchronized Hex + R/G/B inputs at the bottom.
 * - Includes an isolated Dark/Light live preview box scaled 1:1 with the Watchlist.
 * - Leaves the live Watchlist untouched until the user clicks "Save".
 * - Persists settings to the user's MediaWiki preferences via mw.Api().saveOption().
 *
 * Installation:
 * Add the following line to your Special:MyPage/common.js:
 *   importScript( 'User:YourUsername/WatchlistIndicators.js' );
 */

( function () {
    'use strict';

    // Only execute this script when the user is viewing Special:Watchlist.
    if ( mw.config.get( 'wgCanonicalSpecialPageName' ) !== 'Watchlist' ) {
        return;
    }

    // Custom user preference key stored in MediaWiki's database.
    // All custom user script options in MediaWiki must start with "userjs-".
    var OPTION_KEY = 'userjs-watchlist-indicators';

    // Default configuration matching the dark-mode triangle setup.
    var DEFAULT_CONFIG = {
        unreadSymbol: '▵',
        unreadColor: '#FFE600',
        unreadSize: 1.25,
        unreadWeight: 'bold',
        readSymbol: '▴',
        readColor: '#4E8C62',
        readSize: 1.25,
        readWeight: 'normal'
    };

    // Preset symbol choices for quick selection in the dropdown menus.
    var SYMBOL_PRESETS = [
        { data: '▵', label: '▵  Small hollow triangle (up)' },
        { data: '▴', label: '▴  Small filled triangle (up)' },
        { data: '△', label: '△  Large hollow triangle (up)' },
        { data: '▲', label: '▲  Large filled triangle (up)' },
        { data: '●', label: '●  Filled circle' },
        { data: '○', label: '○  Hollow circle' },
        { data: '◆', label: '◆  Filled diamond' },
        { data: '◇', label: '◇  Hollow diamond' },
        { data: '★', label: '★  Filled star' },
        { data: '☆', label: '☆  Hollow star' },
        { data: '▶', label: '▶  Filled right triangle' },
        { data: '▷', label: '▷  Hollow right triangle' },
        { data: '✓', label: '✓  Checkmark' },
        { data: 'CUSTOM', label: 'Custom character / emoji...' }
    ];

    // 36 common colors (6 columns x 6 rows) arranged by hue and luminance
    // for one-click selection inside the color picker popover.
    var COLOR_SWATCHES = [
        // Row 1: Bright & high-visibility accents (great for Dark Mode)
        '#FFE600', '#FFD700', '#FF9F1C', '#FF595E', '#FF4D94', '#C77DFF',
        // Row 2: Vivid primaries & secondaries
        '#36C96C', '#00E5FF', '#4EA8DE', '#5488FF', '#8338EC', '#FF006E',
        // Row 3: Classic MediaWiki / Light Mode indicators
        '#00AF89', '#14866D', '#3366CC', '#2A4B8D', '#D33', '#AC6600',
        // Row 4: Muted & desaturated tones (great for Read states)
        '#4E8C62', '#6B9080', '#5C7AEA', '#7B6D8D', '#B56576', '#A47148',
        // Row 5: Soft pastels
        '#FFF3B0', '#B7E4C7', '#BDE0FE', '#CDB4DB', '#FFCCD5', '#FDE4CF',
        // Row 6: Neutrals (White -> Greys -> Black)
        '#FFFFFF', '#EAECF0', '#A2A9B1', '#72777D', '#36393F', '#101418'
    ];

    /**
     * Helper to create a jQuery-wrapped DOM element safely without HTML string literals.
     *
     * @param {string} tagName HTML tag name (e.g., 'div', 'span', 'input')
     * @return {jQuery} Wrapped DOM element
     */
    function el( tagName ) {
        return $( document.createElement( tagName ) );
    }

    /**
     * Rounds a size value cleanly to 2 decimal places so IEEE 754 floating-point
     * stepping artifacts (e.g., 1.7000000000000002) never appear.
     *
     * @param {number|string} val Candidate numeric size
     * @param {number} fallback Default value if invalid
     * @return {number} Clean rounded number
     */
    function cleanSize( val, fallback ) {
        var num = parseFloat( val );
        if ( isNaN( num ) || num <= 0 ) {
            return fallback;
        }
        return Math.round( num * 100 ) / 100;
    }

    /**
     * Loads the user's saved settings from mw.user.options and merges them
     * with DEFAULT_CONFIG so any missing keys safely fall back to defaults.
     *
     * @return {Object} Active configuration object
     */
    function getSavedConfig() {
        var raw = mw.user.options.get( OPTION_KEY );
        if ( !raw ) {
            return $.extend( {}, DEFAULT_CONFIG );
        }
        try {
            var parsed = JSON.parse( raw );
            var merged = $.extend( {}, DEFAULT_CONFIG, parsed );
            merged.unreadSize = cleanSize( merged.unreadSize, DEFAULT_CONFIG.unreadSize );
            merged.readSize = cleanSize( merged.readSize, DEFAULT_CONFIG.readSize );
            return merged;
        } catch ( e ) {
            return $.extend( {}, DEFAULT_CONFIG );
        }
    }

    /**
     * Escapes backslashes, double quotes, and newlines in user-supplied symbol strings
     * so they cannot break out of the CSS content property.
     *
     * @param {string} str Raw symbol or emoji string
     * @return {string} CSS-safe escaped string
     */
    function escapeCssContent( str ) {
        return String( str || '' )
            .replace( /\\/g, '\\\\' )
            .replace( /"/g, '\\"' )
            .replace( /\n/g, '' );
    }

    /**
     * Normalizes 3-digit (#FE0) or 6-digit (#FFE600) hex strings into uppercase 6-digit hex.
     * Returns fallback if invalid.
     *
     * @param {string} color Candidate hex color
     * @param {string} fallback Safe default hex color
     * @return {string} Validated 6-digit uppercase hex color
     */
    function sanitizeColor( color, fallback ) {
        var trimmed = String( color || '' ).trim();
        if ( /^#[0-9A-Fa-f]{6}$/.test( trimmed ) ) {
            return trimmed.toUpperCase();
        }
        if ( /^#[0-9A-Fa-f]{3}$/.test( trimmed ) ) {
            return (
                '#' +
                trimmed[ 1 ] + trimmed[ 1 ] +
                trimmed[ 2 ] + trimmed[ 2 ] +
                trimmed[ 3 ] + trimmed[ 3 ]
            ).toUpperCase();
        }
        return fallback;
    }

    /**
     * Converts a 6-digit hex color string (#FFE600) into an { r, g, b } object.
     *
     * @param {string} hex Valid 6-digit hex string
     * @return {Object} RGB components { r, g, b } (0-255)
     */
    function hexToRgb( hex ) {
        var clean = sanitizeColor( hex, '#000000' ).slice( 1 );
        return {
            r: parseInt( clean.slice( 0, 2 ), 16 ),
            g: parseInt( clean.slice( 2, 4 ), 16 ),
            b: parseInt( clean.slice( 4, 6 ), 16 )
        };
    }

    /**
     * Converts numeric R, G, B channels (0-255) into a 6-digit uppercase hex string.
     *
     * @param {number} r Red channel (0-255)
     * @param {number} g Green channel (0-255)
     * @param {number} b Blue channel (0-255)
     * @return {string} 6-digit uppercase hex color
     */
    function rgbToHex( r, g, b ) {
        function clampChannel( n ) {
            var num = parseInt( n, 10 );
            if ( isNaN( num ) ) {
                return 0;
            }
            return Math.max( 0, Math.min( 255, num ) );
        }
        function toHex( n ) {
            var h = clampChannel( n ).toString( 16 ).toUpperCase();
            return h.length === 1 ? '0' + h : h;
        }
        return '#' + toHex( r ) + toHex( g ) + toHex( b );
    }

    /**
     * Reads the live computed font metrics from an actual Watchlist entry on the page
     * so the Live Preview box matches the user's skin and font scaling 1:1.
     *
     * @return {Object} Computed fontFamily, fontSize, and lineHeight
     */
    function getWatchlistFontMetrics() {
        var $sampleLine = $( '.mw-changeslist .mw-changeslist-line, .mw-changeslist .mw-enhanced-rc' ).first();
        if ( $sampleLine.length ) {
            var computed = window.getComputedStyle( $sampleLine[ 0 ] );
            return {
                fontFamily: computed.fontFamily || 'sans-serif',
                fontSize: computed.fontSize || '14px',
                lineHeight: computed.lineHeight || '1.6'
            };
        }
        var $container = $( '.mw-changeslist, #mw-content-text' ).first();
        if ( $container.length ) {
            var fallbackComputed = window.getComputedStyle( $container[ 0 ] );
            return {
                fontFamily: fallbackComputed.fontFamily || 'sans-serif',
                fontSize: fallbackComputed.fontSize || '14px',
                lineHeight: fallbackComputed.lineHeight || '1.6'
            };
        }
        return {
            fontFamily: 'sans-serif',
            fontSize: '14px',
            lineHeight: '1.6'
        };
    }

    /**
     * Builds the CSS rules for the Watchlist indicators and injects/updates
     * a dedicated style tag in the document head.
     * Called on initial page load and ONLY after the user clicks "Save".
     *
     * @param {Object} config Configuration object to apply to the live page
     */
    function applyStylesToWatchlist( config ) {
        var unreadSym = escapeCssContent( config.unreadSymbol );
        var readSym = escapeCssContent( config.readSymbol );
        var unreadColor = sanitizeColor( config.unreadColor, DEFAULT_CONFIG.unreadColor );
        var readColor = sanitizeColor( config.readColor, DEFAULT_CONFIG.readColor );
        var unreadSize = cleanSize( config.unreadSize, DEFAULT_CONFIG.unreadSize );
        var readSize = cleanSize( config.readSize, DEFAULT_CONFIG.readSize );
        var unreadWeight = config.unreadWeight === 'bold' ? 'bold' : 'normal';
        var readWeight = config.readWeight === 'bold' ? 'bold' : 'normal';

        var css = [
            '/* Clear MediaWiki default circle styling on the highlight dot */',
            '.mw-special-Watchlist .mw-rcfilters-ui-highlights-color-none {',
            '    background-color: transparent !important;',
            '    border: none !important;',
            '    border-radius: 0 !important;',
            '    width: auto !important;',
            '    height: auto !important;',
            '    line-height: 1 !important;',
            '}',
            '/* Unread watchlist rows */',
            '.mw-special-Watchlist .mw-changeslist-watchedunseen .mw-rcfilters-ui-highlights-color-none::before,',
            '.mw-special-Watchlist .mw-changeslist-line-watched .mw-rcfilters-ui-highlights-color-none::before {',
            '    content: "' + unreadSym + '";',
            '    color: ' + unreadColor + ';',
            '    font-weight: ' + unreadWeight + ';',
            '    font-size: ' + unreadSize + 'em;',
            '}',
            '/* Already-read watchlist rows */',
            '.mw-special-Watchlist .mw-changeslist-line-not-watched .mw-rcfilters-ui-highlights-color-none::before {',
            '    content: "' + readSym + '";',
            '    color: ' + readColor + ';',
            '    font-weight: ' + readWeight + ';',
            '    font-size: ' + readSize + 'em;',
            '}'
        ].join( '\n' );

        var $styleTag = $( '#wl-indicators-style' );
        if ( !$styleTag.length ) {
            $styleTag = el( 'style' ).attr( 'id', 'wl-indicators-style' ).appendTo( 'head' );
        }
        $styleTag.text( css );
    }

    // Apply saved styles immediately on page load before waiting for OOUI modules.
    applyStylesToWatchlist( getSavedConfig() );

    // Load required MediaWiki and OOUI modules before setting up the UI trigger and dialog.
    mw.loader.using( [
        'mediawiki.api',
        'mediawiki.util',
        'oojs-ui-core',
        'oojs-ui-widgets',
        'oojs-ui-windows'
    ] ).then( function () {

        /**
         * Custom OOUI ProcessDialog for configuring Watchlist read/unread indicators.
         *
         * @class WatchlistIndicatorDialog
         * @extends OO.ui.ProcessDialog
         * @constructor
         * @param {Object} config Dialog initialization options
         */
        function WatchlistIndicatorDialog( config ) {
            WatchlistIndicatorDialog.super.call( this, config );
        }
        OO.inheritClass( WatchlistIndicatorDialog, OO.ui.ProcessDialog );

        WatchlistIndicatorDialog.static.name = 'watchlistIndicatorDialog';
        WatchlistIndicatorDialog.static.title = 'Customize Watchlist Indicators';

        WatchlistIndicatorDialog.static.actions = [
            {
                action: 'save',
                label: 'Save',
                flags: [ 'primary', 'progressive' ]
            },
            {
                action: 'reset',
                label: 'Reset defaults',
                flags: [ 'destructive' ]
            },
            {
                label: 'Cancel',
                flags: [ 'safe', 'close' ]
            }
        ];

        /**
         * Builds all form controls, layout panels, and the isolated live preview box
         * inside the dialog body.
         */
        WatchlistIndicatorDialog.prototype.initialize = function () {
            WatchlistIndicatorDialog.super.prototype.initialize.apply( this, arguments );

            var self = this;
            var current = getSavedConfig();
            var wlMetrics = getWatchlistFontMetrics();

            // Track open color popovers so opening one closes the other, and clicking outside closes both.
            this.colorPopovers = [];

            this.panel = new OO.ui.PanelLayout( {
                padded: true,
                expanded: false
            } );

            // --- 1. LIVE PREVIEW BOX (Isolated inside dialog, scaled 1:1 with Watchlist) ---
            this.previewTheme = 'dark';

            this.$previewBox = el( 'div' ).css( {
                padding: '12px 14px',
                borderRadius: '6px',
                border: '1px solid #54595d',
                marginBottom: '16px',
                fontFamily: wlMetrics.fontFamily,
                fontSize: wlMetrics.fontSize,
                lineHeight: wlMetrics.lineHeight
            } );

            var $previewHeader = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '8px',
                fontSize: '12px',
                fontFamily: 'sans-serif',
                opacity: '0.9'
            } );
            $previewHeader.append(
                el( 'strong' ).text( 'Live Preview (Watchlist updates after saving)' )
            );

            this.themeToggleBtn = new OO.ui.ButtonWidget( {
                label: 'Preview on Light BG',
                framed: true
            } );
            this.themeToggleBtn.on( 'click', function () {
                self.previewTheme = self.previewTheme === 'dark' ? 'light' : 'dark';
                self.themeToggleBtn.setLabel(
                    self.previewTheme === 'dark' ? 'Preview on Light BG' : 'Preview on Dark BG'
                );
                self.updatePreview();
            } );
            $previewHeader.append( this.themeToggleBtn.$element );

            // Sample Unread Row inside preview box
            this.$previewUnreadSym = el( 'span' ).css( {
                display: 'inline-block',
                minWidth: '1.2em',
                textAlign: 'center',
                marginRight: '6px',
                lineHeight: '1',
                verticalAlign: 'middle'
            } );
            this.$previewUnreadTitle = el( 'span' )
                .css( 'font-weight', 'bold' )
                .text( 'Example Article' );
            var $unreadRow = el( 'div' ).append(
                this.$previewUnreadSym,
                el( 'span' ).text( '21:05 ' ),
                this.$previewUnreadTitle,
                el( 'span' ).css( 'opacity', '0.8' ).text( ' (diff | hist) . . (+42) . . EditorName' )
            );

            // Sample Read Row inside preview box
            this.$previewReadSym = el( 'span' ).css( {
                display: 'inline-block',
                minWidth: '1.2em',
                textAlign: 'center',
                marginRight: '6px',
                lineHeight: '1',
                verticalAlign: 'middle'
            } );
            this.$previewReadTitle = el( 'span' ).text( 'Visited Article' );
            var $readRow = el( 'div' ).append(
                this.$previewReadSym,
                el( 'span' ).text( '19:40 ' ),
                this.$previewReadTitle,
                el( 'span' ).css( 'opacity', '0.8' ).text( ' (diff | hist) . . (-12) . . AnotherEditor' )
            );

            this.$previewBox.append( $previewHeader, $unreadRow, $readRow );

            // --- 2. CUSTOM COLOR BLOCK + POPOVER PICKER BUILDER ---
            /**
             * Creates a single clickable color block button that opens a popover sub-window:
             *   - Top: 36-color one-click swatch grid (stays open when clicked)
             *   - Middle: Native gradient/eyedropper color input
             *   - Bottom: Synchronized Hex + R, G, B numeric inputs
             *
             * @param {string} initialColor Initial 6-digit hex color
             * @return {Object} Color control controller with getColor() and setColor()
             */
            function createColorPickerControl( initialColor ) {
                var activeHex = sanitizeColor( initialColor, '#FFFFFF' );
                var swatchButtons = [];

                // Relative wrapper anchoring the popover sub-window directly to the color block
                var $wrapper = el( 'div' ).css( {
                    position: 'relative',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '10px'
                } );

                // Single clickable color block visible in the main dialog
                var $colorBlock = el( 'button' )
                    .attr( 'type', 'button' )
                    .attr( 'title', 'Click to choose color' )
                    .css( {
                        width: '64px',
                        height: '30px',
                        borderRadius: '4px',
                        border: '1px solid #a2a9b1',
                        backgroundColor: activeHex,
                        cursor: 'pointer',
                        padding: '0',
                        boxShadow: 'inset 0 0 0 1px rgba(0, 0, 0, 0.25)'
                    } );

                // Readout label next to the color block showing current hex code
                var $blockLabel = el( 'span' )
                    .text( activeHex )
                    .css( {
                        fontFamily: 'monospace',
                        fontSize: '12px',
                        opacity: '0.85'
                    } );

                // Popover sub-modal window (hidden initially until the color block is clicked)
                var $popover = el( 'div' ).css( {
                    display: 'none',
                    position: 'absolute',
                    top: '36px',
                    left: '0',
                    zIndex: '1000',
                    width: '236px',
                    padding: '10px',
                    borderRadius: '6px',
                    border: '1px solid #a2a9b1',
                    backgroundColor: 'var(--background-color-base, #ffffff)',
                    color: 'var(--color-base, #202122)',
                    boxShadow: '0 6px 20px rgba(0, 0, 0, 0.35)'
                } );

                // Prevent clicks inside the popover from bubbling up and closing it
                $popover.on( 'click mousedown', function ( e ) {
                    e.stopPropagation();
                } );

                // SECTION A (TOP): 36-color swatch grid
                var $swatchHeader = el( 'div' )
                    .text( 'Quick Swatches' )
                    .css( {
                        fontSize: '11px',
                        fontWeight: 'bold',
                        marginBottom: '6px',
                        opacity: '0.8'
                    } );

                var $swatchGrid = el( 'div' ).css( {
                    display: 'grid',
                    gridTemplateColumns: 'repeat(6, 1fr)',
                    gap: '4px',
                    marginBottom: '10px'
                } );

                COLOR_SWATCHES.forEach( function ( hex ) {
                    var normalized = hex.toUpperCase();
                    var $btn = el( 'button' )
                        .attr( 'type', 'button' )
                        .attr( 'title', normalized )
                        .attr( 'data-hex', normalized )
                        .css( {
                            width: '100%',
                            height: '20px',
                            padding: '0',
                            border: '1px solid rgba(128, 128, 128, 0.5)',
                            borderRadius: '3px',
                            backgroundColor: normalized,
                            cursor: 'pointer',
                            boxSizing: 'border-box'
                        } )
                        .on( 'click', function ( e ) {
                            e.preventDefault();
                            // Update color and keep the popover open
                            setColor( normalized, true );
                        } );
                    swatchButtons.push( $btn );
                    $swatchGrid.append( $btn );
                } );

                // SECTION B (MIDDLE): Native gradient / eyedropper color picker
                var $gradientLabel = el( 'div' )
                    .text( 'Custom Gradient / Eyedropper' )
                    .css( {
                        fontSize: '11px',
                        fontWeight: 'bold',
                        marginBottom: '4px',
                        opacity: '0.8'
                    } );

                var $nativeGradient = el( 'input' )
                    .attr( 'type', 'color' )
                    .val( activeHex )
                    .css( {
                        width: '100%',
                        height: '32px',
                        padding: '0',
                        border: '1px solid #a2a9b1',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        marginBottom: '10px',
                        backgroundColor: 'transparent'
                    } );

                // SECTION C (BOTTOM): Hex + R, G, B inputs
                var $numbersGrid = el( 'div' ).css( {
                    display: 'grid',
                    gridTemplateColumns: '1.6fr 1fr 1fr 1fr',
                    gap: '4px',
                    alignItems: 'center'
                } );

                function makeLabeledInput( labelText, maxLen, placeholder ) {
                    var $col = el( 'div' ).css( {
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px'
                    } );
                    var $lbl = el( 'span' )
                        .text( labelText )
                        .css( {
                            fontSize: '10px',
                            opacity: '0.75',
                            textAlign: 'center'
                        } );
                    var $inp = el( 'input' )
                        .attr( 'type', 'text' )
                        .attr( 'maxlength', maxLen )
                        .attr( 'placeholder', placeholder )
                        .css( {
                            width: '100%',
                            padding: '3px 4px',
                            fontSize: '11px',
                            fontFamily: 'monospace',
                            textAlign: 'center',
                            border: '1px solid #a2a9b1',
                            borderRadius: '3px',
                            backgroundColor: 'var(--background-color-base, #ffffff)',
                            color: 'var(--color-base, #202122)',
                            boxSizing: 'border-box'
                        } );
                    $col.append( $lbl, $inp );
                    return { col: $col, input: $inp };
                }

                var hexField = makeLabeledInput( 'HEX', 7, '#FFE600' );
                var rField = makeLabeledInput( 'R', 3, '255' );
                var gField = makeLabeledInput( 'G', 3, '230' );
                var bField = makeLabeledInput( 'B', 3, '0' );

                $numbersGrid.append( hexField.col, rField.col, gField.col, bField.col );

                // Assemble popover sections in exact top -> middle -> bottom order
                $popover.append(
                    $swatchHeader,
                    $swatchGrid,
                    $gradientLabel,
                    $nativeGradient,
                    $numbersGrid
                );

                // Synchronizes all color controls (block, swatch highlight, gradient input, hex, and R/G/B)
                function setColor( newHex, triggerPreview ) {
                    var valid = sanitizeColor( newHex, activeHex );
                    activeHex = valid;
                    var rgb = hexToRgb( valid );

                    $colorBlock.css( 'backgroundColor', valid );
                    $blockLabel.text( valid );
                    $nativeGradient.val( valid );
                    hexField.input.val( valid );
                    rField.input.val( rgb.r );
                    gField.input.val( rgb.g );
                    bField.input.val( rgb.b );

                    swatchButtons.forEach( function ( $btn ) {
                        var isSelected = $btn.attr( 'data-hex' ) === valid;
                        $btn.css( {
                            outline: isSelected ? '2px solid #3366cc' : 'none',
                            outlineOffset: isSelected ? '1px' : '0'
                        } );
                    } );

                    if ( triggerPreview ) {
                        self.updatePreview();
                    }
                }

                // Wire up native gradient picker changes
                $nativeGradient.on( 'input change', function () {
                    setColor( $( this ).val(), true );
                } );

                // Wire up manual HEX input changes
                hexField.input.on( 'input change', function () {
                    var val = $( this ).val().trim();
                    if ( val && val[ 0 ] !== '#' ) {
                        val = '#' + val;
                    }
                    if ( /^#[0-9A-Fa-f]{6}$/.test( val ) || /^#[0-9A-Fa-f]{3}$/.test( val ) ) {
                        setColor( val, true );
                    }
                } );

                // Wire up manual R, G, B input changes
                function onRgbInput() {
                    var hexFromRgb = rgbToHex(
                        rField.input.val(),
                        gField.input.val(),
                        bField.input.val()
                    );
                    setColor( hexFromRgb, true );
                }
                rField.input.on( 'input change', onRgbInput );
                gField.input.on( 'input change', onRgbInput );
                bField.input.on( 'input change', onRgbInput );

                // Toggle popover visibility when clicking the single color block
                $colorBlock.on( 'click', function ( e ) {
                    e.preventDefault();
                    e.stopPropagation();
                    var isCurrentlyOpen = $popover.is( ':visible' );
                    // Close any other open popovers first
                    self.colorPopovers.forEach( function ( $p ) {
                        $p.hide();
                    } );
                    if ( !isCurrentlyOpen ) {
                        $popover.show();
                    }
                } );

                self.colorPopovers.push( $popover );
                $wrapper.append( $colorBlock, $blockLabel, $popover );

                // Initialize display state
                setColor( activeHex, false );

                return {
                    $element: $wrapper,
                    $popover: $popover,
                    getColor: function () {
                        return activeHex;
                    },
                    setColor: function ( hex ) {
                        setColor( hex, false );
                    }
                };
            }

            // --- 3. HELPER TO BUILD CONTROL GROUPS (UNREAD vs. READ) ---
            function createSectionControls( prefix, initial ) {
                var isPreset = SYMBOL_PRESETS.some( function ( item ) {
                    return item.data !== 'CUSTOM' && item.data === initial.symbol;
                } );

                // Preset symbol dropdown
                var dropdown = new OO.ui.DropdownInputWidget( {
                    options: SYMBOL_PRESETS,
                    value: isPreset ? initial.symbol : 'CUSTOM'
                } );

                // Custom character/emoji input box
                var symbolInput = new OO.ui.TextInputWidget( {
                    value: initial.symbol,
                    maxLength: 4,
                    placeholder: 'Symbol or emoji'
                } );

                // Single color block + popover picker control
                var colorPicker = createColorPickerControl( initial.color );

                // Size input in em units with clean 2-decimal rounding on every step
                var sizeInput = new OO.ui.NumberInputWidget( {
                    value: cleanSize( initial.size, 1.25 ),
                    min: 0.5,
                    max: 2.5,
                    step: 0.05
                } );

                // Font weight selector
                var weightDropdown = new OO.ui.DropdownInputWidget( {
                    options: [
                        { data: 'normal', label: 'Normal' },
                        { data: 'bold', label: 'Bold' }
                    ],
                    value: initial.weight
                } );

                // Sync dropdown selection -> custom symbol input
                dropdown.on( 'change', function ( val ) {
                    if ( val !== 'CUSTOM' ) {
                        symbolInput.setValue( val );
                    }
                    self.updatePreview();
                } );

                // Sync custom symbol input -> dropdown selection
                symbolInput.on( 'change', function ( val ) {
                    var matched = SYMBOL_PRESETS.some( function ( item ) {
                        return item.data !== 'CUSTOM' && item.data === val;
                    } );
                    dropdown.setValue( matched ? val : 'CUSTOM' );
                    self.updatePreview();
                } );

                // Round size value on every increment/decrement step to eliminate floating-point noise
                sizeInput.on( 'change', function ( val ) {
                    var rounded = cleanSize( val, 1.25 );
                    if ( String( rounded ) !== String( val ) && !isNaN( parseFloat( val ) ) ) {
                        sizeInput.setValue( rounded );
                    }
                    self.updatePreview();
                } );

                weightDropdown.on( 'change', function () {
                    self.updatePreview();
                } );

                var fieldset = new OO.ui.FieldsetLayout( {
                    label: prefix === 'unread'
                        ? 'Unread Changes (Edited since last visit)'
                        : 'Already Read (No new edits)'
                } );

                fieldset.addItems( [
                    new OO.ui.FieldLayout( dropdown, { label: 'Symbol preset', align: 'left' } ),
                    new OO.ui.FieldLayout( symbolInput, { label: 'Custom symbol', align: 'left' } ),
                    new OO.ui.FieldLayout(
                        new OO.ui.Widget( { content: [ colorPicker.$element ] } ),
                        { label: 'Color', align: 'left' }
                    ),
                    new OO.ui.FieldLayout( sizeInput, { label: 'Size (em)', align: 'left' } ),
                    new OO.ui.FieldLayout( weightDropdown, { label: 'Font weight', align: 'left' } )
                ] );

                return {
                    fieldset: fieldset,
                    dropdown: dropdown,
                    symbolInput: symbolInput,
                    colorPicker: colorPicker,
                    sizeInput: sizeInput,
                    weightDropdown: weightDropdown
                };
            }

            this.unreadControls = createSectionControls( 'unread', {
                symbol: current.unreadSymbol,
                color: current.unreadColor,
                size: current.unreadSize,
                weight: current.unreadWeight
            } );

            this.readControls = createSectionControls( 'read', {
                symbol: current.readSymbol,
                color: current.readColor,
                size: current.readSize,
                weight: current.readWeight
            } );

            // Close any open color popover when clicking elsewhere inside the dialog body
            this.panel.$element.on( 'click', function () {
                self.colorPopovers.forEach( function ( $p ) {
                    $p.hide();
                } );
            } );

            this.panel.$element.append(
                this.$previewBox,
                this.unreadControls.fieldset.$element,
                el( 'hr' ).css( { margin: '16px 0', opacity: '0.25' } ),
                this.readControls.fieldset.$element
            );

            this.$body.append( this.panel.$element );

            // Render initial preview state.
            this.updatePreview();
        };

        /**
         * Reads the current values from all dialog form inputs.
         *
         * @return {Object} Draft configuration object
         */
        WatchlistIndicatorDialog.prototype.getFormValues = function () {
            return {
                unreadSymbol: this.unreadControls.symbolInput.getValue() || DEFAULT_CONFIG.unreadSymbol,
                unreadColor: sanitizeColor( this.unreadControls.colorPicker.getColor(), DEFAULT_CONFIG.unreadColor ),
                unreadSize: cleanSize( this.unreadControls.sizeInput.getValue(), DEFAULT_CONFIG.unreadSize ),
                unreadWeight: this.unreadControls.weightDropdown.getValue(),
                readSymbol: this.readControls.symbolInput.getValue() || DEFAULT_CONFIG.readSymbol,
                readColor: sanitizeColor( this.readControls.colorPicker.getColor(), DEFAULT_CONFIG.readColor ),
                readSize: cleanSize( this.readControls.sizeInput.getValue(), DEFAULT_CONFIG.readSize ),
                readWeight: this.readControls.weightDropdown.getValue()
            };
        };

        /**
         * Populates all dialog controls with a given configuration object
         * (used when resetting to defaults or opening the dialog).
         *
         * @param {Object} cfg Configuration object
         */
        WatchlistIndicatorDialog.prototype.setFormValues = function ( cfg ) {
            this.unreadControls.symbolInput.setValue( cfg.unreadSymbol );
            this.unreadControls.colorPicker.setColor( cfg.unreadColor );
            this.unreadControls.sizeInput.setValue( cleanSize( cfg.unreadSize, DEFAULT_CONFIG.unreadSize ) );
            this.unreadControls.weightDropdown.setValue( cfg.unreadWeight );

            this.readControls.symbolInput.setValue( cfg.readSymbol );
            this.readControls.colorPicker.setColor( cfg.readColor );
            this.readControls.sizeInput.setValue( cleanSize( cfg.readSize, DEFAULT_CONFIG.readSize ) );
            this.readControls.weightDropdown.setValue( cfg.readWeight );

            // Ensure any open color popover starts closed when opening/resetting
            if ( this.colorPopovers ) {
                this.colorPopovers.forEach( function ( $p ) {
                    $p.hide();
                } );
            }

            this.updatePreview();
        };

        /**
         * Updates ONLY the live preview box inside the dialog.
         * Deliberately does NOT modify the underlying Watchlist page until Save.
         */
        WatchlistIndicatorDialog.prototype.updatePreview = function () {
            var draft = this.getFormValues();
            var isDark = this.previewTheme === 'dark';
            var wlMetrics = getWatchlistFontMetrics();

            // Keep preview typography synchronized 1:1 with the Watchlist page
            this.$previewBox.css( {
                backgroundColor: isDark ? '#101418' : '#ffffff',
                color: isDark ? '#eaecf0' : '#202122',
                borderColor: isDark ? '#54595d' : '#a2a9b1',
                fontFamily: wlMetrics.fontFamily,
                fontSize: wlMetrics.fontSize,
                lineHeight: wlMetrics.lineHeight
            } );

            var linkColor = isDark ? '#88a3e8' : '#3366cc';
            this.$previewUnreadTitle.css( 'color', linkColor );
            this.$previewReadTitle.css( 'color', linkColor );

            this.$previewUnreadSym
                .text( draft.unreadSymbol )
                .css( {
                    color: draft.unreadColor,
                    fontWeight: draft.unreadWeight,
                    fontSize: draft.unreadSize + 'em'
                } );

            this.$previewReadSym
                .text( draft.readSymbol )
                .css( {
                    color: draft.readColor,
                    fontWeight: draft.readWeight,
                    fontSize: draft.readSize + 'em'
                } );
        };

        /**
         * Handles Save and Reset actions inside the OOUI ProcessDialog lifecycle.
         *
         * @param {string} action Action identifier ('save' or 'reset')
         * @return {OO.ui.Process} Asynchronous OOUI process
         */
        WatchlistIndicatorDialog.prototype.getActionProcess = function ( action ) {
            var self = this;

            if ( action === 'reset' ) {
                return new OO.ui.Process( function () {
                    self.setFormValues( DEFAULT_CONFIG );
                } );
            }

            if ( action === 'save' ) {
                return new OO.ui.Process( function () {
                    var newConfig = self.getFormValues();
                    var serialized = JSON.stringify( newConfig );

                    return new mw.Api().saveOption( OPTION_KEY, serialized ).then( function () {
                        mw.user.options.set( OPTION_KEY, serialized );
                        applyStylesToWatchlist( newConfig );
                        mw.notify( 'Watchlist indicator settings saved.', { type: 'success' } );
                        self.close( { action: 'save' } );
                    } );
                } );
            }

            return WatchlistIndicatorDialog.super.prototype.getActionProcess.call( this, action );
        };

        var windowManager = new OO.ui.WindowManager();
        $( document.body ).append( windowManager.$element );

        var indicatorDialog = new WatchlistIndicatorDialog( {
            size: 'medium'
        } );
        windowManager.addWindows( [ indicatorDialog ] );

        /**
         * Opens the settings dialog and loads the latest saved values.
         */
        function openIndicatorDialog() {
            windowManager.openWindow( indicatorDialog );
            indicatorDialog.setFormValues( getSavedConfig() );
        }

        // --- 4. INJECT TRIGGER LINK INLINE AT THE END OF THE WATCHLIST ACTION LINKS ROW ---
        $( function () {
            var $triggerLink = el( 'a' )
                .attr( 'href', '#' )
                .attr( 'id', 'wl-customize-indicators-link' )
                .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
                .text( 'Customize indicators' )
                .on( 'click', function ( e ) {
                    e.preventDefault();
                    openIndicatorDialog();
                } );

            // Case 1: Standard .mw-watchlist-toollinks container (may be a <ul> or inline container)
            var $toolLinks = $( '.mw-watchlist-toollinks' ).first();
            if ( $toolLinks.length ) {
                if ( $toolLinks.is( 'ul' ) || $toolLinks.children( 'li' ).length ) {
                    var $targetUl = $toolLinks.is( 'ul' ) ? $toolLinks : $toolLinks.children( 'ul' ).first();
                    $targetUl.append( el( 'li' ).append( $triggerLink ) );
                } else {
                    $toolLinks.append( ' | ', $triggerLink );
                }
            } else {
                // Case 2: Locate the row containing Special:EditWatchlist links ("Edit watchlist", "Clear the watchlist", etc.)
                var $editWatchlistLink = $( '#mw-content-text a[href*="Special:EditWatchlist"], .mw-rcfilters-ui-watchlistTopSectionWidget a[href*="Special:EditWatchlist"]' ).last();
                if ( $editWatchlistLink.length ) {
                    var $parentLi = $editWatchlistLink.closest( 'li' );
                    if ( $parentLi.length && $parentLi.parent().is( 'ul' ) ) {
                        $parentLi.parent().append( el( 'li' ).append( $triggerLink ) );
                    } else {
                        $editWatchlistLink.after( ' | ', $triggerLink );
                    }
                } else {
                    // Fallback: RCFilters watchlist details header
                    var $headerContainer = $( '.mw-rcfilters-ui-watchlistTopSectionWidget-watchlistDetails, #contentSub' ).first();
                    if ( $headerContainer.length ) {
                        $headerContainer.append( ' | ', $triggerLink );
                    }
                }
            }

            // Also register a link in the page "Tools" sidebar/menu as an accessible fallback across all skins.
            var portletLink = mw.util.addPortletLink(
                'p-tb',
                '#',
                'Watchlist indicators',
                't-wl-indicators',
                'Customize read/unread watchlist indicators'
            );
            if ( portletLink ) {
                $( portletLink ).on( 'click', function ( e ) {
                    e.preventDefault();
                    openIndicatorDialog();
                } );
            }
        } );
    } );
}() );
