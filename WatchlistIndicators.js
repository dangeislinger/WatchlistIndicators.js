(function () {
    'use strict';

    if (mw.config.get('wgCanonicalSpecialPageName') !== 'Watchlist') {
        return;
    }

    var OPTION_KEY = 'userjs-watchlist-indicators';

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
        '#FFFFFF', '#EAECF0', '#C8CCD1', '#A2A9B1', '#72777D', '#54595D', '#202122', '#000000', '#FFEBEE', '#FFCDD2', '#EF5350', '#D32F2F',
        '#FFE600', '#FFD700', '#FFF176', '#FBC02D', '#FF9800', '#F57C00', '#E65100', '#8D6E63', '#E8F5E9', '#A5D6A7', '#4E8C62', '#2E7D32',
        '#00E676', '#00BFA5', '#00BCD4', '#0097A7', '#E3F2FD', '#90CAF9', '#42A5F5', '#1E88E5', '#3366CC', '#5C6BC0', '#AB47BC', '#EC407A'
    ];

    function el(tagName) {
        return $(document.createElement(tagName));
    }

    function detectPreferredTheme() {
        var htmlEl = document.documentElement;
        if (htmlEl.classList.contains('skin-theme-clientpref-night') || htmlEl.classList.contains('client-darkmode')) {
            return 'dark';
        }
        if (htmlEl.classList.contains('skin-theme-clientpref-day')) {
            return 'light';
        }
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            return 'dark';
        }
        return 'light';
    }

    function cleanSize(val, fallback) {
        var n = parseFloat(val);
        if (isNaN(n)) {
            return fallback;
        }
        return Math.round(n * 100) / 100;
    }

    function getSavedConfig() {
        var raw = mw.user.options.get(OPTION_KEY);
        if (!raw) {
            return $.extend({}, DEFAULT_CONFIG);
        }
        try {
            var parsed = JSON.parse(raw);
            return $.extend({}, DEFAULT_CONFIG, parsed);
        } catch (e) {
            return $.extend({}, DEFAULT_CONFIG);
        }
    }

    function escapeCssContent(str) {
        return String(str || '')
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"')
            .replace(/\n/g, '');
    }

    function sanitizeColor(color, fallback) {
        return /^#[0-9A-Fa-f]{6}$/.test(color) ? color.toUpperCase() : fallback;
    }

    function hexToRgb(hex) {
        var clean = sanitizeColor(hex, '#FFFFFF').slice(1);
        var num = parseInt(clean, 16);
        return {
            r: (num >> 16) & 255,
            g: (num >> 8) & 255,
            b: num & 255
        };
    }

    function rgbToHex(r, g, b) {
        var clamp = function (v) {
            var n = Math.max(0, Math.min(255, Math.round(Number(v) || 0)));
            return ('0' + n.toString(16)).slice(-2).toUpperCase();
        };
        return '#' + clamp(r) + clamp(g) + clamp(b);
    }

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

    function applyStylesToWatchlist(config) {
        var unreadSym = escapeCssContent(config.unreadSymbol);
        var readSym = escapeCssContent(config.readSymbol);
        var unreadColor = sanitizeColor(config.unreadColor, DEFAULT_CONFIG.unreadColor);
        var readColor = sanitizeColor(config.readColor, DEFAULT_CONFIG.readColor);
        var unreadSize = cleanSize(config.unreadSize, DEFAULT_CONFIG.unreadSize);
        var readSize = cleanSize(config.readSize, DEFAULT_CONFIG.readSize);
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
        ].join('\n');

        var $styleTag = $('#wl-indicators-style');
        if (!$styleTag.length) {
            $styleTag = el('style').attr('id', 'wl-indicators-style').appendTo('head');
        }
        $styleTag.text(css);
    }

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
            '    outline: none;',
            '    cursor: pointer;',
            '    margin: 0;',
            '}',
            '.wl-hue-slider::-webkit-slider-thumb {',
            '    -webkit-appearance: none;',
            '    appearance: none;',
            '    width: 10px;',
            '    height: 16px;',
            '    border-radius: 2px;',
            '    background: #ffffff;',
            '    border: 1px solid #202122;',
            '    box-shadow: 0 0 2px rgba(0, 0, 0, 0.5);',
            '    cursor: pointer;',
            '}',
            '.wl-hue-slider::-moz-range-thumb {',
            '    width: 10px;',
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

    applyStylesToWatchlist(getSavedConfig());

    mw.loader.using([
        'mediawiki.api',
        'mediawiki.util',
        'oojs-ui-core',
        'oojs-ui-widgets',
        'oojs-ui-windows'
    ]).then(function () {
        injectDialogHelperCss();
        var activePopover = null;

        function closeActivePopover() {
            if (activePopover) {
                activePopover.hide();
                activePopover = null;
            }
        }

        $(document).on('mousedown.wlColorPopover', function (e) {
            if (activePopover && !$(e.target).closest('.wl-color-picker-wrap').length) {
                closeActivePopover();
            }
        });

        function createColorControl(initialHex, openUpward, onChange) {
            var currentHex = sanitizeColor(initialHex, '#FFFFFF');
            var hsv = hexToHsv(currentHex);
            if (hsv.s === 0) {
                hsv.h = 48;
            }

            var $wrap = el('div').addClass('wl-color-picker-wrap').css({
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px'
            });

            var $swatchBtn = el('button').attr('type', 'button').css({
                width: '32px',
                height: '28px',
                borderRadius: '3px',
                border: '1px solid var(--border-color-base, #72777d)',
                backgroundColor: currentHex,
                cursor: 'pointer',
                padding: '0'
            });

            var $hexLabel = el('span').css({
                fontFamily: 'monospace',
                fontSize: '0.9em',
                minWidth: '64px',
                color: 'var(--color-base, inherit)'
            }).text(currentHex);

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

            if (openUpward) {
                $popover.css('bottom', '34px');
            } else {
                $popover.css('top', '34px');
            }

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
                    setColor(hex, true);
                });
                swatchEls.push({ hex: hex, $el: $cell });
                $grid.append($cell);
            });

            var $svBox = el('div').css({
                position: 'relative',
                width: '100%',
                height: '88px',
                borderRadius: '3px',
                border: '1px solid var(--border-color-base, #a2a9b1)',
                marginBottom: '8px',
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

            var $sliderRow = el('div').css({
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
                    hsv.h = parseFloat($(this).val()) || 0;
                    if (hsv.s === 0) {
                        hsv.s = 1;
                    }
                    if (hsv.v === 0) {
                        hsv.v = 1;
                    }
                    setColor(hsvToHex(hsv.h, hsv.s, hsv.v), false);
                });

            $sliderRow.append($hueSlider);

            if (typeof window.EyeDropper === 'function') {
                var $eyeDropperBtn = el('button')
                    .attr('type', 'button')
                    .attr('title', 'Pick color from screen')
                    .css({
                        flexShrink: '0',
                        padding: '2px 6px',
                        border: '1px solid var(--border-color-base, #a2a9b1)',
                        borderRadius: '2px',
                        backgroundColor: 'var(--background-color-interactive, #f8f9fa)',
                        color: 'var(--color-base, #202122)',
                        cursor: 'pointer',
                        fontSize: '0.85em',
                        lineHeight: '1.2'
                    })
                    .text('💧')
                    .on('click', function (e) {
                        e.stopPropagation();
                        var dropper = new window.EyeDropper();
                        dropper.open().then(function (result) {
                            if (result && result.sRGBHex) {
                                setColor(result.sRGBHex.toUpperCase(), true);
                            }
                        }).catch(function () {});
                    });
                $sliderRow.append($eyeDropperBtn);
            }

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

            hexField.$inp.on('change input', function () {
                var val = $(this).val().trim();
                if (val.charAt(0) !== '#') {
                    val = '#' + val;
                }
                if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
                    setColor(val.toUpperCase(), true);
                }
            });

            function handleRgbChange() {
                var hex = rgbToHex(rField.$inp.val(), gField.$inp.val(), bField.$inp.val());
                setColor(hex, true);
            }

            rField.$inp.on('change', handleRgbChange);
            gField.$inp.on('change', handleRgbChange);
            bField.$inp.on('change', handleRgbChange);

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
                    item.$el.css('outline', item.hex === currentHex ? '2px solid var(--color-progressive, #3366cc)' : 'none');
                });
            }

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

            $swatchBtn.on('click', function (e) {
                e.stopPropagation();
                var isVisible = $popover.is(':visible');
                closeActivePopover();
                if (!isVisible) {
                    $popover.show();
                    activePopover = $popover;
                }
            });

            $popover.append($popHeader, $grid, $svBox, $sliderRow, $inputsRow);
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

        function WatchlistIndicatorDialog(config) {
            WatchlistIndicatorDialog.super.call(this, config);
        }
        OO.inheritClass(WatchlistIndicatorDialog, OO.ui.ProcessDialog);

        WatchlistIndicatorDialog.static.name = 'watchlistIndicatorDialog';
        WatchlistIndicatorDialog.static.title = 'Customize Watchlist Indicators';
        WatchlistIndicatorDialog.static.actions = [];

        WatchlistIndicatorDialog.prototype.initialize = function () {
            WatchlistIndicatorDialog.super.prototype.initialize.apply(this, arguments);

            var self = this;
            var current = getSavedConfig();
            var metrics = getWatchlistFontMetrics();

            this.panel = new OO.ui.PanelLayout({
                padded: true,
                expanded: false
            });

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
                    maxLength: 4,
                    placeholder: 'Symbol or emoji'
                });

                var colorCtrl = createColorControl(initial.color, openColorUpward, function () {
                    self.updatePreview();
                });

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

                dropdown.on('change', function (val) {
                    if (val !== 'CUSTOM') {
                        symbolInput.setValue(val);
                    }
                    self.updatePreview();
                });

                symbolInput.on('change', function (val) {
                    var matched = SYMBOL_PRESETS.some(function (item) {
                        return item.data !== 'CUSTOM' && item.data === val;
                    });
                    dropdown.setValue(matched ? val : 'CUSTOM');
                    self.updatePreview();
                });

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

            var $previewTitleWrap = el('span').append(
                el('strong').text('Live Preview'),
                el('span').css('white-space', 'pre').text('   (Watchlist updates after saving)')
            );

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

            var $footerBar = el('div').addClass('wl-footer-bar').css({
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0',
                margin: '0',
                borderTop: '1px solid var(--border-color-base, #c8ccd1)',
                backgroundColor: 'var(--background-color-interactive-subtle, #f8f9fa)'
            });

            var resetBtn = new OO.ui.ButtonWidget({
                label: 'Reset defaults',
                flags: ['destructive']
            });
            resetBtn.on('click', function () {
                closeActivePopover();
                self.setFormValues(DEFAULT_CONFIG);
            });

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

        WatchlistIndicatorDialog.prototype.getBodyHeight = function () {
            return (this.panel.$element.outerHeight(true) || 460) + 15;
        };

        WatchlistIndicatorDialog.prototype.getFormValues = function () {
            return {
                unreadSymbol: this.unreadControls.symbolInput.getValue() || DEFAULT_CONFIG.unreadSymbol,
                unreadColor: this.unreadControls.colorCtrl.getValue(),
                unreadSize: cleanSize(this.unreadControls.sizeInput.getValue(), DEFAULT_CONFIG.unreadSize),
                unreadWeight: this.unreadControls.weightDropdown.getValue(),
                readSymbol: this.readControls.symbolInput.getValue() || DEFAULT_CONFIG.readSymbol,
                readColor: this.readControls.colorCtrl.getValue(),
                readSize: cleanSize(this.readControls.sizeInput.getValue(), DEFAULT_CONFIG.readSize),
                readWeight: this.readControls.weightDropdown.getValue()
            };
        };

        WatchlistIndicatorDialog.prototype.setFormValues = function (cfg) {
            if (!this.unreadControls || !this.readControls) {
                return;
            }
            this.unreadControls.symbolInput.setValue(cfg.unreadSymbol);
            this.unreadControls.colorCtrl.setValue(cfg.unreadColor);
            this.unreadControls.sizeInput.setValue(cleanSize(cfg.unreadSize, DEFAULT_CONFIG.unreadSize));
            this.unreadControls.weightDropdown.setValue(cfg.unreadWeight);

            this.readControls.symbolInput.setValue(cfg.readSymbol);
            this.readControls.colorCtrl.setValue(cfg.readColor);
            this.readControls.sizeInput.setValue(cleanSize(cfg.readSize, DEFAULT_CONFIG.readSize));
            this.readControls.weightDropdown.setValue(cfg.readWeight);

            this.updatePreview();
        };

        WatchlistIndicatorDialog.prototype.updatePreview = function () {
            if (!this.$previewBox) {
                return;
            }
            var draft = this.getFormValues();
            var isDark = this.previewTheme === 'dark';

            this.$previewBox.css({
                backgroundColor: isDark ? '#101418' : '#ffffff',
                color: isDark ? '#eaecf0' : '#202122',
                borderColor: isDark ? '#54595d' : '#a2a9b1'
            });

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

            this.$previewUnreadSym
                .text(draft.unreadSymbol)
                .css({
                    color: draft.unreadColor,
                    fontWeight: draft.unreadWeight,
                    fontSize: draft.unreadSize + 'em'
                });

            this.$previewReadSym
                .text(draft.readSymbol)
                .css({
                    color: draft.readColor,
                    fontWeight: draft.readWeight,
                    fontSize: draft.readSize + 'em'
                });
        };

        var windowManager = new OO.ui.WindowManager();
        $(document.body).append(windowManager.$element);

        var indicatorDialog = new WatchlistIndicatorDialog({
            size: 'medium'
        });
        windowManager.addWindows([indicatorDialog]);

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

        $(function () {
            var $clearLink = $('a[href*="Special:EditWatchlist/clear"]').first();
            var $clearLi = $clearLink.closest('li');
            var $tabList = $clearLi.parent('ul');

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
