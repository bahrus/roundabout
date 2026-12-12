# Preloading `assignFrom` in `makeRoundaboutReady`

From tree-mui's [Chats/TextField.md](../../custom-elements/tree-mui/Chats/TextField.md), "Bruce's Response -- Observations at 3g" and "Claude's Response VII".

---

## Bruce's Ask

(From tree-mui's TextField chat.)

> I confirmed the fix. Please create the chat in roundabout.

## Claude's Proposal

**Status:** proposal only. Nothing in the repo has been changed.

### The problem

`makeRoundaboutReady` preloads every processor module the config needs, so `roundaboutSync()` can run synchronously once the element is defined. But the processors import assign-gingerly **lazily, the first time they run**:

| Where | What it imports |
|---|---|
| [processors/merges.ts](../processors/merges.ts), `executeMerge` | `assign-gingerly/assignFrom.js` |
| [processors/compacts.ts](../processors/compacts.ts), the `on_*_assign` and `on_*_assignFromEvent` compacts | `assign-gingerly/assignFrom.js` |
| compacts, actions, handlers and infractions | `assign-gingerly/assignGingerly.js` |

So "defined" doesn't mean "able to run the first merge". On a fast network the gap isn't visible. On a slow one, the element sits rendered but unfilled until `assignFrom.js` and its own imports arrive.

### What it broke in tree-mui

These are the SSR demo's numbers on Chrome's 3G profile (300 ms latency). The user typed "Gra" into a stand-in before the element was defined.

| Time | What happens |
|---|---|
| 10.5 s | `tm-text-field` is defined. soak-up removes the stand-ins and copies `value` onto the real field, so `host.value` is "Gra". |
| 10.5 s | The first merge runs and starts `import('assign-gingerly/assignFrom.js')`. |
| 10.8–12.7 s | `assignFrom.js` loads, then two more levels of its imports. |
| 10.5–12.4 s | The user sees an empty input with no label. Anything they type in that time replaces "Gra". |
| 12.4 s | The merges run, and the label and value appear. |

When the page imports `assign-gingerly/assignFrom.js` itself, the gap disappears. In three runs, the label and "Gra" were in place within 20 ms of the definition. That's the interim fix in tree-mui's `demo/text-field-ssr.html`, and Bruce confirmed it. It's only reliable because that file has 10 seconds to load before it's needed.

### The proposed change

In `makeRoundaboutReady`, preload the assign-gingerly modules the config's processors will call, next to the existing processor imports:

```ts
// The processors import assign-gingerly lazily, on first use. Load it now, so the element
// isn't defined before its first merge can run (visible on slow networks).
const needsAssignFrom = !!config.merges || hasAssignCompacts(config.compacts);
if (needsAssignFrom) {
    importPromises.push(import('assign-gingerly/assignFrom.js').then(() => {}));
}
const needsAssignGingerly = !!(config.compacts || config.actions || config.handlers || (config as any).infractions);
if (needsAssignGingerly) {
    importPromises.push(import('assign-gingerly/assignGingerly.js').then(() => {}));
}
```

- **The processors don't need to change.** Their `await import(...)` resolves from the module map once the module is loaded, so there's no extra network request.
- **`hasAssignCompacts`** checks for compact keys ending in `_assign` or `_assignFromEvent`. Or, more simply, preload `assignFrom.js` whenever `compacts` is present. It's small next to the rest, and that keeps the check obvious.
- **Optional, for later:** the processors could take `assignFrom` from the ready cache (`modules.assignFrom`), as they do for the processors, rather than `await import`. That would remove a microtask per merge. It isn't needed for this fix.

### What it gives

- The element is only defined once everything its first merge needs is loaded, on any page and any network.
- Pages need no extra import. tree-mui's interim import can be removed.
- It helps outside SSR too: any el-maker or roundabout component on a slow network currently shows its shadow DOM without its text for those round trips after it's defined.

### A test for it

In `tests/feature-starting-values/` (or a new folder):

1. Use `page.route` to hold back `assign-gingerly/assignFrom.js` by about 2 seconds.
2. Define an element whose config has a merge that writes a prop into its shadow DOM (`merges-run.html` is close already).
3. At the moment `customElements.whenDefined` resolves, check that the merge's result is already in the shadow DOM.

It fails today and should pass with the change. A page-level import of `assignFrom.js` would also fail it, which shows why roundabout should do the preloading.

### After it's in (tree-mui)

- Remove the interim `import 'assign-gingerly/assignFrom.js';` from `demo/text-field-ssr.html`.
- Update the "Known limitations" bullet in `docs/SSR.md`, and name the roundabout version needed in step 5.
- Rerun the 3G probe to confirm.

## Bruce's Response I

Please implement this and add your implementation notes below.

## Claude's Implementation Notes I

**Status:** implemented and tested. Not committed.

### What changed

`makeRoundaboutReady.ts` (only this file). Next to the processor imports, it now preloads:

| Module | When the config has |
|---|---|
| `assign-gingerly/assignFrom.js` | `merges`, `compacts` (any, per the simpler option in the proposal), or `protocols` |
| `assign-gingerly/assignGingerly.js` | `compacts`, `actions`, `handlers` or `infractions` |

As proposed, the processors are unchanged: their `await import(...)` now finds the module already loaded.

**One addition to the proposal:** `protocols`. Since [SyncInitialValues](SyncInitialValues.md), `RoundaboutFeature` sends the defaults through `assignFrom` when `protocols` is set, so a config with `protocols` but no merges or compacts needs it too.

Not done, as the proposal said it isn't needed: taking `assignFrom` from the ready cache instead of `await import`.

### Test

New: `tests/feature-starting-values/preload-assign-from.html` and its own spec, `preload-assign-from.spec.mjs` (it needs `page.route`, which the shared spec doesn't use).

1. The spec delays `assign-gingerly/assignFrom.js` by 1.5 s.
2. The page defines a `RoundaboutFeature` element from the shared `element.js`, whose merge copies `status` (a default) to `statusText`.
3. 50 ms after `whenDefined` resolves, `statusText` must be `idle`.

| | Chromium | Firefox | WebKit |
|---|---|---|---|
| Without the change | Fails: `statusText` `undefined` | Fails | Fails |
| With it | Passes | Passes | Passes |

I checked the test isn't passing by accident: nothing on the feature path imports `assignFrom.js` statically. `assignGingerly.js` and `assignFeatures.js` don't.

I used 50 ms instead of "the moment `whenDefined` resolves", as the proposal suggested. Even with the module loaded, the merge runs a few microtasks after the property is set (the property-change handler, then `executeMerge`'s `await import`), and how those line up against `whenDefined`'s own resolution isn't something to pin a test on. 50 ms is still far short of the 1.5 s delay.

**Full suite:** 129 passed (Chromium, Firefox and WebKit).

### What it costs

Pages with merges or compacts load `assignFrom.js` and its imports before the element is defined, instead of right after. Total bytes are the same. Only when they arrive changes: definition waits for them, rather than the first render.

### Next, in tree-mui

As listed in the proposal: remove the interim import from `demo/text-field-ssr.html`, update `docs/SSR.md` (naming the roundabout version, once this is published), and rerun the 3G probe.
