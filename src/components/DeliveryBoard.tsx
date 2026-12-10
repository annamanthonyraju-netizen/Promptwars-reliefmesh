import { SUPPLY_LABELS } from '../types';
import type { ProposedDelivery } from '../agents/types';

export interface UnmetRow {
  communityName: string;
  supplyType: string;
  detail: string;
}

interface Props {
  deliveries: ProposedDelivery[];
  unmet: UnmetRow[];
  approved: Set<string>;
  onApprove: (id: string) => void;
  onDismiss: (id: string) => void;
  dismissed: Set<string>;
}

export default function DeliveryBoard({
  deliveries,
  unmet,
  approved,
  onApprove,
  onDismiss,
  dismissed,
}: Props) {
  return (
    <section aria-labelledby="deliveries-heading" className="panel">
      <h2 id="deliveries-heading">Proposed deliveries</h2>
      <p className="panel-note">
        Nothing is dispatched automatically. A human operator must approve each proposal.
      </p>

      {deliveries.length === 0 && (
        <p className="empty-state" role="status">
          No deliveries could be proposed under current conditions. See unmet demand below.
        </p>
      )}

      <ul className="delivery-list">
        {deliveries.map((d) => {
          const isApproved = approved.has(d.id);
          const isDismissed = dismissed.has(d.id);
          const status = isApproved ? 'approved' : isDismissed ? 'dismissed' : 'proposed';
          return (
            <li key={d.id} className={`delivery-card status-${status}`}>
              <div className="delivery-head">
                <strong>{d.communityName}</strong>
                <span className={`chip chip-${d.risk}`}>{d.risk} risk</span>
                <span className={`chip chip-status-${status}`}>
                  {status === 'approved' ? 'Approved' : status === 'dismissed' ? 'Dismissed' : 'Proposed'}
                </span>
              </div>
              <p className="delivery-route">
                {d.depotName} → {d.communityName} · {d.vehicleName} ({Math.round(d.totalWeightKg)}/
                {d.capacityKg} kg) · {d.routeLabel}, {d.distanceKm} km
              </p>
              <ul className="delivery-items">
                {d.items.map((i) => (
                  <li key={i.supplyType}>
                    {i.qty}× {SUPPLY_LABELS[i.supplyType]}
                  </li>
                ))}
              </ul>
              <details className="delivery-why">
                <summary>Why this proposal?</summary>
                <p>{d.explanation}</p>
              </details>
              {!isApproved && !isDismissed && (
                <div className="delivery-actions">
                  <button
                    type="button"
                    className="btn btn-approve"
                    onClick={() => onApprove(d.id)}
                    aria-label={`Approve delivery to ${d.communityName}`}
                  >
                    Approve delivery
                  </button>
                  <button
                    type="button"
                    className="btn btn-dismiss"
                    onClick={() => onDismiss(d.id)}
                    aria-label={`Dismiss delivery to ${d.communityName}`}
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {unmet.length > 0 && (
        <div className="unmet">
          <h3>Unmet demand</h3>
          <ul>
            {unmet.map((u, i) => (
              <li key={i}>
                <strong>{u.communityName}</strong> — {u.supplyType}: {u.detail}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
