export function AuthHeader({ title, description }) {
  return (
    <div className="mb-8">
      <h1 className="text-navy-950 text-2xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="text-muted-foreground mt-2 text-sm">{description}</p>}
    </div>
  );
}
