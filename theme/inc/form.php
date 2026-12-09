<?php
/**
 * Форма заявки: шорткод [biart_form variant="ask|lead" lang="kk"].
 *
 * Нативные блоки форму не дают, а Custom HTML проект не использует (правило 1 CLAUDE.md),
 * поэтому форма выводится шорткодом из блока «Шорткод». assets/js/form.js проверяет поля,
 * отправляет заявку лидом в Битрикс24 (если задан BIART_BITRIX_WEBHOOK) и открывает WhatsApp
 * менеджера с готовым текстом. Весь вывод экранируется.
 */

defined( 'ABSPATH' ) || exit;

const BIART_WA_NUMBER = '77007103300';

/**
 * Адрес веб-приложения Google Apps Script (CRM в Google Таблице, см. crm/README.md).
 * Пусто — заявка только открывает WhatsApp. Задаётся в wp-config.php: define( 'BIART_CRM_URL', 'https://script.google.com/macros/s/…/exec' );
 */
if ( ! defined( 'BIART_CRM_URL' ) ) {
	define( 'BIART_CRM_URL', '' );
}
// Тот же токен — в свойствах Apps Script (TOKEN). Он виден в коде страницы, поэтому это фильтр от случайных
// ботов, бьющих по адресам скриптов, а не секрет; настоящая защита — лимиты в самом скрипте.
if ( ! defined( 'BIART_CRM_TOKEN' ) ) {
	define( 'BIART_CRM_TOKEN', '' );
}

/**
 * Битрикс24: адрес входящего вебхука с правами CRM, например https://biart.bitrix24.kz/rest/1/abcdef123/ .
 * Это ключ доступа к CRM — только в wp-config.php на хостинге, никогда в коде темы и в репозитории:
 * define( 'BIART_BITRIX_WEBHOOK', 'https://…bitrix24.kz/rest/…/…/' );
 * Пусто — заявки в Битрикс не уходят, форма просто открывает WhatsApp, как раньше.
 */
if ( ! defined( 'BIART_BITRIX_WEBHOOK' ) ) {
	define( 'BIART_BITRIX_WEBHOOK', '' );
}

function biart_bitrix_on(): bool {
	return (bool) preg_match( '~^https://[a-z0-9-]+\.bitrix24\.(kz|ru|com|by|ua|eu|de)/rest/\d+/[A-Za-z0-9]+/?$~', (string) BIART_BITRIX_WEBHOOK );
}

/** Приём заявки с сайта: POST /wp-json/biart/v1/lead → лид в Битрикс24 с источником «Веб-сайт». */
add_action( 'rest_api_init', function () {
	register_rest_route( 'biart/v1', '/lead', array(
		'methods'             => 'POST',
		'permission_callback' => '__return_true',
		'callback'            => 'biart_lead_to_bitrix',
	) );
} );

function biart_lead_to_bitrix( WP_REST_Request $r ) {
	if ( ! biart_bitrix_on() ) {
		return new WP_REST_Response( array( 'ok' => false ), 503 );
	}
	$s = static fn( $k, $max ) => mb_substr( trim( preg_replace( '/[\x00-\x1f\x7f<>]+/u', ' ', (string) $r->get_param( $k ) ) ), 0, $max );
	if ( '' !== $s( 'website', 50 ) ) { // ловушка для ботов
		return new WP_REST_Response( array( 'ok' => true ), 200 );
	}
	$name  = $s( 'name', 60 );
	$phone = $s( 'phone', 22 );
	$digits = preg_replace( '/\D/', '', $phone );
	if ( mb_strlen( $name ) < 2 || strlen( $digits ) < 10 || strlen( $digits ) > 15 ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'invalid' ), 400 );
	}
	// не больше одной заявки с номера за 2 минуты и 10 заявок с адреса за час — от повторных нажатий и спама
	$ip  = preg_replace( '/[^0-9a-f:.]/i', '', (string) ( $_SERVER['REMOTE_ADDR'] ?? '' ) );
	$kp  = 'biart_l_' . md5( $digits );
	$ki  = 'biart_li_' . md5( $ip );
	$cnt = (int) get_transient( $ki );
	if ( get_transient( $kp ) || $cnt >= 10 ) {
		return new WP_REST_Response( array( 'ok' => true, 'dup' => true ), 200 );
	}
	set_transient( $kp, 1, 2 * MINUTE_IN_SECONDS );
	set_transient( $ki, $cnt + 1, HOUR_IN_SECONDS );

	$kind  = in_array( $s( 'source', 10 ), array( 'ask', 'lead', 'rent' ), true ) ? $s( 'source', 10 ) : 'ask';
	$kinds = array( 'ask' => 'вопрос', 'lead' => 'запись на занятие', 'rent' => 'аренда зала' );
	$page  = '/' . ltrim( $s( 'page', 120 ), '/' );
	$lines = array( 'Заявка с сайта biart.kz (' . $kinds[ $kind ] . ')', 'Страница: https://biart.kz' . $page );
	foreach ( array( 'age' => 'Возраст', 'direction' => 'Направление', 'event' => 'Событие', 'date' => 'Дата', 'message' => 'Сообщение', 'lang' => 'Язык страницы', 'ref' => 'Пришёл с' ) as $k => $label ) {
		$v = $s( $k, 'message' === $k ? 500 : 120 );
		if ( '' !== $v ) {
			$lines[] = $label . ': ' . $v;
		}
	}
	$fields = array(
		'TITLE'              => 'Сайт: ' . $kinds[ $kind ] . ' — ' . $name,
		'NAME'               => $name,
		'PHONE'              => array( array( 'VALUE' => $phone, 'VALUE_TYPE' => 'MOBILE' ) ),
		'SOURCE_ID'          => 'WEB',
		'SOURCE_DESCRIPTION' => 'biart.kz' . $page,
		'COMMENTS'           => implode( "<br>\n", array_map( 'esc_html', $lines ) ),
		'OPENED'             => 'Y',
	);
	foreach ( array( 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term' ) as $u ) {
		$v = $s( $u, 100 );
		if ( '' !== $v ) {
			$fields[ strtoupper( $u ) ] = $v;
		}
	}
	$res = wp_remote_post(
		trailingslashit( BIART_BITRIX_WEBHOOK ) . 'crm.lead.add.json',
		array(
			'timeout' => 8,
			'headers' => array( 'Content-Type' => 'application/json' ),
			'body'    => wp_json_encode( array( 'fields' => $fields, 'params' => array( 'REGISTER_SONET_EVENT' => 'Y' ) ) ),
		)
	);
	$code = is_wp_error( $res ) ? 0 : (int) wp_remote_retrieve_response_code( $res );
	if ( 200 !== $code ) {
		delete_transient( $kp ); // дать повторить
		error_log( 'BIART Bitrix lead failed: ' . ( is_wp_error( $res ) ? $res->get_error_message() : $code . ' ' . substr( (string) wp_remote_retrieve_body( $res ), 0, 200 ) ) );
		// Код ошибки Битрикса (без адреса вебхука) — чтобы причину было видно без доступа к журналам сервера.
		$bx = is_wp_error( $res ) ? array( 'error' => 'transport', 'error_description' => $res->get_error_message() ) : (array) json_decode( (string) wp_remote_retrieve_body( $res ), true );
		return new WP_REST_Response( array( 'ok' => false, 'http' => $code, 'bitrix' => mb_substr( (string) ( $bx['error'] ?? '' ), 0, 60 ), 'detail' => mb_substr( wp_strip_all_tags( (string) ( $bx['error_description'] ?? '' ) ), 0, 160 ) ), 502 );
	}
	return new WP_REST_Response( array( 'ok' => true ), 200 );
}

function biart_form_shortcode( $atts ): string {
	$a    = shortcode_atts( array( 'variant' => 'ask', 'lang' => '' ), $atts, 'biart_form' );
	$kk   = 'kk' === $a['lang'];
	$lead = 'lead' === $a['variant'];
	$rent = 'rent' === $a['variant'];
	$kind = $rent ? 'rent' : ( $lead ? 'lead' : 'ask' );
	$t    = static fn( string $ru, string $kz ): string => $kk ? $kz : $ru;

	$ages = $kk
		? array( '5–10 жас', '11–13 жас', '14–17 жас', 'Ересек 18+' )
		: array( '5–10 лет', '11–13 лет', '14–17 лет', 'Взрослый 18+' );
	$dirs = $kk
		? array( 'Музыка өнері', 'Хореография', 'Актёрлік шеберлік', 'Digital & Visual Arts', 'Әзірге білмеймін' )
		: array( 'Музыкальное искусство', 'Хореография', 'Актёрское мастерство', 'Digital & Visual Arts', 'Пока не знаю' );

	$events = $kk
		? array( 'Конференция / QBR', 'Концерт', 'Спектакль', 'Корпоратив', 'Басқа' )
		: array( 'Конференция / QBR', 'Концерт', 'Спектакль', 'Корпоратив', 'Другое' );
	$id = 'bf-' . $kind;
	ob_start();
	?>
	<form class="biart-form is-<?php echo esc_attr( $kind ); ?>" novalidate
		data-wa="<?php echo esc_attr( BIART_WA_NUMBER ); ?>" data-lang="<?php echo esc_attr( $kk ? 'kk' : 'ru' ); ?>" data-variant="<?php echo esc_attr( $kind ); ?>" data-crm="<?php echo esc_url( BIART_CRM_URL ); ?>" data-crm-token="<?php echo esc_attr( BIART_CRM_TOKEN ); ?>"<?php if ( biart_bitrix_on() ) : ?> data-lead="<?php echo esc_url( rest_url( 'biart/v1/lead' ) ); ?>"<?php endif; ?>>
		<input type="text" name="website" class="bf-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
		<div class="bf-grid">
			<div class="bf-field">
				<label for="<?php echo esc_attr( $id ); ?>-name"><?php echo esc_html( $t( 'Имя', 'Аты' ) ); ?></label>
				<input id="<?php echo esc_attr( $id ); ?>-name" type="text" name="name" autocomplete="name" maxlength="60" required
					placeholder="<?php echo esc_attr( $t( 'Как к вам обращаться', 'Сізге қалай жүгінуге болады' ) ); ?>" aria-describedby="<?php echo esc_attr( $id ); ?>-name-e">
				<span class="bf-error" id="<?php echo esc_attr( $id ); ?>-name-e" role="alert"></span>
			</div>
			<div class="bf-field">
				<label for="<?php echo esc_attr( $id ); ?>-phone"><?php echo esc_html( $t( 'Телефон', 'Телефон' ) ); ?></label>
				<input id="<?php echo esc_attr( $id ); ?>-phone" type="tel" name="phone" inputmode="tel" autocomplete="tel" maxlength="22" required
					placeholder="+7 (700) 000-00-00" aria-describedby="<?php echo esc_attr( $id ); ?>-phone-e">
				<span class="bf-error" id="<?php echo esc_attr( $id ); ?>-phone-e" role="alert"></span>
			</div>
			<?php if ( $rent ) : ?>
			<div class="bf-field">
				<label for="<?php echo esc_attr( $id ); ?>-event"><?php echo esc_html( $t( 'Тип события', 'Іс-шара түрі' ) ); ?></label>
				<select id="<?php echo esc_attr( $id ); ?>-event" name="event">
					<option value=""><?php echo esc_html( $t( 'Выберите', 'Таңдаңыз' ) ); ?></option>
					<?php foreach ( $events as $v ) : ?>
						<option value="<?php echo esc_attr( $v ); ?>"><?php echo esc_html( $v ); ?></option>
					<?php endforeach; ?>
				</select>
			</div>
			<div class="bf-field">
				<label for="<?php echo esc_attr( $id ); ?>-date"><?php echo esc_html( $t( 'Желаемая дата', 'Қалаған күні' ) ); ?></label>
				<input id="<?php echo esc_attr( $id ); ?>-date" type="date" name="date">
			</div>
			<?php endif; ?>
			<?php if ( $lead ) : ?>
			<div class="bf-field">
				<label for="<?php echo esc_attr( $id ); ?>-age"><?php echo esc_html( $t( 'Возраст', 'Жасы' ) ); ?></label>
				<select id="<?php echo esc_attr( $id ); ?>-age" name="age">
					<option value=""><?php echo esc_html( $t( 'Выберите', 'Таңдаңыз' ) ); ?></option>
					<?php foreach ( $ages as $v ) : ?>
						<option value="<?php echo esc_attr( $v ); ?>"><?php echo esc_html( $v ); ?></option>
					<?php endforeach; ?>
				</select>
			</div>
			<div class="bf-field">
				<label for="<?php echo esc_attr( $id ); ?>-dir"><?php echo esc_html( $t( 'Направление', 'Бағыт' ) ); ?></label>
				<select id="<?php echo esc_attr( $id ); ?>-dir" name="direction">
					<option value=""><?php echo esc_html( $t( 'Выберите', 'Таңдаңыз' ) ); ?></option>
					<?php foreach ( $dirs as $v ) : ?>
						<option value="<?php echo esc_attr( $v ); ?>"><?php echo esc_html( $v ); ?></option>
					<?php endforeach; ?>
				</select>
			</div>
			<?php endif; ?>
			<div class="bf-field bf-wide">
				<label for="<?php echo esc_attr( $id ); ?>-msg"><?php echo esc_html( ( $lead || $rent ) ? $t( 'Комментарий', 'Түсініктеме' ) : $t( 'Ваш вопрос', 'Сұрағыңыз' ) ); ?> <small><?php echo esc_html( $t( '(необязательно)', '(міндетті емес)' ) ); ?></small></label>
				<textarea id="<?php echo esc_attr( $id ); ?>-msg" name="message" rows="3" maxlength="500"></textarea>
			</div>
		</div>
		<div class="bf-consent-wrap">
			<label class="bf-consent">
				<input type="checkbox" name="consent" required aria-describedby="<?php echo esc_attr( $id ); ?>-consent-e">
				<span>
					<?php
					$btn = ( $lead || $rent ) ? $t( 'Отправить заявку', 'Өтінім жіберу' ) : $t( 'Далее', 'Әрі қарай өту' );
					if ( $kk ) {
						echo '«' . esc_html( $btn ) . '» түймесін басу арқылы сіз жеке деректерді жинауға және өңдеуге келісім бересіз, ';
						echo '<a href="/privacy-policy/">Құпиялылық саясатын</a> қабылдайсыз және <a href="/dogovor-publichnoj-oferty/">пайдаланушы келісімінің шарттарымен</a> келісесіз.';
					} else {
						echo 'Нажимая кнопку «' . esc_html( $btn ) . '», вы даёте согласие на сбор и обработку персональных данных, принимаете ';
						echo '<a href="/privacy-policy/">Политику конфиденциальности</a> и соглашаетесь с <a href="/dogovor-publichnoj-oferty/">Условиями пользовательского соглашения</a>.';
					}
					?>
				</span>
			</label>
			<span class="bf-error" id="<?php echo esc_attr( $id ); ?>-consent-e" role="alert"></span>
		</div>
		<div class="bf-actions">
			<button type="submit" class="bf-submit"><?php echo esc_html( ( $lead || $rent ) ? $t( 'Отправить заявку', 'Өтінім жіберу' ) : $t( 'Далее', 'Әрі қарай өту' ) ); ?></button>
			<p class="bf-status" role="status" aria-live="polite"></p>
		</div>
		<noscript>
			<p class="bf-nojs"><a href="https://wa.me/<?php echo esc_attr( BIART_WA_NUMBER ); ?>"><?php echo esc_html( $t( 'Включите JavaScript или напишите нам в WhatsApp', 'JavaScript қосыңыз немесе WhatsApp-қа жазыңыз' ) ); ?></a></p>
		</noscript>
	</form>
	<?php
	return (string) ob_get_clean();
}
add_shortcode( 'biart_form', 'biart_form_shortcode' );
