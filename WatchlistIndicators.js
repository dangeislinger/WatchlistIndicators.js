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

    // Only execute this script when the user is viewing Special:Watchlist.
    if ( mw.config.get( 'wgCanonicalSpecialPageName' ) !== 'Watchlist' ) {
        return;
    }

    var OPTION_KEY = 'userjs-watchlist-indicators';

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

    // 36 quick-pick swatches arranged in 3 rows of 12 columns
    var COLOR_SWATCHES = [
        '#FFFFFF', '#E5E7EB', '#9CA3AF', '#6B7280', '#374151', '#111827',
        '#FCA5A5', '#F87171', '#EF4444', '#DC2626', '#FDBA74', '#FB923C',
        '#F97316', '#EA580C', '#FDE047', '#FFE600', '#FACC15', '#EAB308',
        '#BEF264', '#A3E635', '#86EFAC', '#4ADE80', '#22C55E', '#4E8C62',
        '#5EEAD4', '#2DD4BF', '#67E8F9', '#22D3EE', '#7DD3FC', '#38BDF8',
        '#93C5FD', '#60A5FA', '#3B82F6', '#C4B5FD', '#A78BFA', '#F472B6'
    ];

    function el( tagName ) {
        return $( document.createElement( tagName ) );
    }

    function cleanSize( val, fallback ) {
        var num = parseFloat( val );
        if ( isNaN( num ) || num <= 0 ) {
            return fallback;
        }
        return Math.round( num * 100 ) / 100;
    }

    function sanitizeColor( color, fallback ) {
        if ( typeof color !== 'string' ) {
            return fallback;
        }
        var trimmed = color.trim();
        if ( trimmed.charAt( 0 ) !== '#' ) {
            trimmed = '#' + trimmed;
        }
        return /^#[0-9A-Fa-f]{6}$/.test( trimmed ) ? trimmed.toUpperCase() : fallback;
    }

    function hexToRgb( hex ) {
        var clean = sanitizeColor( hex, '#FFE600' ).slice( 1 );
        return {
            r: parseInt( clean.slice( 0, 2 ), 16 ),
            g: parseInt( clean.slice( 2, 4 ), 16 ),
            b: parseInt( clean.slice( 4, 6 ), 16 )
        };
    }

    function rgbToHex( r, g, b ) {
        function clampByte( n ) {
            var num = Math.round( Number( n ) || 0 );
            return Math.max( 0, Math.min( 255, num ) );
        }
        function toHex( n ) {
            var h = clampByte( n ).toString( 16 ).toUpperCase();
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
            switch ( max ) {
                case r:
                    h = ( g - b ) / d + ( g < b ? 6 : 0 );
                    break;
                case g:
                    h = ( b - r ) / d + 2;
                    break;
                case b:
                    h = ( r - g ) / d + 4;
                    break;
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
        var r1 = 0;
        var g1 = 0;
        var b1 = 0;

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

    function getWatchlistFontMetrics() {
        var $sample = $( '.mw-changeslist-line, .mw-enhanced-rc' ).first();
        if ( $sample.length ) {
            return {
                fontSize: $sample.css( 'font-size' ) || '14px',
                fontFamily: $sample.css( 'font-family' ) || 'sans-serif',
                lineHeight: $sample.css( 'line-height' ) || '1.5'
            };
        }
        return {
            fontSize: '0.875em',
            fontFamily: 'sans-serif',
            lineHeight: '1.5'
        };
    }

    // Apply saved styles immediately on load
    applyStylesToWatchlist( getSavedConfig() );

    mw.loader.using( [
        'mediawiki.api',
        'mediawiki.util',
        'oojs-ui-core',
        'oojs-ui-widgets',
        'oojs-ui-windows'
    ] ).then( function () {

        var activePopoverCloseFn = null;

        function closeActivePopover() {
            if ( typeof activePopoverCloseFn === 'function' ) {
                activePopoverCloseFn();
                activePopoverCloseFn = null;
            }
        }

        $( document ).on( 'mousedown.wlColorPopover', function ( e ) {
            if ( !$( e.target ).closest( '.wl-color-picker-wrap' ).length ) {
                closeActivePopover();
            }
        } );

        function createColorPickerControl( initialHex, openUpward, onChange ) {
            var currentHex = sanitizeColor( initialHex, '#FFE600' );
            var initRgb = hexToRgb( currentHex );
            var currentHsv = rgbToHsv( initRgb.r, initRgb.g, initRgb.b );
            var isOpen = false;

            var $wrap = el( 'div' )
                .addClass( 'wl-color-picker-wrap' )
                .css( {
                    position: 'relative',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px'
                } );

            var $triggerBtn = el( 'button' )
                .attr( 'type', 'button' )
                .attr( 'title', 'Click to open color picker' )
                .css( {
                    width: '64px',
                    height: '28px',
                    borderRadius: '4px',
                    border: '1px solid #a2a9b1',
                    backgroundColor: currentHex,
                    cursor: 'pointer',
                    padding: '0',
                    boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.2)'
                } );

            var $hexLabel = el( 'span' ).css( {
                fontFamily: 'monospace',
                fontSize: '0.9em',
                opacity: '0.9'
            } ).text( currentHex );

            // Popover sub-window
            var popoverPosition = {
                position: 'absolute',
                left: '0',
                zIndex: '1000',
                width: '236px',
                padding: '8px',
                borderRadius: '6px',
                backgroundColor: '#1e2226',
                color: '#eaecf0',
                border: '1px solid #72777d',
                boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
                display: 'none'
            };

            if ( openUpward ) {
                popoverPosition.bottom = '34px';
            } else {
                popoverPosition.top = '34px';
            }

            var $popover = el( 'div' ).css( popoverPosition );

            // Header row: "Quick colors" + inline "Done" button
            var $headerRow = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '5px',
                lineHeight: '1.2'
            } );

            var $swatchTitle = el( 'span' ).css( {
                fontSize: '0.78em',
                fontWeight: 'bold',
                opacity: '0.85'
            } ).text( 'Quick colors' );

            var $doneBtn = el( 'button' )
                .attr( 'type', 'button' )
                .text( 'Done' )
                .css( {
                    fontSize: '0.75em',
                    fontWeight: 'bold',
                    lineHeight: '1.1',
                    padding: '2px 7px',
                    borderRadius: '3px',
                    border: '1px solid #72777d',
                    backgroundColor: '#3366cc',
                    color: '#ffffff',
                    cursor: 'pointer'
                } )
                .on( 'click', function ( e ) {
                    e.preventDefault();
                    e.stopPropagation();
                    closePopover();
                } );

            $headerRow.append( $swatchTitle, $doneBtn );

            // 1. TOP: 3x12 swatch grid (half width, 3 rows)
            var $swatchGrid = el( 'div' ).css( {
                display: 'grid',
                gridTemplateColumns: 'repeat(12, 1fr)',
                gap: '2px',
                marginBottom: '8px'
            } );

            var swatchButtons = [];

            // 2. MIDDLE: Compact 2D Saturation/Brightness gradient box (no slider or eyedropper)
            var $svBox = el( 'div' ).css( {
                position: 'relative',
                width: '100%',
                height: '86px',
                borderRadius: '4px',
                border: '1px solid #54595d',
                cursor: 'crosshair',
                marginBottom: '8px',
                userSelect: 'none',
                backgroundColor: '#FFE600'
            } );

            var $svWhite = el( 'div' ).css( {
                position: 'absolute',
                inset: '0',
                borderRadius: '3px',
                background: 'linear-gradient(to right, #ffffff, rgba(255,255,255,0))',
                pointerEvents: 'none'
            } );

            var $svBlack = el( 'div' ).css( {
                position: 'absolute',
                inset: '0',
                borderRadius: '3px',
                background: 'linear-gradient(to top, #000000, rgba(0,0,0,0))',
                pointerEvents: 'none'
            } );

            var $svThumb = el( 'div' ).css( {
                position: 'absolute',
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                border: '2px solid #ffffff',
                boxShadow: '0 0 2px #000000',
                transform: 'translate(-5px, -5px)',
                pointerEvents: 'none'
            } );

            $svBox.append( $svWhite, $svBlack, $svThumb );

            // 3. BOTTOM: HEX, R, G, B inputs
            var $inputsRow = el( 'div' ).css( {
                display: 'grid',
                gridTemplateColumns: '2fr 1fr 1fr 1fr',
                gap: '4px',
                alignItems: 'center'
            } );

            function makeMiniInput( labelText, maxLen ) {
                var $col = el( 'div' );
                var $lbl = el( 'div' ).css( {
                    fontSize: '0.68em',
                    opacity: '0.75',
                    marginBottom: '1px'
                } ).text( labelText );
                var $inp = el( 'input' )
                    .attr( 'type', 'text' )
                    .attr( 'maxlength', maxLen )
                    .css( {
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '2px 4px',
                        fontSize: '0.78em',
                        fontFamily: 'monospace',
                        backgroundColor: '#101418',
                        color: '#eaecf0',
                        border: '1px solid #54595d',
                        borderRadius: '3px'
                    } );
                $col.append( $lbl, $inp );
                return { col: $col, input: $inp };
            }

            var hexField = makeMiniInput( 'HEX', 7 );
            var rField = makeMiniInput( 'R', 3 );
            var gField = makeMiniInput( 'G', 3 );
            var bField = makeMiniInput( 'B', 3 );

            $inputsRow.append( hexField.col, rField.col, gField.col, bField.col );

            function syncUI( notify ) {
                var rgb = hsvToRgb( currentHsv.h, currentHsv.s, currentHsv.v );
                currentHex = rgbToHex( rgb.r, rgb.g, rgb.b );

                $triggerBtn.css( 'backgroundColor', currentHex );
                $hexLabel.text( currentHex );

                var pureHueRgb = hsvToRgb( currentHsv.h, 1, 1 );
                $svBox.css( 'backgroundColor', rgbToHex( pureHueRgb.r, pureHueRgb.g, pureHueRgb.b ) );
                $svThumb.css( {
                    left: ( currentHsv.s * 100 ) + '%',
                    top: ( ( 1 - currentHsv.v ) * 100 ) + '%'
                } );

                hexField.input.val( currentHex );
                rField.input.val( rgb.r );
                gField.input.val( rgb.g );
                bField.input.val( rgb.b );

                swatchButtons.forEach( function ( item ) {
                    var active = item.hex === currentHex;
                    item.btn.css( {
                        outline: active ? '2px solid #ffffff' : 'none',
                        outlineOffset: active ? '1px' : '0'
                    } );
                } );

                if ( notify && typeof onChange === 'function' ) {
                    onChange( currentHex );
                }
            }

            COLOR_SWATCHES.forEach( function ( hex ) {
                var $sw = el( 'button' )
                    .attr( 'type', 'button' )
                    .attr( 'title', hex )
                    .css( {
                        width: '100%',
                        height: '13px',
                        borderRadius: '2px',
                        border: '1px solid rgba(255,255,255,0.25)',
                        backgroundColor: hex,
                        cursor: 'pointer',
                        padding: '0'
                    } )
                    .on( 'click', function ( e ) {
                        e.preventDefault();
                        e.stopPropagation();
                        var rgb = hexToRgb( hex );
                        currentHsv = rgbToHsv( rgb.r, rgb.g, rgb.b );
                        syncUI( true );
                    } );
                swatchButtons.push( { hex: hex, btn: $sw } );
                $swatchGrid.append( $sw );
            } );

            function updateSvFromEvent( clientX, clientY ) {
                var rect = $svBox[ 0 ].getBoundingClientRect();
                if ( !rect.width || !rect.height ) {
                    return;
                }
                var x = Math.max( 0, Math.min( rect.width, clientX - rect.left ) );
                var y = Math.max( 0, Math.min( rect.height, clientY - rect.top ) );
                currentHsv.s = x / rect.width;
                currentHsv.v = 1 - ( y / rect.height );
                syncUI( true );
            }

            $svBox.on( 'mousedown', function ( e ) {
                e.preventDefault();
                updateSvFromEvent( e.clientX, e.clientY );
                $( document ).on( 'mousemove.wlSvDrag', function ( moveEvt ) {
                    updateSvFromEvent( moveEvt.clientX, moveEvt.clientY );
                } ).one( 'mouseup.wlSvDrag', function () {
                    $( document ).off( 'mousemove.wlSvDrag' );
                } );
            } );

            hexField.input.on( 'change', function () {
                var valid = sanitizeColor( $( this ).val(), null );
                if ( valid ) {
                    var rgb = hexToRgb( valid );
                    currentHsv = rgbToHsv( rgb.r, rgb.g, rgb.b );
                    syncUI( true );
                } else {
                    syncUI( false );
                }
            } );

            function handleRgbChange() {
                var newHex = rgbToHex( rField.input.val(), gField.input.val(), bField.input.val() );
                var rgb = hexToRgb( newHex );
                currentHsv = rgbToHsv( rgb.r, rgb.g, rgb.b );
                syncUI( true );
            }

            rField.input.on( 'change', handleRgbChange );
            gField.input.on( 'change', handleRgbChange );
            bField.input.on( 'change', handleRgbChange );

            function closePopover() {
                isOpen = false;
                $popover.hide();
            }

            $triggerBtn.on( 'click', function ( e ) {
                e.preventDefault();
                e.stopPropagation();
                if ( isOpen ) {
                    closePopover();
                    activePopoverCloseFn = null;
                } else {
                    closeActivePopover();
                    isOpen = true;
                    $popover.show();
                    activePopoverCloseFn = closePopover;
                }
            } );

            $popover.append( $headerRow, $swatchGrid, $svBox, $inputsRow );
            $wrap.append( $triggerBtn, $hexLabel, $popover );

            syncUI( false );

            return {
                $element: $wrap,
                getValue: function () {
                    return currentHex;
                },
                setValue: function ( hex ) {
                    var valid = sanitizeColor( hex, '#FFE600' );
                    var rgb = hexToRgb( valid );
                    currentHsv = rgbToHsv( rgb.r, rgb.g, rgb.b );
                    syncUI( false );
                }
            };
        }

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

        WatchlistIndicatorDialog.prototype.initialize = function () {
            WatchlistIndicatorDialog.super.prototype.initialize.apply( this, arguments );

            var self = this;
            var current = getSavedConfig();
            var metrics = getWatchlistFontMetrics();

            this.panel = new OO.ui.PanelLayout( {
                padded: true,
                expanded: false
            } );

            // 1. Live Preview Box
            this.previewTheme = 'dark';

            this.$previewBox = el( 'div' ).css( {
                padding: '10px 12px',
                borderRadius: '6px',
                border: '1px solid #54595d',
                marginBottom: '12px'
            } );

            var $previewHeader = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px',
                fontSize: '0.82em',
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

            var $previewLines = el( 'div' ).css( {
                fontSize: metrics.fontSize,
                fontFamily: metrics.fontFamily,
                lineHeight: metrics.lineHeight
            } );

            this.$previewUnreadSym = el( 'span' ).css( {
                display: 'inline-block',
                width: '1.4em',
                textAlign: 'center',
                marginRight: '4px'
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

            this.$previewReadSym = el( 'span' ).css( {
                display: 'inline-block',
                width: '1.4em',
                textAlign: 'center',
                marginRight: '4px'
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

            $previewLines.append( $unreadRow, $readRow );
            this.$previewBox.append( $previewHeader, $previewLines );

            // 2. Controls builder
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

                // Second picker ("read") opens upward so it stays inside the modal
                var colorPicker = createColorPickerControl(
                    initial.color,
                    prefix === 'read',
                    function () {
                        self.updatePreview();
                    }
                );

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

                // Single row for Size and Weight
                var $sizeWeightRow = el( 'div' ).css( {
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px'
                } );

                var $sizeWrap = el( 'div' ).css( {
                    flex: '1 1 0',
                    minWidth: '0'
                } ).append( sizeInput.$element );

                var $weightLabel = el( 'span' ).css( {
                    whiteSpace: 'nowrap',
                    fontSize: '0.95em'
                } ).text( 'Weight' );

                var $weightWrap = el( 'div' ).css( {
                    flex: '1 1 0',
                    minWidth: '0'
                } ).append( weightDropdown.$element );

                $sizeWeightRow.append( $sizeWrap, $weightLabel, $weightWrap );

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

        WatchlistIndicatorDialog.prototype.getActionProcess = function ( action ) {
            var self = this;

            if ( action === 'reset' ) {
                return new OO.ui.Process( function () {
                    closeActivePopover();
                    self.setFormValues( DEFAULT_CONFIG );
                } );
            }

            if ( action === 'save' ) {
                return new OO.ui.Process( function () {
                    closeActivePopover();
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

            closeActivePopover();
            return WatchlistIndicatorDialog.super.prototype.getActionProcess.call( this, action );
        };

        var windowManager = new OO.ui.WindowManager();
        $( document.body ).append( windowManager.$element );

        var indicatorDialog = new WatchlistIndicatorDialog( {
            size: 'medium'
        } );
        windowManager.addWindows( [ indicatorDialog ] );

        function openIndicatorDialog() {
            closeActivePopover();
            windowManager.openWindow( indicatorDialog );
            indicatorDialog.setFormValues( getSavedConfig() );
        }

        // 3. Inject trigger link into the Watchlist tab bar
        function injectTriggerLink() {
            if ( $( '#ca-wl-indicators' ).length ) {
                return;
            }

            var $clearLink = $( 'a[href*="EditWatchlist/clear"]' ).first();
            var $tabLi = $clearLink.closest( 'li' );
            var $tabUl = $tabLi.parent( 'ul' );

            if ( $tabLi.length && $tabUl.length ) {
                var $newLi = $tabLi.clone( false )
                    .removeClass( 'selected active' )
                    .attr( 'id', 'ca-wl-indicators' );

                var $newA = $newLi.find( 'a' ).first()
                    .attr( 'href', '#' )
                    .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
                    .removeAttr( 'accesskey' )
                    .on( 'click', function ( e ) {
                        e.preventDefault();
                        openIndicatorDialog();
                    } );

                var $innerSpan = $newA.find( 'span' ).first();
                if ( $innerSpan.length ) {
                    $innerSpan.text( 'Customize indicators' );
                } else {
                    $newA.text( 'Customize indicators' );
                }

                $tabUl.append( $newLi );
                return;
            }

            var $toolLinks = $( '.mw-watchlist-toollinks' ).first();
            if ( $toolLinks.length ) {
                var $link = el( 'a' )
                    .attr( 'id', 'ca-wl-indicators' )
                    .attr( 'href', '#' )
                    .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
                    .text( 'Customize indicators' )
                    .on( 'click', function ( e ) {
                        e.preventDefault();
                        openIndicatorDialog();
                    } );

                if ( $toolLinks.is( 'ul' ) ) {
                    $toolLinks.append( el( 'li' ).append( $link ) );
                } else {
                    $toolLinks.append( ' | ', $link );
                }
            }
        }

        $( function () {
            injectTriggerLink();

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
