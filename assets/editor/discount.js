/**
 * 워플 커스텀 블록: 상품 박스 할인율 자동 계산 (편집기 전용)
 *
 * 상품 박스의 가격 줄은 [할인율][<s>원래 금액</s>][세일 금액] 세 칸이거나
 * [할인율 <s>원래 금액</s>][세일 금액] 두 칸이다(기본형).
 * 편집기에서 원래 금액이나 세일 금액을 고치면 할인율 칸을 다시 계산해 글에 저장한다.
 * - 처음 열었을 때·패턴을 넣었을 때는 아무것도 바꾸지 않는다(이미 쓴 글은 고치기 전엔 그대로).
 * - 할인율 칸만 직접 고친 경우는 건드리지 않는다.
 * - 금액을 숫자로 읽을 수 없거나 세일 금액이 원래 금액보다 작지 않으면 건드리지 않는다.
 * - 소수점 아래는 버린다(15,000원 → 10,360원 = 30%).
 * Kadence 블록(kadence/advancedheading)과 기본 블록(core/paragraph) 모두 같은 방식으로 다룬다.
 * 아마존 상품 박스는 계산하지 않는다(아마존 제휴는 API로 받은 가격만 보여 줄 수 있어 할인 표시를 더하지 않음).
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
				return null; // 세일 금액이 같은 칸에 있는 형태(아마존 기본형)는 할인율 자리가 없다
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

	// 아마존 상품 박스(겉 블록 클래스 wpl-design-product-amazon-*)인지
	const AMAZON = /wpl-design-product-amazon/;
	function isAmazon( b ) {
		const a = b.attributes || {};
		if ( AMAZON.test( a.className || '' ) ) {
			return true;
		}
		const w = a.metadata && a.metadata.wpl;
		return !! ( w && w.t && AMAZON.test( JSON.stringify( w.t ) ) );
	}

	const seen = new Map(); // 줄(부모 블록) → "원래|세일" 마지막 값
	let lastBlocks = null;
	let busy = false;

	function visit( blocks, live, changes, skip ) {
		blocks.forEach( function ( b ) {
			const kids = b.innerBlocks || [];
			const off = skip || isAmazon( b );
			if ( kids.length ) {
				const row = off ? null : findRow( kids );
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
					// 할인율 칸이 같은 순간에 함께 바뀌었다면(되돌리기·붙여넣기 등) 그대로 둔다
					if ( prev && prev.key !== key && prev.pct === pctNow && o > 0 && s >= 0 && s < o ) {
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
				visit( kids, live, changes, off );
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

	// 확인용(편집기 콘솔): wp.wplDiscount.money('15,000원')
	wp.wplDiscount = { money: money, findRow: findRow, replacePct: replacePct, isAmazon: isAmazon };
} )( window.wp );
