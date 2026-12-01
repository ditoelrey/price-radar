import { graph, type JsonLd } from "@/lib/structured-data";

/**
 * A JSON-LD graph, in the one way React will not mangle.
 *
 * `dangerouslySetInnerHTML` is required: React escapes text children, so
 * a `<script>` with `{json}` inside ships `&quot;@type&quot;` and no
 * parser reads it.
 *
 * The content is ours -- built in `lib/structured-data` from typed API
 * fields and run through `JSON.stringify` -- so the only injection route
 * left is a product name containing `</script`. `JSON.stringify` does not
 * escape that, and a merchant controls product names, so the sequence is
 * broken here rather than trusted. The `\\u003c` form stays valid JSON and
 * parses back to the same string.
 */
export function StructuredData({ nodes }: { nodes: JsonLd[] }) {
  if (nodes.length === 0) return null;
  const json = graph(...nodes).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
