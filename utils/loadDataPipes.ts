/**
 * Data pipes: assign-gingerly pipes described as JSON (`{ "use": "join", "args": [", "] }`) rather than
 * written as functions. assign-gingerly's sync `assignFrom`, which merges and `on_*_assign` compacts call,
 * only understands them once `assign-gingerly/pipes/dataPipes.js` has been imported. A JSON-only config
 * can't import it itself, so roundabout does, during its async setup, when `assignOptions.pipes` needs it.
 */

/** Whether a pipes option holds any descriptor (an object), as opposed to only functions. */
export function hasDataPipes(pipes: unknown): boolean {
    return !!pipes && typeof pipes === 'object'
        && Object.values(pipes).some(pipe => pipe !== null && typeof pipe === 'object');
}

/** Imports assign-gingerly's dataPipes module, which registers itself with the core, if the pipes need it. */
export async function loadDataPipes(assignOptions: any): Promise<void> {
    if (hasDataPipes(assignOptions?.pipes)) await import('assign-gingerly/pipes/dataPipes.js');
}
