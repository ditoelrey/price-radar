package mk.priceradar.api.outbound;

import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Reads the redirect target and appends to the click ledger. */
@Repository
public class OutboundRepository {

    private final JdbcClient db;

    public OutboundRepository(JdbcClient db) {
        this.db = db;
    }

    /**
     * Everything the redirect needs, in one round trip.
     *
     * <p>Deliberately not filtered on {@code in_stock}: a shopper who clicks
     * an offer we believe is sold out should still be sent to the shop, which
     * may well know better than our last check does. Nor on
     * {@code m.is_active}: a merchant can be deactivated between the page
     * render and the click, and refusing the redirect at that point would
     * lose a click we have already shown.
     */
    private static final String TARGET = """
            SELECT ov.id          AS variant_id,
                   mo.id          AS offer_id,
                   mo.product_id  AS product_id,
                   m.id           AS merchant_id,
                   m.country_code AS country_code,
                   mo.product_url AS product_url,
                   m.affiliate_url_template AS affiliate_template,
                   ov.price_minor AS price_minor,
                   ov.currency_code AS currency_code
              FROM offer_variant ov
              JOIN merchant_offer mo ON mo.id = ov.offer_id
              JOIN merchant m        ON m.id = mo.merchant_id
             WHERE ov.id = :variantId
            """;

    private static final String INSERT_CLICK = """
            INSERT INTO click_event (
                    occurred_at, product_id, offer_id, offer_variant_id,
                    merchant_id, country_code, price_at_click_minor,
                    currency_code, session_id, ip_hash, ua_hash, referer, is_bot)
                 VALUES (now(), :productId, :offerId, :variantId, :merchantId,
                         :country, :priceMinor, :currency, :sessionId, :ipHash,
                         :uaHash, :referer, :isBot)
            """;

    public Optional<ClickTarget> findTarget(long variantId) {
        return db.sql(TARGET).param("variantId", variantId)
                .query((rs, rowNum) -> new ClickTarget(
                        rs.getLong("variant_id"),
                        rs.getLong("offer_id"),
                        (Long) rs.getObject("product_id"),
                        rs.getLong("merchant_id"),
                        rs.getString("country_code"),
                        rs.getString("product_url"),
                        rs.getString("affiliate_template"),
                        rs.getLong("price_minor"),
                        rs.getString("currency_code")))
                .optional();
    }

    public void recordClick(ClickTarget target, ClickContext context) {
        db.sql(INSERT_CLICK)
                .param("productId", target.productId())
                .param("offerId", target.offerId())
                .param("variantId", target.variantId())
                .param("merchantId", target.merchantId())
                .param("country", target.countryCode())
                .param("priceMinor", target.priceMinor())
                .param("currency", target.currency())
                .param("sessionId", context.sessionId())
                .param("ipHash", context.ipHash())
                .param("uaHash", context.uaHash())
                .param("referer", context.referer())
                .param("isBot", context.bot())
                .update();
    }

    public record ClickTarget(long variantId, long offerId, Long productId,
                              long merchantId, String countryCode,
                              String productUrl, String affiliateTemplate,
                              long priceMinor, String currency) {

        /**
         * Where to send the shopper.
         *
         * <p>When a merchant has an affiliate template, the deep link goes
         * through it so the click is attributable; otherwise straight to the
         * shop's own page, tagged so the shop can see where it came from.
         *
         * <p>The template path is left alone deliberately. A network's link
         * carries its own attribution and its own rules about what may be
         * appended, and ours would at best be redundant there.
         */
        public String redirectUrl() {
            if (affiliateTemplate == null || affiliateTemplate.isBlank()) {
                return withCampaignTags(productUrl, variantId);
            }
            return affiliateTemplate
                    .replace("{url}", java.net.URLEncoder.encode(
                            productUrl, java.nio.charset.StandardCharsets.UTF_8))
                    .replace("{rawUrl}", productUrl)
                    .replace("{variantId}", Long.toString(variantId));
        }
    }

    /**
     * The shop's own URL with our campaign tags on it.
     *
     * <p>Built by hand rather than with {@link java.net.URI}, because
     * these strings come from nine different shops and a URI that throws
     * on a stray space or an unescaped bracket would turn a billable
     * click into a 404. String surgery cannot fail that way.
     *
     * <p>Three things it has to get right:
     *
     * <ul>
     *   <li>A fragment is split off first and re-attached last.
     *       Appending after a {@code #} puts the parameters inside the
     *       fragment, where no server or analytics tool will ever see
     *       them.</li>
     *   <li>{@code ?} only when the URL has no query yet, {@code &}
     *       when it has -- and neither when it ends in a bare
     *       {@code ?}.</li>
     *   <li>A tag the shop already set is left as it found it. Several
     *       of these product URLs come out of the shops' own campaigns
     *       with a {@code utm_source} already on them, and overwriting
     *       it would corrupt their reporting to fix ours.</li>
     * </ul>
     */
    static String withCampaignTags(String url, long variantId) {
        if (url == null || url.isBlank()) {
            return url;
        }
        int hash = url.indexOf('#');
        String fragment = hash >= 0 ? url.substring(hash) : "";
        String head = hash >= 0 ? url.substring(0, hash) : url;

        int mark = head.indexOf('?');
        String query = mark >= 0 ? head.substring(mark + 1) : "";

        StringBuilder tags = new StringBuilder();
        addTag(tags, query, "utm_source", "topcena.mk");
        addTag(tags, query, "utm_medium", "referral");
        addTag(tags, query, "utm_campaign", "price-comparison");
        addTag(tags, query, "utm_content", Long.toString(variantId));
        if (tags.isEmpty()) {
            return url;
        }

        String separator = mark < 0 ? "?" : (query.isEmpty() ? "" : "&");
        return head + separator + tags + fragment;
    }

    private static void addTag(StringBuilder tags, String query,
                               String key, String value) {
        if (hasParam(query, key)) {
            return;
        }
        if (!tags.isEmpty()) {
            tags.append('&');
        }
        tags.append(key).append('=').append(value);
    }

    private static boolean hasParam(String query, String key) {
        if (query.isEmpty()) {
            return false;
        }
        for (String part : query.split("&")) {
            int equals = part.indexOf('=');
            String name = equals >= 0 ? part.substring(0, equals) : part;
            if (name.equalsIgnoreCase(key)) {
                return true;
            }
        }
        return false;
    }

    public record ClickContext(String sessionId, byte[] ipHash, byte[] uaHash,
                               String referer, boolean bot) {
    }
}
