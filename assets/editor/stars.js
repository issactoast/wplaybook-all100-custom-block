/**
 * 워플 커스텀 블록: 별점·가격 확인 날짜 단축코드 편집 (편집기 전용)
 *
 * 상품 박스의 별점은 단축코드 블록(core/shortcode)이나 문단(core/paragraph, 기본형 박스)에
 * [stars score="4.3"] 글자로, 아마존 기본형의 날짜는 [price_check] 글자로 들어 있다.
 * - 이런 단축코드가 든 블록은 편집기 본문에 공개 화면과 같은 모습(별 그림, '마지막 가격 확인: 날짜')을 보여 주고
 *   글자를 직접 고칠 수 없다. 누르면 블록이 골라진다.
 *   '판매가: <s>$16.59</s> $12.47 [stars]'처럼 가격과 섞인 문단도 같다(가격은 '가격 · 할인' 패널에서 고침).
 * - 설정 칸의 '별점' 패널에서 슬라이더·숫자로 점수를, 켜기/끄기로 '평점: 숫자' 표시를 바꾼다.
 * 글에 저장되는 내용은 지금과 같은 단축코드 글자다. score·text 값만 바꾸고 size·color 같은 다른 설정은 그대로 둔다.
 * '직접 고치기'를 누르면 원래 입력칸으로 돌아간다.
 */
( function ( wp ) {
	if ( ! wp || ! wp.hooks || ! wp.compose || ! wp.element || ! wp.components || ! wp.blockEditor || ! wp.data ) {
		return;
	}
	const el = wp.element.createElement;
	const comps = wp.components;
	const be = wp.blockEditor;
	const FIND = /\[stars(?:\s[^\]]*)?\]/i;
	const FIND_ALL = /\[stars(?:\s[^\]]*)?\]/gi;
	const PRICE = /\[price_check\s*\]/gi;
	const TEXT = [ 'core/paragraph', 'core/heading', 'kadence/advancedheading' ];
	const ATTR = /([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'\]]+))/g;
	const QUOTES = /&quot;|&#8221;|&#8243;|&#8220;|&#034;/g;

	// 블록에서 단축코드를 찾는다: { key: 'text'|'content', value, code(별점, 없으면 null), price }
	function source( name, attrs ) {
		const key = 'core/shortcode' === name ? 'text' : TEXT.indexOf( name ) >= 0 ? 'content' : null;
		if ( ! key || ! attrs ) {
			return null;
		}
		const value = attrs[ key ] == null ? '' : String( attrs[ key ] );
		const m = value.match( FIND );
		PRICE.lastIndex = 0;
		const price = PRICE.test( value );
		if ( ! m && ! price ) {
			return null;
		}
		return { key: key, value: value, code: m ? m[ 0 ].replace( QUOTES, '"' ) : null, price: price };
	}
	function isStars( text ) {
		return /^\s*\[stars(?:\s[^\]]*)?\]\s*$/i.test( String( text == null ? '' : text ) );
	}
	function parse( text ) {
		const out = {};
		const inner = String( text ).replace( QUOTES, '"' ).replace( /^\s*\[stars/i, '' ).replace( /\]\s*$/, '' );
		let m;
		ATTR.lastIndex = 0;
		while ( ( m = ATTR.exec( inner ) ) ) {
			out[ m[ 1 ].toLowerCase() ] = m[ 2 ] != null ? m[ 2 ] : m[ 3 ] != null ? m[ 3 ] : m[ 4 ];
		}
		return out;
	}
	// 단축코드 글자에서 key 값만 바꾼다(없으면 끝에 더하고, val이 null이면 뺀다)
	function setAttr( text, key, val ) {
		const s = String( text ).trim();
		const re = new RegExp( '\\s+' + key + '\\s*=\\s*(?:"[^"]*"|\'[^\']*\'|[^\\s"\'\\]]+)', 'i' );
		if ( val == null ) {
			return s.replace( re, '' );
		}
		const pair = ' ' + key + '="' + val + '"';
		return re.test( s ) ? s.replace( re, pair ) : s.replace( /\]$/, pair + ']' );
	}
	function bool( v, def ) {
		if ( v == null || v === '' ) {
			return def;
		}
		return /^(1|true|yes|on)$/i.test( String( v ).trim() );
	}
	// 공개 화면(custom_star_rating_shortcode)과 같은 값으로 읽는다
	function read( text ) {
		const a = parse( text );
		const max = Math.max( 1, parseInt( a.max || '5', 10 ) || 5 );
		let score = parseFloat( a.score == null ? '5' : a.score );
		if ( ! isFinite( score ) ) {
			score = 0;
		}
		score = Math.max( 0, Math.min( max, score ) );
		return {
			score: score,
			max: max,
			size: a.size || '20px',
			font: a.font_size || '20px',
			color: a.color || '#f59e0b',
			empty: a.empty || '#e2e8f0',
			text: bool( a.text, true ),
		};
	}

	function esc( v ) {
		return String( v ).replace( /&/g, '&amp;' ).replace( /"/g, '&quot;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' );
	}
	// 공개 화면 단축코드 출력과 같은 HTML(별 그림은 마우스가 통과해 블록이 골라지게 한다)
	function starsHTML( r ) {
		const size = esc( r.size );
		const svg = '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" xmlns="http://www.w3.org/2000/svg" style="pointer-events:none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>';
		const one = function ( c ) {
			return '<span style="color:' + esc( c ) + '; fill:currentColor; display:inline-block; line-height:0;">' + svg + '</span>';
		};
		let h = '<span class="custom-star-rating" style="display:inline-flex; align-items:center; gap:6px; vertical-align:middle; line-height:1;">';
		if ( r.text ) {
			h += '<span style="font-weight:700; font-size:' + esc( r.font ) + '; color:#111827;">평점: ' + String( r.score ) + '</span>';
		}
		h += '<span style="position:relative; display:inline-flex; width:calc(' + size + ' * ' + r.max + '); height:' + size + ';">';
		h += '<span style="position:absolute; top:0; left:0; display:flex; width:100%;">' + one( r.empty ).repeat( r.max ) + '</span>';
		h += '<span style="position:absolute; top:0; left:0; display:flex; overflow:hidden; width:' + ( r.score / r.max ) * 100 + '%;">' + one( r.color ).repeat( r.max ) + '</span>';
		return h + '</span></span>';
	}
	// [price_check]: 공개 화면처럼 글의 마지막 수정 날짜(형식 2026-12-12 14시 05분)
	function dateText( modified ) {
		const m = String( modified || '' ).match( /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/ );
		return '마지막 가격 확인: ' + ( m ? m[ 1 ] + ' ' + m[ 2 ] + '시 ' + m[ 3 ] + '분' : '저장하면 날짜가 들어갑니다' );
	}
	function previewHTML( value, modified ) {
		return String( value )
			.replace( FIND_ALL, function ( code ) {
				return starsHTML( read( code ) );
			} )
			.replace( PRICE, function () {
				return esc( dateText( modified ) );
			} );
	}

	function Preview( props ) {
		const modified = wp.data.useSelect( function ( sel ) {
			const ed = sel( 'core/editor' );
			return ed && ed.getEditedPostAttribute ? ed.getEditedPostAttribute( 'modified' ) : '';
		}, [] );
		const selectBlock = wp.data.useDispatch( 'core/block-editor' ).selectBlock;
		const blockProps = be.useBlockProps( {
			className: 'wpl-stars-preview',
			title: props.src.code ? '별점은 오른쪽 설정 칸의 \'별점\'에서 고칩니다' : undefined,
			// 어디를 눌러도 이 블록이 골라지게 한다
			onMouseDown: function () {
				if ( ! props.isSelected ) {
					selectBlock( props.clientId );
				}
			},
		} );
		blockProps.dangerouslySetInnerHTML = { __html: previewHTML( props.src.value, modified ) };
		let tag = 'div';
		if ( 'content' === props.src.key ) {
			tag = 'core/heading' === props.name ? 'h' + ( props.attributes.level || 2 ) : 'p';
		}
		return el( tag, blockProps );
	}

	function Panel( props ) {
		const src = props.src;
		const rawButton = el( 'div', { key: 'raw' },
			el( comps.Button, { variant: 'link', onClick: props.onRaw }, props.raw ? '미리보기로 돌아가기' : ( 'text' === src.key ? '단축코드 직접 고치기' : '글자 직접 고치기' ) ),
			el( 'p', { style: { fontSize: '12px', color: '#757575', margin: '6px 0 0' } },
				props.raw ? '글자를 직접 고치는 중입니다.' : '본문의 이 칸은 잠겨 있어 여기서만 고칠 수 있습니다.' )
		);
		if ( ! src.code ) {
			return el( be.InspectorControls, null,
				el( comps.PanelBody, { title: '가격 확인 날짜', initialOpen: true },
					el( 'div', { style: { display: 'grid', gap: '16px' } },
						el( 'p', { key: 'n', style: { margin: 0 } }, '글을 저장한 날짜·시간이 자동으로 들어갑니다.' ),
						rawButton
					)
				)
			);
		}
		const text = src.code;
		const r = read( text );
		const set = function ( next ) {
			const o = {};
			o[ src.key ] = src.value.replace( FIND, function () {
				return next;
			} );
			props.setAttributes( o );
		};
		return el( be.InspectorControls, null,
			el( comps.PanelBody, { title: '별점', initialOpen: true },
				el( 'div', { style: { display: 'grid', gap: '16px' } },
					el( comps.RangeControl, {
						key: 'r',
						label: '평점',
						value: r.score,
						min: 0,
						max: r.max,
						step: 0.1,
						withInputField: true,
						onChange: function ( v ) {
							const n = parseFloat( v );
							if ( ! isFinite( n ) ) {
								return;
							}
							const val = Math.round( Math.max( 0, Math.min( r.max, n ) ) * 10 ) / 10;
							set( setAttr( text, 'score', String( val ) ) );
						},
						__nextHasNoMarginBottom: true,
						__next40pxDefaultSize: true,
					} ),
					el( comps.ToggleControl, {
						key: 't',
						label: '평점 숫자 표시',
						help: r.text ? '"평점: ' + r.score + '" 글자와 별을 함께 보여 줍니다.' : '별만 보여 줍니다.',
						checked: r.text,
						onChange: function ( on ) {
							set( setAttr( text, 'text', on ? null : 'false' ) ); // 켜면 기본값(표시)이라 설정을 뺀다
						},
						__nextHasNoMarginBottom: true,
					} ),
					rawButton
				)
			)
		);
	}

	wp.hooks.addFilter( 'editor.BlockEdit', 'wplaybook/stars', wp.compose.createHigherOrderComponent( function ( BlockEdit ) {
		return function ( props ) {
			const raw = wp.element.useState( false );
			const src = source( props.name, props.attributes );
			if ( ! src ) {
				return el( BlockEdit, props );
			}
			const main = raw[ 0 ] ? el( BlockEdit, props ) : el( Preview, Object.assign( {}, props, { src: src } ) );
			if ( ! props.isSelected ) {
				return main;
			}
			return el( wp.element.Fragment, null, main, el( Panel, Object.assign( {}, props, {
				src: src,
				raw: raw[ 0 ],
				onRaw: function () {
					raw[ 1 ]( ! raw[ 0 ] );
				},
			} ) ) );
		};
	}, 'withWplStars' ), 5 ); // 먼저(안쪽에) 감싸 '가격 · 할인' 패널 필터가 바깥에서 함께 돌게 한다

	// 확인용(편집기 콘솔)
	wp.wplStars = { isStars: isStars, source: source, parse: parse, setAttr: setAttr, read: read, previewHTML: previewHTML };
} )( window.wp );
