import { describe, expect, it } from 'vitest';
import {
  analyzeBreakthrough,
  executeCommand,
  getMaxHp,
  getMaxQi,
  getStageRequirement,
  nextTarget,
  runToStable,
} from '../../src/engine';
import type { WorldState } from '../../src/engine/types';
import { buildEnvelope, parseSaveText, sealEnvelope } from '../../src/app/save/format';
import { baselineInput, getPlayer, makeWorld } from './helpers';

function prepareFinal(state: WorldState) {
  const player = getPlayer(state);
  player.realm = { realmId: 'tribulation', stageIndex: 2, cultivation: 0 };
  player.realm.cultivation = getStageRequirement(player);
  player.qi = getMaxQi(player);
  player.hp = getMaxHp(player);
  player.heartDemon = 0;
  player.conditions = [];
  return player;
}

describe('P2C 渡劫终局', () => {
  it('渡劫·圆满 的下一目标就是最后试炼，不再通往仙阶', () => {
    const state = makeWorld(baselineInput(), 'p2c-final-info');
    const player = prepareFinal(state);

    expect(nextTarget(player)).toMatchObject({
      isMajor: true,
      isFinalTrial: true,
      targetRealmId: 'tribulation',
      targetStageIndex: 2,
      baseChance: 20,
      hasTarget: true,
    });

    const info = analyzeBreakthrough(state, player);
    expect(info.canAttempt).toBe(true);
    expect(info.isMajor).toBe(true);
    expect(info.isFinalTrial).toBe(true);
    expect(info.targetRealmId).toBe('tribulation');
    expect(info.targetStageIndex).toBe(2);
    expect(info.canUseFoundationPill).toBe(false);
    expect(info.qiCost).toBe(Math.ceil(getMaxQi(player) * 0.25));

    // 大乘·圆满 → 渡劫 is a normal major breakthrough, not the final trial.
    const before = makeWorld(baselineInput(), 'p2c-before-final');
    const p2 = getPlayer(before);
    p2.realm = { realmId: 'mahayana', stageIndex: 2, cultivation: 0 };
    p2.realm.cultivation = getStageRequirement(p2);
    p2.qi = getMaxQi(p2);
    p2.hp = getMaxHp(p2);
    const prior = analyzeBreakthrough(before, p2);
    expect(prior.isMajor).toBe(true);
    expect(prior.isFinalTrial).toBe(false);
    expect(prior.targetRealmId).toBe('tribulation');
    expect(prior.targetStageIndex).toBe(0);
  });

  it('渡劫成功即结束此世，触发正向 ascension 结局与里程碑记录', () => {
    let found: { state: WorldState; stopped: string | undefined } | null = null;
    for (let i = 0; i < 400; i++) {
      const state = makeWorld(baselineInput(), `p2c-ascend-${i}`);
      prepareFinal(state);
      const res = runToStable(state, { type: 'startAction', action: 'breakthrough' });
      if (state.ending?.causeId === 'ascension') {
        found = { state, stopped: res.result.stoppedReason };
        break;
      }
    }
    expect(found, 'no seed produced a successful final tribulation').toBeTruthy();
    const { state, stopped } = found!;
    const player = getPlayer(state);

    expect(state.ending).toMatchObject({ causeId: 'ascension', title: '大道得成' });
    expect(state.ending?.description).toContain('天门');
    expect(stopped).toBe('ending');
    // 最后试炼成功不会把境界推进到不存在的仙阶。
    expect(player.realm).toMatchObject({ realmId: 'tribulation', stageIndex: 2 });
    expect(state.currentAction).toBeNull();
    expect(state.history.some((entry) => entry.kind === 'breakthrough' && entry.title.includes('渡劫功成'))).toBe(true);
    expect(
      state.history.some((entry) => entry.kind === 'milestone' && entry.title.includes('大道得成')),
    ).toBe(true);
    expect(state.ending?.title).toBe('大道得成');
    // 终局后不再接受任何行动。
    expect(executeCommand(state, { type: 'startAction', action: 'meditate', days: 7 }).ok).toBe(false);
  });

  it('渡劫失败但存活时可收功重来，仍停在渡劫·圆满', () => {
    let found: WorldState | null = null;
    for (let i = 0; i < 400; i++) {
      const state = makeWorld(baselineInput(), `p2c-fail-final-${i}`);
      prepareFinal(state);
      runToStable(state, { type: 'startAction', action: 'breakthrough' });
      if (
        !state.ending &&
        state.pendingDecision?.kind === 'breakthrough_result' &&
        state.pendingDecision.tone === 'danger' &&
        state.pendingDecision.title === '渡劫未成'
      ) {
        found = state;
        break;
      }
    }
    expect(found, 'no seed produced a survivable final-tribulation failure').toBeTruthy();
    const state = found!;
    const player = getPlayer(state);

    expect(state.ending).toBeNull();
    expect(player.realm).toMatchObject({ realmId: 'tribulation', stageIndex: 2 });
    expect(state.currentAction).toBeNull();
    expect(state.history.some((entry) => entry.title.includes('渡劫未成'))).toBe(true);

    expect(executeCommand(state, { type: 'acknowledgeDecision' }).ok).toBe(true);
    expect(state.pendingDecision).toBeNull();

    // 恢复状态后仍可再次冲击最后试炼。
    prepareFinal(state);
    const info = analyzeBreakthrough(state, player);
    expect(info.isFinalTrial).toBe(true);
    expect(info.canAttempt).toBe(true);
    const retry = runToStable(state, { type: 'startAction', action: 'breakthrough' });
    expect(retry.result.ok).toBe(true);
    expect(state.ending !== null || state.pendingDecision?.kind === 'breakthrough_result').toBe(true);
  });
});

describe('P2C 旧高位存档兼容', () => {
  const LEGACY = ['true_immortal', 'mystic_immortal', 'golden_immortal', 'taiyi', 'daluo'] as const;

  it('旧仙阶存档可导入并折算为渡劫·圆满，仍可进行最后试炼', async () => {
    for (const legacyId of LEGACY) {
      const world = makeWorld(baselineInput(), `p2c-legacy-${legacyId}`);
      const envelope = await buildEnvelope(world, 'manual_9', 'manual');
      const mutated = JSON.parse(JSON.stringify(envelope)) as typeof envelope;
      const legacyPlayer = mutated.world.characters.find((c) => c.id === mutated.world.playerId)!;
      legacyPlayer.realm = { realmId: legacyId, stageIndex: 3, cultivation: 999 } as never;
      const { checksum: _checksum, ...rest } = mutated;
      void _checksum;
      const sealed = await sealEnvelope(rest);
      const parsed = await parseSaveText(JSON.stringify(sealed));
      expect(parsed.ok, `legacy ${legacyId} should import`).toBe(true);
      if (!parsed.ok) continue;
      const normalized = parsed.envelope!.world;
      const player = normalized.characters.find((c) => c.id === normalized.playerId)!;
      expect(player.realm).toEqual({ realmId: 'tribulation', stageIndex: 2, cultivation: 0 });
      player.realm.cultivation = getStageRequirement(player);
      player.qi = getMaxQi(player);
      player.hp = getMaxHp(player);
      const info = analyzeBreakthrough(normalized, player);
      expect(info.isFinalTrial).toBe(true);
      expect(info.canAttempt).toBe(true);
    }
  });
});
