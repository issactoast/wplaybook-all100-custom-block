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
		wp_enqueue_script( 'wplaybook-all100-editor', WPL_All100_Assets::url( 'assets/editor/editor.js' ), array( 'wp-hooks', 'wp-compose', 'wp-element', 'wp-data', 'wp-api-fetch', 'wp-block-editor' ), WPL_ALL100_VERSION . '-' . (int) @filemtime( WPL_ALL100_DIR . 'assets/editor/editor.js' ), true );
		// 상품 박스: 원래 금액·세일 금액을 고치면 할인율을 다시 계산, 설정 칸의 '가격 · 할인' 패널
		wp_enqueue_script( 'wplaybook-all100-discount', WPL_All100_Assets::url( 'assets/editor/discount.js' ), array( 'wp-data', 'wp-block-editor', 'wp-hooks', 'wp-compose', 'wp-element', 'wp-components' ), WPL_ALL100_VERSION . '-' . (int) @filemtime( WPL_ALL100_DIR . 'assets/editor/discount.js' ), true );
		// 별점 단축코드([stars]): 본문엔 별 그림, 설정 칸의 '별점' 패널에서 점수 조절
		wp_enqueue_script( 'wplaybook-all100-stars', WPL_All100_Assets::url( 'assets/editor/stars.js' ), array( 'wp-hooks', 'wp-compose', 'wp-element', 'wp-components', 'wp-block-editor', 'wp-data' ), WPL_ALL100_VERSION . '-' . (int) @filemtime( WPL_ALL100_DIR . 'assets/editor/stars.js' ), true );
	}

	/** 편집기 안(iframe)에 원본 공통 CSS·팔레트·편집기 보정 CSS */
	public static function styles() {
		if ( ! is_admin() ) {
			return;
		}
		wp_enqueue_style( 'wplaybook-all100-editor', WPL_All100_Assets::url( 'assets/editor/editor.css' ), array(), WPL_ALL100_VERSION . '-' . (int) @filemtime( WPL_ALL100_DIR . 'assets/editor/editor.css' ) );
		$pal = WPL_All100_Assets::palette_css() . WPL_All100_Assets::scoped_palette_css();
		$g     = self::theme_globals();
		$extra = '';
		if ( $g['smooth'] ) {
			$extra .= ':root .editor-styles-wrapper .wpl-k{-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}';
		}
		if ( $g['border'] ) {
			// 점수 0: 원본 규칙이 content-box를 정하면 그쪽이 이긴다
			$extra .= ':where(.editor-styles-wrapper .wpl-k),:where(.editor-styles-wrapper .wpl-k) *,:where(.editor-styles-wrapper .wpl-k) ::before,:where(.editor-styles-wrapper .wpl-k) ::after,:where(.editor-styles-wrapper .wpl-k)::before,:where(.editor-styles-wrapper .wpl-k)::after{box-sizing:border-box}';
		}
		if ( defined( 'KADENCE_BLOCKS_VERSION' ) ) {
			$extra .= self::kadence_fx_css();
			// Kadence 편집기는 제목 블록 CSS 전체(.wp-block-kadence-advancedheading mark{color:#f76a0c})를 싣는다.
			// 공개 화면 원본은 kt-highlight 가 없는 강조(mark)에 색을 주지 않으므로(브라우저 기본색), 우리 블록에서는 그 규칙만 되돌린다.
			// 점수 0,1,2: Kadence 규칙(0,1,1)보다 높고, 테마의 색 클래스(.editor-styles-wrapper .has-…-color, 0,2,0)보다 낮다.
			$extra .= ':where(.editor-styles-wrapper) :is(p,h1,h2,h3,h4,h5,h6,div,span):where(.wpl-k,.wpl-k *) mark:not(.kt-highlight){color:revert}';
			// Kadence 편집기의 여백 블록 안내선(.kt-block-spacer{border-top/bottom:1px dashed #eee})은 편집용이라 공개 화면에 없다. 원본 규칙(아이디 점수)이 정하면 그쪽이 이긴다
			$extra .= ':where(.editor-styles-wrapper) .kt-block-spacer.kt-block-spacer:where(.wpl-k,.wpl-k *){border-top:none;border-bottom:none;border-left:none;border-right:none}';
		}
		wp_add_inline_style( 'wplaybook-all100-editor', $pal . self::kind_css() . $extra );
	}

	/**
	 * 테마가 공개 화면 전체에 거는 설정 중 편집기 CSS에는 없는 것.
	 * - smooth: html·body 글자 다듬기(antialiased). 없으면 편집기 글자만 더 굵어 보인다.
	 * - border: 모든 요소 box-sizing: border-box(html 에 border-box + * 에 inherit 포함). 없으면 폭을 정한 요소가 넓어진다.
	 * GeneratePress·Kadence 테마 등은 둘 다 켠다. 테마 CSS 파일을 한 번 훑어 보고 테마·버전별로 기억한다.
	 */
	public static function theme_globals() {
		$theme = wp_get_theme();
		$key   = 'wplaybook_all100_tglobals3_' . md5( get_stylesheet() . '|' . $theme->get( 'Version' ) . '|' . get_template() );
		$hit   = get_transient( $key );
		if ( is_array( $hit ) && isset( $hit['smooth'], $hit['border'] ) ) {
			return $hit;
		}
		$out  = array( 'smooth' => false, 'border' => false );
		$root = '(?:^|[};])\\s*(?:html|body|:root|\\*)(?:\\s*,\\s*(?:html|body|:root|\\*|::?before|::?after|\\*::?before|\\*::?after))*\\s*\\{[^}]*';
		$dirs = array_unique( array( get_stylesheet_directory(), get_template_directory() ) );
		foreach ( $dirs as $dir ) {
			$files = array_merge(
				(array) glob( $dir . '/*.css' ),
				(array) glob( $dir . '/css/*.css' ),
				(array) glob( $dir . '/assets/css/*.css' )
			);
			foreach ( array_slice( $files, 0, 40 ) as $f ) {
				if ( ! is_file( $f ) || filesize( $f ) > 1048576 ) {
					continue;
				}
				$css = (string) file_get_contents( $f );
				if ( ! $out['smooth'] && preg_match( '/' . $root . '-webkit-font-smoothing\\s*:\\s*antialiased/i', $css ) ) {
					$out['smooth'] = true;
				}
				if ( ! $out['border'] && preg_match( '/' . $root . 'box-sizing\\s*:\\s*border-box/i', $css ) ) {
					$out['border'] = true;
				}
			}
		}
		set_transient( $key, $out, WEEK_IN_SECONDS );
		return $out;
	}

	/**
	 * Kadence Blocks 사용자의 Kadence 블록: 1.x는 효과 CSS를 편집기에 그대로 실었다.
	 * 2.0도 같은 CSS를 그대로 싣되, 우리 블록에는 걸리지 않게 한다(우리 블록은 kind_css의 편집기용 CSS).
	 */
	public static function kadence_fx_css() {
		$sig    = md5( WPL_ALL100_VERSION . '|' . (int) @filemtime( WPL_ALL100_DIR . self::EFFECTS ) . '|' . (int) @filemtime( __FILE__ ) );
		$cached = get_transient( 'wplaybook_all100_editor_kfx_css' );
		if ( is_array( $cached ) && isset( $cached['sig'], $cached['css'] ) && $cached['sig'] === $sig ) {
			return $cached['css'];
		}
		$css = preg_replace( '#/\*.*?\*/#s', '', (string) @file_get_contents( WPL_ALL100_DIR . self::EFFECTS ) );
		$css = self::prefix( $css, 'kadence' );
		set_transient( 'wplaybook_all100_editor_kfx_css', array( 'sig' => $sig, 'css' => $css ), WEEK_IN_SECONDS );
		return $css;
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
		$sig   .= '|fx:' . (int) @filemtime( WPL_ALL100_DIR . self::EFFECTS ) . '|tb:' . (int) @filemtime( WPL_ALL100_DIR . self::THEME_BASE );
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
		// 워플 효과 CSS(공개 화면은 그대로, 편집기는 같은 방식으로 바꿔서)
		$css .= (string) @file_get_contents( WPL_ALL100_DIR . self::EFFECTS ) . "\n";
		// 패턴 안 테마 기본값(Kadence 테마 값)은 맨 앞에, 아이디 점수 없이(base): 편집기 기본 규칙은 이기고, 패턴 규칙에는 진다.
		// 편집기는 "겉 > 안쪽 칸" 선택자를 한 요소로 합쳐 패턴 규칙 점수가 공개 화면보다 낮아지므로, 같은 SCOPE를 쓰면 기본값이 패턴 규칙을 이긴다
		$base = self::prefix( preg_replace( '#/\*.*?\*/#s', '', (string) @file_get_contents( WPL_ALL100_DIR . self::THEME_BASE ) ), 'base' );
		$css  = WPL_All100_Assets::clean_css( $base . self::rewrite( $css ) . (string) @file_get_contents( WPL_ALL100_DIR . 'assets/editor/editor-after.css' ) );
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
		// 좌우 여백 값을 변수(--wpl-ml/--wpl-mr)로도 남긴다: 글 바로 아래 패턴 상자를 본문 폭 안에 놓을 때 쓴다(editor.css)
		$css = preg_replace_callback(
			'/(?<![\w-])margin-(left|right)\s*:\s*([^;{}!]+?)\s*(!important\s*)?(?=[;}])/i',
			function ( $m ) {
				$v = trim( $m[2] );
				if ( preg_match( '/^(auto|inherit|initial|unset|revert)$/i', $v ) ) {
					$v = '0px';
				}
				return $m[0] . ';--wpl-m' . ( 'left' === strtolower( $m[1] ) ? 'l' : 'r' ) . ':' . $v;
			},
			$css
		);
		// 공개 화면의 본문 칸(.entry-content)으로 시작하는 선택자: 편집기에서는 SCOPE가 본문 칸이므로 앞머리를 뗀다
		$css = preg_replace( '/(^|[{},]\s*)\.entry-content(?::not\([^()]*\))?\s+(?=[.#\[:a-z])/i', '$1', $css );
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
		// 아코디언: 편집기에서는 겉 div·wrap·inner-wrap이 한 요소, 패널과 그 안쪽 칸, 제목의 두 span도 각각 한 요소
		$css = self::join( $css, 'wp-block-kadence-accordion|kt-accordion-wrap|kt-accordion-id[A-Za-z0-9_-]+|kt-accordion-has-\d+-panes|kt-accodion-icon-style-[A-Za-z0-9_-]+|kt-accodion-icon-side-[a-z]+|kt-pane-header-alignment-[a-z]+|kt-active-pane-\d+', 'kt-accordion-wrap|kt-accordion-inner-wrap' );
		$css = self::join( $css, 'kt-accordion-panel', 'kt-accordion-panel-inner' );
		$css = self::join( $css, 'kt-blocks-accordion-title-wrap', 'kt-blocks-accordion-title' );
		// 이미지: 편집기에서는 겉 div와 figure가 한 요소(figure)
		$css = preg_replace( '/(' . self::C . '\.(?:wp-block-kadence-image|kb-image[A-Za-z0-9_-]+)(?![A-Za-z0-9_-])' . self::C . ')\s*(?:>\s*)?(?:figure(?![A-Za-z0-9_-])((?:[.:\[][^\s>+~,{}]*)?)|(\.align(?:center|left|right|none|wide|full))(?![A-Za-z0-9_-]))/', '$1:is(figure)$2$3', $css );
		$css = preg_replace( '/(' . self::C . '\.(?:wp-block-kadence-iconlist|kt-svg-icon-list-items[A-Za-z0-9_-]*|kt-(?:tablet-|mobile-)?svg-icon-list-columns-\d+)' . self::C . ')\s*(?:>\s*)?ul\.kt-svg-icon-list(?![A-Za-z0-9_-])/', '$1.kt-svg-icon-list', $css );
		return self::prefix( $css );
	}

	/** 편집기에서 한 요소로 합쳐지는 부모·자식: "부모 (>) .자식"을 "부모.자식"으로(사슬이면 되풀이) */
	private static function join( $css, $parent, $child ) {
		$re = '/(' . self::C . '\.(?:' . $parent . ')(?![A-Za-z0-9_-])' . self::C . ')\s*(?:>\s*)?(\.(?:' . $child . ')(?![A-Za-z0-9_-]))/';
		for ( $i = 0; $i < 4; $i++ ) {
			$next = preg_replace( $re, '$1$2', $css );
			if ( $next === $css ) {
				break;
			}
			$css = $next;
		}
		return $css;
	}

	/** 선택자 한 덩어리(합성 선택자): 괄호 안은 띄어쓰기도 허용 */
	const C = '(?:[^\\s>+~,{}()]|\\([^()]*\\))*';

	/**
	 * 편집기용 원본 CSS 앞머리. :not(#wpl-scope)로 아이디 한 개 점수를 더해, 편집기·테마의 기본 규칙
	 * (예: .wp-block-buttons > .wp-block-button 을 다섯 번 겹친 0,6,0 여백 규칙)보다 원본 규칙이 앞서게 한다.
	 * 원본 규칙끼리의 앞뒤 관계는 모두 같은 점수가 더해지므로 그대로다.
	 */
	const SCOPE = ':root .editor-styles-wrapper:not(#wpl-scope)';

	const EFFECTS = 'assets/css/wplaybook-all100-custom-block.css';

	/** 패턴 안 테마 기본값(공개 화면은 WPL_All100_Assets가 싣는다) */
	const THEME_BASE = 'assets/css/theme-base.css';

	/**
	 * 규칙마다 선택자를 바꾼다(@media 등은 안쪽만, @keyframes·@font-face는 그대로).
	 * - ours: 앞에 SCOPE를 붙이고, 대상 요소를 우리 블록(.wpl-k 와 그 안)으로 한정한다.
	 *   편집기용으로 합친 선택자가 진짜 Kadence 블록(겉·안 요소가 따로 있음)에 잘못 걸리지 않게.
	 * - base: 앞에 ':root .editor-styles-wrapper '만 붙인다(대상 한정은 theme-base.css가 이미 함).
	 * - kadence: 앞머리 없이 그대로 두고, 대상 요소에서 우리 블록만 뺀다(1.x처럼 Kadence 블록용).
	 */
	public static function prefix( $css, $mode = 'ours' ) {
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
				$out    .= self::prefix_list( $t, $mode ) . '{';
				$stack[] = 'decl';
			}
			$i = $ob + 1;
		}
		return $out;
	}

	/** 선택자의 대상 요소(마지막 합성 선택자)에 조건을 붙인다. 끝의 ::before 같은 가상 요소 앞에 넣는다 */
	private static function add_subject( $p, $cond ) {
		if ( preg_match( '/((?:::?(?:before|after|first-line|first-letter|marker|placeholder|selection|backdrop)(?![\w-])|::[a-z-]+(?:\([^()]*\))?)+)\s*$/i', $p, $m, PREG_OFFSET_CAPTURE ) ) {
			return substr( $p, 0, $m[1][1] ) . $cond . $m[1][0];
		}
		return $p . $cond;
	}

	private static function prefix_list( $sel, $mode = 'ours' ) {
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
			if ( 'base' === $mode ) {
				$p = ':root .editor-styles-wrapper ' . $p;
				continue;
			}
			if ( 'kadence' === $mode ) {
				if ( ! preg_match( '/^body(?![\w-])/', $p ) ) {
					$p = self::add_subject( $p, ':where(:not(.wpl-k, .wpl-k *))' );
				}
				continue;
			}
			if ( preg_match( '/^body(?![\w-])/', $p ) ) {
				$rest = substr( $p, 4 );
				$p    = self::SCOPE . $rest;
				if ( preg_match( '/^\s*[>+~]?\s*\S/', $rest ) && preg_match( '/\s/', $rest ) ) {
					$p = self::add_subject( $p, ':where(.wpl-k, .wpl-k *)' );
				}
				continue;
			}
			$p = self::add_subject( self::SCOPE . ' ' . $p, ':where(.wpl-k, .wpl-k *)' );
		}
		return implode( ',', $parts );
	}
}
