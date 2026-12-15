/**
 * A turn that batches actions addresses the screen the model saw, while each
 * action's own look re-observes. An id the newest screen no longer lists is
 * re-found by its descriptor, but only by what told the node apart on the
 * screen that listed it: the one twin left may be another row's button.
 */

import { describe, expect, it } from 'vitest';
import { defineEngine, LOCATOR_ACTION_KINDS, type SemanticNode } from '@e2e-dev/core/lib/engine/index';
import { attemptFixtures } from '../helpers/attempt-fixtures.ts';
import { runAgentStepsOnFakeTime } from '../helpers/agent-fake-time.ts';
import { startWith } from '../helpers/fake-engine.ts';
import { installFakeLoopModel, loopCalls } from '../helpers/fake-loop-model.ts';
import { snapshot } from '../helpers/snapshot.ts';

runAgentStepsOnFakeTime();

/**
 * A list of Alpha and Beta, each row with a Done and a Delete button that
 * both remove it. A node keeps its id for as long as it exists, or gets a new
 * one on every look, as a device mints them and a page that redraws its list.
 */
function listEngine(options: { readonly renumbers: boolean; readonly testIds: boolean }) {
  const rows = ['Alpha', 'Beta'];
  const tapped: string[] = [];
  const keys = new Map<string, string>();
  const ids = new Map<string, string>();
  let counter = 0;
  const idOf = (key: string): string => {
    const kept = options.renumbers ? undefined : ids.get(key);
    if (kept !== undefined) return kept;
    const id = `n${String((counter += 1))}`;
    ids.set(key, id);
    keys.set(id, key);
    return id;
  };
  const button = (row: string, name: string): SemanticNode => ({
    ref: { id: idOf(`${row} ${name}`), revision: '' },
    role: 'button',
    name,
    ...(options.testIds ? { testId: `${name.toLowerCase()}-${row.toLowerCase()}` } : {}),
  });
  const engine = defineEngine({
    name: 'fake',
    version: '1',
    platform: 'custom',
    start: startWith({
      observe: async () =>
        snapshot(rows.map((row) => ({ ref: { id: idOf(row), revision: '' }, role: 'listitem', name: row, children: [button(row, 'Done'), button(row, 'Delete')] }))),
      actions: { kinds: LOCATOR_ACTION_KINDS },
      perform: async (ref) => {
        const key = keys.get(ref.id)!;
        tapped.push(key);
        rows.splice(rows.indexOf(key.split(' ')[0]!), 1);
      },
    }),
  });
  return { engine, tapped, rows };
}

/** The id the listing gives `name`'s button in `row`. */
function buttonId(listing: string, row: string, name: string): string {
  const lines = listing.split('\n');
  const start = lines.findIndex((line) => line.includes(`listitem "${row}"`));
  const line = lines.slice(start).find((candidate) => candidate.includes(`button "${name}"`));
  return /#(\S+)/.exec(line ?? '')![1]!;
}

/** One `agent.act` whose first reply taps the two buttons, then completes; a later turn completes. */
async function tapBoth(fake: ReturnType<typeof listEngine>, first: readonly [string, string], second: readonly [string, string]): Promise<void> {
  const model = installFakeLoopModel((call) => {
    if (call.turn > 1) return [{ toolName: 'complete_step', input: { status: 'passed', summary: 'done' } }];
    return [
      { toolName: 'tap', input: { target: buttonId(call.prompt, ...first) } },
      { toolName: 'tap', input: { target: buttonId(call.prompt, ...second) } },
      { toolName: 'complete_step', input: { status: 'passed', summary: 'done' } },
    ];
  });
  const { fixtures } = await attemptFixtures(fake.engine, { config: { agents: { default: { model } } } });
  await fixtures.agent.act('tap the two buttons');
}

describe('a batched tap whose node the previous tap removed', () => {
  it.each([
    { label: 'kept ids, by role and name', renumbers: false, testIds: false },
    { label: 'kept ids, by test id', renumbers: false, testIds: true },
    { label: 'new ids, by role and name', renumbers: true, testIds: false },
    { label: 'new ids, by test id', renumbers: true, testIds: true },
  ])('fails rather than tap the button of the same name in the next row, $label', async ({ renumbers, testIds }) => {
    const fake = listEngine({ renumbers, testIds });
    await tapBoth(fake, ['Alpha', 'Done'], ['Alpha', 'Delete']);
    expect(fake.tapped).toEqual(['Alpha Done']);
    expect(fake.rows).toEqual(['Beta']);
    expect(loopCalls[1]!.toolResults[1]).toMatch(/^tap #?n\d+ failed: LOCATOR_NOT_FOUND: /);
  });

  it('still re-finds a renumbered node its test id told apart', async () => {
    const fake = listEngine({ renumbers: true, testIds: true });
    await tapBoth(fake, ['Beta', 'Done'], ['Alpha', 'Delete']);
    expect(fake.tapped).toEqual(['Beta Done', 'Alpha Delete']);
    expect(loopCalls).toHaveLength(1);
  });
});
