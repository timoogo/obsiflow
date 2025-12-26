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
  import React, { useState } from "react";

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
    onToggleMetadata: () => void;
    onSaveTemplate?: () => void;
    onModuleSectionChange: (moduleId: string, section: string) => void;
  };

  type DateRange = { from: Date; to?: Date };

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
    onToggleMetadata,
    onSaveTemplate,
  }: ActionsPanelProps) {
    const [isDateDialogOpen, setIsDateDialogOpen] = useState(false);
    const [date, setDate] = React.useState<Date>();
    const [range, setRange] = React.useState<DateRange | undefined>(undefined);
    const [time, setTime] = React.useState("");
    const [dateType, setDateType] = React.useState<
      "due" | "milestone" | "range" | "scheduled"
    >("due");
    const [label, setLabel] = React.useState("");


    function handleSaveDate() {
      // TODO: brancher sur ton système (frontmatter/meta-module dates)
      // Pour l’instant: fermer + reset minimal
      setIsDateDialogOpen(false)
      setLabel("")
      setTime("")
      setDate(undefined)
      setRange(undefined)
      setDateType("due")
    }
      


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

        <Dialog open={isDateDialogOpen} onOpenChange={setIsDateDialogOpen}>
          <DialogContent className="sm:max-w-[520px]">
            <DialogHeader className="space-y-1">
              <DialogTitle>Ajouter une date</DialogTitle>
              <DialogDescription>
                Choisis le type : ça détermine comment Obsiflow interprète cette
                date (butoir, jalon, période, rendez-vous).
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-5">
              {/* NOTE: il faut que ces states existent côté composant :
            - dateType: "due" | "milestone" | "range" | "scheduled"
            - date: Date | undefined (pour due/milestone/scheduled)
            - range: { from?: Date; to?: Date } (pour range)
            - label: string
            - time: string (optionnel, ex "14:30")
        */}

              <div className="grid gap-2">
                <Label>Type de date</Label>
                <RadioGroup
                  value={dateType}
                  onValueChange={(v) => setDateType(v as any)}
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
                    <Input
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      placeholder="Ex: 14:30"
                      inputMode="numeric"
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
                      >
                        <CalendarIcon />
                        {range?.from && range?.to ? (
                          <span>
                            {format(range.from, "PPP")} →{" "}
                            {format(range.to, "PPP")}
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
                        onSelect={(next) =>
                          setRange(next as DateRange | undefined)
                        }
                        numberOfMonths={2}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <p className="text-xs text-muted-foreground">
                    Astuce : clique une première date pour le début, une seconde
                    pour la fin.
                  </p>
                </div>
              )}

              <div className="grid gap-2">
                <Label>Nom (facultatif)</Label>
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Ex: Livraison, Démo, Sprint 3…"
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
                onClick={() => setIsDateDialogOpen(false)}
              >
                Annuler
              </Button>

              <Button
                type="button"
                disabled={
                  dateType === "range" ? !range?.from || !range?.to : !date
                }
                onClick={handleSaveDate}
              >
                {dateType === "due" && "Ajouter échéance"}
                {dateType === "milestone" && "Ajouter jalon"}
                {dateType === "range" && "Ajouter période"}
                {dateType === "scheduled" && "Planifier"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }
