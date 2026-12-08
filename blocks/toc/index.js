( function ( wp ) {
	const { registerBlockType } = wp.blocks;
	const { createElement: el } = wp.element;
	const { useBlockProps } = wp.blockEditor;
	const ServerSideRender = wp.serverSideRender;
	registerBlockType( 'wplaybook/toc', {
		edit: function ( props ) {
			const blockProps = useBlockProps();
			const title = ( props.attributes.kb && props.attributes.kb.title ) || '목차';
			return el( 'div', blockProps,
				el( 'div', { className: 'wpl-toc-editor', style: { padding: '12px 0' } },
					el( 'strong', null, title ),
					el( 'p', { style: { margin: '6px 0 0', opacity: 0.7, fontSize: '13px' } }, '글의 제목(H2·H3)을 모아 공개 화면에서 목차를 그립니다.' )
				)
			);
		},
		save: function () { return null; },
	} );
} )( window.wp );
