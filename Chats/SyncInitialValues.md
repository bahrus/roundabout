# Applying `defaultPropVals` and attribute values synchronously

Item 2 of "Remaining items" (gap 4) in tree-mui's [Chats/TextField.md](../../custom-elements/tree-mui/Chats/TextField.md#remaining-items-worth-fixing-before-the-next-component).

---

## Bruce's Ask

(From tree-mui's TextField chat.)

> 2. **roundabout: apply `defaultPropVals` and attribute values synchronously**
>
> Please create a chat item in roundabout.

## Claude's Proposal

**Status:** proposal only. Nothing in the repo has been changed.

### The problem

When an element is created through `RoundaboutFeature`, two sets of starting values are applied **fire-and-forget, after an `import()`**:

| Values | Where | Code |
|---|---|---|
| `defaultPropVals` / `initialPropVals` | [roundaboutSync.js](../roundaboutSync.js), prepared-prototype path | `import('assign-gingerly/assignGingerly.js').then(…)` |
| The values parsed from attributes (`withAttrs`, the `initVals` argument) | [roundaboutFeature.js](../roundaboutFeature.js), the constructor | `import('assign-gingerly/assignGingerly.js').then(…)` |

So they land a microtask or more after the element upgrades. Anything set on the element in between is overwritten.

**What it broke in tree-mui:** during SSR hydration, soak-up waits for `customElements.whenDefined('tm-text-field')` and then copies the stand-in's state onto the element: `label`, the typed `value`, and so on. A moment later the defaults landed on top: `label` went back to `""` and `value` to `null`. The user's typing disappeared.

It also affects frameworks and plain scripts that set properties right after creating an element.

### The workaround in tree-mui

[shared/SyncRoundabout.js](../../custom-elements/tree-mui/shared/SyncRoundabout.js) is a `RoundaboutFeature` subclass that:

1. removes `defaultPropVals` and `initialPropVals` from the config it passes to the base class, and passes no `initVals`;
2. applies `{ ...defaults, ...initVals }` itself with `assignGingerly`, **synchronously, in the constructor**.

All 22 tree-mui tests pass with it, including the SSR handoff, over repeated runs. That's the evidence this proposal is safe for at least one real element.

### The proposal

**Apply both synchronously, in one call, at the end of the `RoundaboutFeature` constructor.** The `import()` isn't needed:

- `roundaboutFeature.js` already imports `assignGingerly` **statically** at the top of the file (for `onAssigned`). The constructor then loads the same module again with `import()`.
- In `roundaboutSync.js`, the prepared-prototype path can do the same: either a static import, or have `makeRoundaboutReady` add `assignGingerly` to the cached `modules`, as it does for the processors.

```js
constructor(hostElement, ctx, initVals) {
    const { raConfig } = ctx.injection.customData;
    const { defaultPropVals, initialPropVals, ...rest } = raConfig;
    const [vm, propagator] = roundaboutSync({ vm: hostElement, ...rest });
    this._vm = vm;
    this._propagator = propagator;
    const vals = { ...(initialPropVals || defaultPropVals), ...initVals };
    if (Object.keys(vals).length > 0) {
        assignGingerly(hostElement, vals, raConfig.assignOptions);
    }
}
```

Doing both in **one** call also fixes their order: today they're two separate fire-and-forget promises, so which one lands last depends on microtask order. In one object, an attribute value always beats a default for the same key.

### Points to settle

1. **Values set before upgrade.** `roundabout()` (the async path in [roundabout.js](../roundabout.js)) skips keys in `__roundaboutRescuedProps`, so a property set before roundabout finished isn't clobbered. The sync path should do the same. When the element is created by the parser, nothing can set a property between the constructor and this call, but a property set on an un-upgraded element (`el.value = 'x'` before `define`) is rescued and should win.
2. **`protocols`.** The async path uses `assignFrom` when `options.protocols` is set, which is async. The sync path could keep the deferred call only when `protocols` is set, and go synchronous otherwise.
3. **Merges run inside the constructor.** Applying values synchronously means `ifKeyIn` merges run during the upgrade. tree-mui's merges reach into the shadow root, which templ-maker creates before roundabout, so they work. An element whose merges need something that only exists after `connectedCallback` would see a difference. SyncRoundabout has shown no such problem in tree-mui, but it's the main risk, so worth a test in roundabout.
4. **The fallback path** (prototype not prepared) wires processors on a microtask anyway, so it can keep deferring.

### What it removes

- tree-mui's `shared/SyncRoundabout.js`, and with it the last custom feature subclass in tree-mui.
- The same race for every other el-maker component using SSR handoff (scratch-box and side-burger, through soak-up).
- assign-gingerly's `onAssigned` redeclaration in that subclass ([item 3](../../beGingerly/assign-gingerly/docs/Chats/Features/CustomElementFeatures/InheritedOnAssigned.md)) stops mattering for tree-mui, though it still matters elsewhere.

### Suggested tests

In roundabout's `tests/`, with a `RoundaboutFeature` element:

- A property set right after `customElements.whenDefined()` isn't overwritten by `defaultPropVals` or by an attribute value (wait a few frames and check).
- With an attribute and a default for the same key, the attribute wins, every time.
- A property set on the element before `define` is kept.
- `ifKeyIn` merges triggered by the defaults still run.

### Questions

1. Apply them synchronously in the feature, as proposed, rather than in `roundaboutSync`?
2. Keep the deferred `assignFrom` only when `protocols` is set?

## Bruce's Response I

> 1. Apply them synchronously in the feature, as proposed, rather than in `roundaboutSync`?

Sounds good.

> 2. Keep the deferred `assignFrom` only when `protocols` is set?

Sounds good.  

Please implement and add your implementation notes below.


## Claude's Implementation Notes I

**Status:** implemented and tested. Not committed.

### What changed

| File | Change |
|---|---|
| `roundaboutFeature.ts` | The constructor removes `defaultPropVals` / `initialPropVals` from the config it passes to `roundaboutSync`, then calls a new `applyStartingValues`, which applies `{ ...defaults, ...initVals }` with the statically imported `assignGingerly`, during the constructor. The `import()` is gone |
| `roundaboutSync.ts` | On the prepared-prototype path, `initializeInstanceStorage` marks a monitored property as rescued (`__roundaboutRescuedProps`, the same set `roundabout()` uses) when it finds a non-`undefined` own value to move into storage |

`roundaboutSync` called directly, not through the feature, is unchanged: it still applies the defaults after an `import()`. That's as agreed (question 1).

### How the points to settle came out

1. **Values set before upgrade.** These win over defaults **and** over attribute values. Two cases:
   - A *monitored* property (one a merge, compact etc. mentions) is moved into storage by `roundaboutSync`, so it's found through the rescued set.
   - An *unmonitored* one stays an own data property on the element, so the feature also skips any key the element has as an own data property with a non-`undefined` value. The first version of the test caught this: `label` and `value` aren't monitored in the test element, and without this check the defaults overwrote them.

   **A side effect to know about:** a class field with an initializer (`label = 'x'`) is an own data property too, so it now beats `defaultPropVals` for that key. That matches what `roundabout()` already does with rescued properties, and a class field is a default of its own anyway.
2. **`protocols`.** As agreed, the defaults go through a deferred `assignFrom` only when `protocols` is set. Two details:
   - **Attribute values stay synchronous even then.** They never go through `assignFrom`: an attribute's text isn't a `?.` path or a `cfg://` reference, and resolving it as one would be a surprise.
   - **Defaults skip keys the attributes supply**, so the deferred defaults can't overwrite an attribute value. They can still overwrite something set after upgrade but before they land. That's the same race as before, now only for configs with `protocols`.

   Worth knowing: until now, `protocols` did nothing on the feature path. `roundaboutSync` always used `assignGingerly`, so `cfg://…` defaults were assigned as literal strings. They're now resolved, which is what the `protocols` docs describe.
3. **Merges run inside the constructor.** The property sets happen during the constructor. The merges they trigger run a moment later, since `executeMerge` awaits its `assignFrom` import. A test covers a merge triggered by a default.
4. **The fallback path** is unchanged.

### Tests

New: `tests/feature-starting-values/`, with a shared `element.js` (a `RoundaboutFeature` element with `defaultPropVals` `{ label: '', value: null, status: 'idle' }`, `label` from the `<tag>-label` attribute, and a merge `status` → `statusText`):

| Page | Checks | Without the change (Chromium) |
|---|---|---|
| `set-after-define.html` | Parser-created element. Its attribute `label` is there right after `whenDefined`. Then `label` and `value` set the way soak-up does survive a few frames | Fails: `label` undefined, then the attribute and default overwrite both |
| `attribute-beats-default.html` | 20 elements made with `createElement`: the attribute `label` and the default `status` are there **synchronously** after `appendChild`, and the attribute value is still there later | Fails: everything `undefined` synchronously |
| `set-before-define.html` | `value` and `label` set before `define` beat the default and the attribute. The `status` default still applies | Fails: `value` `null`, `label` `""` |
| `merges-run.html` | A merge triggered by a default runs (`statusText` is `idle`) | Passes (no regression expected) |
| `protocols.html` | With `protocols`, the attribute `label` is synchronous and isn't overwritten by the `cfg://label` default. `status` resolves to `ready`, and its merge runs | Fails: defaults stay `cfg://…` strings |

Results:

- **The full suite passes: 126 tests** across Chromium, Firefox and WebKit.
- Six more Firefox runs of the new tests are clean.

**Flakiness, while I was there.** The first full run had three Firefox failures. They were timing flakes: fixed 100ms waits under load. I changed the new tests and `tests/data-pipes/shared.js` (from LoadDataPipes) to poll for the state they wait on, with a 3s limit. Fixed waits are kept only where a test checks that a value *doesn't* change. The older `tests/compacts/compact-on-event-assign` flaked once in Firefox the same way. I didn't touch it.

**Not checked:** tree-mui with `SyncRoundabout.js` removed. That's the real proof, and it's next once this is published.
