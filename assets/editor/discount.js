/**
 * 워플 커스텀 블록: 상품 박스 할인율 자동 계산 (편집기 전용)
 *
 * 상품 박스의 가격 줄은 [할인율][<s>원래 금액</s>][세일 금액] 세 칸이거나
 * [할인율 <s>원래 금액</s>][세일 금액] 두 칸이다(기본형).
 * 편집기에서 원래 금액이나 세일 금액을 고치면 할인율 칸을 다시 계산해 글에 저장한다.
 * 할인율은 금액에서만 나온다: 할인율 칸을 직접 고치면 계산한 값으로 되돌린다.
 * - 처음 열었을 때·패턴을 넣었을 때는 아무것도 바꾸지 않는다(이미 쓴 글은 고치기 전엔 그대로).
 * 본문의 가격 칸(할인율·원래 금액·현재 가격)은 편집기에서 잠가 직접 고칠 수 없고, 누르면 가격 줄이 골라진다.
 * 설정 칸의 '가격 · 할인' 패널: 할인 표시를 끄면 할인율·원래 금액 칸에 wpl-discount-off 클래스를 붙여
 * 편집기와 공개 화면 모두에서 숨긴다(글 내용은 그대로 남아 다시 켜면 돌아온다).
 * - 금액을 숫자로 읽을 수 없거나 세일 금액이 원래 금액보다 작지 않으면 건드리지 않는다.
 * - 소수점 아래는 버린다(15,000원 → 10,360원 = 30%).
 * Kadence 블록(kadence/advancedheading)과 기본 블록(core/paragraph) 모두 같은 방식으로 다룬다.
 * 아마존 상품 박스도 같은 방식으로 다룬다(비어 있는 할인율 칸은 금액을 고칠 때 채운다).
 */
( function ( wp ) {
	if ( ! wp || ! wp.data ) {
		return;
	}
	const { select, dispatch, subscribe } = wp.data;
	const STORE = 'core/block-editor';
	const TEXT = [ 'core/paragraph', 'core/heading', 'kadence/advancedheading' ];
	const PCT = /^\s*-?\s*\d+(?:\.\d+)?\s*%\s*$/;

	function html( b ) {
		const c = b && b.attributes ? b.attributes.content : '';
		return c == null ? '' : String( c );
	}
	function plain( s ) {
		return String( s )
			.replace( /<[^>]*>/g, '' )
			.replace( /&nbsp;|&#160;/g, ' ' )
			.replace( /&amp;/g, '&' );
	}

	// "15,000원" → 15000, "$16.59" → 16.59, "16,59 €" → 16.59. 읽을 수 없으면 NaN
	function money( text ) {
		const t = plain( text );
		if ( /\d\s*[만천억]/.test( t ) ) {
			return NaN;
		}
		const m = t.match( /\d[\d.,]*/ );
		if ( ! m ) {
			return NaN;
		}
		let s = m[ 0 ].replace( /[.,]+$/, '' );
		const hasC = s.indexOf( ',' ) >= 0;
		const hasD = s.indexOf( '.' ) >= 0;
		if ( hasC && hasD ) {
			const dec = s.lastIndexOf( ',' ) > s.lastIndexOf( '.' ) ? ',' : '.';
			s = s.split( dec === ',' ? '.' : ',' ).join( '' ).replace( ',', '.' );
		} else if ( hasC ) {
			s = /^\d{1,3}(,\d{3})+$/.test( s ) ? s.split( ',' ).join( '' ) : s.replace( ',', '.' );
		} else if ( ( s.match( /\./g ) || [] ).length > 1 ) {
			s = s.split( '.' ).join( '' );
		}
		const n = parseFloat( s );
		return isFinite( n ) ? n : NaN;
	}

	// 태그 밖 글자에서만 처음 나오는 "숫자%"의 숫자를 바꾼다. 바꿀 곳이 없으면 null
	function replacePct( h, n ) {
		let done = false;
		const out = h.replace( /(<[^>]*>)|([^<]+)/g, function ( all, tag, text ) {
			if ( tag || done ) {
				return all;
			}
			return text.replace( /\d+(?:\.\d+)?(?=\s*%)/, function () {
				done = true;
				return String( n );
			} );
		} );
		return done ? out : null;
	}

	// 형제 블록들에서 가격 줄을 찾는다
	function findRow( kids ) {
		if ( kids.length < 2 || kids.length > 4 ) {
			return null;
		}
		for ( let i = 0; i < kids.length; i++ ) {
			if ( TEXT.indexOf( kids[ i ].name ) < 0 ) {
				return null;
			}
		}
		for ( let k = 0; k < kids.length - 1; k++ ) {
			const h = html( kids[ k ] );
			const at = h.search( /<s[\s>]/i );
			if ( at < 0 ) {
				continue;
			}
			const sale = kids[ k + 1 ];
			if ( plain( h.slice( h.indexOf( '</s>' ) + 4 ) ).trim() ) {
				return null; // 세일 금액이 같은 칸에 있는 형태(아마존 기본형 '판매가: <s>원래</s> 세일')는 할인율 자리가 없다
			}
			const before = plain( h.slice( 0, at ) );
			if ( PCT.test( before ) ) {
				return { pct: kids[ k ], inline: true, orig: kids[ k ], sale: sale };
			}
			if ( ! before.trim() && k > 0 ) {
				const p = plain( html( kids[ k - 1 ] ) );
				if ( ! p.trim() || PCT.test( p ) ) {
					return { pct: kids[ k - 1 ], inline: false, orig: kids[ k ], sale: sale };
				}
			}
			return null;
		}
		return null;
	}

	function origText( row ) {
		const h = html( row.orig );
		const m = h.match( /<s[\s>][\s\S]*?<\/s>/i );
		return m ? m[ 0 ] : '';
	}

	// 가격 칸은 본문에서 직접 고칠 수 없게 잠근다(설정 칸의 '가격 · 할인'에서만 고친다).
	// 잠근 칸을 누르면 가격 줄이 골라져 패널이 열린다. 잠금은 편집기 상태일 뿐 글에는 저장되지 않는다.
	const locked = new Map(); // 칸 → 가격 줄
	function lockCells( live ) {
		const sel = select( STORE );
		const d = dispatch( STORE );
		if ( ! d.setBlockEditingMode || ! sel.getBlockEditingMode ) {
			return;
		}
		const want = new Map();
		live.forEach( function ( rowId ) {
			const b = sel.getBlock( rowId );
			const r = b ? findRow( b.innerBlocks || [] ) : null;
			if ( r ) {
				[ r.pct, r.orig, r.sale ].forEach( function ( c ) {
					want.set( c.clientId, rowId );
				} );
			}
		} );
		busy = true;
		try {
			locked.forEach( function ( rowId, id ) {
				if ( ! want.has( id ) ) {
					locked.delete( id );
					if ( sel.getBlock( id ) && d.unsetBlockEditingMode ) {
						d.unsetBlockEditingMode( id );
					}
				}
			} );
			want.forEach( function ( rowId, id ) {
				if ( ! locked.has( id ) ) {
					locked.set( id, rowId );
					d.setBlockEditingMode( id, 'disabled' );
				}
			} );
		} finally {
			busy = false;
		}
	}

	// 잠근 칸은 마우스가 통과하므로, 그 자리를 누르면 가격 줄을 골라 패널을 연다
	function onDown( e ) {
		if ( ! locked.size || e.button !== 0 ) {
			return;
		}
		const doc = e.currentTarget;
		let hit = null;
		locked.forEach( function ( rowId, id ) {
			if ( hit ) {
				return;
			}
			const n = doc.getElementById( 'block-' + id );
			if ( ! n || ! n.getClientRects().length ) {
				return;
			}
			const r = n.getBoundingClientRect();
			if ( e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom ) {
				hit = rowId;
			}
		} );
		if ( hit ) {
			e.preventDefault();
			e.stopPropagation();
			dispatch( STORE ).selectBlock( hit );
		}
	}
	function hook() {
		[ document ].concat( Array.prototype.map.call( document.querySelectorAll( 'iframe[name="editor-canvas"]' ), function ( f ) {
			try {
				return f.contentDocument;
			} catch ( err ) {
				return null;
			}
		} ) ).forEach( function ( doc ) {
			if ( doc && ! doc.wplPriceLock ) {
				doc.wplPriceLock = true;
				doc.addEventListener( 'mousedown', onDown, true );
			}
		} );
	}
	setInterval( hook, 1000 );

	const seen = new Map(); // 줄(부모 블록) → "원래|세일" 마지막 값
	const singleSeen = new Set(); // 한 번 본 한 칸 가격 블록

	// 한 칸 가격: "판매가: [N% ]<s>원래 금액</s> 현재 가격 …"(아마존 기본형). 할인 표시를 끄면
	// 할인율과 원래 금액을 <span class="wpl-discount-off">로 감싸 숨긴다. 아니면 null
	const OFF_OPEN = '<span class="wpl-discount-off">';
	function single( b ) {
		if ( ! b || TEXT.indexOf( b.name ) < 0 ) {
			return null;
		}
		const h = html( b );
		const at = h.search( /<s[\s>]/i );
		const end = at < 0 ? -1 : h.indexOf( '</s>', at );
		if ( end < 0 ) {
			return null;
		}
		let before = h.slice( 0, at );
		let after = h.slice( end + 4 );
		let off = false;
		const wo = before.match( /<span class="wpl-discount-off">([^<]*)$/ );
		if ( wo && /^<\/span>/.test( after ) ) {
			off = true;
			before = before.slice( 0, wo.index ) + wo[ 1 ];
			after = after.slice( 7 );
		}
		const saleText = plain( after ).split( '[' )[ 0 ];
		if ( ! /\d/.test( saleText ) ) {
			return null;
		}
		const pm = before.match( /(\d+(?:\.\d+)?%\s*)$/ );
		const pct = pm ? pm[ 1 ] : '';
		const sHtml = h.slice( at, end + 4 );
		const o = money( sHtml );
		const sv = money( saleText );
		const n = o > 0 && sv >= 0 && sv < o ? Math.floor( ( ( o - sv ) / o ) * 100 + 1e-9 ) : 0;
		return { pre: pct ? before.slice( 0, before.length - pct.length ) : before, pct: pct, sHtml: sHtml, after: after, off: off, n: n >= 1 ? n : 0 };
	}
	function joinSingle( p ) {
		const mid = p.pct + p.sHtml;
		return p.pre + ( p.off ? OFF_OPEN + mid + '</span>' : mid ) + p.after;
	}
	let lastBlocks = null;
	let busy = false;

	function visit( blocks, live, changes ) {
		blocks.forEach( function ( b ) {
			const kids = b.innerBlocks || [];
			// 한 칸 가격(아마존 기본형): 처음 볼 때 할인율이 없으면 원래 금액 앞에 넣는다
			const one = kids.length ? null : single( b );
			if ( one && ! singleSeen.has( b.clientId ) ) {
				singleSeen.add( b.clientId );
				if ( ! one.pct && ! one.off && one.n ) {
					changes.push( [ b.clientId, joinSingle( Object.assign( {}, one, { pct: one.n + '% ' } ) ) ] );
				}
			}
			if ( kids.length ) {
				const row = findRow( kids );
				if ( row ) {
					live.add( b.clientId );
					const o = money( origText( row ) );
					const s = money( html( row.sale ) );
					const key = o + '|' + s;
					const cur = html( row.pct );
					// 인라인형은 할인율과 원래 금액이 한 칸이라 할인율 부분만 비교한다
					const pctNow = row.inline ? plain( cur.slice( 0, cur.search( /<s[\s>]/i ) ) ) : cur;
					const prev = seen.get( b.clientId );
					seen.set( b.clientId, { key: key, pct: pctNow } );
					// 비어 있는 할인율 칸(아마존 박스)은 처음 볼 때 채운다: 할인율·원래 금액·현재 가격이 기본으로 다 보이게
					const fresh = ! prev && ! row.inline && ! plain( cur ).trim() && ! hasOff( row.pct );
					// 금액이나 할인율 칸이 바뀌면 할인율을 금액에서 다시 계산한다(되돌리기처럼 함께 바뀌어 이미 맞으면 그대로)
					if ( ( fresh || ( prev && ( prev.key !== key || prev.pct !== pctNow ) ) ) && o > 0 && s >= 0 && s < o ) {
						const n = Math.floor( ( ( o - s ) / o ) * 100 + 1e-9 );
						if ( n >= 1 ) {
							let next;
							if ( row.inline || plain( cur ).trim() ) {
								next = replacePct( cur, n );
							} else {
								next = n + '%';
							}
							if ( next !== null && next !== cur ) {
								changes.push( [ row.pct.clientId, next ] );
								seen.set( b.clientId, {
									key: key,
									pct: row.inline ? plain( next.slice( 0, next.search( /<s[\s>]/i ) ) ) : next,
								} );
							}
						}
					}
				}
				visit( kids, live, changes );
			}
		} );
	}

	function check() {
		if ( busy ) {
			return;
		}
		const be = select( STORE );
		if ( ! be || ! be.getBlocks ) {
			return;
		}
		const blocks = be.getBlocks();
		if ( blocks === lastBlocks ) {
			return;
		}
		lastBlocks = blocks;
		const live = new Set();
		const changes = [];
		visit( blocks, live, changes );
		seen.forEach( function ( v, id ) {
			if ( ! live.has( id ) ) {
				seen.delete( id );
			}
		} );
		lockCells( live );
		if ( ! changes.length ) {
			return;
		}
		busy = true;
		try {
			const d = dispatch( STORE );
			changes.forEach( function ( c ) {
				// 금액을 고친 것과 같은 되돌리기 단계로 묶는다
				if ( d.__unstableMarkNextChangeAsNotPersistent ) {
					d.__unstableMarkNextChangeAsNotPersistent();
				}
				d.updateBlockAttributes( c[ 0 ], { content: c[ 1 ] } );
			} );
		} finally {
			busy = false;
			lastBlocks = select( STORE ).getBlocks();
		}
	}

	subscribe( check );

	// ---------- 설정 칸: 가격 · 할인 ----------
	const OFF = 'wpl-discount-off';
	const hooks = wp.hooks;
	const compose = wp.compose;
	const element = wp.element;
	const comps = wp.components;
	const be = wp.blockEditor;

	function hasOff( b ) {
		return ( ' ' + ( ( b.attributes && b.attributes.className ) || '' ) + ' ' ).indexOf( ' ' + OFF + ' ' ) >= 0;
	}
	function withClass( cls, on ) {
		const list = String( cls || '' ).split( /\s+/ ).filter( function ( c ) {
			return c && c !== OFF;
		} );
		if ( on ) {
			list.push( OFF );
		}
		return list.join( ' ' ) || undefined;
	}
	// 고른 블록이 가격 줄(부모)이거나 그 안의 칸이면 가격 줄을 돌려준다
	function rowFor( sel, id ) {
		const parents = sel.getBlockParents( id );
		const cands = [ id ];
		if ( parents.length ) {
			cands.push( parents[ parents.length - 1 ] );
		}
		for ( let k = 0; k < cands.length; k++ ) {
			const b = sel.getBlock( cands[ k ] );
			const row = b && b.innerBlocks ? findRow( b.innerBlocks ) : null;
			if ( row ) {
				return row;
			}
		}
		return null;
	}
	function token( text ) {
		const m = plain( text ).match( /\d[\d.,]*/ );
		return m ? m[ 0 ].replace( /[.,]+$/, '' ) : '';
	}
	// 글자(태그 밖)에서 처음 나오는 금액 숫자를 v로. 숫자가 없으면 첫 글자 앞에 넣는다
	function setNum( h, v ) {
		const old = token( h );
		let val = String( v ).trim();
		const bare = val.replace( /,/g, '' );
		if ( /^\d+$/.test( bare ) && ( old.indexOf( ',' ) >= 0 || /원/.test( plain( h ) ) ) ) {
			val = bare.replace( /\B(?=(\d{3})+(?!\d))/g, ',' );
		}
		let done = false;
		const rep = function ( re ) {
			return h.replace( /(<[^>]*>)|([^<]+)/g, function ( all, tag, text ) {
				if ( tag || done || ! re.test( text ) ) {
					return all;
				}
				done = true;
				return re === NUM ? text.replace( /\d[\d.,]*\d|\d/, val ) : text.replace( /^(\s*)/, '$1' + val );
			} );
		};
		const NUM = /\d/;
		let out = rep( NUM );
		if ( ! done ) {
			out = rep( /\S/ );
		}
		return done ? out : h + val;
	}
	function setOrig( h, v ) {
		const m = h.match( /(<s[\s>][\s\S]*?<\/s>)/i );
		return m ? h.replace( m[ 1 ], setNum( m[ 1 ], v ) ) : h;
	}

	const el = element.createElement;
	function PricePanel( props ) {
		const one = wp.data.useSelect( function ( sel ) {
			const b = sel( STORE ).getBlock( props.clientId );
			return b && ! ( b.innerBlocks || [] ).length && single( b ) ? html( b ) : null;
		}, [ props.clientId ] );
		const row = wp.data.useSelect( function ( sel ) {
			const r = rowFor( sel( STORE ), props.clientId );
			if ( ! r ) {
				return null;
			}
			return {
				pct: r.pct.clientId,
				orig: r.orig.clientId,
				sale: r.sale.clientId,
				inline: r.inline,
				off: hasOff( r.pct ),
				empty: ! r.inline && ! plain( html( r.pct ) ).trim(),
				pctCls: r.pct.attributes.className || '',
				origCls: r.orig.attributes.className || '',
				origHtml: html( r.orig ),
				saleHtml: html( r.sale ),
			};
		}, [ props.clientId ] );
		const d = wp.data.useDispatch( STORE );
		if ( ! row && one !== null ) {
			return el( SinglePanel, { clientId: props.clientId, h: one, d: d } );
		}
		if ( ! row ) {
			return null;
		}
		const o = money( origText( { orig: { attributes: { content: row.origHtml } } } ) );
		const s = money( row.saleHtml );
		const ok = o > 0 && s >= 0 && s < o && Math.floor( ( ( o - s ) / o ) * 100 + 1e-9 ) >= 1;
		const pct = ok ? Math.floor( ( ( o - s ) / o ) * 100 + 1e-9 ) + '%' : '';
		// 할인율 칸이 비어 있으면(예전 아마존 박스) 꺼진 것으로 보고, 켜면 계산한 할인율을 채운다
		const shown = ! row.off && ! row.empty;
		function toggle( on ) {
			const a = { className: withClass( row.pctCls, ! on ) };
			if ( on && row.empty && ok ) {
				a.content = pct;
			}
			d.updateBlockAttributes( row.pct, a );
			if ( ! row.inline ) {
				d.updateBlockAttributes( row.orig, { className: withClass( row.origCls, ! on ) } );
			}
		}
		const kids = [
			el( comps.ToggleControl, {
				key: 't',
				label: '할인 표시',
				help: shown ? '할인율 · 원래 금액 · 현재 가격을 보여 줍니다.' : row.off ? '현재 가격만 보여 줍니다.' : '할인율 칸이 비어 있습니다. 켜면 할인율을 채웁니다.',
				checked: shown,
				onChange: toggle,
				__nextHasNoMarginBottom: true,
			} ),
		];
		if ( ! row.off ) {
			kids.push( el( comps.TextControl, {
				key: 'o',
				label: '원래 금액',
				value: token( origText( { orig: { attributes: { content: row.origHtml } } } ) ),
				onChange: function ( v ) {
					d.updateBlockAttributes( row.orig, { content: setOrig( html( wp.data.select( STORE ).getBlock( row.orig ) ), v ) } );
				},
				__nextHasNoMarginBottom: true,
			} ) );
		}
		kids.push( el( comps.TextControl, {
			key: 's',
			label: '현재 가격',
			value: token( row.saleHtml ),
			onChange: function ( v ) {
				d.updateBlockAttributes( row.sale, { content: setNum( html( wp.data.select( STORE ).getBlock( row.sale ) ), v ) } );
			},
			__nextHasNoMarginBottom: true,
		} ) );
		if ( ! row.off ) {
			kids.push( el( 'div', { key: 'p', className: 'wpl-price-panel-pct' },
				el( 'div', { style: { fontSize: '11px', fontWeight: 500, textTransform: 'uppercase', marginBottom: '6px' } }, '할인율 (자동 계산)' ),
				el( 'div', { style: { fontSize: '20px', fontWeight: 700 } }, ok ? pct : '—' ),
				ok ? null : el( 'p', { style: { fontSize: '12px', color: '#757575', margin: '6px 0 0' } }, '현재 가격이 원래 금액보다 낮아야 계산됩니다.' )
			) );
		}
		kids.push( el( 'p', { key: 'n', style: { fontSize: '12px', color: '#757575', margin: 0 } }, '본문의 가격 칸은 잠겨 있어 여기서만 고칠 수 있습니다.' ) );
		return el( be.InspectorControls, null,
			el( comps.PanelBody, { title: '가격 · 할인', initialOpen: true },
				el( 'div', { style: { display: 'grid', gap: '16px' } }, kids )
			)
		);
	}

	// 한 칸 가격 패널: 금액을 바꾸면 할인율도 같은 칸에서 다시 계산한다
	function SinglePanel( props ) {
		const p = single( { name: 'core/paragraph', attributes: { content: props.h } } );
		if ( ! p ) {
			return null;
		}
		function save( next ) {
			const q = single( { name: 'core/paragraph', attributes: { content: joinSingle( next ) } } ) || next;
			if ( q.pct ) {
				q.pct = q.n ? q.n + '% ' : '';
			}
			props.d.updateBlockAttributes( props.clientId, { content: joinSingle( q ) } );
		}
		const kids = [
			el( comps.ToggleControl, {
				key: 't',
				label: '할인 표시',
				help: p.off ? '현재 가격만 보여 줍니다.' : '할인율 · 원래 금액 · 현재 가격을 보여 줍니다.',
				checked: ! p.off,
				onChange: function ( on ) {
					save( Object.assign( {}, p, { off: ! on, pct: on && ! p.pct && p.n ? p.n + '% ' : p.pct } ) );
				},
				__nextHasNoMarginBottom: true,
			} ),
		];
		if ( ! p.off ) {
			kids.push( el( comps.TextControl, {
				key: 'o',
				label: '원래 금액',
				value: token( p.sHtml ),
				onChange: function ( v ) {
					save( Object.assign( {}, p, { sHtml: setNum( p.sHtml, v ) } ) );
				},
				__nextHasNoMarginBottom: true,
			} ) );
		}
		kids.push( el( comps.TextControl, {
			key: 's',
			label: '현재 가격',
			value: token( plain( p.after ).split( '[' )[ 0 ] ),
			onChange: function ( v ) {
				save( Object.assign( {}, p, { after: setNum( p.after, v ) } ) );
			},
			__nextHasNoMarginBottom: true,
		} ) );
		if ( ! p.off ) {
			kids.push( el( 'div', { key: 'p' },
				el( 'div', { style: { fontSize: '11px', fontWeight: 500, textTransform: 'uppercase', marginBottom: '6px' } }, '할인율 (자동 계산)' ),
				el( 'div', { style: { fontSize: '20px', fontWeight: 700 } }, p.n ? p.n + '%' : '—' ),
				p.n ? null : el( 'p', { style: { fontSize: '12px', color: '#757575', margin: '6px 0 0' } }, '현재 가격이 원래 금액보다 낮아야 계산됩니다.' )
			) );
		}
		return el( be.InspectorControls, null,
			el( comps.PanelBody, { title: '가격 · 할인', initialOpen: true },
				el( 'div', { style: { display: 'grid', gap: '16px' } }, kids )
			)
		);
	}

	if ( hooks && compose && element && comps && be ) {
		hooks.addFilter( 'editor.BlockEdit', 'wplaybook/price-panel', compose.createHigherOrderComponent( function ( BlockEdit ) {
			return function ( props ) {
				const main = el( BlockEdit, props );
				if ( ! props.isSelected ) {
					return main;
				}
				return el( element.Fragment, null, main, el( PricePanel, { clientId: props.clientId } ) );
			};
		}, 'withWplPricePanel' ) );
	}

	// 확인용(편집기 콘솔): wp.wplDiscount.money('15,000원')
	wp.wplDiscount = { money: money, findRow: findRow, replacePct: replacePct, setNum: setNum, single: single, joinSingle: joinSingle };
} )( window.wp );
