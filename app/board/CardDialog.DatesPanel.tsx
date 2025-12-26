import type { DateType } from "./DateDialog";
import type { CardDateEntry, CardDateRangeEntry, CardDates } from "./date-model";
import { formatIsoDate } from "./date-model";

const DATE_TYPE_LABELS: Record<DateType, string> = {
  due: "Échéance",
  milestone: "Jalon",
  scheduled: "Planifié",
  range: "Période",
};

function renderSingleEntry(entry: CardDateEntry) {
  return [
    entry.label ? `${entry.label} · ` : "",
    formatIsoDate(entry.date),
    entry.time ? ` · ${entry.time}` : "",
  ].join("");
}

function renderRangeEntry(entry: CardDateRangeEntry) {
  return [
    entry.label ? `${entry.label} · ` : "",
    `${formatIsoDate(entry.from)} → ${formatIsoDate(entry.to)}`,
  ].join("");
}

type DatesPanelProps = {
  dates: CardDates;
  disabled: boolean;
  onAdd: (type: DateType) => void;
  onEdit: (type: DateType, index?: number) => void;
  onDelete: (type: DateType, index?: number) => void;
};

export function DatesPanel({ dates, disabled, onAdd, onEdit, onDelete }: DatesPanelProps) {
  return (
    <section className="rounded border bg-muted/20 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Dates
          </h3>
          <p className="text-xs text-muted-foreground">
            Frontmatter global de la card
          </p>
        </div>
        <button
          type="button"
          className="rounded border bg-background px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-muted"
          onClick={() => onAdd("due")}
          disabled={disabled}
        >
          Ajouter
        </button>
      </div>

      <div className="mt-4 space-y-4 text-sm">
        <div className="rounded border bg-background/70 px-3 py-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              {DATE_TYPE_LABELS.due}
            </p>
            <div className="flex items-center gap-2">
              {dates.due && (
                <button
                  type="button"
                  className="text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => onEdit("due")}
                  disabled={disabled}
                >
                  Modifier
                </button>
              )}
              {dates.due && (
                <button
                  type="button"
                  className="text-xs text-destructive hover:text-destructive/80"
                  onClick={() => onDelete("due")}
                  disabled={disabled}
                >
                  Supprimer
                </button>
              )}
            </div>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {dates.due ? renderSingleEntry(dates.due) : "Aucune échéance"}
          </p>
          {!dates.due && (
            <button
              type="button"
              className="mt-2 text-xs text-primary hover:underline"
              onClick={() => onAdd("due")}
              disabled={disabled}
            >
              Ajouter une échéance
            </button>
          )}
        </div>

        <div className="rounded border bg-background/70 px-3 py-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              {DATE_TYPE_LABELS.milestone}
            </p>
            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => onAdd("milestone")}
              disabled={disabled}
            >
              Ajouter
            </button>
          </div>
          {dates.milestones.length === 0 ? (
            <p className="mt-1 text-xs text-muted-foreground">Aucun jalon</p>
          ) : (
            <div className="mt-2 space-y-2">
              {dates.milestones.map((entry, index) => (
                <div
                  key={`milestone-${index}`}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-xs text-muted-foreground">
                    {renderSingleEntry(entry)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => onEdit("milestone", index)}
                      disabled={disabled}
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      className="text-xs text-destructive hover:text-destructive/80"
                      onClick={() => onDelete("milestone", index)}
                      disabled={disabled}
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded border bg-background/70 px-3 py-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              {DATE_TYPE_LABELS.scheduled}
            </p>
            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => onAdd("scheduled")}
              disabled={disabled}
            >
              Ajouter
            </button>
          </div>
          {dates.scheduled.length === 0 ? (
            <p className="mt-1 text-xs text-muted-foreground">Aucun RDV</p>
          ) : (
            <div className="mt-2 space-y-2">
              {dates.scheduled.map((entry, index) => (
                <div
                  key={`scheduled-${index}`}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-xs text-muted-foreground">
                    {renderSingleEntry(entry)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => onEdit("scheduled", index)}
                      disabled={disabled}
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      className="text-xs text-destructive hover:text-destructive/80"
                      onClick={() => onDelete("scheduled", index)}
                      disabled={disabled}
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded border bg-background/70 px-3 py-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              {DATE_TYPE_LABELS.range}
            </p>
            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => onAdd("range")}
              disabled={disabled}
            >
              Ajouter
            </button>
          </div>
          {dates.ranges.length === 0 ? (
            <p className="mt-1 text-xs text-muted-foreground">Aucune période</p>
          ) : (
            <div className="mt-2 space-y-2">
              {dates.ranges.map((entry, index) => (
                <div
                  key={`range-${index}`}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-xs text-muted-foreground">
                    {renderRangeEntry(entry)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => onEdit("range", index)}
                      disabled={disabled}
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      className="text-xs text-destructive hover:text-destructive/80"
                      onClick={() => onDelete("range", index)}
                      disabled={disabled}
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
