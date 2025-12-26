import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import type { DateRange } from "react-day-picker";

import type { DateModuleConfig, DateType } from "./card-modules.logic";

type ActionsPanelProps = {
  disabled: boolean;
  isInsideMode: boolean;
  showMetadata: boolean;
  metadataPreview: string;
  onToggleMode: (isInside: boolean) => void;
  onAddChecklist: () => void;
  onAddMeetingNotes: () => void;
  onAddTextarea: () => void;
  onAddFileContext: () => void;
  onAddDate: (config: DateModuleConfig) => void;
  onToggleMetadata: () => void;
  onSaveTemplate?: () => void;
  onModuleSectionChange: (moduleId: string, section: string) => void;
};

type TimeInputProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
};

const COMPLETE_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function formatTimeDigits(digits: string) {
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

function isValidPartialTime(digits: string) {
  if (!digits) return true;
  const first = Number(digits[0]);
  if (Number.isNaN(first) || first > 2) return false;
  if (digits.length >= 2) {
    const hour = Number(digits.slice(0, 2));
    if (Number.isNaN(hour) || hour > 23) return false;
  }
  if (digits.length >= 3) {
    const tens = Number(digits[2]);
    if (Number.isNaN(tens) || tens > 5) return false;
  }
  if (digits.length >= 4) {
    const minutes = Number(digits.slice(2, 4));
    if (Number.isNaN(minutes) || minutes > 59) return false;
  }
  return true;
}

function parseCompleteTime(value: string) {
  const match = value.match(COMPLETE_TIME_REGEX);
  if (!match) return null;
  const [hours, minutes] = value.split(":").map((part) => Number(part));
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return { hours, minutes };
}

function formatTimeValue(hours: number, minutes: number) {
  const paddedHours = String(hours).padStart(2, "0");
  const paddedMinutes = String(minutes).padStart(2, "0");
  return `${paddedHours}:${paddedMinutes}`;
}

function TimeInput({
  id,
  value,
  onChange,
  disabled,
  placeholder,
}: TimeInputProps) {
  return (
    <Input
      id={id}
      value={value}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, "").slice(0, 4);
        if (!isValidPartialTime(digits)) {
          return;
        }
        onChange(formatTimeDigits(digits));
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        const current = parseCompleteTime(value);
        if (!current) return;
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const delta = event.key === "ArrowUp" ? step : -step;
        const total = (current.hours * 60 + current.minutes + delta + 1440) % 1440;
        const nextHours = Math.floor(total / 60);
        const nextMinutes = total % 60;
        onChange(formatTimeValue(nextHours, nextMinutes));
      }}
      placeholder={placeholder ?? "HH:mm"}
      inputMode="numeric"
      autoComplete="off"
      disabled={disabled}
    />
  );
}

type DateDialogProps = {
  open: boolean;
  disabled: boolean;
  onOpenChange: (open: boolean) => void;
  onAddDate: (config: DateModuleConfig) => void;
};

const DATE_TYPE_LABELS: Record<DateType, string> = {
  due: "Ajouter échéance",
  milestone: "Ajouter jalon",
  scheduled: "Planifier",
  range: "Ajouter période",
};

function DateDialog({ open, disabled, onOpenChange, onAddDate }: DateDialogProps) {
  const [dateType, setDateType] = useState<DateType>("due");
  const [date, setDate] = useState<Date>();
  const [range, setRange] = useState<DateRange | undefined>(undefined);
  const [time, setTime] = useState("");
  const [label, setLabel] = useState("");

  const resetForm = () => {
    setDateType("due");
    setDate(undefined);
    setRange(undefined);
    setTime("");
    setLabel("");
  };

  const handleSaveDate = () => {
    const trimmedLabel = label.trim();

    if (dateType === "range") {
      if (!range?.from || !range?.to) return;
      const config: DateModuleConfig = {
        dateType,
        from: format(range.from, "yyyy-MM-dd"),
        to: format(range.to, "yyyy-MM-dd"),
        ...(trimmedLabel ? { label: trimmedLabel } : {}),
      };
      onAddDate(config);
    } else {
      if (!date) return;
      const trimmedTime = time.trim();
      const config: DateModuleConfig = {
        dateType,
        date: format(date, "yyyy-MM-dd"),
        ...(COMPLETE_TIME_REGEX.test(trimmedTime)
          ? { time: trimmedTime }
          : {}),
        ...(trimmedLabel ? { label: trimmedLabel } : {}),
      };
      onAddDate(config);
    }

    resetForm();
    onOpenChange(false);
  };

  const isSaveDisabled =
    disabled || (dateType === "range" ? !range?.from || !range?.to : !date);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader className="space-y-1">
          <DialogTitle>Ajouter une date</DialogTitle>
          <DialogDescription>
            Choisis le type : ça détermine comment Obsiflow interprète cette
            date (butoir, jalon, période, rendez-vous).
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5">
          <div className="grid gap-2">
            <Label>Type de date</Label>
            <RadioGroup
              value={dateType}
              onValueChange={(value) => setDateType(value as DateType)}
              className="grid grid-cols-2 gap-2"
            >
              <Label className="flex items-center gap-2 rounded-md border px-3 py-2 cursor-pointer">
                <RadioGroupItem value="due" />
                Échéance
              </Label>
              <Label className="flex items-center gap-2 rounded-md border px-3 py-2 cursor-pointer">
                <RadioGroupItem value="milestone" />
                Jalon
              </Label>
              <Label className="flex items-center gap-2 rounded-md border px-3 py-2 cursor-pointer">
                <RadioGroupItem value="range" />
                Période
              </Label>
              <Label className="flex items-center gap-2 rounded-md border px-3 py-2 cursor-pointer">
                <RadioGroupItem value="scheduled" />
                Planifié / RDV
              </Label>
            </RadioGroup>
          </div>

          {dateType !== "range" ? (
            <div className="grid gap-3">
              <div className="grid gap-2">
                <Label>Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      data-empty={!date}
                      className="data-[empty=true]:text-muted-foreground justify-start text-left font-normal"
                      disabled={disabled}
                    >
                      <CalendarIcon />
                      {date ? (
                        format(date, "PPP")
                      ) : (
                        <span>Sélectionner une date</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={date}
                      onSelect={setDate}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="grid gap-2">
                <Label>Heure (facultatif)</Label>
                <TimeInput
                  value={time}
                  onChange={setTime}
                  placeholder="HH:mm"
                  disabled={disabled}
                />
              </div>
            </div>
          ) : (
            <div className="grid gap-2">
              <Label>Période</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    data-empty={!range?.from || !range?.to}
                    className="data-[empty=true]:text-muted-foreground justify-start text-left font-normal"
                    disabled={disabled}
                  >
                    <CalendarIcon />
                    {range?.from && range?.to ? (
                      <span>
                        {format(range.from, "PPP")} → {format(range.to, "PPP")}
                      </span>
                    ) : (
                      <span>Sélectionner une période</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="range"
                    selected={range}
                    onSelect={(next) => setRange(next as DateRange | undefined)}
                    numberOfMonths={2}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
              <p className="text-xs text-muted-foreground">
                Astuce : clique une première date pour le début, une seconde pour
                la fin.
              </p>
            </div>
          )}

          <div className="grid gap-2">
            <Label>Nom (facultatif)</Label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ex: Livraison, Démo, Sprint 3…"
              disabled={disabled}
            />
          </div>

          <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {dateType === "due" &&
              "Interprétation : échéance principale (pilotera l’état “en retard” sur le board)."}
            {dateType === "milestone" &&
              "Interprétation : jalon (date clé, affichage board/timeline)."}
            {dateType === "range" && "Interprétation : période (début/fin)."}
            {dateType === "scheduled" &&
              "Interprétation : planifié / rendez-vous (peut inclure une heure)."}
          </div>
        </div>

        <DialogFooter className="mt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Annuler
          </Button>

          <Button type="button" disabled={isSaveDisabled} onClick={handleSaveDate}>
            {DATE_TYPE_LABELS[dateType]}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ActionsPanel({
  disabled,
  isInsideMode,
  showMetadata,
  metadataPreview,
  onToggleMode,
  onAddChecklist,
  onAddMeetingNotes,
  onAddTextarea,
  onAddFileContext,
  onAddDate,
  onToggleMetadata,
  onSaveTemplate,
}: ActionsPanelProps) {
  const [isDateDialogOpen, setIsDateDialogOpen] = useState(false);

  return (
    <>
      <aside className="lg:w-72 lg:shrink-0">
        <div className="rounded border bg-muted/30 p-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Actions (style Trello)
          </h3>
          <div
            className="mt-3 flex items-center gap-2 rounded border bg-background/70 px-3 py-2 text-xs"
            title={
              isInsideMode
                ? "Mode inside-module actif: Tab navigue dans le module, Échap pour revenir"
                : "Mode navigation: flèches pour changer de module, Entrée pour entrer"
            }
          >
            <Checkbox
              id="mode-indicator"
              checked={isInsideMode}
              onCheckedChange={(checked) => onToggleMode(Boolean(checked))}
            />
            <label htmlFor="mode-indicator" className="text-muted-foreground">
              Mode inside-module
            </label>
          </div>
          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              disabled={disabled}
              onClick={onAddChecklist}
            >
              Ajouter une checklist
            </button>
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              disabled={disabled}
              onClick={onAddMeetingNotes}
            >
              Ajouter des meeting notes
            </button>
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              disabled={disabled}
              onClick={onAddTextarea}
            >
              Ajouter un textarea
            </button>
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              disabled={disabled}
              onClick={onAddFileContext}
            >
              Ajouter un contexte fichier
            </button>
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              onClick={onToggleMetadata}
            >
              {showMetadata ? "Masquer YAML / _sys" : "Afficher YAML / _sys"}
            </button>

            {onSaveTemplate && (
              <button
                type="button"
                className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
                disabled={disabled}
                onClick={onSaveTemplate}
              >
                Enregistrer comme template
              </button>
            )}
            <Separator className="my-2" />
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              onClick={() => setIsDateDialogOpen(true)}
              disabled={disabled}
            >
              Ajouter une date
            </button>
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
            >
              Ajouter une séparation
            </button>
          </div>
        </div>

        {showMetadata && (
          <div className="mt-4 rounded border bg-muted/20 p-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Prévisualisation YAML
            </h4>
            <pre className="mt-2 max-h-[240px] overflow-y-auto rounded border bg-background/70 px-3 py-2 text-xs">
              {metadataPreview}
            </pre>
          </div>
        )}
      </aside>

      <DateDialog
        open={isDateDialogOpen}
        disabled={disabled}
        onOpenChange={setIsDateDialogOpen}
        onAddDate={onAddDate}
      />
    </>
  );
}
