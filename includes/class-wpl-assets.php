<?php
/**
 * 공개 화면에 필요한 CSS·JS 싣기.
 *
 * - 글 안 블록을 미리 훑어 쓰인 종류만 싣는다(Kadence와 같은 방식).
 * - 패턴마다 딸린 원본 CSS는 uid 단위로 저장해 두고(option), 쓰인 uid 것만 낸다.
 * - 테마에 Kadence 색 변수가 없으면 워플 팔레트(--global-palette1~15)를 낸다.
 *
 * @package WPlaybook_All100
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class WPL_All100_Assets {

	const CSS_OPTION     = 'wplaybook_all100_block_css';
	const PALETTE_OPTION = 'wplaybook_all100_palette';

	/** ALL100 기본 팔레트(커뮤니티 사이트 Kadence 테마 값) */
	const PALETTE = array( '#427562', '#204739', '#1A202C', '#16362b', '#6e7f8d', '#b5bfc6', '#eff2f9', '#f0f3f5', '#ffffff', '#FfFfFf', '#13612e', '#1159af', '#b82105', '#f7630c', '#f5a524' );

	/** 종류 → 원본 CSS 파일 */
	const KIND_CSS = array(
		'column'    => array( 'column' ),
		'row'       => array( 'rowlayout', 'column' ),
		'showmore'  => array( 'column', 'advancedbtn' ),
		'image'     => array( 'image' ),
		'spacer'    => array( 'spacer' ),
		'buttons'   => array( 'advancedbtn' ),
		'button'    => array( 'advancedbtn' ),
		'accordion' => array( 'accordion' ),
		'toc'       => array( 'tableofcontents' ),
		'table'     => array( 'table' ),
		'iconlist'  => array( 'iconlist' ),
	);

	private static $printed_uids = array();
	private static $enqueued     = array();

	public static function init() {
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'prescan' ), 20 );
		add_action( 'wp_head', array( __CLASS__, 'palette' ), 99 );
		add_action( 'wp_footer', array( __CLASS__, 'late' ), 5 );
		add_action( 'wp_print_footer_scripts', array( __CLASS__, 'dedupe_kadence_js' ), 1 );
	}

	public static function url( $rel ) {
		return plugins_url( $rel, WPL_ALL100_FILE );
	}

	/** 글 본문을 미리 훑어 필요한 것만 head에 싣는다 */
	public static function prescan() {
		if ( ! is_singular() ) {
			return;
		}
		$post = get_post();
		if ( ! $post || false === strpos( $post->post_content, '"wpl":' ) ) {
			return;
		}
		$found = array( 'kinds' => array(), 'uids' => array() );
		self::walk( parse_blocks( $post->post_content ), $found );
		self::enqueue_kinds( array_keys( $found['kinds'] ), $post->post_content );
		$css = self::css_for( array_keys( $found['uids'] ) );
		if ( '' !== $css ) {
			wp_register_style( 'wplaybook-all100-blocks', false, array(), WPL_ALL100_VERSION );
			wp_enqueue_style( 'wplaybook-all100-blocks' );
			wp_add_inline_style( 'wplaybook-all100-blocks', self::clean_css( $css ) );
		}
	}

	private static function walk( $blocks, &$found ) {
		foreach ( $blocks as $b ) {
			if ( isset( $b['attrs']['metadata']['wpl'] ) && is_array( $b['attrs']['metadata']['wpl'] ) ) {
				$w = $b['attrs']['metadata']['wpl'];
				if ( ! empty( $w['k'] ) ) {
					$found['kinds'][ (string) $w['k'] ] = true;
				}
				foreach ( WPL_All100_Render::uids_of( $w ) as $u ) {
					$found['uids'][ $u ] = true;
				}
			}
			if ( ! empty( $b['innerBlocks'] ) ) {
				self::walk( $b['innerBlocks'], $found );
			}
		}
	}

	/** 우리가 싣는 원본 JS와 같은 파일을 Kadence Blocks가 싣는 이름 */
	const KADENCE_JS = array(
		'wplaybook-kb-accordion'        => 'kadence-blocks-accordion',
		'wplaybook-kb-toc'              => 'kadence-blocks-tableofcontents',
		'wplaybook-kb-show-more'        => 'kadence-blocks-show-more',
		'wplaybook-kb-advanced-heading' => 'kadence-blocks-advancedheading',
		'wplaybook-kb-tippy'            => 'kadence-blocks-tippy',
	);

	/** Kadence 블록과 우리 블록이 한 페이지에 있으면 같은 JS를 두 번 싣지 않게 Kadence 쪽만 남긴다 */
	public static function dedupe_kadence_js() {
		foreach ( self::KADENCE_JS as $ours => $theirs ) {
			if ( wp_script_is( $ours, 'enqueued' ) && wp_script_is( $theirs, 'enqueued' ) ) {
				wp_dequeue_script( $ours );
			}
		}
	}

	/** 쓰인 종류에 맞춰 원본 CSS·JS를 싣는다 */
	public static function enqueue_kinds( $kinds, $content = '', $with_js = true ) {
		$ver = WPL_ALL100_VERSION;
		if ( empty( self::$enqueued['base'] ) ) {
			wp_enqueue_style( 'wplaybook-kb-base', self::url( 'assets/kadence/css/base.css' ), array(), $ver );
			// 기본 버튼 CSS(.wp-block-button__link{cursor:pointer})가 링크 없는 원본 버튼(span)에 손가락 커서를 주지 않게
			wp_add_inline_style( 'wplaybook-kb-base', 'span.wp-block-kadence-singlebtn.wp-block-button__link{cursor:auto}' );
			self::$enqueued['base'] = true;
		}
		foreach ( $kinds as $k ) {
			if ( empty( self::KIND_CSS[ $k ] ) ) {
				continue;
			}
			foreach ( self::KIND_CSS[ $k ] as $f ) {
				if ( empty( self::$enqueued[ 'css-' . $f ] ) ) {
					wp_enqueue_style( 'wplaybook-kb-' . $f, self::url( 'assets/kadence/css/' . $f . '.css' ), array( 'wplaybook-kb-base' ), $ver );
					self::$enqueued[ 'css-' . $f ] = true;
				}
			}
		}
		if ( ! $with_js ) {
			return;
		}
		$js = function ( $h, $file, $deps = array() ) use ( $ver ) {
			wp_enqueue_script( $h, WPL_All100_Assets::url( 'assets/kadence/js/' . $file ), $deps, $ver, true );
		};
		if ( in_array( 'accordion', $kinds, true ) && empty( self::$enqueued['js-acc'] ) ) {
			$js( 'wplaybook-kb-accordion', 'kt-accordion.min.js' );
			self::$enqueued['js-acc'] = true;
		}
		if ( in_array( 'toc', $kinds, true ) && empty( self::$enqueued['js-toc'] ) ) {
			$js( 'wplaybook-kb-toc', 'kb-table-of-contents.min.js' );
			self::$enqueued['js-toc'] = true;
		}
		if ( in_array( 'showmore', $kinds, true ) && empty( self::$enqueued['js-more'] ) ) {
			$js( 'wplaybook-kb-show-more', 'kb-show-more.min.js' );
			wp_localize_script(
				'wplaybook-kb-show-more',
				'kbShowMore',
				array(
					'contentCollapsed' => __( 'Content is collapsed.', 'wplaybook-all100-custom-block' ),
					'contentContinues' => __( 'Content continues.', 'wplaybook-all100-custom-block' ),
					'activateButton'   => __( 'Activate the', 'wplaybook-all100-custom-block' ),
					'buttonToReveal'   => __( 'button to reveal the full content.', 'wplaybook-all100-custom-block' ),
					'showMoreDefault'  => __( 'Show More', 'wplaybook-all100-custom-block' ),
				)
			);
			self::$enqueued['js-more'] = true;
		}
		if ( false !== strpos( $content, 'kt-typed-text' ) && empty( self::$enqueued['js-typed'] ) ) {
			$js( 'wplaybook-kb-typed', 'typed.min.js' );
			$js( 'wplaybook-kb-advanced-heading', 'kb-advanced-heading.min.js', array( 'wplaybook-kb-typed' ) );
			self::$enqueued['js-typed'] = true;
		}
		if ( false !== strpos( $content, 'kb-tooltips' ) && empty( self::$enqueued['js-tip'] ) ) {
			$js( 'wplaybook-kb-popper', 'popper.min.js' );
			$js( 'wplaybook-kb-tippy', 'kb-tippy.min.js', array( 'wplaybook-kb-popper' ) );
			self::$enqueued['js-tip'] = true;
		}
	}

	/** uid 목록 → CSS(한 번 낸 것은 다시 내지 않는다) */
	public static function css_for( $uids ) {
		$map = get_option( self::CSS_OPTION, array() );
		if ( ! is_array( $map ) ) {
			return '';
		}
		$css = '';
		foreach ( $uids as $u ) {
			if ( isset( self::$printed_uids[ $u ] ) || empty( $map[ $u ] ) ) {
				continue;
			}
			self::$printed_uids[ $u ] = true;
			$css                     .= $map[ $u ];
		}
		return $css;
	}

	/** 미리 훑지 못한 곳(목록 화면·위젯 등)에서 그려진 블록 몫을 바닥에서 마저 낸다 */
	public static function late() {
		if ( empty( WPL_All100_Render::$kinds ) ) {
			return;
		}
		self::enqueue_kinds( array_keys( WPL_All100_Render::$kinds ) );
		$css = self::css_for( array_keys( WPL_All100_Render::$uids ) );
		if ( '' !== $css ) {
			echo '<style id="wplaybook-all100-blocks-late">' . self::clean_css( $css ) . "</style>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		}
	}

	public static function clean_css( $css ) {
		return str_replace( '<', '', (string) $css );
	}

	/** 색 변수: Kadence 테마는 자기 팔레트를 쓰고, 다른 테마에는 워플 팔레트를 낸다 */
	public static function palette() {
		if ( '' === self::palette_css() ) {
			return;
		}
		echo '<style id="wplaybook-all100-palette">' . esc_html( self::palette_css() ) . "</style>\n";
	}

	/** 워플 팔레트 CSS(테마 색을 따르게 했거나, Kadence 테마·Kadence Blocks가 색 변수를 내면 빈 값) */
	public static function palette_css() {
		$mode = get_option( self::PALETTE_OPTION, 'all100' );
		if ( 'theme' === $mode || 'kadence' === get_template() || defined( 'KADENCE_BLOCKS_VERSION' ) ) {
			return '';
		}
		$vars = '';
		foreach ( self::PALETTE as $i => $hex ) {
			$vars .= '--global-palette' . ( $i + 1 ) . ':' . $hex . ';';
		}
		return ':root{' . $vars . '}';
	}
}
