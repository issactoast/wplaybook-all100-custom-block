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
	// 워플 로고(W 책 모양). 편집기 흰 바탕에서 보이게 흰 부분은 짙은 색으로
	const wplLogo = el( 'svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 60 60', width: 24, height: 24, 'aria-hidden': true, focusable: false },
		el( 'path', { key: '0', d: 'M5.6,53.06A34.1,34.1,0,0,1,14.94,50a78.17,78.17,0,0,0-9.77-3.63V52.8a.27.27,0,0,0,.13.24A.29.29,0,0,0,5.6,53.06Z', fill: '#1e1e1e' } ),
		el( 'path', { key: '1', d: 'M14.52,11.53h0l-.1-.06Z', fill: '#1e1e1e' } ),
		el( 'path', { key: '2', d: 'M14.42,35.7,9.93,24.41l-1.33-3.2,5.74,1.45.09.23V11.48L13.5,11l-.22-.12A36.2,36.2,0,0,0,5.17,7.42v34a87,87,0,0,1,9.95,3.49l-.69-.3Z', fill: '#1e1e1e' } ),
		el( 'path', { key: '3', d: 'M21.52,40.68,30,24.79V21.92a2.37,2.37,0,0,1-1.5-.53,104.92,104.92,0,0,0-14.08-9.91V22.88Z', fill: '#11cfbc' } ),
		el( 'path', { key: '4', d: 'M30,16.5V4.74a18.87,18.87,0,0,0-11.53,3.6A112,112,0,0,1,30,16.5Z', fill: '#11cfbc' } ),
		el( 'path', { key: '5', d: 'M22.66,48.63A39.21,39.21,0,0,1,30,54.06V34.87Z', fill: '#11cfbc' } ),
		el( 'path', { key: '6', d: 'M14.42,35.7v8.89q2.34,1,4.31,1.94Z', fill: '#11cfbc' } ),
		el( 'path', { key: '7', d: 'M30,34.87v19.2a39.21,39.21,0,0,1,7.34-5.43Z', fill: '#eb8803' } ),
		el( 'path', { key: '8', d: 'M30,4.74V16.5A112.07,112.07,0,0,1,41.53,8.34,18.85,18.85,0,0,0,30,4.74Z', fill: '#eb8803' } ),
		el( 'path', { key: '9', d: 'M54.83,41.4v-34c-.39.1-.82.23-1.3.38a40.61,40.61,0,0,0-6.85,3.05l-.15.08a101.6,101.6,0,0,0-15,10.45,2.37,2.37,0,0,1-1.5.53v2.87l8.48,15.9,7.19-18h0l5.74-1.45-1.33,3.2h0L41.26,46.53A81.76,81.76,0,0,1,54.83,41.4Z', fill: '#eb8803' } ),
		el( 'path', { key: '10', d: 'M54.69,53a.27.27,0,0,0,.13-.24V46.35A78.13,78.13,0,0,0,45.06,50a34.1,34.1,0,0,1,9.34,3.08A.29.29,0,0,0,54.69,53Z', fill: '#eb8803' } ),
		el( 'polygon', { key: '11', points: '51.41 21.21 50.07 24.41 50.07 24.41 41.26 46.52 51.41 21.21', fill: '#1e1e1e' } )
	);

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
