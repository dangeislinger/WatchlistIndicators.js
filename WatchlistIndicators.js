/**
 * WatchlistIndicators.js
 * ----------------------
 * Customizes the read/unread indicators (.mw-rcfilters-ui-highlights-color-none)
 * on Wikipedia's modern Watchlist (RCFilters) via an interactive OOUI settings dialog.
 *
 * Features:
 * - Adds a "Customize indicators" link to the Watchlist action bar (plus a Tools menu fallback).
 * - Opens an OOUI modal dialog to pick symbols, colors (36-swatch grid + native picker + hex),
 *   exact step sizes, and font weights.
 * - Includes an isolated Dark/Light live preview box matching the exact font scaling of Special:Watchlist.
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
    // All custom user script options in MediaWiki must begin with "userjs-".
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

    // 36 common colors (6 rows x 6 columns) for single-click selection.
    // Includes dark-mode neons/pastels, classic light-mode tones, and neutrals.
    var COLOR_SWATCHES = [
        // Row 1: Yellows, Golds & Oranges
        '#FFE600', '#FFD700', '#FFEB3B', '#FFA500', '#FF7043', '#D97706',
        // Row 2: Greens & Teals
        '#4E8C62', '#36C96C', '#00E676', '#2E7D32', '#26A69A', '#00897B',
        // Row 3: Blues & Cyans
        '#00E5FF', '#40C4FF', '#5488FF', '#3366CC', '#1E88E5', '#5C6BC0',
        // Row 4: Purples & Pinks
        '#B388FF', '#AB47BC', '#8E24AA', '#FF4081', '#EC407A', '#F48FB1',
        // Row 5: Reds & Corals
        '#FF5252', '#EF5350', '#E53935', '#C62828', '#FF8A80', '#D84315',
        // Row 6: Neutrals (White to Dark Grey)
        '#FFFFFF', '#EAECF0', '#C8CCD1', '#A2A9B1', '#72777D', '#202122'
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
     * Rounds a numeric size to 2 decimal places to eliminate IEEE 754 floating-point
     * artifacts (such as 1.7000000000000002).
     *
     * @param {number|string} val Raw numeric size
     * @param {number} fallback Safe default size
     * @return {number} Clean rounded number
     */
    function cleanSize( val, fallback ) {
        var num = parseFloat( val );
        if ( isNaN( num ) ) {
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
            // If stored JSON is malformed, fall back cleanly to defaults.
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
     * @return {string} Validated hex color
     */
    function sanitizeColor( color, fallback ) {
        return /^#[0-9A-Fa-f]{6}$/.test( color ) ? color.toUpperCase() : fallback;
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
         * Reads the computed font-size and line-height of an actual Watchlist row
         * on the page so the live preview matches the user's skin and preferences 1:1.
         *
         * @return {Object} Computed font metrics { fontSize, fontFamily, lineHeight }
         */
        function getWatchlistFontMetrics() {
            var $sampleLine = $( '.mw-changeslist-line, .mw-enhanced-rc' ).first();
            if ( $sampleLine.length ) {
                return {
                    fontSize: $sampleLine.css( 'font-size' ),
                    fontFamily: $sampleLine.css( 'font-family' ),
                    lineHeight: $sampleLine.css( 'line-height' )
                };
            }
            // Fallback matching Vector 2022 content body font size (0.875rem = 14px)
            return {
                fontSize: '14px',
                fontFamily: 'sans-serif',
                lineHeight: '1.6'
            };
        }

        /**
         * Builds all form controls, layout panels, and the isolated live preview box
         * inside the dialog body.
         */
        WatchlistIndicatorDialog.prototype.initialize = function () {
            WatchlistIndicatorDialog.super.prototype.initialize.apply( this, arguments );

            var self = this;
            var current = getSavedConfig();
            var metrics = getWatchlistFontMetrics();

            // Main scrollable panel inside the modal.
            this.panel = new OO.ui.PanelLayout( {
                padded: true,
                expanded: false
            } );

            // --- 1. LIVE PREVIEW BOX (Isolated inside dialog, 1:1 Watchlist font scale) ---
            this.previewTheme = 'dark'; // Default preview background to dark mode

            this.$previewBox = el( 'div' ).css( {
                padding: '12px 14px',
                borderRadius: '6px',
                border: '1px solid #54595d',
                marginBottom: '16px',
                fontFamily: metrics.fontFamily,
                fontSize: metrics.fontSize,
                lineHeight: metrics.lineHeight
            } );

            // Preview header with Dark / Light background switcher button.
            var $previewHeader = el( 'div' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '8px',
                fontSize: '12px',
                opacity: '0.9'
            } );
            $previewHeader.append(
                el( 'strong' ).text( 'Live Preview (1:1 Watchlist scale — updates page after Save)' )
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
                width: '1.4em',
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
                width: '1.4em',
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

                // Native HTML5 color picker + synced hex text input
                var $nativeColor = el( 'input' )
                    .attr( 'type', 'color' )
                    .val( sanitizeColor( initial.color, '#FFFFFF' ) )
                    .css( {
                        width: '38px',
                        height: '32px',
                        padding: '0',
                        border: '1px solid #a2a9b1',
                        borderRadius: '2px',
                        cursor: 'pointer',
                        verticalAlign: 'middle'
                    } );

                var hexInput = new OO.ui.TextInputWidget( {
                    value: initial.color,
                    maxLength: 7,
                    placeholder: '#FFE600'
                } );

                // Helper function to update color state from any color control (swatch, picker, or hex)
                function setSectionColor( hex ) {
                    var clean = sanitizeColor( hex, '#FFFFFF' );
                    hexInput.setValue( clean );
                    $nativeColor.val( clean );
                    // Highlight matching swatch if present
                    $swatchGrid.find( 'button' ).each( function () {
                        var $btn = $( this );
                        var isMatch = $btn.attr( 'data-color' ) === clean;
                        $btn.css( 'outline', isMatch ? '2px solid #3366cc' : 'none' );
                        $btn.css( 'outline-offset', isMatch ? '1px' : '0' );
                    } );
                    self.updatePreview();
                }

                // 36-color swatch grid (6x6) placed ABOVE the native color picker & hex box
                var $swatchGrid = el( 'div' ).css( {
                    display: 'grid',
                    gridTemplateColumns: 'repeat(12, 1fr)',
                    gap: '4px',
                    marginBottom: '8px',
                    maxWidth: '320px'
                } );

                COLOR_SWATCHES.forEach( function ( swatchHex ) {
                    var $swatchBtn = el( 'button' )
                        .attr( 'type', 'button' )
                        .attr( 'data-color', swatchHex )
                        .attr( 'title', swatchHex )
                        .attr( 'aria-label', 'Select color ' + swatchHex )
                        .css( {
                            width: '22px',
                            height: '22px',
                            padding: '0',
                            backgroundColor: swatchHex,
                            border: '1px solid #72777d',
                            borderRadius: '3px',
                            cursor: 'pointer'
                        } )
                        .on( 'click', function ( e ) {
                            e.preventDefault();
                            setSectionColor( swatchHex );
                        } );
                    $swatchGrid.append( $swatchBtn );
                } );

                // Size input in em units with clean rounding on change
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

                // Sync native color picker to hex input
                $nativeColor.on( 'input change', function () {
                    setSectionColor( $( this ).val() );
                } );

                // Sync valid hex input to native color picker & swatch highlight
                hexInput.on( 'change', function ( val ) {
                    if ( /^#[0-9A-Fa-f]{6}$/.test( val ) ) {
                        var upper = val.toUpperCase();
                        $nativeColor.val( upper );
                        $swatchGrid.find( 'button' ).each( function () {
                            var $btn = $( this );
                            var isMatch = $btn.attr( 'data-color' ) === upper;
                            $btn.css( 'outline', isMatch ? '2px solid #3366cc' : 'none' );
                            $btn.css( 'outline-offset', isMatch ? '1px' : '0' );
                        } );
                    }
                    self.updatePreview();
                } );

                // Guard against IEEE 754 floating-point drift (e.g., 1.7000000000000002)
                // when clicking OOUI's +/- step buttons.
                sizeInput.on( 'change', function ( val ) {
                    var rounded = cleanSize( val, 1.25 );
                    if ( String( val ) !== String( rounded ) ) {
                        sizeInput.setValue( rounded );
                        return;
                    }
                    self.updatePreview();
                } );

                weightDropdown.on( 'change', function () {
                    self.updatePreview();
                } );

                // Arrange color picker + hex text box side-by-side underneath the swatch grid
                var $colorCustomRow = el( 'div' ).css( {
                    display: 'flex',
                    gap: '8px',
                    alignItems: 'center'
                } ).append( $nativeColor, hexInput.$element );

                var $colorContainer = el( 'div' ).append( $swatchGrid, $colorCustomRow );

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
                        new OO.ui.Widget( { content: [ $colorContainer ] } ),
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
                    setColor: setSectionColor,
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

            // Initialize swatch highlights and render initial preview state.
            this.unreadControls.setColor( current.unreadColor );
            this.readControls.setColor( current.readColor );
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
            this.unreadControls.symbolInput.setValue( cfg.unreadSymbol );
            this.unreadControls.setColor( cfg.unreadColor );
            this.unreadControls.sizeInput.setValue( cleanSize( cfg.unreadSize, DEFAULT_CONFIG.unreadSize ) );
            this.unreadControls.weightDropdown.setValue( cfg.unreadWeight );

            this.readControls.symbolInput.setValue( cfg.readSymbol );
            this.readControls.setColor( cfg.readColor );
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

            // Update preview container theme colors (dark vs. light mode simulation)
            this.$previewBox.css( {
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

        // --- 3. INJECT TRIGGER LINK INTO WATCHLIST HEADER / ACTION BAR ---
        $( function () {
            var $triggerLink = el( 'a' )
                .attr( 'href', '#' )
                .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
                .text( 'Customize indicators' )
                .on( 'click', function ( e ) {
                    e.preventDefault();
                    openIndicatorDialog();
                } );

            // Primary placement: Watchlist top action links (next to "Edit your watchlist" / "Mark all pages as read")
            var $toolLinks = $( '.mw-watchlist-toollinks' );
            if ( $toolLinks.length ) {
                $toolLinks.first().append( ' | ', $triggerLink );
            } else {
                // Secondary placement: RCFilters watchlist details header or #contentSub
                var $headerContainer = $( '.mw-rcfilters-ui-watchlistTopSectionWidget-watchlistDetails, #contentSub' ).first();
                if ( $headerContainer.length ) {
                    $headerContainer.append(
                        el( 'span' ).css( 'margin-left', '10px' ).append( '(', $triggerLink, ')' )
                    );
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
