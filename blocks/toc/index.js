/**
 * 워플 목차(wplaybook/toc): 공개 화면은 PHP가 원본(Kadence 목차)과 같은 구조로 그린다.
 * 편집기에서는 지금 글의 제목 블록을 모아 같은 구조·클래스로 미리 보여 준다(원본 CSS가 그대로 걸린다).
 */
( function ( wp ) {
	const { registerBlockType } = wp.blocks;
	const { createElement: el } = wp.element;
	// 워플 로고(디자인 시스템 wplaybook-logo.png를 48px로 줄인 것, 24px로 보임)
	const wplLogo = window.wplAll100Logo
		? el( 'img', { src: window.wplAll100Logo, width: 24, height: 24, alt: '', style: { display: 'block', width: 24, height: 24 } } )
		: 'layout';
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
