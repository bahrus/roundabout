# Loading assign-gingerly's data pipes when `assignOptions` has some

Came up converting [chip-away](https://github.com/bahrus/chip-away) to JSON only (gap 6 in its `Chats/UseTreeInsteadOfChipAwayElement.md`).

---

## AI Proposal

**Status:** proposal only. Nothing in the repo has been changed.

### The problem

assign-gingerly's `pipes` option can hold **data pipes**: pipes described as JSON rather than written as functions. That's what lets a config, `el-maker.json` for instance, format values without any JavaScript:

```JSON
"assignOptions": {
    "pipes": {
        "texts":  { "pluck": "?.textContent" },
        "comma":  { "use": "join", "args": [", "] },
        "joined": { "chain": ["texts", "comma"] }
    }
},
"merges": [
    { "ifKeyIn": ["selects"], "assign": { "label": "?.select?.selectedOptions?.joined" } }
]
```

The code that turns descriptors into functions (`pipes/dataPipes.js`) is opt-in, so pages that don't use them don't pay for it. assign-gingerly's [pipes.md](https://github.com/bahrus/assign-gingerly/blob/baseline/docs/pipes.md#what-it-costs) says who loads it:

| Entry point | Loads `dataPipes.js` |
|---|---|
| `assignFromAsync` | Itself, when it first sees a descriptor |
| `assignFrom` (sync) | **Never:** the caller must import it first, or a descriptor throws |

Roundabout's merges and the `on_*_assign` compacts call the sync `assignFrom`. So a roundabout config with data pipes throws, unless something else on the page happened to import `dataPipes.js` first. **Measured**, with roundabout 0.0.38 and assign-gingerly 0.0.113:

```
Error executing merge: Error: assign-gingerly: the pipe "list" is a descriptor, and dataPipes isn't loaded:
import 'assign-gingerly/pipes/dataPipes.js', or use assignFromAsync, which loads it
```

For JSON-only elements there is no "something else". The config is all there is, so nothing can import the module ahead of time.

### The proposal

Roundabout already has an async step before anything runs: it pre-imports the processors a config needs. Add one more import there, when `assignOptions.pipes` holds a descriptor:

```TypeScript
/** Whether a pipes option holds any descriptor (an object), as opposed to only functions. */
function hasDataPipes(pipes: unknown): boolean {
    return !!pipes && typeof pipes === 'object'
        && Object.values(pipes).some(pipe => pipe !== null && typeof pipe === 'object');
}

async function loadDataPipes(assignOptions: any): Promise<void> {
    if (hasDataPipes(assignOptions?.pipes)) await import('assign-gingerly/pipes/dataPipes.js');
}
```

Called in both places where roundabout sets up:

| Entry point | Where | Change |
|---|---|---|
| `RoundaboutFeature` (el-maker, `assignFeatures`), `makeRoundaboutReady` | `makeRoundaboutReady`, with the processor imports | `importPromises.push(loadDataPipes(config.assignOptions))` |
| `roundabout()` | `RoundaboutManager.initialize()`, first | `await loadDataPipes(this.options.assignOptions)` |

`roundaboutSync` needs nothing of its own: it relies on `makeRoundaboutReady` having run.

The import only registers the module with assign-gingerly's core. Nothing is called, and nothing in the config changes.

### Semantics

1. **Only when needed.** A config with function pipes only, or none, loads nothing new.
2. **Only `assignOptions.pipes`.** That's where every merge and compact gets its options from (`__roundaboutAssignOptions`). Handlers called from inside a merge, `builtIns.tree` for instance, inherit those options, so they're covered too.
3. **Once per page.** It's an ES module, so later imports cost nothing.
4. **A failed import** (an old assign-gingerly without `dataPipes.js`) rejects setup, with the browser's error naming the missing module. I'd let that happen rather than catch it: the config can't work without it.

### Why roundabout, and not elsewhere

| Where | Why not |
|---|---|
| assign-gingerly's sync `assignFrom` | It can't wait for an import. That's why `dataPipes.js` is opt-in for it |
| Merges call `assignFromAsync` | Changes timing for every merge, to fix pipes |
| Each merge checks before calling `assignFrom` | Works (merges are already async), but checks on every run, and compacts need the same check |
| el-maker | Would only help el-maker elements, not `roundabout()` users |
| The author imports it | Not possible for a JSON-only element |

### What I checked

I patched copies of `makeRoundaboutReady.js` and `core/RoundaboutManager.js` (0.0.38), served only to a test browser (Chromium):

| | Today | Patched |
|---|---|---|
| `roundabout()`: a merge and an `on_click_of_btn_assign` compact using data pipes, then a rerun | Throws: the error above | `Ada, Bo`, then `ADA, BO`, then `Cy` |
| chip-away's JSON prototype through el-maker, with no manual import | Pages 7, 8 and 10 fail with the error above | All 10 pages pass |

With this change, **chip-away's prototype is JSON only**, all of it in one config. The rest of its checks still pass too: removing and re-adding the element, `change` reaching the select, and two chip-aways on one select.

**Not checked:** Firefox and WebKit, `roundaboutSync` on its own, a failed import.

### Related: the assign-gingerly dependency

Roundabout's `package.json` depends on assign-gingerly **0.0.87**, which has no `pipes/dataPipes.js`. In the browser, the page's import map decides which assign-gingerly loads (0.0.113 in my test), so this works. A bundler, or npm resolving roundabout's own copy, would find 0.0.87 and fail on the new import. I'd bump the dependency to at least the version with `pluck` (0.0.112) as part of this change.

The types are the same story: `IAssignGingerlyOptions` in this repo's `types` submodule has no `pipes`, so the TypeScript for `assignOptions.pipes` needs the submodule updated too.

### Suggested tests

- `roundabout()` with a descriptor pipe used in a merge, and in an `on_*_assign` compact.
- The same through `makeRoundaboutReady` and `roundaboutSync`.
- Function pipes only: `dataPipes.js` isn't requested. (This can be checked by listening for the request in Playwright.)

### Questions

1. Is roundabout the right place, as I argue above?
2. Should the dependency bump go in the same change?

## Bruce's Response I

> 1. Is roundabout the right place, as I argue above?

Sounds good.

> 2. Should the dependency bump go in the same change?

I just ran npm run update, so we should be on version 0.0.113 now.

Please implement and add your implementation notes below.

## AI Implementation Notes I

**Status:** implemented and tested. Not committed.

### What changed

| File | Change |
|---|---|
| `utils/loadDataPipes.ts` (new) | `hasDataPipes(pipes)` and `loadDataPipes(assignOptions)`, as proposed. Its own module, so configs without `assignOptions` never load it |
| `core/RoundaboutManager.ts` | `initialize()` loads data pipes first ("Step 0"), so `roundabout()` is covered |
| `makeRoundaboutReady.ts` | Pushes `loadDataPipes(config.assignOptions)` onto the processor imports. Everything there is awaited before anything runs, so el-maker / `RoundaboutFeature` and the prepared `roundaboutSync` path are covered |
| `roundaboutSync.ts` | `deferProcessorWiring` (the path when the prototype *wasn't* prepared) awaits data pipes **before** importing the processors |

**One change from the proposal:** the proposal said `roundaboutSync` needs nothing of its own. That holds when `makeRoundaboutReady` has run, but `roundaboutSync` also has a fallback for an unprepared prototype, which wires processors in a microtask. There, each processor is wired as soon as its module arrives, and a merge can run right away, so loading data pipes in parallel could lose the race. It's awaited first instead. That costs one extra module round trip before processors load, only for configs that have `assignOptions`.

### Dependencies

- `package.json` is on assign-gingerly 0.0.113 (after your `npm run update`), which has `pipes/dataPipes.js` in its exports.
- The `types` submodule now points at a commit whose `IAssignGingerlyOptions` has `pipes?: PipeEntries`, so `assignOptions.pipes` type-checks. That submodule bump showed up in the working tree from your update. I didn't make it, but it should be committed together with this change.

### Tests

New: `tests/data-pipes/`, with a `shared.js` config (pipes `names` → `pluck`, `comma` → `join`, `list` / `shout` chains) used by:

| Test | Checks |
|---|---|
| `roundabout-data-pipes.html` | `roundabout()`: a merge gives `Ada, Bo`, an `on_click_of_btn_assign` compact gives `ADA, BO`, and a rerun after `people` changes gives `Cy` |
| `sync-data-pipes.html` | The same with `makeRoundaboutReady` + `roundaboutSync`, and with `roundaboutSync` on an unprepared class |
| `function-pipes-only.html` | Function pipes still work, and the page never requests `dataPipes.js` |

Results:

- Chromium, Firefox and WebKit: all 9 data-pipes tests pass.
- With the three compiled `.js` files reverted to 0.0.38, the first two tests fail (Chromium), and the function-pipes-only test passes. So the tests catch the bug.
- The full suite: 111 passed.

**Not checked:** a failed import (an assign-gingerly without `dataPipes.js`). As proposed, it isn't caught, so setup rejects with the browser's module error.

### Unrelated, but seen

`npm run build` reports a TypeScript error in `processors/merges.ts(128,50)`: `Merge<any>` isn't assignable to `LogicOp<TProps, TProps>` (`ifAllOf`). I didn't touch that file. It's probably from the `types` submodule update. The build script ignores errors (`|| exit 0`), so the JS is still emitted.

## Bruce's Response I

Thanks for pointing out the typescript error.  Can you see if it is fixable, adjusting the types subfolder as needed, even if it is outside the roundabout folder?


## AI Implementation Notes II

**Fixed**, in roundabout only. The `types` folder didn't need changing.

My guess above was wrong: the `types` submodule bump didn't cause it. `roundabout/types.d.ts` is identical in the old and new submodule commits, so the error was already there.

**The cause.** In `processors/merges.ts`, `MergeState.config` is a `Merge`, which means `Merge<any>`, so its `ifAllOf` is `Keysh<any>`, which is `string | string[]`. `evaluateConditions<TProps>` asked for a `LogicOp<TProps>`, whose `ifAllOf` is `keyof TProps & string`. With `TProps` inferred from `vm`, a plain `string` doesn't fit.

**The fix.** `evaluateConditions` now takes `config: LogicOp` (that is, `LogicOp<any>`). The function only reads properties through `vm as any`, so the type parameter on `config` was never checking anything.

Result: `npm run build` reports no errors, and the emitted `processors/merges.js` is unchanged, since the change is type-only.

Narrowing `Keysh` in `types` instead would have affected every package that uses `LogicOp`, for no gain here.
