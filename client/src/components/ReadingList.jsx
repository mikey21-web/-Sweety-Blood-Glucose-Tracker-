import { formatGlucose, glucoseTone } from '../utils.js';

export default function ReadingList({ readings, loading, editingId, onEdit, onDelete, unit, target }) {
  return (
    <div className="reading-list">
      <h3>Readings for this day</h3>

      {loading && <p className="muted">Loading readings…</p>}

      {!loading && readings.length === 0 && (
        <div className="empty">
          <p>Nothing logged for this day yet.</p>
          <p className="muted">
            Pick a slot above, enter your glucose value and press “Add reading”. Four slots are
            available: morning, after breakfast, after lunch and after dinner.
          </p>
        </div>
      )}

      {!loading && readings.length > 0 && (
        <ul>
          {readings.map((reading) => (
            <li
              key={reading.id}
              className={editingId === reading.id ? 'reading-item editing' : 'reading-item'}
            >
              <div className="reading-main">
                <div>
                  <span className="slot-name">{reading.slotLabel}</span>
                  <span className={`reading-value tone-${glucoseTone(reading.value, target)}`}>
                    {formatGlucose(reading.value, unit)}
                  </span>
                </div>
                {reading.notes && <p className="reading-notes">{reading.notes}</p>}
              </div>
              <div className="row-actions">
                <button type="button" className="btn small" onClick={() => onEdit(reading)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="btn small danger"
                  onClick={() => onDelete(reading)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
