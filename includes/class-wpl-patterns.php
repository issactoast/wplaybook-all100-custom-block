<?php
/**
 * 패턴: 받아 둔 패턴을 편집기에 등록한다.
 *
 * - 패턴 묶음은 라이선스 확인 뒤 커뮤니티 서버에서 받아 옵션에 저장한다(class-wpl-license.php).
 * - 편집기 "패턴" 탭에는 워플 분류로, "/" 입력 목록에는 패턴 이름으로 뜬다(blocks/pattern).
 *
 * 저장 모양(옵션 wplaybook_all100_patterns):
 *   [ 'version' => '...', 'synced' => 시각, 'items' => [ [ 'id'=>, 'title'=>, 'cats'=>[], 'keywords'=>[], 'content'=> 기본 블록 마크업 ], ... ] ]
 *
 * @package WPlaybook_All100
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class WPL_All100_Patterns {

	const OPTION = 'wplaybook_all100_patterns';

	public static function init() {
		add_action( 'init', array( __CLASS__, 'register' ), 20 );
		add_action( 'rest_api_init', array( __CLASS__, 'rest' ) );
	}

	/** 저장된 패턴 목록 */
	public static function items() {
		$store = get_option( self::OPTION, array() );
		return isset( $store['items'] ) && is_array( $store['items'] ) ? $store['items'] : array();
	}

	public static function find( $id ) {
		foreach ( self::items() as $p ) {
			if ( (string) $p['id'] === (string) $id ) {
				return $p;
			}
		}
		return null;
	}

	/** 분류 이름 → 패턴 분류 슬러그 */
	public static function cat_slug( $name ) {
		return 'wplaybook-' . substr( md5( $name ), 0, 8 );
	}

	/** 편집기 패턴 탭에 등록 */
	public static function register() {
		$items = self::items();
		if ( ! $items || ! function_exists( 'register_block_pattern' ) ) {
			return;
		}
		$cats = array();
		foreach ( $items as $p ) {
			foreach ( (array) $p['cats'] as $c ) {
				$cats[ $c ] = true;
			}
		}
		foreach ( array_keys( $cats ) as $c ) {
			register_block_pattern_category( self::cat_slug( $c ), array( 'label' => '워플 · ' . $c ) );
		}
		foreach ( $items as $p ) {
			register_block_pattern(
				'wplaybook/p-' . (int) $p['id'],
				array(
					'title'      => $p['title'],
					'content'    => $p['content'],
					'categories' => array_map( array( __CLASS__, 'cat_slug' ), (array) $p['cats'] ),
					'keywords'   => array_merge( array( '워플', 'wplaybook' ), (array) $p['cats'], isset( $p['keywords'] ) ? (array) $p['keywords'] : array() ),
				)
			);
		}
	}

	/** 편집기에서 "/"로 고른 패턴의 내용을 받아 가는 길(글 쓸 권한 필요) */
	public static function rest() {
		register_rest_route(
			'wplaybook/v1',
			'/pattern/(?P<id>\d+)',
			array(
				'methods'             => 'GET',
				'permission_callback' => function () {
					return current_user_can( 'edit_posts' );
				},
				'callback'            => function ( $req ) {
					$p = WPL_All100_Patterns::find( $req['id'] );
					if ( ! $p ) {
						return new WP_Error( 'not_found', '패턴을 찾을 수 없습니다. 관리 화면에서 패턴을 다시 받아 주세요.', array( 'status' => 404 ) );
					}
					return array( 'id' => (int) $p['id'], 'title' => $p['title'], 'content' => $p['content'] );
				},
			)
		);
	}

	/** "/" 목록용: 이름·분류만(내용은 고를 때 받는다) */
	public static function index_for_editor() {
		$out = array();
		foreach ( self::items() as $p ) {
			$out[] = array(
				'id'    => (int) $p['id'],
				'title' => $p['title'],
				'cats'  => array_values( (array) $p['cats'] ),
				// 고르기 창의 미리 보기 그림 주소(피드가 주면 그 값, 없으면 빈 값)
				'thumb' => (string) apply_filters( 'wplaybook_all100_pattern_thumb', isset( $p['thumb'] ) ? esc_url_raw( $p['thumb'] ) : '', $p ),
			);
		}
		return $out;
	}
}
