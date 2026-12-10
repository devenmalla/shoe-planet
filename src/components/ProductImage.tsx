type Props = { src?: string; alt: string; label: string }

export default function ProductImage({ src, alt, label }: Props) {
  return (
    <div className="aspect-4/5 w-full overflow-hidden bg-line">
      {src ? (
        <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full items-end p-3 font-mono text-xs uppercase tracking-wide text-muted">
          {label}
        </div>
      )}
    </div>
  )
}