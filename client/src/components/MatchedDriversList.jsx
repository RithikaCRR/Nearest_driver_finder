import React from 'react';

const VEHICLE_LABELS = {
  bike: 'Bike',
  auto: 'Auto',
  cab: 'Cab',
};

export default function MatchedDriversList({ matches, onToggleAvailability }) {
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <h2>Matched Nearest Drivers</h2>
      {!matches?.length ? (
        <p className="driver-meta">No matching drivers found for the current filters.</p>
      ) : (
        <div className="driver-list">
          {matches.map((entry, idx) => {
            const { driver, distance } = entry;
            const etaMinutes = Math.max(1, Math.round((distance / 24) * 60));
            return (
              <div className="driver-item" key={driver.id}>
                <div>
                  <div className="driver-title">
                    #{idx + 1} {driver.name}{' '}
                    <span className="driver-meta">
                      ({driver.id} • {VEHICLE_LABELS[driver.vehicleType] ?? driver.vehicleType} • ★{driver.rating})
                    </span>
                  </div>
                  <div className="driver-meta">
                    Location: ({driver.x.toFixed(2)}, {driver.y.toFixed(2)}) •{' '}
                    {driver.available ? 'Available' : 'Busy'}
                  </div>
                </div>

                <div className="driver-actions">
                  <div className="driver-title">{distance.toFixed(2)} km</div>
                  <div className="driver-meta">~{etaMinutes} min ETA</div>
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() => onToggleAvailability(driver.id, !driver.available)}
                  >
                    {driver.available ? 'Set Busy' : 'Set Available'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
