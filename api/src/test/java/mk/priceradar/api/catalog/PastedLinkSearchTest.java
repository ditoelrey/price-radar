package mk.priceradar.api.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Search, when the shopper pastes a product link.
 *
 * <p>The fourth chip on the home page invites it, so it has to land on the
 * product rather than on the shop. Two shapes of URL to carry: Sport
 * Vision, Buzz, Sport Reality, Megasport and the rest put the product in
 * the path, while Sport-M and Sizeer put it in the query string -- all
 * 8 655 of their offers sit behind the same
 * `/ProductCatalog/ProductDetails`, told apart only by `?ProductID=`.
 *
 * <p>Which is why the tracking suffix is stripped by name. Cutting at the
 * first `?` keeps the first shape and destroys the second.
 */
class PastedLinkSearchTest {

    private static final String SPORTM =
            "https://www.sport-m.com.mk/ProductCatalog/ProductDetails"
            + "?ProductID=W5011996A-1KD";
    private static final String SIZEER =
            "https://sizeer.com.mk/ProductCatalog/ProductDetails"
            + "?ProductID=W5011996A-1KD";

    @Test
    @DisplayName("the product id survives: it is the only thing that says which product")
    void keepsTheIdentifyingParameter() {
        assertThat(CatalogRepository.withoutTrackingParams(SPORTM))
                .isEqualTo(SPORTM);
        assertThat(CatalogRepository.withoutTrackingParams(SIZEER))
                .isEqualTo(SIZEER);
    }

    @Test
    @DisplayName("the pattern still matches the URL we stored")
    void patternMatchesTheStoredUrl() {
        // What the loader wrote for offer 151652, and what ILIKE sees.
        String stored = "https://www.sport-m.com.mk/ProductCatalog/"
                + "ProductDetails?ProductID=W5011996A-1KD";
        String[] tokens = CatalogRepository.tokenQuery(SPORTM);
        assertThat(tokens).hasSize(1);
        assertThat(stored.toLowerCase())
                .matches(ilike(tokens[0].toLowerCase()));
    }

    @Test
    @DisplayName("a shared link loses its campaign suffix")
    void dropsTheSharingSuffix() {
        assertThat(CatalogRepository.withoutTrackingParams(
                SPORTM + "&utm_source=fb&utm_medium=social&fbclid=abc123"))
                .isEqualTo(SPORTM);
        assertThat(CatalogRepository.withoutTrackingParams(
                SPORTM + "&ref=1&gclid=xyz"))
                .isEqualTo(SPORTM);
    }

    @Test
    @DisplayName("the shelf the shopper came from is not the product")
    void dropsTheNavigationParameters() {
        assertThat(CatalogRepository.withoutTrackingParams(
                SIZEER + "&Segment=53&Grupa=01&PodGrupa=503"))
                .isEqualTo(SIZEER);
    }

    @Test
    @DisplayName("a path-shaped link keeps working, suffix or not")
    void pathShapedLinks() {
        String sportvision = "https://www.sportvision.mk/mk/patiki/"
                + "nike-court-vision-low/1055906";
        assertThat(CatalogRepository.withoutTrackingParams(sportvision))
                .isEqualTo(sportvision);
        assertThat(CatalogRepository.withoutTrackingParams(
                sportvision + "?utm_source=viber"))
                .isEqualTo(sportvision);
        assertThat(CatalogRepository.withoutTrackingParams(
                sportvision + "#reviews"))
                .isEqualTo(sportvision);
    }

    @Test
    @DisplayName("a query string of nothing but tracking leaves no question mark")
    void allTrackingLeavesTheBarePath() {
        assertThat(CatalogRepository.withoutTrackingParams(
                "https://buzz.mk/mk/dukser/123?utm_source=fb&fbclid=a"))
                .isEqualTo("https://buzz.mk/mk/dukser/123");
    }

    @Test
    @DisplayName("an empty parameter contributes no word")
    void emptyParametersAreDropped() {
        assertThat(CatalogRepository.withoutTrackingParams(
                "https://sizeer.com.mk/ProductCatalog/ProductDetails"
                + "?ProductID=&Colour="))
                .isEqualTo("https://sizeer.com.mk/ProductCatalog/ProductDetails");
    }

    @Test
    @DisplayName("ordinary text with a question mark is still a search")
    void notAUrl() {
        assertThat(CatalogRepository.withoutTrackingParams(
                "кои патики да купам? nike"))
                .isEqualTo("кои патики да купам? nike");
    }

    /** `tok` as ILIKE sees it, as a Java regex, so a test can assert on it. */
    private static String ilike(String token) {
        StringBuilder regex = new StringBuilder(".*");
        for (String literal : token.split("%", -1)) {
            regex.append(java.util.regex.Pattern.quote(literal));
            regex.append(".*");
        }
        return regex.toString();
    }
}
