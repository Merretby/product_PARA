import { useEffect, useRef } from 'react'

interface Props { title: string; text: string; confirm: string; onConfirm: () => void; onClose: () => void }

export function ConfirmDialog({ title, text, confirm, onConfirm, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="confirm-title" className="w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6">
      <h2 id="confirm-title" className="font-display text-2xl text-forest">{title}</h2>
      <p className="mt-2 text-muted">{text}</p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button className="btn btn-secondary" autoFocus onClick={() => ref.current?.close()}>Garder ma sélection</button>
        <button className="btn btn-danger" onClick={() => { onConfirm(); ref.current?.close() }}>{confirm}</button>
      </div>
    </dialog>
  )
}
