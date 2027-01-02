import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSession } from '../../app/session';
import { P2A_REGIONS, P2A_ROUTES, P2A_SUBLOCATIONS } from '../../content/p2a';
import {
  activeEvents,
  P2A_REGION_BY_ID,
  P2A_ROUTE_BY_ID,
  P2A_SUBLOCATION_BY_ID,
} from '../../engine/p2a';
import type { P2ARegionDef, P2ARouteDef, P2ASublocationDef, P2AState } from '../../engine/p2a';
import { Icon, Modal, Pager } from '../components/common';

type MapSelection = { kind: 'sub'; subId: string } | { kind: 'region'; regionId: string } | null;

const IMG_W = 1152;
const IMG_H = 2048;
const ROUTES_PER_PAGE = 4;

/**
 * 13 域在无字底图上的中心（百分比坐标，按标注图像素位置量取）。
 * 7 个可玩域与 P2A_REGIONS 对应；另外 6 个只显示淡墨名字。
 */
const REGION_ANCHORS: Record<string, { x: number; y: number }> = {
  taiqing: { x: 43.5, y: 10.4 },
  xumi: { x: 73.3, y: 10.0 },
  taicang: { x: 16.4, y: 23.0 },
  jiuyou: { x: 55.1, y: 21.8 },
  wanyao: { x: 79.6, y: 30.7 },
  zangxian: { x: 18.5, y: 34.9 },
  xuehe: { x: 16.9, y: 44.7 },
  tianshu: { x: 58.3, y: 43.5 },
  daliang: { x: 38.2, y: 56.3 },
  xiaoyingzhou: { x: 81.8, y: 61.8 },
  qixia: { x: 23.3, y: 75.0 },
  yunmeng: { x: 48.0, y: 80.5 },
  guixu: { x: 78.6, y: 72.7 },
};

const LOCKED_DOMAINS: { id: string; name: string }[] = [
  { id: 'jiuyou', name: '九幽禁地' },
  { id: 'wanyao', name: '万妖岭' },
  { id: 'zangxian', name: '葬仙古原' },
  { id: 'guixu', name: '归墟海' },
  { id: 'xiaoyingzhou', name: '小瀛洲' },
  { id: 'yunmeng', name: '云梦泽' },
];

/**
 * 16 个子地点相对所属域锚点的偏移（百分比）。选中的域会把子地点标签
 * 环绕在纸牌附近；数值经过 360/390 两档实测，避免互相压住或出框。
 */
const SUB_OFFSETS: Record<string, { dx: number; dy: number }> = {
  xiaxia_qingshi: { dx: -14, dy: -3 },
  qixia_lingyan: { dx: 2, dy: -17 },
  xiaxia_gudu: { dx: 15, dy: -2 },
  daliang_outer: { dx: -17, dy: 3 },
  daliang_inner: { dx: 4, dy: -12 },
  tianshu_shen: { dx: -20, dy: -4 },
  tianshu_old: { dx: 2, dy: -15 },
  tianshu_baifang: { dx: 14, dy: 1 },
  taiqing_outer: { dx: -17, dy: 1.5 },
  taiqing_wendao: { dx: 14, dy: 1.5 },
  xumi_outer: { dx: -16, dy: 2 },
  xumi_lianchi: { dx: 8, dy: 13 },
  xuehe_xixi: { dx: -5, dy: 13 },
  xuehe_kuang: { dx: 15, dy: 3 },
  taicang_chu: { dx: -8, dy: -13 },
  taicang_kuanggu: { dx: 14, dy: 4 },
};

function subAnchor(subId: string): { x: number; y: number } | null {
  const sub = P2A_SUBLOCATION_BY_ID[subId];
  if (!sub) return null;
  const region = REGION_ANCHORS[sub.regionId];
  if (!region) return null;
  const off = SUB_OFFSETS[sub.id] ?? { dx: 0, dy: 6 };
  return { x: region.x + off.dx, y: region.y + off.dy };
}

function regionQi(state: P2AState, region: P2ARegionDef): number {
  return state.regionStates?.[region.id]?.qi ?? region.qiLevel;
}

function regionDanger(state: P2AState, region: P2ARegionDef): number {
  return state.regionStates?.[region.id]?.danger ?? region.danger;
}

function regionControl(state: P2AState, region: P2ARegionDef): string {
  return state.regionStates?.[region.id]?.control ?? region.control;
}

function statusWord(status: string): string {
  if (status === 'blocked') return '阻断';
  if (status === 'risky') return '险道';
  return '畅通';
}

/**
 * P2C 玄洲舆图：用户提供的无字水墨底图 + 原生 13 域标注 + 底部地点卡片。
 * - 7 个可玩域是加深墨字按钮（无框）；6 个未开放域只有淡墨名字，不参与点击。
 * - 地图按 9:16 完整呈现；卡片打开时自动上移聚焦选中域，关闭即回全图。
 * - 行路、跨域出发、同域步行与探索仍走原有 P2A 指令，逻辑不变。
 */
export function MapPage() {
  const world = useSession((s) => s.world);
  const busy = useSession((s) => s.busy);
  const runCommand = useSession((s) => s.runCommand);

  const state = world?.p2a ?? null;
  const fallbackSub = P2A_SUBLOCATIONS[0];
  const currentSub = (state && P2A_SUBLOCATION_BY_ID[state.location.sublocationId]) || fallbackSub;
  const currentRegion =
    (state && P2A_REGION_BY_ID[state.location.regionId]) || P2A_REGION_BY_ID[currentSub.regionId] || P2A_REGIONS[0];
  const currentSubId = currentSub.id;
  const currentRegionId = currentRegion.id;
  const day = world?.clock.absoluteDay ?? 0;

  const [selection, setSelection] = useState<MapSelection>(() => (state ? { kind: 'sub', subId: currentSubId } : null));
  const [routesOpen, setRoutesOpen] = useState(false);
  const [routeDetailId, setRouteDetailId] = useState<string | null>(null);
  const [routePage, setRoutePage] = useState(0);
  const [layout, setLayout] = useState({ w: 374, h: 700, cover: 0 });
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // 走到新地方后，收起旧选择、关闭行路，回到当前所在的地点卡片。
  useEffect(() => {
    if (!state) return;
    setSelection({ kind: 'sub', subId: currentSubId });
    setRoutesOpen(false);
    setRouteDetailId(null);
    setRoutePage(0);
  }, [currentSubId, currentRegionId]);

  // 量出地图区域与卡片实际占位：卡片压在图上时，用覆盖高度做上移聚焦。
  useEffect(() => {
    const measure = () => {
      const stage = stageRef.current;
      if (!stage) return;
      const sr = stage.getBoundingClientRect();
      const card = cardRef.current;
      let cover = 0;
      if (card) {
        const cr = card.getBoundingClientRect();
        const overlapsX = cr.left < sr.right - 2 && cr.right > sr.left + 2;
        if (overlapsX) cover = Math.max(0, Math.min(sr.height, sr.bottom - cr.top));
      }
      const next = { w: Math.round(sr.width), h: Math.round(sr.height), cover: Math.round(cover) };
      setLayout((prev) => (prev.w === next.w && prev.h === next.h && prev.cover === next.cover ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    const stage = stageRef.current;
    const card = cardRef.current;
    if (stage) ro.observe(stage);
    if (card) ro.observe(card);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [selection]);

  const events = useMemo(() => (state ? activeEvents(state) : []), [state]);
  const liveNpcs = useMemo(() => (state ? Object.values(state.npcs ?? {}).filter((npc) => npc.alive) : []), [state]);

  if (!world || !state) {
    return (
      <div className="page p2-map-page p2c-map-page" data-testid="p2-map-page">
        <div className="map-empty">
          <p className="map-empty-kicker">天下 · 舆图</p>
          <h1>舆图未展</h1>
          <p>世界数据尚未初始化。回到洞府或刷新页面后再来展卷。</p>
        </div>
      </div>
    );
  }

  const blocked =
    busy ||
    Boolean(world.pendingDecision) ||
    Boolean(world.currentAction) ||
    Boolean(world.ending) ||
    Boolean(state.activeCombat);

  // ---------- map geometry & camera ----------
  const w = layout.w || 374;
  const h = layout.h || 700;
  const scale = Math.min(w / IMG_W, h / IMG_H);
  const mapW = IMG_W * scale;
  const mapH = IMG_H * scale;
  const baseX = (w - mapW) / 2;
  const baseY = (h - mapH) / 2;
  const visibleBottom = Math.max(0, h - layout.cover);
  const selectedRegionId =
    selection?.kind === 'sub'
      ? P2A_SUBLOCATION_BY_ID[selection.subId]?.regionId ?? null
      : selection?.kind === 'region'
        ? selection.regionId
        : null;
  const focusAnchor = selectedRegionId ? REGION_ANCHORS[selectedRegionId] : null;
  let shiftY = 0;
  if (layout.cover > 0 && focusAnchor) {
    const focusY = baseY + (focusAnchor.y / 100) * mapH;
    const desiredY = visibleBottom - 92;
    shiftY = Math.min(0, desiredY - focusY);
    const minShift = visibleBottom - (baseY + mapH);
    shiftY = Math.max(Math.min(0, minShift), shiftY);
    shiftY = Math.min(0, shiftY);
  }

  const stageY = (pct: number) => baseY + (pct / 100) * mapH + shiftY;
  const stageX = (pct: number) => baseX + (pct / 100) * mapW;
  const playableVisible = (a: { x: number; y: number }) => {
    const y = stageY(a.y);
    return y - 40 >= 2 && y + 40 <= visibleBottom - 2;
  };
  const lockedVisible = (a: { x: number; y: number }) => {
    const y = stageY(a.y);
    return y - 30 >= 2 && y + 30 <= visibleBottom - 2;
  };
  const subVisible = (a: { x: number; y: number }) => {
    const y = stageY(a.y);
    const x = stageX(a.x);
    return y - 24 >= 2 && y + 24 <= visibleBottom - 2 && x - 24 >= 2 && x + 24 <= w - 2;
  };

  // ---------- route helpers ----------
  const routeInfo = (route: P2ARouteDef) => {
    const routeState = state.routeStates?.[route.id];
    const status = routeState?.status ?? 'open';
    const dangerModifier = routeState?.dangerModifier ?? route.dangerModifier ?? 0;
    const from = P2A_SUBLOCATION_BY_ID[route.fromSublocationId];
    const to = P2A_SUBLOCATION_BY_ID[route.toSublocationId];
    const atFrom = currentSubId === route.fromSublocationId;
    const atTo = currentSubId === route.toSublocationId;
    const destination = atFrom ? to : atTo ? from : null;
    const start = atFrom ? from : atTo ? to : null;
    const fromRegion = from ? P2A_REGION_BY_ID[from.regionId] : undefined;
    const toRegion = to ? P2A_REGION_BY_ID[to.regionId] : undefined;
    const index = P2A_ROUTES.findIndex((item) => item.id === route.id) + 1;
    return {
      route,
      from,
      to,
      fromRegion,
      toRegion,
      status,
      dangerModifier,
      atFrom,
      atTo,
      atEndpoint: atFrom || atTo,
      destination,
      start,
      index,
    };
  };

  const goHere = () => {
    setSelection({ kind: 'sub', subId: currentSubId });
  };

  const openRegion = (regionId: string) => {
    setSelection({ kind: 'region', regionId });
  };

  const selectSub = (subId: string) => {
    setSelection({ kind: 'sub', subId });
  };

  const closeCard = () => {
    setSelection(null);
  };

  const openRoutes = () => {
    setRoutePage(0);
    setRouteDetailId(null);
    setRoutesOpen(true);
  };

  const closeRoutes = () => {
    setRoutesOpen(false);
    setRouteDetailId(null);
  };

  // ---------- card content ----------
  let card: ReactNode = null;
  if (selection?.kind === 'sub') {
    const sub = P2A_SUBLOCATION_BY_ID[selection.subId];
    const region = sub ? P2A_REGION_BY_ID[sub.regionId] : null;
    if (sub && region) {
      const isCurrent = sub.id === currentSubId;
      const sameRegion = sub.regionId === currentRegionId;
      const subsHere = P2A_SUBLOCATIONS.filter((item) => item.regionId === region.id);
      const npcsHere = liveNpcs.filter((npc) => npc.sublocationId === sub.id);
      const eventsHere = events.filter((event) => event.sublocationId === sub.id);
      let factsLine = '';
      if (npcsHere.length || eventsHere.length) {
        factsLine = `人物 ${npcsHere.length} · 天下事 ${eventsHere.length}`;
      } else {
        factsLine = '此地暂无人踪，也无天下事';
      }
      let actions: ReactNode;
      if (isCurrent) {
        actions = (
          <>
            <button
              type="button"
              className="map-btn-primary"
              data-testid="p2-explore-near"
              disabled={blocked}
              onClick={() => void runCommand({ type: 'p2Explore', mode: 'near' })}
            >
              <Icon name="eye" size={15} /> 近处看看 · 1 日
            </button>
            <button
              type="button"
              className="map-btn-secondary"
              data-testid="p2-explore-deep"
              disabled={blocked}
              onClick={() => void runCommand({ type: 'p2Explore', mode: 'deep' })}
            >
              <Icon name="sparkle" size={14} /> 深入探查 · 3 日
            </button>
          </>
        );
      } else if (sameRegion) {
        actions = (
          <>
            <button
              type="button"
              className="map-btn-primary"
              data-testid={`p2-go-${sub.id}`}
              disabled={blocked}
              onClick={() => void runCommand({ type: 'p2LocalMove', toSublocationId: sub.id })}
            >
              <Icon name="arrowRight" size={15} /> 前往{sub.shortName} · 1 日
            </button>
            <button type="button" className="map-btn-secondary" onClick={goHere}>
              <Icon name="home" size={14} /> 回到此刻
            </button>
          </>
        );
      } else {
        actions = (
          <>
            <button type="button" className="map-btn-primary" onClick={openRoutes}>
              <Icon name="arrowRight" size={15} /> 查看行路
            </button>
            <button type="button" className="map-btn-secondary" onClick={goHere}>
              <Icon name="home" size={14} /> 回到此刻
            </button>
          </>
        );
      }
      card = (
        <div className="map-card" role="region" aria-label={`${sub.name}地点详情`} data-testid="p2-map-sheet">
          <div className="map-card-grip" aria-hidden="true" />
          <div className="map-card-kicker">
            <span>
              {region.name} · 灵气 {regionQi(state, region)} · 危险 {regionDanger(state, region)}
            </span>
            <span>
              第 {day} 日 · {currentSub.shortName}
            </span>
          </div>
          <div className="map-card-title-row">
            <h2 className="map-card-title">{sub.name}</h2>
            <div className="map-card-tools">
              <button
                type="button"
                className="map-card-tool"
                data-testid="p2-map-tab-routes"
                onClick={openRoutes}
                title="查看八条跨域路线"
              >
                <Icon name="arrowRight" size={13} /> 行路
              </button>
              <button
                type="button"
                className="map-card-tool map-card-close"
                data-testid="p2-map-close"
                aria-label="收起地点详情"
                onClick={closeCard}
              >
                <Icon name="close" size={17} />
              </button>
            </div>
          </div>
          <div className="map-card-pills" role="group" aria-label={`${region.name}域内地点`}>
            {subsHere.map((item) => {
              const itemCurrent = item.id === currentSubId;
              const itemSelected = item.id === sub.id;
              if (itemCurrent) {
                return (
                  <span key={item.id} className={`map-pill is-current ${itemSelected ? 'is-selected' : ''}`}>
                    {item.shortName}
                    <em>此刻</em>
                  </span>
                );
              }
              if (sameRegion) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`map-pill ${itemSelected ? 'is-selected' : ''}`}
                    data-testid={`p2-move-${item.id}`}
                    disabled={blocked}
                    title={`步行前往${item.name}，1 日`}
                    onClick={() => void runCommand({ type: 'p2LocalMove', toSublocationId: item.id })}
                  >
                    {item.shortName}
                    <em>1 日</em>
                  </button>
                );
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`map-pill ${itemSelected ? 'is-selected' : ''}`}
                  data-testid={`p2-sub-link-${item.id}`}
                  onClick={() => selectSub(item.id)}
                  title={`查看${item.name}`}
                >
                  {item.shortName}
                </button>
              );
            })}
          </div>
          <p className="map-card-facts">{factsLine}</p>
          <p className="map-card-desc">{sub.description}</p>
          <div className="map-card-actions">{actions}</div>
        </div>
      );
    }
  } else if (selection?.kind === 'region') {
    const region = P2A_REGION_BY_ID[selection.regionId];
    if (region) {
      const subsHere = P2A_SUBLOCATIONS.filter((item) => item.regionId === region.id);
      const isCurrentRegion = region.id === currentRegionId;
      card = (
        <div className="map-card" role="region" aria-label={`${region.name}区域详情`} data-testid="p2-map-sheet">
          <div className="map-card-grip" aria-hidden="true" />
          <div className="map-card-kicker">
            <span>
              {region.name} · {region.layer} 层 · 灵气 {regionQi(state, region)} · 危险 {regionDanger(state, region)}
            </span>
            <span>
              第 {day} 日 · {currentSub.shortName}
            </span>
          </div>
          <div className="map-card-title-row">
            <h2 className="map-card-title">{region.name}</h2>
            <div className="map-card-tools">
              <button
                type="button"
                className="map-card-tool"
                data-testid="p2-map-tab-routes"
                onClick={openRoutes}
                title="查看八条跨域路线"
              >
                <Icon name="arrowRight" size={13} /> 行路
              </button>
              <button
                type="button"
                className="map-card-tool map-card-close"
                data-testid="p2-map-close"
                aria-label="收起地点详情"
                onClick={closeCard}
              >
                <Icon name="close" size={17} />
              </button>
            </div>
          </div>
          <div className="map-card-pills" role="group" aria-label={`${region.name}域内地点`}>
            {subsHere.map((item) => {
              const itemCurrent = item.id === currentSubId;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`map-pill ${itemCurrent ? 'is-current' : ''}`}
                  data-testid={`p2-sub-link-${item.id}`}
                  onClick={() => selectSub(item.id)}
                  title={`查看${item.name}的详情`}
                >
                  {item.shortName}
                  {itemCurrent && <em>此刻</em>}
                </button>
              );
            })}
          </div>
          <p className="map-card-facts">
            势力：{regionControl(state, region)} · 物产：{region.resources.slice(0, 3).join('、')}
          </p>
          <p className="map-card-desc">{region.description}</p>
          <div className="map-card-actions">
            {isCurrentRegion ? (
              <button type="button" className="map-btn-primary" onClick={goHere}>
                <Icon name="home" size={15} /> 回到此刻 · {currentSub.shortName}
              </button>
            ) : (
              <>
                <button type="button" className="map-btn-primary" onClick={openRoutes}>
                  <Icon name="arrowRight" size={15} /> 查看行路
                </button>
                <button type="button" className="map-btn-secondary" onClick={goHere}>
                  <Icon name="home" size={14} /> 回到此刻
                </button>
              </>
            )}
          </div>
        </div>
      );
    }
  }

  // ---------- routes modal ----------
  const totalRoutePages = Math.max(1, Math.ceil(P2A_ROUTES.length / ROUTES_PER_PAGE));
  const safeRoutePage = Math.min(routePage, totalRoutePages - 1);
  const routeDetail = routeDetailId ? P2A_ROUTE_BY_ID[routeDetailId] : null;
  const routeInfoDetail = routeDetail ? routeInfo(routeDetail) : null;

  const routesList = (
    <div className="map-routes">
      <div className="map-routes-list" aria-label="玄洲八条跨域路线">
        {P2A_ROUTES.slice(safeRoutePage * ROUTES_PER_PAGE, safeRoutePage * ROUTES_PER_PAGE + ROUTES_PER_PAGE).map((route) => {
          const info = routeInfo(route);
          return (
            <button
              key={route.id}
              type="button"
              className={`map-route-row ${info.status === 'blocked' ? 'is-blocked' : ''} ${
                info.status === 'risky' || info.dangerModifier >= 2 ? 'is-risky' : ''
              }`}
              data-testid={`p2-route-${route.id}`}
              onClick={() => setRouteDetailId(route.id)}
              title={`${route.name}：${info.from?.shortName ?? ''} ⇄ ${info.to?.shortName ?? ''}，全程 ${route.days} 日，${statusWord(info.status)}`}
            >
              <span className="map-route-no" aria-hidden="true">
                {info.index}
              </span>
              <span className="map-route-main">
                <strong>{route.name}</strong>
                <small>
                  {info.from?.shortName ?? '—'} ⇄ {info.to?.shortName ?? '—'} · {route.days} 日 · {statusWord(info.status)}
                </small>
              </span>
              <span className="map-route-side" aria-hidden="true">
                <b>{route.days} 日</b>
                <i>{statusWord(info.status)}</i>
              </span>
            </button>
          );
        })}
      </div>
      <Pager
        page={safeRoutePage}
        total={totalRoutePages}
        onChange={(next) => setRoutePage(Math.max(0, Math.min(totalRoutePages - 1, next)))}
        label="行路分页"
        testId="p2-map-routes-pager"
      />
    </div>
  );

  let routesDetail: ReactNode = null;
  if (routeDetail && routeInfoDetail) {
    const info = routeInfoDetail;
    const blockedRoute = info.status === 'blocked';
    const risky = !blockedRoute && (info.dangerModifier >= 2 || info.status === 'risky');
    const walkableEndpoints: P2ASublocationDef[] = [];
    if (!info.atEndpoint) {
      for (const endpointId of [routeDetail.fromSublocationId, routeDetail.toSublocationId]) {
        const endpoint = P2A_SUBLOCATION_BY_ID[endpointId];
        if (!endpoint) continue;
        if (endpoint.regionId !== currentRegionId) continue;
        if (endpoint.id === currentSubId) continue;
        walkableEndpoints.push(endpoint);
      }
    }
    routesDetail = (
      <div className="map-route-detail">
        <p className="map-route-desc">{routeDetail.description}</p>
        <div className="map-route-facts">
          <span className="map-route-fact">
            <i>全程</i>
            <b>{routeDetail.days} 日</b>
          </span>
          <span className="map-route-fact">
            <i>危险修正</i>
            <b>+{info.dangerModifier}</b>
          </span>
          <span className="map-route-fact">
            <i>路况</i>
            <b>{statusWord(info.status)}</b>
          </span>
        </div>
        <p className="map-route-endpoints">
          <span>两端</span> {info.from?.shortName ?? '—'}（{info.fromRegion?.name ?? '—'}） ⇄ {info.to?.shortName ?? '—'}（
          {info.toRegion?.name ?? '—'}）
        </p>
        {blockedRoute && (
          <p className="map-route-warn">
            <Icon name="warning" size={13} /> 此路暂被阻断，须待路况转好再行。
          </p>
        )}
        {risky && (
          <p className="map-route-warn">
            <Icon name="warning" size={13} /> 凶险：此路可能遭遇强敌，出发前请备好回春丹并量力而行。
          </p>
        )}
        {info.atEndpoint && info.destination ? (
          <p className="map-route-note">
            自{info.start?.shortName ?? '此地'}启程，{routeDetail.days} 日后抵达{info.destination.name}
            {blockedRoute ? '。此路目下阻断。' : '。'}
          </p>
        ) : (
          <p className="map-route-note">
            {info.from?.shortName ?? '起点'} ⇄ {info.to?.shortName ?? '终点'}；当前不在这条路线的端点。
            {walkableEndpoints.length > 0
              ? `可先步行至 ${walkableEndpoints.map((item) => item.shortName).join('、')}。`
              : '需先回到端点所在地，或另择一条能抵达端点的路线。'}
          </p>
        )}
        <div className="map-route-actions">
          <button
            type="button"
            className="map-btn-secondary"
            data-testid="p2-map-back"
            onClick={() => setRouteDetailId(null)}
          >
            <Icon name="arrowLeft" size={14} /> 返回行路
          </button>
          {info.atEndpoint && info.destination ? (
            <button
              type="button"
              className="map-btn-primary"
              data-testid={`p2-travel-${routeDetail.id}`}
              disabled={blocked || blockedRoute}
              onClick={() => void runCommand({ type: 'p2Travel', routeId: routeDetail.id })}
            >
              <Icon name="arrowRight" size={15} /> 出发前往{info.destination.shortName} · {routeDetail.days} 日
            </button>
          ) : (
            walkableEndpoints.map((endpoint) => (
              <button
                key={endpoint.id}
                type="button"
                className="map-btn-primary"
                data-testid={`p2-move-route-endpoint-${endpoint.id}`}
                disabled={blocked}
                onClick={() => void runCommand({ type: 'p2LocalMove', toSublocationId: endpoint.id })}
              >
                <Icon name="arrowRight" size={15} /> 步行前往{endpoint.shortName} · 1 日
              </button>
            ))
          )}
        </div>
      </div>
    );
  }

  const currentAnchor = subAnchor(currentSubId);
  return (
    <div className={`page p2-map-page p2c-map-page ${selection ? 'has-card' : ''}`} data-testid="p2-map-page">
      <div className="map-topbar">
        <span className="map-title">
          <span className="map-title-seal" aria-hidden="true">
            图
          </span>
          <span className="map-title-text">
            <b>玄洲舆图</b>
            <em>七域可往 · 六域未启</em>
          </span>
        </span>
        <button
          type="button"
          className="map-here"
          onClick={goHere}
          data-testid="p2-map-here"
          title={`回到此刻所在：${currentRegion.name} ${currentSub.name}`}
        >
          <span className="map-here-day">第 {day} 日 · 此刻</span>
          <span className="map-here-loc" data-testid="p2-current-location">
            {currentRegion.name} · {currentSub.name}
          </span>
        </button>
      </div>

      <div className="map-body">
        <div className="p2-map-stage" ref={stageRef}>
        <div
          className="map-canvas"
          style={{
            left: `${baseX}px`,
            top: `${baseY}px`,
            width: `${mapW}px`,
            height: `${mapH}px`,
            transform: `translate3d(0, ${shiftY}px, 0)`,
          }}
        >
          <img
            className="map-art"
            src={`${import.meta.env.BASE_URL}maps/xuanzhou-map.jpg`}
            alt="玄洲大陆舆图"
            draggable={false}
          />

          {P2A_REGIONS.map((region) => {
            const anchor = REGION_ANCHORS[region.id];
            if (!anchor) return null;
            const visible = playableVisible(anchor);
            const selected = selectedRegionId === region.id;
            const current = currentRegionId === region.id;
            return (
              <button
                key={region.id}
                type="button"
                className={`map-plaque ${visible ? '' : 'is-hidden'} ${selected ? 'is-selected' : ''} ${
                  current ? 'is-current' : ''
                }`}
                style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
                onClick={() => openRegion(region.id)}
                title={`${region.name} · 可前往`}
                aria-label={`${region.name}，可前往`}
                aria-pressed={selected}
                data-testid={`p2-region-${region.id}`}
                tabIndex={visible ? 0 : -1}
              >
                <span className="map-plaque-paper">{region.name}</span>
              </button>
            );
          })}

          {LOCKED_DOMAINS.map((domain) => {
            const anchor = REGION_ANCHORS[domain.id];
            if (!anchor) return null;
            const visible = lockedVisible(anchor);
            return (
              <span
                key={domain.id}
                className={`map-locked ${visible ? '' : 'is-hidden'}`}
                style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
                title={`${domain.name}（尚未开放）`}
              >
                {domain.name}
              </span>
            );
          })}

          {!selection && currentAnchor && (
            <div className="map-pin" style={{ left: `${currentAnchor.x}%`, top: `${currentAnchor.y}%` }} aria-hidden="true">
              <i />
              <span>此刻</span>
            </div>
          )}

          {selectedRegionId && (
            <div className="map-subs" role="group" aria-label={`${P2A_REGION_BY_ID[selectedRegionId]?.name ?? '当前域'}域内地点`}>
              {P2A_SUBLOCATIONS.filter((item) => item.regionId === selectedRegionId).map((item) => {
                const anchor = subAnchor(item.id);
                if (!anchor) return null;
                const visible = subVisible(anchor);
                const isCurrent = item.id === currentSubId;
                const isSelected = selection?.kind === 'sub' && selection.subId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`map-sub ${visible ? '' : 'is-hidden'} ${isCurrent ? 'is-current' : ''} ${
                      isSelected ? 'is-selected' : ''
                    }`}
                    style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
                    onClick={() => selectSub(item.id)}
                    data-testid={`p2-map-sub-${item.id}`}
                    tabIndex={visible ? 0 : -1}
                    title={isCurrent ? `${item.name}（此刻所在）` : `查看${item.name}`}
                  >
                    <span className="map-sub-pill">
                      <i aria-hidden="true" />
                      {item.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!selection && <div className="map-hint">点选地名 · 展开地点详情</div>}
      </div>

      {selection && card && (
        <div className="p2-map-card-wrap" ref={cardRef}>
          {card}
        </div>
      )}
      </div>

      {routesOpen && (
        <Modal
          onClose={closeRoutes}
          title={routeDetail ? routeDetail.name : '行路'}
          subtitle={
            routeInfoDetail ? `玄洲八线 · 第 ${routeInfoDetail.index} 线` : '玄洲八线 · 跨域须沿路线启程'
          }
          icon="leaf"
          size="sm"
          testId="p2-map-routes-modal"
          panelClassName="map-routes-modal"
        >
          {routeDetail ? routesDetail : routesList}
        </Modal>
      )}
    </div>
  );
}
