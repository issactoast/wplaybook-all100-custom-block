<?php
/**
 * 편집기 화면: 원본 CSS를 편집기에도 실어 원본과 비슷하게 보이게 한다.
 *
 * 편집기에서는 기본 블록 하나가 원본의 겉 요소와 안쪽 칸(예: .kt-inside-inner-col)을 함께 맡으므로,
 * "겉 > 안쪽 칸" 꼴의 선택자를 한 요소로 바꿔 낸다.
 *
 * @package WPlaybook_All100
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class WPL_All100_Editor {

	public static function init() {
		add_action( 'enqueue_block_editor_assets', array( __CLASS__, 'script' ) );
		add_action( 'enqueue_block_assets', array( __CLASS__, 'styles' ) );
		add_action( 'rest_api_init', array( __CLASS__, 'rest' ) );
	}

	public static function script() {
		wp_enqueue_script( 'wplaybook-all100-editor', WPL_All100_Assets::url( 'assets/editor/editor.js' ), array( 'wp-hooks', 'wp-compose', 'wp-element', 'wp-data', 'wp-api-fetch', 'wp-block-editor' ), WPL_ALL100_VERSION, true );
	}

	/** 편집기 안(iframe)에 원본 공통 CSS·팔레트·편집기 보정 CSS */
	public static function styles() {
		if ( ! is_admin() ) {
			return;
		}
		wp_enqueue_style( 'wplaybook-all100-editor', WPL_All100_Assets::url( 'assets/editor/editor.css' ), array(), WPL_ALL100_VERSION );
		$pal = WPL_All100_Assets::palette_css();
		wp_add_inline_style( 'wplaybook-all100-editor', $pal . self::kind_css() );
	}

	/** 원본 공통 CSS(base + 종류별)를 편집기용으로 바꿔 한 덩어리로(파일이 바뀔 때만 다시 만든다) */
	public static function kind_css() {
		$files = array( 'base' );
		foreach ( WPL_All100_Assets::KIND_CSS as $list ) {
			foreach ( $list as $f ) {
				$files[] = $f;
			}
		}
		$files = array_unique( $files );
		$sig   = WPL_ALL100_VERSION;
		foreach ( $files as $f ) {
			$sig .= '|' . $f . ':' . (int) @filemtime( WPL_ALL100_DIR . 'assets/kadence/css/' . $f . '.css' );
		}
		$sig   .= '|after:' . (int) @filemtime( WPL_ALL100_DIR . 'assets/editor/editor-after.css' ) . '|php:' . (int) @filemtime( __FILE__ );
		$key    = 'wplaybook_all100_editor_kind_css';
		$cached = get_transient( $key );
		if ( is_array( $cached ) && isset( $cached['sig'], $cached['css'] ) && $cached['sig'] === md5( $sig ) ) {
			return $cached['css'];
		}
		$css = '';
		foreach ( $files as $f ) {
			$css .= (string) @file_get_contents( WPL_ALL100_DIR . 'assets/kadence/css/' . $f . '.css' ) . "\n";
		}
		$css = WPL_All100_Assets::clean_css( self::rewrite( $css ) . (string) @file_get_contents( WPL_ALL100_DIR . 'assets/editor/editor-after.css' ) );
		set_transient( $key, array( 'sig' => md5( $sig ), 'css' => $css ), WEEK_IN_SECONDS );
		return $css;
	}

	public static function rest() {
		register_rest_route(
			'wplaybook/v1',
			'/editor-css',
			array(
				'methods'             => 'POST',
				'permission_callback' => function () {
					return current_user_can( 'edit_posts' );
				},
				'callback'            => function ( $req ) {
					$uids = array_filter( array_map( 'strval', (array) $req->get_param( 'u' ) ), function ( $u ) {
						return (bool) preg_match( '/^[A-Za-z0-9_-]+$/', $u );
					} );
					$map  = get_option( WPL_All100_Assets::CSS_OPTION, array() );
					$css  = '';
					foreach ( array_slice( $uids, 0, 500 ) as $u ) {
						if ( ! empty( $map[ $u ] ) ) {
							$css .= $map[ $u ];
						}
					}
					return array( 'css' => WPL_All100_Assets::clean_css( self::rewrite( $css ) ) );
				},
			)
		);
	}

	/** 편집기용 CSS: "겉 > 안쪽 칸"을 한 요소로 합치고, 편집기 기본 스타일보다 앞서도록 선택자 앞에 편집 화면을 붙인다 */
	public static function rewrite( $css ) {
		$css = preg_replace( '#/\*.*?\*/#s', '', $css );
		// 겉 칸(column)의 세로 정렬: 원본은 flex의 justify-content, 편집기(한 요소, block)는 align-content로
		$css = preg_replace_callback(
			'/([^{}]+)\{([^{}]*justify-content\s*:\s*([^;}!]+)[^{}]*)\}/',
			function ( $m ) {
				foreach ( explode( ',', $m[1] ) as $part ) {
					if ( preg_match( '/\.(?:wp-block-kadence-column|kadence-column[A-Za-z0-9_-]+)(?:\.[A-Za-z0-9_-]+|:not\([^)]*\))*\s*$/', $part ) ) {
						return $m[1] . '{' . rtrim( $m[2], "; \n" ) . ';align-content:' . trim( $m[3] ) . '}';
					}
				}
				return $m[0];
			},
			$css
		);
		$css = preg_replace( '/\s*>\s*\.(kt-inside-inner-col|kt-row-column-wrap)(?![A-Za-z0-9_-])/', '', $css );
		// 아이콘 목록: 편집기에서는 겉 div와 ul이 한 요소(ul)
		// 이미지: 편집기에서는 겉 div와 figure가 한 요소(figure)
		$css = preg_replace( '/((?:[^\s>+~,{}]*)\.(?:wp-block-kadence-image|kb-image[A-Za-z0-9_-]+)(?![A-Za-z0-9_-])(?:[^\s>+~,{}]*))\s*(?:>\s*)?(?:figure(?![A-Za-z0-9_-])((?:[.:\[][^\s>+~,{}]*)?)|(\.align(?:center|left|right|none|wide|full))(?![A-Za-z0-9_-]))/', '$1:is(figure)$2$3', $css );
		$css = preg_replace( '/((?:[^\s>+~,{}]*)\.(?:wp-block-kadence-iconlist|kt-svg-icon-list-items[A-Za-z0-9_-]*|kt-(?:tablet-|mobile-)?svg-icon-list-columns-\d+)(?:[^\s>+~,{}]*))\s*(?:>\s*)?ul\.kt-svg-icon-list(?![A-Za-z0-9_-])/', '$1.kt-svg-icon-list', $css );
		return self::prefix( $css );
	}

	const SCOPE = ':root .editor-styles-wrapper';

	/** 규칙마다 선택자 앞에 SCOPE를 붙인다(@media 등은 안쪽만, @keyframes·@font-face는 그대로) */
	public static function prefix( $css ) {
		$out   = '';
		$i     = 0;
		$n     = strlen( $css );
		$stack = array();
		while ( $i < $n ) {
			$ob = strpos( $css, '{', $i );
			$cb = strpos( $css, '}', $i );
			if ( false !== $cb && ( false === $ob || $cb < $ob ) ) {
				$out .= substr( $css, $i, $cb - $i + 1 );
				array_pop( $stack );
				$i = $cb + 1;
				continue;
			}
			if ( false === $ob ) {
				$out .= substr( $css, $i );
				break;
			}
			$prelude = substr( $css, $i, $ob - $i );
			$semi    = strrpos( $prelude, ';' );
			if ( false !== $semi ) { // @charset·@import 같은 앞 문장
				$out    .= substr( $prelude, 0, $semi + 1 );
				$prelude = substr( $prelude, $semi + 1 );
			}
			$t   = trim( $prelude );
			$top = $stack ? end( $stack ) : 'group';
			if ( '' !== $t && '@' === $t[0] ) {
				if ( preg_match( '/^@(-[a-z]+-)?keyframes/i', $t ) ) {
					$stack[] = 'raw';
				} elseif ( preg_match( '/^@(media|supports|layer|container|document)/i', $t ) ) {
					$stack[] = 'group';
				} else {
					$stack[] = 'raw';
				}
				$out .= $prelude . '{';
			} elseif ( 'group' !== $top ) {
				$out    .= $prelude . '{';
				$stack[] = 'raw';
			} else {
				$out    .= self::prefix_list( $t ) . '{';
				$stack[] = 'decl';
			}
			$i = $ob + 1;
		}
		return $out;
	}

	private static function prefix_list( $sel ) {
		$parts = array();
		$depth = 0;
		$cur   = '';
		$len   = strlen( $sel );
		for ( $k = 0; $k < $len; $k++ ) {
			$c = $sel[ $k ];
			if ( '(' === $c || '[' === $c ) {
				$depth++;
			} elseif ( ')' === $c || ']' === $c ) {
				$depth--;
			}
			if ( ',' === $c && 0 === $depth ) {
				$parts[] = $cur;
				$cur     = '';
				continue;
			}
			$cur .= $c;
		}
		$parts[] = $cur;
		foreach ( $parts as &$p ) {
			$p = trim( $p );
			if ( '' === $p || preg_match( '/^(:root|html)(?![\w-])/', $p ) || 0 === strpos( $p, '.editor-styles-wrapper' ) ) {
				continue;
			}
			if ( preg_match( '/^body(?![\w-])/', $p ) ) {
				$p = self::SCOPE . substr( $p, 4 );
				continue;
			}
			$p = self::SCOPE . ' ' . $p;
		}
		return implode( ',', $parts );
	}
}
