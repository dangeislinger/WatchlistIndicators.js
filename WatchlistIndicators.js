( function () {
	'use strict';

	if ( mw.config.get( 'wgCanonicalSpecialPageName' ) !== 'Watchlist' ) {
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
		'#FFFFFF', '#EAECF0', '#C8CCD1', '#A2A9B1', '#72777D', '#54595D',
		'#202122', '#000000', '#FFEB3B', '#FFE600', '#FFD700', '#FFA500',
		'#FF6D00', '#FF3B30', '#D32F2F', '#B71C1C', '#FF4081', '#E91E63',
		'#9C27B0', '#673AB7', '#3F51B5', '#2196F3', '#3366CC', '#88A3E8',
		'#00BCD4', '#009688', '#4CAF50', '#36C96C', '#4E8C62', '#2E7D32',
		'#8BC34A', '#CDDC39', '#795548', '#A1887F', '#607D8B', '#90A4AE'
	];

	function el( tag ) {
		return $( document.createElement( tag ) );
	}

	function cleanSize( val, fallback ) {
		var num = parseFloat( val );
		if ( isNaN( num ) || num <= 0 ) {
			return fallback;
		}
		return Math.round( num * 100 ) / 100;
	}

	function sanitizeColor( color, fallback ) {
		return /^#[0-9A-Fa-f]{6}$/.test( color ) ? color.toUpperCase() : fallback;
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
		var clamp = function ( n ) {
			var v = Math.max( 0, Math.min( 255, Math.round( Number( n ) || 0 ) ) );
			return ( v < 16 ? '0' : '' ) + v.toString( 16 ).toUpperCase();
		};
		return '#' + clamp( r ) + clamp( g ) + clamp( b );
	}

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

	function hsvToHex( h, s, v ) {
		var c = v * s;
		var x = c * ( 1 - Math.abs( ( ( h / 60 ) % 2 ) - 1 ) );
		var m = v - c;
		var r = 0, g = 0, b = 0;

		if ( h >= 0 && h < 60 ) { r = c; g = x; b = 0; }
		else if ( h >= 60 && h < 120 ) { r = x; g = c; b = 0; }
		else if ( h >= 120 && h < 180 ) { r = 0; g = c; b = x; }
		else if ( h >= 180 && h < 240 ) { r = 0; g = x; b = c; }
		else if ( h >= 240 && h < 300 ) { r = x; g = 0; b = c; }
		else { r = c; g = 0; b = x; }

		return rgbToHex( ( r + m ) * 255, ( g + m ) * 255, ( b + m ) * 255 );
	}

	function escapeCssContent( str ) {
		return String( str || '' )
			.replace( /\/g, '\\' )
			.replace( /"/g, '\"' )
			.replace( /
/g, '' );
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
		].join( '
' );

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
				fontSize: $sample.css( 'font-size' ) || '0.875em',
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

	applyStylesToWatchlist( getSavedConfig() );

	mw.loader.using( [
		'mediawiki.api',
		'mediawiki.util',
		'oojs-ui-core',
		'oojs-ui-widgets',
		'oojs-ui-windows'
	] ).then( function () {

		var openPopovers = [];

		function closeAllPopovers() {
			openPopovers.forEach( function ( $pop ) {
				$pop.hide();
			} );
		}

		$( document ).on( 'mousedown.wlIndicatorsPopover', function ( e ) {
			if ( !$( e.target ).closest( '.wl-color-picker-wrap' ).length ) {
				closeAllPopovers();
			}
		} );

		function createColorPickerControl( initialHex, openUpward, onChange ) {
			var currentHex = sanitizeColor( initialHex, '#FFFFFF' );
			var currentHue = hexToHsv( currentHex ).h;

			var $wrap = el( 'div' ).addClass( 'wl-color-picker-wrap' ).css( {
				position: 'relative',
				display: 'inline-flex',
				alignItems: 'center',
				gap: '8px'
			} );

			var $triggerBtn = el( 'button' ).attr( 'type', 'button' ).css( {
				width: '44px',
				height: '28px',
				borderRadius: '3px',
				border: '1px solid #a2a9b1',
				backgroundColor: currentHex,
				cursor: 'pointer',
				padding: '0'
			} );

			var $hexBadge = el( 'span' ).text( currentHex ).css( {
				fontFamily: 'monospace',
				fontSize: '0.9em',
				color: 'inherit'
			} );

			var $popover = el( 'div' ).css( {
				display: 'none',
				position: 'absolute',
				left: '0',
				zIndex: '1000',
				width: '236px',
				padding: '10px',
				backgroundColor: '#ffffff',
				color: '#202122',
				border: '1px solid #a2a9b1',
				borderRadius: '4px',
				boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)'
			} );

			if ( openUpward ) {
				$popover.css( 'bottom', '34px' );
			} else {
				$popover.css( 'top', '34px' );
			}

			openPopovers.push( $popover );

			var $topHeader = el( 'div' ).css( {
				display: 'flex',
				justifyContent: 'space-between',
				alignItems: 'center',
				marginBottom: '6px',
				lineHeight: '1.2'
			} );

			var $quickLabel = el( 'span' ).text( 'Quick colors' ).css( {
				fontSize: '0.8em',
				fontWeight: 'bold',
				color: '#54595d'
			} );

			var $doneBtn = el( 'button' ).attr( 'type', 'button' ).text( 'Done' ).css( {
				fontSize: '0.78em',
				fontWeight: 'bold',
				padding: '1px 7px',
				border: '1px solid #a2a9b1',
				borderRadius: '2px',
				backgroundColor: '#f8f9fa',
				color: '#202122',
				cursor: 'pointer',
				lineHeight: '1.3'
			} );

			$doneBtn.on( 'click', function ( e ) {
				e.stopPropagation();
				$popover.hide();
			} );

			$topHeader.append( $quickLabel, $doneBtn );

			var $swatchGrid = el( 'div' ).css( {
				display: 'grid',
				gridTemplateColumns: 'repeat(12, 1fr)',
				gap: '3px',
				marginBottom: '8px'
			} );

			var swatchButtons = [];

			var $svBox = el( 'div' ).css( {
				position: 'relative',
				width: '100%',
				height: '92px',
				borderRadius: '3px',
				border: '1px solid #a2a9b1',
				marginBottom: '8px',
				cursor: 'crosshair',
				backgroundColor: hsvToHex( currentHue, 1, 1 )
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

			var $svCursor = el( 'div' ).css( {
				position: 'absolute',
				width: '10px',
				height: '10px',
				borderRadius: '50%',
				border: '2px solid #ffffff',
				boxShadow: '0 0 2px #000000',
				transform: 'translate(-5px, -5px)',
				pointerEvents: 'none'
			} );

			$svBox.append( $whiteGrad, $blackGrad, $svCursor );

			var $inputsRow = el( 'div' ).css( {
				display: 'grid',
				gridTemplateColumns: '2fr 1fr 1fr 1fr',
				gap: '4px'
			} );

			function makeMiniInput( labelText, maxLen ) {
				var $col = el( 'div' ).css( {
					display: 'flex',
					flexDirection: 'column',
					fontSize: '0.72em',
					color: '#54595d'
				} );
				var $lbl = el( 'span' ).text( labelText ).css( 'margin-bottom', '2px' );
				var $inp = el( 'input' ).attr( { type: 'text', maxLength: maxLen } ).css( {
					width: '100%',
					boxSizing: 'border-box',
					padding: '2px 4px',
					fontSize: '1.05em',
					fontFamily: 'monospace',
					border: '1px solid #a2a9b1',
					borderRadius: '2px',
					backgroundColor: '#ffffff',
					color: '#202122'
				} );
				$col.append( $lbl, $inp );
				return { col: $col, input: $inp };
			}

			var hexField = makeMiniInput( 'HEX', 7 );
			var rField = makeMiniInput( 'R', 3 );
			var gField = makeMiniInput( 'G', 3 );
			var bField = makeMiniInput( 'B', 3 );

			$inputsRow.append( hexField.col, rField.col, gField.col, bField.col );

			function syncUI( hex, updateHue, notify ) {
				currentHex = sanitizeColor( hex, currentHex );
				var hsv = hexToHsv( currentHex );
				if ( updateHue && hsv.s > 0.01 ) {
					currentHue = hsv.h;
				}
				var rgb = hexToRgb( currentHex );

				$triggerBtn.css( 'backgroundColor', currentHex );
				$hexBadge.text( currentHex );
				$svBox.css( 'backgroundColor', hsvToHex( currentHue, 1, 1 ) );
				$svCursor.css( {
					left: ( hsv.s * 100 ) + '%',
					top: ( ( 1 - hsv.v ) * 100 ) + '%'
				} );

				hexField.input.val( currentHex );
				rField.input.val( rgb.r );
				gField.input.val( rgb.g );
				bField.input.val( rgb.b );

				swatchButtons.forEach( function ( item ) {
					item.btn.css( 'outline', item.hex === currentHex ? '2px solid #3366cc' : 'none' );
				} );

				if ( notify && typeof onChange === 'function' ) {
					onChange( currentHex );
				}
			}

			COLOR_SWATCHES.forEach( function ( hex ) {
				var $sw = el( 'button' ).attr( { type: 'button', title: hex } ).css( {
					width: '100%',
					height: '13px',
					padding: '0',
					border: '1px solid #a2a9b1',
					borderRadius: '2px',
					backgroundColor: hex,
					cursor: 'pointer'
				} );
				$sw.on( 'click', function ( e ) {
					e.stopPropagation();
					syncUI( hex, true, true );
				} );
				swatchButtons.push( { hex: hex, btn: $sw } );
				$swatchGrid.append( $sw );
			} );

			function handleSvPointer( e ) {
				var rect = $svBox[ 0 ].getBoundingClientRect();
				var x = Math.max( 0, Math.min( rect.width, e.clientX - rect.left ) );
				var y = Math.max( 0, Math.min( rect.height, e.clientY - rect.top ) );
				var s = x / rect.width;
				var v = 1 - ( y / rect.height );
				syncUI( hsvToHex( currentHue, s, v ), false, true );
			}

			$svBox.on( 'mousedown', function ( e ) {
				e.preventDefault();
				handleSvPointer( e );
				$( document ).on( 'mousemove.wlSvDrag', handleSvPointer );
				$( document ).one( 'mouseup.wlSvDrag', function () {
					$( document ).off( 'mousemove.wlSvDrag' );
				} );
			} );

			hexField.input.on( 'change input', function () {
				var val = $( this ).val().trim();
				if ( val && val[ 0 ] !== '#' ) {
					val = '#' + val;
				}
				if ( /^#[0-9A-Fa-f]{6}$/.test( val ) ) {
					syncUI( val, true, true );
				}
			} );

			function onRgbInput() {
				var hex = rgbToHex( rField.input.val(), gField.input.val(), bField.input.val() );
				syncUI( hex, true, true );
			}
			rField.input.on( 'change input', onRgbInput );
			gField.input.on( 'change input', onRgbInput );
			bField.input.on( 'change input', onRgbInput );

			$triggerBtn.on( 'click', function ( e ) {
				e.stopPropagation();
				var wasVisible = $popover.is( ':visible' );
				closeAllPopovers();
				if ( !wasVisible ) {
					$popover.show();
				}
			} );

			$popover.on( 'mousedown click', function ( e ) {
				e.stopPropagation();
			} );

			$popover.append( $topHeader, $swatchGrid, $svBox, $inputsRow );
			$wrap.append( $triggerBtn, $hexBadge, $popover );

			syncUI( currentHex, true, false );

			return {
				$element: $wrap,
				getValue: function () {
					return currentHex;
				},
				setValue: function ( hex ) {
					syncUI( hex, true, false );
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
			return 515;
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

			function createSectionControls( prefix, initial, openColorUpward ) {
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

				var colorControl = createColorPickerControl(
					initial.color,
					openColorUpward,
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
					minWidth: '150px',
					maxWidth: 'none'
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
					var fixed = cleanSize( val, 1.0 );
					if ( String( fixed ) !== String( val ) && val !== '' ) {
						sizeInput.setValue( fixed );
					}
					self.updatePreview();
				} );

				weightDropdown.on( 'change', function () {
					self.updatePreview();
				} );

				var $sizeWeightRow = el( 'div' ).css( {
					display: 'flex',
					alignItems: 'center',
					gap: '8px',
					width: '100%'
				} ).append(
					sizeInput.$element,
					el( 'span' ).text( 'Weight' ).css( {
						fontSize: '0.92em',
						whiteSpace: 'nowrap',
						marginLeft: '4px'
					} ),
					weightDropdown.$element
				);

				var fieldset = new OO.ui.FieldsetLayout( {
					label: prefix === 'unread'
						? 'Unread Changes (Edited since last visit)'
						: 'Already Read (No new edits)'
				} );

				fieldset.addItems( [
					new OO.ui.FieldLayout( dropdown, { label: 'Symbol preset', align: 'left' } ),
					new OO.ui.FieldLayout( symbolInput, { label: 'Custom symbol', align: 'left' } ),
					new OO.ui.FieldLayout(
						new OO.ui.Widget( { content: [ colorControl.$element ] } ),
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
					colorControl: colorControl,
					sizeInput: sizeInput,
					weightDropdown: weightDropdown
				};
			}

			this.unreadControls = createSectionControls( 'unread', {
				symbol: current.unreadSymbol,
				color: current.unreadColor,
				size: current.unreadSize,
				weight: current.unreadWeight
			}, false );

			this.readControls = createSectionControls( 'read', {
				symbol: current.readSymbol,
				color: current.readColor,
				size: current.readSize,
				weight: current.readWeight
			}, true );

			this.previewTheme = 'dark';

			this.$previewBox = el( 'div' ).css( {
				padding: '10px 12px',
				borderRadius: '6px',
				border: '1px solid #54595d',
				marginTop: '14px',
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
				el( 'span' ).text( '   (Watchlist updates after saving)' ).css( {
					fontWeight: 'normal',
					opacity: '0.85'
				} )
			);
			$previewHeader.append( $previewTitleWrap );

			this.$themeToggleBtn = el( 'button' ).attr( 'type', 'button' ).text( 'Preview on Light BG' ).css( {
				padding: '3px 9px',
				borderRadius: '3px',
				border: '1px solid #a2a9b1',
				backgroundColor: '#FFFFFF',
				color: '#000000',
				fontWeight: 'bold',
				fontSize: '0.88em',
				cursor: 'pointer'
			} );

			this.$themeToggleBtn.on( 'click', function () {
				self.previewTheme = self.previewTheme === 'dark' ? 'light' : 'dark';
				self.updatePreview();
			} );
			$previewHeader.append( this.$themeToggleBtn );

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

			this.panel.$element.append(
				this.unreadControls.fieldset.$element,
				el( 'hr' ).css( { margin: '12px 0', opacity: '0.25' } ),
				this.readControls.fieldset.$element,
				this.$previewBox
			);

			this.$body.append( this.panel.$element );

			var resetBtn = new OO.ui.ButtonWidget( {
				label: 'Reset defaults',
				flags: [ 'destructive' ]
			} );
			resetBtn.on( 'click', function () {
				closeAllPopovers();
				self.setFormValues( DEFAULT_CONFIG );
			} );

			var $cancelLink = el( 'a' )
				.attr( 'href', '#' )
				.text( 'Cancel' )
				.css( {
					marginRight: '14px',
					fontWeight: 'bold',
					textDecoration: 'none',
					cursor: 'pointer'
				} )
				.on( 'click', function ( e ) {
					e.preventDefault();
					closeAllPopovers();
					self.close();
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
					mw.notify( 'Failed to save Watchlist indicator settings.', { type: 'error' } );
					saveBtn.setDisabled( false );
				} );
			} );

			var $footerBar = el( 'div' ).css( {
				display: 'flex',
				justifyContent: 'space-between',
				alignItems: 'center',
				padding: '10px 16px',
				borderTop: '1px solid #c8ccd1',
				backgroundColor: 'inherit'
			} );

			var $rightGroup = el( 'div' ).css( {
				display: 'flex',
				alignItems: 'center'
			} ).append( $cancelLink, saveBtn.$element );

			$footerBar.append( resetBtn.$element, $rightGroup );
			this.$foot.append( $footerBar );

			this.updatePreview();
		};

		WatchlistIndicatorDialog.prototype.getFormValues = function () {
			return {
				unreadSymbol: this.unreadControls.symbolInput.getValue() || DEFAULT_CONFIG.unreadSymbol,
				unreadColor: this.unreadControls.colorControl.getValue(),
				unreadSize: cleanSize( this.unreadControls.sizeInput.getValue(), DEFAULT_CONFIG.unreadSize ),
				unreadWeight: this.unreadControls.weightDropdown.getValue(),
				readSymbol: this.readControls.symbolInput.getValue() || DEFAULT_CONFIG.readSymbol,
				readColor: this.readControls.colorControl.getValue(),
				readSize: cleanSize( this.readControls.sizeInput.getValue(), DEFAULT_CONFIG.readSize ),
				readWeight: this.readControls.weightDropdown.getValue()
			};
		};

		WatchlistIndicatorDialog.prototype.setFormValues = function ( cfg ) {
			if ( !this.unreadControls || !this.readControls ) {
				return;
			}
			this.unreadControls.symbolInput.setValue( cfg.unreadSymbol );
			this.unreadControls.colorControl.setValue( cfg.unreadColor );
			this.unreadControls.sizeInput.setValue( cleanSize( cfg.unreadSize, DEFAULT_CONFIG.unreadSize ) );
			this.unreadControls.weightDropdown.setValue( cfg.unreadWeight );

			this.readControls.symbolInput.setValue( cfg.readSymbol );
			this.readControls.colorControl.setValue( cfg.readColor );
			this.readControls.sizeInput.setValue( cleanSize( cfg.readSize, DEFAULT_CONFIG.readSize ) );
			this.readControls.weightDropdown.setValue( cfg.readWeight );

			this.updatePreview();
		};

		WatchlistIndicatorDialog.prototype.updatePreview = function () {
			if ( !this.$previewBox ) {
				return;
			}
			var draft = this.getFormValues();
			var isDark = this.previewTheme === 'dark';

			this.$previewBox.css( {
				backgroundColor: isDark ? '#101418' : '#ffffff',
				color: isDark ? '#eaecf0' : '#202122',
				borderColor: isDark ? '#54595d' : '#a2a9b1'
			} );

			if ( isDark ) {
				this.$themeToggleBtn.text( 'Preview on Light BG' ).css( {
					backgroundColor: '#FFFFFF',
					color: '#000000',
					borderColor: '#a2a9b1'
				} );
			} else {
				this.$themeToggleBtn.text( 'Preview on Dark BG' ).css( {
					backgroundColor: '#000000',
					color: '#FFFFFF',
					borderColor: '#202122'
				} );
			}

			var linkColor = isDark ? '#88a3e8' : '#3366cc';
			this.$previewUnreadTitle.css( { color: linkColor, fontWeight: 'normal' } );
			this.$previewReadTitle.css( { color: linkColor, fontWeight: 'normal' } );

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
			closeAllPopovers();
			var instance = windowManager.openWindow( indicatorDialog );
			instance.opening.then( function () {
				indicatorDialog.setFormValues( getSavedConfig() );
			} );
		}

		$( function () {
			var $clearLink = $( 'a[href*="Special:EditWatchlist/clear"]' ).first();
			var $tabLi = $clearLink.closest( 'li' );

			if ( $tabLi.length && $tabLi.parent( 'ul' ).length ) {
				var $newLi = $tabLi.clone( false );
				$newLi.removeClass( 'selected active' ).attr( 'id', 'ca-wl-indicators' );
				var $newAnchor = $newLi.find( 'a' ).first();
				$newAnchor
					.attr( 'href', '#' )
					.attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' );

				var $innerSpan = $newAnchor.find( 'span' ).first();
				if ( $innerSpan.length ) {
					$innerSpan.text( 'Customize indicators' );
				} else {
					$newAnchor.text( 'Customize indicators' );
				}

				$newAnchor.on( 'click', function ( e ) {
					e.preventDefault();
					openIndicatorDialog();
				} );

				$tabLi.parent( 'ul' ).append( $newLi );
			} else {
				var $triggerLink = el( 'a' )
					.attr( 'href', '#' )
					.attr( 'title', 'Customize read/unread watchlist symbols, colors, and sizes' )
					.text( 'Customize indicators' )
					.on( 'click', function ( e ) {
						e.preventDefault();
						openIndicatorDialog();
					} );

				var $toolLinks = $( '.mw-watchlist-toollinks' );
				if ( $toolLinks.length ) {
					var $ul = $toolLinks.find( 'ul' ).first();
					if ( $ul.length ) {
						$ul.append( el( 'li' ).append( $triggerLink ) );
					} else {
						$toolLinks.first().append( $triggerLink );
					}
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
