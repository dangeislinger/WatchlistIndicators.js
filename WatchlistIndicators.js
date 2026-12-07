/**
 * WatchlistIndicators.js
 * ----------------------
 * Customizes the read/unread indicators (.mw-rcfilters-ui-highlights-color-none)
 * on Wikipedia's modern Watchlist (RCFilters) via an interactive OOUI settings dialog.
 *
 * Installation:
 * Add the following line to your Special:MyPage/common.js:
 *   importScript( 'User:YourUsername/WatchlistIndicators.js' );
 */

( function () {
    'use strict';

    if ( mw.config.get( 'wgCanonicalSpecialPageName' ) !== 'Watchlist' ) {
        return;
    }

    var OPTION_KEY = 'userjs-watchlist-indicators';

    // Default configuration: filled white circle for unread, filled grey circle for read.
    var DEFAULT_CONFIG = {
        unreadSymbol: '●',
        unreadColor: '#FFFFFF',
        unreadSize: 1.0,
        unreadWeight: 'normal',
        readSymbol: '●',
        readColor: '#54595D',
        readSize: 1.0,
        readWeight: 'normal'
    };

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

    var COLOR_SWATCHES = [
        '#FFFFFF', '#EAECF0', '#C8CCD1', '#A2A9B1', '#72777D', '#54595D',
        '#202122', '#000000', '#FFE600', '#FFD700', '#FFCC33', '#FF9900',
        '#FF6600', '#FF3333', '#DD3333', '#B32424', '#FF66B2', '#CC3399',
        '#9933FF', '#6B4BA1', '#3366CC', '#2A4B8D', '#5488FF', '#00AF89',
        '#14866D', '#36C96C', '#4E8C62', '#2E7D32', '#8BC34A', '#CDDC39',
        '#00BCD4', '#4DD0E1', '#80CBC4', '#FFAB91', '#BCAAA4', '#90A4AE'
    ];

    function el( tagName ) {
        return $( document.createElement( tagName ) );
    }

    function cleanSize( val, fallback ) {
        var num = parseFloat( val );
        if ( isNaN( num ) ) {
            return fallback;
        }
        return Math.round( num * 100 ) / 100;
    }

    function getSavedConfig() {
        var raw = mw.user.options.get( OPTION_KEY );
        if ( !raw ) {
            return $.extend( {}, DEFAULT_CONFIG );
        }
        try {
            var parsed = JSON.parse( raw );
            return $.extend( {}, DEFAULT_CONFIG, parsed );
        } catch ( e ) {
            return $.extend( {}, DEFAULT_CONFIG );
        }
    }

    function escapeCssContent( str ) {
        return String( str || '' )
            .replace( /\\/g, '\\\\' )
            .replace( /"/g, '\\"' )
            .replace( /\n/g, '' );
    }

    function sanitizeColor( color, fallback ) {
        var val = String( color || '' ).trim();
        if ( val.charAt( 0 ) !== '#' ) {
            val = '#' + val;
        }
        return /^#[0-9A-Fa-f]{6}$/.test( val ) ? val.toUpperCase() : fallback;
    }

    function hexToRgb( hex ) {
        var clean = sanitizeColor( hex, '#FFFFFF' ).slice( 1 );
        return {
            r: parseInt( clean.slice( 0, 2 ), 16 ),
            g: parseInt( clean.slice( 2, 4 ), 16 ),
            b: parseInt( clean.slice( 4, 6 ), 16 )
        };
    }

    function rgbToHex( r, g, b ) {
        function toHex( n ) {
            var clamped = Math.max( 0, Math.min( 255, Math.round( n ) ) );
            var h = clamped.toString( 16 ).toUpperCase();
            return h.length === 1 ? '0' + h : h;
        }
        return '#' + toHex( r ) + toHex( g ) + toHex( b );
    }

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

        if ( max !== min ) {
            if ( max === r ) {
                h = ( g - b ) / d + ( g < b ? 6 : 0 );
            } else if ( max === g ) {
                h = ( b - r ) / d + 2;
            } else {
                h = ( r - g ) / d + 4;
            }
            h /= 6;
        }
        return { h: h * 360, s: s, v: v };
    }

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

    function getWatchlistFontMetrics() {
        var $sample = $( '.mw-changeslist-line, .mw-enhanced-rc' ).first();
        if ( $sample.length ) {
            return {
                fontSize: $sample.css( 'font-size' ) || '14px',
                fontFamily: $sample.css( 'font-family' ) || 'sans-serif',
                lineHeight: $sample.css( 'line-height' ) || '1.6'
            };
        }
        return {
            fontSize: '0.875em',
            fontFamily: 'sans-serif',
            lineHeight: '1.6'
        };
    }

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
            '.mw-special-Watchlist .mw-rcfilters-ui-highlights-color-none {',
            '    background-color: transparent !important;',
            '    border: none !important;',
            '    border-radius: 0 !important;',
            '    width: auto !important;',
            '    height: auto !important;',
            '    line-height: 1 !important;',
            '}',
            '.mw-special-Watchlist .mw-changeslist-watchedunseen .mw-rcfilters-ui-highlights-color-none::before,',
            '.mw-special-Watchlist .mw-changeslist-line-watched .mw-rcfilters-ui-highlights-color-none::before {',
            '    content: "' + unreadSym + '";',
            '    color: ' + unreadColor + ';',
            '    font-weight: ' + unreadWeight + ';',
            '    font-size: ' + unreadSize + 'em;',
            '}',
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

    applyStylesToWatchlist( getSavedConfig() );

    mw.loader.using( [
        'mediawiki.api',
        'mediawiki.util',
        'oojs-ui-core',
        'oojs-ui-widgets',
        'oojs-ui-windows'
    ] ).then( function () {

        var activePopoverCloseFn = null;

        function closeAllPopovers() {
            if ( typeof activePopoverCloseFn === 'function' ) {
                activePopoverCloseFn();
                activePopoverCloseFn = null;
            }
        }

        function createColorPickerControl( initialHex, openUpward, onChange ) {
            var currentHex = sanitizeColor( initialHex, '#FFFFFF' );
            var initialRgb = hexToRgb( currentHex );
            var currentHsv = rgbToHsv( initialRgb.r, initialRgb.g, initialRgb.b );

            var $wrapper = el( 'div' ).css( {
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px'
            } );

            var $swatchBtn = el( 'button' )
                .attr( 'type', 'button' )
                .attr( 'title', 'Choose color' )
                .css( {
                    width: '34px',
                    height: '28px',
                    borderRadius: '3px',
                    border: '1px solid #72777d',
                    backgroundColor: currentHex,
                    cursor: 'pointer',
                    padding: '0'
                } );

            var $hexLabel = el( 'span' )
                .text( currentHex )
                .css( {
                    fontFamily: 'monospace',
                    fontSize: '0.92em'
                } );

            var $popover = el( 'div' ).css( {
                display: 'none',
                position: 'absolute',
                left: '0',
                zIndex: '1000',
                width: '248px',
                padding: '8px',
                borderRadius: '4px',
                backgroundColor: '#ffffff',
                color: '#202122',
                border: '1px solid #a2a9b1',
                boxShadow: '0 4px 14px rgba(0, 0, 0, 0.25)'
            } );

            if ( openUpward ) {
                $popover.css( 'bottom', '34px' );
            } else {
                $popover.css( 'top', '34px' );
            }

            // Header row with "Quick colors" and inline "Done" button
            var $popHeader = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '5px',
                fontSize: '0.82em',
                lineHeight: '1.2'
            } );

            var $quickLabel = el( 'strong' ).text( 'Quick colors' );
            var $doneBtn = el( 'button' )
                .attr( 'type', 'button' )
                .text( 'Done' )
                .css( {
                    padding: '1px 7px',
                    fontSize: '0.92em',
                    lineHeight: '1.2',
                    borderRadius: '2px',
                    border: '1px solid #a2a9b1',
                    backgroundColor: '#f8f9fa',
                    color: '#202122',
                    cursor: 'pointer'
                } );

            $doneBtn.on( 'click', function ( e ) {
                e.stopPropagation();
                closePopover();
            } );

            $popHeader.append( $quickLabel, $doneBtn );

            // 3x12 swatch grid
            var $grid = el( 'div' ).css( {
                display: 'grid',
                gridTemplateColumns: 'repeat(12, 1fr)',
                gap: '3px',
                marginBottom: '7px'
            } );

            var swatchButtons = [];
            COLOR_SWATCHES.forEach( function ( swatchHex ) {
                var $cell = el( 'button' )
                    .attr( 'type', 'button' )
                    .attr( 'title', swatchHex )
                    .css( {
                        width: '100%',
                        height: '14px',
                        padding: '0',
                        border: '1px solid #72777d',
                        borderRadius: '2px',
                        backgroundColor: swatchHex,
                        cursor: 'pointer'
                    } );

                $cell.on( 'click', function ( e ) {
                    e.stopPropagation();
                    setColor( swatchHex, true );
                } );

                swatchButtons.push( { hex: swatchHex, $el: $cell } );
                $grid.append( $cell );
            } );

            // 2D Saturation/Brightness gradient square (no slider or eyedropper)
            var $satBox = el( 'div' ).css( {
                position: 'relative',
                width: '100%',
                height: '86px',
                borderRadius: '2px',
                border: '1px solid #a2a9b1',
                marginBottom: '7px',
                cursor: 'crosshair',
                overflow: 'hidden',
                backgroundColor: 'hsl(' + Math.round( currentHsv.h ) + ', 100%, 50%)'
            } );

            var $whiteGrad = el( 'div' ).css( {
                position: 'absolute',
                inset: '0',
                background: 'linear-gradient(to right, #ffffff, rgba(255,255,255,0))'
            } );

            var $blackGrad = el( 'div' ).css( {
                position: 'absolute',
                inset: '0',
                background: 'linear-gradient(to top, #000000, rgba(0,0,0,0))'
            } );

            var $cursor = el( 'div' ).css( {
                position: 'absolute',
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                border: '2px solid #ffffff',
                boxShadow: '0 0 2px #000000',
                transform: 'translate(-5px, -5px)',
                pointerEvents: 'none'
            } );

            $satBox.append( $whiteGrad, $blackGrad, $cursor );

            function handleSatDrag( clientX, clientY ) {
                var rect = $satBox[ 0 ].getBoundingClientRect();
                if ( !rect.width || !rect.height ) {
                    return;
                }
                var s = Math.max( 0, Math.min( 1, ( clientX - rect.left ) / rect.width ) );
                var v = Math.max( 0, Math.min( 1, 1 - ( ( clientY - rect.top ) / rect.height ) ) );
                currentHsv.s = s;
                currentHsv.v = v;
                var rgb = hsvToRgb( currentHsv.h, currentHsv.s, currentHsv.v );
                setColor( rgbToHex( rgb.r, rgb.g, rgb.b ), false );
            }

            $satBox.on( 'mousedown', function ( e ) {
                e.preventDefault();
                e.stopPropagation();
                handleSatDrag( e.clientX, e.clientY );

                function onMove( moveEvent ) {
                    handleSatDrag( moveEvent.clientX, moveEvent.clientY );
                }
                function onUp() {
                    $( document ).off( 'mousemove', onMove );
                    $( document ).off( 'mouseup', onUp );
                }
                $( document ).on( 'mousemove', onMove );
                $( document ).on( 'mouseup', onUp );
            } );

            // Bottom HEX + R/G/B inputs
            var $inputsRow = el( 'div' ).css( {
                display: 'grid',
                gridTemplateColumns: '1.6fr 1fr 1fr 1fr',
                gap: '4px',
                fontSize: '0.78em'
            } );

            function makeMiniField( labelText, maxLen ) {
                var $col = el( 'div' );
                var $lbl = el( 'div' ).text( labelText ).css( {
                    marginBottom: '1px',
                    color: '#54595d'
                } );
                var $inp = el( 'input' )
                    .attr( 'type', 'text' )
                    .attr( 'maxlength', maxLen )
                    .css( {
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '2px 4px',
                        fontSize: '1em',
                        border: '1px solid #a2a9b1',
                        borderRadius: '2px',
                        fontFamily: 'monospace'
                    } );
                $col.append( $lbl, $inp );
                return { $col: $col, $inp: $inp };
            }

            var hexField = makeMiniField( 'HEX', 7 );
            var rField = makeMiniField( 'R', 3 );
            var gField = makeMiniField( 'G', 3 );
            var bField = makeMiniField( 'B', 3 );

            $inputsRow.append( hexField.$col, rField.$col, gField.$col, bField.$col );

            hexField.$inp.on( 'change', function () {
                var valid = sanitizeColor( $( this ).val(), null );
                if ( valid ) {
                    setColor( valid, true );
                }
            } );

            function onRgbInputChange() {
                var r = parseInt( rField.$inp.val(), 10 );
                var g = parseInt( gField.$inp.val(), 10 );
                var b = parseInt( bField.$inp.val(), 10 );
                if ( !isNaN( r ) && !isNaN( g ) && !isNaN( b ) ) {
                    setColor( rgbToHex( r, g, b ), true );
                }
            }

            rField.$inp.on( 'change', onRgbInputChange );
            gField.$inp.on( 'change', onRgbInputChange );
            bField.$inp.on( 'change', onRgbInputChange );

            function syncUi() {
                var rgb = hexToRgb( currentHex );
                $swatchBtn.css( 'backgroundColor', currentHex );
                $hexLabel.text( currentHex );
                hexField.$inp.val( currentHex );
                rField.$inp.val( rgb.r );
                gField.$inp.val( rgb.g );
                bField.$inp.val( rgb.b );

                $satBox.css( 'backgroundColor', 'hsl(' + Math.round( currentHsv.h ) + ', 100%, 50%)' );
                $cursor.css( {
                    left: ( currentHsv.s * 100 ) + '%',
                    top: ( ( 1 - currentHsv.v ) * 100 ) + '%'
                } );

                swatchButtons.forEach( function ( item ) {
                    if ( item.hex === currentHex ) {
                        item.$el.css( 'outline', '2px solid #3366cc' );
                    } else {
                        item.$el.css( 'outline', 'none' );
                    }
                } );
            }

            function setColor( newHex, recalcHsv ) {
                currentHex = sanitizeColor( newHex, currentHex );
                if ( recalcHsv ) {
                    var rgb = hexToRgb( currentHex );
                    currentHsv = rgbToHsv( rgb.r, rgb.g, rgb.b );
                }
                syncUi();
                if ( typeof onChange === 'function' ) {
                    onChange( currentHex );
                }
            }

            function closePopover() {
                $popover.hide();
            }

            $popover.on( 'click', function ( e ) {
                e.stopPropagation();
            } );

            $swatchBtn.on( 'click', function ( e ) {
                e.stopPropagation();
                var wasOpen = $popover.is( ':visible' );
                closeAllPopovers();
                if ( !wasOpen ) {
                    $popover.show();
                    activePopoverCloseFn = closePopover;
                }
            } );

            $popover.append( $popHeader, $grid, $satBox, $inputsRow );
            $wrapper.append( $swatchBtn, $hexLabel, $popover );

            syncUi();

            return {
                $element: $wrapper,
                getValue: function () {
                    return currentHex;
                },
                setValue: function ( hex ) {
                    currentHex = sanitizeColor( hex, currentHex );
                    var rgb = hexToRgb( currentHex );
                    currentHsv = rgbToHsv( rgb.r, rgb.g, rgb.b );
                    syncUi();
                }
            };
        }

        function WatchlistIndicatorDialog( config ) {
            WatchlistIndicatorDialog.super.call( this, config );
        }
        OO.inheritClass( WatchlistIndicatorDialog, OO.ui.ProcessDialog );

        WatchlistIndicatorDialog.static.name = 'watchlistIndicatorDialog';
        WatchlistIndicatorDialog.static.title = 'Customize Watchlist Indicators';
        WatchlistIndicatorDialog.static.actions = [];

        WatchlistIndicatorDialog.prototype.getBodyHeight = function () {
            return 495;
        };

        WatchlistIndicatorDialog.prototype.initialize = function () {
            WatchlistIndicatorDialog.super.prototype.initialize.apply( this, arguments );

            var self = this;
            var current = getSavedConfig();
            var metrics = getWatchlistFontMetrics();

            this.panel = new OO.ui.PanelLayout( {
                padded: true,
                expanded: false
            } );

            this.panel.$element.on( 'click', function () {
                closeAllPopovers();
            } );

            // --- FORM SECTIONS ---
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

                var colorPicker = createColorPickerControl(
                    initial.color,
                    prefix === 'read',
                    function () {
                        self.updatePreview();
                    }
                );

                var sizeInput = new OO.ui.NumberInputWidget( {
                    value: cleanSize( initial.size, 1.0 ),
                    min: 0.5,
                    max: 2.5,
                    step: 0.05
                } );
                sizeInput.$element.css( {
                    flex: '1.35',
                    minWidth: '150px'
                } );

                var weightDropdown = new OO.ui.DropdownInputWidget( {
                    options: [
                        { data: 'normal', label: 'Normal' },
                        { data: 'bold', label: 'Bold' }
                    ],
                    value: initial.weight
                } );
                weightDropdown.$element.css( {
                    flex: '1',
                    minWidth: '105px'
                } );

                var isSyncing = false;

                dropdown.on( 'change', function ( val ) {
                    if ( isSyncing ) {
                        return;
                    }
                    isSyncing = true;
                    if ( val !== 'CUSTOM' ) {
                        symbolInput.setValue( val );
                    }
                    isSyncing = false;
                    self.updatePreview();
                } );

                symbolInput.on( 'change', function ( val ) {
                    if ( isSyncing ) {
                        return;
                    }
                    isSyncing = true;
                    var matched = SYMBOL_PRESETS.some( function ( item ) {
                        return item.data !== 'CUSTOM' && item.data === val;
                    } );
                    dropdown.setValue( matched ? val : 'CUSTOM' );
                    isSyncing = false;
                    self.updatePreview();
                } );

                sizeInput.on( 'change', function ( val ) {
                    var cleaned = cleanSize( val, null );
                    if ( cleaned !== null && String( cleaned ) !== String( val ) ) {
                        sizeInput.setValue( cleaned );
                        return;
                    }
                    self.updatePreview();
                } );

                weightDropdown.on( 'change', function () {
                    self.updatePreview();
                } );

                var $sizeWeightRow = el( 'div' ).css( {
                    display: 'flex',
                    gap: '8px',
                    alignItems: 'center',
                    width: '100%'
                } ).append( sizeInput.$element, weightDropdown.$element );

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
                        { label: 'Size (em) & Weight', align: 'left' }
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

            // --- LIVE PREVIEW BOX (Placed below fields) ---
            this.previewTheme = 'dark';

            this.$previewBox = el( 'div' ).css( {
                padding: '10px 14px',
                borderRadius: '6px',
                border: '1px solid #54595d',
                marginTop: '14px',
                marginBottom: '12px',
                fontFamily: metrics.fontFamily,
                fontSize: metrics.fontSize,
                lineHeight: metrics.lineHeight
            } );

            var $previewHeader = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px',
                fontSize: '0.88em'
            } );

            var $previewTitleWrap = el( 'span' ).css( 'white-space', 'pre' ).append(
                el( 'strong' ).text( 'Live Preview' ),
                el( 'span' ).css( { fontWeight: 'normal', opacity: '0.85' } ).text( '   (Watchlist updates after saving)' )
            );

            this.$themeToggleBtn = el( 'button' )
                .attr( 'type', 'button' )
                .text( 'Preview on Light BG' )
                .css( {
                    padding: '3px 9px',
                    borderRadius: '3px',
                    border: '1px solid #72777d',
                    fontSize: '0.9em',
                    fontWeight: 'bold',
                    cursor: 'pointer'
                } );

            this.$themeToggleBtn.on( 'click', function ( e ) {
                e.stopPropagation();
                self.previewTheme = self.previewTheme === 'dark' ? 'light' : 'dark';
                self.$themeToggleBtn.text(
                    self.previewTheme === 'dark' ? 'Preview on Light BG' : 'Preview on Dark BG'
                );
                self.updatePreview();
            } );

            $previewHeader.append( $previewTitleWrap, this.$themeToggleBtn );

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

            // --- FOOTER ACTION BAR ---
            var $footerBar = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingTop: '10px',
                borderTop: '1px solid rgba(162, 169, 177, 0.4)'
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
                    fontWeight: 'bold',
                    textDecoration: 'none',
                    cursor: 'pointer'
                } )
                .on( 'click', function ( e ) {
                    e.preventDefault();
                    closeAllPopovers();
                    self.close( { action: 'cancel' } );
                } );

            var saveBtn = new OO.ui.ButtonWidget( {
                label: 'Save',
                flags: [ 'primary', 'progressive' ]
            } );
            saveBtn.on( 'click', function () {
                closeAllPopovers();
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
                    saveBtn.setDisabled( false );
                    mw.notify( 'Failed to save Watchlist indicator settings.', { type: 'error' } );
                } );
            } );

            $rightActions.append( $cancelLink, saveBtn.$element );
            $footerBar.append( resetBtn.$element, $rightActions );

            this.panel.$element.append(
                this.unreadControls.fieldset.$element,
                el( 'hr' ).css( { margin: '12px 0', opacity: '0.25' } ),
                this.readControls.fieldset.$element,
                this.$previewBox,
                $footerBar
            );

            this.$body.append( this.panel.$element );
            this.isInitialized = true;
            this.updatePreview();
        };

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

        WatchlistIndicatorDialog.prototype.setFormValues = function ( cfg ) {
            if ( !this.isInitialized ) {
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

        WatchlistIndicatorDialog.prototype.updatePreview = function () {
            if ( !this.isInitialized ) {
                return;
            }
            var draft = this.getFormValues();
            var isDark = this.previewTheme === 'dark';

            this.$previewBox.css( {
                backgroundColor: isDark ? '#101418' : '#ffffff',
                color: isDark ? '#eaecf0' : '#202122',
                borderColor: isDark ? '#54595d' : '#a2a9b1'
            } );

            // Dark mode button: white fill with black text; Light mode button: black fill with white text
            this.$themeToggleBtn.css( {
                backgroundColor: isDark ? '#ffffff' : '#000000',
                color: isDark ? '#000000' : '#ffffff',
                borderColor: isDark ? '#cccccc' : '#000000'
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

        var windowManager = new OO.ui.WindowManager();
        $( document.body ).append( windowManager.$element );

        var indicatorDialog = new WatchlistIndicatorDialog( {
            size: 'medium'
        } );
        windowManager.addWindows( [ indicatorDialog ] );

        function openIndicatorDialog() {
            var instance = windowManager.openWindow( indicatorDialog );
            instance.opened.then( function () {
                indicatorDialog.setFormValues( getSavedConfig() );
            } );
        }

        // --- INJECT TRIGGER LINK INTO WATCHLIST TAB / ACTION BAR ---
        $( function () {
            var $clearLink = $( 'a[href*="EditWatchlist/clear"], a[href*="Special:EditWatchlist/clear"]' ).first();
            var $tabLi = $clearLink.closest( 'li' );

            if ( $tabLi.length ) {
                var $newLi = $tabLi.clone( false );
                $newLi.removeClass( 'selected active' ).attr( 'id', 'ca-wl-indicators' );
                var $newA = $newLi.find( 'a' ).first();
                $newA
                    .attr( 'href', '#' )
                    .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' );

                var $innerSpan = $newA.find( 'span' ).last();
                if ( $innerSpan.length ) {
                    $innerSpan.text( 'Customize indicators' );
                } else {
                    $newA.text( 'Customize indicators' );
                }

                $newA.on( 'click', function ( e ) {
                    e.preventDefault();
                    openIndicatorDialog();
                } );

                $tabLi.after( $newLi );
            } else {
                var $triggerLink = el( 'a' )
                    .attr( 'href', '#' )
                    .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
                    .text( 'Customize indicators' )
                    .on( 'click', function ( e ) {
                        e.preventDefault();
                        openIndicatorDialog();
                    } );

                var $toolLinks = $( '.mw-watchlist-toollinks' ).first();
                if ( $toolLinks.length ) {
                    $toolLinks.append( $triggerLink );
                }
            }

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
