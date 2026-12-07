/**
 * WatchlistIndicators.js
 * ----------------------
 * Customizes the read/unread indicators (.mw-rcfilters-ui-highlights-color-none)
 * on Wikipedia's modern Watchlist (RCFilters) via an interactive OOUI settings dialog.
 *
 * Features:
 * - Aligns a "Customize indicators" tab directly on the Watchlist action bar after "Clear watchlist"
 *   (with a fallback link in the page "Tools" portlet menu).
 * - Opens an OOUI modal dialog with symbol presets, custom symbol/emoji entry, compact popover
 *   color pickers (3x12 quick swatches + 2D gradient box + HEX/RGB inputs), size, and weight controls.
 * - Includes an isolated Dark/Light live preview box below the form fields that matches the Watchlist's
 *   exact font metrics, leaving the live Watchlist untouched until the user clicks "Save".
 * - Persists settings cleanly via mw.Api().saveOption().
 *
 * Installation:
 * Add the following line to your Special:MyPage/common.js:
 *   importScript( 'User:YourUsername/WatchlistIndicators.js' );
 */

( function () {
    'use strict';

    // Only execute this script when viewing Special:Watchlist.
    if ( mw.config.get( 'wgCanonicalSpecialPageName' ) !== 'Watchlist' ) {
        return;
    }

    // Custom user preference key stored in MediaWiki's database.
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

    // 36 common colors arranged in 3 rows x 12 columns inside the color popover.
    var COLOR_SWATCHES = [
        // Row 1: Bright & high-contrast accents
        '#FFE600', '#FFD700', '#FFA500', '#FF5722', '#FF3B30', '#E91E63',
        '#9C27B0', '#673AB7', '#3F51B5', '#2196F3', '#00BCD4', '#00E676',
        // Row 2: Muted, pastel & dark-mode friendly tones
        '#FFF59D', '#FFCC80', '#FFAB91', '#F48FB1', '#CE93D8', '#9FA8DA',
        '#88A3E8', '#80DEEA', '#80CBC4', '#A5D6A7', '#4E8C62', '#8BC34A',
        // Row 3: Deep shades & grayscale neutrals
        '#C62828', '#AD1457', '#6A1B9A', '#1565C0', '#00695C', '#2E7D32',
        '#FFFFFF', '#EAECF0', '#A2A9B1', '#72777D', '#54595D', '#202122'
    ];

    /**
     * Helper to create a jQuery-wrapped DOM element safely without HTML string literals.
     *
     * @param {string} tagName HTML tag name
     * @return {jQuery} Wrapped DOM element
     */
    function el( tagName ) {
        return $( document.createElement( tagName ) );
    }

    /**
     * Rounds size values cleanly to 2 decimal places to avoid IEEE 754
     * floating-point precision artifacts (e.g., 1.7000000000000002).
     *
     * @param {number|string} val Input size value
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
     * with DEFAULT_CONFIG.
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
     * Validates a 6-digit hex color string (e.g., #FFE600).
     *
     * @param {string} color Candidate hex color
     * @param {string} fallback Safe default hex color
     * @return {string} Validated uppercase hex color
     */
    function sanitizeColor( color, fallback ) {
        var str = String( color || '' ).trim();
        if ( str.charAt( 0 ) !== '#' ) {
            str = '#' + str;
        }
        return /^#[0-9A-Fa-f]{6}$/.test( str ) ? str.toUpperCase() : fallback;
    }

    /**
     * Converts a 6-digit hex color to an { r, g, b } object.
     *
     * @param {string} hex 6-digit hex color
     * @return {Object} RGB components (0-255)
     */
    function hexToRgb( hex ) {
        var clean = sanitizeColor( hex, '#FFFFFF' ).slice( 1 );
        return {
            r: parseInt( clean.slice( 0, 2 ), 16 ),
            g: parseInt( clean.slice( 2, 4 ), 16 ),
            b: parseInt( clean.slice( 4, 6 ), 16 )
        };
    }

    /**
     * Converts R, G, B integer values (0-255) to a 6-digit uppercase hex string.
     *
     * @param {number} r Red (0-255)
     * @param {number} g Green (0-255)
     * @param {number} b Blue (0-255)
     * @return {string} Uppercase hex color
     */
    function rgbToHex( r, g, b ) {
        function toHex( n ) {
            var clamped = Math.max( 0, Math.min( 255, Math.round( Number( n ) || 0 ) ) );
            var h = clamped.toString( 16 ).toUpperCase();
            return h.length === 1 ? '0' + h : h;
        }
        return '#' + toHex( r ) + toHex( g ) + toHex( b );
    }

    /**
     * Converts a 6-digit hex color to HSV ({ h: 0-360, s: 0-1, v: 0-1 }).
     *
     * @param {string} hex 6-digit hex color
     * @return {Object} HSV object
     */
    function hexToHsv( hex ) {
        var rgb = hexToRgb( hex );
        var r = rgb.r / 255;
        var g = rgb.g / 255;
        var b = rgb.b / 255;
        var max = Math.max( r, g, b );
        var min = Math.min( r, g, b );
        var d = max - min;
        var h = 0;
        var s = max === 0 ? 0 : d / max;
        var v = max;

        if ( d !== 0 ) {
            if ( max === r ) {
                h = ( ( g - b ) / d + ( g < b ? 6 : 0 ) ) / 6;
            } else if ( max === g ) {
                h = ( ( b - r ) / d + 2 ) / 6;
            } else {
                h = ( ( r - g ) / d + 4 ) / 6;
            }
        }
        return { h: h * 360, s: s, v: v };
    }

    /**
     * Converts HSV ({ h: 0-360, s: 0-1, v: 0-1 }) to a 6-digit uppercase hex string.
     *
     * @param {number} h Hue (0-360)
     * @param {number} s Saturation (0-1)
     * @param {number} v Value/brightness (0-1)
     * @return {string} Uppercase hex color
     */
    function hsvToHex( h, s, v ) {
        var c = v * s;
        var x = c * ( 1 - Math.abs( ( ( h / 60 ) % 2 ) - 1 ) );
        var m = v - c;
        var r = 0, g = 0, b = 0;

        if ( h < 60 ) {
            r = c; g = x; b = 0;
        } else if ( h < 120 ) {
            r = x; g = c; b = 0;
        } else if ( h < 180 ) {
            r = 0; g = c; b = x;
        } else if ( h < 240 ) {
            r = 0; g = x; b = c;
        } else if ( h < 300 ) {
            r = x; g = 0; b = c;
        } else {
            r = c; g = 0; b = x;
        }
        return rgbToHex( ( r + m ) * 255, ( g + m ) * 255, ( b + m ) * 255 );
    }

    /**
     * Reads computed font metrics from an actual Watchlist entry row on the page
     * so the Live Preview box matches the user's active skin and font scaling.
     *
     * @return {Object} Computed fontSize, fontFamily, and lineHeight
     */
    function getWatchlistFontMetrics() {
        var $sampleLine = $( '.mw-changeslist-line, .mw-enhanced-rc, .mw-changeslist ul.special > li' ).first();
        if ( $sampleLine.length ) {
            var elNode = $sampleLine[ 0 ];
            var styles = window.getComputedStyle( elNode );
            return {
                fontSize: styles.fontSize || '14px',
                fontFamily: styles.fontFamily || 'sans-serif',
                lineHeight: styles.lineHeight || '1.6'
            };
        }
        return {
            fontSize: '14px',
            fontFamily: 'sans-serif',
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

        // Track open color popovers so clicking outside or opening another closes the active one.
        var activeClosePopoverFn = null;

        $( document ).on( 'mousedown.wlColorPopover', function ( e ) {
            if ( activeClosePopoverFn && !$( e.target ).closest( '.wl-color-picker-wrap' ).length ) {
                activeClosePopoverFn();
            }
        } );

        /**
         * Creates a compact custom color picker control with:
         * - A single clickable color swatch button + hex readout on the main form
         * - A popover sub-window (opening downward or upward) containing:
         *   1. Top header row: "Quick colors" on the left + inline "Done" button on the right
         *   2. 3x12 grid of 36 quick-pick color swatches
         *   3. 2D saturation/brightness gradient box (no hue slider or eyedropper)
         *   4. Synchronized HEX, R, G, and B inputs at the bottom
         *
         * @param {string} initialColor Initial 6-digit hex color
         * @param {string} fallbackColor Fallback hex color
         * @param {boolean} openUpward Whether the popover opens above the swatch button
         * @param {Function} onChangeCallback Callback invoked whenever color changes
         * @return {Object} Control wrapper and getter/setter methods
         */
        function createPopoverColorPicker( initialColor, fallbackColor, openUpward, onChangeCallback ) {
            var currentColor = sanitizeColor( initialColor, fallbackColor );
            var currentHsv = hexToHsv( currentColor );
            var isOpen = false;
            var swatchElements = [];

            var $wrap = el( 'div' )
                .addClass( 'wl-color-picker-wrap' )
                .css( {
                    position: 'relative',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px'
                } );

            // Main form trigger swatch button
            var $triggerBtn = el( 'button' )
                .attr( 'type', 'button' )
                .attr( 'title', 'Click to choose color' )
                .css( {
                    width: '44px',
                    height: '28px',
                    backgroundColor: currentColor,
                    border: '1px solid #72777d',
                    borderRadius: '3px',
                    cursor: 'pointer',
                    padding: '0',
                    boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.2)'
                } );

            // Live hex readout next to the swatch button
            var $hexBadge = el( 'span' )
                .text( currentColor )
                .css( {
                    fontFamily: 'monospace',
                    fontSize: '0.9em',
                    color: 'inherit',
                    opacity: '0.9'
                } );

            // Floating popover sub-window
            var popoverPos = {
                position: 'absolute',
                left: '0',
                zIndex: '1000',
                width: '268px',
                padding: '8px 10px',
                backgroundColor: '#1f2328',
                color: '#eaecf0',
                border: '1px solid #54595d',
                borderRadius: '6px',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.45)',
                display: 'none'
            };
            if ( openUpward ) {
                popoverPos.bottom = '34px';
            } else {
                popoverPos.top = '34px';
            }
            var $popover = el( 'div' ).css( popoverPos );

            // --- TOP ROW: "Quick colors" + inline "Done" button on same line ---
            var $topHeader = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px',
                lineHeight: '1'
            } );

            var $quickLabel = el( 'span' )
                .text( 'Quick colors' )
                .css( {
                    fontSize: '0.8em',
                    fontWeight: 'bold',
                    color: '#c8ccd1'
                } );

            var $doneBtn = el( 'button' )
                .attr( 'type', 'button' )
                .text( 'Done' )
                .css( {
                    padding: '2px 8px',
                    fontSize: '0.78em',
                    lineHeight: '1.2',
                    backgroundColor: '#3366cc',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '3px',
                    cursor: 'pointer',
                    fontWeight: 'bold'
                } );

            $topHeader.append( $quickLabel, $doneBtn );

            // --- 1. 3x12 SWATCH GRID ---
            var $swatchGrid = el( 'div' ).css( {
                display: 'grid',
                gridTemplateColumns: 'repeat(12, 1fr)',
                gap: '3px',
                marginBottom: '8px'
            } );

            COLOR_SWATCHES.forEach( function ( hex ) {
                var $swatch = el( 'button' )
                    .attr( 'type', 'button' )
                    .attr( 'title', hex )
                    .css( {
                        width: '100%',
                        height: '13px',
                        backgroundColor: hex,
                        border: '1px solid rgba(255,255,255,0.22)',
                        borderRadius: '2px',
                        padding: '0',
                        cursor: 'pointer',
                        boxSizing: 'border-box'
                    } )
                    .on( 'click', function ( e ) {
                        e.preventDefault();
                        e.stopPropagation();
                        setColor( hex, true, true );
                    } );

                swatchElements.push( { hex: hex, $el: $swatch } );
                $swatchGrid.append( $swatch );
            } );

            // --- 2. INLINE 2D SATURATION/BRIGHTNESS BOX (No hue slider or eyedropper) ---
            var $satBox = el( 'div' ).css( {
                position: 'relative',
                width: '100%',
                height: '86px',
                borderRadius: '4px',
                border: '1px solid #54595d',
                marginBottom: '8px',
                cursor: 'crosshair',
                overflow: 'hidden',
                userSelect: 'none'
            } );

            var $satWhite = el( 'div' ).css( {
                position: 'absolute',
                inset: '0',
                background: 'linear-gradient(to right, #ffffff, rgba(255,255,255,0))'
            } );

            var $satBlack = el( 'div' ).css( {
                position: 'absolute',
                inset: '0',
                background: 'linear-gradient(to top, #000000, rgba(0,0,0,0))'
            } );

            var $satCursor = el( 'div' ).css( {
                position: 'absolute',
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                border: '2px solid #ffffff',
                boxShadow: '0 0 2px #000000',
                transform: 'translate(-5px, -5px)',
                pointerEvents: 'none'
            } );

            $satBox.append( $satWhite, $satBlack, $satCursor );

            function handleSatDrag( clientX, clientY ) {
                var rect = $satBox[ 0 ].getBoundingClientRect();
                var x = Math.max( 0, Math.min( rect.width, clientX - rect.left ) );
                var y = Math.max( 0, Math.min( rect.height, clientY - rect.top ) );
                currentHsv.s = rect.width ? x / rect.width : 0;
                currentHsv.v = rect.height ? 1 - ( y / rect.height ) : 1;
                var newHex = hsvToHex( currentHsv.h, currentHsv.s, currentHsv.v );
                setColor( newHex, false, true );
            }

            $satBox.on( 'mousedown', function ( e ) {
                e.preventDefault();
                e.stopPropagation();
                handleSatDrag( e.clientX, e.clientY );

                $( document ).on( 'mousemove.wlSatDrag', function ( moveEvt ) {
                    handleSatDrag( moveEvt.clientX, moveEvt.clientY );
                } );
                $( document ).on( 'mouseup.wlSatDrag', function () {
                    $( document ).off( '.wlSatDrag' );
                } );
            } );

            // --- 3. HEX & RGB NUMERIC INPUTS AT BOTTOM ---
            var $inputsRow = el( 'div' ).css( {
                display: 'grid',
                gridTemplateColumns: '1.7fr 1fr 1fr 1fr',
                gap: '4px',
                alignItems: 'center'
            } );

            function makeMiniField( labelText, maxLen, widthPx ) {
                var $box = el( 'div' ).css( {
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1px'
                } );
                var $lbl = el( 'label' )
                    .text( labelText )
                    .css( {
                        fontSize: '0.7em',
                        color: '#a2a9b1',
                        textAlign: 'center'
                    } );
                var $inp = el( 'input' )
                    .attr( 'type', 'text' )
                    .attr( 'maxlength', maxLen )
                    .css( {
                        width: widthPx || '100%',
                        padding: '2px 4px',
                        fontSize: '0.8em',
                        fontFamily: 'monospace',
                        backgroundColor: '#101418',
                        color: '#eaecf0',
                        border: '1px solid #54595d',
                        borderRadius: '3px',
                        textAlign: 'center',
                        boxSizing: 'border-box'
                    } );
                $box.append( $lbl, $inp );
                return { $box: $box, $inp: $inp };
            }

            var hexField = makeMiniField( 'HEX', 7 );
            var rField = makeMiniField( 'R', 3 );
            var gField = makeMiniField( 'G', 3 );
            var bField = makeMiniField( 'B', 3 );

            $inputsRow.append( hexField.$box, rField.$box, gField.$box, bField.$box );

            // Input event handlers for HEX and R/G/B fields
            hexField.$inp.on( 'change input', function () {
                var val = $( this ).val().trim();
                if ( val.charAt( 0 ) !== '#' ) {
                    val = '#' + val;
                }
                if ( /^#[0-9A-Fa-f]{6}$/.test( val ) ) {
                    setColor( val.toUpperCase(), true, true );
                }
            } );

            function handleRgbInput() {
                var r = parseInt( rField.$inp.val(), 10 );
                var g = parseInt( gField.$inp.val(), 10 );
                var b = parseInt( bField.$inp.val(), 10 );
                if ( !isNaN( r ) && !isNaN( g ) && !isNaN( b ) ) {
                    setColor( rgbToHex( r, g, b ), true, true );
                }
            }
            rField.$inp.on( 'change input', handleRgbInput );
            gField.$inp.on( 'change input', handleRgbInput );
            bField.$inp.on( 'change input', handleRgbInput );

            function closePopover() {
                isOpen = false;
                $popover.hide();
                if ( activeClosePopoverFn === closePopover ) {
                    activeClosePopoverFn = null;
                }
            }

            function openPopover() {
                if ( activeClosePopoverFn && activeClosePopoverFn !== closePopover ) {
                    activeClosePopoverFn();
                }
                isOpen = true;
                $popover.show();
                activeClosePopoverFn = closePopover;
            }

            $triggerBtn.on( 'click', function ( e ) {
                e.preventDefault();
                e.stopPropagation();
                if ( isOpen ) {
                    closePopover();
                } else {
                    openPopover();
                }
            } );

            $doneBtn.on( 'click', function ( e ) {
                e.preventDefault();
                e.stopPropagation();
                closePopover();
            } );

            $popover.on( 'mousedown click', function ( e ) {
                e.stopPropagation();
            } );

            /**
             * Updates internal color state, swatch highlights, 2D gradient base, and inputs.
             *
             * @param {string} hex 6-digit hex color
             * @param {boolean} recalcHsv Whether to recompute HSV from hex
             * @param {boolean} notify Whether to fire onChangeCallback
             */
            function setColor( hex, recalcHsv, notify ) {
                currentColor = sanitizeColor( hex, fallbackColor );
                if ( recalcHsv ) {
                    currentHsv = hexToHsv( currentColor );
                }

                $triggerBtn.css( 'backgroundColor', currentColor );
                $hexBadge.text( currentColor );

                // Update 2D gradient base hue & cursor position
                var pureHueHex = hsvToHex( currentHsv.h, 1, 1 );
                $satBox.css( 'backgroundColor', pureHueHex );
                $satCursor.css( {
                    left: ( currentHsv.s * 100 ) + '%',
                    top: ( ( 1 - currentHsv.v ) * 100 ) + '%'
                } );

                // Update active swatch ring
                swatchElements.forEach( function ( item ) {
                    if ( item.hex === currentColor ) {
                        item.$el.css( {
                            outline: '2px solid #ffffff',
                            outlineOffset: '-1px'
                        } );
                    } else {
                        item.$el.css( {
                            outline: 'none'
                        } );
                    }
                } );

                // Update bottom HEX & RGB fields
                var rgb = hexToRgb( currentColor );
                hexField.$inp.val( currentColor );
                rField.$inp.val( rgb.r );
                gField.$inp.val( rgb.g );
                bField.$inp.val( rgb.b );

                if ( notify && typeof onChangeCallback === 'function' ) {
                    onChangeCallback( currentColor );
                }
            }

            // Initialize UI state
            setColor( currentColor, true, false );

            $popover.append( $topHeader, $swatchGrid, $satBox, $inputsRow );
            $wrap.append( $triggerBtn, $hexBadge, $popover );

            return {
                $element: $wrap,
                getValue: function () {
                    return currentColor;
                },
                setValue: function ( newHex ) {
                    setColor( newHex, true, false );
                },
                close: closePopover
            };
        }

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

        // Top close icon only; bottom footer contains Reset defaults, Cancel link, and Save.
        WatchlistIndicatorDialog.static.actions = [
            {
                label: 'Close',
                flags: [ 'safe', 'close' ]
            }
        ];

        /**
         * Builds all form controls, the Live Preview box (placed below fields),
         * and the bottom footer bar (Reset defaults left; Cancel link + Save right).
         */
        WatchlistIndicatorDialog.prototype.initialize = function () {
            WatchlistIndicatorDialog.super.prototype.initialize.apply( this, arguments );

            var self = this;
            var current = getSavedConfig();
            var watchlistMetrics = getWatchlistFontMetrics();

            // Main panel inside the modal (extra vertical height to eliminate scrolling).
            this.panel = new OO.ui.PanelLayout( {
                padded: true,
                expanded: false
            } );
            this.panel.$element.css( 'padding-bottom', '10px' );

            // --- 1. HELPER TO BUILD COMPACT CONTROL GROUPS (UNREAD vs. READ) ---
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
                    placeholder: 'Symbol'
                } );
                symbolInput.$element.css( 'width', '76px' );

                // Put Symbol preset + Custom symbol side-by-side to keep modal compact
                var $symbolRow = el( 'div' ).css( {
                    display: 'flex',
                    gap: '8px',
                    alignItems: 'center',
                    width: '100%'
                } );
                dropdown.$element.css( 'flex', '1' );
                $symbolRow.append( dropdown.$element, symbolInput.$element );

                // Popover color picker (opens downward for Unread, upward for Read)
                var colorPicker = createPopoverColorPicker(
                    initial.color,
                    prefix === 'unread' ? DEFAULT_CONFIG.unreadColor : DEFAULT_CONFIG.readColor,
                    prefix === 'read',
                    function () {
                        self.updatePreview();
                    }
                );

                // Size input in em units (wider to fill space cleanly)
                var sizeInput = new OO.ui.NumberInputWidget( {
                    value: cleanSize( initial.size, 1.25 ),
                    min: 0.5,
                    max: 2.5,
                    step: 0.05
                } );
                sizeInput.$element.css( {
                    flex: '1.35',
                    minWidth: '150px',
                    maxWidth: 'none'
                } );

                // Font weight selector on the same line as Size
                var weightDropdown = new OO.ui.DropdownInputWidget( {
                    options: [
                        { data: 'normal', label: 'Normal' },
                        { data: 'bold', label: 'Bold' }
                    ],
                    value: initial.weight
                } );
                weightDropdown.$element.css( {
                    flex: '1',
                    minWidth: '110px'
                } );

                var $sizeWeightRow = el( 'div' ).css( {
                    display: 'flex',
                    gap: '10px',
                    alignItems: 'center',
                    width: '100%'
                } ).append( sizeInput.$element, weightDropdown.$element );

                // Sync dropdown -> text input
                dropdown.on( 'change', function ( val ) {
                    if ( val !== 'CUSTOM' ) {
                        symbolInput.setValue( val );
                    }
                    self.updatePreview();
                } );

                // Sync text input -> dropdown
                symbolInput.on( 'change', function ( val ) {
                    var matched = SYMBOL_PRESETS.some( function ( item ) {
                        return item.data !== 'CUSTOM' && item.data === val;
                    } );
                    dropdown.setValue( matched ? val : 'CUSTOM' );
                    self.updatePreview();
                } );

                // Clean floating-point size steps immediately
                sizeInput.on( 'change', function ( val ) {
                    var cleaned = cleanSize( val, 1.25 );
                    if ( String( cleaned ) !== String( val ) ) {
                        sizeInput.setValue( cleaned );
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
                    new OO.ui.FieldLayout(
                        new OO.ui.Widget( { content: [ $symbolRow ] } ),
                        { label: 'Symbol', align: 'left' }
                    ),
                    new OO.ui.FieldLayout(
                        new OO.ui.Widget( { content: [ colorPicker.$element ] } ),
                        { label: 'Color', align: 'left' }
                    ),
                    new OO.ui.FieldLayout(
                        new OO.ui.Widget( { content: [ $sizeWeightRow ] } ),
                        { label: 'Size & weight', align: 'left' }
                    )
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

            // --- 2. LIVE PREVIEW BOX (Placed BELOW the form fields) ---
            this.previewTheme = 'dark';

            this.$previewBox = el( 'div' ).css( {
                padding: '10px 12px',
                borderRadius: '6px',
                border: '1px solid #54595d',
                marginTop: '14px',
                marginBottom: '14px',
                fontFamily: watchlistMetrics.fontFamily,
                fontSize: watchlistMetrics.fontSize,
                lineHeight: watchlistMetrics.lineHeight,
                fontWeight: 'normal'
            } );

            // Preview header with 3 spaces between "Live Preview" and unbolded subtitle
            var $previewHeader = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px',
                fontSize: '0.88em'
            } );

            var $previewTitleWrap = el( 'span' ).append(
                el( 'strong' ).text( 'Live Preview' ),
                el( 'span' )
                    .css( {
                        fontWeight: 'normal',
                        opacity: '0.85',
                        whiteSpace: 'pre'
                    } )
                    .text( '   (Watchlist updates after saving)' )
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
            $previewHeader.append( $previewTitleWrap, this.themeToggleBtn.$element );

            // Sample Unread Row (normal weight "Example Article")
            this.$previewUnreadSym = el( 'span' ).css( {
                display: 'inline-block',
                width: '1.4em',
                textAlign: 'center',
                marginRight: '4px'
            } );
            this.$previewUnreadTitle = el( 'span' )
                .css( 'font-weight', 'normal' )
                .text( 'Example Article' );
            var $unreadRow = el( 'div' ).css( 'font-weight', 'normal' ).append(
                this.$previewUnreadSym,
                el( 'span' ).text( ' 21:05 ' ),
                this.$previewUnreadTitle,
                el( 'span' ).css( 'opacity', '0.8' ).text( ' (diff | hist) . . (+42) . . EditorName' )
            );

            // Sample Read Row
            this.$previewReadSym = el( 'span' ).css( {
                display: 'inline-block',
                width: '1.4em',
                textAlign: 'center',
                marginRight: '4px'
            } );
            this.$previewReadTitle = el( 'span' )
                .css( 'font-weight', 'normal' )
                .text( 'Visited Article' );
            var $readRow = el( 'div' ).css( 'font-weight', 'normal' ).append(
                this.$previewReadSym,
                el( 'span' ).text( ' 19:40 ' ),
                this.$previewReadTitle,
                el( 'span' ).css( 'opacity', '0.8' ).text( ' (diff | hist) . . (-12) . . AnotherEditor' )
            );

            this.$previewBox.append( $previewHeader, $unreadRow, $readRow );

            // --- 3. BOTTOM ACTION BAR (Reset defaults left; Cancel link + Save right) ---
            var $footerRow = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingTop: '10px',
                borderTop: '1px solid rgba(162, 169, 177, 0.35)'
            } );

            var resetBtn = new OO.ui.ButtonWidget( {
                label: 'Reset defaults',
                flags: [ 'destructive' ]
            } );
            resetBtn.on( 'click', function () {
                self.setFormValues( DEFAULT_CONFIG );
            } );

            var $rightActions = el( 'div' ).css( {
                display: 'flex',
                alignItems: 'center',
                gap: '14px'
            } );

            var $cancelLink = el( 'a' )
                .attr( 'href', '#' )
                .text( 'Cancel' )
                .css( {
                    textDecoration: 'none',
                    fontSize: '0.95em'
                } )
                .on( 'click', function ( e ) {
                    e.preventDefault();
                    if ( activeClosePopoverFn ) {
                        activeClosePopoverFn();
                    }
                    self.close( { action: 'cancel' } );
                } );

            var saveBtn = new OO.ui.ButtonWidget( {
                label: 'Save',
                flags: [ 'primary', 'progressive' ]
            } );
            saveBtn.on( 'click', function () {
                if ( activeClosePopoverFn ) {
                    activeClosePopoverFn();
                }
                var newConfig = self.getFormValues();
                var serialized = JSON.stringify( newConfig );

                saveBtn.setDisabled( true );
                new mw.Api().saveOption( OPTION_KEY, serialized ).then( function () {
                    mw.user.options.set( OPTION_KEY, serialized );
                    applyStylesToWatchlist( newConfig );
                    mw.notify( 'Watchlist indicator settings saved.', { type: 'success' } );
                    saveBtn.setDisabled( false );
                    self.close( { action: 'save' } );
                }, function () {
                    mw.notify( 'Failed to save Watchlist indicator settings.', { type: 'error' } );
                    saveBtn.setDisabled( false );
                } );
            } );

            $rightActions.append( $cancelLink, saveBtn.$element );
            $footerRow.append( resetBtn.$element, $rightActions );

            // Assemble all elements inside the dialog body in the requested order:
            // Unread fields -> Read fields -> Live Preview -> Bottom action bar
            this.panel.$element.append(
                this.unreadControls.fieldset.$element,
                el( 'hr' ).css( { margin: '10px 0', opacity: '0.25' } ),
                this.readControls.fieldset.$element,
                this.$previewBox,
                $footerRow
            );

            this.$body.append( this.panel.$element );

            // Render initial preview state.
            this.updatePreview();
        };

        /**
         * Ensures the inner body area has +15px extra vertical height so all fields,
         * preview box, and footer fit cleanly without scrolling.
         *
         * @return {number} Body height in pixels
         */
        WatchlistIndicatorDialog.prototype.getBodyHeight = function () {
            var baseHeight = WatchlistIndicatorDialog.super.prototype.getBodyHeight.apply( this, arguments );
            return baseHeight + 15;
        };

        /**
         * Reads the current values from all dialog form inputs.
         *
         * @return {Object} Draft configuration object
         */
        WatchlistIndicatorDialog.prototype.getFormValues = function () {
            return {
                unreadSymbol: this.unreadControls.symbolInput.getValue() || DEFAULT_CONFIG.unreadSymbol,
                unreadColor: sanitizeColor( this.unreadControls.colorPicker.getValue(), DEFAULT_CONFIG.unreadColor ),
                unreadSize: cleanSize( this.unreadControls.sizeInput.getValue(), DEFAULT_CONFIG.unreadSize ),
                unreadWeight: this.unreadControls.weightDropdown.getValue(),
                readSymbol: this.readControls.symbolInput.getValue() || DEFAULT_CONFIG.readSymbol,
                readColor: sanitizeColor( this.readControls.colorPicker.getValue(), DEFAULT_CONFIG.readColor ),
                readSize: cleanSize( this.readControls.sizeInput.getValue(), DEFAULT_CONFIG.readSize ),
                readWeight: this.readControls.weightDropdown.getValue()
            };
        };

        /**
         * Populates all dialog controls with a given configuration object.
         *
         * @param {Object} cfg Configuration object
         */
        WatchlistIndicatorDialog.prototype.setFormValues = function ( cfg ) {
            if ( !this.unreadControls || !this.readControls ) {
                return;
            }
            this.unreadControls.symbolInput.setValue( cfg.unreadSymbol );
            this.unreadControls.colorPicker.setValue( cfg.unreadColor );
            this.unreadControls.sizeInput.setValue( cleanSize( cfg.unreadSize, DEFAULT_CONFIG.unreadSize ) );
            this.unreadControls.weightDropdown.setValue( cfg.unreadWeight );

            this.readControls.symbolInput.setValue( cfg.readSymbol );
            this.readControls.colorPicker.setValue( cfg.readColor );
            this.readControls.sizeInput.setValue( cleanSize( cfg.readSize, DEFAULT_CONFIG.readSize ) );
            this.readControls.weightDropdown.setValue( cfg.readWeight );

            this.updatePreview();
        };

        /**
         * Updates ONLY the Live Preview box inside the dialog.
         * Deliberately does NOT modify the underlying Watchlist page until Save.
         */
        WatchlistIndicatorDialog.prototype.updatePreview = function () {
            if ( !this.unreadControls || !this.readControls ) {
                return;
            }
            var draft = this.getFormValues();
            var isDark = this.previewTheme === 'dark';

            this.$previewBox.css( {
                backgroundColor: isDark ? '#101418' : '#ffffff',
                color: isDark ? '#eaecf0' : '#202122',
                borderColor: isDark ? '#54595d' : '#a2a9b1'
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

        // Instantiate a single OOUI WindowManager to host the dialog.
        var windowManager = new OO.ui.WindowManager();
        $( document.body ).append( windowManager.$element );

        var indicatorDialog = new WatchlistIndicatorDialog( {
            size: 'medium'
        } );
        windowManager.addWindows( [ indicatorDialog ] );

        /**
         * Opens the settings dialog and populates the latest saved values once ready.
         */
        function openIndicatorDialog() {
            var instance = windowManager.openWindow( indicatorDialog );
            instance.opened.then( function () {
                indicatorDialog.setFormValues( getSavedConfig() );
            } );
        }

        // --- 4. INJECT "CUSTOMIZE INDICATORS" TAB ON WATCHLIST ACTION BAR ---
        $( function () {
            if ( $( '#ca-wl-indicators' ).length ) {
                return;
            }

            // Locate the existing Watchlist action tabs ("View watchlist", "Edit watchlist", "Clear watchlist")
            var $clearLink = $( 'a[href*="Special:EditWatchlist/clear"]' ).first();
            var $clearLi = $clearLink.closest( 'li' );

            if ( $clearLi.length ) {
                // Clone the exact <li> tab item structure so alignment, spacing, and skin classes match 1:1
                var $newLi = $clearLi.clone();
                $newLi
                    .attr( 'id', 'ca-wl-indicators' )
                    .removeClass( 'selected active' );

                var $newAnchor = $newLi.find( 'a' ).first();
                $newAnchor
                    .attr( 'href', '#' )
                    .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
                    .off( 'click' )
                    .on( 'click', function ( e ) {
                        e.preventDefault();
                        openIndicatorDialog();
                    } );

                // Vector 2022 wraps tab labels inside a <span> inside the <a>; preserve that inner <span> if present
                var $innerSpan = $newAnchor.find( 'span' ).first();
                if ( $innerSpan.length ) {
                    $innerSpan.text( 'Customize indicators' );
                } else {
                    $newAnchor.text( 'Customize indicators' );
                }

                $clearLi.after( $newLi );
            } else {
                // Fallback for custom skins without the standard EditWatchlist tab list
                var $toolLinks = $( '.mw-watchlist-toollinks' ).first();
                if ( $toolLinks.length ) {
                    var $fallbackLink = el( 'a' )
                        .attr( 'id', 'ca-wl-indicators' )
                        .attr( 'href', '#' )
                        .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
                        .text( 'Customize indicators' )
                        .on( 'click', function ( e ) {
                            e.preventDefault();
                            openIndicatorDialog();
                        } );

                    if ( $toolLinks.is( 'ul' ) ) {
                        $toolLinks.append( el( 'li' ).append( $fallbackLink ) );
                    } else {
                        $toolLinks.append( $fallbackLink );
                    }
                }
            }

            // Also register a link in the page "Tools" portlet menu as an accessible fallback across all skins.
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
