/**
 * 워플 패턴 넣기: 편집기에서 "/"를 누르고 패턴 이름(예: 쿠팡, 목차, 아코디언)을 치면
 * 패턴마다 하나씩 뜬다. 고르면 이 자리 표시 블록이 패턴의 일반 블록들로 바뀐다.
 * 목록에서 우리 것임이 보이도록 이름 앞에 "워플"을 붙인다("/워플"만 치면 우리 패턴만 모인다).
 */
( function ( wp ) {
	const { registerBlockType, parse } = wp.blocks;
	const { createElement: el, useEffect, useRef, useState } = wp.element;
	const { useBlockProps, store: blockEditorStore } = wp.blockEditor;
	const { useDispatch } = wp.data;
	const { Spinner, Notice, Modal, SearchControl, Button } = wp.components;
	const apiFetch = wp.apiFetch;
	const list = ( window.wplAll100 && window.wplAll100.patterns ) || [];
	// 워플 로고(디자인 시스템 wplaybook-logo.png를 48px로 줄인 것, 24px로 보임)
	const wplLogo = window.wplAll100Logo
		? el( 'img', { src: window.wplAll100Logo, width: 24, height: 24, alt: '', style: { display: 'block', width: 24, height: 24 } } )
		: 'layout';

	const variations = list.map( function ( p ) {
		return {
			name: 'p-' + p.id,
			title: '워플 ' + p.title,
			description: '워플 패턴 · ' + ( p.cats || [] ).join( ', ' ),
			category: 'design',
			icon: wplLogo,
			keywords: [ '워플', 'wplaybook' ].concat( p.cats || [] ),
			attributes: { id: p.id },
			scope: [ 'inserter' ],
			isActive: [ 'id' ],
		};
	} );

	// 고르기 창 모양(창은 편집 화면 iframe 밖, 관리 화면 문서에 뜬다)
	function addPickerCss() {
		if ( document.getElementById( 'wpl-picker-css' ) ) {
			return;
		}
		const st = document.createElement( 'style' );
		st.id = 'wpl-picker-css';
		st.textContent =
			'.wpl-picker .components-modal__content{padding:0;display:flex;flex-direction:column;overflow:hidden}' +
			'.wpl-picker .components-modal__content>div:not(.components-modal__header){flex:1;min-height:0;display:flex}' +
			'.wpl-picker__body{display:flex;min-height:0;flex:1;height:auto;min-height:60vh}' +
			'.wpl-picker__side{width:220px;flex:none;border-right:1px solid #e0e0e0;padding:16px;overflow:auto}' +
			'.wpl-picker__cat{display:flex;justify-content:space-between;width:100%;text-align:left;background:none;border:0;border-radius:4px;padding:7px 10px;cursor:pointer;font-size:13px;color:#1e1e1e}' +
			'.wpl-picker__cat:hover{background:#f0f0f0}.wpl-picker__cat.is-active{background:#1e1e1e;color:#fff}' +
			'.wpl-picker__cat span:last-child{opacity:.6}' +
			'.wpl-picker__grid{flex:1;overflow:auto;padding:20px;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;align-content:start}' +
			'.wpl-picker__card{display:flex;flex-direction:column;gap:8px;background:#fff;border:1px solid #e0e0e0;border-radius:8px;padding:10px;cursor:pointer;text-align:left}' +
			'.wpl-picker__card:hover{border-color:#949494}' +
			'.wpl-picker__card:focus{border-color:var(--wp-admin-theme-color,#3858e9);box-shadow:0 0 0 2px var(--wp-admin-theme-color,#3858e9);outline:none}' +
			'.wpl-picker__thumb{height:150px;border-radius:4px;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;color:#8c8f94;font-size:12px}' +
			'.wpl-picker__thumb img{width:100%;height:100%;object-fit:contain}' +
			'.wpl-picker__title{font-size:13px;color:#1e1e1e;line-height:1.4}' +
			'.wpl-picker__empty{grid-column:1/-1;color:#757575;padding:40px 0;text-align:center}';
		document.head.appendChild( st );
	}

	// 패턴 고르기 창: 왼쪽 분류·검색, 오른쪽 그림 카드
	function Picker( props ) {
		const [ cat, setCat ] = useState( '' );
		const [ q, setQ ] = useState( '' );
		useEffect( addPickerCss, [] );
		const cats = [];
		const count = {};
		list.forEach( function ( p ) {
			( p.cats || [] ).forEach( function ( c ) {
				if ( ! count[ c ] ) {
					cats.push( c );
					count[ c ] = 0;
				}
				count[ c ]++;
			} );
		} );
		const words = q.trim().toLowerCase().split( /\s+/ ).filter( Boolean );
		const shown = list.filter( function ( p ) {
			if ( cat && ( p.cats || [] ).indexOf( cat ) < 0 ) {
				return false;
			}
			const hay = ( p.title + ' ' + ( p.cats || [] ).join( ' ' ) ).toLowerCase();
			return words.every( function ( w ) { return hay.indexOf( w ) >= 0; } );
		} );
		const keys = [ '' ].concat( cats );
		const sideRef = useRef();
		const gridRef = useRef();
		// 카드 중 탭으로 들어오는 한 장(화살표로 옮긴다). 분류·검색이 바뀌면 첫 장으로
		const [ at, setAt ] = useState( 0 );
		useEffect( function () { setAt( 0 ); }, [ cat, q ] );
		const cur = Math.min( at, Math.max( shown.length - 1, 0 ) );

		// 분류: 탭 한 번에 들어오고 나간다. 위·아래 화살표로 옮기면 바로 그 분류가 보인다.
		// 엔터·오른쪽 화살표는 오른쪽 첫 번째 패턴으로 커서를 옮긴다
		function catKey( e ) {
			if ( 'Enter' === e.key || 'ArrowRight' === e.key ) {
				e.preventDefault();
				focusCard( 0 );
				return;
			}
			const i = keys.indexOf( cat );
			const go = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: keys.length - 1 }[ e.key ];
			if ( undefined === go ) {
				return;
			}
			e.preventDefault();
			const n = ( go + keys.length ) % keys.length;
			setCat( keys[ n ] );
			const b = sideRef.current && sideRef.current.querySelectorAll( '.wpl-picker__cat' )[ n ];
			if ( b ) {
				b.focus();
			}
		}
		function catButton( key, label, n ) {
			const on = cat === key;
			return el( 'button', { key: key || 'all', type: 'button', role: 'tab', 'aria-selected': on, tabIndex: on ? 0 : -1, className: 'wpl-picker__cat' + ( on ? ' is-active' : '' ), onClick: function () { setCat( key ); }, onKeyDown: catKey },
				el( 'span', null, label ), el( 'span', null, n ) );
		}

		// 카드: 좌우는 한 칸, 위아래는 한 줄(지금 한 줄에 놓인 장 수만큼)
		function focusCard( n ) {
			const cards = gridRef.current ? gridRef.current.querySelectorAll( '.wpl-picker__card' ) : [];
			if ( ! cards.length ) {
				return;
			}
			n = Math.max( 0, Math.min( cards.length - 1, n ) );
			setAt( n );
			cards[ n ].focus();
			cards[ n ].scrollIntoView( { block: 'nearest' } );
		}
		function cardKey( e ) {
			const cards = gridRef.current.querySelectorAll( '.wpl-picker__card' );
			let cols = 0;
			while ( cols < cards.length && cards[ cols ].offsetTop === cards[ 0 ].offsetTop ) {
				cols++;
			}
			const go = { ArrowRight: cur + 1, ArrowLeft: cur - 1, ArrowDown: cur + cols, ArrowUp: cur - cols, Home: 0, End: cards.length - 1 }[ e.key ];
			if ( undefined === go ) {
				return;
			}
			e.preventDefault();
			if ( 'ArrowUp' === e.key && go < 0 ) {
				return;
			}
			focusCard( go );
		}
		// 창이 열리면 '전체' 분류에 커서를 둔다(위·아래 화살표로 바로 분류를 고를 수 있게)
		useEffect( function () {
			const t = setTimeout( function () {
				const b = sideRef.current && sideRef.current.querySelector( '.wpl-picker__cat.is-active' );
				if ( b ) {
					b.focus();
				}
			}, 0 );
			return function () { clearTimeout( t ); };
		}, [] );
		return el( Modal, { title: '워플 패턴 대시보드', icon: wplLogo, onRequestClose: props.onClose, className: 'wpl-picker', size: 'fill', focusOnMount: false },
			el( 'div', { className: 'wpl-picker__body' },
				el( 'div', { className: 'wpl-picker__side' },
					// 검색 칸에서 아래 화살표: 첫 카드로
					el( 'div', { onKeyDown: function ( e ) { if ( 'ArrowDown' === e.key ) { e.preventDefault(); focusCard( 0 ); } } },
						el( SearchControl, { value: q, onChange: setQ, placeholder: '패턴 이름 찾기', __nextHasNoMarginBottom: true } )
					),
					el( 'div', { style: { height: 8 } } ),
					el( 'div', { ref: sideRef, role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': '패턴 분류' },
						catButton( '', '전체', list.length ),
						cats.map( function ( c ) { return catButton( c, c, count[ c ] ); } )
					)
				),
				el( 'div', { className: 'wpl-picker__grid', ref: gridRef, onKeyDown: cardKey },
					shown.length ? shown.map( function ( p, i ) {
						return el( 'button', { key: p.id, type: 'button', tabIndex: i === cur ? 0 : -1, className: 'wpl-picker__card', onFocus: function () { setAt( i ); }, onClick: function () { props.onPick( p.id ); } },
							el( 'div', { className: 'wpl-picker__thumb' }, p.thumb ? el( 'img', { src: p.thumb, alt: '', loading: 'lazy' } ) : '미리 보기 준비 중' ),
							el( 'span', { className: 'wpl-picker__title' }, p.title )
						);
					} ) : el( 'div', { className: 'wpl-picker__empty' }, '맞는 패턴이 없습니다.' )
				)
			)
		);
	}

	function Edit( props ) {
		const blockProps = useBlockProps();
		const { replaceBlocks, updateBlockAttributes } = useDispatch( blockEditorStore );
		const [ error, setError ] = useState( '' );
		// 패턴 번호 없이 넣으면(“워플 패턴”을 고르면) 바로 고르기 창을 연다
		const [ open, setOpen ] = useState( ! props.attributes.id && list.length > 0 );
		const id = props.attributes.id;
		useEffect( function () {
			if ( ! id ) {
				return;
			}
			apiFetch( { path: '/wplaybook/v1/pattern/' + id } )
				.then( function ( p ) {
					replaceBlocks( props.clientId, parse( p.content ) );
				} )
				.catch( function ( e ) {
					setError( ( e && e.message ) || '패턴을 불러오지 못했습니다.' );
				} );
		}, [ id ] );
		if ( ! id ) {
			if ( ! list.length ) {
				return el( 'div', blockProps, el( Notice, { status: 'info', isDismissible: false }, '받아 둔 패턴이 없습니다. 관리 화면(워플 블록)에서 라이선스를 넣고 패턴을 받아 주세요.' ) );
			}
			return el( 'div', blockProps,
				el( 'div', { style: { display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', border: '1px dashed #c3c4c7', borderRadius: 6, background: '#fff' } },
					wplLogo,
					el( 'span', { style: { flex: 1, fontSize: 14 } }, '워플 패턴 대시보드' ),
					el( Button, { variant: 'primary', onClick: function () { setOpen( true ); } }, '패턴 고르기' )
				),
				open ? el( Picker, {
					onClose: function () { setOpen( false ); },
					onPick: function ( pid ) {
						setOpen( false );
						updateBlockAttributes( props.clientId, { id: pid } );
					},
				} ) : null
			);
		}
		return el( 'div', blockProps, error ? el( Notice, { status: 'error', isDismissible: false }, error ) : el( Spinner ) );
	}

	registerBlockType( 'wplaybook/pattern', {
		icon: wplLogo,
		variations: variations,
		edit: Edit,
		save: function () {
			return null;
		},
	} );
} )( window.wp );
