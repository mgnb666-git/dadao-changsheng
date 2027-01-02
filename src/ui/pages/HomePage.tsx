import { useState, type ReactNode } from 'react';
import { useSession } from '../../app/session';
import { BIRTHPLACE_BY_ID, PHYSIQUE_BY_ID, ROOT_QUALITY_BY_ID, ROOT_TYPE_BY_ID } from '../../content';
import {
  ACTION_LABELS,
  analyzeBreakthrough,
  formatRealmLabel,
  formatRootElements,
  formatTraitNames,
  formatWorldDate,
  getAge,
  getCultivationRate,
  getHeartDemonBand,
  getMaxHp,
  getMaxQi,
  getRemainingLifespanDays,
  getStageRequirement,
  isCultivationFull,
} from '../../engine';
import { ATTRIBUTE_KEYS, ATTRIBUTE_LABELS } from '../../engine/types';
import { Icon, Modal, Pager, ProgressBar, Seal } from '../components/common';
import { P2HomeStrip } from '../components/P2HomeStrip';
import { getHeartDemonLabel, getLifespanWarning } from '../helpers';

/**
 * P2C 洞府：一屏仪表盘式的角色 HUD + 天下事条 + 2×2 今日行事 + 近事。
 * 所有区块都以「不滚动」为前提，字号与间距按 390×844 样张收小。
 */
export function HomePage() {
  const world = useSession((s) => s.world);
  const busy = useSession((s) => s.busy);
  const navigate = useSession((s) => s.navigate);
  const runCommand = useSession((s) => s.runCommand);
  const [journalOpen, setJournalOpen] = useState(false);
  const [journalPage, setJournalPage] = useState(0);
  if (!world) return null;
  const player = world.characters.find((c) => c.id === world.playerId) ?? world.characters[0];
  const age = getAge(player, world.clock.absoluteDay);
  const maxHp = getMaxHp(player);
  const maxQi = getMaxQi(player);
  const req = getStageRequirement(player);
  const full = isCultivationFull(player);
  const bt = analyzeBreakthrough(world, player);
  const place = BIRTHPLACE_BY_ID[player.birthPlaceId];
  const lifespanWarning = getLifespanWarning(player, world.clock.absoluteDay);
  const remainingYears = Math.ceil(getRemainingLifespanDays(player, world.clock.absoluteDay) / 360);
  const recent = [...world.history].reverse();
  const journalPages = Math.max(1, recent.length);
  const safeJournalPage = Math.min(journalPage, journalPages - 1);
  const journalEntry = recent[safeJournalPage];
  const quickKind = player.method.path === 'body' ? 'temper' : 'meditate';
  const quickRate = getCultivationRate(player, quickKind);
  const quickGain = Math.round(quickRate * 7);
  const rootType = ROOT_TYPE_BY_ID[player.root.typeId];
  const rootQuality = player.root.qualityId ? ROOT_QUALITY_BY_ID[player.root.qualityId] : null;
  const physique = PHYSIQUE_BY_ID[player.physiqueId];
  const rootSummary = `${physique?.name ?? '凡体'} · ${rootType?.name ?? '凡根'}${rootQuality ? `·${rootQuality.name}` : ''}`;
  const elements = formatRootElements(player);
  const traits = formatTraitNames(player);
  const restDisabled = busy || (player.hp >= maxHp && player.qi >= maxQi && player.conditions.length === 0);
  const exploreDisabled = busy || !world.p2a;

  const warnings: string[] = [];
  if (lifespanWarning) warnings.push(lifespanWarning);
  if (player.heartDemon >= 40) warnings.push(`心魔 ${player.heartDemon}（${getHeartDemonLabel(player.heartDemon)}），修炼与破境受阻。`);
  for (const condition of player.conditions) {
    warnings.push(`身负「${condition.label}」，余 ${condition.remainingDays} 日。`);
  }
  if (player.pillToxicity >= 40) warnings.push(`丹毒 ${player.pillToxicity}，丹药效果与破境受影响。`);

  const openJournal = () => {
    setJournalPage(0);
    setJournalOpen(true);
  };

  const quickButton = (
    testId: string,
    tone: 'moss' | 'terra' | 'water' | 'blue',
    icon: ReactNode,
    name: string,
    sub: string,
    time: string,
    onClick: () => void,
    disabled: boolean,
  ) => (
    <button type="button" className="home-act" onClick={onClick} disabled={disabled} data-testid={testId}>
      <span className={`home-act-icon home-act-icon--${tone}`} aria-hidden="true">
        {icon}
      </span>
      <span className="home-act-body">
        <span className="home-act-name">{name}</span>
        <span className="home-act-sub">{sub}</span>
      </span>
      <span className="home-act-time">{time}</span>
    </button>
  );

  return (
    <div className="page home-page">
      <svg className="home-art" viewBox="0 0 390 330" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="home-art-g1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9daa92" stopOpacity=".28" />
            <stop offset="1" stopColor="#e6dcc4" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="home-art-g2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7f8e77" stopOpacity=".32" />
            <stop offset="1" stopColor="#dfd4b9" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M-20 280 Q35 195 82 236 Q130 140 182 224 Q230 168 276 218 Q335 150 410 250 L410 330 L-20 330Z"
          fill="url(#home-art-g1)"
        />
        <path
          d="M-15 318 Q60 232 118 286 Q178 220 238 290 Q308 238 402 303 L402 330 L-15 330Z"
          fill="url(#home-art-g2)"
        />
        <path
          d="M-10 314 Q58 236 115 288 M135 288 Q183 233 231 291 M254 289 Q314 248 382 299"
          fill="none"
          stroke="#7e8f77"
          strokeOpacity=".34"
          strokeWidth=".8"
        />
      </svg>

      <section className="home-hud" aria-label="当前修行状态">
        <div className="home-hud-top">
          <Seal>{player.name.slice(0, 1)}</Seal>
          <div className="home-id-main">
            <p className="home-identity">
              {player.originLabel} · {player.affiliation}
            </p>
            <div className="home-name-line">
              <h2 className="home-name">{player.name}</h2>
              <span className="tag moss home-facts">{formatRealmLabel(player)}</span>
            </div>
            <div className="home-hud-tags">
              <span className="tag gold">{player.method.name}</span>
              <span className="tag plain">{rootSummary}</span>
              <span className="tag plain">{elements}</span>
              {traits && <span className="tag plain">{traits}</span>}
            </div>
          </div>
          <div className="home-life">
            <span className="home-life-label">余寿约</span>
            <strong className="home-life-num">{remainingYears} 年</strong>
            <span className="home-life-meta">
              {age} 岁 · 心魔 {player.heartDemon}
            </span>
          </div>
        </div>

        <div className="home-cult-row">
          <span className="home-cult-label">
            修为 <b>· {formatRealmLabel(player)}</b>
            {full && <em> · 圆满</em>}
          </span>
          <span className="home-progress-num">
            <strong>{Math.floor(player.realm.cultivation).toLocaleString('zh-CN')}</strong> / {req.toLocaleString('zh-CN')}
          </span>
        </div>
        <ProgressBar value={player.realm.cultivation} max={req} tone={full ? 'jade' : 'gold'} label="修为进度" />

        <div className="home-vitals">
          <div className="home-vital">
            <div className="home-vital-head">
              <span>
                <Icon name="heart" size={12} /> 生命
              </span>
              <b>
                {Math.floor(player.hp)} / {maxHp}
              </b>
            </div>
            <ProgressBar value={player.hp} max={maxHp} tone="cinnabar" label="生命" />
          </div>
          <div className="home-vital">
            <div className="home-vital-head">
              <span>
                <Icon name="leaf" size={12} /> 灵力
              </span>
              <b>
                {Math.floor(player.qi)} / {maxQi}
              </b>
            </div>
            <ProgressBar value={player.qi} max={maxQi} tone="jade" label="灵力" />
          </div>
        </div>

        <div className="home-attrs" aria-label="六项属性">
          {ATTRIBUTE_KEYS.filter((key) => key !== 'meiLi').map((key) => (
            <span key={key}>
              {ATTRIBUTE_LABELS[key]}
              <b>{player.primary[key]}</b>
            </span>
          ))}
        </div>
        <div className="home-lifespan">
          <span>
            <Icon name="hourglass" size={12} /> 在 {place.name} · 第 {world.clock.absoluteDay} 日
          </span>
          <span>{formatWorldDate(world.clock.absoluteDay)}</span>
        </div>
      </section>

      <div className="home-cols">
        <div className="home-col home-col-main">
          <P2HomeStrip />

          {warnings.length > 0 && (
            <div className="home-warning" role="status">
              <Icon name="warning" size={13} /> {warnings.join(' ')}
            </div>
          )}

          {(bt.canAttempt || full) && (
            <div className="home-guidance">
              <span>
                <strong>破境之机</strong> · {bt.isFinalTrial ? '渡劫·圆满，可引动最后一道天雷。' : full ? '修为已圆满，可推演破境。' : '破境条件已备，可推演破境。'}
              </span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('cultivation')}>
                推演破境
                <Icon name="arrowRight" size={14} />
              </button>
            </div>
          )}

          <div className="home-section-head">
            <span className="home-section-title">今日行事</span>
            <span className="home-section-note">一步一日 · 选了就落下</span>
          </div>

          <div className="home-action-grid" role="group" aria-label="今日行事">
            {quickButton(
              'quick-cultivate',
              'moss',
              <Icon name={quickKind === 'temper' ? 'shield' : 'moon'} size={17} />,
              ACTION_LABELS[quickKind],
              full ? '修为已圆满' : `约可增 ${quickGain} 修为`,
              '7 日',
              () => {
                if (busy || full) return;
                void runCommand({ type: 'startAction', action: quickKind, days: 7 });
              },
              busy || full,
            )}
            {quickButton(
              'quick-journey',
              'terra',
              <Icon name="leaf" size={17} />,
              '尘缘历练',
              '行于山径 · 必遇因果',
              '7 日',
              () => void runCommand({ type: 'startAction', action: 'journey' }),
              busy,
            )}
            {quickButton(
              'quick-rest',
              'water',
              <Icon name="heart" size={17} />,
              '调息静养',
              '回复生命与灵力',
              '7 日',
              () => void runCommand({ type: 'startAction', action: 'rest', days: 7 }),
              restDisabled,
            )}
            {quickButton(
              'quick-explore',
              'blue',
              <Icon name="eye" size={17} />,
              '近处看看',
              '四处走走 · 或得线索',
              '1 日',
              () => void runCommand({ type: 'p2Explore', mode: 'near' }),
              exploreDisabled,
            )}
          </div>
        </div>

        <div className="home-col home-col-side">
          <div className="home-section-head">
            <span className="home-section-title">洞府近事</span>
            <span className="home-section-note">共 {world.history.length} 笔</span>
          </div>
          <div className="home-journal">
            {recent.length === 0 ? (
              <p className="home-journal-empty">命簿还空着。去修炼、历练，都会留下痕迹。</p>
            ) : (
              recent.slice(0, 2).map((entry) => (
                <div className="home-journal-row" key={entry.id}>
                  <span className="home-journal-day">第 {entry.day} 日</span>
                  <span>
                    <b>{entry.title}</b> · {journalSnippet(entry.body)}
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="home-links">
            <button type="button" className="home-link" onClick={() => navigate('worldlog')} data-testid="p2-home-worldlog">
              <Icon name="seal" size={14} /> 天下纪事
            </button>
            <button type="button" className="home-link" onClick={() => navigate('npcs')} data-testid="p2-home-npcs">
              <Icon name="user" size={14} /> 江湖众生
            </button>
            <button type="button" className="home-link" onClick={openJournal}>
              <Icon name="save" size={14} /> 洞府记事
            </button>
            <button type="button" className="home-link" onClick={() => navigate('character')}>
              <Icon name="sparkle" size={14} /> 完整命簿
            </button>
          </div>
        </div>
      </div>

      <span className="visually-hidden" aria-live="polite">
        每日常规约 {quickRate.toFixed(1)} 修为 · 心魔{' '}
        {getHeartDemonBand(player.heartDemon).cultMult === 1
          ? '无碍'
          : `修炼 ×${getHeartDemonBand(player.heartDemon).cultMult.toFixed(2)}`}
      </span>

      {journalOpen && (
        <Modal
          onClose={() => setJournalOpen(false)}
          title="洞府记事"
          subtitle={`共 ${world.history.length} 笔 · 第 ${recent.length ? safeJournalPage + 1 : 0} 页`}
          icon="seal"
          size="sm"
          testId="home-journal-modal"
          footer={
            recent.length > 0 ? (
              <Pager page={safeJournalPage} total={journalPages} onChange={setJournalPage} label="洞府记事" testId="home-journal-pager" />
            ) : undefined
          }
        >
          {journalEntry ? (
            <article className="journal-sheet">
              <p className="journal-sheet-date">
                {formatWorldDate(journalEntry.day)} · 第 {journalEntry.day} 日
              </p>
              <h3 className="journal-sheet-title">{journalEntry.title}</h3>
              <p className="journal-sheet-body">{journalEntry.body}</p>
            </article>
          ) : (
            <p className="empty-note">命簿还空着。去修炼、历练，或只是静坐一日，都会留下痕迹。</p>
          )}
        </Modal>
      )}
    </div>
  );
}

function journalSnippet(body: string): string {
  const line = body.replace(/\s+/g, ' ').trim();
  return line.length > 26 ? `${line.slice(0, 26)}…` : line;
}
