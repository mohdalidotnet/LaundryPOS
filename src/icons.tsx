/* Catalogue item icons: an emoji, or a small picture stored as a data URL (laundary_item.icon). */
import { ImagePlus, X } from 'lucide-react'
import { useRef, useState } from 'react'

export const isPicture = (icon?: string | null) => !!icon && icon.startsWith('data:image/')

/** Emoji guessed from the item name, used when an item has no icon. */
const GUESS: [RegExp, string][] = [
  [/t.?shirt|polo/i, '👕'], [/shirt|blouse|top/i, '👔'], [/trouser|pant|jeans|sirwal|short/i, '👖'],
  [/abaya|thob|kandura|dishdasha|jalab|gown|dress|saree|sari|churidar|churidhar|kurta/i, '👗'], [/skirt/i, '🩱'],
  [/suit|blazer|jacket|coat|bisht/i, '🧥'], [/tie/i, '👔'], [/scarf|shawl|ghutra|shemagh|shayla|hijab/i, '🧣'],
  [/sock/i, '🧦'], [/glove/i, '🧤'], [/cap|hat/i, '🧢'], [/shoe|sneaker/i, '👟'], [/bag/i, '👜'],
  [/towel/i, '🧻'], [/bed|sheet|pillow|duvet|quilt|blanket|comforter|mattress/i, '🛏️'], [/curtain/i, '🪟'],
  [/carpet|rug|mat/i, '🧶'], [/baby|kid|child/i, '🧸'], [/uniform/i, '🦺'], [/pyjama|pajama|night/i, '🩳'],
]
export const guessIcon = (name?: string | null) => GUESS.find(([re]) => re.test(name ?? ''))?.[1] ?? '🧺'

export function ItemIcon({ icon, name, size = 28 }: { icon?: string | null; name?: string | null; size?: number }) {
  if (isPicture(icon)) return <img className="item-icon" src={icon!} alt="" width={size} height={size} />
  return <span className="item-icon item-emoji" style={{ fontSize: size * 0.8, width: size, height: size }} aria-hidden>{icon || guessIcon(name)}</span>
}

const PRESETS = ['👕', '👔', '👖', '👗', '🧥', '🧣', '🧦', '🧤', '🧢', '👟', '👜', '🛏️', '🧻', '🪟', '🧶', '🧸', '🦺', '🩳', '🧺', '⭐']

/** Shrink a picture to at most `max` px and return it as a WEBP (or PNG) data URL – a few KB. */
export function shrinkPicture(file: File, max = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      const webp = c.toDataURL('image/webp', 0.85)
      resolve(webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/png'))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This file is not a picture.')) }
    img.src = url
  })
}

/** Icon field of the item form: pick an emoji or upload a small picture. */
export function IconInput({ value, name, onChange }: { value: string; name?: string; onChange: (v: string) => void }) {
  const file = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  return (
    <div className="icon-input">
      <div className="row">
        <ItemIcon icon={value} name={name} size={56} />
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => file.current?.click()}><ImagePlus size={16} /><span>Upload picture</span></button>
        {value && <button type="button" className="icon-btn" onClick={() => onChange('')} aria-label="Remove icon"><X size={16} /></button>}
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = ''
          if (!f) return
          try { setError(''); onChange(await shrinkPicture(f)) } catch (err) { setError((err as Error).message) }
        }} />
      </div>
      <div className="emoji-grid">{PRESETS.map((p) => <button type="button" key={p} className={`emoji-btn ${value === p ? 'on' : ''}`} onClick={() => onChange(p)}>{p}</button>)}</div>
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}
