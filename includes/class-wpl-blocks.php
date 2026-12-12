<?php
/**
 * 우리 블록 등록: 목차(wplaybook/toc)
 *
 * @package WPlaybook_All100
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class WPL_All100_Blocks {

	public static function init() {
		add_action( 'init', array( __CLASS__, 'register' ) );
	}

	public static function register() {
		// 자리 표시 블록: 편집기에서 곧바로 패턴 블록들로 바뀌므로 공개 화면에는 아무것도 내지 않는다.
		// 목차보다 먼저 등록해야 "/워플" 목록 맨 위에 '워플 패턴 대시보드'가 온다
		register_block_type( WPL_ALL100_DIR . 'blocks/pattern', array( 'render_callback' => '__return_empty_string' ) );
		register_block_type(
			WPL_ALL100_DIR . 'blocks/toc',
			array( 'render_callback' => array( __CLASS__, 'render_toc' ) )
		);
		$handle = generate_block_asset_handle( 'wplaybook/pattern', 'editorScript' );
		wp_add_inline_script( $handle, 'window.wplAll100 = ' . wp_json_encode( array( 'patterns' => WPL_All100_Patterns::index_for_editor() ) ) . ';', 'before' );
		// 두 블록의 아이콘(워플 로고)
		$logo = 'window.wplAll100Logo = ' . wp_json_encode( WPL_All100_Assets::url( 'assets/img/wplaybook-logo.png' ) ) . ';';
		wp_add_inline_script( $handle, $logo, 'before' );
		wp_add_inline_script( generate_block_asset_handle( 'wplaybook/toc', 'editorScript' ), $logo, 'before' );
	}

	/** Kadence 목차 속성(kb)으로 Kadence와 같은 목차 HTML을 낸다 */
	public static function render_toc( $attributes, $content ) {
		$kb = isset( $attributes['kb'] ) && is_array( $attributes['kb'] ) ? $attributes['kb'] : array();
		if ( empty( $kb['uniqueID'] ) ) {
			$kb['uniqueID'] = 'wpltoc';
		}
		$kb['uniqueID'] = preg_replace( '/[^A-Za-z0-9_-]/', '', (string) $kb['uniqueID'] );
		if ( isset( $kb['className'] ) ) {
			$kb['className'] = implode( ' ', array_map( 'sanitize_html_class', preg_split( '/\s+/', (string) $kb['className'] ) ) );
		}
		if ( isset( $kb['title'] ) ) {
			$kb['title'] = wp_kses_post( (string) $kb['title'] );
		}
		WPL_All100_Assets::enqueue_kinds( array( 'toc' ) );
		WPL_All100_Render::$kinds['toc']            = true;
		WPL_All100_Render::$uids[ $kb['uniqueID'] ] = true;
		return WPL_All100_TOC::get_instance()->render_table_of_content( $kb, '' );
	}
}
