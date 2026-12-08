// Shared by the feature-starting-values pages: a RoundaboutFeature element with defaults,
// an attribute-backed property (label), and a merge triggered by a default (status → statusText).
const { RoundaboutFeature } = await import('../../roundaboutFeature.js');
await import('assign-gingerly/assignFeatures.js');

export const tick = (ms = 100) => new Promise(resolve => setTimeout(resolve, ms));
/** Waits until fn() returns true, or the timeout passes (the check that follows then reports the failure). */
export async function waitFor(fn, timeout = 3000) {
    const start = performance.now();
    while (!fn() && performance.now() - start < timeout) await new Promise(resolve => setTimeout(resolve, 20));
}

export const frames = async (n = 3) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };

/** Sets the feature up on a new class, without defining it, so pages can act before define. */
export async function prepare(tag, raConfigExtras = {}) {
    class El extends HTMLElement {
        static supportedFeatures = { roundabout: { fallbackSpawn: RoundaboutFeature } };
        connectedCallback() { this.roundabout; }
    }
    await customElements.assignFeatures(El, {
        roundabout: {
            spawn: RoundaboutFeature,
            customData: {
                raConfig: {
                    defaultPropVals: { label: '', value: null, status: 'idle' },
                    merges: [{ ifKeyIn: ['status'], assign: { statusText: '?.status' } }],
                    ...raConfigExtras,
                }
            },
            withAttrs: { base: tag, label: '${base}-label' },
        }
    });
    return () => customElements.define(tag, El);
}

export function report(target, failures) {
    target.setAttribute('mark', failures.length === 0 ? 'good' : 'bad');
    target.textContent = failures.length === 0 ? '✓ passed' : `✗ ${failures.join('; ')}`;
}

export function check(failures, what, actual, expected) {
    if (actual !== expected) failures.push(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
