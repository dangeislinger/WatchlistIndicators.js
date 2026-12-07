/**
 * WatchlistIndicators.js
 * ----------------------
 * Customizes the read/unread indicators (.mw-rcfilters-ui-highlights-color-none)
 * on Wikipedia's modern Watchlist (RCFilters) via an interactive OOUI settings dialog.
 *
 * Features:
 * - Adds a "Customize indicators" tab to the Watchlist navigation tab bar (plus a Tools menu fallback).
 * - Opens a compact OOUI modal dialog to pick symbols, colors, sizes, and font weights without scrolling.
 * - Includes an isolated Dark/Light live preview box matched 1:1 to your Watchlist's font metrics.
 * - Custom popover color picker with a 3-row x 12-column quick swatch grid, inline 2D gradient square,
 *   compact "Done" button, and synchronized HEX / R / G / B inputs.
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
        // Row 1: Bright & high-contrast accents (great for dark mode)
        '#FFE600', '#FFD700', '#FFA500', '#FF6B35', '#FF3B30', '#FF2D55',
        '#E056FD', '#A55EEA', '#5488FF', '#00D2D3', '#36C96C', '#7BED9F',
        // Row 2: Muted & mid-tone shades
        '#D4AC0D', '#CA6F1E', '#C0392B', '#AD1457', '#8E44AD', '#5B2C6F',
        '#2980B9', '#16A085', '#4E8C62', '#27AE60', '#7F8C8D', '#95A5A6',
        // Row 3: Deep tones & grayscale
        '#7D6608', '#784212', '#641E16', '#4A235A', '#1B4F72', '#0E6251',
        '#145A32', '#FFFFFF', '#D5DBDB', '#808B96', '#2C3E50', '#000000'
    ];

    /**
     * Helper to create a jQuery-wrapped DOM element safely without HTML tag string literals.
     *
     * @param {string} tagName HTML tag name (e.g., 'div', 'span', 'input')
     * @return {jQuery} Wrapped DOM element
     */
    function el( tagName ) {
        return $( document.createElement( tagName ) );
    }

    /**
     * Rounds font size numbers cleanly to 2 decimal places to prevent IEEE 754
     * floating-point drift (such as 1.7000000000000002).
     *
     * @param {number|string} val Raw numeric size
     * @param {number} fallback Safe default size
     * @return {number} Clean 2-decimal number
     */
    function cleanSize( val, fallback ) {
        var num = parseFloat( val );
        if ( isNaN( num ) ) {
            return fallback;
        }
        var clamped = Math.min( 2.5, Math.max( 0.5, num ) );
        return Math.round( clamped * 100 ) / 100;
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
            .replace( /\/g, '\\' )
            .replace( /"/g, '\"' )
            .replace( /
/g, '' );
    }

    /**
     * Validates a 6-digit hex color string (e.g., #FFE600). Returns fallback if invalid.
     *
     * @param {string} color Candidate hex color
     * @param {string} fallback Safe default hex color
     * @return {string} Validated hex color (uppercase)
     */
    function sanitizeColor( color, fallback ) {
        var str = String( color || '' ).trim();
        if ( /^#[0-9A-Fa-f]{6}$/.test( str ) ) {
            return str.toUpperCase();
        }
        return fallback;
    }

    /**
     * Converts a 6-digit hex color to an { r, g, b } object (0-255).
     *
     * @param {string} hex 6-digit hex color
     * @return {Object} RGB components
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
     * Converts R, G, B integers (0-255) into an uppercase 6-digit hex string.
     *
     * @param {number} r Red (0-255)
     * @param {number} g Green (0-255)
     * @param {number} b Blue (0-255)
     * @return {string} Hex color string
     */
    function rgbToHex( r, g, b ) {
        function toHex( n ) {
            var clamped = Math.min( 255, Math.max( 0, Math.round( Number( n ) || 0 ) ) );
            var h = clamped.toString( 16 ).toUpperCase();
            return h.length === 1 ? '0' + h : h;
        }
        return '#' + toHex( r ) + toHex( g ) + toHex( b );
    }

    /**
     * Converts HSV (h: 0-360, s: 0-1, v: 0-1) to RGB (0-255).
     */
    function hsvToRgb( h, s, v ) {
        var c = v * s;
        var x = c * ( 1 - Math.abs( ( ( h / 60 ) % 2 ) - 1 ) );
        var m = v - c;
        var r1 = 0, g1 = 0, b1 = 0;

        if ( h >= 0 && h < 60 ) {
            r1 = c; g1 = x; b1 = 0;
        } else if ( h >= 60 && h < 120 ) {
            r1 = x; g1 = c; b1 = 0;
        } else if ( h >= 120 && h < 180 ) {
            r1 = 0; g1 = c; b1 = x;
        } else if ( h >= 180 && h < 240 ) {
            r1 = 0; g1 = x; b1 = c;
        } else if ( h >= 240 && h < 300 ) {
            r1 = x; g1 = 0; b1 = c;
        } else {
            r1 = c; g1 = 0; b1 = x;
        }

        return {
            r: Math.round( ( r1 + m ) * 255 ),
            g: Math.round( ( g1 + m ) * 255 ),
            b: Math.round( ( b1 + m ) * 255 )
        };
    }

    /**
     * Converts RGB (0-255) to HSV (h: 0-360, s: 0-1, v: 0-1).
     */
    function rgbToHsv( r, g, b ) {
        var rn = r / 255;
        var gn = g / 255;
        var bn = b / 255;
        var max = Math.max( rn, gn, bn );
        var min = Math.min( rn, gn, bn );
        var d = max - min;
        var h = 0;
        var s = max === 0 ? 0 : d / max;
        var v = max;

        if ( d !== 0 ) {
            if ( max === rn ) {
                h = 60 * ( ( ( gn - bn ) / d ) % 6 );
            } else if ( max === gn ) {
                h = 60 * ( ( bn - rn ) / d + 2 );
            } else {
                h = 60 * ( ( rn - gn ) / d + 4 );
            }
        }
        if ( h < 0 ) {
            h += 360;
        }
        return { h: h, s: s, v: v };
    }

    /**
     * Samples the computed font-size, font-family, and line-height of an actual
     * Watchlist entry on the current page so the Live Preview matches 1:1.
     *
     * @return {Object} Computed font metrics
     */
    function getWatchlistFontMetrics() {
        var $sampleLine = $( '.mw-changeslist-line-inner, .mw-changeslist-line, .mw-enhanced-rc' ).first();
        if ( $sampleLine.length ) {
            var computed = window.getComputedStyle( $sampleLine[ 0 ] );
            return {
                fontSize: computed.fontSize || '14px',
                fontFamily: computed.fontFamily || 'sans-serif',
                lineHeight: computed.lineHeight || '1.6'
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

        /**
         * Custom OOUI ProcessDialog for configuring Watchlist read/unread indicators.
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
         * Builds a single clickable color block that opens a compact popover sub-window:
         *   - Top: "Quick colors" header + compact "Done" button on the same line,
         *          followed by a 3-row x 12-column swatch grid (half-width swatches).
         *   - Middle: Inline 2D saturation/brightness gradient square (hue preserved from swatch/hex).
         *   - Bottom: Synchronized HEX, R, G, and B inputs.
         *
         * @param {string} initialColor Initial 6-digit hex color
         * @param {string} placement 'below' (opens downward) or 'above' (opens upward)
         * @param {Function} onChange Callback invoked whenever the color changes
         * @return {Object} Controller object for reading/writing the color value
         */
        function createColorPickerField( initialColor, placement, onChange ) {
            var currentColor = sanitizeColor( initialColor, '#FFFFFF' );
            var initialRgb = hexToRgb( currentColor );
            var hsvState = rgbToHsv( initialRgb.r, initialRgb.g, initialRgb.b );
            var isOpen = false;
            var isUpdating = false;
            var swatchButtons = [];

            var $wrapper = el( 'div' ).css( {
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px'
            } );

            // Main clickable color swatch button
            var $colorButton = el( 'button' )
                .attr( 'type', 'button' )
                .attr( 'title', 'Click to open color picker' )
                .css( {
                    width: '48px',
                    height: '28px',
                    backgroundColor: currentColor,
                    border: '2px solid #a2a9b1',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    padding: '0',
                    boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.2)'
                } );

            // Readout badge next to color block
            var $hexBadge = el( 'span' )
                .text( currentColor )
                .css( {
                    fontFamily: 'monospace',
                    fontSize: '0.92em',
                    opacity: '0.85'
                } );

            // Popover sub-window positioned either below or above the color block
            var popoverPositionCss = {
                position: 'absolute',
                left: '0',
                zIndex: '1000',
                width: '264px',
                padding: '8px 10px',
                backgroundColor: '#ffffff',
                color: '#202122',
                border: '1px solid #a2a9b1',
                borderRadius: '6px',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.35)',
                display: 'none'
            };

            if ( placement === 'above' ) {
                popoverPositionCss.bottom = '34px';
            } else {
                popoverPositionCss.top = '34px';
            }

            var $popover = el( 'div' ).css( popoverPositionCss );

            // Prevent clicks inside the popover from bubbling to document and closing it
            $popover.on( 'mousedown click', function ( e ) {
                e.stopPropagation();
            } );

            // --- TOP OF POPOVER: HEADER ("Quick colors" + compact "Done" button) & 3x12 SWATCH GRID ---
            var $headerRow = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '5px',
                lineHeight: '1'
            } );

            var $gridLabel = el( 'span' )
                .text( 'Quick colors' )
                .css( {
                    fontSize: '11px',
                    fontWeight: 'bold',
                    color: '#54595d',
                    lineHeight: '1'
                } );

            var $doneBtn = el( 'button' )
                .attr( 'type', 'button' )
                .text( 'Done' )
                .css( {
                    fontSize: '11px',
                    fontWeight: 'bold',
                    lineHeight: '1',
                    padding: '2px 7px',
                    margin: '0',
                    backgroundColor: '#3366cc',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '3px',
                    cursor: 'pointer'
                } )
                .on( 'click', function ( e ) {
                    e.preventDefault();
                    e.stopPropagation();
                    closePopover();
                } );

            $headerRow.append( $gridLabel, $doneBtn );

            // 12 columns x 3 rows = 36 half-width swatches
            var $swatchGrid = el( 'div' ).css( {
                display: 'grid',
                gridTemplateColumns: 'repeat(12, 1fr)',
                gap: '3px',
                marginBottom: '8px',
                paddingBottom: '8px',
                borderBottom: '1px solid #eaecf0'
            } );

            COLOR_SWATCHES.forEach( function ( hex ) {
                var $btn = el( 'button' )
                    .attr( 'type', 'button' )
                    .attr( 'title', hex )
                    .attr( 'data-hex', hex )
                    .css( {
                        width: '100%',
                        height: '16px',
                        backgroundColor: hex,
                        border: '1px solid rgba(0, 0, 0, 0.25)',
                        borderRadius: '2px',
                        padding: '0',
                        cursor: 'pointer',
                        boxSizing: 'border-box'
                    } )
                    .on( 'click', function ( e ) {
                        e.preventDefault();
                        e.stopPropagation();
                        // Keep popover open when selecting a swatch
                        setColor( hex, true, true );
                    } );

                swatchButtons.push( $btn );
                $swatchGrid.append( $btn );
            } );

            // --- MIDDLE OF POPOVER: INLINE 2D SATURATION/BRIGHTNESS GRADIENT SQUARE ---
            var $gradientSection = el( 'div' ).css( {
                marginBottom: '8px',
                paddingBottom: '8px',
                borderBottom: '1px solid #eaecf0'
            } );

            var $svSquare = el( 'div' ).css( {
                position: 'relative',
                width: '100%',
                height: '88px',
                borderRadius: '4px',
                border: '1px solid #a2a9b1',
                cursor: 'crosshair',
                overflow: 'hidden',
                userSelect: 'none'
            } );

            var $svWhiteGrad = el( 'div' ).css( {
                position: 'absolute',
                inset: '0',
                background: 'linear-gradient(to right, #ffffff, rgba(255,255,255,0))'
            } );

            var $svBlackGrad = el( 'div' ).css( {
                position: 'absolute',
                inset: '0',
                background: 'linear-gradient(to bottom, rgba(0,0,0,0), #000000)'
            } );

            var $svThumb = el( 'div' ).css( {
                position: 'absolute',
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                border: '2px solid #ffffff',
                boxShadow: '0 0 2px rgba(0,0,0,0.9)',
                transform: 'translate(-50%, -50%)',
                pointerEvents: 'none'
            } );

            $svSquare.append( $svWhiteGrad, $svBlackGrad, $svThumb );
            $gradientSection.append( $svSquare );

            function handleSvPointer( clientX, clientY ) {
                var rect = $svSquare[ 0 ].getBoundingClientRect();
                var x = Math.min( rect.width, Math.max( 0, clientX - rect.left ) );
                var y = Math.min( rect.height, Math.max( 0, clientY - rect.top ) );
                hsvState.s = rect.width ? x / rect.width : 0;
                hsvState.v = rect.height ? 1 - ( y / rect.height ) : 1;
                var rgb = hsvToRgb( hsvState.h, hsvState.s, hsvState.v );
                setColor( rgbToHex( rgb.r, rgb.g, rgb.b ), true, false );
            }

            $svSquare.on( 'mousedown', function ( e ) {
                e.preventDefault();
                handleSvPointer( e.clientX, e.clientY );
                var onMove = function ( moveEvt ) {
                    handleSvPointer( moveEvt.clientX, moveEvt.clientY );
                };
                var onUp = function () {
                    $( document ).off( 'mousemove', onMove );
                    $( document ).off( 'mouseup', onUp );
                };
                $( document ).on( 'mousemove', onMove );
                $( document ).on( 'mouseup', onUp );
            } );

            // --- BOTTOM OF POPOVER: HEX & R / G / B INPUTS ---
            var $bottomRow = el( 'div' ).css( {
                display: 'flex',
                gap: '5px',
                alignItems: 'center'
            } );

            function createLabeledField( labelText, widthPx, maxLen ) {
                var $col = el( 'div' ).css( {
                    display: 'flex',
                    flexDirection: 'column',
                    width: widthPx + 'px'
                } );
                var $lbl = el( 'label' )
                    .text( labelText )
                    .css( {
                        fontSize: '10px',
                        fontWeight: 'bold',
                        color: '#54595d',
                        marginBottom: '2px',
                        textAlign: 'center'
                    } );
                var $inp = el( 'input' )
                    .attr( 'type', 'text' )
                    .attr( 'maxlength', maxLen )
                    .css( {
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '3px 4px',
                        fontSize: '11px',
                        fontFamily: 'monospace',
                        textAlign: 'center',
                        border: '1px solid #a2a9b1',
                        borderRadius: '3px',
                        backgroundColor: '#ffffff',
                        color: '#202122'
                    } );
                $col.append( $lbl, $inp );
                return { col: $col, input: $inp };
            }

            var hexField = createLabeledField( 'HEX', 76, 7 );
            var rField = createLabeledField( 'R', 48, 3 );
            var gField = createLabeledField( 'G', 48, 3 );
            var bField = createLabeledField( 'B', 48, 3 );

            $bottomRow.append( hexField.col, rField.col, gField.col, bField.col );
            $popover.append( $headerRow, $swatchGrid, $gradientSection, $bottomRow );
            $wrapper.append( $colorButton, $hexBadge, $popover );

            /**
             * Refreshes the 2D gradient square background hue and thumb position.
             */
            function syncGradientUi() {
                var pureHueRgb = hsvToRgb( hsvState.h, 1, 1 );
                $svSquare.css( 'backgroundColor', rgbToHex( pureHueRgb.r, pureHueRgb.g, pureHueRgb.b ) );
                $svThumb.css( {
                    left: ( hsvState.s * 100 ) + '%',
                    top: ( ( 1 - hsvState.v ) * 100 ) + '%'
                } );
            }

            /**
             * Updates the active ring on matching swatches inside the 3x12 grid.
             */
            function highlightMatchingSwatch( hex ) {
                swatchButtons.forEach( function ( $btn ) {
                    if ( $btn.attr( 'data-hex' ) === hex ) {
                        $btn.css( {
                            outline: '2px solid #3366cc',
                            outlineOffset: '1px'
                        } );
                    } else {
                        $btn.css( {
                            outline: 'none',
                            outlineOffset: '0'
                        } );
                    }
                } );
            }

            /**
             * Synchronizes all visual parts of the color picker and triggers onChange.
             *
             * @param {string} hex 6-digit hex color
             * @param {boolean} notify Whether to invoke external onChange callback
             * @param {boolean} recomputeHsv Whether to recalculate HSV from RGB
             */
            function setColor( hex, notify, recomputeHsv ) {
                if ( isUpdating ) {
                    return;
                }
                isUpdating = true;

                var validHex = sanitizeColor( hex, currentColor );
                currentColor = validHex;
                var rgb = hexToRgb( validHex );

                if ( recomputeHsv !== false ) {
                    hsvState = rgbToHsv( rgb.r, rgb.g, rgb.b );
                }

                $colorButton.css( 'backgroundColor', validHex );
                $hexBadge.text( validHex );
                hexField.input.val( validHex );
                rField.input.val( rgb.r );
                gField.input.val( rgb.g );
                bField.input.val( rgb.b );
                syncGradientUi();
                highlightMatchingSwatch( validHex );

                isUpdating = false;

                if ( notify && typeof onChange === 'function' ) {
                    onChange( validHex );
                }
            }

            // Listen to manual HEX edits
            hexField.input.on( 'input change', function () {
                var raw = $( this ).val().trim();
                if ( raw && raw.charAt( 0 ) !== '#' ) {
                    raw = '#' + raw;
                }
                if ( /^#[0-9A-Fa-f]{6}$/.test( raw ) ) {
                    setColor( raw.toUpperCase(), true, true );
                }
            } );

            // Listen to manual R, G, or B edits
            function handleRgbInput() {
                var r = parseInt( rField.input.val(), 10 );
                var g = parseInt( gField.input.val(), 10 );
                var b = parseInt( bField.input.val(), 10 );
                if ( !isNaN( r ) && !isNaN( g ) && !isNaN( b ) ) {
                    setColor( rgbToHex( r, g, b ), true, true );
                }
            }
            rField.input.on( 'input change', handleRgbInput );
            gField.input.on( 'input change', handleRgbInput );
            bField.input.on( 'input change', handleRgbInput );

            function openPopover() {
                $( document ).trigger( 'wl-close-color-popovers' );
                isOpen = true;
                $popover.show();
            }

            function closePopover() {
                isOpen = false;
                $popover.hide();
            }

            $colorButton.on( 'click', function ( e ) {
                e.preventDefault();
                e.stopPropagation();
                if ( isOpen ) {
                    closePopover();
                } else {
                    openPopover();
                }
            } );

            $( document ).on( 'wl-close-color-popovers mousedown', function () {
                if ( isOpen ) {
                    closePopover();
                }
            } );

            // Initialize controls with starting color
            setColor( currentColor, false, true );

            return {
                $element: $wrapper,
                getValue: function () {
                    return currentColor;
                },
                setValue: function ( hex ) {
                    setColor( hex, false, true );
                },
                close: closePopover
            };
        }

        /**
         * Builds all form controls, layout panels, and the isolated 1:1 live preview box
         * inside the dialog body without requiring vertical scrolling.
         */
        WatchlistIndicatorDialog.prototype.initialize = function () {
            WatchlistIndicatorDialog.super.prototype.initialize.apply( this, arguments );

            var self = this;
            var current = getSavedConfig();
            var wlMetrics = getWatchlistFontMetrics();

            this.panel = new OO.ui.PanelLayout( {
                padded: true,
                expanded: false
            } );

            // --- 1. LIVE PREVIEW BOX (Matched 1:1 to Watchlist font metrics) ---
            this.previewTheme = 'dark';

            this.$previewBox = el( 'div' ).css( {
                padding: '10px 12px',
                borderRadius: '6px',
                border: '1px solid #54595d',
                marginBottom: '12px',
                fontFamily: wlMetrics.fontFamily,
                fontSize: wlMetrics.fontSize,
                lineHeight: wlMetrics.lineHeight
            } );

            var $previewHeader = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px',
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

            // Sample Unread Row inside preview box (with normal-weight title)
            this.$previewUnreadSym = el( 'span' ).css( {
                display: 'inline-block',
                width: '1.4em',
                textAlign: 'center',
                marginRight: '4px',
                lineHeight: '1'
            } );
            this.$previewUnreadTitle = el( 'span' )
                .css( 'font-weight', 'normal' )
                .text( 'Example Article' );
            var $unreadRow = el( 'div' )
                .css( 'font-weight', 'normal' )
                .append(
                    this.$previewUnreadSym,
                    el( 'span' ).text( ' 21:05 ' ),
                    this.$previewUnreadTitle,
                    el( 'span' ).css( 'opacity', '0.8' ).text( ' (diff | hist) . . (+42) . . EditorName' )
                );

            // Sample Read Row inside preview box
            this.$previewReadSym = el( 'span' ).css( {
                display: 'inline-block',
                width: '1.4em',
                textAlign: 'center',
                marginRight: '4px',
                lineHeight: '1'
            } );
            this.$previewReadTitle = el( 'span' )
                .css( 'font-weight', 'normal' )
                .text( 'Visited Article' );
            var $readRow = el( 'div' )
                .css( 'font-weight', 'normal' )
                .append(
                    this.$previewReadSym,
                    el( 'span' ).text( ' 19:40 ' ),
                    this.$previewReadTitle,
                    el( 'span' ).css( 'opacity', '0.8' ).text( ' (diff | hist) . . (-12) . . AnotherEditor' )
                );

            this.$previewBox.append( $previewHeader, $unreadRow, $readRow );

            // --- 2. HELPER TO BUILD COMPACT CONTROL GROUPS (UNREAD vs. READ) ---
            function createSectionControls( prefix, initial ) {
                var isPreset = SYMBOL_PRESETS.some( function ( item ) {
                    return item.data !== 'CUSTOM' && item.data === initial.symbol;
                } );

                var dropdown = new OO.ui.DropdownInputWidget( {
                    options: SYMBOL_PRESETS,
                    value: isPreset ? initial.symbol : 'CUSTOM'
                } );

                var symbolInput = new OO.ui.TextInputWidget( {
                    value: initial.symbol,
                    maxLength: 4,
                    placeholder: 'Symbol or emoji'
                } );
                symbolInput.$element.css( 'maxWidth', '110px' );

                // Popover opens downward for the first color picker, upward for the second
                var popoverPlacement = prefix === 'read' ? 'above' : 'below';
                var colorPicker = createColorPickerField( initial.color, popoverPlacement, function () {
                    self.updatePreview();
                } );

                // Size + Weight combined onto a single horizontal row
                var sizeInput = new OO.ui.NumberInputWidget( {
                    value: cleanSize( initial.size, 1.25 ),
                    min: 0.5,
                    max: 2.5,
                    step: 0.05
                } );
                sizeInput.$element.css( 'width', '125px' );

                var weightDropdown = new OO.ui.DropdownInputWidget( {
                    options: [
                        { data: 'normal', label: 'Normal' },
                        { data: 'bold', label: 'Bold' }
                    ],
                    value: initial.weight
                } );
                weightDropdown.$element.css( 'width', '125px' );

                var $sizeWeightRow = el( 'div' ).css( {
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    flexWrap: 'wrap'
                } ).append(
                    sizeInput.$element,
                    el( 'span' ).text( 'Weight:' ).css( {
                        fontWeight: 'bold',
                        fontSize: '0.92em'
                    } ),
                    weightDropdown.$element
                );

                dropdown.on( 'change', function ( val ) {
                    if ( val !== 'CUSTOM' ) {
                        symbolInput.setValue( val );
                    }
                    self.updatePreview();
                } );

                symbolInput.on( 'change', function ( val ) {
                    var matched = SYMBOL_PRESETS.some( function ( item ) {
                        return item.data !== 'CUSTOM' && item.data === val;
                    } );
                    dropdown.setValue( matched ? val : 'CUSTOM' );
                    self.updatePreview();
                } );

                // Prevent floating-point step artifacts when clicking +/- on Size
                var isSanitizingSize = false;
                sizeInput.on( 'change', function ( val ) {
                    if ( isSanitizingSize ) {
                        return;
                    }
                    var num = parseFloat( val );
                    if ( !isNaN( num ) ) {
                        var rounded = cleanSize( num, 1.25 );
                        if ( String( rounded ) !== String( val ) ) {
                            isSanitizingSize = true;
                            sizeInput.setValue( rounded );
                            isSanitizingSize = false;
                        }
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
                    new OO.ui.FieldLayout(
                        new OO.ui.Widget( { content: [ $sizeWeightRow ] } ),
                        { label: 'Size (em)', align: 'left' }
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

            this.panel.$element.append(
                this.$previewBox,
                this.unreadControls.fieldset.$element,
                el( 'hr' ).css( { margin: '10px 0', opacity: '0.25' } ),
                this.readControls.fieldset.$element
            );

            this.$body.append( this.panel.$element );
            this.updatePreview();
        };

        /**
         * Reads the current values from all dialog form inputs.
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
         */
        WatchlistIndicatorDialog.prototype.setFormValues = function ( cfg ) {
            this.unreadControls.symbolInput.setValue( cfg.unreadSymbol );
            this.unreadControls.colorPicker.setValue( cfg.unreadColor );
            this.unreadControls.colorPicker.close();
            this.unreadControls.sizeInput.setValue( cleanSize( cfg.unreadSize, DEFAULT_CONFIG.unreadSize ) );
            this.unreadControls.weightDropdown.setValue( cfg.unreadWeight );

            this.readControls.symbolInput.setValue( cfg.readSymbol );
            this.readControls.colorPicker.setValue( cfg.readColor );
            this.readControls.colorPicker.close();
            this.readControls.sizeInput.setValue( cleanSize( cfg.readSize, DEFAULT_CONFIG.readSize ) );
            this.readControls.weightDropdown.setValue( cfg.readWeight );

            this.updatePreview();
        };

        /**
         * Updates ONLY the live preview box inside the dialog.
         * Deliberately does NOT modify the underlying Watchlist page until Save.
         */
        WatchlistIndicatorDialog.prototype.updatePreview = function () {
            var draft = this.getFormValues();
            var isDark = this.previewTheme === 'dark';

            this.$previewBox.css( {
                backgroundColor: isDark ? '#101418' : '#ffffff',
                color: isDark ? '#eaecf0' : '#202122',
                borderColor: isDark ? '#54595d' : '#a2a9b1'
            } );

            var linkColor = isDark ? '#88a3e8' : '#3366cc';
            this.$previewUnreadTitle.css( {
                color: linkColor,
                fontWeight: 'normal'
            } );
            this.$previewReadTitle.css( {
                color: linkColor,
                fontWeight: 'normal'
            } );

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

        // Instantiate a single OOUI WindowManager to host the dialog.
        var windowManager = new OO.ui.WindowManager();
        $( document.body ).append( windowManager.$element );

        var indicatorDialog = new WatchlistIndicatorDialog( {
            size: 'large'
        } );
        windowManager.addWindows( [ indicatorDialog ] );

        function openIndicatorDialog() {
            windowManager.openWindow( indicatorDialog );
            indicatorDialog.setFormValues( getSavedConfig() );
        }

        // --- 3. INJECT TRIGGER TAB INTO WATCHLIST ACTION / TAB ROW ---
        $( function () {
            if ( !$( '#ca-wl-indicators' ).length ) {
                // Locate the "Clear watchlist" / "Edit raw watchlist" tab link in the top action bar
                var $refTabLink = $( 'a[href*="Special:EditWatchlist/clear"], a[href*="Special:EditWatchlist/raw"]' ).first();
                var $refLi = $refTabLink.closest( 'li' );

                if ( $refLi.length && $refLi.parent( 'ul' ).length ) {
                    // Clone the exact tab <li> so skin classes, padding, height, and dividers match 1:1
                    var $newTabLi = $refLi.clone( false )
                        .attr( 'id', 'ca-wl-indicators' )
                        .removeClass( 'selected mw-list-item-active' );

                    var $newTabLink = $newTabLi.find( 'a' ).first()
                        .attr( 'href', '#' )
                        .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
                        .removeAttr( 'accesskey' )
                        .on( 'click', function ( e ) {
                            e.preventDefault();
                            openIndicatorDialog();
                        } );

                    // Preserve inner <span> wrapper used by Vector 2022 tabs if present
                    var $innerSpan = $newTabLink.find( 'span' ).first();
                    if ( $innerSpan.length ) {
                        $innerSpan.text( 'Customize indicators' );
                    } else {
                        $newTabLink.text( 'Customize indicators' );
                    }

                    $refLi.parent( 'ul' ).append( $newTabLi );
                } else {
                    // Fallback if tab bar is absent on a custom skin
                    var $toolLinks = $( '.mw-watchlist-toollinks' ).first();
                    if ( $toolLinks.length ) {
                        var $fallbackLink = el( 'a' )
                            .attr( 'href', '#' )
                            .text( 'Customize indicators' )
                            .on( 'click', function ( e ) {
                                e.preventDefault();
                                openIndicatorDialog();
                            } );
                        $toolLinks.append( ' | ', $fallbackLink );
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
