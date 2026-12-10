/**
 * 워플 목차(wplaybook/toc): 공개 화면은 PHP가 원본(Kadence 목차)과 같은 구조로 그린다.
 * 편집기에서는 지금 글의 제목 블록을 모아 같은 구조·클래스로 미리 보여 준다(원본 CSS가 그대로 걸린다).
 */
( function ( wp ) {
	const { registerBlockType } = wp.blocks;
	const { createElement: el } = wp.element;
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
	const { useBlockProps } = wp.blockEditor;
	const { useSelect } = wp.data;

	function plain( html ) {
		const d = document.createElement( 'div' );
		d.innerHTML = String( html || '' );
		return ( d.textContent || '' ).trim();
	}
	function collect( blocks, allowed, out ) {
		blocks.forEach( function ( b ) {
			if ( b.name === 'core/heading' ) {
				const lv = b.attributes.level || 2;
				const text = plain( b.attributes.content && b.attributes.content.toString ? b.attributes.content.toString() : b.attributes.content );
				if ( text && allowed[ 'h' + lv ] !== false ) {
					out.push( { lv: lv, text: text } );
				}
			}
			if ( b.innerBlocks && b.innerBlocks.length ) {
				collect( b.innerBlocks, allowed, out );
			}
		} );
		return out;
	}
	// 평평한 제목 목록 → 들여쓰기 목록(낮은 단계는 바로 앞 항목의 하위 목록)
	function tree( items ) {
		const root = { kids: [] };
		const stack = [ { lv: 0, node: root } ];
		items.forEach( function ( it ) {
			while ( stack.length > 1 && stack[ stack.length - 1 ].lv >= it.lv ) {
				stack.pop();
			}
			const node = { text: it.text, kids: [] };
			stack[ stack.length - 1 ].node.kids.push( node );
			stack.push( { lv: it.lv, node: node } );
		} );
		return root.kids;
	}
	function list( tag, cls, nodes ) {
		return el( tag, { className: cls }, nodes.map( function ( n, i ) {
			return el( 'li', { key: i },
				el( 'a', { className: 'kb-table-of-contents__entry', href: '#', onClick: function ( e ) { e.preventDefault(); } }, n.text ),
				n.kids.length ? list( tag, 'kb-table-of-contents-list-sub', n.kids ) : null
			);
		} ) );
	}

	registerBlockType( 'wplaybook/toc', {
		icon: wplLogo,
		edit: function ( props ) {
			const kb = props.attributes.kb || {};
			const allowed = ( Array.isArray( kb.allowedHeaders ) && kb.allowedHeaders[ 0 ] ) || {};
			const items = useSelect( function ( select ) {
				return collect( select( 'core/block-editor' ).getBlocks(), allowed, [] );
			}, [ JSON.stringify( allowed ) ] );
			const toggle = !! kb.enableToggle;
			const closed = toggle && !! kb.startClosed;
			const cls = [
				'wp-block-kadence-tableofcontents kb-table-of-content-nav kb-table-of-content-id' + String( kb.uniqueID || 'wpltoc' ).replace( /[^A-Za-z0-9_-]/g, '' ),
				kb.className || '', 'wpl-k wpl-k-toc',
				kb.enableSmoothScroll ? 'kb-toc-smooth-scroll' : '',
				toggle ? 'kb-collapsible-toc kb-toc-toggle-' + ( closed ? 'hidden' : 'active' ) : '',
			].join( ' ' );
			const blockProps = useBlockProps( { className: cls } );
			const titleOn = kb.enableTitle !== false;
			const titleToggle = toggle && !! kb.enableTitleToggle;
			const title = kb.title && kb.title !== 'Table of Contents' ? kb.title : '목차';
			const titleSpan = el( 'span', { className: 'kb-table-of-contents-title', dangerouslySetInnerHTML: { __html: title } } );
			let titleWrap = null;
			if ( titleOn ) {
				titleWrap = el( 'div', { className: 'kb-table-of-contents-title-wrap kb-toggle-icon-style-' + ( toggle && kb.toggleIcon ? kb.toggleIcon : 'arrow' ) },
					titleToggle
						? el( 'button', { className: 'kb-table-of-contents-title-btn kb-table-of-contents-toggle', type: 'button', 'aria-expanded': closed ? 'false' : 'true' }, titleSpan, el( 'span', { className: 'kb-table-of-contents-icon-trigger' } ) )
						: [ el( 'span', { key: 't', className: 'kb-table-of-contents-title', dangerouslySetInnerHTML: { __html: title } } ), toggle ? el( 'button', { key: 'b', type: 'button', className: 'kb-table-of-contents-icon-trigger kb-table-of-contents-toggle', 'aria-expanded': closed ? 'false' : 'true' } ) : null ]
				);
			}
			const tag = kb.listStyle === 'numbered' ? 'ol' : 'ul';
			const listCls = 'kb-table-of-content-list kb-table-of-content-list-columns-' + ( kb.columns || 1 ) + ' kb-table-of-content-list-style-' + ( kb.listStyle || 'disc' ) + ' kb-table-of-content-link-style-' + ( kb.linkStyle || 'underline' );
			const nodes = tree( items );
			return el( 'nav', blockProps,
				el( 'div', { className: 'kb-table-of-content-wrap' },
					titleWrap,
					nodes.length ? list( tag, listCls, nodes ) : el( 'p', { style: { margin: 0, opacity: 0.6, fontSize: '13px' } }, '글에 제목(H2·H3 등)을 넣으면 여기에 목차가 생깁니다.' )
				)
			);
		},
		save: function () { return null; },
	} );
} )( window.wp );
