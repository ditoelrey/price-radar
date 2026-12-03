package mk.priceradar.api.media;

import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Serves the locally stored product photos.
 *
 * The ingestion side writes content-addressed files under the media root;
 * this hands them out. Both sides see the same directory — a bind mount in
 * development, a shared volume or an object-store CDN in production — and the
 * API never writes to it.
 *
 * Paths are a SHA-256 of the file's own bytes, so a given path's content can
 * never change. That makes an immutable, year-long cache not merely safe but
 * correct, and it is the whole reason for content addressing: no invalidation
 * story is needed because nothing is ever invalidated.
 */
@Configuration
public class MediaConfig implements WebMvcConfigurer {

    private final String mediaRoot;

    public MediaConfig(@Value("${price-radar.media.root:/srv/media}") String mediaRoot) {
        this.mediaRoot = mediaRoot;
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        String location = mediaRoot.endsWith("/") ? mediaRoot : mediaRoot + "/";
        registry.addResourceHandler("/media/**")
                .addResourceLocations("file:" + location)
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(365))
                        .cachePublic()
                        .immutable());
    }
}
