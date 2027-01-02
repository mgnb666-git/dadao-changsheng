import { useSession } from '../../app/session';
import { activeEvents, P2A_REGION_BY_ID, P2A_SUBLOCATION_BY_ID } from '../../engine/p2a';
import { Icon } from './common';

/**
 * P2C home "天下事" strip. Keeps the P2A location/event information and the
 * `p2-home-*` test hooks, but collapses the old multi-card summary into the
 * single-line event strip from the approved mock.
 */
export function P2HomeStrip() {
  const world = useSession((s) => s.world);
  const navigate = useSession((s) => s.navigate);
  if (!world?.p2a) return null;
  const state = world.p2a;
  const sub = P2A_SUBLOCATION_BY_ID[state.location.sublocationId];
  const region = P2A_REGION_BY_ID[state.location.regionId];
  if (!sub || !region) return null;
  const events = activeEvents(state);
  const nearby = events.filter((event) => event.regionId === region.id);
  const lead = nearby[0];
  const remaining = lead ? Math.max(0, lead.endDay - world.clock.absoluteDay) : 0;
  return (
    <section className="event-strip p2-home-strip" data-testid="p2-home-strip" aria-label="玄洲近况">
      <span className="event-mark" aria-hidden="true">
        <Icon name={lead ? 'sparkle' : 'leaf'} size={14} />
      </span>
      <div className="event-text">
        <b>{lead ? lead.title : `${region.name} · ${sub.name}`}</b>
        <span>
          <span className="p2-home-location" data-testid="p2-home-location">
            {region.name} · {sub.name}
          </span>
          {lead
            ? ` · 余 ${remaining} 日${nearby.length > 1 ? ` · 等 ${nearby.length} 桩` : ''}`
            : ' · 此地暂无天下事'}
        </span>
      </div>
      <button type="button" className="event-go" onClick={() => navigate('map')} data-testid="p2-home-map">
        去舆图 <Icon name="arrowRight" size={12} />
      </button>
    </section>
  );
}
