import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ResourceDialogBase } from "@/app/resources/dialogs/ResourceDialogBase";
import { format, parseISO } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";

export type DateType = "due" | "milestone" | "scheduled" | "range";

export type DateDialogValue = {
  dateType: DateType;
  date?: string;
  time?: string;
  from?: string;
  to?: string;
  label?: string;
};

type DateDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (value: DateDialogValue) => Promise<void> | void;
  onDelete?: () => void;
  disabled?: boolean;
  title?: string;
  description?: string;
  mode?: "create" | "edit";
  error?: string | null;
  initialValue?: DateDialogValue;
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

const DATE_TYPE_LABELS: Record<DateType, string> = {
  due: "Ajouter échéance",
  milestone: "Ajouter jalon",
  scheduled: "Planifier",
  range: "Ajouter période",
};

const DEFAULT_DESCRIPTION =
  "Choisis le type : ça détermine comment Obsiflow interprète cette date (butoir, jalon, période, rendez-vous).";

function isoToDate(value?: string) {
  if (!value) return undefined;
  try {
    return parseISO(value);
  } catch {
    return undefined;
  }
}

export function DateDialog({
  open,
  onOpenChange,
  onSubmit,
  onDelete,
  disabled,
  title,
  description,
  mode,
  error,
  initialValue,
}: DateDialogProps) {
  const [values, setValues] = useState<{
    dateType: DateType;
    date?: Date;
    range?: DateRange;
    time: string;
    label: string;
  }>({
    dateType: "due",
    date: undefined,
    range: undefined,
    time: "",
    label: "",
  });

  useEffect(() => {
    if (!open) return;
    const nextType = initialValue?.dateType ?? "due";
    setValues({
      dateType: nextType,
      date: initialValue?.date ? isoToDate(initialValue.date) : undefined,
      range:
        initialValue?.from || initialValue?.to
          ? {
        from: initialValue?.from ? isoToDate(initialValue.from) : undefined,
        to: initialValue?.to ? isoToDate(initialValue.to) : undefined,
      }
          : undefined,
      time: initialValue?.time ?? "",
      label: initialValue?.label ?? "",
    });
  }, [initialValue, open]);

  const submitLabel = useMemo(() => {
    return DATE_TYPE_LABELS[values.dateType];
  }, [values.dateType]);

  const isSubmitDisabled =
    disabled ||
    (values.dateType === "range"
      ? !values.range?.from || !values.range?.to
      : !values.date);

  const handleSubmit = async (nextValues: typeof values) => {
    const trimmedLabel = nextValues.label.trim();

    if (nextValues.dateType === "range") {
      if (!nextValues.range?.from || !nextValues.range?.to) {
        throw new Error("Selectionne une periode.");
      }
      await onSubmit({
        dateType: nextValues.dateType,
        from: format(nextValues.range.from, "yyyy-MM-dd"),
        to: format(nextValues.range.to, "yyyy-MM-dd"),
        ...(trimmedLabel ? { label: trimmedLabel } : {}),
      });
      return;
    }

    if (!nextValues.date) {
      throw new Error("Selectionne une date.");
    }
    const trimmedTime = nextValues.time.trim();
    await onSubmit({
      dateType: nextValues.dateType,
      date: format(nextValues.date, "yyyy-MM-dd"),
      ...(COMPLETE_TIME_REGEX.test(trimmedTime) ? { time: trimmedTime } : {}),
      ...(trimmedLabel ? { label: trimmedLabel } : {}),
    });
  };

  const dialogMode = mode ?? "create";

  return (
    <ResourceDialogBase
      open={open}
      onOpenChange={onOpenChange}
      mode={dialogMode}
      title={title ?? "Ajouter une date"}
      description={description ?? DEFAULT_DESCRIPTION}
      initialValues={values}
      values={values}
      onValuesChange={setValues}
      onSubmit={handleSubmit}
      submitLabel={submitLabel}
      isSubmitDisabled={isSubmitDisabled}
      error={error}
      footerStart={
        onDelete ? (
          <Button
            type="button"
            variant="outline"
            onClick={onDelete}
            disabled={disabled}
            className="mr-auto"
          >
            Supprimer
          </Button>
        ) : null
      }
      renderBody={(bodyValues, setBodyValues) => (
        <>
          <div className="grid gap-2">
            <Label>Type de date</Label>
            <RadioGroup
              value={bodyValues.dateType}
              onValueChange={(value) =>
                setBodyValues({ ...bodyValues, dateType: value as DateType })
              }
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

          {bodyValues.dateType !== "range" ? (
            <div className="grid gap-3">
              <div className="grid gap-2">
                <Label>Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      data-empty={!bodyValues.date}
                      className="data-[empty=true]:text-muted-foreground justify-start text-left font-normal"
                      disabled={disabled}
                    >
                      <CalendarIcon />
                      {bodyValues.date ? (
                        format(bodyValues.date, "PPP")
                      ) : (
                        <span>Sélectionner une date</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-auto p-0"
                    align="start"
                    data-obsiflow-editing="true"
                  >
                    <Calendar
                      mode="single"
                      selected={bodyValues.date}
                      onSelect={(nextDate) =>
                        setBodyValues({ ...bodyValues, date: nextDate })
                      }
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="grid gap-2">
                <Label>Heure (facultatif)</Label>
                <TimeInput
                  value={bodyValues.time}
                  onChange={(nextTime) =>
                    setBodyValues({ ...bodyValues, time: nextTime })
                  }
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
                    data-empty={!bodyValues.range?.from || !bodyValues.range?.to}
                    className="data-[empty=true]:text-muted-foreground justify-start text-left font-normal"
                    disabled={disabled}
                  >
                    <CalendarIcon />
                    {bodyValues.range?.from && bodyValues.range?.to ? (
                      <span>
                        {format(bodyValues.range.from, "PPP")} →{" "}
                        {format(bodyValues.range.to, "PPP")}
                      </span>
                    ) : (
                      <span>Sélectionner une période</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-auto p-0"
                  align="start"
                  data-obsiflow-editing="true"
                >
                  <Calendar
                    mode="range"
                    selected={bodyValues.range}
                    onSelect={(next) =>
                      setBodyValues({
                        ...bodyValues,
                        range: next as DateRange | undefined,
                      })
                    }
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
              value={bodyValues.label}
              onChange={(event) =>
                setBodyValues({ ...bodyValues, label: event.target.value })
              }
              placeholder="Ex: Livraison, Démo, Sprint 3..."
              disabled={disabled}
            />
          </div>

          <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {bodyValues.dateType === "due" &&
              "Interpretation : echeance principale (pilotera l'etat “en retard” sur le board)."}
            {bodyValues.dateType === "milestone" &&
              "Interpretation : jalon (date cle, affichage board/timeline)."}
            {bodyValues.dateType === "range" &&
              "Interpretation : periode (debut/fin)."}
            {bodyValues.dateType === "scheduled" &&
              "Interpretation : planifie / rendez-vous (peut inclure une heure)."}
          </div>
        </>
      )}
    />
  );
}
