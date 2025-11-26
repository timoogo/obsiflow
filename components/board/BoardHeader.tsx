export default function BoardHeader() {
  return (
    <header className="flex items-center justify-between border-b px-6 py-3">
      <h1 className="text-lg font-semibold">Board</h1>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        {/* TODO: actions, filtres, etc. */}
      </div>
    </header>
  );
}
