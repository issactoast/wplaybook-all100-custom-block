<?php
/**
 * 기본 블록 → 원본(Kadence)과 같은 HTML로 바꿔 그리기.
 *
 * 편집기에서는 기본 블록(문단·그룹·버튼·목록·표·아코디언)으로 다루고,
 * 공개 화면을 그릴 때 블록의 metadata.wpl 에 담긴 "틀"로 원본과 같은 HTML을 만든다.
 * 틀은 HTML 문자열이 아니라 [태그, 속성, 자식...] 배열이며, 정해 둔 태그·속성만 쓴다.
 *
 * @package WPlaybook_All100
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class WPL_All100_Render {

	/** 이 페이지에서 쓰인 uid(원본 CSS 묶음 열쇠)와 종류 */
	public static $uids  = array();
	public static $kinds = array();

	/** 기본 블록 이름별로 우리 틀로 그린 것(ours)과 그대로 둔 것(theirs)의 수 */
	private static $ours   = array();
	private static $theirs = array();

	/** 틀을 입힐 수 있는 기본 블록 */
	const CORE_BLOCKS = array(
		'core/paragraph', 'core/heading', 'core/group', 'core/buttons', 'core/button', 'core/image', 'core/separator',
		'core/list', 'core/list-item', 'core/table', 'core/accordion', 'core/accordion-item', 'core/accordion-heading', 'core/accordion-panel',
	);

	/** 틀에 쓸 수 있는 태그 */
	const TAGS = array(
		'div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'button', 'ul', 'ol', 'li', 'figure', 'figcaption',
		'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'hr', 'mark', 'strong', 'em', 's', 'br', 'nav',
		'svg', 'path', 'polyline', 'polygon', 'line', 'circle', 'rect', 'g', 'ellipse',
	);

	/** 틀에 쓸 수 있는 속성(data-*, aria-* 는 따로 허용) */
	const ATTRS = array(
		'class', 'style', 'role', 'type', 'scope', 'colspan', 'rowspan', 'tabindex',
		'viewbox', 'xmlns', 'width', 'height', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
		'd', 'points', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'transform', 'focusable', 'fill-rule', 'clip-rule',
	);

	/** 기본 블록이 스스로 붙이는 구조용 클래스(원본 HTML에는 넣지 않는다) */
	private static function is_core_class( $c ) {
		return 0 === strpos( $c, 'wp-block-' ) || 0 === strpos( $c, 'is-layout-' ) || 0 === strpos( $c, 'wp-container-' )
			|| 0 === strpos( $c, 'wp-elements-' ) || 0 === strpos( $c, 'size-' ) || in_array( $c, array( 'has-alpha-channel-opacity', 'wp-element-button', 'has-fixed-layout', 'is-nowrap' ), true );
	}

	public static function init() {
		// 문단은 기본이 render_block_core/paragraph 에서 wp-block-paragraph 클래스를 붙이므로 그 뒤에,
		// 나머지는 기본의 덧씌우기(예: 클래식 테마의 그룹 안쪽 div)보다 앞에 바꾼다.
		add_filter( 'render_block', array( __CLASS__, 'render_generic' ), 20, 2 );
		add_filter( 'render_block_core/paragraph', array( __CLASS__, 'render' ), 20, 2 );
		// 블록 테마는 쓰인 블록의 기본 CSS만 따로 싣는다. 우리 틀로 바꾼 블록의 기본 CSS
		// (예: 버튼의 box-sizing)는 원본(Kadence) 페이지에 없으므로, 그 블록이 모두 우리 것이면 뺀다.
		add_action( 'wp_print_styles', array( __CLASS__, 'drop_core_styles' ), 1 );
		add_action( 'wp_print_footer_scripts', array( __CLASS__, 'drop_core_styles' ), 1 );
	}

	public static function drop_core_styles() {
		foreach ( array_keys( self::$ours ) as $name ) {
			if ( ! empty( self::$theirs[ $name ] ) ) {
				continue;
			}
			wp_dequeue_style( 'wp-block-' . substr( $name, 5 ) );
		}
	}

	public static function render_generic( $html, $block ) {
		if ( isset( $block['blockName'] ) && 'core/paragraph' === $block['blockName'] ) {
			return $html;
		}
		if ( ! isset( $block['blockName'] ) || ! in_array( $block['blockName'], self::CORE_BLOCKS, true ) ) {
			return $html;
		}
		return self::render( $html, $block );
	}

	/** metadata.wpl 이 있는 블록만 바꾼다 */
	public static function render( $html, $block ) {
		$w    = isset( $block['attrs']['metadata']['wpl'] ) ? $block['attrs']['metadata']['wpl'] : null;
		$name = isset( $block['blockName'] ) ? (string) $block['blockName'] : '';
		if ( ! is_array( $w ) || empty( $w['k'] ) ) {
			if ( $name ) {
				self::$theirs[ $name ] = true;
			}
			return $html;
		}
		if ( $name ) {
			self::$ours[ $name ] = true;
		}
		$kind = (string) $w['k'];
		self::$kinds[ $kind ] = true;
		foreach ( self::uids_of( $w ) as $u ) {
			self::$uids[ $u ] = true;
		}
		$t = isset( $w['t'] ) && is_array( $w['t'] ) ? $w['t'] : null;
		if ( ! $t ) {
			return $html;
		}

		switch ( $kind ) {
			case 'heading':
				$r = self::root( $html );
				if ( ! $r ) {
					return $html;
				}
				return self::build( $t, $r['inner'], array( 'tag' => $r['tag'], 'class' => $r['class'], 'style' => $r['style'] ) );

			case 'button':
				return self::render_button( $html, $t );

			case 'image':
				return self::render_image( $html, $t );

			case 'panehead':
				if ( preg_match( '#<span class="wp-block-accordion-heading__toggle-title">(.*?)</span>#s', $html, $m ) ) {
					return self::build( $t, $m[1], array() );
				}
				return $html;

			case 'listitem':
				$r = self::root( $html );
				if ( ! $r ) {
					return $html;
				}
				return self::build( $t, $r['inner'], array( 'class' => $r['class'], 'style' => $r['style'] ) );

			case 'iconlist':
				$r = self::root( $html );
				if ( ! $r ) {
					return $html;
				}
				$inner = $r['inner'];
				// 편집기에서 새로 추가한 항목(틀 없음)은 목록의 기본 항목 틀로 그린다
				if ( ! empty( $w['it'] ) && is_array( $w['it'] ) ) {
					$it    = $w['it'];
					$inner = preg_replace_callback(
						'#<li>(.*?)</li>#s',
						function ( $m ) use ( $it ) {
							return WPL_All100_Render::build( $it, $m[1], array() );
						},
						$inner
					);
				}
				return self::build( $t, $inner, array( 'class' => $r['class'], 'style' => $r['style'] ) );

			case 'table':
				return self::render_table( $html, $t, isset( $w['rows'] ) ? $w['rows'] : array() );

			case 'spacer':
				return self::build( $t, '', array() );

			default: // column, row, showmore, buttons, accordion, pane, panel
				$r = self::root( $html );
				if ( ! $r ) {
					return $html;
				}
				return self::build( $t, $r['inner'], array( 'class' => $r['class'], 'style' => $r['style'] ) );
		}
	}

	/** 블록이 쓰는 원본 CSS 열쇠(uid): 하나(문자열) 또는 여러 개(배열) */
	public static function uids_of( $w ) {
		$u = isset( $w['u'] ) ? $w['u'] : array();
		$u = is_array( $u ) ? $u : array( $u );
		return array_values( array_filter( array_map( 'strval', $u ), function ( $x ) {
			return '' !== $x && preg_match( '/^[A-Za-z0-9_-]+$/', $x );
		} ) );
	}

	/**
	 * 기본 블록 HTML의 바깥 태그를 읽는다: 태그 이름, 사용자 클래스(구조용 제외), style, 안쪽 HTML.
	 */
	public static function root( $html ) {
		$html = trim( $html );
		if ( ! preg_match( '#^<([a-z][a-z0-9]*)(\s[^>]*)?>#i', $html, $m ) ) {
			return null;
		}
		$tag   = strtolower( $m[1] );
		$attrs = isset( $m[2] ) ? $m[2] : '';
		$close = '</' . $tag . '>';
		$end   = strripos( $html, $close );
		$inner = false === $end ? substr( $html, strlen( $m[0] ) ) : substr( $html, strlen( $m[0] ), $end - strlen( $m[0] ) );
		return array(
			'tag'   => $tag,
			'class' => self::user_classes( self::attr( $attrs, 'class' ) ),
			'style' => self::attr( $attrs, 'style' ),
			'inner' => $inner,
			'attrs' => $attrs,
		);
	}

	public static function attr( $attrs, $name ) {
		if ( preg_match( '#\s' . preg_quote( $name, '#' ) . '="([^"]*)"#i', ' ' . $attrs, $m ) ) {
			return html_entity_decode( $m[1], ENT_QUOTES, 'UTF-8' );
		}
		return '';
	}

	private static function user_classes( $class ) {
		$out = array();
		foreach ( preg_split( '/\s+/', trim( (string) $class ) ) as $c ) {
			if ( '' !== $c && ! self::is_core_class( $c ) ) {
				$out[] = $c;
			}
		}
		return implode( ' ', $out );
	}

	/** 버튼: 링크(주소·새 창·rel)와 글자는 기본 버튼 값, 모양은 원본 틀 */
	private static function render_button( $html, $t ) {
		$wrap = self::root( $html );
		if ( ! $wrap ) {
			return $html;
		}
		$el = self::root( $wrap['inner'] );
		if ( ! $el ) {
			return $html;
		}
		$href   = self::attr( $el['attrs'], 'href' );
		$target = self::attr( $el['attrs'], 'target' );
		$rel    = self::attr( $el['attrs'], 'rel' );
		$tag    = 'button' === $t[0] ? 'button' : ( '' !== $href ? 'a' : 'span' );
		$link   = array();
		if ( 'a' === $tag ) {
			$link['href'] = $href;
			if ( '' !== $target ) {
				$link['target'] = $target;
			}
			if ( '' !== $rel ) {
				$link['rel'] = $rel;
			}
		}
		$class = trim( $wrap['class'] . ' ' . $el['class'] );
		$style = trim( $wrap['style'] . ';' . $el['style'], '; ' );
		return self::build( $t, $el['inner'], array( 'tag' => $tag, 'class' => $class, 'style' => $style, 'link' => $link ) );
	}

	/** 이미지: 주소·대체글·크기 속성은 기본 이미지 값, 감싸는 틀은 원본 */
	private static function render_image( $html, $t ) {
		$img = '';
		if ( preg_match( '#<img\s[^>]*>#i', $html, $m ) ) {
			$img = $m[0];
		}
		$cap = '';
		if ( preg_match( '#<figcaption[^>]*>(.*?)</figcaption>#s', $html, $m ) ) {
			$cap = $m[1];
		}
		$link = array();
		if ( preg_match( '#<a\s([^>]*)>\s*<img#i', $html, $m ) ) {
			$link['href'] = self::attr( $m[1], 'href' );
			$tg           = self::attr( $m[1], 'target' );
			$rl           = self::attr( $m[1], 'rel' );
			if ( $tg ) {
				$link['target'] = $tg;
			}
			if ( $rl ) {
				$link['rel'] = $rl;
			}
		}
		$r = self::root( $html );
		return self::build( $t, $cap, array( 'img' => $img, 'imglink' => $link, 'class' => $r ? $r['class'] : '', 'style' => $r ? $r['style'] : '' ) );
	}

	/** 표: 칸 내용은 기본 표, 줄·칸의 모양은 원본 틀(줄·칸이 늘면 마지막 틀을 이어 쓴다) */
	private static function render_table( $html, $t, $rows ) {
		if ( ! preg_match_all( '#<tr[^>]*>(.*?)</tr>#s', $html, $trs ) ) {
			return $html;
		}
		$out = '';
		foreach ( $trs[1] as $ri => $tr_html ) {
			$rt = ! empty( $rows ) ? $rows[ min( $ri, count( $rows ) - 1 ) ] : array( 'r' => array( 'tr', array() ), 'c' => array() );
			preg_match_all( '#<(td|th)(\s[^>]*)?>(.*?)</\1>#s', $tr_html, $cells, PREG_SET_ORDER );
			$cells_html = '';
			foreach ( $cells as $ci => $cell ) {
				$ct = ! empty( $rt['c'] ) ? $rt['c'][ min( $ci, count( $rt['c'] ) - 1 ) ] : array( $cell[1], array(), '$' );
				$attrs = isset( $cell[2] ) ? $cell[2] : '';
				$extra = array( 'tag' => $cell[1] );
				$scope = self::attr( $attrs, 'scope' );
				$ct[1] = is_array( $ct[1] ) ? $ct[1] : array();
				unset( $ct[1]['scope'] );
				if ( '' !== $scope ) {
					$ct[1]['scope'] = $scope;
				}
				foreach ( array( 'colspan', 'rowspan' ) as $span ) {
					$v = self::attr( $attrs, $span );
					if ( '' !== $v ) {
						$ct[1][ $span ] = $v;
					}
				}
				$extra['style'] = self::attr( $attrs, 'style' );
				$cells_html    .= "\n" . self::build( $ct, $cell[3], $extra );
			}
			$out .= "\n" . self::build( $rt['r'], '', array(), $cells_html . "\n" );
		}
		$r = self::root( $html );
		return self::build( $t, $out, array( 'class' => $r ? $r['class'] : '', 'style' => $r ? $r['style'] : '' ) );
	}

	/**
	 * 틀 → HTML.
	 *
	 * @param array  $node   [태그, 속성, 자식...] (맨 바깥 노드)
	 * @param string $content "$" 자리에 들어갈 HTML(기본 블록이 만든 것)
	 * @param array  $root    맨 바깥 요소에 덧붙일 것: tag, class, style, link
	 * @param string $append  맨 바깥 요소 끝에 덧붙일 HTML(표 줄의 칸들)
	 */
	public static function build( $node, $content, $root = array(), $append = '' ) {
		return self::node( $node, $content, $root, true, $append );
	}

	private static function node( $node, $content, $root, $is_root, $append = '' ) {
		if ( '$' === $node ) {
			return $content;
		}
		if ( is_string( $node ) ) {
			return esc_html( $node );
		}
		if ( ! is_array( $node ) || ! isset( $node[0] ) || ! is_string( $node[0] ) ) {
			return '';
		}
		if ( '@img' === $node[0] ) {
			return self::img( isset( $root['img'] ) ? $root['img'] : '', isset( $node[1]['class'] ) ? $node[1]['class'] : '', isset( $root['imglink'] ) ? $root['imglink'] : array() );
		}
		$tag = strtolower( $node[0] );
		if ( $is_root && ! empty( $root['tag'] ) ) {
			$tag = strtolower( $root['tag'] );
		}
		if ( ! in_array( $tag, self::TAGS, true ) ) {
			return '';
		}
		$attrs = isset( $node[1] ) && is_array( $node[1] ) ? $node[1] : array();
		if ( $is_root ) {
			// 워플 패턴 범위 표시: 이 안에서는 테마와 상관없이 워플 색을 쓴다(WPL_All100_Assets::scoped_palette_css)
			$attrs['class'] = self::merge_class( isset( $attrs['class'] ) ? $attrs['class'] : '', 'wpl-k' );
			if ( ! empty( $root['class'] ) ) {
				$attrs['class'] = self::merge_class( isset( $attrs['class'] ) ? $attrs['class'] : '', $root['class'] );
			}
			if ( ! empty( $root['style'] ) ) {
				$attrs['style'] = trim( ( isset( $attrs['style'] ) ? rtrim( $attrs['style'], '; ' ) . ';' : '' ) . $root['style'] );
			}
		}
		$out = '<' . $tag;
		if ( $is_root && ! empty( $root['link'] ) ) {
			foreach ( $root['link'] as $k => $v ) {
				$out .= ' ' . $k . '="' . ( 'href' === $k ? esc_url( $v ) : esc_attr( $v ) ) . '"';
			}
		}
		foreach ( $attrs as $k => $v ) {
			$k = strtolower( (string) $k );
			if ( ! in_array( $k, self::ATTRS, true ) && ! preg_match( '/^(data|aria)-[a-z0-9_-]+$/', $k ) ) {
				continue;
			}
			if ( 'style' === $k ) {
				$v = self::safe_style( (string) $v );
				if ( '' === $v ) {
					continue;
				}
			}
			$name = 'viewbox' === $k ? 'viewBox' : $k;
			$out .= ' ' . $name . '="' . esc_attr( (string) $v ) . '"';
		}
		$void = in_array( $tag, array( 'br', 'hr', 'path', 'polyline', 'polygon', 'line', 'circle', 'rect', 'ellipse' ), true );
		if ( $void && count( $node ) <= 2 ) {
			return $out . ( in_array( $tag, array( 'br', 'hr' ), true ) ? '/>' : '></' . $tag . '>' );
		}
		$out .= '>';
		$n = count( $node );
		for ( $i = 2; $i < $n; $i++ ) {
			$out .= self::node( $node[ $i ], $content, $root, false );
		}
		return $out . $append . '</' . $tag . '>';
	}

	private static function merge_class( $a, $b ) {
		$list = array_merge( preg_split( '/\s+/', trim( $a ) ), preg_split( '/\s+/', trim( $b ) ) );
		return implode( ' ', array_values( array_unique( array_filter( $list ) ) ) );
	}

	/** 원본 틀의 style 값: 위험한 것만 막는다(원본 값 그대로 유지) */
	private static function safe_style( $v ) {
		$v = trim( $v );
		if ( preg_match( '/expression\s*\(|javascript:|url\s*\(|[<>]|\\\\/i', $v ) ) {
			return '';
		}
		return $v;
	}

	/** 기본 이미지의 <img>를 원본 클래스로 다시 쓴다(주소·대체글·srcset 등은 그대로) */
	private static function img( $img, $class, $link ) {
		if ( '' === $img ) {
			return '';
		}
		$p = new WP_HTML_Tag_Processor( $img );
		if ( ! $p->next_tag( 'img' ) ) {
			return '';
		}
		// 원본 틀의 wp-image-번호는 버리고 기본 이미지의 것(바꾼 사진 번호)을 쓴다
		$tpl = array();
		foreach ( preg_split( '/\s+/', trim( (string) $class ) ) as $c ) {
			if ( '' !== $c && 0 !== strpos( $c, 'wp-image-' ) ) {
				$tpl[] = $c;
			}
		}
		$p->set_attribute( 'class', self::merge_class( implode( ' ', $tpl ), (string) $p->get_attribute( 'class' ) ) );
		$html = $p->get_updated_html();
		if ( ! empty( $link['href'] ) ) {
			$a = '<a href="' . esc_url( $link['href'] ) . '"';
			if ( ! empty( $link['target'] ) ) {
				$a .= ' target="' . esc_attr( $link['target'] ) . '"';
			}
			if ( ! empty( $link['rel'] ) ) {
				$a .= ' rel="' . esc_attr( $link['rel'] ) . '"';
			}
			$html = $a . '>' . $html . '</a>';
		}
		return $html;
	}
}
