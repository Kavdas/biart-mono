<?php
/**
 * Акция на групповой абонемент: 30 000 ₸ до конца BIART_PROMO_END, потом 40 000 ₸.
 *
 * - Полоса над шапкой (части promo / promo-kz) с таймером (assets/js/promo.js); срок отдаётся в data-end.
 * - После срока полоса не выводится, а во всех текстах страниц «30 000 ₸» показывается как «40 000 ₸»,
 *   а «90 000 ₸» (сразу за 3 месяца) — как «120 000 ₸» (карточки направлений, «Абонементы», FAQ). В базе тексты не меняются — замена при выводе; когда
 *   поправите тексты в админке на 40 000, замена просто перестанет что-либо находить.
 * - Если страница взята из кэша, ту же замену и скрытие полосы делает promo.js.
 * Новая акция: поменять дату и цены здесь, текст в parts/promo*.html и в assets/js/promo.js.
 */

defined( 'ABSPATH' ) || exit;

const BIART_PROMO_END = '2027-01-01T00:00:00+05:00';   // акция идёт по 31.12.2026 включительно (время Астаны)

function biart_promo_over() {
	return time() >= strtotime( BIART_PROMO_END );
}

// Цены после акции (пробел обычный, неразрывный или &nbsp;): абонемент на месяц 30 000 → 40 000 ₸,
// сразу за 3 месяца 90 000 → 120 000 ₸. «130 000», «70 000», «80 000» не трогает.
const BIART_PROMO_PRICES = array( '30' => '40', '90' => '120' );
function biart_promo_reprice( $html ) {
	return preg_replace_callback(
		'/(?<![\d.,])(30|90)((?:\s|&nbsp;|\x{00A0})000(?:\s|&nbsp;|\x{00A0})*₸)/u',
		function ( $m ) {
			return BIART_PROMO_PRICES[ $m[1] ] . $m[2];
		},
		$html
	);
}

add_filter(
	'render_block_core/group',
	function ( $html, $block ) {
		if ( false === strpos( $block['attrs']['className'] ?? '', 'promo-bar' ) ) {
			return $html;
		}
		if ( biart_promo_over() ) {
			return '';
		}
		$p = new WP_HTML_Tag_Processor( $html );
		if ( $p->next_tag() ) {
			$p->set_attribute( 'data-end', BIART_PROMO_END );
		}
		return $p->get_updated_html();
	},
	10,
	2
);

add_filter(
	'the_content',
	function ( $html ) {
		return biart_promo_over() ? biart_promo_reprice( $html ) : $html;
	},
	99
);
