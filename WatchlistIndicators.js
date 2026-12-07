/**
 * WatchlistIndicators.js
 * ----------------------
 * Customizes the read/unread indicators (.mw-rcfilters-ui-highlights-color-none)
 * on Wikipedia's modern Watchlist (RCFilters) via an interactive OOUI settings dialog.
 *
 * Features:
 * - Adds a "Customize indicators" link cleanly inside the Watchlist navigation tab bar.
 * - Opens an OOUI modal dialog to pick symbols, colors, sizes, and font weights.
 * - Custom popover color picker with 36-color quick swatch grid, embedded 2D gradient
 *   square + hue slider, EyeDropper button (where supported), and synced HEX/RGB inputs.
 * - Isolated Dark/Light live preview box matching Watchlist font scale and normal weights.
 * - Leaves the live Watchlist untouched until the user clicks "Save".
 * - Persists settings to MediaWiki preferences via mw.Api().saveOption().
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

    // 36 common colors (6 rows x 6 columns) for one-click selection inside the color popover.
    var COLOR_SWATCHES = [
        '#FFFFFF', '#D9D9D9', '#A6A6A6', '#737373', '#404040', '#000000',
        '#FF4D4D', '#FF8533', '#FFE600', '#66CC33', '#00B3B3', '#3385FF',
        '#FF9999', '#FFC299', '#FFF280', '#B3E699', '#80D9D9', '#99C2FF',
        '#CC0000', '#CC5200', '#CCA300', '#33801A', '#007373', '#0047B3',
        '#800000', '#803300', '#806600', '#4E8C62', '#004D4D', '#002966',
        '#FF66CC', '#B366FF', '#FF99CC', '#D9B3FF', '#A65926', '#593315'
    ];

    /**
     * Helper to create a jQuery-wrapped DOM element safely without angle-bracket strings.
     *
     * @param {string} tagName HTML tag name
     * @return {jQuery} Wrapped DOM element
     */
    function el( tagName ) {
        return $( document.createElement( tagName ) );
    }

    /**
     * Rounds a numeric size to 2 decimal places to prevent IEEE 754 floating-point
     * drift (e.g., 1.7000000000000002 -> 1.7).
     *
     * @param {number|string} val Candidate size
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
     * Validates a 6-digit hex color string (e.g., #FFE600). Returns fallback if invalid.
     *
     * @param {string} color Candidate hex color
     * @param {string} fallback Safe default hex color
     * @return {string} Validated 6-digit uppercase hex color
     */
    function sanitizeColor( color, fallback ) {
        return /^#[0-9A-Fa-f]{6}$/.test( color ) ? color.toUpperCase() : fallback;
    }

    /**
     * Converts a 6-digit hex color (#RRGGBB) to an { r, g, b } object (0-255).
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
     * Converts R, G, B integers (0-255) to an uppercase 6-digit hex string (#RRGGBB).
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
     * Converts RGB (0-255) to HSV ({ h: 0-360, s: 0-1, v: 0-1 }).
     *
     * @param {number} r Red
     * @param {number} g Green
     * @param {number} b Blue
     * @return {Object} HSV components
     */
    function rgbToHsv( r, g, b ) {
        r /= 255;
        g /= 255;
        b /= 255;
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
     * Converts HSV ({ h: 0-360, s: 0-1, v: 0-1 }) to RGB ({ r: 0-255, g: 0-255, b: 0-255 }).
     *
     * @param {number} h Hue (0-360)
     * @param {number} s Saturation (0-1)
     * @param {number} v Value/Brightness (0-1)
     * @return {Object} RGB components
     */
    function hsvToRgb( h, s, v ) {
        h = ( ( h % 360 ) + 360 ) % 360;
        var c = v * s;
        var x = c * ( 1 - Math.abs( ( ( h / 60 ) % 2 ) - 1 ) );
        var m = v - c;
        var r1 = 0, g1 = 0, b1 = 0;

        if ( h < 60 ) {
            r1 = c; g1 = x; b1 = 0;
        } else if ( h < 120 ) {
            r1 = x; g1 = c; b1 = 0;
        } else if ( h < 180 ) {
            r1 = 0; g1 = c; b1 = x;
        } else if ( h < 240 ) {
            r1 = 0; g1 = x; b1 = c;
        } else if ( h < 300 ) {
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
     * Reads computed font metrics from a live Watchlist entry row so the preview
     * matches the exact font size, family, and line height of the user's skin.
     *
     * @return {Object} { fontSize, fontFamily, lineHeight }
     */
    function getWatchlistFontMetrics() {
        var $sampleLine = $( '.mw-changeslist-line, .mw-enhanced-rc' ).first();
        if ( $sampleLine.length ) {
            return {
                fontSize: $sampleLine.css( 'font-size' ) || '14px',
                fontFamily: $sampleLine.css( 'font-family' ) || 'sans-serif',
                lineHeight: $sampleLine.css( 'line-height' ) || '1.6'
            };
        }
        return {
            fontSize: '0.875em',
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

    // Apply saved styles immediately on page load.
    applyStylesToWatchlist( getSavedConfig() );

    // Load required MediaWiki and OOUI modules.
    mw.loader.using( [
        'mediawiki.api',
        'mediawiki.util',
        'oojs-ui-core',
        'oojs-ui-widgets',
        'oojs-ui-windows'
    ] ).then( function () {

        // Track all open color popovers so we can dismiss them on outside click.
        var activeColorPopovers = [];

        function closeAllColorPopovers() {
            activeColorPopovers.forEach( function ( pop ) {
                pop.hide();
            } );
        }

        /**
         * Builds a custom color picker control consisting of:
         * 1. A clickable color swatch block + current hex label in the main form.
         * 2. A floating sub-modal popover containing (top to bottom):
         *    - 36-color quick swatch grid (keeps popover open on click)
         *    - Embedded 2D saturation/brightness gradient square + rainbow hue slider
         *    - Optional EyeDropper button (in supported browsers)
         *    - Synchronized HEX, R, G, and B numeric inputs
         *
         * @param {string} initialHex Starting hex color
         * @param {Function} onChangeCallback Fired whenever color updates
         * @return {Object} { $element, getValue, setValue }
         */
        function createCustomColorPicker( initialHex, onChangeCallback ) {
            var currentHex = sanitizeColor( initialHex, '#FFFFFF' );
            var initialRgb = hexToRgb( currentHex );
            var hsvState = rgbToHsv( initialRgb.r, initialRgb.g, initialRgb.b );
            var isOpen = false;

            var $wrapper = el( 'div' ).css( {
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px'
            } );

            // Main trigger button showing current color block + hex code
            var $triggerBtn = el( 'button' )
                .attr( 'type', 'button' )
                .attr( 'title', 'Click to open color picker' )
                .css( {
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '4px 10px 4px 5px',
                    border: '1px solid #a2a9b1',
                    borderRadius: '3px',
                    backgroundColor: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer',
                    fontFamily: 'monospace',
                    fontSize: '0.95em'
                } );

            var $colorBlock = el( 'span' ).css( {
                display: 'inline-block',
                width: '24px',
                height: '20px',
                borderRadius: '2px',
                border: '1px solid rgba(128, 128, 128, 0.7)',
                backgroundColor: currentHex
            } );

            var $hexReadout = el( 'span' ).text( currentHex );
            $triggerBtn.append( $colorBlock, $hexReadout );

            // Floating popover sub-modal window
            var $popover = el( 'div' ).css( {
                display: 'none',
                position: 'absolute',
                top: 'calc(100% + 6px)',
                left: '0',
                zIndex: '1000',
                width: '236px',
                padding: '10px',
                borderRadius: '6px',
                border: '1px solid #72777d',
                backgroundColor: '#1f242b',
                color: '#eaecf0',
                boxShadow: '0 6px 20px rgba(0, 0, 0, 0.5)'
            } );

            // Prevent clicks inside the popover from bubbling to document and closing it
            $popover.on( 'mousedown click', function ( e ) {
                e.stopPropagation();
            } );

            // --- POPOVER TOP: 36-COLOR QUICK SWATCH GRID ---
            var $swatchTitle = el( 'div' )
                .text( 'Quick colors' )
                .css( {
                    fontSize: '0.78em',
                    fontWeight: 'bold',
                    marginBottom: '5px',
                    opacity: '0.85'
                } );

            var $swatchGrid = el( 'div' ).css( {
                display: 'grid',
                gridTemplateColumns: 'repeat(6, 1fr)',
                gap: '4px',
                marginBottom: '10px'
            } );

            var swatchEls = [];
            COLOR_SWATCHES.forEach( function ( hex ) {
                var $btn = el( 'button' )
                    .attr( 'type', 'button' )
                    .attr( 'title', hex )
                    .css( {
                        width: '100%',
                        height: '20px',
                        padding: '0',
                        border: '1px solid rgba(255, 255, 255, 0.25)',
                        borderRadius: '2px',
                        backgroundColor: hex,
                        cursor: 'pointer'
                    } )
                    .on( 'click', function ( e ) {
                        e.preventDefault();
                        e.stopPropagation();
                        // Update color while keeping popover open
                        setColor( hex, true, true );
                    } );
                swatchEls.push( { hex: hex, $el: $btn } );
                $swatchGrid.append( $btn );
            } );

            // --- POPOVER MIDDLE: EMBEDDED 2D GRADIENT SQUARE + HUE SLIDER ---
            var $gradientLabel = el( 'div' )
                .text( 'Custom gradient' )
                .css( {
                    fontSize: '0.78em',
                    fontWeight: 'bold',
                    marginBottom: '5px',
                    opacity: '0.85'
                } );

            // 2D Saturation / Brightness canvas
            var $svBox = el( 'div' ).css( {
                position: 'relative',
                width: '100%',
                height: '115px',
                borderRadius: '3px',
                border: '1px solid #54595d',
                cursor: 'crosshair',
                marginBottom: '8px',
                userSelect: 'none'
            } );

            var $svWhite = el( 'div' ).css( {
                position: 'absolute',
                inset: '0',
                background: 'linear-gradient(to right, #ffffff, rgba(255,255,255,0))'
            } );

            var $svBlack = el( 'div' ).css( {
                position: 'absolute',
                inset: '0',
                background: 'linear-gradient(to top, #000000, rgba(0,0,0,0))'
            } );

            var $svCursor = el( 'div' ).css( {
                position: 'absolute',
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                border: '2px solid #ffffff',
                boxShadow: '0 0 2px #000000',
                transform: 'translate(-50%, -50%)',
                pointerEvents: 'none'
            } );

            $svBox.append( $svWhite, $svBlack, $svCursor );

            // Rainbow Hue Slider row (plus EyeDropper button if supported by browser)
            var $hueRow = el( 'div' ).css( {
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginBottom: '10px'
            } );

            var $hueSlider = el( 'input' )
                .attr( 'type', 'range' )
                .attr( 'min', '0' )
                .attr( 'max', '360' )
                .val( Math.round( hsvState.h ) )
                .css( {
                    flex: '1',
                    height: '12px',
                    cursor: 'pointer',
                    accentColor: '#ffffff',
                    background: 'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
                    borderRadius: '3px'
                } );

            $hueRow.append( $hueSlider );

            if ( typeof window.EyeDropper === 'function' ) {
                var $eyeBtn = el( 'button' )
                    .attr( 'type', 'button' )
                    .attr( 'title', 'Pick color from screen' )
                    .text( '🖌' )
                    .css( {
                        padding: '2px 6px',
                        border: '1px solid #72777d',
                        borderRadius: '3px',
                        backgroundColor: '#2a3038',
                        color: '#eaecf0',
                        cursor: 'pointer',
                        fontSize: '0.85em'
                    } )
                    .on( 'click', function ( e ) {
                        e.preventDefault();
                        e.stopPropagation();
                        var dropper = new window.EyeDropper();
                        dropper.open().then( function ( res ) {
                            if ( res && res.sRGBHex ) {
                                setColor( res.sRGBHex, true, true );
                            }
                        } ).catch( function () {} );
                    } );
                $hueRow.append( $eyeBtn );
            }

            // Mouse/drag handling for the 2D Saturation/Brightness square
            function handleSvPointer( clientX, clientY ) {
                var rect = $svBox[ 0 ].getBoundingClientRect();
                var x = Math.max( 0, Math.min( rect.width, clientX - rect.left ) );
                var y = Math.max( 0, Math.min( rect.height, clientY - rect.top ) );
                hsvState.s = rect.width ? x / rect.width : 0;
                hsvState.v = rect.height ? 1 - ( y / rect.height ) : 1;
                var rgb = hsvToRgb( hsvState.h, hsvState.s, hsvState.v );
                setColor( rgbToHex( rgb.r, rgb.g, rgb.b ), true, false );
            }

            $svBox.on( 'mousedown', function ( e ) {
                e.preventDefault();
                e.stopPropagation();
                handleSvPointer( e.clientX, e.clientY );

                function onMove( moveEvent ) {
                    handleSvPointer( moveEvent.clientX, moveEvent.clientY );
                }
                function onUp() {
                    $( document ).off( 'mousemove', onMove );
                    $( document ).off( 'mouseup', onUp );
                }
                $( document ).on( 'mousemove', onMove );
                $( document ).on( 'mouseup', onUp );
            } );

            $hueSlider.on( 'input change', function () {
                hsvState.h = Number( $( this ).val() ) || 0;
                var rgb = hsvToRgb( hsvState.h, hsvState.s, hsvState.v );
                setColor( rgbToHex( rgb.r, rgb.g, rgb.b ), true, false );
            } );

            // --- POPOVER BOTTOM: HEX & RGB NUMERIC INPUTS ---
            var $inputsContainer = el( 'div' ).css( {
                display: 'grid',
                gridTemplateColumns: '1.6fr 1fr 1fr 1fr',
                gap: '4px',
                alignItems: 'center'
            } );

            function makeLabeledMiniInput( labelText, maxLen ) {
                var $col = el( 'div' ).css( {
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px'
                } );
                var $lbl = el( 'label' )
                    .text( labelText )
                    .css( {
                        fontSize: '0.72em',
                        opacity: '0.8',
                        textAlign: 'center'
                    } );
                var $inp = el( 'input' )
                    .attr( 'type', 'text' )
                    .attr( 'maxlength', String( maxLen ) )
                    .css( {
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '3px 4px',
                        border: '1px solid #72777d',
                        borderRadius: '2px',
                        backgroundColor: '#101418',
                        color: '#eaecf0',
                        fontFamily: 'monospace',
                        fontSize: '0.82em',
                        textAlign: 'center'
                    } );
                $col.append( $lbl, $inp );
                return { $col: $col, $inp: $inp };
            }

            var hexField = makeLabeledMiniInput( 'HEX', 7 );
            var rField = makeLabeledMiniInput( 'R', 3 );
            var gField = makeLabeledMiniInput( 'G', 3 );
            var bField = makeLabeledMiniInput( 'B', 3 );

            $inputsContainer.append( hexField.$col, rField.$col, gField.$col, bField.$col );

            function renderGradientVisuals() {
                var pureHueRgb = hsvToRgb( hsvState.h, 1, 1 );
                $svBox.css( 'backgroundColor', rgbToHex( pureHueRgb.r, pureHueRgb.g, pureHueRgb.b ) );
                $svCursor.css( {
                    left: ( hsvState.s * 100 ) + '%',
                    top: ( ( 1 - hsvState.v ) * 100 ) + '%'
                } );
                $hueSlider.val( Math.round( hsvState.h ) );
            }

            // Synchronize all controls when color changes
            function setColor( newHex, triggerCallback, syncHsvFromHex ) {
                var valid = sanitizeColor( newHex, currentHex );
                currentHex = valid;
                var rgb = hexToRgb( valid );

                if ( syncHsvFromHex ) {
                    hsvState = rgbToHsv( rgb.r, rgb.g, rgb.b );
                }

                $colorBlock.css( 'backgroundColor', valid );
                $hexReadout.text( valid );
                hexField.$inp.val( valid );
                rField.$inp.val( rgb.r );
                gField.$inp.val( rgb.g );
                bField.$inp.val( rgb.b );

                renderGradientVisuals();

                // Highlight matching swatch
                swatchEls.forEach( function ( item ) {
                    var active = item.hex.toUpperCase() === valid;
                    item.$el.css( {
                        outline: active ? '2px solid #ffffff' : 'none',
                        outlineOffset: active ? '1px' : '0'
                    } );
                } );

                if ( triggerCallback && typeof onChangeCallback === 'function' ) {
                    onChangeCallback( valid );
                }
            }

            // Sync manual HEX input
            hexField.$inp.on( 'input change', function () {
                var val = $( this ).val().trim();
                if ( val && val[ 0 ] !== '#' ) {
                    val = '#' + val;
                }
                if ( /^#[0-9A-Fa-f]{6}$/.test( val ) ) {
                    setColor( val, true, true );
                }
            } );

            // Sync manual R, G, B inputs
            function handleRgbEdit() {
                var r = parseInt( rField.$inp.val(), 10 );
                var g = parseInt( gField.$inp.val(), 10 );
                var b = parseInt( bField.$inp.val(), 10 );
                if ( !isNaN( r ) && !isNaN( g ) && !isNaN( b ) ) {
                    setColor( rgbToHex( r, g, b ), true, true );
                }
            }
            rField.$inp.on( 'input change', handleRgbEdit );
            gField.$inp.on( 'input change', handleRgbEdit );
            bField.$inp.on( 'input change', handleRgbEdit );

            $popover.append(
                $swatchTitle,
                $swatchGrid,
                $gradientLabel,
                $svBox,
                $hueRow,
                $inputsContainer
            );
            $wrapper.append( $triggerBtn, $popover );

            var controller = {
                $element: $wrapper,
                getValue: function () {
                    return currentHex;
                },
                setValue: function ( hex ) {
                    setColor( hex, false, true );
                },
                hide: function () {
                    isOpen = false;
                    $popover.hide();
                }
            };
            activeColorPopovers.push( controller );

            $triggerBtn.on( 'click', function ( e ) {
                e.preventDefault();
                e.stopPropagation();
                var willOpen = !isOpen;
                closeAllColorPopovers();
                if ( willOpen ) {
                    isOpen = true;
                    $popover.show();
                    renderGradientVisuals();
                }
            } );

            // Initialize UI values without triggering change callback
            setColor( currentHex, false, true );

            return controller;
        }

        // Clicking anywhere outside closes open color popovers
        $( document ).on( 'click', function () {
            closeAllColorPopovers();
        } );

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

            this.panel = new OO.ui.PanelLayout( {
                padded: true,
                expanded: false
            } );

            this.panel.$element.on( 'click', function () {
                closeAllColorPopovers();
            } );

            // --- 1. LIVE PREVIEW BOX (Matched to Watchlist font scale & normal weight) ---
            this.previewTheme = 'dark';

            this.$previewBox = el( 'div' ).css( {
                padding: '10px 14px',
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

            // Sample Unread Row inside preview box (explicitly normal weight on article title)
            this.$previewUnreadSym = el( 'span' ).css( {
                display: 'inline-block',
                minWidth: '1.2em',
                textAlign: 'center',
                marginRight: '4px',
                lineHeight: '1'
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

            // Sample Read Row inside preview box
            this.$previewReadSym = el( 'span' ).css( {
                display: 'inline-block',
                minWidth: '1.2em',
                textAlign: 'center',
                marginRight: '4px',
                lineHeight: '1'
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

            // --- 2. HELPER TO BUILD CONTROL GROUPS (UNREAD vs. READ) ---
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

                var colorPicker = createCustomColorPicker( initial.color, function () {
                    self.updatePreview();
                } );

                var sizeInput = new OO.ui.NumberInputWidget( {
                    value: cleanSize( initial.size, 1.25 ),
                    min: 0.5,
                    max: 2.5,
                    step: 0.05
                } );

                var weightDropdown = new OO.ui.DropdownInputWidget( {
                    options: [
                        { data: 'normal', label: 'Normal' },
                        { data: 'bold', label: 'Bold' }
                    ],
                    value: initial.weight
                } );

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

                // Clean floating-point drift on step increment/decrement
                var isNormalizingSize = false;
                sizeInput.on( 'change', function ( val ) {
                    if ( isNormalizingSize ) {
                        return;
                    }
                    var num = parseFloat( val );
                    if ( !isNaN( num ) ) {
                        var rounded = cleanSize( num, 1.25 );
                        if ( String( rounded ) !== String( val ) ) {
                            isNormalizingSize = true;
                            sizeInput.setValue( rounded );
                            isNormalizingSize = false;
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

            this.panel.$element.append(
                this.$previewBox,
                this.unreadControls.fieldset.$element,
                el( 'hr' ).css( { margin: '16px 0', opacity: '0.25' } ),
                this.readControls.fieldset.$element
            );

            this.$body.append( this.panel.$element );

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
            closeAllColorPopovers();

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
         * Updates ONLY the live preview box inside the dialog.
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
                    closeAllColorPopovers();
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

        function openIndicatorDialog() {
            windowManager.openWindow( indicatorDialog );
            indicatorDialog.setFormValues( getSavedConfig() );
        }

        // --- 3. INJECT TRIGGER LINK INTO WATCHLIST HORIZONTAL TAB BAR ---
        $( function () {
            var $triggerLink = el( 'a' )
                .attr( 'href', '#' )
                .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
                .text( 'Customize indicators' )
                .on( 'click', function ( e ) {
                    e.preventDefault();
                    openIndicatorDialog();
                } );

            // Locate the Watchlist navigation tab bar ("View watchlist | Edit watchlist | Manage labels | Edit raw watchlist | Clear watchlist")
            // In Vector 2022 / MediaWiki Special:Watchlist, these tabs sit inside a <ul> or <nav> right above #contentSub.
            var $clearLink = $( '#contentSub a[href*="Special:EditWatchlist/clear"], #mw-content-text a[href*="Special:EditWatchlist/clear"], .mw-watchlist-toollinks a[href*="clear"], a[href*="Special:EditWatchlist/clear"]' ).first();
            var $tabList = $clearLink.closest( 'ul' );

            if ( $tabList.length ) {
                // Clone the exact <li> class structure of the existing tab items (e.g., mw-list-item / vector-tab-noicon)
                var $lastLi = $tabList.children( 'li' ).last();
                var $newLi = el( 'li' )
                    .attr( 'id', 'ca-wl-indicators' )
                    .attr( 'class', $lastLi.attr( 'class' ) || '' )
                    .removeClass( 'selected active is-active' );

                // If existing <li> wraps <a> inside a <span> (Vector 2022 style), mirror that structure
                if ( $lastLi.children( 'span' ).length ) {
                    $newLi.append( el( 'span' ).append( $triggerLink ) );
                } else {
                    $newLi.append( $triggerLink );
                }

                $tabList.append( $newLi );
            } else if ( $clearLink.length ) {
                // If the tabs are direct inline <a> links inside a flex/inline container without a <ul>
                $triggerLink.attr( 'class', $clearLink.attr( 'class' ) || '' );
                $clearLink.after( $triggerLink );
            } else {
                // Fallback to #contentSub
                var $fallback = $( '#contentSub' ).first();
                if ( $fallback.length ) {
                    $fallback.append( ' ', $triggerLink );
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
