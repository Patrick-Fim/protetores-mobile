// Introdução curta no topo das telas internas: selo, título, descrição e conteúdo extra.
// No app o título principal fica no AppHeader; aqui vai só um resumo compacto.
export default function PageHeader({ eyebrow, title, description, children }) {
  return (
    <header className="relative isolate overflow-hidden border-b border-border">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-b from-primary/10 to-transparent" />
      <div aria-hidden="true" className="absolute -right-24 -top-24 -z-10 h-56 w-56 rounded-full bg-ring-earth/10 blur-3xl" />

      <div className="mx-auto max-w-3xl px-4 py-5 animate-fadeIn">
        {eyebrow && (
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-card/70 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-primary-text">
            {eyebrow}
          </span>
        )}
        <h2 className="mt-2 text-2xl font-black leading-tight tracking-tight text-foreground">{title}</h2>
        {description && <p className="mt-1.5 text-sm leading-relaxed text-foreground-muted">{description}</p>}
        {children}
      </div>
    </header>
  );
}
