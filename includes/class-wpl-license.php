<?php
/**
 * 라이선스와 패턴 받기.
 *
 * 커뮤니티 서버(community.wplaybook.com)가 기존과 같은 SureCart 라이선스 확인(사이트 활성화 포함)을 거쳐
 * 이 사이트에 열린 패턴 묶음과 패턴 CSS를 내려준다. 받은 것은 이 사이트 옵션에 저장해 두므로,
 * 이미 넣은 패턴은 라이선스가 끝나도 그대로 보인다(새 패턴 받기만 막힌다).
 *
 * @package WPlaybook_All100
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class WPL_All100_License {

	const OPTION   = 'wplaybook_all100_license';
	const FEED_URL = 'https://community.wplaybook.com/wp-json/wplaybook/v1/feed';
	const CRON     = 'wplaybook_all100_daily_sync';
	/** 1.x에서 쓰던 Kadence 패턴 라이브러리 키를 한 번 가져왔는지(키를 지운 뒤 다시 가져오지 않도록) */
	const IMPORTED = 'wplaybook_all100_kadence_key_imported';

	public static function init() {
		add_action( self::CRON, array( __CLASS__, 'cron_sync' ) );
		add_action( 'init', array( __CLASS__, 'schedule' ) );
		add_action( 'admin_init', array( __CLASS__, 'import_kadence_key' ) );
		register_deactivation_hook( WPL_ALL100_FILE, array( __CLASS__, 'unschedule' ) );
	}

	public static function schedule() {
		if ( ! wp_next_scheduled( self::CRON ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', self::CRON );
		}
	}

	public static function unschedule() {
		wp_clear_scheduled_hook( self::CRON );
	}

	public static function get() {
		$o = get_option( self::OPTION, array() );
		return wp_parse_args( is_array( $o ) ? $o : array(), array( 'key' => '', 'status' => '', 'message' => '', 'checked' => 0, 'synced' => 0, 'version' => '', 'from' => '' ) );
	}

	public static function save( $data ) {
		update_option( self::OPTION, array_merge( self::get(), $data ), false );
	}

	public static function feed_url() {
		return apply_filters( 'wplaybook_all100_feed_url', self::FEED_URL );
	}

	/** 사이트 주소(서버가 활성화 기준으로 쓰는 값: 프로토콜 뺀 주소) */
	public static function site() {
		return untrailingslashit( home_url() );
	}

	/**
	 * 서버에서 패턴 묶음을 받아 저장한다.
	 *
	 * @return true|WP_Error
	 */
	public static function sync() {
		$lic = self::get();
		if ( '' === $lic['key'] ) {
			return new WP_Error( 'no_key', '라이선스 키를 먼저 넣어 주세요.' );
		}
		$url  = add_query_arg( array( 'key' => rawurlencode( $lic['key'] ), 'site' => rawurlencode( self::site() ) ), self::feed_url() );
		$resp = wp_remote_get( $url, array( 'timeout' => 30, 'headers' => array( 'Accept' => 'application/json' ) ) );
		if ( is_wp_error( $resp ) ) {
			self::save( array( 'message' => '서버에 연결하지 못했습니다: ' . $resp->get_error_message(), 'checked' => time() ) );
			return $resp;
		}
		$code = wp_remote_retrieve_response_code( $resp );
		$body = json_decode( wp_remote_retrieve_body( $resp ), true );
		if ( 200 !== $code || ! is_array( $body ) || ! isset( $body['items'] ) ) {
			$msg = is_array( $body ) && ! empty( $body['message'] ) ? $body['message'] : '서버 응답 코드 ' . $code;
			self::save( array( 'status' => 403 === $code ? 'invalid' : $lic['status'], 'message' => $msg, 'checked' => time() ) );
			return new WP_Error( 'feed_error', $msg );
		}
		$items = array();
		foreach ( (array) $body['items'] as $it ) {
			if ( empty( $it['id'] ) || empty( $it['content'] ) ) {
				continue;
			}
			$items[] = array(
				'id'       => (int) $it['id'],
				'title'    => sanitize_text_field( $it['title'] ?? '' ),
				'cats'     => array_map( 'sanitize_text_field', (array) ( $it['cats'] ?? array() ) ),
				'keywords' => array_map( 'sanitize_text_field', (array) ( $it['keywords'] ?? array() ) ),
				'content'  => (string) $it['content'],
				// 대시보드 미리 보기 그림(커뮤니티 서버의 패턴 대표 이미지)
				'thumb'    => esc_url_raw( (string) ( $it['thumb'] ?? '' ) ),
			);
		}
		$css = array();
		foreach ( (array) ( $body['css'] ?? array() ) as $uid => $rules ) {
			if ( preg_match( '/^[A-Za-z0-9_-]+$/', (string) $uid ) ) {
				$css[ $uid ] = str_replace( '<', '', (string) $rules );
			}
		}
		// 패턴 CSS는 합쳐 둔다(예전에 넣은 패턴의 CSS를 지우지 않도록)
		$old = get_option( WPL_All100_Assets::CSS_OPTION, array() );
		update_option( WPL_All100_Assets::CSS_OPTION, array_merge( is_array( $old ) ? $old : array(), $css ), false );
		update_option( WPL_All100_Patterns::OPTION, array( 'version' => (string) ( $body['version'] ?? '' ), 'synced' => time(), 'items' => $items ), false );
		self::save( array( 'status' => 'valid', 'message' => '', 'checked' => time(), 'synced' => time(), 'version' => (string) ( $body['version'] ?? '' ) ) );
		return true;
	}

	public static function cron_sync() {
		if ( self::import_kadence_key() ) {
			return; // 가져오면서 이미 받았다
		}
		if ( '' !== self::get()['key'] ) {
			self::sync();
		}
	}

	/**
	 * 1.x 사용자: Kadence Blocks의 패턴 라이브러리 연결(설정 kadence_blocks_cloud의 connections)에
	 * 워플 커뮤니티 키가 있으면, 2.0 키가 비어 있을 때 한 번만 가져와 바로 패턴을 받는다.
	 * 다시 넣지 않아도 업데이트 뒤 새 패턴을 그대로 받게 하려는 것.
	 *
	 * @return bool 가져왔으면 true
	 */
	public static function import_kadence_key() {
		if ( '' !== self::get()['key'] || get_option( self::IMPORTED ) ) {
			return false;
		}
		if ( is_admin() && ! current_user_can( 'manage_options' ) && ! wp_doing_cron() ) {
			return false;
		}
		$key = self::kadence_key();
		if ( '' === $key ) {
			return false;
		}
		update_option( self::IMPORTED, time(), false );
		self::save( array( 'key' => $key, 'status' => '', 'message' => '', 'from' => 'kadence' ) );
		self::sync();
		return true;
	}

	/** Kadence 패턴 라이브러리 연결 중 우리 패턴 서버와 같은 주소의 키 */
	public static function kadence_key() {
		$stored   = get_option( 'kadence_blocks_cloud' );
		$settings = is_string( $stored ) ? json_decode( $stored, true ) : $stored;
		if ( ! is_array( $settings ) || empty( $settings['connections'] ) || ! is_array( $settings['connections'] ) ) {
			return '';
		}
		$host = self::host( self::feed_url() );
		foreach ( $settings['connections'] as $c ) {
			if ( is_array( $c ) && ! empty( $c['key'] ) && ! empty( $c['url'] ) && '' !== $host && self::host( (string) $c['url'] ) === $host ) {
				return trim( sanitize_text_field( (string) $c['key'] ) );
			}
		}
		return '';
	}

	/** 주소의 호스트(포트 포함, www. 뺌, 소문자) */
	private static function host( $url ) {
		$p = wp_parse_url( $url );
		if ( empty( $p['host'] ) ) {
			return '';
		}
		$h = strtolower( preg_replace( '/^www\./i', '', $p['host'] ) );
		return isset( $p['port'] ) ? $h . ':' . $p['port'] : $h;
	}

	/** 화면에 보일 키(앞 4자리·뒤 4자리만) */
	public static function masked() {
		$k = self::get()['key'];
		if ( strlen( $k ) <= 10 ) {
			return $k ? str_repeat( '•', strlen( $k ) ) : '';
		}
		return substr( $k, 0, 4 ) . str_repeat( '•', 8 ) . substr( $k, -4 );
	}
}
