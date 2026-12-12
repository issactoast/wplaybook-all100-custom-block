<?php
/**
 * 관리 화면: 워플 블록
 *
 * 라이선스 넣기·패턴 받기, 색(팔레트) 설정, 받아 둔 패턴 목록, 쓰는 법.
 *
 * @package WPlaybook_All100
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class WPL_All100_Admin {

	const SLUG = 'wplaybook-blocks';

	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_post_wplaybook_all100_save', array( __CLASS__, 'handle' ) );
		add_filter( 'plugin_action_links_' . plugin_basename( WPL_ALL100_FILE ), array( __CLASS__, 'links' ) );
	}

	public static function links( $links ) {
		array_unshift( $links, '<a href="' . esc_url( admin_url( 'admin.php?page=' . self::SLUG ) ) . '">설정</a>' );
		return $links;
	}

	public static function menu() {
		add_menu_page( '워플 블록', '워플 블록', 'manage_options', self::SLUG, array( __CLASS__, 'page' ), 'dashicons-layout', 59 );
	}

	/** 폼 처리 */
	public static function handle() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( '권한이 없습니다.' );
		}
		check_admin_referer( 'wplaybook_all100_save' );
		$do  = isset( $_POST['do'] ) ? sanitize_key( wp_unslash( $_POST['do'] ) ) : '';
		$msg = '';
		if ( 'license' === $do ) {
			$key = isset( $_POST['license_key'] ) ? trim( sanitize_text_field( wp_unslash( $_POST['license_key'] ) ) ) : '';
			if ( '' !== $key ) {
				WPL_All100_License::save( array( 'key' => $key, 'status' => '', 'from' => '' ) );
			}
			$r   = WPL_All100_License::sync();
			$msg = is_wp_error( $r ) ? 'err:' . $r->get_error_message() : 'ok:라이선스를 확인하고 패턴을 받았습니다.';
		} elseif ( 'sync' === $do ) {
			$r   = WPL_All100_License::sync();
			$msg = is_wp_error( $r ) ? 'err:' . $r->get_error_message() : 'ok:패턴을 다시 받았습니다.';
		} elseif ( 'forget' === $do ) {
			delete_option( WPL_All100_License::OPTION );
			$msg = 'ok:라이선스 키를 지웠습니다. 이미 넣은 패턴은 그대로 보입니다.';
		} elseif ( 'palette' === $do ) {
			$mode = isset( $_POST['palette'] ) && 'theme' === $_POST['palette'] ? 'theme' : 'all100';
			update_option( WPL_All100_Assets::PALETTE_OPTION, $mode, false );
			$msg = 'ok:색 설정을 저장했습니다.';
		}
		wp_safe_redirect( add_query_arg( array( 'page' => self::SLUG, 'wpl_msg' => rawurlencode( $msg ) ), admin_url( 'admin.php' ) ) );
		exit;
	}

	private static function form_open( $do ) {
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		echo '<input type="hidden" name="action" value="wplaybook_all100_save">';
		echo '<input type="hidden" name="do" value="' . esc_attr( $do ) . '">';
		wp_nonce_field( 'wplaybook_all100_save' );
	}

	public static function page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$lic   = WPL_All100_License::get();
		$items = WPL_All100_Patterns::items();
		$cats  = array();
		foreach ( $items as $p ) {
			foreach ( (array) $p['cats'] as $c ) {
				$cats[ $c ] = ( $cats[ $c ] ?? 0 ) + 1;
			}
		}
		$palette = get_option( WPL_All100_Assets::PALETTE_OPTION, 'all100' );
		$msg     = isset( $_GET['wpl_msg'] ) ? sanitize_text_field( wp_unslash( $_GET['wpl_msg'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		?>
		<div class="wrap wpl-admin">
			<h1>워플 블록</h1>
			<p class="description">워플 커스텀 블록 패턴을 어떤 테마에서든 일반 블록으로 쓸 수 있게 해 줍니다. 공개 화면은 워플 커뮤니티의 원래 디자인과 똑같이 보입니다.</p>
			<?php
			if ( $msg ) {
				$ok = 0 === strpos( $msg, 'ok:' );
				echo '<div class="notice notice-' . ( $ok ? 'success' : 'error' ) . ' is-dismissible"><p>' . esc_html( substr( $msg, strpos( $msg, ':' ) + 1 ) ) . '</p></div>';
			}
			?>
			<style>
				.wpl-admin .wpl-card{background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:20px 24px;margin:16px 0;max-width:880px}
				.wpl-admin .wpl-card h2{margin-top:0}
				.wpl-admin .wpl-status{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:600}
				.wpl-admin .wpl-ok{background:#e6f4ea;color:#1e7a35}.wpl-admin .wpl-bad{background:#fbe9e7;color:#b3261e}.wpl-admin .wpl-none{background:#f0f0f1;color:#50575e}
				.wpl-admin .wpl-cats{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 0;padding:0;list-style:none}
				.wpl-admin .wpl-cats li{background:#f6f7f7;border:1px solid #dcdcde;border-radius:6px;padding:4px 10px}
				.wpl-admin kbd{font-size:13px}
			</style>

			<div class="wpl-card">
				<h2>라이선스</h2>
				<p>
					상태:
					<?php
					if ( 'valid' === $lic['status'] ) {
						echo '<span class="wpl-status wpl-ok">사용 중</span>';
					} elseif ( 'invalid' === $lic['status'] ) {
						echo '<span class="wpl-status wpl-bad">확인 안 됨</span>';
					} else {
						echo '<span class="wpl-status wpl-none">미등록</span>';
					}
					if ( $lic['synced'] ) {
						echo ' &nbsp; 마지막으로 받은 때: ' . esc_html( wp_date( 'Y-m-d H:i', (int) $lic['synced'] ) );
					}
					?>
				</p>
				<?php if ( 'kadence' === $lic['from'] ) : ?>
					<p class="description">1.x에서 Kadence 패턴 라이브러리에 넣어 두신 키를 그대로 가져왔습니다. 따로 넣지 않으셔도 됩니다.</p>
				<?php endif; ?>
				<?php if ( $lic['message'] ) : ?>
					<p style="color:#b3261e"><?php echo esc_html( $lic['message'] ); ?></p>
				<?php endif; ?>
				<?php self::form_open( 'license' ); ?>
					<label for="wpl-key"><strong>라이선스 키</strong></label><br>
					<input id="wpl-key" type="password" name="license_key" class="regular-text" autocomplete="off" placeholder="<?php echo esc_attr( $lic['key'] ? WPL_All100_License::masked() : '구매 후 받은 키를 넣어 주세요' ); ?>">
					<?php submit_button( $lic['key'] ? '키 바꾸고 패턴 받기' : '등록하고 패턴 받기', 'primary', 'submit', false ); ?>
					<p class="description">워플 커뮤니티에서 구매한 ALL100 커스텀 블록 라이선스 키입니다. 이 사이트 주소(<?php echo esc_html( WPL_All100_License::site() ); ?>)로 활성화됩니다.</p>
				</form>
				<?php if ( $lic['key'] ) : ?>
					<div style="display:flex;gap:8px;margin-top:12px">
						<?php self::form_open( 'sync' ); ?><?php submit_button( '패턴 다시 받기', 'secondary', 'submit', false ); ?></form>
						<?php self::form_open( 'forget' ); ?><?php submit_button( '키 지우기', 'delete', 'submit', false ); ?></form>
					</div>
				<?php endif; ?>
			</div>

			<div class="wpl-card">
				<h2>받아 둔 패턴 <?php echo esc_html( count( $items ) ); ?>개</h2>
				<?php if ( $cats ) : ?>
					<ul class="wpl-cats">
						<?php foreach ( $cats as $c => $n ) : ?>
							<li><?php echo esc_html( $c . ' ' . $n ); ?></li>
						<?php endforeach; ?>
					</ul>
				<?php else : ?>
					<p>아직 받은 패턴이 없습니다. 라이선스를 등록하면 받아 옵니다.</p>
				<?php endif; ?>
			</div>

			<div class="wpl-card">
				<h2>쓰는 법</h2>
				<ol>
					<li>글 편집기에서 빈 줄에 <kbd>/</kbd>를 누르고 패턴 이름을 칩니다. 예: <kbd>/쿠팡</kbd>, <kbd>/목차</kbd>, <kbd>/아코디언</kbd>, <kbd>/표</kbd></li>
					<li>목록에서 고르면 그 자리에 패턴이 들어갑니다. 글자·링크·사진은 일반 블록처럼 바로 고치면 됩니다.</li>
					<li>블록 추가(+) → <strong>패턴</strong> 탭의 "워플 · …" 분류에서도 같은 패턴을 볼 수 있습니다.</li>
				</ol>
			</div>

			<div class="wpl-card">
				<h2>색</h2>
				<?php self::form_open( 'palette' ); ?>
					<p><label><input type="radio" name="palette" value="all100" <?php checked( 'all100', $palette ); ?>> 워플 ALL100 색 쓰기 (권장: 원래 디자인과 같은 색)</label></p>
					<p><label><input type="radio" name="palette" value="theme" <?php checked( 'theme', $palette ); ?>> 테마 색 따르기 (테마가 Kadence 색 변수 <code>--global-palette1~15</code>를 줄 때)</label></p>
					<p class="description">Kadence 테마를 쓰면 자동으로 테마 색을 따릅니다.</p>
					<?php submit_button( '색 설정 저장', 'secondary', 'submit', false ); ?>
				</form>
			</div>
		</div>
		<?php
	}
}
