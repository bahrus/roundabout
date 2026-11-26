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

export const tick = (ms = 100) => new Promise(resolve => setTimeout(resolve, ms));

/** Runs the label checks against a vm set up from config, returning the labels seen. */
export async function exercise(vm) {
    const seen = [];
    await tick();
    seen.push(vm.label);
    vm.btn.click();
    await tick();
    seen.push(vm.label);
    vm.people = [{ name: 'Cy' }];
    await tick();
    seen.push(vm.label);
    return seen;
}

export const expected = ['Ada, Bo', 'ADA, BO', 'Cy'];

export function report(target, seen) {
    const ok = JSON.stringify(seen) === JSON.stringify(expected);
    target.setAttribute('mark', ok ? 'good' : 'bad');
    target.textContent = `${ok ? '✓' : '✗'} ${JSON.stringify(seen)}`;
}
