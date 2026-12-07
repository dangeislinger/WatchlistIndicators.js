/**
 * WatchlistIndicators.js
 * ----------------------
 * Customizes the read/unread indicators (.mw-rcfilters-ui-highlights-color-none)
 * on Wikipedia's modern Watchlist (RCFilters) via a clean OOUI settings dialog.
 *
 * Installation:
 * Add the following line to your Special:MyPage/common.js:
 *   importScript( 'User:YourUsername/WatchlistIndicators.js' );
 */

( function () {
    'use strict';

    // Run only when viewing Special:Watchlist
    if ( mw.config.get( 'wgCanonicalSpecialPageName' ) !== 'Watchlist' ) {
        return;
    }

    // MediaWiki custom user option key (must start with 'userjs-')
    var OPTION_KEY = 'userjs-watchlist-indicators';

    // Default settings (small bright yellow hollow triangle for unread, muted green filled triangle for read)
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

    // Preset symbols for the dropdown selectors
    var SYMBOL_PRESETS = [
        { data: '▵', label: '▵  Small hollow triangle' },
        { data: '▴', label: '▴  Small filled triangle' },
        { data: '△', label: '△  Large hollow triangle' },
        { data: '▲', label: '▲  Large filled triangle' },
        { data: '●', label: '●  Filled circle' },
        { data: '○', label: '○  Hollow circle' },
        { data: '◆', label: '◆  Filled diamond' },
        { data: '◇', label: '◇  Hollow diamond' },
        { data: '★', label: '★  Filled star' },
        { data: '☆', label: '☆  Hollow star' },
        { data: '✓', label: '✓  Checkmark' },
        { data: 'CUSTOM', label: 'Custom character / emoji...' }
    ];

    // Load saved settings from user preferences and merge with defaults
    function getSavedConfig() {
        var raw = mw.user.options.get( OPTION_KEY );
        if ( !raw ) {
            return $.extend( {}, DEFAULT_CONFIG );
        }
        try {
            return $.extend( {}, DEFAULT_CONFIG, JSON.parse( raw ) );
        } catch ( e ) {
            return $.extend( {}, DEFAULT_CONFIG );
        }
    }

    // Escape quotes and backslashes so user symbols cannot break CSS strings
    function escapeCss( str ) {
        return String( str || '' )
            .replace( /\\/g, '\\\\' )
            .replace( /"/g, '\\"' )
            .replace( /\n/g, '' );
    }

    // Validate 6-digit hex color strings
    function sanitizeColor( color, fallback ) {
        return /^#[0-9A-Fa-f]{6}$/.test( color ) ? color : fallback;
    }

    // Inject or update the Watchlist CSS tag (called on load and ONLY after Save)
    function applyStylesToWatchlist( config ) {
        var unreadSym = escapeCss( config.unreadSymbol );
        var readSym = escapeCss( config.readSymbol );
        var unreadColor = sanitizeColor( config.unreadColor, DEFAULT_CONFIG.unreadColor );
        var readColor = sanitizeColor( config.readColor, DEFAULT_CONFIG.readColor );
        var unreadSize = parseFloat( config.unreadSize ) || DEFAULT_CONFIG.unreadSize;
        var readSize = parseFloat( config.readSize ) || DEFAULT_CONFIG.readSize;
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

        var $style = $( '#wl-indicators-style' );
        if ( !$style.length ) {
            $style = $( '<style id="wl-indicators-style"></style>' ).appendTo( 'head' );
        }
        $style.text( css );
    }

    // Apply saved settings immediately on page load
    applyStylesToWatchlist( getSavedConfig() );

    // Load MediaWiki API, utilities, and OOUI dialog modules
    mw.loader.using( [
        'mediawiki.api',
        'mediawiki.util',
        'oojs-ui-core',
        'oojs-ui-widgets',
        'oojs-ui-windows'
    ] ).then( function () {

        function WatchlistIndicatorDialog( config ) {
            WatchlistIndicatorDialog.super.call( this, config );
        }
        OO.inheritClass( WatchlistIndicatorDialog, OO.ui.ProcessDialog );

        WatchlistIndicatorDialog.static.name = 'watchlistIndicatorDialog';
        WatchlistIndicatorDialog.static.title = 'Customize Watchlist Indicators';
        WatchlistIndicatorDialog.static.actions = [
            { action: 'save', label: 'Save', flags: [ 'primary', 'progressive' ] },
            { action: 'reset', label: 'Reset defaults', flags: [ 'destructive' ] },
            { label: 'Cancel', flags: [ 'safe', 'close' ] }
        ];

        WatchlistIndicatorDialog.prototype.initialize = function () {
            WatchlistIndicatorDialog.super.prototype.initialize.apply( this, arguments );

            var self = this;
            var current = getSavedConfig();

            this.panel = new OO.ui.PanelLayout( { padded: true, expanded: false } );
            this.previewTheme = 'dark';

            // Isolated live preview box inside the dialog
            this.$previewBox = $( '<div>' ).css( {
                padding: '12px 14px',
                borderRadius: '6px',
                border: '1px solid #54595d',
                marginBottom: '16px',
                fontFamily: 'sans-serif',
                fontSize: '0.875em',
                lineHeight: '1.6'
            } );

            var $previewHeader = $( '<div>' ).css( {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '8px',
                fontSize: '0.85em'
            } ).append( $( '<strong>' ).text( 'Live Preview (Watchlist updates after saving)' ) );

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

            // Unread sample row
            this.$previewUnreadSym = $( '<span>' ).css( {
                display: 'inline-block',
                width: '1.4em',
                textAlign: 'center',
                marginRight: '4px'
            } );
            this.$previewUnreadTitle = $( '<span>' ).css( 'font-weight', 'bold' ).text( 'Example Article' );
            var $unreadRow = $( '<div>' ).append(
                this.$previewUnreadSym,
                $( '<span>' ).text( ' 21:05 ' ),
                this.$previewUnreadTitle,
                $( '<span>' ).css( 'opacity', '0.8' ).text( ' (diff | hist) . . (+42) . . EditorName' )
            );

            // Read sample row
            this.$previewReadSym = $( '<span>' ).css( {
                display: 'inline-block',
                width: '1.4em',
                textAlign: 'center',
                marginRight: '4px'
            } );
            this.$previewReadTitle = $( '<span>' ).text( 'Visited Article' );
            var $readRow = $( '<div>' ).append(
                this.$previewReadSym,
                $( '<span>' ).text( ' 19:40 ' ),
                this.$previewReadTitle,
                $( '<span>' ).css( 'opacity', '0.8' ).text( ' (diff | hist) . . (-12) . . AnotherEditor' )
            );

            this.$previewBox.append( $previewHeader, $unreadRow, $readRow );

            // Helper to build control groups for Unread and Read states
            function buildControlGroup( labelText, initial ) {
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

                var $colorPicker = $( '<input type="color">' )
                    .val( sanitizeColor( initial.color, '#ffffff' ) )
                    .css( {
                        width: '38px',
                        height: '32px',
                        padding: '0',
                        border: '1px solid #a2a9b1',
                        borderRadius: '2px',
                        cursor: 'pointer'
                    } );

                var hexInput = new OO.ui.TextInputWidget( {
                    value: initial.color,
                    maxLength: 7,
                    placeholder: '#FFE600'
                } );

                var sizeInput = new OO.ui.NumberInputWidget( {
                    value: initial.size,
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

                $colorPicker.on( 'input change', function () {
                    hexInput.setValue( $( this ).val().toUpperCase() );
                    self.updatePreview();
                } );

                hexInput.on( 'change', function ( val ) {
                    if ( /^#[0-9A-Fa-f]{6}$/.test( val ) ) {
                        $colorPicker.val( val );
                    }
                    self.updatePreview();
                } );

                sizeInput.on( 'change', function () {
                    self.updatePreview();
                } );

                weightDropdown.on( 'change', function () {
                    self.updatePreview();
                } );

                var $colorRow = $( '<div>' ).css( {
                    display: 'flex',
                    gap: '8px',
                    alignItems: 'center'
                } ).append( $colorPicker, hexInput.$element );

                var fieldset = new OO.ui.FieldsetLayout( { label: labelText } );
                fieldset.addItems( [
                    new OO.ui.FieldLayout( dropdown, { label: 'Symbol preset', align: 'left' } ),
                    new OO.ui.FieldLayout( symbolInput, { label: 'Custom symbol', align: 'left' } ),
                    new OO.ui.FieldLayout( new OO.ui.Widget( { content: [ $colorRow ] } ), { label: 'Color (Hex)', align: 'left' } ),
                    new OO.ui.FieldLayout( sizeInput, { label: 'Size (em)', align: 'left' } ),
                    new OO.ui.FieldLayout( weightDropdown, { label: 'Font weight', align: 'left' } )
                ] );

                return {
                    fieldset: fieldset,
                    symbolInput: symbolInput,
                    colorPicker: $colorPicker,
                    hexInput: hexInput,
                    sizeInput: sizeInput,
                    weightDropdown: weightDropdown
                };
            }

            this.unreadControls = buildControlGroup( 'Unread Changes (Edited since last visit)', {
                symbol: current.unreadSymbol,
                color: current.unreadColor,
                size: current.unreadSize,
                weight: current.unreadWeight
            } );

            this.readControls = buildControlGroup( 'Already Read (No new edits)', {
                symbol: current.readSymbol,
                color: current.readColor,
                size: current.readSize,
                weight: current.readWeight
            } );

            this.panel.$element.append(
                this.$previewBox,
                this.unreadControls.fieldset.$element,
                $( '<hr>' ).css( { margin: '16px 0', opacity: '0.25' } ),
                this.readControls.fieldset.$element
            );

            this.$body.append( this.panel.$element );
            this.updatePreview();
        };

        WatchlistIndicatorDialog.prototype.getFormValues = function () {
            return {
                unreadSymbol: this.unreadControls.symbolInput.getValue() || DEFAULT_CONFIG.unreadSymbol,
                unreadColor: sanitizeColor( this.unreadControls.hexInput.getValue(), DEFAULT_CONFIG.unreadColor ),
                unreadSize: parseFloat( this.unreadControls.sizeInput.getValue() ) || DEFAULT_CONFIG.unreadSize,
                unreadWeight: this.unreadControls.weightDropdown.getValue(),
                readSymbol: this.readControls.symbolInput.getValue() || DEFAULT_CONFIG.readSymbol,
                readColor: sanitizeColor( this.readControls.hexInput.getValue(), DEFAULT_CONFIG.readColor ),
                readSize: parseFloat( this.readControls.sizeInput.getValue() ) || DEFAULT_CONFIG.readSize,
                readWeight: this.readControls.weightDropdown.getValue()
            };
        };

        WatchlistIndicatorDialog.prototype.setFormValues = function ( cfg ) {
            this.unreadControls.symbolInput.setValue( cfg.unreadSymbol );
            this.unreadControls.hexInput.setValue( cfg.unreadColor );
            this.unreadControls.colorPicker.val( cfg.unreadColor );
            this.unreadControls.sizeInput.setValue( cfg.unreadSize );
            this.unreadControls.weightDropdown.setValue( cfg.unreadWeight );

            this.readControls.symbolInput.setValue( cfg.readSymbol );
            this.readControls.hexInput.setValue( cfg.readColor );
            this.readControls.colorPicker.val( cfg.readColor );
            this.readControls.sizeInput.setValue( cfg.readSize );
            this.readControls.weightDropdown.setValue( cfg.readWeight );

            this.updatePreview();
        };

        // Updates ONLY the preview box inside the dialog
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

            this.$previewUnreadSym.text( draft.unreadSymbol ).css( {
                color: draft.unreadColor,
                fontWeight: draft.unreadWeight,
                fontSize: draft.unreadSize + 'em'
            } );

            this.$previewReadSym.text( draft.readSymbol ).css( {
                color: draft.readColor,
                fontWeight: draft.readWeight,
                fontSize: draft.readSize + 'em'
            } );
        };

        // Handle Save and Reset actions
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

        // Set up OOUI WindowManager
        var windowManager = new OO.ui.WindowManager();
        $( document.body ).append( windowManager.$element );

        var indicatorDialog = new WatchlistIndicatorDialog( { size: 'medium' } );
        windowManager.addWindows( [ indicatorDialog ] );

        function openIndicatorDialog() {
            windowManager.openWindow( indicatorDialog );
            indicatorDialog.setFormValues( getSavedConfig() );
        }

        // Inject trigger link into the Watchlist header/action bar
        $( function () {
            var $triggerLink = $( '<a href="#">Customize indicators</a>' )
                .attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
                .on( 'click', function ( e ) {
                    e.preventDefault();
                    openIndicatorDialog();
                } );

            var $toolLinks = $( '.mw-watchlist-toollinks' );
            if ( $toolLinks.length ) {
                $toolLinks.first().append( ' | ', $triggerLink );
            } else {
                var $headerContainer = $( '.mw-rcfilters-ui-watchlistTopSectionWidget-watchlistDetails, #contentSub' ).first();
                if ( $headerContainer.length ) {
                    $headerContainer.append(
                        $( '<span>' ).css( 'margin-left', '10px' ).append( '(', $triggerLink, ')' )
                    );
                }
            }

            // Accessible fallback link in the Tools sidebar/menu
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
