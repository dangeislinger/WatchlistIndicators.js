/**
 * WatchlistIndicators.js
 * ----------------------
 * Customizes the read/unread indicators (.mw-rcfilters-ui-highlights-color-none)
 * on Wikipedia's modern Watchlist (RCFilters) via an interactive OOUI settings dialog.
 *
 * Features:
 * - Appends a "Customize indicators" link inline at the end of the Watchlist action links row
 *   ("View relevant changes | Edit watchlist | Edit raw watchlist | Clear the watchlist | Customize indicators").
 * - Opens an OOUI modal dialog to pick symbols, colors, sizes, and font weights.
 * - Includes an isolated Dark/Light live preview box scaled identically to the live Watchlist.
 * - Features a unified color picker popover/panel containing a 36-color one-click swatch grid
 *   directly above the native gradient/eyedropper color selector and hex input.
 * - Rounds size step increments to two decimal places to prevent floating-point drift.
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

    // 36 common, high-contrast colors arranged in a 9x4 grid (reds/oranges, yellows/greens, cyans/blues, purples/neutrals).
    var COLOR_SWATCHES = [
        '#FF3B30', '#FF6B6B', '#FF9500', '#FFB340', '#FFE600', '#FFD700', '#D4E157', '#76FF03', '#36C96C',
        '#4E8C62', '#2E7D32', '#00BFA5', '#00E5FF', '#40C4FF', '#3366CC', '#5488FF', '#88A3E8', '#3F51B5',
        '#7C4DFF', '#B388FF', '#E040FB', '#FF4081', '#F48FB1', '#FFCCBC', '#D7CCC8', '#A1887F', '#795548',
        '#FFFFFF', '#EAECF0', '#C8CCD1', '#A2A9B1', '#72777D', '#54595D', '#333333', '#101418', '#000000'
    ];

    /**
     * Helper to create a jQuery-wrapped DOM element safely without raw HTML string literals.
     *
     * @param {string} tagName HTML tag name (e.g., 'div', 'span', 'input')
     * @return {jQuery} Wrapped DOM element
     */
    function el( tagName ) {
        return $( document.createElement( tagName ) );
    }

    /**
     * Rounds size values to 2 decimal places and clamps to [0.5, 2.5] to prevent
     * IEEE 754 binary floating-point artifacts (such as 1.7000000000000002).
     *
     * @param {number|string} val Raw numeric size
     * @param {number} fallback Default value if invalid
     * @return {number} Clean 2-decimal number
     */
    function cleanSize( val, fallback ) {
        var num = parseFloat( val );
        if ( isNaN( num ) ) {
            return fallback;
        }
        num = Math.round( num * 100 ) / 100;
        if ( num < 0.5 ) {
            return 0.5;
        }
        if ( num > 2.5 ) {
            return 2.5;
        }
        return num;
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
     * Validates a 6-digit hex color string (e.g., #FFE600). Returns fallback if invalid.
     *
     * @param {string} color Candidate hex color
     * @param {string} fallback Safe default hex color
     * @return {string} Validated hex color (uppercase)
     */
    function sanitizeColor( color, fallback ) {
        if ( typeof color === 'string' && /^#[0-9A-Fa-f]{6}$/.test( color.trim() ) ) {
            return color.trim().toUpperCase();
        }
        return fallback.toUpperCase();
    }

    /**
     * Reads the computed font-size, font-family, and line-height directly from an
     * existing Watchlist row so the modal preview matches the user's live Watchlist 1:1.
     *
     * @return {Object} Computed CSS font metrics
     */
    function getWatchlistFontMetrics() {
        var $sampleLine = $( '.mw-changeslist-line, .mw-enhanced-rc' ).first();
        if ( $sampleLine.length ) {
            var computed = window.getComputedStyle( $sampleLine[ 0 ] );
            return {
                fontSize: computed.fontSize || '14px',
                fontFamily: computed.fontFamily || 'sans-serif',
                lineHeight: computed.lineHeight || '1.6'
            };
        }
        var $container = $( '#mw-content-text' );
        if ( $container.length ) {
            var bodyComputed = window.getComputedStyle( $container[ 0 ] );
            return {
                fontSize: bodyComputed.fontSize || '14px',
                fontFamily: bodyComputed.fontFamily || 'sans-serif',
                lineHeight: bodyComputed.lineHeight || '1.6'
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

        // Reuse existing style element if already injected, otherwise create it.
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

        // Internal dialog name and header title.
        WatchlistIndicatorDialog.static.name = 'watchlistIndicatorDialog';
        WatchlistIndicatorDialog.static.title = 'Customize Watchlist Indicators';

        // Action buttons displayed in the dialog header/footer.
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

            // Main scrollable panel inside the modal.
            this.panel = new OO.ui.PanelLayout( {
                padded: true,
                expanded: false
            } );

            // --- 1. LIVE PREVIEW BOX (Isolated inside dialog, matched 1:1 to Watchlist font metrics) ---
            this.previewTheme = 'dark'; // Default preview background to dark mode

            this.$previewBox = el( 'div' ).css( {
                padding: '12px 14px',
                borderRadius: '6px',
                border: '1px solid #54595d',
                marginBottom: '16px',
                fontFamily: wlMetrics.fontFamily,
                fontSize: wlMetrics.fontSize,
                lineHeight: wlMetrics.lineHeight
            } );

            // Preview header with Dark / Light background switcher button.
            var $previewHeader = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '8px',
                fontSize: '0.85em',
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

            // Sample Unread Row inside preview box.
            this.$previewUnreadSym = el( 'span' ).css( {
                display: 'inline-block',
                minWidth: '1.2em',
                textAlign: 'center',
                marginRight: '4px',
                lineHeight: '1'
            } );
            this.$previewUnreadTitle = el( 'span' )
                .css( 'font-weight', 'bold' )
                .text( 'Example Article' );
            var $unreadRow = el( 'div' ).append(
                this.$previewUnreadSym,
                el( 'span' ).text( ' 21:05 ' ),
                this.$previewUnreadTitle,
                el( 'span' ).css( 'opacity', '0.8' ).text( ' (diff | hist) . . (+42) . . EditorName' )
            );

            // Sample Read Row inside preview box.
            this.$previewReadSym = el( 'span' ).css( {
                display: 'inline-block',
                minWidth: '1.2em',
                textAlign: 'center',
                marginRight: '4px',
                lineHeight: '1'
            } );
            this.$previewReadTitle = el( 'span' ).text( 'Visited Article' );
            var $readRow = el( 'div' ).append(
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

                // --- UNIFIED COLOR PICKER BOX ---
                // Houses the 36-color swatch grid at the top, followed directly by
                // the gradient/eyedropper native color selector + hex input row below.
                var $colorPickerBox = el( 'div' ).css( {
                    border: '1px solid #a2a9b1',
                    borderRadius: '4px',
                    padding: '8px',
                    backgroundColor: 'rgba(128, 128, 128, 0.06)'
                } );

                // 36-Color Swatch Grid (9 columns x 4 rows) inside the color picker box
                var $swatchGrid = el( 'div' ).css( {
                    display: 'grid',
                    gridTemplateColumns: 'repeat(9, 22px)',
                    gap: '4px',
                    marginBottom: '8px',
                    paddingBottom: '8px',
                    borderBottom: '1px solid rgba(162, 169, 177, 0.4)'
                } );

                var swatchButtons = [];

                // Native HTML5 gradient/eyedropper color picker + synced hex text input
                var $nativeColor = el( 'input' )
                    .attr( 'type', 'color' )
                    .attr( 'title', 'Open custom gradient and eyedropper picker' )
                    .val( sanitizeColor( initial.color, '#FFFFFF' ) )
                    .css( {
                        width: '40px',
                        height: '32px',
                        padding: '0',
                        border: '1px solid #a2a9b1',
                        borderRadius: '2px',
                        cursor: 'pointer',
                        verticalAlign: 'middle',
                        flexShrink: '0'
                    } );

                var hexInput = new OO.ui.TextInputWidget( {
                    value: sanitizeColor( initial.color, '#FFFFFF' ),
                    maxLength: 7,
                    placeholder: '#FFE600'
                } );

                // Highlights whichever swatch matches the current hex color
                function syncSwatchSelection( hex ) {
                    var normalized = ( hex || '' ).toUpperCase();
                    swatchButtons.forEach( function ( item ) {
                        if ( item.color === normalized ) {
                            item.$btn.css( {
                                outline: '2px solid #3366cc',
                                outlineOffset: '1px',
                                transform: 'scale(1.08)'
                            } );
                        } else {
                            item.$btn.css( {
                                outline: 'none',
                                transform: 'none'
                            } );
                        }
                    } );
                }

                // Populate the 36 one-click color buttons inside the grid
                COLOR_SWATCHES.forEach( function ( swatchHex ) {
                    var $btn = el( 'button' )
                        .attr( 'type', 'button' )
                        .attr( 'title', swatchHex )
                        .attr( 'aria-label', 'Select color ' + swatchHex )
                        .css( {
                            width: '22px',
                            height: '22px',
                            padding: '0',
                            backgroundColor: swatchHex,
                            border: '1px solid rgba(128, 128, 128, 0.55)',
                            borderRadius: '3px',
                            cursor: 'pointer'
                        } )
                        .on( 'click', function ( e ) {
                            e.preventDefault();
                            $nativeColor.val( swatchHex );
                            hexInput.setValue( swatchHex );
                            syncSwatchSelection( swatchHex );
                            self.updatePreview();
                        } );

                    swatchButtons.push( { color: swatchHex, $btn: $btn } );
                    $swatchGrid.append( $btn );
                } );

                // Gradient/eyedropper row directly below the swatches inside the picker box
                var $customColorRow = el( 'div' ).css( {
                    display: 'flex',
                    gap: '8px',
                    alignItems: 'center'
                } ).append(
                    $nativeColor,
                    hexInput.$element
                );

                $colorPickerBox.append( $swatchGrid, $customColorRow );
                syncSwatchSelection( initial.color );

                // Size input in em units with clean 2-decimal rounding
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

                // Sync dropdown selection to custom symbol input
                dropdown.on( 'change', function ( val ) {
                    if ( val !== 'CUSTOM' ) {
                        symbolInput.setValue( val );
                    }
                    self.updatePreview();
                } );

                // Sync custom symbol input to dropdown selection
                symbolInput.on( 'change', function ( val ) {
                    var matched = SYMBOL_PRESETS.some( function ( item ) {
                        return item.data !== 'CUSTOM' && item.data === val;
                    } );
                    dropdown.setValue( matched ? val : 'CUSTOM' );
                    self.updatePreview();
                } );

                // Sync native gradient/eyedropper picker -> hex input + swatch ring
                $nativeColor.on( 'input change', function () {
                    var picked = $( this ).val().toUpperCase();
                    hexInput.setValue( picked );
                    syncSwatchSelection( picked );
                    self.updatePreview();
                } );

                // Sync valid hex input -> native color picker + swatch ring
                hexInput.on( 'change', function ( val ) {
                    if ( /^#[0-9A-Fa-f]{6}$/.test( val ) ) {
                        var upper = val.toUpperCase();
                        $nativeColor.val( upper );
                        syncSwatchSelection( upper );
                    }
                    self.updatePreview();
                } );

                // Normalize floating-point step increments (e.g., 1.7000000000000002 -> 1.7)
                var isNormalizingSize = false;
                sizeInput.on( 'change', function ( val ) {
                    if ( isNormalizingSize ) {
                        return;
                    }
                    var num = parseFloat( val );
                    if ( !isNaN( num ) ) {
                        var rounded = Math.round( num * 100 ) / 100;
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

                // Wrap controls into an OOUI FieldsetLayout
                var fieldset = new OO.ui.FieldsetLayout( {
                    label: prefix === 'unread'
                        ? 'Unread Changes (Edited since last visit)'
                        : 'Already Read (No new edits)'
                } );

                fieldset.addItems( [
                    new OO.ui.FieldLayout( dropdown, { label: 'Symbol preset', align: 'left' } ),
                    new OO.ui.FieldLayout( symbolInput, { label: 'Custom symbol', align: 'left' } ),
                    new OO.ui.FieldLayout(
                        new OO.ui.Widget( { content: [ $colorPickerBox ] } ),
                        { label: 'Color', align: 'left' }
                    ),
                    new OO.ui.FieldLayout( sizeInput, { label: 'Size (em)', align: 'left' } ),
                    new OO.ui.FieldLayout( weightDropdown, { label: 'Font weight', align: 'left' } )
                ] );

                return {
                    fieldset: fieldset,
                    dropdown: dropdown,
                    symbolInput: symbolInput,
                    nativeColor: $nativeColor,
                    hexInput: hexInput,
                    syncSwatches: syncSwatchSelection,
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

            // Assemble all elements inside the dialog body.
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
                unreadColor: sanitizeColor( this.unreadControls.hexInput.getValue(), DEFAULT_CONFIG.unreadColor ),
                unreadSize: cleanSize( this.unreadControls.sizeInput.getValue(), DEFAULT_CONFIG.unreadSize ),
                unreadWeight: this.unreadControls.weightDropdown.getValue(),
                readSymbol: this.readControls.symbolInput.getValue() || DEFAULT_CONFIG.readSymbol,
                readColor: sanitizeColor( this.readControls.hexInput.getValue(), DEFAULT_CONFIG.readColor ),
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
            var unreadHex = sanitizeColor( cfg.unreadColor, DEFAULT_CONFIG.unreadColor );
            var readHex = sanitizeColor( cfg.readColor, DEFAULT_CONFIG.readColor );

            this.unreadControls.symbolInput.setValue( cfg.unreadSymbol );
            this.unreadControls.hexInput.setValue( unreadHex );
            this.unreadControls.nativeColor.val( unreadHex );
            this.unreadControls.syncSwatches( unreadHex );
            this.unreadControls.sizeInput.setValue( cleanSize( cfg.unreadSize, DEFAULT_CONFIG.unreadSize ) );
            this.unreadControls.weightDropdown.setValue( cfg.unreadWeight );

            this.readControls.symbolInput.setValue( cfg.readSymbol );
            this.readControls.hexInput.setValue( readHex );
            this.readControls.nativeColor.val( readHex );
            this.readControls.syncSwatches( readHex );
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
            var wlMetrics = getWatchlistFontMetrics();

            // Refresh computed Watchlist font metrics in case browser zoom changed
            this.$previewBox.css( {
                fontFamily: wlMetrics.fontFamily,
                fontSize: wlMetrics.fontSize,
                lineHeight: wlMetrics.lineHeight,
                backgroundColor: isDark ? '#101418' : '#ffffff',
                color: isDark ? '#eaecf0' : '#202122',
                borderColor: isDark ? '#54595d' : '#a2a9b1'
            } );

            var linkColor = isDark ? '#88a3e8' : '#3366cc';
            this.$previewUnreadTitle.css( 'color', linkColor );
            this.$previewReadTitle.css( 'color', linkColor );

            // Apply draft unread styles to preview symbol
            this.$previewUnreadSym
                .text( draft.unreadSymbol )
                .css( {
                    color: draft.unreadColor,
                    fontWeight: draft.unreadWeight,
                    fontSize: draft.unreadSize + 'em'
                } );

            // Apply draft read styles to preview symbol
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

                    // Persist settings to user's MediaWiki preferences via API
                    return new mw.Api().saveOption( OPTION_KEY, serialized ).then( function () {
                        // Update in-memory user option cache
                        mw.user.options.set( OPTION_KEY, serialized );
                        // Now apply the saved styles to the live Watchlist page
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

        // --- 3. INJECT TRIGGER LINK INLINE AT THE END OF THE WATCHLIST ACTION LINKS ROW ---
        $( function () {
            function injectActionBarLink() {
                if ( $( '#wl-customize-indicators-link' ).length ) {
                    return true;
                }

                var $triggerLink = el( 'a' )
                    .attr( 'id', 'wl-customize-indicators-link' )
                    .attr( 'href', '#' )
                    .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
                    .text( 'Customize indicators' )
                    .on( 'click', function ( e ) {
                        e.preventDefault();
                        openIndicatorDialog();
                    } );

                // 1. Standard Watchlist tool links container (both classic and RCFilters)
                var $toolLinks = $( '.mw-watchlist-toollinks' ).first();
                if ( $toolLinks.length ) {
                    // Check if links are rendered as a <ul> list or inline pipe-separated <a> tags
                    var $ul = $toolLinks.find( 'ul' ).first();
                    if ( $ul.length ) {
                        $ul.append( el( 'li' ).append( $triggerLink ) );
                    } else {
                        $toolLinks.append( ' | ', $triggerLink );
                    }
                    return true;
                }

                // 2. Fallback: find the specific link ("Clear the watchlist" / "Edit raw watchlist")
                // and append directly after it in the exact same parent container
                var $existingActionLink = $(
                    'a[href*="Special:EditWatchlist/clear"], a[href*="Special:EditWatchlist/raw"], a[href*="Special:EditWatchlist"]'
                ).last();

                if ( $existingActionLink.length ) {
                    var $parentLi = $existingActionLink.closest( 'li' );
                    if ( $parentLi.length ) {
                        $parentLi.after( el( 'li' ).append( $triggerLink ) );
                    } else {
                        $existingActionLink.after( ' | ', $triggerLink );
                    }
                    return true;
                }

                return false;
            }

            // Attempt immediate injection, and also watch briefly in case RCFilters renders async
            if ( !injectActionBarLink() ) {
                var attempts = 0;
                var retryTimer = setInterval( function () {
                    attempts += 1;
                    if ( injectActionBarLink() || attempts >= 15 ) {
                        clearInterval( retryTimer );
                    }
                }, 200 );
            }

            // Also register a link in the page "Tools" sidebar/menu as a universal fallback.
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
