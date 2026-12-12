/**
 * 편집기에서도 원본과 비슷하게 보이게:
 * - 틀(metadata.wpl)이 있는 블록의 편집기 요소에 원본 클래스를 붙인다(겉 요소 + 내용 칸까지의 클래스).
 * - 이 글에 있는 블록의 원본 CSS(uid별)를 받아 편집기 스타일로 넣는다(겹친 단계는 한 요소로 바꾼 CSS).
 */
( function ( wp ) {
	const { addFilter } = wp.hooks;
	const { createHigherOrderComponent } = wp.compose;
	const { createElement: el } = wp.element;
	const { select, subscribe } = wp.data;
	const apiFetch = wp.apiFetch;

	// 틀에서 겉 요소부터 내용 자리("$")까지 지나는 요소들의 클래스를 모은다
	function pathClasses( node ) {
		const out = [];
		( function walk( n, trail ) {
			if ( n === '$' ) {
				trail.forEach( function ( c ) { out.push( c ); } );
				return true;
			}
			if ( ! Array.isArray( n ) ) {
				return false;
			}
			if ( n[ 0 ] === '@img' ) { // 이미지 블록: figure(=편집기 요소)까지의 클래스
				trail.forEach( function ( c ) { out.push( c ); } );
				return true;
			}
			const cls = n[ 1 ] && n[ 1 ].class ? n[ 1 ].class : '';
			const next = trail.concat( cls ? [ cls ] : [] );
			for ( let i = 2; i < n.length; i++ ) {
				if ( walk( n[ i ], next ) ) {
					return true;
				}
			}
			return false;
		} )( node, [] );
		if ( ! out.length && Array.isArray( node ) && node[ 1 ] && node[ 1 ].class ) {
			out.push( node[ 1 ].class );
		}
		return out.join( ' ' );
	}

	// 편집기에서 글 칸(RichText)이 블록 요소 안에 따로 있는 종류: 블록 요소엔 겉 클래스만, 글 칸엔 내용 자리 요소의 클래스
	const SLOT_KINDS = {
		listitem: { block: 'core/list-item', text: ':scope > .rich-text' },
		button: { block: 'core/button', text: ':scope > .wp-block-button__link' },
	};

	const withKadenceClasses = createHigherOrderComponent( function ( BlockListBlock ) {
		return function ( props ) {
			const w = props.attributes && props.attributes.metadata && props.attributes.metadata.wpl;
			if ( ! w || ! w.t ) {
				return el( BlockListBlock, props );
			}
			// 목록 항목은 글 칸(rich-text)이 li 안에 따로 있으므로 li에는 겉 클래스만(글 칸 클래스는 decorate가 붙인다)
			const cls = ( SLOT_KINDS[ w.k ] || w.k === 'panehead' ) && Array.isArray( w.t ) && w.t[ 1 ] ? String( w.t[ 1 ].class || '' ) : pathClasses( w.t );
			const extra = 'wpl-k wpl-k-' + w.k + ' ' + cls;
			return el( BlockListBlock, Object.assign( {}, props, { className: [ props.className, extra ].filter( Boolean ).join( ' ' ) } ) );
		};
	}, 'withWplKadenceClasses' );
	addFilter( 'editor.BlockListBlock', 'wplaybook/kadence-classes', withKadenceClasses );

	// 고전 테마의 편집기는 그룹 안에 칸(.wp-block-group__inner-container)을 한 겹 더 넣는다.
	// 원본에는 없는 칸이라 줄·칸 배치가 깨지므로, 우리 그룹은 그 칸 없이 그리게 한다(저장값은 그대로).
	const withoutInnerContainer = createHigherOrderComponent( function ( BlockEdit ) {
		return function ( props ) {
			const w = props.name === 'core/group' && props.attributes && props.attributes.metadata && props.attributes.metadata.wpl;
			const layout = props.attributes && props.attributes.layout;
			if ( ! w || ( layout && ( layout.type === 'flex' || layout.type === 'grid' ) ) ) {
				return el( BlockEdit, props );
			}
			const attributes = Object.assign( {}, props.attributes, { layout: Object.assign( {}, layout, { type: 'flex' } ) } );
			return el( BlockEdit, Object.assign( {}, props, { attributes: attributes } ) );
		};
	}, 'withWplNoInnerContainer' );
	addFilter( 'editor.BlockEdit', 'wplaybook/no-inner-container', withoutInnerContainer );

	// 틀 노드를 편집기 요소로(내용 자리가 없는 장식용 블록에만 쓴다)
	function styleObject( css ) {
		const o = {};
		String( css || '' ).split( ';' ).forEach( function ( d ) {
			const i = d.indexOf( ':' );
			if ( i > 0 ) {
				const k = d.slice( 0, i ).trim();
				const v = d.slice( i + 1 ).trim();
				o[ k.indexOf( '--' ) === 0 ? k : k.replace( /-([a-z])/g, function ( m, c ) { return c.toUpperCase(); } ) ] = v;
			}
		} );
		return o;
	}
	function tplChildren( node ) {
		return node.slice( 2 ).map( function ( c, i ) {
			if ( typeof c === 'string' ) {
				return c === '$' ? null : c;
			}
			if ( ! Array.isArray( c ) || c[ 0 ] === '@img' ) {
				return null;
			}
			const a = c[ 1 ] || {};
			const props = { key: i };
			Object.keys( a ).forEach( function ( k ) {
				if ( k === 'class' ) {
					props.className = a[ k ];
				} else if ( k === 'style' ) {
					props.style = styleObject( a[ k ] );
				} else if ( /^(data-|aria-|role$|title$)/.test( k ) ) {
					props[ k ] = a[ k ];
				}
			} );
			return el( c[ 0 ], props, ...tplChildren( c ) );
		} );
	}
	// 간격(core/separator)은 원본 구조를 그대로 그린다(편집할 글이 없는 장식)
	function SpacerPreview( props ) {
		const t = props.attributes.metadata.wpl.t;
		const blockProps = wp.blockEditor.useBlockProps();
		return el( 'div', blockProps, ...tplChildren( t ) );
	}
	const withTemplatePreview = createHigherOrderComponent( function ( BlockEdit ) {
		return function ( props ) {
			const w = props.attributes && props.attributes.metadata && props.attributes.metadata.wpl;
			if ( props.name === 'core/separator' && w && w.k === 'spacer' && Array.isArray( w.t ) ) {
				return el( SpacerPreview, props );
			}
			return el( BlockEdit, props );
		};
	}, 'withWplTemplatePreview' );
	addFilter( 'editor.BlockEdit', 'wplaybook/template-preview', withTemplatePreview );

	// 글 안 블록의 uid 모으기
	function collectUids( blocks, set ) {
		blocks.forEach( function ( b ) {
			const w = b.attributes && b.attributes.metadata && b.attributes.metadata.wpl;
			if ( w && w.u ) {
				( Array.isArray( w.u ) ? w.u : [ w.u ] ).forEach( function ( u ) { set.add( u ); } );
			}
			if ( b.name === 'wplaybook/toc' && b.attributes.kb && b.attributes.kb.uniqueID ) {
				set.add( String( b.attributes.kb.uniqueID ) );
			}
			if ( b.innerBlocks && b.innerBlocks.length ) {
				collectUids( b.innerBlocks, set );
			}
		} );
		return set;
	}

	const loaded = new Set();
	let allCss = '';
	// 편집 화면(iframe이면 그 안, 아니면 본 문서)에 우리 <style>을 넣거나 갱신한다
	function inject() {
		const frame = document.querySelector( 'iframe[name="editor-canvas"]' );
		const doc = frame && frame.contentDocument ? frame.contentDocument : document;
		if ( ! doc || ! doc.head ) {
			return;
		}
		let st = doc.getElementById( 'wplaybook-all100-editor-uid-css' );
		if ( ! st ) {
			st = doc.createElement( 'style' );
			st.id = 'wplaybook-all100-editor-uid-css';
			doc.head.appendChild( st );
		}
		if ( st.textContent.length !== allCss.length ) {
			st.textContent = allCss;
		}
	}
	let pending = false;
	function refresh() {
		inject(); // 미리보기 기기 바꾸기 등으로 편집 창이 새로 만들어졌을 때
		const be = select( 'core/block-editor' );
		if ( ! be ) {
			return;
		}
		const want = [];
		collectUids( be.getBlocks(), new Set() ).forEach( function ( u ) {
			if ( ! loaded.has( u ) ) {
				want.push( u );
			}
		} );
		if ( ! want.length || pending ) {
			return;
		}
		pending = true;
		want.forEach( function ( u ) { loaded.add( u ); } );
		apiFetch( { path: '/wplaybook/v1/editor-css', method: 'POST', data: { u: want } } )
			.then( function ( r ) {
				if ( r && r.css ) {
					allCss += r.css;
					inject();
					decorate(); // 새 CSS로 아이콘 크기 등을 다시 잰다
				}
			} )
			.catch( function () {} )
			.finally( function () {
				pending = false;
				setTimeout( refresh, 0 );
			} );
	}
	// 표: 편집기의 기본 표는 칸 안에 원본의 글 요소(p.kt-adv-heading…)가 없고 줄·칸에 원본 클래스도 없다.
	// 그려진 표의 table·tr·th/td에 틀(rows)의 클래스와 data-*를 붙인다(칸 안 글 요소의 것도 칸에 합친다).
	function addAttrs( node, attrs ) {
		Object.keys( attrs || {} ).forEach( function ( k ) {
			if ( k === 'class' ) {
				String( attrs[ k ] ).split( /\s+/ ).forEach( function ( c ) {
					if ( c && ! node.classList.contains( c ) ) {
						node.classList.add( c );
					}
				} );
			} else if ( /^data-/.test( k ) && node.getAttribute( k ) !== attrs[ k ] ) {
				node.setAttribute( k, attrs[ k ] );
			}
		} );
	}
	function innerAttrs( cellTpl ) {
		// 칸 틀 [tag, attrs, [p, attrs, "$"]] 에서 내용 자리까지의 안쪽 요소 속성
		const out = [];
		( function walk( n ) {
			for ( let i = 2; i < n.length; i++ ) {
				if ( Array.isArray( n[ i ] ) ) {
					out.push( n[ i ][ 1 ] || {} );
					walk( n[ i ] );
				}
			}
		} )( cellTpl );
		return out;
	}
	function findTable( n ) {
		if ( ! Array.isArray( n ) ) {
			return null;
		}
		if ( n[ 0 ] === 'table' ) {
			return n;
		}
		for ( let i = 2; i < n.length; i++ ) {
			const f = findTable( n[ i ] );
			if ( f ) {
				return f;
			}
		}
		return null;
	}
	function decorateTables( doc, blocks ) {
		blocks.forEach( function ( b ) {
			const w = b.attributes && b.attributes.metadata && b.attributes.metadata.wpl;
			if ( b.name === 'core/table' && w && w.k === 'table' && Array.isArray( w.rows ) ) {
				const root = doc.querySelector( '[data-block="' + b.clientId + '"]' );
				const table = root && root.querySelector( 'table' );
				if ( table ) {
					const tt = findTable( w.t );
					if ( tt ) {
						addAttrs( table, tt[ 1 ] );
					}
					const trs = table.querySelectorAll( ':scope > tbody > tr, :scope > thead > tr, :scope > tfoot > tr' );
					trs.forEach( function ( tr, ri ) {
						const rt = w.rows[ Math.min( ri, w.rows.length - 1 ) ];
						if ( ! rt ) {
							return;
						}
						addAttrs( tr, rt.r && rt.r[ 1 ] );
						Array.prototype.forEach.call( tr.children, function ( cell, ci ) {
							const ct = rt.c && rt.c[ Math.min( ci, rt.c.length - 1 ) ];
							if ( ! ct ) {
								return;
							}
							addAttrs( cell, ct[ 1 ] );
							innerAttrs( ct ).forEach( function ( a ) { addAttrs( cell, a ); } );
						} );
					} );
				}
			}
			if ( b.innerBlocks && b.innerBlocks.length ) {
				decorateTables( doc, b.innerBlocks );
			}
		} );
	}
	// 틀 노드 → DOM(내용 자리 "$"는 비움). svg 안쪽은 svg 이름공간으로
	function buildDom( doc, n, svg ) {
		if ( typeof n === 'string' ) {
			return n === '$' ? null : doc.createTextNode( n );
		}
		if ( ! Array.isArray( n ) || n[ 0 ] === '@img' ) {
			return null;
		}
		const isSvg = svg || n[ 0 ] === 'svg';
		const node = isSvg ? doc.createElementNS( 'http://www.w3.org/2000/svg', n[ 0 ] ) : doc.createElement( n[ 0 ] );
		const a = n[ 1 ] || {};
		Object.keys( a ).forEach( function ( k ) {
			if ( /^(on|href$|src$)/i.test( k ) ) {
				return;
			}
			try {
				node.setAttribute( k, a[ k ] );
			} catch ( e ) {}
		} );
		for ( let i = 2; i < n.length; i++ ) {
			const c = buildDom( doc, n[ i ], isSvg );
			if ( c ) {
				node.appendChild( c );
			}
		}
		return node;
	}
	function hasSlot( n ) {
		if ( n === '$' ) {
			return true;
		}
		if ( ! Array.isArray( n ) ) {
			return false;
		}
		for ( let i = 2; i < n.length; i++ ) {
			if ( hasSlot( n[ i ] ) ) {
				return true;
			}
		}
		return false;
	}
	// 목록 항목·버튼: 블록 요소 안 글 칸 앞뒤에 원본의 아이콘 등을 그려 넣고(편집 안 되는 장식), 글 칸에 원본 글 요소 클래스를 붙인다
	function placeDeco( doc, host, ref, nodes, where ) {
		const sig = String( JSON.stringify( nodes ).length );
		let deco = host.querySelector( ':scope > [data-wpl-deco="' + where + '"]' );
		if ( deco && deco.getAttribute( 'data-wpl-sig' ) === sig && ( where === 'before' ? deco.nextSibling === ref : ref.nextSibling === deco ) ) {
			return;
		}
		if ( deco ) {
			deco.remove();
		}
		if ( ! nodes.length ) {
			return;
		}
		deco = doc.createElement( 'span' );
		deco.setAttribute( 'data-wpl-deco', where );
		deco.setAttribute( 'data-wpl-sig', sig );
		deco.setAttribute( 'contenteditable', 'false' );
		deco.setAttribute( 'aria-hidden', 'true' );
		deco.style.display = 'contents';
		nodes.forEach( function ( n ) {
			const d = buildDom( doc, n, false );
			if ( d ) {
				deco.appendChild( d );
			}
		} );
		host.insertBefore( deco, where === 'before' ? ref : ref.nextSibling );
	}
	function decorateSlots( doc, blocks ) {
		blocks.forEach( function ( b ) {
			const w = b.attributes && b.attributes.metadata && b.attributes.metadata.wpl;
			const sk = w && SLOT_KINDS[ w.k ];
			if ( sk && b.name === sk.block && Array.isArray( w.t ) ) {
				const host = doc.querySelector( '[data-block="' + b.clientId + '"]' );
				const text = host && host.querySelector( sk.text );
				if ( text ) {
					const before = [];
					const after = [];
					let slotNode = null;
					for ( let i = 2; i < w.t.length; i++ ) {
						if ( ! slotNode && hasSlot( w.t[ i ] ) ) {
							slotNode = w.t[ i ];
						} else {
							( slotNode ? after : before ).push( w.t[ i ] );
						}
					}
					if ( slotNode && Array.isArray( slotNode ) ) {
						addAttrs( text, { class: pathClasses( slotNode ) } );
					}
					placeDeco( doc, host, text, before, 'before' );
					placeDeco( doc, host, text, after, 'after' );
				}
			}
			if ( b.innerBlocks && b.innerBlocks.length ) {
				decorateSlots( doc, b.innerBlocks );
			}
		} );
	}

	// 아코디언 제목: 편집기는 h3 > button > (글 칸 span + 아이콘 span). 원본 틀의 button·제목 span·아이콘 클래스를 각각 붙인다
	function findTag( n, test ) {
		if ( ! Array.isArray( n ) ) {
			return null;
		}
		if ( test( n ) ) {
			return n;
		}
		for ( let i = 2; i < n.length; i++ ) {
			const f = findTag( n[ i ], test );
			if ( f ) {
				return f;
			}
		}
		return null;
	}
	function decoratePaneHeads( doc, blocks ) {
		blocks.forEach( function ( b ) {
			const w = b.attributes && b.attributes.metadata && b.attributes.metadata.wpl;
			if ( b.name === 'core/accordion-heading' && w && w.k === 'panehead' && Array.isArray( w.t ) ) {
				const host = doc.querySelector( '[data-block="' + b.clientId + '"]' );
				const btn = host && host.querySelector( '.wp-block-accordion-heading__toggle' );
				if ( btn ) {
					const bt = findTag( w.t, function ( n ) { return n[ 0 ] === 'button'; } );
					if ( bt ) {
						addAttrs( btn, bt[ 1 ] );
						const title = btn.querySelector( '.wp-block-accordion-heading__toggle-title' );
						const slot = bt.slice( 2 ).filter( hasSlot )[ 0 ];
						if ( title && slot ) {
							addAttrs( title, { class: pathClasses( slot ) } );
						}
						const icon = btn.querySelector( '.wp-block-accordion-heading__toggle-icon' );
						const it = findTag( bt, function ( n ) { return n[ 1 ] && /kt-blocks-accordion-icon-trigger/.test( n[ 1 ].class || '' ); } );
						if ( icon && it ) {
							addAttrs( icon, it[ 1 ] );
						}
					}
				}
			}
			if ( b.innerBlocks && b.innerBlocks.length ) {
				decoratePaneHeads( doc, b.innerBlocks );
			}
		} );
	}

	function findImg( n ) {
		if ( ! Array.isArray( n ) ) {
			return null;
		}
		if ( n[ 0 ] === '@img' ) {
			return n;
		}
		for ( let i = 2; i < n.length; i++ ) {
			const f = findImg( n[ i ] );
			if ( f ) {
				return f;
			}
		}
		return null;
	}
	// 이미지: 편집기의 img에 원본 img 클래스(kb-img 등)를 붙인다(테두리·둥근 모서리·안쪽 여백이 이 클래스에 걸려 있다)
	function decorateImages( doc, blocks ) {
		blocks.forEach( function ( b ) {
			const w = b.attributes && b.attributes.metadata && b.attributes.metadata.wpl;
			if ( b.name === 'core/image' && w && w.k === 'image' ) {
				const node = findImg( w.t );
				const img = node && node[ 1 ] && node[ 1 ].class ? doc.querySelector( '[data-block="' + b.clientId + '"] img' ) : null;
				if ( img ) {
					addAttrs( img, { class: String( node[ 1 ].class ).split( /\s+/ ).filter( function ( c ) { return ! /^wp-image-/.test( c ); } ).join( ' ' ) } );
				}
			}
			if ( b.innerBlocks && b.innerBlocks.length ) {
				decorateImages( doc, b.innerBlocks );
			}
		} );
	}

	// 아이콘 달린 제목: 편집기에서 제목 요소 자체가 글 칸이라 안에 요소를 넣을 수 없다.
	// 원본 아이콘을 잠깐 그려 크기·색·여백을 재고, 그 모양을 ::before/::after(마스크)로 그린다.
	function decorateHeadIcons( doc, blocks ) {
		blocks.forEach( function ( b ) {
			const w = b.attributes && b.attributes.metadata && b.attributes.metadata.wpl;
			if ( w && w.k === 'heading' && Array.isArray( w.t ) ) {
				const host = doc.querySelector( '[data-block="' + b.clientId + '"]' );
				let icon = null;
				let side = 'before';
				let seenSlot = false;
				for ( let i = 2; i < w.t.length; i++ ) {
					const n = w.t[ i ];
					if ( hasSlot( n ) ) {
						seenSlot = true;
					} else if ( ! icon && Array.isArray( n ) && n[ 1 ] && /(^|\s)kb-adv-heading-icon(\s|$)/.test( String( n[ 1 ].class || '' ) ) ) {
						icon = n;
						side = seenSlot ? 'after' : 'before';
					}
				}
				if ( host && icon ) {
					const sig = String( JSON.stringify( icon ).length ) + side + host.className.length + ':' + allCss.length;
					if ( host.getAttribute( 'data-wpl-hico' ) !== sig ) {
						const probe = doc.createElement( host.tagName );
						probe.className = host.className;
						Array.prototype.forEach.call( host.attributes, function ( at ) {
							if ( /^data-kb-/.test( at.name ) ) {
								probe.setAttribute( at.name, at.value );
							}
						} );
						probe.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;top:0;';
						const ic = buildDom( doc, icon, false );
						probe.appendChild( ic );
						( host.parentNode || doc.body ).appendChild( probe );
						const cs = doc.defaultView.getComputedStyle( ic );
						const svg = ic.querySelector( 'svg' );
						const r = svg ? svg.getBoundingClientRect() : { width: 0, height: 0 };
						const v = {
							'--wpl-ico-c': cs.color,
							'--wpl-ico-w': r.width + 'px',
							'--wpl-ico-h': r.height + 'px',
							'--wpl-ico-p': cs.padding,
							'--wpl-ico-m': cs.margin,
						};
						probe.remove();
						let url = '';
						if ( svg ) {
							const s = svg.cloneNode( true );
							s.setAttribute( 'xmlns', 'http://www.w3.org/2000/svg' );
							s.setAttribute( 'width', String( r.width ) );
							s.setAttribute( 'height', String( r.height ) );
							s.style.color = '#000';
							url = 'url("data:image/svg+xml,' + encodeURIComponent( s.outerHTML ).replace( /'/g, '%27' ).replace( /"/g, '%22' ) + '")';
						}
						v[ '--wpl-ico' ] = url;
						Object.keys( v ).forEach( function ( k ) {
							host.style.setProperty( k, v[ k ] );
						} );
						host.classList.add( 'wpl-hico', 'wpl-hico-' + side );
						if ( r.width ) {
							host.setAttribute( 'data-wpl-hico', sig ); // 못 쟀으면(CSS 오기 전) 다음에 다시
						}
					}
				}
			}
			if ( b.innerBlocks && b.innerBlocks.length ) {
				decorateHeadIcons( doc, b.innerBlocks );
			}
		} );
	}

	// 원본 뿌리 요소의 data-* 속성(예: 제목의 data-kb-block — 원본 CSS 선택자가 쓴다)을 편집기 블록에도 붙인다
	function decorateRootAttrs( doc, blocks ) {
		blocks.forEach( function ( b ) {
			const w = b.attributes && b.attributes.metadata && b.attributes.metadata.wpl;
			const a = w && Array.isArray( w.t ) && w.t[ 1 ];
			if ( a ) {
				const host = doc.querySelector( '[data-block="' + b.clientId + '"]' );
				if ( host ) {
					Object.keys( a ).forEach( function ( k ) {
						if ( /^data-(?!block$|type$|title$|wpl)[a-z0-9-]+$/i.test( k ) && host.getAttribute( k ) !== String( a[ k ] ) ) {
							host.setAttribute( k, a[ k ] );
						}
					} );
				}
			}
			if ( b.innerBlocks && b.innerBlocks.length ) {
				decorateRootAttrs( doc, b.innerBlocks );
			}
		} );
	}

	function decorate() {
		const frame = document.querySelector( 'iframe[name="editor-canvas"]' );
		const doc = frame && frame.contentDocument ? frame.contentDocument : document;
		const be = select( 'core/block-editor' );
		if ( doc && be ) {
			decorateRootAttrs( doc, be.getBlocks() );
			decorateTables( doc, be.getBlocks() );
			decorateSlots( doc, be.getBlocks() );
			decorateImages( doc, be.getBlocks() );
			decoratePaneHeads( doc, be.getBlocks() );
			decorateHeadIcons( doc, be.getBlocks() );
		}
	}

	let timer = null;
	subscribe( function () {
		clearTimeout( timer );
		timer = setTimeout( function () {
			refresh();
			decorate();
		}, 400 );
	} );

	// 본문 폭: 편집기 안 글 제목의 폭을 재서 --wpl-cw 로 둔다(editor.css 가 글 바로 아래 패턴 상자를 그 폭 가운데에 놓는다)
	( function () {
		let last = '';
		function measure() {
			const ifr = document.querySelector( 'iframe[name="editor-canvas"]' );
			const doc = ifr && ifr.contentDocument ? ifr.contentDocument : document;
			const title = doc.querySelector( '.editor-post-title, .wp-block-post-title' );
			const root = doc.querySelector( '.is-root-container' );
			if ( ! title || ! root || ! doc.documentElement ) {
				return;
			}
			const w = Math.round( title.getBoundingClientRect().width );
			const v = w > 0 ? w + 'px' : '';
			if ( v !== last || doc.documentElement.style.getPropertyValue( '--wpl-cw' ) !== v ) {
				last = v;
				if ( v ) {
					doc.documentElement.style.setProperty( '--wpl-cw', v );
				} else {
					doc.documentElement.style.removeProperty( '--wpl-cw' );
				}
			}
		}
		setInterval( measure, 700 );
	} )();
} )( window.wp );
