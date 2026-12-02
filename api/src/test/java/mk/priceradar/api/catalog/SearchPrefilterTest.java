package mk.priceradar.api.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * The index-usable half of the search predicate.
 *
 * <p>Three slots, each an ILIKE pattern against {@code product.search_text},
 * in front of the exact per-column test. They are allowed to be redundant
 * and they are not allowed to be wrong in one direction: a slot must never
 * exclude a product the real test would keep, which is guaranteed as long
 * as every pattern comes from a token of the same query.
 */
class SearchPrefilterTest {

    @Test
    @DisplayName("the slots are the query's own tokens, wrapped")
    void slotsAreTokens() {
        assertThat(CatalogRepository.searchPrefilter("adidas samba", 0))
                .isEqualTo("%adidas%");
        assertThat(CatalogRepository.searchPrefilter("adidas samba", 1))
                .isEqualTo("%samba%");
    }

    @Test
    @DisplayName("ranked by the longest literal run, which is what the index reads")
    void rankedByLiteralRun() {
        // "nike"(4) beats "air"(3) and "max"(3).
        assertThat(CatalogRepository.searchPrefilter("air nike max", 0))
                .isEqualTo("%nike%");
    }

    @Test
    @DisplayName("a wildcard breaks the run it sits in")
    void wildcardsDoNotCount() {
        // `3-stripes` becomes `3%stripes`: runs of 1 and 7, so 7 -- which
        // still beats `adidas`, at 6.
        assertThat(CatalogRepository.searchPrefilter("adidas 3-stripes", 0))
                .isEqualTo("%3%stripes%");
        assertThat(CatalogRepository.searchPrefilter("adidas 3-stripes", 1))
                .isEqualTo("%adidas%");
    }

    @Test
    @DisplayName("a query with fewer words leaves the later slots off")
    void unusedSlotsAreNull() {
        assertThat(CatalogRepository.searchPrefilter("nike", 0))
                .isEqualTo("%nike%");
        assertThat(CatalogRepository.searchPrefilter("nike", 1)).isNull();
        assertThat(CatalogRepository.searchPrefilter("nike", 2)).isNull();
    }

    @Test
    @DisplayName("a query with no usable token switches every slot off")
    void noTokensAtAll() {
        for (int slot = 0; slot < 3; slot++) {
            assertThat(CatalogRepository.searchPrefilter("---", slot)).isNull();
            assertThat(CatalogRepository.searchPrefilter("%", slot)).isNull();
            assertThat(CatalogRepository.searchPrefilter("   ", slot)).isNull();
            assertThat(CatalogRepository.searchPrefilter(null, slot)).isNull();
        }
    }

    @Test
    @DisplayName("a pasted link is one long token, which is the best filter there is")
    void pastedLink() {
        String url = "https://www.sport-m.com.mk/ProductCatalog/ProductDetails"
                + "?ProductID=W5011996A-1KD";
        assertThat(CatalogRepository.searchPrefilter(url, 0))
                .isEqualTo("%" + CatalogRepository.tokenQuery(url)[0] + "%");
        assertThat(CatalogRepository.searchPrefilter(url, 1)).isNull();
    }

    @Test
    @DisplayName("every slot is a token of the query, so none can over-exclude")
    void everySlotComesFromTheQuery() {
        String query = "under armour hoodie men";
        String[] tokens = CatalogRepository.tokenQuery(query);
        for (int slot = 0; slot < 3; slot++) {
            String pattern = CatalogRepository.searchPrefilter(query, slot);
            assertThat(pattern).isNotNull();
            assertThat(tokens)
                    .contains(pattern.substring(1, pattern.length() - 1));
        }
    }
}
