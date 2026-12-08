// Shared by the data-pipes test pages: JSON pipes (no functions), so assign-gingerly's sync assignFrom
// needs pipes/dataPipes.js, which roundabout must load itself.
export const assignOptions = {
    pipes: {
        names: { pluck: '?.name' },
        comma: { use: 'join', args: [', '] },
        list: { chain: ['names', 'comma'] },
        shout: { chain: ['list', 'upper'] },
    }
};

export const config = {
    assignOptions,
    merges: [
        { ifKeyIn: ['people'], assign: { label: '?.people?.list' } }
    ],
    compacts: {
        on_click_of_btn_assign: { label: '?.people?.shout' }
    }
};

/** Waits until fn() returns true, or the timeout passes (the check that follows then reports the failure). */
export async function waitFor(fn, timeout = 3000) {
    const start = performance.now();
    while (!fn() && performance.now() - start < timeout) await new Promise(resolve => setTimeout(resolve, 20));
}

export const tick = (ms = 100) => new Promise(resolve => setTimeout(resolve, ms));

/** Runs the label checks against a vm set up from config, returning the labels seen. */
export async function exercise(vm) {
    const seen = [];
    await waitFor(() => vm.label === expected[0]);
    seen.push(vm.label);
    vm.btn.click();
    await waitFor(() => vm.label === expected[1]);
    seen.push(vm.label);
    vm.people = [{ name: 'Cy' }];
    await waitFor(() => vm.label === expected[2]);
    seen.push(vm.label);
    return seen;
}

export const expected = ['Ada, Bo', 'ADA, BO', 'Cy'];

export function report(target, seen) {
    const ok = JSON.stringify(seen) === JSON.stringify(expected);
    target.setAttribute('mark', ok ? 'good' : 'bad');
    target.textContent = `${ok ? '✓' : '✗'} ${JSON.stringify(seen)}`;
}
