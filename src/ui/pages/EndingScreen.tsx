import { useSession } from '../../app/session';
import { APP_VERSION } from '../../app/version';
import { ORIGIN_BY_ID, realmIndex } from '../../content';
import { P2A_REGIONS } from '../../content/p2a';
import { formatRealmLabel, getAge } from '../../engine';
import { Icon, Seal } from '../components/common';

type EndingCause = 'ascension' | 'lifespan' | 'hp_zero' | 'breakthrough_death';

const KICKERS: Record<EndingCause, string> = {
  ascension: '渡劫功成 · 此世终章',
  lifespan: '寿元耗尽 · 此世终章',
  hp_zero: '伤重不治 · 此世终章',
  breakthrough_death: '破境身死 · 此世终章',
};

const QUOTES: Record<EndingCause, string> = {
  ascension: '山外有山，道外有道。凡人百年，也可一步一步走出自己的长生。',
  lifespan: '寿数有尽，道途无尽。此生所行，皆成来路。',
  hp_zero: '身如枯木，道心未折。此去泉下，再问长生。',
  breakthrough_death: '大道无情，向死而生。此身虽陨，其志不灭。',
};

const FINAL_NOTES: Record<EndingCause, string> = {
  ascension: '天门开处，一人得道',
  lifespan: '寿数有时，此世终章',
  hp_zero: '伤重难返，此世终章',
  breakthrough_death: '劫火焚身，此世终章',
};

interface TimelineItem {
  day: number;
  title: string;
  note: string;
  priority: number;
}

/**
 * P2C 渡劫结算：生涯评价 / 道心评价 / 六格总览 / 六项成就 / 此世行迹。
 * 成功与三类失败终局共用这套浅色纸本视觉；数值与成就均从存档实况推算。
 */
export function EndingScreen() {
  const world = useSession((s) => s.world);
  const openCreation = useSession((s) => s.openCreation);
  const goTitle = useSession((s) => s.goTitle);
  const navigate = useSession((s) => s.navigate);
  const busy = useSession((s) => s.busy);
  if (!world || !world.ending) return null;

  const ending = world.ending;
  const cause = ending.causeId as EndingCause;
  const isAscension = cause === 'ascension';
  const player = world.characters.find((c) => c.id === world.playerId) ?? world.characters[0];
  const age = getAge(player, world.clock.absoluteDay);
  const days = world.clock.absoluteDay;
  const origin = ORIGIN_BY_ID[player.originId];
  const realmLabel = formatRealmLabel(player);
  const history = world.history;
  const p2a = world.p2a;

  const bonds = p2a?.bonds ?? [];
  const npcs = p2a?.npcs ?? {};
  const knownRegions = p2a?.knownRegions ?? [];
  const relations = p2a?.relations ?? {};
  const worldEvents = p2a?.events ?? [];

  // ---------- 成就与汇总 ----------
  const masterBond = bonds.find((bond) => bond.kind === 'masterDisciple' && bond.active && bond.discipleId === 'player');
  const masterName = masterBond ? npcs[masterBond.masterId]?.name ?? null : null;
  const knownAllRegions = P2A_REGIONS.every((region) => knownRegions.includes(region.id));
  const resolvedEvents = worldEvents.filter((event) => event.status === 'resolved').length;
  const confidants = Object.values(relations).filter(
    (edge) => edge.fromId === 'player' && edge.affection >= 15 && edge.hatred < 10,
  ).length;
  const atTribulation = player.realm.realmId === 'tribulation' || isAscension;

  const achievements = [
    {
      id: 'mortal',
      name: '凡尘问道',
      desc: '从凡人走到渡劫',
      done: atTribulation,
    },
    {
      id: 'heart',
      name: '守心不昧',
      desc: player.heartDemon < 60 ? '心魔始终未逾 60' : `终时心魔 ${player.heartDemon}`,
      done: player.heartDemon < 60,
    },
    {
      id: 'seven',
      name: '七域行者',
      desc: knownAllRegions ? '踏足七方可游之地' : `已识 ${knownRegions.length} / 7 域`,
      done: knownAllRegions,
    },
    {
      id: 'master',
      name: '师徒相承',
      desc: masterName ? `得${masterName}亲授` : '尚未拜入师门',
      done: Boolean(masterName),
    },
    {
      id: 'long',
      name: '长生有期',
      desc: isAscension && age <= 200 ? '200 岁前渡劫成功' : isAscension ? `渡劫时 ${age} 岁` : '200 岁前渡劫成功',
      done: isAscension && age <= 200,
    },
    {
      id: 'fame',
      name: '天下留名',
      desc: resolvedEvents >= 3 ? `了结 ${resolvedEvents} 件天下事` : `了结 ${resolvedEvents} / 3 件天下事`,
      done: resolvedEvents >= 3,
    },
  ];
  const achieved = achievements.filter((item) => item.done).length;

  // ---------- 破境次数与评分 ----------
  const successRecords = history.filter((entry) => entry.kind === 'breakthrough' && entry.title.includes('破境：'));
  const breakthroughCount = successRecords.length + (isAscension ? 1 : 0);
  const realmProgress = Math.max(0, Math.min(1, realmIndex(player.realm.realmId) / 9));

  const rawLifeScore =
    160 +
    realmProgress * 300 +
    Math.min(1, breakthroughCount / 30) * 110 +
    (achieved / achievements.length) * 140 +
    Math.min(1, resolvedEvents / 9) * 90 +
    Math.min(1, age / 220) * 70 +
    (isAscension ? 80 : 0);
  const lifeScore = Math.max(0, Math.min(1000, Math.round(rawLifeScore)));

  const conditionPenalty = player.conditions.length * 2;
  const endingPenalty = isAscension ? 2 : cause === 'breakthrough_death' ? 10 : 6;
  const rawDaoScore =
    100 -
    Math.round(player.heartDemon * 0.45) -
    Math.min(12, Math.abs(player.karma) * 0.5) -
    conditionPenalty -
    endingPenalty;
  const daoScore = Math.max(10, Math.min(100, Math.round(rawDaoScore)));

  // ---------- 此世行迹（最多三笔） ----------
  const foundationRecord = successRecords.find((entry) => entry.title.includes('破境：筑基'));
  const firstMajorRecord = successRecords.find((entry) =>
    /破境：(炼气|筑基|金丹|元婴|化神|炼虚|合体|大乘)/.test(entry.title),
  );
  const milestoneRecord = foundationRecord ?? firstMajorRecord;
  const pool: TimelineItem[] = [];
  if (milestoneRecord) {
    const suffix = milestoneRecord.title.split('：').pop() ?? '';
    const realmPart = suffix.split('·')[0] || '境界';
    pool.push({ day: milestoneRecord.day, title: `${realmPart}功成`, note: '境界初成，气机焕然', priority: 1 });
  }
  if (masterName && masterBond) {
    pool.push({ day: masterBond.sinceDay, title: `拜入${masterName}门下`, note: '衣钵有承', priority: 2 });
  }
  const firstResolved = worldEvents.find((event) => event.status === 'resolved');
  if (firstResolved) {
    pool.push({
      day: firstResolved.resolvedDay ?? firstResolved.endDay,
      title: `了结「${firstResolved.title}」`,
      note: '天下事',
      priority: 3,
    });
  }
  const creationRecord = history.find((entry) => entry.kind === 'creation');
  if (creationRecord) {
    pool.push({ day: creationRecord.day, title: '入世', note: '此世之始', priority: 4 });
  }
  if (pool.length === 0) {
    const fallback = [...history].reverse().find((entry) => entry.kind === 'event' || entry.kind === 'breakthrough');
    if (fallback) pool.push({ day: fallback.day, title: fallback.title, note: '此世一页', priority: 5 });
  }
  const extras = [...pool].sort((a, b) => a.priority - b.priority || a.day - b.day).slice(0, 2);
  const endingItem: TimelineItem = {
    day: ending.day || days,
    title: isAscension ? '渡劫功成，大道得成' : `${ending.title}，此世终章`,
    note: FINAL_NOTES[cause] ?? '此世终章',
    priority: 99,
  };
  const timeline = [...extras, endingItem].sort((a, b) => a.day - b.day).slice(0, 3);

  const kicker = KICKERS[cause] ?? '此世终章';
  const quote = QUOTES[cause] ?? origin?.subtitle ?? '大道漫漫，此世无悔。';

  return (
    <div className={`ending-screen p2c-ending ${isAscension ? 'ending--ascension' : 'ending--failure'}`}>
      <div className="ending-glow" aria-hidden="true" />
      <div className="ending-art" aria-hidden="true">
        <svg viewBox="0 0 390 300" preserveAspectRatio="none">
          <defs>
            <linearGradient id="ending-art-g1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#9daa92" stopOpacity=".3" />
              <stop offset="1" stopColor="#e6dcc4" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="ending-art-g2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#7f8e77" stopOpacity=".34" />
              <stop offset="1" stopColor="#dfd4b9" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M-20 215 Q35 135 82 176 Q130 90 182 164 Q230 118 276 158 Q335 100 410 180 L410 300 L-20 300Z"
            fill="url(#ending-art-g1)"
          />
          <path
            d="M-15 262 Q60 182 118 228 Q178 170 238 232 Q308 188 402 238 L402 300 L-15 300Z"
            fill="url(#ending-art-g2)"
          />
          <path
            d="M-10 258 Q58 186 115 230 M135 230 Q183 178 231 233 M254 232 Q314 198 382 236"
            fill="none"
            stroke="#7e8f77"
            strokeOpacity=".34"
            strokeWidth=".8"
          />
        </svg>
      </div>
      <header className="ending-top">
        <div className="ending-brand">
          <Seal>道</Seal>
          <span>大道长生 · 命簿终页</span>
        </div>
        <span className="ending-version">P2A · v{APP_VERSION}</span>
      </header>

      <main className="ending-main">
        <section className="ending-head">
          <p className="ending-kicker">{kicker}</p>
          <div className="ending-title-line">
            <h1 className="ending-title">{ending.title}</h1>
            <span className="seal ending-title-seal" aria-hidden="true">
              终
            </span>
          </div>
          <p className="ending-name">
            {player.name} · {player.originLabel} · {isAscension ? '渡劫飞升' : realmLabel}
          </p>
          <p className="ending-desc">{ending.description}</p>
        </section>

        <section className="score-row" aria-label="此世评价">
          <div className="score-card">
            <div className="score-label">生涯评价</div>
            <div className="score-num">
              <strong>{lifeScore}</strong>
              <span>/ 1000</span>
            </div>
            <div className="score-bar">
              <i style={{ width: `${Math.min(100, lifeScore / 10)}%` }} />
            </div>
          </div>
          <div className="score-card jade">
            <div className="score-label">道心评价</div>
            <div className="score-num">
              <strong>{daoScore}</strong>
              <span>/ 100</span>
            </div>
            <div className="score-bar">
              <i style={{ width: `${daoScore}%` }} />
            </div>
          </div>
        </section>

        <section className="summary-grid" aria-label="此世总览">
          <div className="summary-cell">
            <span>最终境界</span>
            <b>{realmLabel}</b>
          </div>
          <div className="summary-cell">
            <span>享年</span>
            <b>{age} 岁</b>
          </div>
          <div className="summary-cell">
            <span>此世</span>
            <b>{days.toLocaleString('zh-CN')} 日</b>
          </div>
          <div className="summary-cell">
            <span>破境</span>
            <b>{breakthroughCount} 次</b>
          </div>
          <div className="summary-cell">
            <span>授业恩师</span>
            <b>{masterName ?? '未遇'}</b>
          </div>
          <div className="summary-cell">
            <span>江湖知己</span>
            <b>{confidants} 人</b>
          </div>
        </section>

        <section className="ach-card" aria-label="此世成就">
          <div className="ach-head">
            <b>此世成就</b>
            <span>
              {achieved} / {achievements.length} 达成
            </span>
          </div>
          <div className="ach-list">
            {achievements.map((item) => (
              <div key={item.id} className={`ach-item ${item.done ? 'is-done' : 'is-todo'}`}>
                <span className="ach-mark" aria-hidden="true">
                  {item.done ? '✓' : '·'}
                </span>
                <div>
                  <b>{item.name}</b>
                  <small>{item.desc}</small>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="ending-timeline" aria-label="此世行迹">
          <div className="ach-head">
            <b>此世行迹</b>
            <span>留此 {timeline.length} 笔</span>
          </div>
          {timeline.map((item, index) => (
            <div className="tl-row" key={`${item.day}-${index}`}>
              <span className="tl-day">第 {item.day.toLocaleString('zh-CN')} 日</span>
              <span>
                <b>{item.title}</b>
                <span className="tl-note"> · {item.note}</span>
              </span>
            </div>
          ))}
        </section>

        <p className="ending-quote-mini">“{quote}”</p>

        <section className="ending-actions" aria-label="终章操作">
          <button
            type="button"
            className="btn btn-primary ending-btn ending-btn--main"
            onClick={openCreation}
            disabled={busy}
            data-testid="ending-new-life"
          >
            <Icon name="sparkle" size={17} /> 再入一世
          </button>
          <button
            type="button"
            className="btn btn-secondary ending-btn"
            onClick={() => navigate('saves')}
            disabled={busy}
            data-testid="ending-saves"
          >
            <Icon name="save" size={17} /> 读取旧档
          </button>
          <button
            type="button"
            className="btn btn-quiet ending-btn ending-btn--ghost"
            onClick={() => void goTitle()}
            disabled={busy}
            data-testid="ending-title"
          >
            返回标题
          </button>
        </section>
        <p className="ending-foot">此世已终 · 旧档仍可读取，换一条路再走一程</p>
      </main>
    </div>
  );
}
