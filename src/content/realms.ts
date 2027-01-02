import type { RealmDef, RealmId } from '../engine/types';

const STAGES_3 = ['初期', '中期', '圆满'];
const FACTORS_3 = [1.0, 1.8, 3.0];
const STANDARD_GROWTH = { genGu: 2, wuXing: 1, shenShi: 1, tiPo: 2, xinJing: 1 };

/**
 * P2C realm ladder: ten major realms, three minor stages each (30 stages total).
 * 渡劫 is the final realm; a successful final tribulation ends the life with
 * the positive `ascension` ending. The former immortal/sage tiers are gone.
 */
export const REALMS: RealmDef[] = [
  {
    id: 'mortal',
    name: '凡人',
    stages: ['凡胎', '淬体', '开脉'],
    stageFactors: [0.25, 0.5, 1.0],
    lifespanYears: 80,
    xpUnit: 4000,
    dailyBase: 6,
    majorBreakthroughBase: 65,
    attributeCap: 20,
    hpBase: 60,
    qiBase: 20,
    combatMult: 1,
    majorGrowth: {},
    note: '引气入体，或淬体开脉；无灵根以体入道。',
    isP1Verified: true,
  },
  {
    id: 'qi_refining',
    name: '炼气',
    stages: STAGES_3,
    stageFactors: [1.0, 2.35, 4.45],
    lifespanYears: 120,
    xpUnit: 1000,
    dailyBase: 12,
    majorBreakthroughBase: 40,
    attributeCap: 30,
    hpBase: 150,
    qiBase: 60,
    combatMult: 1.5,
    majorGrowth: { genGu: 1, wuXing: 1, shenShi: 1, tiPo: 1, xinJing: 0 },
    note: '引气、术法入门；第一次真正的破境风险。',
    isP1Verified: true,
  },
  {
    id: 'foundation',
    name: '筑基',
    stages: STAGES_3,
    stageFactors: FACTORS_3,
    lifespanYears: 200,
    xpUnit: 14000,
    dailyBase: 24,
    majorBreakthroughBase: 32,
    attributeCap: 45,
    hpBase: 350,
    qiBase: 150,
    combatMult: 2.5,
    majorGrowth: STANDARD_GROWTH,
    note: '神识外放、御器；可开洞府，成为宗门真传。',
    isP1Verified: true,
  },
  {
    id: 'golden_core',
    name: '金丹',
    stages: STAGES_3,
    stageFactors: FACTORS_3,
    lifespanYears: 340,
    xpUnit: 52000,
    dailyBase: 48,
    majorBreakthroughBase: 26,
    attributeCap: 60,
    hpBase: 700,
    qiBase: 350,
    combatMult: 4,
    majorGrowth: STANDARD_GROWTH,
    note: '结成金丹，本命法宝；宗门高层与秘境门槛。',
    isP1Verified: false,
  },
  {
    id: 'nascent_soul',
    name: '元婴',
    stages: STAGES_3,
    stageFactors: FACTORS_3,
    lifespanYears: 560,
    xpUnit: 202000,
    dailyBase: 96,
    majorBreakthroughBase: 20,
    attributeCap: 80,
    hpBase: 1400,
    qiBase: 700,
    combatMult: 6.5,
    majorGrowth: STANDARD_GROWTH,
    note: '神魂与元婴；夺舍、保命与高阶传承。',
    isP1Verified: false,
  },
  {
    id: 'spirit_transformation',
    name: '化神',
    stages: STAGES_3,
    stageFactors: FACTORS_3,
    lifespanYears: 900,
    xpUnit: 704000,
    dailyBase: 190,
    majorBreakthroughBase: 16,
    attributeCap: 100,
    hpBase: 2800,
    qiBase: 1500,
    combatMult: 10,
    majorGrowth: STANDARD_GROWTH,
    note: '神念化形、领域雏形；影响一域。',
    isP1Verified: false,
  },
  {
    id: 'void_refining',
    name: '炼虚',
    stages: STAGES_3,
    stageFactors: FACTORS_3,
    lifespanYears: 1400,
    xpUnit: 2663000,
    dailyBase: 380,
    majorBreakthroughBase: 12,
    attributeCap: 120,
    hpBase: 5000,
    qiBase: 3000,
    combatMult: 15,
    majorGrowth: STANDARD_GROWTH,
    note: '虚空、法则感悟；洞天与空间类机缘。',
    isP1Verified: false,
  },
  {
    id: 'body_integration',
    name: '合体',
    stages: STAGES_3,
    stageFactors: FACTORS_3,
    lifespanYears: 2200,
    xpUnit: 9437000,
    dailyBase: 760,
    majorBreakthroughBase: 9,
    attributeCap: 140,
    hpBase: 8500,
    qiBase: 5500,
    combatMult: 22,
    majorGrowth: STANDARD_GROWTH,
    note: '法则与肉身相合；影响力遍及一域。',
    isP1Verified: false,
  },
  {
    id: 'mahayana',
    name: '大乘',
    stages: STAGES_3,
    stageFactors: FACTORS_3,
    lifespanYears: 3400,
    xpUnit: 27395000,
    dailyBase: 1520,
    majorBreakthroughBase: 7,
    attributeCap: 160,
    hpBase: 14000,
    qiBase: 9000,
    combatMult: 32,
    majorGrowth: STANDARD_GROWTH,
    note: '道果将成；天地开始注视此身。',
    isP1Verified: false,
  },
  {
    id: 'tribulation',
    name: '渡劫',
    stages: STAGES_3,
    stageFactors: FACTORS_3,
    lifespanYears: 5200,
    xpUnit: 122572800,
    dailyBase: 3040,
    // Used by the final trial at 渡劫·圆满 (ascension on success).
    majorBreakthroughBase: 20,
    attributeCap: 180,
    hpBase: 22000,
    qiBase: 15000,
    combatMult: 45,
    majorGrowth: STANDARD_GROWTH,
    note: '最后一境；渡劫功成，此世终章。',
    isP1Verified: false,
  },
];

export const REALM_BY_ID: Record<RealmId, RealmDef> = Object.fromEntries(
  REALMS.map((realm) => [realm.id, realm]),
) as Record<RealmId, RealmDef>;

export const REALM_ORDER: RealmId[] = REALMS.map((realm) => realm.id);

export function realmIndex(id: RealmId): number {
  return REALM_ORDER.indexOf(id);
}

export function nextRealmId(id: RealmId): RealmId | null {
  const index = realmIndex(id);
  if (index < 0 || index >= REALM_ORDER.length - 1) return null;
  return REALM_ORDER[index + 1];
}

export const TOTAL_MINOR_STAGES = REALMS.reduce((sum, realm) => sum + realm.stages.length, 0);
