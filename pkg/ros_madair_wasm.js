/* @ts-self-types="./ros_madair_wasm.d.ts" */

/**
 * A reusable compiler bound to one model set. **Construct once, compile many.**
 *
 * The expensive work — deserializing the (large) Arches model graph(s) and
 * `build_indices()` — happens once in [`Compiler::new`]; each [`Compiler::compile`]
 * then crosses only the small query-IR string. This is the design that matters
 * for a UI firing many queries at one model (facets, autocomplete): without it,
 * the free [`compile`] one-shot re-parses and re-indexes the whole graph on every
 * call. Mirrors native `DuckReader` (open once, query many).
 */
export class Compiler {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CompilerFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_compiler_free(ptr, 0);
    }
    /**
     * Lower one `Query` IR to a `SELECT DISTINCT resource_id` DuckDB SQL string,
     * reusing this compiler's already-parsed graphs. Only the query string crosses
     * the boundary. The capability booleans say which Parquet artifacts the caller
     * registered with duckdb-wasm (see the module docs). Throws on malformed query
     * JSON, a `model` absent from the graph set, or a typed compile error.
     * @param {string} query_json
     * @param {boolean} has_catalog
     * @param {boolean} has_edges
     * @param {boolean} has_concept_index
     * @param {boolean} has_ordered
     * @param {boolean} has_grid
     * @param {boolean} spatial
     * @returns {string}
     */
    compile(query_json, has_catalog, has_edges, has_concept_index, has_ordered, has_grid, spatial) {
        let deferred3_0;
        let deferred3_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(query_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            wasm.compiler_compile(retptr, this.__wbg_ptr, ptr0, len0, has_catalog, has_edges, has_concept_index, has_ordered, has_grid, spatial);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
            var ptr2 = r0;
            var len2 = r1;
            if (r3) {
                ptr2 = 0; len2 = 0;
                throw takeObject(r2);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * Lower one `Query` IR plus a JSON array of facet specs (`FacetSpec` wire
     * form, e.g. `[{"concept":{"field":"period","rollup":true}}, "model"]`) to ONE
     * grouped-count statement. Run `plan.sql` in duckdb-wasm and hand the rows to
     * [`FacetPlan::assemble`]. Same refusals as the native reader: an unknown or
     * unindexed field, a missing store, rollup without the catalog.
     *
     * `entry_universe` (optional): for a query with no `where`, take "every
     * resource of the model" from the `resources` view (the entry table, one
     * row per resource) instead of from `tiles`. Over HTTP that is the
     * difference between reading one small column and reading two columns of
     * every tile row group. OMIT it and the compiler decides from the layers
     * given to [`setLayers`](Compiler::set_layers) — yes for a stack of full
     * heads, no for anything else, and no if `setLayers` was never called.
     * `true` / `false` override that: pass `true` only when every row of the
     * entry table is a resource with tiles, since `total` and `missing`
     * otherwise count rows that `Compiler.compile` would not return (an offline
     * slice's reference-grade resources; a resource with no tiles). Needs
     * `has_resources`.
     * @param {string} query_json
     * @param {string} facets_json
     * @param {boolean} has_catalog
     * @param {boolean} has_edges
     * @param {boolean} has_concept_index
     * @param {boolean} has_ordered
     * @param {boolean} has_grid
     * @param {boolean} has_resources
     * @param {boolean} spatial
     * @param {boolean | null} [entry_universe]
     * @returns {FacetPlan}
     */
    compileFacets(query_json, facets_json, has_catalog, has_edges, has_concept_index, has_ordered, has_grid, has_resources, spatial, entry_universe) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(query_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passStringToWasm0(facets_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len1 = WASM_VECTOR_LEN;
            wasm.compiler_compileFacets(retptr, this.__wbg_ptr, ptr0, len0, ptr1, len1, has_catalog, has_edges, has_concept_index, has_ordered, has_grid, has_resources, spatial, isLikeNone(entry_universe) ? 0xFFFFFF : entry_universe ? 1 : 0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return FacetPlan.__wrap(r0);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * The ranked full-text search statement for `text`: the resources in which
     * every term occurs, best first, as rows `(resource_id, graph_id, score)`
     * (BM25; identical to native `DuckReader::search`). Returns `undefined` when
     * `text` holds no term or the limit is 0: no hits, nothing to run.
     *
     * `options_json`: `{"fields": […], "prefix": false, "limit": 20,
     * "model": "<graph id>", "filter": {<Query>}}`, every key optional. `fields`
     * uses the `text` filter's wire form (`"alias"` or `{"descriptor": "name"}`);
     * an alias needs `model` or `filter`. The capability booleans are for
     * compiling `filter` (see the module docs). Throws when `index` cannot be
     * searched (`TextIndex.refusal`), and when `fields` (or a `text` condition
     * of `filter`) names only fields that no layer's text store indexes: the
     * message names them and lists the fields that are indexed. A field only
     * some layers index does not throw; `searchGaps` reports it.
     * @param {string} text
     * @param {string} options_json
     * @param {TextIndex} index
     * @param {boolean} has_catalog
     * @param {boolean} has_edges
     * @param {boolean} has_concept_index
     * @param {boolean} has_ordered
     * @param {boolean} has_grid
     * @param {boolean} spatial
     * @returns {string | undefined}
     */
    compileSearch(text, options_json, index, has_catalog, has_edges, has_concept_index, has_ordered, has_grid, spatial) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(text, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passStringToWasm0(options_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len1 = WASM_VECTOR_LEN;
            _assertClass(index, TextIndex);
            wasm.compiler_compileSearch(retptr, this.__wbg_ptr, ptr0, len0, ptr1, len1, index.__wbg_ptr, has_catalog, has_edges, has_concept_index, has_ordered, has_grid, spatial);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
            if (r3) {
                throw takeObject(r2);
            }
            let v3;
            if (r0 !== 0) {
                v3 = getStringFromWasm0(r0, r1).slice();
                wasm.__wbindgen_export(r0, r1 * 1, 1);
            }
            return v3;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Whether `compileFacets` takes an unfiltered facet's base set from the
     * entry table when its `entry_universe` argument is omitted.
     * @returns {boolean}
     */
    get entryUniverse() {
        const ret = wasm.compiler_entryUniverse(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Why [`entryUniverse`](Compiler::entry_universe) is `false`; `undefined`
     * when it is `true`.
     * @returns {string | undefined}
     */
    get entryUniverseRefusal() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.compiler_entryUniverseRefusal(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            let v1;
            if (r0 !== 0) {
                v1 = getStringFromWasm0(r0, r1).slice();
                wasm.__wbindgen_export(r0, r1 * 1, 1);
            }
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * The languages given to [`setLanguages`](Compiler::set_languages), as a
     * JSON array (`[]` until it is called).
     * @returns {string}
     */
    get languages() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.compiler_languages(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Parse the model graph(s) once. `graphs_json` is a JSON array of Arches model
     * documents (or a single document); each element may be a bare graph object or
     * the `{"graph":[{…}]}` envelope. Throws on malformed JSON.
     * @param {string} graphs_json
     */
    constructor(graphs_json) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(graphs_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            wasm.compiler_new(retptr, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            this.__wbg_ptr = r0 >>> 0;
            CompilerFinalization.register(this, this.__wbg_ptr, this);
            return this;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Convert a raw date / number literal to the quantized key an `ordered`
     * facet's `boundaries` (and `Range` / `Before` / `After` filters) are
     * expressed in, for the field `alias` of model `model` (a graph id).
     * Returned as a decimal string, since the key is an i64.
     *
     * A dated value covers a span of days, so it has two keys (format 8).
     * `end` picks one: omitted or `"lower"` gives its FIRST day (a facet
     * boundary, a range's `lo`, the key of `before`); `"upper"` gives its LAST
     * day (a range's `hi`, the key of `after`). `"0812"` is 0812-01-01 and
     * 0812-12-31; "in 812" is the range from the one to the other. For a
     * number the two are equal.
     * @param {string} model
     * @param {string} alias
     * @param {string} raw
     * @param {string | null} [end]
     * @returns {string}
     */
    quantizeOrdered(model, alias, raw, end) {
        let deferred6_0;
        let deferred6_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(model, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passStringToWasm0(alias, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len1 = WASM_VECTOR_LEN;
            const ptr2 = passStringToWasm0(raw, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len2 = WASM_VECTOR_LEN;
            var ptr3 = isLikeNone(end) ? 0 : passStringToWasm0(end, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            var len3 = WASM_VECTOR_LEN;
            wasm.compiler_quantizeOrdered(retptr, this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
            var ptr5 = r0;
            var len5 = r1;
            if (r3) {
                ptr5 = 0; len5 = 0;
                throw takeObject(r2);
            }
            deferred6_0 = ptr5;
            deferred6_1 = len5;
            return getStringFromWasm0(ptr5, len5);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred6_0, deferred6_1, 1);
        }
    }
    /**
     * The names of the models and their fields in the languages given to
     * [`setLanguages`](Compiler::set_languages), as JSON:
     *
     * ```json
     * {"<graph id>": {"name": "Duine", "lang": "ga",
     *   "fields": {"<alias>": {"name": "Ról", "lang": "ga", "from": "widget"}},
     *   "groups": {"<nodegroup id>": {"name": "Ról", "lang": "ga", "from": "card"}}}}
     * ```
     *
     * A model's name is the graph's `name`; a field's is its widget label
     * (`cards_x_nodes_x_widgets[].label`), a field group's its card's `name`:
     * the three places an Arches graph has a name per language. Each is the
     * first of the languages it is written in, else English, else its lowest
     * language tag, and `lang` is the one given. A field with no widget (or a
     * group with no card) gets the node's `name`, which has no language:
     * `"lang": null, "from": "node"`. Nothing here is read from the head: the
     * graphs are the ones the page constructed this compiler with.
     * @returns {string}
     */
    schemaLabels() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.compiler_schemaLabels(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * For the search `compileSearch(…, options_json, index, …)` compiles: the
     * fields it names that a layer's text store does not index, as a JSON array
     * of `{"layer": i, "store": "<graph id>", "field": "<as named>"}` — the
     * per-field counterpart of `TextIndex.gaps`. The search still answers; what
     * those layers hold for those fields is not in it, and the page should say
     * so. `[]` when every named field is indexed wherever its model has a text
     * store. Throws exactly when `compileSearch` would.
     * @param {string} options_json
     * @param {TextIndex} index
     * @returns {string}
     */
    searchGaps(options_json, index) {
        let deferred3_0;
        let deferred3_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(options_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            _assertClass(index, TextIndex);
            wasm.compiler_searchGaps(retptr, this.__wbg_ptr, ptr0, len0, index.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
            var ptr2 = r0;
            var len2 = r1;
            if (r3) {
                ptr2 = 0; len2 = 0;
                throw takeObject(r2);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * Set the languages this compiler answers in, best first
     * (`languages_json`: a JSON array of language tags, `["ga", "en"]`; `[]`
     * clears it), and say whether the page registered the `concept_labels`
     * view ([`conceptLabelsViewSql`](concept_labels_view_sql)).
     *
     * What it changes, and nothing else:
     * - [`compileFacets`](Compiler::compile_facets): each concept bucket's
     *   `label` is the concept's preferred label in the first of these
     *   languages it has one in (then English, then its lowest language tag),
     *   read from `concept_labels`. Without the view, or with no languages,
     *   the label is the catalogue's one label, as before.
     * - [`schemaLabels`](Compiler::schema_labels): model, field and field-group
     *   names in these languages.
     *
     * What it does NOT change, because the head holds one string or no
     * language tag there: a record's display name and description
     * (`resources.descriptor`), link titles (`render_summary`), and the text
     * index (a posting does not record the language of the word, so
     * [`compileSearch`](Compiler::compile_search) searches every language).
     * A localised string of a tile (`{"en": …, "ga": …}`) is not this
     * package's to pick: the page reads `tiles.data` and renders it.
     * @param {string} languages_json
     * @param {boolean} has_concept_labels
     */
    setLanguages(languages_json, has_concept_labels) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(languages_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            wasm.compiler_setLanguages(retptr, this.__wbg_ptr, ptr0, len0, has_concept_labels);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            if (r1) {
                throw takeObject(r0);
            }
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Tell the compiler what the page's layer stack is, so
     * [`compileFacets`](Compiler::compile_facets) can choose the base set of an
     * unfiltered facet as the native reader does
     * (`ros_madair_compile::entry_universe`, the one rule both use).
     *
     * `layers_json`: a JSON array, base first, one element per registered
     * layer: `{"manifest": <the layer's manifest.json, as an object or as its
     * text; null if none was read>, "entryRows": <the number of rows in that
     * layer's resources_*.parquet files; 0 if it has none; null if not
     * counted>}`. Pass the manifest the page has JUDGED (hashes / signature),
     * and for a slice the slice root's manifest. Leave OUT a layer that
     * registers none of the stores a facet reads (no `tiles_*`, `resources_*`,
     * `edges_*`, `concepts_*` or `ordered_*` file: a labels-only overlay); it
     * cannot change the answer, and the native reader ignores it too.
     * `entryRows` is one
     * `SELECT count(*)` per layer — [`entry_rows_sql`] writes it — which
     * duckdb-wasm answers from the Parquet footers.
     *
     * Returns `undefined` when the entry table will be used, else the reason it
     * will not (also [`entryUniverseRefusal`](Compiler::entry_universe_refusal)):
     * a layer with no manifest, a slice, a tiered head, or an entry table whose
     * row count is not the manifest's count of resources with tiles. Until this
     * is called the answer is "no": the tile-based plan, as before.
     *
     * It also tells the compiler when the stack has an offline slice (or a
     * layer with no manifest): an unfiltered facet is then compiled like a
     * filtered one, every store semijoined to the base set, because a slice's
     * edge store holds rows of resources that have no tile. WITHOUT this call
     * the compiler assumes there is no such layer — so a page that registers a
     * slice must call it, or its unfiltered link facets over-count.
     * @param {string} layers_json
     * @returns {string | undefined}
     */
    setLayers(layers_json) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(layers_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            wasm.compiler_setLayers(retptr, this.__wbg_ptr, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
            if (r3) {
                throw takeObject(r2);
            }
            let v2;
            if (r0 !== 0) {
                v2 = getStringFromWasm0(r0, r1).slice();
                wasm.__wbindgen_export(r0, r1 * 1, 1);
            }
            return v2;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Check a `Query` that has `text` conditions against `index` before running
     * what `compile` / `compileFacets` gave for it (they do not see the index).
     * Throws when the index cannot answer (`TextIndex.refusal`) or when a
     * condition names only fields that no layer's text store indexes — it
     * would match nothing, or under a `not` exclude nothing. Returns the field
     * gaps as `searchGaps` does (`[]` for a query with no `text` condition).
     * Use it in place of `TextIndex.require()`.
     * @param {string} query_json
     * @param {TextIndex} index
     * @returns {string}
     */
    textGaps(query_json, index) {
        let deferred3_0;
        let deferred3_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(query_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            _assertClass(index, TextIndex);
            wasm.compiler_textGaps(retptr, this.__wbg_ptr, ptr0, len0, index.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
            var ptr2 = r0;
            var len2 = r1;
            if (r3) {
                ptr2 = 0; len2 = 0;
                throw takeObject(r2);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred3_0, deferred3_1, 1);
        }
    }
}
if (Symbol.dispose) Compiler.prototype[Symbol.dispose] = Compiler.prototype.free;

/**
 * A compiled facet request: the statement to run, and the decoder for its rows.
 */
export class FacetPlan {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(FacetPlan.prototype);
        obj.__wbg_ptr = ptr;
        FacetPlanFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        FacetPlanFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_facetplan_free(ptr, 0);
    }
    /**
     * Decode the statement's rows into the `FacetResults` JSON
     * (`{"total":…, "facets":[{"buckets":[…], "bucket_count":…, "missing":…}]}`).
     * `rows_json` is a JSON array of row objects with the statement's column
     * names, in any order. `facet` and `n` may be numbers or decimal strings
     * (duckdb-wasm yields BigInt, which `JSON.stringify` cannot write: map them
     * with `Number(…)` or `String(…)` first).
     * @param {string} rows_json
     * @returns {string}
     */
    assemble(rows_json) {
        let deferred3_0;
        let deferred3_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(rows_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            wasm.facetplan_assemble(retptr, this.__wbg_ptr, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
            var ptr2 = r0;
            var len2 = r1;
            if (r3) {
                ptr2 = 0; len2 = 0;
                throw takeObject(r2);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * The one `SELECT` to run in duckdb-wasm, as is. Columns:
     * `facet, row_kind, key, label, n`.
     * @returns {string}
     */
    get sql() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.facetplan_sql(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred1_0, deferred1_1, 1);
        }
    }
}
if (Symbol.dispose) FacetPlan.prototype[Symbol.dispose] = FacetPlan.prototype.free;

/**
 * **The layered views of a stack of heads**: the `CREATE VIEW` statements
 * that compose the layers' stores as the native reader's `open_layers` /
 * `open_http_layers` does (`ros_madair_compile::layering`), each layer hiding
 * what is below it as its manifest declares (`compose`: edit, the default, or
 * contribute).
 *
 * `layers_json` is a JSON array, base first, one object per layer:
 *
 * ```json
 * {"compose": <manifest.compose or absent>,
 *  "tiles": [urls], "tilesHive": false,
 *  "edges": [urls], "redges": [urls], "concepts": [urls], "ordered": [urls],
 *  "grid": [urls], "resources": [urls]}
 * ```
 *
 * every key optional; the page names the files from each layer's manifest
 * artifact list (`concepts` are the melted `concepts_<graph>.parquet` stores,
 * not `concept_catalog.parquet`). Run `prepareSql`'s statements, then
 * `viewsSql`'s. The views are `tiles`, `edges`, `edges_rev`, `concept_index`,
 * `ordered_index`, `grid`, `resources` — those with a file in some layer.
 *
 * NOT built here: the text index (`TextIndex`, which takes the same `compose`
 * key), the vocabulary labels (`conceptLabelsViewSql`), the concept catalogue
 * (`concepts`: for more than one catalogue layer the native reader reads the
 * catalogues to band them, which is not SQL text), the per-layer relationship
 * summaries, and any tier refusal (the browser runtime enforces none).
 */
export class LayerStack {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LayerStackFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_layerstack_free(ptr, 0);
    }
    /**
     * Whether some layer above the base contributes (so the tile-keyed forms
     * of the views are in use).
     * @returns {boolean}
     */
    get contributing() {
        const ret = wasm.layerstack_contributing(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @param {string} layers_json
     */
    constructor(layers_json) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(layers_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            wasm.layerstack_new(retptr, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            this.__wbg_ptr = r0 >>> 0;
            LayerStackFinalization.register(this, this.__wbg_ptr, this);
            return this;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * The statements to run BEFORE the views, as a JSON array of SQL strings.
     * Empty unless a contributing layer declares nested cardinality-1
     * nodegroups: then they build the temp table the views read
     * (`_rm_hidden_tiles`), reading that layer's tile keys and probing the
     * lower layers' for those nodegroups.
     * @returns {string}
     */
    get prepareSql() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.layerstack_prepareSql(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * The `CREATE VIEW` statements, as a JSON array of SQL strings.
     * @returns {string}
     */
    get viewsSql() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.layerstack_viewsSql(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred1_0, deferred1_1, 1);
        }
    }
}
if (Symbol.dispose) LayerStack.prototype[Symbol.dispose] = LayerStack.prototype.free;

/**
 * The page's text index over a stack of layers (base first): how to register
 * it, whether it can be searched, and its statistics.
 *
 * `layers_json` is a JSON array, one object per layer:
 * `{"text": [urls], "tiles": [urls], "resources": [urls], "tilesHive": false,
 *   "compose": <the layer's manifest.compose, or absent>}`
 * (every key optional). `tiles` / `resources` are needed even for a layer with
 * no text store: they are what hides the text of a record an overlay re-emits,
 * and what reveals a layer that holds records but no index (`gaps`).
 *
 * `compose` is how the layer composes with those below it (absent = edit).
 * Under a CONTRIBUTING layer the postings below it are hidden tile by tile,
 * which needs their `tile_id` column: run `tileIdSql(i)` for each layer with a
 * text store and pass its two answers to `setTileId(i, hasColumn, anySet)`
 * before reading `viewSql` or compiling a search. A layer not so marked is treated as lacking the column (its
 * postings are then hidden by `(resource, nodegroup)`, as under an edit
 * layer). If `prepareSql` is not empty, run its statements before the view.
 */
export class TextIndex {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TextIndexFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_textindex_free(ptr, 0);
    }
    /**
     * Record layer `layer`'s footer rows (a JSON array of
     * `{file_name, key, value}`). A store from another tokeniser, or without
     * readable statistics, makes the index refuse searches (`refusal`); it does
     * not throw. Throws only on malformed input.
     * @param {number} layer
     * @param {string} rows_json
     */
    addFooters(layer, rows_json) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(rows_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            wasm.textindex_addFooters(retptr, this.__wbg_ptr, layer, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            if (r1) {
                throw takeObject(r0);
            }
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * The statement reading layer `layer`'s tokeniser id and statistics from
     * its files' footers (columns `file_name`, `key`, `value`), or `undefined`
     * for a layer with no text store. Run it and pass the rows to `addFooters`.
     * @param {number} layer
     * @returns {string | undefined}
     */
    footerSql(layer) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.textindex_footerSql(retptr, this.__wbg_ptr, layer);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            let v1;
            if (r0 !== 0) {
                v1 = getStringFromWasm0(r0, r1).slice();
                wasm.__wbindgen_export(r0, r1 * 1, 1);
            }
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * The layers holding records that no text store covers, as a JSON array of
     * `{"layer": i, "store": "<graph id>"}`. A search still answers; these
     * records are simply not in it, and the page should say so.
     * @returns {string}
     */
    get gaps() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.textindex_gaps(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Number of layers.
     * @returns {number}
     */
    get layerCount() {
        const ret = wasm.textindex_layerCount(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {string} layers_json
     */
    constructor(layers_json) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(layers_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
            const len0 = WASM_VECTOR_LEN;
            wasm.textindex_new(retptr, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            this.__wbg_ptr = r0 >>> 0;
            TextIndexFinalization.register(this, this.__wbg_ptr, this);
            return this;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * The statements to run BEFORE creating the view (a JSON array of SQL
     * strings; `[]` for most stacks): what `LayerStack.prepareSql` returns for
     * the same layers. Idempotent, so running both is harmless.
     * @returns {string}
     */
    get prepareSql() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.textindex_prepareSql(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Why text queries cannot be answered, or `undefined` when they can: no
     * text store, footers not yet supplied, or a refused store.
     * @returns {string | undefined}
     */
    get refusal() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.textindex_refusal(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            let v1;
            if (r0 !== 0) {
                v1 = getStringFromWasm0(r0, r1).slice();
                wasm.__wbindgen_export(r0, r1 * 1, 1);
            }
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Throw unless text queries can be answered. Call before running a `Query`
     * that has a `text` filter.
     */
    require() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.textindex_require(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            if (r1) {
                throw takeObject(r0);
            }
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Record what `tileIdSql(layer)` answered: whether the layer's text files
     * carry `tile_id` (`has_column`: what a contributing layer above hides its
     * postings by) and whether any posting has one (`any_set`: a field may then
     * have a posting per tile, and `compileSearch` sums them).
     * @param {number} layer
     * @param {boolean} has_column
     * @param {boolean} any_set
     */
    setTileId(layer, has_column, any_set) {
        wasm.textindex_setTileId(this.__wbg_ptr, layer, has_column, any_set);
    }
    /**
     * The statistics added up over the layers (`{"docs":…, "fields":{…}}`).
     * @returns {string}
     */
    get stats() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.textindex_stats(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * The statement that says what layer `layer`'s text files hold of the
     * `tile_id` column, from their footers — one row, two booleans:
     * `has_column`, `any_set` — or `undefined` for a layer with no text store.
     * Pass both to `setTileId`.
     * @param {number} layer
     * @returns {string | undefined}
     */
    tileIdSql(layer) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.textindex_tileIdSql(retptr, this.__wbg_ptr, layer);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            let v1;
            if (r0 !== 0) {
                v1 = getStringFromWasm0(r0, r1).slice();
                wasm.__wbindgen_export(r0, r1 * 1, 1);
            }
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * `CREATE VIEW text_index AS …` over the layers, or `undefined` when no
     * layer has a text store (then there is nothing to search).
     * @returns {string | undefined}
     */
    get viewSql() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.textindex_viewSql(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            let v1;
            if (r0 !== 0) {
                v1 = getStringFromWasm0(r0, r1).slice();
                wasm.__wbindgen_export(r0, r1 * 1, 1);
            }
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
}
if (Symbol.dispose) TextIndex.prototype[Symbol.dispose] = TextIndex.prototype.free;

/**
 * The grid cells a bounding box overlaps, as a comma-separated list the browser
 * splices straight into `… WHERE cell IN (<here>)`. Uses the SAME
 * `ros_madair_handlers::cells_in_box` contract emit's `grid_cell` wrote with, so a
 * browser-built grid render query (`SELECT resource_id, descriptor, render_summary
 * FROM grid WHERE cell IN (…)`) hits exactly the cells the compiler's `GridBox`
 * would. Throws on a degenerate or too-large box (see `cells_in_box`).
 * @param {number} min_lng
 * @param {number} min_lat
 * @param {number} max_lng
 * @param {number} max_lat
 * @returns {string}
 */
export function cells_in_box(min_lng, min_lat, max_lng, max_lat) {
    let deferred2_0;
    let deferred2_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.cells_in_box(retptr, min_lng, min_lat, max_lng, max_lat);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
        var ptr1 = r0;
        var len1 = r1;
        if (r3) {
            ptr1 = 0; len1 = 0;
            throw takeObject(r2);
        }
        deferred2_0 = ptr1;
        deferred2_1 = len1;
        return getStringFromWasm0(ptr1, len1);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export(deferred2_0, deferred2_1, 1);
    }
}

/**
 * One-shot convenience: parse the graph(s) AND compile one query. Prefer
 * [`Compiler`] when issuing more than one query against the same model — this
 * re-parses and re-indexes the graph every call.
 * @param {string} graphs_json
 * @param {string} query_json
 * @param {boolean} has_catalog
 * @param {boolean} has_edges
 * @param {boolean} has_concept_index
 * @param {boolean} has_ordered
 * @param {boolean} has_grid
 * @param {boolean} spatial
 * @returns {string}
 */
export function compile(graphs_json, query_json, has_catalog, has_edges, has_concept_index, has_ordered, has_grid, spatial) {
    let deferred4_0;
    let deferred4_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        const ptr0 = passStringToWasm0(graphs_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(query_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
        const len1 = WASM_VECTOR_LEN;
        wasm.compile(retptr, ptr0, len0, ptr1, len1, has_catalog, has_edges, has_concept_index, has_ordered, has_grid, spatial);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
        var ptr3 = r0;
        var len3 = r1;
        if (r3) {
            ptr3 = 0; len3 = 0;
            throw takeObject(r2);
        }
        deferred4_0 = ptr3;
        deferred4_1 = len3;
        return getStringFromWasm0(ptr3, len3);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export(deferred4_0, deferred4_1, 1);
    }
}

/**
 * `CREATE VIEW concept_labels AS …` over the layers' `concept_labels.parquet`
 * files — the vocabulary detail (collection membership, every label in every
 * language, scope notes) as the native reader composes it
 * (`ros_madair_compile::concept_labels`: the topmost layer wins per
 * (collection, concept, language) for preferred labels, notes and collection
 * labels; alternative and hidden labels are the union). `undefined` when no
 * layer has the file — then there is no view.
 *
 * `layers_json` is a JSON array, one entry per layer (base first): the URL of
 * that layer's `concept_labels.parquet`, an array of URLs, or `null` / `[]` for
 * a layer without one. The page names the files (from each layer's manifest
 * artifact list), as it does for every other store. Throws on malformed JSON.
 * @param {string} layers_json
 * @returns {string | undefined}
 */
export function conceptLabelsViewSql(layers_json) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        const ptr0 = passStringToWasm0(layers_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
        const len0 = WASM_VECTOR_LEN;
        wasm.conceptLabelsViewSql(retptr, ptr0, len0);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
        if (r3) {
            throw takeObject(r2);
        }
        let v2;
        if (r0 !== 0) {
            v2 = getStringFromWasm0(r0, r1).slice();
            wasm.__wbindgen_export(r0, r1 * 1, 1);
        }
        return v2;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * `SELECT count(*)` over one layer's entry-table files (`files_json`: a JSON
 * array of the `resources_*.parquet` URLs / registered names): the `entryRows`
 * [`Compiler::set_layers`] wants, as column `n`. duckdb-wasm answers it from
 * the Parquet footers. `undefined` for an empty list (the count is then 0).
 * @param {string} files_json
 * @returns {string | undefined}
 */
export function entryRowsSql(files_json) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        const ptr0 = passStringToWasm0(files_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
        const len0 = WASM_VECTOR_LEN;
        wasm.entryRowsSql(retptr, ptr0, len0);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
        if (r3) {
            throw takeObject(r2);
        }
        let v2;
        if (r0 !== 0) {
            v2 = getStringFromWasm0(r0, r1).slice();
            wasm.__wbindgen_export(r0, r1 * 1, 1);
        }
        return v2;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * `SELECT concept_id, label, lang FROM …`: every concept's preferred label in
 * the first of the given languages it has one in (then English, then its
 * lowest language tag), over the `concept_labels` view
 * ([`conceptLabelsViewSql`](concept_labels_view_sql)); `lang` is the language
 * of the label given, so the page can show when it fell back.
 * `languages_json` is a JSON array of language tags, best first. The rule is
 * `ros_madair_compile::concept_labels::preferred_labels_select`, which is
 * also what a facet's labels use after [`Compiler::set_languages`].
 * @param {string} languages_json
 * @returns {string}
 */
export function preferredLabelsSql(languages_json) {
    let deferred3_0;
    let deferred3_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        const ptr0 = passStringToWasm0(languages_json, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
        const len0 = WASM_VECTOR_LEN;
        wasm.preferredLabelsSql(retptr, ptr0, len0);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
        var ptr2 = r0;
        var len2 = r1;
        if (r3) {
            ptr2 = 0; len2 = 0;
            throw takeObject(r2);
        }
        deferred3_0 = ptr2;
        deferred3_1 = len2;
        return getStringFromWasm0(ptr2, len2);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export(deferred3_0, deferred3_1, 1);
    }
}

/**
 * The id of the tokeniser this build implements; a text store written with
 * another one is refused ([`TextIndex::add_footers`]).
 * @returns {string}
 */
export function textTokenizerId() {
    let deferred1_0;
    let deferred1_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.textTokenizerId(retptr);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        deferred1_0 = r0;
        deferred1_1 = r1;
        return getStringFromWasm0(r0, r1);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export(deferred1_0, deferred1_1, 1);
    }
}

/**
 * Split text exactly as the text index does (case and diacritics folded, no
 * stemming, no stop words): the terms a search for `text` looks up.
 * @param {string} text
 * @returns {string[]}
 */
export function tokenize(text) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        const ptr0 = passStringToWasm0(text, wasm.__wbindgen_export2, wasm.__wbindgen_export3);
        const len0 = WASM_VECTOR_LEN;
        wasm.tokenize(retptr, ptr0, len0);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v2 = getArrayJsValueFromWasm0(r0, r1).slice();
        wasm.__wbindgen_export(r0, r1 * 4, 4);
        return v2;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_Error_960c155d3d49e4c2: function(arg0, arg1) {
            const ret = Error(getStringFromWasm0(arg0, arg1));
            return addHeapObject(ret);
        },
        __wbg___wbindgen_throw_6b64449b9b9ed33c: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_cast_0000000000000001: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return addHeapObject(ret);
        },
    };
    return {
        __proto__: null,
        "./ros_madair_wasm_bg.js": import0,
    };
}

const CompilerFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_compiler_free(ptr >>> 0, 1));
const FacetPlanFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_facetplan_free(ptr >>> 0, 1));
const LayerStackFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_layerstack_free(ptr >>> 0, 1));
const TextIndexFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_textindex_free(ptr >>> 0, 1));

function addHeapObject(obj) {
    if (heap_next === heap.length) heap.push(heap.length + 1);
    const idx = heap_next;
    heap_next = heap[idx];

    heap[idx] = obj;
    return idx;
}

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

function dropObject(idx) {
    if (idx < 1028) return;
    heap[idx] = heap_next;
    heap_next = idx;
}

function getArrayJsValueFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    const mem = getDataViewMemory0();
    const result = [];
    for (let i = ptr; i < ptr + 4 * len; i += 4) {
        result.push(takeObject(mem.getUint32(i, true)));
    }
    return result;
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(ptr, len);
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function getObject(idx) { return heap[idx]; }

let heap = new Array(1024).fill(undefined);
heap.push(undefined, null, true, false);

let heap_next = heap.length;

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeObject(idx) {
    const ret = getObject(idx);
    dropObject(idx);
    return ret;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasm;
function __wbg_finalize_init(instance, module) {
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = module.ok && expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('ros_madair_wasm_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
