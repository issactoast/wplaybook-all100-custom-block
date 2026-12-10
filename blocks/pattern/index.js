/**
 * 워플 패턴 넣기: 편집기에서 "/"를 누르고 패턴 이름(예: 쿠팡, 목차, 아코디언)을 치면
 * 패턴마다 하나씩 뜬다. 고르면 이 자리 표시 블록이 패턴의 일반 블록들로 바뀐다.
 * 목록에서 우리 것임이 보이도록 이름 앞에 "워플"을 붙인다("/워플"만 치면 우리 패턴만 모인다).
 */
( function ( wp ) {
	const { registerBlockType, parse } = wp.blocks;
	const { createElement: el, useEffect, useState } = wp.element;
	const { useBlockProps, store: blockEditorStore } = wp.blockEditor;
	const { useDispatch } = wp.data;
	const { Spinner, Notice } = wp.components;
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

	function Edit( props ) {
		const blockProps = useBlockProps();
		const { replaceBlocks } = useDispatch( blockEditorStore );
		const [ error, setError ] = useState( '' );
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
			return el( 'div', blockProps, el( Notice, { status: 'info', isDismissible: false }, list.length ? '"/" 뒤에 패턴 이름을 입력해 고르세요. 예: /쿠팡, /목차, /아코디언' : '받아 둔 패턴이 없습니다. 관리 화면(워플 블록)에서 라이선스를 넣고 패턴을 받아 주세요.' ) );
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
